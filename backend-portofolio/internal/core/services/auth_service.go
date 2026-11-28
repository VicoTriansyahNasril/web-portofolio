package services

import (
	"backend-portofolio/internal/core/ports"
	"context"
	"crypto/sha256"
	"crypto/subtle"
	"errors"
	"time"

	"github.com/golang-jwt/jwt/v5"
)

type authService struct {
	secret     string
	adminEmail string
	adminPass  string
}

func NewAuthService(secret, email, pass string) ports.AuthService {
	return &authService{
		secret:     secret,
		adminEmail: email,
		adminPass:  pass,
	}
}

func (s *authService) Login(ctx context.Context, email, password string) (string, error) {
	if !s.credentialsMatch(email, password) {
		return "", errors.New("invalid credentials")
	}

	claims := jwt.MapClaims{
		"sub": email,
		"exp": time.Now().Add(24 * time.Hour).Unix(),
	}

	token := jwt.NewWithClaims(jwt.SigningMethodHS256, claims)
	tstr, err := token.SignedString([]byte(s.secret))
	if err != nil {
		return "", err
	}

	return tstr, nil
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
