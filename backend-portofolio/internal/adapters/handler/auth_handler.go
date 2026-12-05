package handler

import (
	"backend-portofolio/internal/core/domain"
	"backend-portofolio/internal/core/ports"
	"backend-portofolio/internal/dto"
	"errors"
	"net/http"

	"github.com/gin-gonic/gin"
)

const (
	authCookieName   = "admin-token"
	authCookieMaxAge = 3600 * 24
)

type AuthHandler struct {
	svc          ports.AuthService
	cookieSecure bool
}

// NewAuthHandler builds the auth handler. cookieSecure controls the Secure
// attribute of the session cookie (COOKIE_SECURE env; false for local http).
func NewAuthHandler(svc ports.AuthService, cookieSecure bool) *AuthHandler {
	return &AuthHandler{svc: svc, cookieSecure: cookieSecure}
}

// setAuthCookie writes the session cookie with the same attributes for login
// and logout so browsers reliably replace/clear it.
func (h *AuthHandler) setAuthCookie(c *gin.Context, value string, maxAge int) {
	c.SetSameSite(http.SameSiteLaxMode)
	c.SetCookie(authCookieName, value, maxAge, "/", "", h.cookieSecure, true)
}

func (h *AuthHandler) Login(c *gin.Context) {
	var req dto.LoginReq
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid body"})
		return
	}

	token, err := h.svc.Login(c.Request.Context(), req.Email, req.Password)
	if errors.Is(err, domain.ErrRateLimited) {
		c.JSON(http.StatusTooManyRequests, gin.H{"error": "Terlalu banyak percobaan login. Coba lagi nanti."})
		return
	}
	if err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Invalid credentials"})
		return
	}

	h.setAuthCookie(c, token, authCookieMaxAge)
	c.JSON(http.StatusOK, gin.H{"message": "success"})
}

// Logout revokes the session token server-side, then clears the cookie, so a
// copied token stops working too.
func (h *AuthHandler) Logout(c *gin.Context) {
	if tok, err := c.Cookie(authCookieName); err == nil && tok != "" {
		if err := h.svc.Logout(c.Request.Context(), tok); err != nil {
			respondError(c, "auth.logout", err)
			return
		}
	}
	h.setAuthCookie(c, "", -1)
	c.JSON(http.StatusOK, gin.H{"message": "logged out"})
}

// WSTicket hands the admin a short-lived ticket proving the session to the
// websocket, which runs on another host and never sees the cookie. Sits
// behind JWTAuth.
func (h *AuthHandler) WSTicket(c *gin.Context) {
	ticket, err := h.svc.IssueWSTicket()
	if err != nil {
		respondError(c, "auth.ws_ticket", err)
		return
	}
	c.Header("Cache-Control", "no-store")
	c.JSON(http.StatusOK, gin.H{"ticket": ticket})
}

// Me reports whether the request carries a valid session. It sits behind
// JWTAuth, which already answers 401 for missing/invalid tokens.
func (h *AuthHandler) Me(c *gin.Context) {
	c.JSON(http.StatusOK, gin.H{"authenticated": true})
}
