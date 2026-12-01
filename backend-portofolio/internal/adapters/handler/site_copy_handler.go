package handler

import (
	"backend-portofolio/internal/core/ports"
	"net/http"

	"github.com/gin-gonic/gin"
)

type SiteCopyHandler struct {
	svc ports.SiteCopyService
}

func NewSiteCopyHandler(svc ports.SiteCopyService) *SiteCopyHandler {
	return &SiteCopyHandler{svc: svc}
}

type siteCopyReq struct {
	Texts map[string]string `json:"texts"`
}

// Get serves the edited site texts: {"texts": {...}, "updated_at": ...}.
func (h *SiteCopyHandler) Get(c *gin.Context) {
	sc, err := h.svc.GetSiteCopy(c.Request.Context())
	if err != nil {
		respondError(c, "siteCopy.Get", err)
		return
	}
	c.JSON(http.StatusOK, sc)
}

// Update replaces every edited text; keys left out go back to their default.
func (h *SiteCopyHandler) Update(c *gin.Context) {
	var req siteCopyReq
	if err := c.ShouldBindJSON(&req); err != nil || req.Texts == nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": `invalid payload: expected {"texts": {...}}`})
		return
	}
	sc, err := h.svc.UpdateSiteCopy(c.Request.Context(), req.Texts)
	if err != nil {
		respondError(c, "siteCopy.Update", err)
		return
	}
	c.JSON(http.StatusOK, sc)
}
