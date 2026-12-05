package services

import (
	"backend-portofolio/internal/cache"
	"backend-portofolio/internal/core/domain"
	"backend-portofolio/internal/core/ports"
	"backend-portofolio/internal/dto"
	"backend-portofolio/internal/websocket"
	"context"
	"encoding/json"
	"log"
	"regexp"
	"strings"
	"time"
	"unicode/utf8"
)

type projectService struct {
	repo ports.ProjectRepository
}

func NewProjectService(repo ports.ProjectRepository) ports.ProjectService {
	return &projectService{repo: repo}
}

var nonAlnum = regexp.MustCompile(`[^a-z0-9]+`)

func (s *projectService) normSlug(slug string) string {
	slug = strings.ToLower(strings.TrimSpace(slug))
	slug = nonAlnum.ReplaceAllString(slug, "-")
	return strings.Trim(slug, "-")
}

// truncate keeps at most `length` characters (PostgreSQL varchar(n) counts
// characters). Cutting by bytes could split a multi-byte character and make
// the insert fail on invalid UTF-8.
func (s *projectService) truncate(text string, length int) string {
	if utf8.RuneCountInString(text) <= length {
		return text
	}
	return string([]rune(text)[:length])
}

// parseDate reads RFC3339 or YYYY-MM-DD; empty means "no date".
func (s *projectService) parseDate(field, d string) (*time.Time, error) {
	d = strings.TrimSpace(d)
	if d == "" {
		return nil, nil
	}
	for _, layout := range []string{time.RFC3339, "2006-01-02"} {
		if t, err := time.Parse(layout, d); err == nil {
			return &t, nil
		}
	}
	return nil, domain.NewValidationError(field + " must be a date (YYYY-MM-DD)")
}

// validateProject checks the rules every saved project must meet.
func validateProject(p *domain.Project) error {
	switch {
	case p.Slug == "":
		return domain.NewValidationError("slug is required (letters and numbers)")
	case p.Title == "":
		return domain.NewValidationError("title is required")
	case p.Status != "published" && p.Status != "draft":
		return domain.NewValidationError(`status must be "published" or "draft"`)
	case p.StartDate != nil && p.EndDate != nil && p.EndDate.Before(*p.StartDate):
		return domain.NewValidationError("end_date must not be before start_date")
	}
	if err := validLinks(
		[2]string{"cover_url", p.CoverURL},
		[2]string{"repo_url", p.RepoURL},
		[2]string{"demo_url", p.DemoURL},
	); err != nil {
		return err
	}
	var gallery []string
	if p.GalleryJSON != "" && json.Unmarshal([]byte(p.GalleryJSON), &gallery) == nil {
		for _, g := range gallery {
			if err := validLink("gallery", g); err != nil {
				return err
			}
		}
	}
	return nil
}

func (s *projectService) toGalleryJSON(arr []string) string {
	if len(arr) == 0 {
		return "[]"
	}
	b, _ := json.Marshal(arr)
	return string(b)
}

func (s *projectService) invalidateCache(slug string) {
	cache.DelByPattern("project*")
	cache.DelByPattern("public_projects*")
	hub := websocket.GetHub()
	hub.BroadcastEvent("change", "/api/projects")
	if slug != "" {
		hub.BroadcastEvent("change", "/api/projects/"+slug)
	}
}

func (s *projectService) GetPublicList(ctx context.Context) ([]domain.Project, error) {
	return s.repo.FindAllPublic(ctx)
}

func (s *projectService) GetPublicBySlug(ctx context.Context, slug string) (*domain.Project, error) {
	slug = s.normSlug(slug)
	return s.repo.FindBySlug(ctx, slug)
}

func (s *projectService) GetAdminList(ctx context.Context) ([]domain.Project, error) {
	return s.repo.FindAllAdmin(ctx)
}

func (s *projectService) GetAdminByID(ctx context.Context, id uint) (*domain.Project, error) {
	return s.repo.FindByID(ctx, id)
}

func (s *projectService) CreateProject(ctx context.Context, req dto.CreateProjectReq) (*domain.Project, error) {
	maxOrder, err := s.repo.GetMaxSortOrder(ctx)
	if err != nil {
		log.Printf("Warning: GetMaxSortOrder failed: %v", err)
		maxOrder = 0
	}
	nextOrder := maxOrder + 1

	now := time.Now()
	startDate, err := s.parseDate("start_date", req.StartDate)
	if err != nil {
		return nil, err
	}
	endDate, err := s.parseDate("end_date", req.EndDate)
	if err != nil {
		return nil, err
	}

	p := domain.Project{
		Slug:        s.truncate(s.normSlug(req.Slug), 160),
		Title:       s.truncate(strings.TrimSpace(req.Title), 220),
		Summary:     s.truncate(strings.TrimSpace(req.Summary), 1000),
		Body:        req.Body,
		CoverURL:    s.truncate(strings.TrimSpace(req.CoverURL), 500),
		RepoURL:     s.truncate(strings.TrimSpace(req.RepoURL), 500),
		DemoURL:     s.truncate(strings.TrimSpace(req.DemoURL), 500),
		Role:        s.truncate(strings.TrimSpace(req.Role), 40),
		Status:      strings.TrimSpace(req.Status),
		IsFeatured:  req.IsFeatured,
		World:       s.truncate(strings.TrimSpace(req.World), 20),
		GalleryJSON: s.toGalleryJSON(req.Gallery),
		SortOrder:   &nextOrder,
		TechStack:   s.truncate(req.TechStack, 500),
		StartDate:   startDate,
		EndDate:     endDate,
		CreatedAt:   now,
		UpdatedAt:   now,
	}

	if p.Status == "" {
		p.Status = "published"
	}
	if err := validateProject(&p); err != nil {
		return nil, err
	}

	if err := s.repo.Create(ctx, &p); err != nil {
		log.Printf("DB Create Error: %v | Slug: %s", err, p.Slug)
		return nil, err
	}
	s.invalidateCache("")
	return &p, nil
}

func (s *projectService) UpdateProject(ctx context.Context, id uint, req dto.UpdateProjectReq) error {
	p, err := s.repo.FindByID(ctx, id)
	if err != nil {
		return err
	}

	if req.Slug != nil {
		p.Slug = s.truncate(s.normSlug(*req.Slug), 160)
	}
	if req.Title != nil {
		p.Title = s.truncate(strings.TrimSpace(*req.Title), 220)
	}
	if req.Summary != nil {
		p.Summary = s.truncate(strings.TrimSpace(*req.Summary), 1000)
	}
	if req.Body != nil {
		p.Body = *req.Body
	}
	if req.CoverURL != nil {
		p.CoverURL = s.truncate(strings.TrimSpace(*req.CoverURL), 500)
	}
	if req.RepoURL != nil {
		p.RepoURL = s.truncate(strings.TrimSpace(*req.RepoURL), 500)
	}
	if req.DemoURL != nil {
		p.DemoURL = s.truncate(strings.TrimSpace(*req.DemoURL), 500)
	}
	if req.Role != nil {
		p.Role = s.truncate(strings.TrimSpace(*req.Role), 40)
	}
	if req.Status != nil {
		p.Status = strings.TrimSpace(*req.Status)
	}
	if req.IsFeatured != nil {
		p.IsFeatured = *req.IsFeatured
	}
	if req.World != nil {
		p.World = s.truncate(strings.TrimSpace(*req.World), 20)
	}
	if req.Gallery != nil {
		p.GalleryJSON = s.toGalleryJSON(*req.Gallery)
	}
	if req.SortOrder != nil {
		p.SortOrder = req.SortOrder
	}
	if req.TechStack != nil {
		p.TechStack = s.truncate(*req.TechStack, 500)
	}
	if req.StartDate != nil {
		if p.StartDate, err = s.parseDate("start_date", *req.StartDate); err != nil {
			return err
		}
	}
	if req.EndDate != nil {
		if p.EndDate, err = s.parseDate("end_date", *req.EndDate); err != nil {
			return err
		}
	}
	if err := validateProject(p); err != nil {
		return err
	}
	p.UpdatedAt = time.Now()

	if err := s.repo.Update(ctx, p); err != nil {
		log.Printf("DB Update Error: %v", err)
		return err
	}
	s.invalidateCache(p.Slug)
	return nil
}

func (s *projectService) DeleteProject(ctx context.Context, id uint) error {
	if err := s.repo.Delete(ctx, id); err != nil {
		return err
	}
	s.invalidateCache("")
	return nil
}

func (s *projectService) ReorderProjects(ctx context.Context, req dto.ReorderReq) error {
	if err := s.repo.Reorder(ctx, req.Orders); err != nil {
		log.Printf("Failed to reorder projects: %v", err)
		return err
	}
	s.invalidateCache("")
	return nil
}
