package services

import (
	"backend-portofolio/internal/cache"
	"backend-portofolio/internal/core/domain"
	"backend-portofolio/internal/core/ports"
	"backend-portofolio/internal/dto"
	"backend-portofolio/internal/websocket"
	"context"
	"encoding/json"
	"regexp"
	"strconv"
	"strings"
	"time"
)

const (
	journalCachePrefix   = "public_journal"
	journalListCacheKey  = journalCachePrefix + "_list"
	journalSlugCacheKey  = journalCachePrefix + "_slug:"
	journalCacheTTL      = 5 * time.Minute
	journalDateLayout    = "2006-01-02"
	journalWordsPerMin   = 200
	journalSlugMaxLen    = 160
	journalTitleMaxLen   = 255
	journalPublicAPIPath = "/api/journal"
)

var journalSlugRe = regexp.MustCompile(`^[a-z0-9]+(?:-[a-z0-9]+)*$`)

var journalKinds = map[string]bool{
	domain.JournalKindCatatan:        true,
	domain.JournalKindPelajaran:      true,
	domain.JournalKindBehindTheBuild: true,
	domain.JournalKindRilis:          true,
}

var journalBlockTypes = map[string]bool{
	domain.JournalBlockParagraph: true,
	domain.JournalBlockHeading:   true,
	domain.JournalBlockQuote:     true,
	domain.JournalBlockList:      true,
	domain.JournalBlockCode:      true,
}

type journalService struct {
	repo ports.JournalRepository
}

func NewJournalService(repo ports.JournalRepository) ports.JournalService {
	return &journalService{repo: repo}
}

func (s *journalService) invalidateCache(slugs ...string) {
	cache.DelByPattern(journalCachePrefix + "*")
	hub := websocket.GetHub()
	hub.BroadcastEvent("change", journalPublicAPIPath)
	seen := map[string]bool{}
	for _, slug := range slugs {
		if slug != "" && !seen[slug] {
			seen[slug] = true
			hub.BroadcastEvent("change", journalPublicAPIPath+"/"+slug)
		}
	}
}

func (s *journalService) GetPublicList(ctx context.Context) ([]domain.JournalEntry, error) {
	if cached, err := cache.Get(journalListCacheKey); err == nil {
		var items []domain.JournalEntry
		if err := json.Unmarshal([]byte(cached), &items); err == nil {
			return items, nil
		}
	}

	items, err := s.repo.ListPublic(ctx)
	if err != nil {
		return nil, err
	}
	jsonData, _ := json.Marshal(items)
	cache.Set(journalListCacheKey, jsonData, journalCacheTTL)
	return items, nil
}

func (s *journalService) GetPublicBySlug(ctx context.Context, slug string) (*domain.JournalEntry, error) {
	slug = strings.ToLower(strings.TrimSpace(slug))
	key := journalSlugCacheKey + slug
	if cached, err := cache.Get(key); err == nil {
		var e domain.JournalEntry
		if err := json.Unmarshal([]byte(cached), &e); err == nil {
			return &e, nil
		}
	}

	e, err := s.repo.FindPublishedBySlug(ctx, slug)
	if err != nil {
		return nil, err
	}
	jsonData, _ := json.Marshal(e)
	cache.Set(key, jsonData, journalCacheTTL)
	return e, nil
}

func (s *journalService) GetAdminList(ctx context.Context) ([]domain.JournalEntry, error) {
	return s.repo.ListAdmin(ctx)
}

func (s *journalService) GetAdminByID(ctx context.Context, id uint) (*domain.JournalEntry, error) {
	return s.repo.FindByID(ctx, id)
}

func (s *journalService) CreateEntry(ctx context.Context, req dto.JournalReq) (*domain.JournalEntry, error) {
	e := &domain.JournalEntry{}
	if err := applyJournalReq(e, req); err != nil {
		return nil, err
	}
	now := time.Now()
	e.CreatedAt = now
	e.UpdatedAt = now
	if err := s.repo.Create(ctx, e); err != nil {
		return nil, err
	}
	s.invalidateCache(e.Slug)
	return e, nil
}

func (s *journalService) UpdateEntry(ctx context.Context, id uint, req dto.JournalReq) (*domain.JournalEntry, error) {
	e, err := s.repo.FindByID(ctx, id)
	if err != nil {
		return nil, err
	}
	oldSlug := e.Slug
	if err := applyJournalReq(e, req); err != nil {
		return nil, err
	}
	e.UpdatedAt = time.Now()
	if err := s.repo.Update(ctx, e); err != nil {
		return nil, err
	}
	s.invalidateCache(oldSlug, e.Slug)
	return e, nil
}

func (s *journalService) DeleteEntry(ctx context.Context, id uint) error {
	e, err := s.repo.FindByID(ctx, id)
	if err != nil {
		return err
	}
	if err := s.repo.Delete(ctx, id); err != nil {
		return err
	}
	s.invalidateCache(e.Slug)
	return nil
}

// applyJournalReq validates req and copies it onto e. It returns a
// *domain.ValidationError for client mistakes.
func applyJournalReq(e *domain.JournalEntry, req dto.JournalReq) error {
	slug := strings.TrimSpace(req.Slug)
	title := strings.TrimSpace(req.Title)
	kind := strings.TrimSpace(req.Kind)

	if title == "" {
		return domain.NewValidationError("title is required")
	}
	if len(title) > journalTitleMaxLen {
		return domain.NewValidationError("title must be at most 255 characters")
	}
	if err := ValidateJournalSlug(slug); err != nil {
		return err
	}
	if !journalKinds[kind] {
		return domain.NewValidationError(`kind must be one of "catatan", "pelajaran", "behind-the-build", "rilis"`)
	}
	date, err := time.Parse(journalDateLayout, strings.TrimSpace(req.Date))
	if err != nil {
		return domain.NewValidationError("date must be a valid date in YYYY-MM-DD format")
	}
	body, err := ValidateJournalBlocks(req.Body)
	if err != nil {
		return err
	}

	tags := make([]string, 0, len(req.Tags))
	for _, t := range req.Tags {
		if t = strings.TrimSpace(t); t != "" {
			tags = append(tags, t)
		}
	}

	readMinutes := req.ReadMinutes
	if readMinutes <= 0 {
		readMinutes = ComputeReadMinutes(body)
	}

	published := true
	if req.Published != nil {
		published = *req.Published
	}

	e.Slug = slug
	e.Title = title
	e.Excerpt = strings.TrimSpace(req.Excerpt)
	e.Kind = kind
	e.Date = date
	e.ReadMinutes = readMinutes
	e.Tags = tags
	e.Body = body
	e.Published = published
	return nil
}

// ValidateJournalSlug checks the slug is present, kebab-case and fits the column.
func ValidateJournalSlug(slug string) error {
	if slug == "" {
		return domain.NewValidationError("slug is required")
	}
	if len(slug) > journalSlugMaxLen {
		return domain.NewValidationError("slug must be at most 160 characters")
	}
	if !journalSlugRe.MatchString(slug) {
		return domain.NewValidationError("slug may only contain lowercase letters, numbers and single hyphens (e.g. my-first-post)")
	}
	return nil
}

// ValidateJournalBlocks checks every block has a known type and converts the
// request blocks to domain blocks. A nil/empty body yields an empty slice.
func ValidateJournalBlocks(in []dto.JournalBlockReq) ([]domain.JournalBlock, error) {
	out := make([]domain.JournalBlock, 0, len(in))
	for i, b := range in {
		t := strings.TrimSpace(b.T)
		if !journalBlockTypes[t] {
			return nil, domain.NewValidationError(
				`body block ` + strconv.Itoa(i+1) + ` has an invalid type; t must be one of "p", "h", "quote", "list", "code"`)
		}
		blk := domain.JournalBlock{T: t, Text: b.Text, Lang: strings.TrimSpace(b.Lang)}
		if len(b.Items) > 0 {
			blk.Items = append([]string(nil), b.Items...)
		}
		out = append(out, blk)
	}
	return out, nil
}

// ComputeReadMinutes estimates reading time from all block text and list
// items at ~200 words per minute, rounded up, minimum 1.
func ComputeReadMinutes(body []domain.JournalBlock) int {
	words := 0
	for _, b := range body {
		words += len(strings.Fields(b.Text))
		for _, it := range b.Items {
			words += len(strings.Fields(it))
		}
	}
	minutes := (words + journalWordsPerMin - 1) / journalWordsPerMin
	if minutes < 1 {
		minutes = 1
	}
	return minutes
}
