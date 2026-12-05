package services

import (
	"backend-portofolio/internal/core/domain"
	"context"
	"errors"
	"sync"
	"testing"
	"time"

	"github.com/golang-jwt/jwt/v5"
)

const testSecret = "0123456789abcdef0123456789abcdef"

func TestLoginLocksAfterSiteWideFailureCap(t *testing.T) {
	now := time.Date(2026, 1, 1, 0, 0, 0, 0, time.UTC)
	s := &authService{secret: testSecret, adminEmail: "a@b.c", adminPass: "correct-horse", now: func() time.Time { return now }}
	ctx := context.Background()

	for i := 0; i < loginFailCap; i++ {
		if _, err := s.Login(ctx, "a@b.c", "wrong"); err == nil || errors.Is(err, domain.ErrRateLimited) {
			t.Fatalf("attempt %d: want invalid credentials, got %v", i, err)
		}
	}
	// cap hit: even the right password is refused
	if _, err := s.Login(ctx, "a@b.c", "correct-horse"); !errors.Is(err, domain.ErrRateLimited) {
		t.Fatalf("want ErrRateLimited while locked, got %v", err)
	}
	now = now.Add(loginFailWindow + time.Second)
	if tok, err := s.Login(ctx, "a@b.c", "correct-horse"); err != nil || tok == "" {
		t.Fatalf("after the window: want token, got %q %v", tok, err)
	}
}

// fakeRevokedRepo is an in-memory RevokedTokenRepository.
type fakeRevokedRepo struct {
	mu   sync.Mutex
	rows map[string]time.Time
}

func newFakeRevokedRepo() *fakeRevokedRepo { return &fakeRevokedRepo{rows: map[string]time.Time{}} }

func (f *fakeRevokedRepo) Revoke(_ context.Context, jti string, exp time.Time) error {
	f.mu.Lock()
	defer f.mu.Unlock()
	f.rows[jti] = exp
	return nil
}

func (f *fakeRevokedRepo) ListActive(_ context.Context, now time.Time) ([]domain.RevokedToken, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	var out []domain.RevokedToken
	for j, e := range f.rows {
		if e.After(now) {
			out = append(out, domain.RevokedToken{JTI: j, ExpiresAt: e})
		}
	}
	return out, nil
}

func (f *fakeRevokedRepo) PruneExpired(_ context.Context, now time.Time) error {
	f.mu.Lock()
	defer f.mu.Unlock()
	for j, e := range f.rows {
		if !e.After(now) {
			delete(f.rows, j)
		}
	}
	return nil
}

func TestLogoutRevokesTokenAcrossRestart(t *testing.T) {
	ctx := context.Background()
	repo := newFakeRevokedRepo()
	s := NewAuthService(testSecret, "a@b.c", "correct-horse", repo)
	if err := s.LoadRevocations(ctx); err != nil {
		t.Fatal(err)
	}
	tok, err := s.Login(ctx, "a@b.c", "correct-horse")
	if err != nil {
		t.Fatal(err)
	}
	other, _ := s.Login(ctx, "a@b.c", "correct-horse")
	if err := s.ValidateToken(tok); err != nil {
		t.Fatalf("fresh token rejected: %v", err)
	}
	if err := s.Logout(ctx, tok); err != nil {
		t.Fatal(err)
	}
	if s.ValidateToken(tok) == nil {
		t.Fatal("logged-out token still accepted")
	}
	if err := s.ValidateToken(other); err != nil {
		t.Fatalf("logging out one session ended another: %v", err)
	}

	// a new process (redeploy) must still refuse the logged-out token
	restarted := NewAuthService(testSecret, "a@b.c", "correct-horse", repo)
	if err := restarted.LoadRevocations(ctx); err != nil {
		t.Fatal(err)
	}
	if restarted.ValidateToken(tok) == nil {
		t.Fatal("logged-out token accepted after restart")
	}
	if err := restarted.ValidateToken(other); err != nil {
		t.Fatalf("live session rejected after restart: %v", err)
	}
}

func TestValidateTokenRejectsForgedAndLegacyTokens(t *testing.T) {
	s := NewAuthService(testSecret, "a@b.c", "correct-horse", nil)
	exp := time.Now().Add(time.Hour).Unix()
	sign := func(m jwt.SigningMethod, key any, claims jwt.MapClaims) string {
		tok, err := jwt.NewWithClaims(m, claims).SignedString(key)
		if err != nil {
			t.Fatal(err)
		}
		return tok
	}
	good := jwt.MapClaims{"sub": "a@b.c", "jti": "abc", "exp": exp}
	cases := map[string]string{
		"HS512":        sign(jwt.SigningMethodHS512, []byte(testSecret), good),
		"none":         sign(jwt.SigningMethodNone, jwt.UnsafeAllowNoneSignatureType, good),
		"wrong key":    sign(jwt.SigningMethodHS256, []byte("another-secret-another-secret-xx"), good),
		"no jti (old)": sign(jwt.SigningMethodHS256, []byte(testSecret), jwt.MapClaims{"sub": "a@b.c", "exp": exp}),
		"no exp":       sign(jwt.SigningMethodHS256, []byte(testSecret), jwt.MapClaims{"sub": "a@b.c", "jti": "abc"}),
		"expired":      sign(jwt.SigningMethodHS256, []byte(testSecret), jwt.MapClaims{"jti": "abc", "exp": time.Now().Add(-time.Minute).Unix()}),
		"has audience": sign(jwt.SigningMethodHS256, []byte(testSecret), jwt.MapClaims{"jti": "abc", "exp": exp, "aud": "ws-admin"}),
		"garbage":      "not.a.token",
	}
	for name, tok := range cases {
		if s.ValidateToken(tok) == nil {
			t.Errorf("%s: accepted", name)
		}
	}
	if err := s.ValidateToken(sign(jwt.SigningMethodHS256, []byte(testSecret), good)); err != nil {
		t.Errorf("valid HS256 token rejected: %v", err)
	}
}

func TestWSTicketIsSeparateFromSession(t *testing.T) {
	now := time.Now()
	s := NewAuthService(testSecret, "a@b.c", "correct-horse", nil).(*authService)
	s.now = func() time.Time { return now }

	ticket, err := s.IssueWSTicket()
	if err != nil {
		t.Fatal(err)
	}
	if !s.VerifyWSTicket(ticket) {
		t.Fatal("fresh ticket rejected")
	}
	if s.ValidateToken(ticket) == nil {
		t.Fatal("a websocket ticket must not work as a session token")
	}
	session, _ := s.Login(context.Background(), "a@b.c", "correct-horse")
	if s.VerifyWSTicket(session) {
		t.Fatal("a session token must not work as a websocket ticket")
	}
	if s.VerifyWSTicket("") || s.VerifyWSTicket("x.y.z") {
		t.Fatal("garbage ticket accepted")
	}
	now = now.Add(wsTicketTTL + time.Second)
	if s.VerifyWSTicket(ticket) {
		t.Fatal("expired ticket accepted")
	}
}
