package middleware

import (
	"net/http"

	"github.com/gin-gonic/gin"
)

// AuthCookie is the name of the admin session cookie.
const AuthCookie = "admin-token"

// TokenValidator checks a session token: signature, expiry and revocation
// (implemented by the auth service).
type TokenValidator interface {
	ValidateToken(token string) error
}

// JWTAuth lets the request through only with a valid, not logged-out
// session cookie.
func JWTAuth(v TokenValidator) gin.HandlerFunc {
	return func(c *gin.Context) {
		tokenStr, err := c.Cookie(AuthCookie)
		if err != nil || tokenStr == "" {
			c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{"error": "missing or invalid token"})
			return
		}
		if v.ValidateToken(tokenStr) != nil {
			c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{"error": "invalid token"})
			return
		}
		c.Next()
	}
}
