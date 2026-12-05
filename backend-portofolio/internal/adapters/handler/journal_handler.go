package handler

import (
	"backend-portofolio/internal/core/domain"
	"backend-portofolio/internal/core/ports"
	"backend-portofolio/internal/dto"
	"net/http"
	"strconv"

	"github.com/gin-gonic/gin"
)

const journalDateLayout = "2006-01-02"

type JournalHandler struct {
	svc ports.JournalService
}

func NewJournalHandler(svc ports.JournalService) *JournalHandler {
	return &JournalHandler{svc: svc}
}

func nonNilTags(tags []string) []string {
	if tags == nil {
		return []string{}
	}
	return tags
}

func toJournalListItem(e domain.JournalEntry) dto.JournalListItem {
	return dto.JournalListItem{
		ID:          e.ID,
		Slug:        e.Slug,
		Title:       e.Title,
		Excerpt:     e.Excerpt,
		Kind:        e.Kind,
		Date:        e.Date.Format(journalDateLayout),
		ReadMinutes: e.ReadMinutes,
		Tags:        nonNilTags(e.Tags),
		Published:   e.Published,
		CreatedAt:   e.CreatedAt,
		UpdatedAt:   e.UpdatedAt,
	}
}

func toJournalDetail(e domain.JournalEntry) dto.JournalDetail {
	body := make([]dto.JournalBlockRes, 0, len(e.Body))
	for _, b := range e.Body {
		body = append(body, dto.JournalBlockRes{T: b.T, Text: b.Text, Items: b.Items, Lang: b.Lang})
	}
	return dto.JournalDetail{
		ID:          e.ID,
		Slug:        e.Slug,
		Title:       e.Title,
		Excerpt:     e.Excerpt,
		Kind:        e.Kind,
		Date:        e.Date.Format(journalDateLayout),
		ReadMinutes: e.ReadMinutes,
		Tags:        nonNilTags(e.Tags),
		Body:        body,
		Published:   e.Published,
		CreatedAt:   e.CreatedAt,
		UpdatedAt:   e.UpdatedAt,
	}
}

// ListPublic: GET /api/journal -> published entries without body.
func (h *JournalHandler) ListPublic(c *gin.Context) {
	items, err := h.svc.GetPublicList(c.Request.Context())
	if err != nil {
		respondError(c, "journal.GetPublicList", err)
		return
	}
	resp := make([]dto.JournalListItem, 0, len(items))
	for _, e := range items {
		resp = append(resp, toJournalListItem(e))
	}
	c.JSON(http.StatusOK, gin.H{"data": resp})
}

// GetBySlug: GET /api/journal/:slug -> published entry with body.
func (h *JournalHandler) GetBySlug(c *gin.Context) {
	e, err := h.svc.GetPublicBySlug(c.Request.Context(), c.Param("slug"))
	if err != nil {
		respondError(c, "journal.GetPublicBySlug", err)
		return
	}
	c.JSON(http.StatusOK, gin.H{"data": toJournalDetail(*e)})
}

// GetAdmin: GET /api/admin/journal/:id -> one entry, drafts included, for
// previewing a draft on the public page.
func (h *JournalHandler) GetAdmin(c *gin.Context) {
	id, ok := parseID(c)
	if !ok {
		return
	}
	e, err := h.svc.GetAdminByID(c.Request.Context(), id)
	if err != nil {
		respondError(c, "journal.GetAdminByID", err)
		return
	}
	c.JSON(http.StatusOK, gin.H{"data": toJournalDetail(*e)})
}

// ListAdmin: GET /api/admin/journal -> all entries (incl. drafts) with body.
func (h *JournalHandler) ListAdmin(c *gin.Context) {
	items, err := h.svc.GetAdminList(c.Request.Context())
	if err != nil {
		respondError(c, "journal.GetAdminList", err)
		return
	}
	resp := make([]dto.JournalDetail, 0, len(items))
	for _, e := range items {
		resp = append(resp, toJournalDetail(e))
	}
	c.JSON(http.StatusOK, gin.H{"data": resp})
}

func (h *JournalHandler) Create(c *gin.Context) {
	var req dto.JournalReq
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid body"})
		return
	}
	e, err := h.svc.CreateEntry(c.Request.Context(), req)
	if err != nil {
		respondError(c, "journal.CreateEntry", err)
		return
	}
	c.JSON(http.StatusCreated, gin.H{"data": toJournalDetail(*e)})
}

func (h *JournalHandler) Update(c *gin.Context) {
	id, err := strconv.ParseUint(c.Param("id"), 10, 32)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid id"})
		return
	}
	var req dto.JournalReq
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid body"})
		return
	}
	e, err := h.svc.UpdateEntry(c.Request.Context(), uint(id), req)
	if err != nil {
		respondError(c, "journal.UpdateEntry", err)
		return
	}
	c.JSON(http.StatusOK, gin.H{"data": toJournalDetail(*e)})
}

func (h *JournalHandler) Delete(c *gin.Context) {
	id, err := strconv.ParseUint(c.Param("id"), 10, 32)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid id"})
		return
	}
	if err := h.svc.DeleteEntry(c.Request.Context(), uint(id)); err != nil {
		respondError(c, "journal.DeleteEntry", err)
		return
	}
	c.JSON(http.StatusOK, gin.H{"ok": true})
}
