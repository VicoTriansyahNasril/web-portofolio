package handler

import (
	"net/http"

	"backend-portofolio/internal/core/ports"
	"backend-portofolio/internal/dto"

	"github.com/gin-gonic/gin"
)

type ContactHandler struct {
	svc ports.ContactService
}

func NewContactHandler(svc ports.ContactService) *ContactHandler {
	return &ContactHandler{svc: svc}
}

// SendMessage takes a message from the public contact form. It is stored
// before anything else, so a failing email notification never loses it.
func (h *ContactHandler) SendMessage(c *gin.Context) {
	var req dto.ContactReq
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Data formulir tidak valid."})
		return
	}
	if err := h.svc.Submit(c.Request.Context(), req); err != nil {
		respondError(c, "contact.Submit", err)
		return
	}
	c.JSON(http.StatusOK, gin.H{"message": "Pesan terkirim."})
}

// List: the admin inbox, newest first.
func (h *ContactHandler) List(c *gin.Context) {
	list, err := h.svc.List(c.Request.Context())
	if err != nil {
		respondError(c, "contact.List", err)
		return
	}
	c.JSON(http.StatusOK, gin.H{"data": list})
}

func (h *ContactHandler) UnreadCount(c *gin.Context) {
	n, err := h.svc.UnreadCount(c.Request.Context())
	if err != nil {
		respondError(c, "contact.UnreadCount", err)
		return
	}
	c.JSON(http.StatusOK, gin.H{"unread": n})
}

func (h *ContactHandler) SetRead(c *gin.Context) {
	id, ok := parseID(c)
	if !ok {
		return
	}
	var req struct {
		Read *bool `json:"read"`
	}
	if err := c.ShouldBindJSON(&req); err != nil || req.Read == nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": `invalid payload: expected {"read": true|false}`})
		return
	}
	if err := h.svc.SetRead(c.Request.Context(), id, *req.Read); err != nil {
		respondError(c, "contact.SetRead", err)
		return
	}
	c.JSON(http.StatusOK, gin.H{"ok": true})
}

func (h *ContactHandler) Delete(c *gin.Context) {
	id, ok := parseID(c)
	if !ok {
		return
	}
	if err := h.svc.Delete(c.Request.Context(), id); err != nil {
		respondError(c, "contact.Delete", err)
		return
	}
	c.JSON(http.StatusOK, gin.H{"ok": true})
}
