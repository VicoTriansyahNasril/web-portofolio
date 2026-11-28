package handler

import (
	"backend-portofolio/internal/core/ports"
	"backend-portofolio/internal/dto"
	"backend-portofolio/internal/visitor"
	"net/http"

	"github.com/gin-gonic/gin"
)

type AnalyticsHandler struct {
	svc ports.AnalyticsService
}

func NewAnalyticsHandler(svc ports.AnalyticsService) *AnalyticsHandler {
	return &AnalyticsHandler{svc: svc}
}

func (h *AnalyticsHandler) TrackVisit(c *gin.Context) {
	var req dto.TrackVisitReq
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid body"})
		return
	}
	path, ok := visitor.CleanPath(req.Path)
	if !ok {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid path"})
		return
	}

	if err := h.svc.TrackVisitor(c.Request.Context(), req.VisitorID, c.ClientIP(), c.Request.UserAgent(), path); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to track"})
		return
	}
	c.Status(http.StatusOK)
}

func (h *AnalyticsHandler) GetVisitorsSummary(c *gin.Context) {
	summary, err := h.svc.GetVisitorsSummary(c.Request.Context())
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "internal error"})
		return
	}
	c.JSON(http.StatusOK, summary)
}

func (h *AnalyticsHandler) GetVisitorDetail(c *gin.Context) {
	hash := c.Param("visitorHash")
	detail, err := h.svc.GetVisitorDetail(c.Request.Context(), hash)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "internal error"})
		return
	}
	if detail == nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "visitor not found"})
		return
	}
	c.JSON(http.StatusOK, detail)
}

// GetPresence lists who is on the site right now (admin only).
func (h *AnalyticsHandler) GetPresence(c *gin.Context) {
	list, err := h.svc.GetPresence(c.Request.Context())
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "internal error"})
		return
	}
	c.JSON(http.StatusOK, gin.H{"data": list})
}

func (h *AnalyticsHandler) GetPublicStats(c *gin.Context) {
	stats, err := h.svc.GetPublicStats(c.Request.Context())
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "internal error"})
		return
	}
	c.JSON(http.StatusOK, stats)
}
