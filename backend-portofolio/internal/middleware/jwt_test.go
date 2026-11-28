package middleware

import (
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/golang-jwt/jwt/v5"
)

func TestJWTAuthRestrictsSigningMethod(t *testing.T) {
	gin.SetMode(gin.TestMode)
	const secret = "test-secret"
	r := gin.New()
	r.GET("/me", JWTAuth(secret), func(c *gin.Context) { c.Status(http.StatusOK) })

	sign := func(m jwt.SigningMethod, key any) string {
		s, err := jwt.NewWithClaims(m, jwt.MapClaims{"sub": "x", "exp": time.Now().Add(time.Hour).Unix()}).SignedString(key)
		if err != nil {
			t.Fatal(err)
		}
		return s
	}
	cases := []struct {
		name  string
		token string
		want  int
	}{
		{"HS256 accepted", sign(jwt.SigningMethodHS256, []byte(secret)), http.StatusOK},
		{"HS512 rejected", sign(jwt.SigningMethodHS512, []byte(secret)), http.StatusUnauthorized},
		{"none rejected", sign(jwt.SigningMethodNone, jwt.UnsafeAllowNoneSignatureType), http.StatusUnauthorized},
		{"missing cookie", "", http.StatusUnauthorized},
	}
	for _, c := range cases {
		req := httptest.NewRequest(http.MethodGet, "/me", nil)
		if c.token != "" {
			req.AddCookie(&http.Cookie{Name: "admin-token", Value: c.token})
		}
		w := httptest.NewRecorder()
		r.ServeHTTP(w, req)
		if w.Code != c.want {
			t.Errorf("%s: got %d, want %d", c.name, w.Code, c.want)
		}
	}
}
