package middleware

import (
	"errors"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/gin-gonic/gin"
)

// Token checks themselves (algorithm, expiry, revocation) are tested in the
// auth service; here only the cookie handling and the 401 path.
type fakeValidator struct{ good string }

func (f fakeValidator) ValidateToken(tok string) error {
	if tok == f.good {
		return nil
	}
	return errors.New("invalid")
}

func TestJWTAuth(t *testing.T) {
	gin.SetMode(gin.TestMode)
	r := gin.New()
	r.GET("/me", JWTAuth(fakeValidator{good: "valid"}), func(c *gin.Context) { c.Status(http.StatusOK) })

	cases := []struct {
		name  string
		token string
		want  int
	}{
		{"valid cookie", "valid", http.StatusOK},
		{"rejected token", "revoked", http.StatusUnauthorized},
		{"missing cookie", "", http.StatusUnauthorized},
	}
	for _, c := range cases {
		req := httptest.NewRequest(http.MethodGet, "/me", nil)
		if c.token != "" {
			req.AddCookie(&http.Cookie{Name: AuthCookie, Value: c.token})
		}
		w := httptest.NewRecorder()
		r.ServeHTTP(w, req)
		if w.Code != c.want {
			t.Errorf("%s: got %d, want %d", c.name, w.Code, c.want)
		}
	}
}
