package services

import (
	"backend-portofolio/internal/core/domain"
	"backend-portofolio/internal/core/ports"
	"context"
	"crypto/rand"
	"crypto/sha256"
	"crypto/subtle"
	"encoding/hex"
	"errors"
	"log"
	"sync"
	"time"

	"github.com/golang-jwt/jwt/v5"
)

const (
	// Site-wide cap on failed logins, on top of the per-IP limit: it bounds
	// password guessing even when the per-IP limit is dodged (rotating
	// proxies, forged forwarding headers). While the cap is hit every login
	// is refused, the correct one too, so it can't serve as an oracle.
	loginFailCap    = 20
	loginFailWindow = 15 * time.Minute

	sessionTTL = 24 * time.Hour
	// a websocket ticket only has to survive the round trip to the socket
	wsTicketTTL      = 60 * time.Second
	wsTicketAudience = "ws-admin"
)

var errInvalidToken = errors.New("invalid token")

type authService struct {
	secret     string
	adminEmail string
	adminPass  string
	revoked    ports.RevokedTokenRepository // nil: revocations live in memory only

	mu        sync.Mutex
	failSince time.Time
	failures  int
	now       func() time.Time

	// logged-out token ids → their expiry; mirrors the repository so the
	// per-request check never touches the database
	revMu     sync.RWMutex
	revokedID map[string]time.Time
	loaded    bool
}

func NewAuthService(secret, email, pass string, revoked ports.RevokedTokenRepository) ports.AuthService {
	return &authService{
		secret:     secret,
		adminEmail: email,
		adminPass:  pass,
		revoked:    revoked,
		now:        time.Now,
		revokedID:  map[string]time.Time{},
		loaded:     revoked == nil,
	}
}

func (s *authService) clock() time.Time {
	if s.now == nil {
		return time.Now()
	}
	return s.now()
}

// locked reports whether the failed-login cap is currently hit.
func (s *authService) locked() bool {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.clock().Sub(s.failSince) > loginFailWindow {
		s.failSince, s.failures = time.Time{}, 0
	}
	return s.failures >= loginFailCap
}

func (s *authService) recordFailure() {
	s.mu.Lock()
	defer s.mu.Unlock()
	now := s.clock()
	if now.Sub(s.failSince) > loginFailWindow {
		s.failSince, s.failures = now, 0
	}
	s.failures++
}

func newJTI() (string, error) {
	b := make([]byte, 16)
	if _, err := rand.Read(b); err != nil {
		return "", err
	}
	return hex.EncodeToString(b), nil
}

func (s *authService) Login(ctx context.Context, email, password string) (string, error) {
	if s.locked() {
		return "", domain.ErrRateLimited
	}
	if !s.credentialsMatch(email, password) {
		s.recordFailure()
		return "", errors.New("invalid credentials")
	}
	jti, err := newJTI()
	if err != nil {
		return "", err
	}
	now := s.clock()
	claims := jwt.MapClaims{
		"sub": email,
		"jti": jti,
		"iat": now.Unix(),
		"exp": now.Add(sessionTTL).Unix(),
	}
	return jwt.NewWithClaims(jwt.SigningMethodHS256, claims).SignedString([]byte(s.secret))
}

// parseSession checks signature (HS256 only, ruling out alg confusion and
// "none"), expiry and the presence of a jti. Tokens from before revocation
// existed carry no jti and are refused, so they can't outlive a logout.
func (s *authService) parseSession(token string, allowExpired bool) (jwt.MapClaims, error) {
	opts := []jwt.ParserOption{
		jwt.WithValidMethods([]string{jwt.SigningMethodHS256.Alg()}),
		jwt.WithTimeFunc(s.clock),
	}
	if !allowExpired {
		opts = append(opts, jwt.WithExpirationRequired())
	}
	claims := jwt.MapClaims{}
	_, err := jwt.ParseWithClaims(token, claims, func(*jwt.Token) (interface{}, error) {
		return []byte(s.secret), nil
	}, opts...)
	if err != nil && !(allowExpired && errors.Is(err, jwt.ErrTokenExpired)) {
		return nil, errInvalidToken
	}
	if jti, _ := claims["jti"].(string); jti == "" {
		return nil, errInvalidToken
	}
	if aud, _ := claims.GetAudience(); len(aud) > 0 {
		return nil, errInvalidToken // a ticket or other purpose-bound token
	}
	return claims, nil
}

func (s *authService) ValidateToken(token string) error {
	claims, err := s.parseSession(token, false)
	if err != nil {
		return err
	}
	if !s.ensureLoaded() {
		return errInvalidToken // revocations unknown: fail closed
	}
	jti, _ := claims["jti"].(string)
	s.revMu.RLock()
	_, gone := s.revokedID[jti]
	s.revMu.RUnlock()
	if gone {
		return errInvalidToken
	}
	return nil
}

func (s *authService) Logout(ctx context.Context, token string) error {
	claims, err := s.parseSession(token, true)
	if err != nil {
		return nil // nothing valid to revoke
	}
	jti, _ := claims["jti"].(string)
	expAt, err := claims.GetExpirationTime()
	if err != nil || expAt == nil || !expAt.After(s.clock()) {
		return nil // already expired
	}
	s.revMu.Lock()
	s.revokedID[jti] = expAt.Time
	s.pruneMemLocked()
	s.revMu.Unlock()
	if s.revoked == nil {
		return nil
	}
	if err := s.revoked.Revoke(ctx, jti, expAt.Time); err != nil {
		return err
	}
	if err := s.revoked.PruneExpired(ctx, s.clock()); err != nil {
		log.Printf("[auth] prune revoked tokens: %v", err)
	}
	return nil
}

func (s *authService) pruneMemLocked() {
	now := s.clock()
	for id, exp := range s.revokedID {
		if !exp.After(now) {
			delete(s.revokedID, id)
		}
	}
}

func (s *authService) LoadRevocations(ctx context.Context) error {
	if s.revoked == nil {
		return nil
	}
	list, err := s.revoked.ListActive(ctx, s.clock())
	if err != nil {
		return err
	}
	s.revMu.Lock()
	for _, r := range list {
		s.revokedID[r.JTI] = r.ExpiresAt
	}
	s.loaded = true
	s.revMu.Unlock()
	if err := s.revoked.PruneExpired(ctx, s.clock()); err != nil {
		log.Printf("[auth] prune revoked tokens: %v", err)
	}
	return nil
}

// ensureLoaded retries loading revocations when the startup load failed.
func (s *authService) ensureLoaded() bool {
	s.revMu.RLock()
	ok := s.loaded
	s.revMu.RUnlock()
	if ok {
		return true
	}
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	if err := s.LoadRevocations(ctx); err != nil {
		log.Printf("[auth] load revoked tokens: %v", err)
		return false
	}
	return true
}

// ticketKey is derived from the session secret, so a ticket can never pass
// as a session cookie (different key) and vice versa.
func (s *authService) ticketKey() []byte {
	k := sha256.Sum256([]byte("ws-ticket|" + s.secret))
	return k[:]
}

func (s *authService) IssueWSTicket() (string, error) {
	now := s.clock()
	claims := jwt.MapClaims{
		"aud": wsTicketAudience,
		"iat": now.Unix(),
		"exp": now.Add(wsTicketTTL).Unix(),
	}
	return jwt.NewWithClaims(jwt.SigningMethodHS256, claims).SignedString(s.ticketKey())
}

func (s *authService) VerifyWSTicket(ticket string) bool {
	if ticket == "" || len(ticket) > 1024 {
		return false
	}
	_, err := jwt.Parse(ticket, func(*jwt.Token) (interface{}, error) {
		return s.ticketKey(), nil
	},
		jwt.WithValidMethods([]string{jwt.SigningMethodHS256.Alg()}),
		jwt.WithAudience(wsTicketAudience),
		jwt.WithExpirationRequired(),
		jwt.WithTimeFunc(s.clock),
	)
	return err == nil
}

// credentialsMatch compares in constant time. Inputs are hashed first so the
// comparison does not leak the configured lengths, and both fields are always
// compared (no short-circuit).
func (s *authService) credentialsMatch(email, password string) bool {
	if s.adminEmail == "" || s.adminPass == "" {
		return false
	}
	eh, ewant := sha256.Sum256([]byte(email)), sha256.Sum256([]byte(s.adminEmail))
	ph, pwant := sha256.Sum256([]byte(password)), sha256.Sum256([]byte(s.adminPass))
	emailOK := subtle.ConstantTimeCompare(eh[:], ewant[:])
	passOK := subtle.ConstantTimeCompare(ph[:], pwant[:])
	return emailOK&passOK == 1
}
