package handler

import (
	"fmt"
	"net/http"
	"runtime/debug"

	"backend-portofolio/internal/core/ports"
	"backend-portofolio/internal/dto"

	"github.com/gin-gonic/gin"
)

// serverErrors receives unexpected server failures (500s and panics) so they
// show up in the admin next to browser errors. Set once at startup.
var serverErrors ports.ErrorLogService

// SetServerErrorSink makes respondError and Recovery report to svc.
func SetServerErrorSink(svc ports.ErrorLogService) { serverErrors = svc }

// Recovery turns a panic into a 500 and records it with its stack.
func Recovery() gin.HandlerFunc {
	return gin.CustomRecovery(func(c *gin.Context, rec any) {
		if serverErrors != nil {
			serverErrors.ReportServer("panic", fmt.Sprint(rec), string(debug.Stack()), c.Request.URL.Path)
		}
		c.AbortWithStatusJSON(http.StatusInternalServerError, gin.H{"error": "internal server error"})
	})
}

type ErrorReportHandler struct {
	svc ports.ErrorLogService
}

func NewErrorReportHandler(svc ports.ErrorLogService) *ErrorReportHandler {
	return &ErrorReportHandler{svc: svc}
}

// Report takes an error from a visitor's browser. Always 204 unless the
// body is unreadable: reporting must never bother the visitor.
func (h *ErrorReportHandler) Report(c *gin.Context) {
	var req dto.ClientErrorReq
	if err := c.ShouldBindJSON(&req); err != nil {
		c.Status(http.StatusBadRequest)
		return
	}
	if err := h.svc.ReportClient(c.Request.Context(), req, c.Request.UserAgent()); err != nil {
		respondError(c, "errors.Report", err)
		return
	}
	c.Status(http.StatusNoContent)
}

func (h *ErrorReportHandler) List(c *gin.Context) {
	list, err := h.svc.List(c.Request.Context())
	if err != nil {
		respondError(c, "errors.List", err)
		return
	}
	c.JSON(http.StatusOK, gin.H{"data": list})
}

func (h *ErrorReportHandler) Unresolved(c *gin.Context) {
	n, err := h.svc.UnresolvedCount(c.Request.Context())
	if err != nil {
		respondError(c, "errors.Unresolved", err)
		return
	}
	c.JSON(http.StatusOK, gin.H{"unresolved": n})
}

func (h *ErrorReportHandler) SetResolved(c *gin.Context) {
	id, ok := parseID(c)
	if !ok {
		return
	}
	var req struct {
		Resolved *bool `json:"resolved"`
	}
	if err := c.ShouldBindJSON(&req); err != nil || req.Resolved == nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": `invalid payload: expected {"resolved": true|false}`})
		return
	}
	if err := h.svc.SetResolved(c.Request.Context(), id, *req.Resolved); err != nil {
		respondError(c, "errors.SetResolved", err)
		return
	}
	c.JSON(http.StatusOK, gin.H{"ok": true})
}

func (h *ErrorReportHandler) Delete(c *gin.Context) {
	id, ok := parseID(c)
	if !ok {
		return
	}
	if err := h.svc.Delete(c.Request.Context(), id); err != nil {
		respondError(c, "errors.Delete", err)
		return
	}
	c.JSON(http.StatusOK, gin.H{"ok": true})
}

// DeleteResolved clears every resolved error.
func (h *ErrorReportHandler) DeleteResolved(c *gin.Context) {
	n, err := h.svc.DeleteResolved(c.Request.Context())
	if err != nil {
		respondError(c, "errors.DeleteResolved", err)
		return
	}
	c.JSON(http.StatusOK, gin.H{"deleted": n})
}
