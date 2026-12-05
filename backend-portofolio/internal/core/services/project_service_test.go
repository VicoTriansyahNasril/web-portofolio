package services

import (
	"backend-portofolio/internal/core/domain"
	"backend-portofolio/internal/dto"
	"context"
	"strings"
	"testing"
	"time"
	"unicode/utf8"

	"gorm.io/gorm"
)

// fakeProjectRepo is an in-memory ports.ProjectRepository. Public/admin lists
// are returned as configured so the tests can check which query the service
// uses; the status filter itself is SQL in projectRepo and not covered here.
type fakeProjectRepo struct {
	items      map[uint]*domain.Project
	nextID     uint
	maxOrder   int
	maxErr     error
	createErr  error
	updateErr  error
	reorderErr error

	public, admin []domain.Project
	slugAsked     string
	created       []domain.Project
	updated       []domain.Project
	reordered     []dto.ReorderItem
}

func newFakeProjectRepo() *fakeProjectRepo {
	return &fakeProjectRepo{items: map[uint]*domain.Project{}, nextID: 1}
}

func (r *fakeProjectRepo) Create(_ context.Context, p *domain.Project) error {
	if r.createErr != nil {
		return r.createErr
	}
	p.ID = r.nextID
	r.nextID++
	cp := *p
	r.items[p.ID] = &cp
	r.created = append(r.created, cp)
	return nil
}

func (r *fakeProjectRepo) Update(_ context.Context, p *domain.Project) error {
	if r.updateErr != nil {
		return r.updateErr
	}
	if _, ok := r.items[p.ID]; !ok {
		return gorm.ErrRecordNotFound
	}
	cp := *p
	r.items[p.ID] = &cp
	r.updated = append(r.updated, cp)
	return nil
}

func (r *fakeProjectRepo) Delete(_ context.Context, id uint) error {
	if _, ok := r.items[id]; !ok {
		return gorm.ErrRecordNotFound
	}
	delete(r.items, id)
	return nil
}

func (r *fakeProjectRepo) FindByID(_ context.Context, id uint) (*domain.Project, error) {
	p, ok := r.items[id]
	if !ok {
		return nil, gorm.ErrRecordNotFound
	}
	cp := *p
	return &cp, nil
}

func (r *fakeProjectRepo) FindBySlug(_ context.Context, slug string) (*domain.Project, error) {
	r.slugAsked = slug
	for _, p := range r.items {
		if p.Slug == slug && p.Status == "published" {
			cp := *p
			return &cp, nil
		}
	}
	return nil, gorm.ErrRecordNotFound
}

func (r *fakeProjectRepo) FindAllPublic(context.Context) ([]domain.Project, error) {
	return r.public, nil
}

func (r *fakeProjectRepo) FindAllAdmin(context.Context) ([]domain.Project, error) {
	return r.admin, nil
}

func (r *fakeProjectRepo) GetMaxSortOrder(context.Context) (int, error) {
	return r.maxOrder, r.maxErr
}

func (r *fakeProjectRepo) Reorder(_ context.Context, orders []dto.ReorderItem) error {
	if r.reorderErr != nil {
		return r.reorderErr
	}
	r.reordered = orders
	return nil
}

func TestProjectNormSlug(t *testing.T) {
	s := &projectService{}
	cases := map[string]string{
		"hello-world":           "hello-world",
		"  Hello World  ":       "hello-world",
		"My_Cool  Project!!":    "my-cool-project",
		"--a--b--":              "a-b",
		"Rilis v2.0 / Admin":    "rilis-v2-0-admin",
		"Café Déjà":             "caf-d-j",
		"":                      "",
		"!!!":                   "",
		"ALREADY-normal-123-ok": "already-normal-123-ok",
	}
	for in, want := range cases {
		if got := s.normSlug(in); got != want {
			t.Errorf("normSlug(%q) = %q, want %q", in, got, want)
		}
	}
}

func TestProjectParseDate(t *testing.T) {
	s := &projectService{}
	if d, err := s.parseDate("start_date", " "); d != nil || err != nil {
		t.Errorf("empty date must be nil without error, got %v %v", d, err)
	}
	if d, _ := s.parseDate("start_date", "2024-03-01"); d == nil || d.Format("2006-01-02") != "2024-03-01" {
		t.Errorf("YYYY-MM-DD not parsed: %v", d)
	}
	if d, _ := s.parseDate("start_date", "2024-03-01T10:20:30Z"); d == nil || !d.Equal(time.Date(2024, 3, 1, 10, 20, 30, 0, time.UTC)) {
		t.Errorf("RFC3339 not parsed: %v", d)
	}
	for _, bad := range []string{"01/03/2024", "2024-13-01", "garbage"} {
		if d, err := s.parseDate("start_date", bad); d != nil || !isValidationErr(err) {
			t.Errorf("parseDate(%q) = %v, %v; want a ValidationError", bad, d, err)
		}
	}
}

func TestProjectCreateNormalisesAndDefaults(t *testing.T) {
	repo := newFakeProjectRepo()
	repo.maxOrder = 4
	svc := NewProjectService(repo)

	before := time.Now()
	p, err := svc.CreateProject(context.Background(), dto.CreateProjectReq{
		Slug:      "  My Cool_Project ",
		Title:     "  Title  ",
		Summary:   " sum ",
		Body:      "  body kept as-is  ",
		CoverURL:  " https://x/c.png ",
		Role:      " Backend ",
		World:     " mars ",
		StartDate: "2024-03-01",
		EndDate:   "2024-06-01T00:00:00Z",
	})
	if err != nil {
		t.Fatal(err)
	}
	if p.ID == 0 || len(repo.created) != 1 {
		t.Fatalf("project not created through repo: %+v", p)
	}
	if p.Slug != "my-cool-project" || p.Title != "Title" || p.Summary != "sum" ||
		p.CoverURL != "https://x/c.png" || p.Role != "Backend" || p.World != "mars" {
		t.Errorf("fields not normalised: %+v", p)
	}
	if p.Body != "  body kept as-is  " {
		t.Errorf("body must not be trimmed, got %q", p.Body)
	}
	if p.Status != "published" {
		t.Errorf("empty status must default to published, got %q", p.Status)
	}
	if p.GalleryJSON != "[]" {
		t.Errorf("nil gallery must be [], got %q", p.GalleryJSON)
	}
	if p.SortOrder == nil || *p.SortOrder != 5 {
		t.Errorf("new project must be appended after max sort order 4, got %v", p.SortOrder)
	}
	if p.StartDate == nil || p.StartDate.Format("2006-01-02") != "2024-03-01" ||
		p.EndDate == nil || p.EndDate.Format("2006-01-02") != "2024-06-01" {
		t.Errorf("dates not parsed: %v %v", p.StartDate, p.EndDate)
	}
	if p.CreatedAt.Before(before) || !p.UpdatedAt.Equal(p.CreatedAt) {
		t.Errorf("timestamps not set: %v %v", p.CreatedAt, p.UpdatedAt)
	}
}

func TestProjectCreateKeepsExplicitValues(t *testing.T) {
	repo := newFakeProjectRepo()
	svc := NewProjectService(repo)

	p, err := svc.CreateProject(context.Background(), dto.CreateProjectReq{
		Slug: "a", Title: "A", Summary: "s", Status: "draft", IsFeatured: true,
		Gallery: []string{"https://x/1.png", "https://x/2.png"}, StartDate: "2024-01-15",
	})
	if err != nil {
		t.Fatal(err)
	}
	if p.Status != "draft" || !p.IsFeatured {
		t.Errorf("explicit status/featured lost: %+v", p)
	}
	if p.GalleryJSON != `["https://x/1.png","https://x/2.png"]` {
		t.Errorf("gallery json = %q", p.GalleryJSON)
	}
	if p.StartDate == nil || p.StartDate.Format("2006-01-02") != "2024-01-15" || p.EndDate != nil {
		t.Errorf("start date / empty end date wrong: %v %v", p.StartDate, p.EndDate)
	}
	if *p.SortOrder != 1 {
		t.Errorf("first project sort order = %d, want 1", *p.SortOrder)
	}
}

func TestProjectCreateTruncatesToColumnSizes(t *testing.T) {
	repo := newFakeProjectRepo()
	svc := NewProjectService(repo)
	long := func(n int) string { return strings.Repeat("a", n) }
	longURL := "https://x.co/" + long(600)

	p, err := svc.CreateProject(context.Background(), dto.CreateProjectReq{
		Slug: long(200), Title: long(300), Summary: long(1200), CoverURL: longURL,
		RepoURL: longURL, DemoURL: longURL, Role: long(50), World: long(30), TechStack: long(700),
	})
	if err != nil {
		t.Fatal(err)
	}
	checks := map[string][2]int{
		"slug": {len(p.Slug), 160}, "title": {len(p.Title), 220}, "summary": {len(p.Summary), 1000},
		"cover_url": {len(p.CoverURL), 500}, "repo_url": {len(p.RepoURL), 500}, "demo_url": {len(p.DemoURL), 500},
		"role": {len(p.Role), 40}, "world": {len(p.World), 20}, "tech_stack": {len(p.TechStack), 500},
	}
	for f, c := range checks {
		if c[0] != c[1] {
			t.Errorf("%s length = %d, want %d", f, c[0], c[1])
		}
	}
}

// Regression: truncate used to cut at a byte offset, splitting a multi-byte
// rune at the limit into invalid UTF-8 (PostgreSQL then rejected the insert).
func TestProjectTruncateKeepsValidUTF8(t *testing.T) {
	s := &projectService{}
	got := s.truncate(strings.Repeat("a", 219)+"éé", 220)
	if !utf8.ValidString(got) || utf8.RuneCountInString(got) != 220 || !strings.HasSuffix(got, "é") {
		t.Errorf("truncate = %q (%d runes), want 219 a + é", got, utf8.RuneCountInString(got))
	}
	if got := s.truncate("héllo", 10); got != "héllo" {
		t.Errorf("short text changed: %q", got)
	}
}

func TestProjectCreateSortOrderFallbackAndRepoError(t *testing.T) {
	repo := newFakeProjectRepo()
	repo.maxOrder = 9
	repo.maxErr = errCrudRepo
	svc := NewProjectService(repo)
	p, err := svc.CreateProject(context.Background(), dto.CreateProjectReq{Slug: "a", Title: "A", Summary: "s"})
	if err != nil {
		t.Fatal(err)
	}
	if *p.SortOrder != 1 {
		t.Errorf("GetMaxSortOrder failure must fall back to sort order 1, got %d", *p.SortOrder)
	}

	repo.createErr = errCrudRepo
	p, err = svc.CreateProject(context.Background(), dto.CreateProjectReq{Slug: "b", Title: "B", Summary: "s"})
	wantRepoErr(t, err)
	if p != nil {
		t.Errorf("no project must be returned on create failure, got %+v", p)
	}
}

func TestProjectPublicListsAndSlugLookup(t *testing.T) {
	repo := newFakeProjectRepo()
	repo.public = []domain.Project{{ID: 1, Status: "published"}}
	repo.admin = []domain.Project{{ID: 1, Status: "published"}, {ID: 2, Status: "draft"}}
	repo.items[1] = &domain.Project{ID: 1, Slug: "hello-world", Status: "published"}
	repo.items[2] = &domain.Project{ID: 2, Slug: "secret", Status: "draft"}
	svc := NewProjectService(repo)
	ctx := context.Background()

	pub, _ := svc.GetPublicList(ctx)
	if len(pub) != 1 || pub[0].ID != 1 {
		t.Errorf("public list must come from FindAllPublic, got %+v", pub)
	}
	adm, _ := svc.GetAdminList(ctx)
	if len(adm) != 2 {
		t.Errorf("admin list must come from FindAllAdmin, got %+v", adm)
	}

	p, err := svc.GetPublicBySlug(ctx, "  Hello World ")
	if err != nil || p.ID != 1 || repo.slugAsked != "hello-world" {
		t.Errorf("slug must be normalised before lookup: asked %q, got %+v %v", repo.slugAsked, p, err)
	}
	_, err = svc.GetPublicBySlug(ctx, "secret")
	wantNotFound(t, err)

	got, err := svc.GetAdminByID(ctx, 2)
	if err != nil || got.Slug != "secret" {
		t.Errorf("admin by id must return drafts too: %+v %v", got, err)
	}
	_, err = svc.GetAdminByID(ctx, 99)
	wantNotFound(t, err)
}

func TestProjectUpdatePartial(t *testing.T) {
	repo := newFakeProjectRepo()
	start := time.Date(2023, 1, 1, 0, 0, 0, 0, time.UTC)
	orig := domain.Project{
		ID: 7, Slug: "old", Title: "Old", Summary: "keep me", Body: "body", Status: "published",
		GalleryJSON: `["x"]`, SortOrder: ptrOf(3), StartDate: &start, TechStack: "go",
		UpdatedAt: time.Date(2020, 1, 1, 0, 0, 0, 0, time.UTC),
	}
	repo.items[7] = &orig
	svc := NewProjectService(repo)

	err := svc.UpdateProject(context.Background(), 7, dto.UpdateProjectReq{
		Slug:       ptrOf(" New Slug "),
		Title:      ptrOf("  New  "),
		Status:     ptrOf(" draft "),
		IsFeatured: ptrOf(true),
		Gallery:    ptrOf([]string{}),
		SortOrder:  ptrOf(1),
		StartDate:  ptrOf(""),
		EndDate:    ptrOf("2024-02-02"),
	})
	if err != nil {
		t.Fatal(err)
	}
	got := repo.items[7]
	if got.Slug != "new-slug" || got.Title != "New" || got.Status != "draft" || !got.IsFeatured {
		t.Errorf("set fields not applied/normalised: %+v", got)
	}
	if got.Summary != "keep me" || got.Body != "body" || got.TechStack != "go" {
		t.Errorf("nil fields must be left untouched: %+v", got)
	}
	if got.GalleryJSON != "[]" {
		t.Errorf("empty gallery must clear to [], got %q", got.GalleryJSON)
	}
	if got.SortOrder == nil || *got.SortOrder != 1 {
		t.Errorf("sort order not applied: %v", got.SortOrder)
	}
	if got.StartDate != nil {
		t.Errorf("empty start_date must clear the date, got %v", got.StartDate)
	}
	if got.EndDate == nil || got.EndDate.Format("2006-01-02") != "2024-02-02" {
		t.Errorf("end date not parsed: %v", got.EndDate)
	}
	if !got.UpdatedAt.After(orig.UpdatedAt) {
		t.Errorf("updated_at not bumped: %v", got.UpdatedAt)
	}
}

func TestProjectUpdateErrors(t *testing.T) {
	repo := newFakeProjectRepo()
	svc := NewProjectService(repo)
	ctx := context.Background()

	wantNotFound(t, svc.UpdateProject(ctx, 42, dto.UpdateProjectReq{Title: ptrOf("x")}))
	if len(repo.updated) != 0 {
		t.Error("missing project must not reach repo.Update")
	}

	repo.items[1] = &domain.Project{ID: 1, Slug: "a", Status: "published"}
	repo.updateErr = errCrudRepo
	wantRepoErr(t, svc.UpdateProject(ctx, 1, dto.UpdateProjectReq{Title: ptrOf("x")}))
}

func TestProjectDeleteAndReorder(t *testing.T) {
	repo := newFakeProjectRepo()
	repo.items[1] = &domain.Project{ID: 1}
	svc := NewProjectService(repo)
	ctx := context.Background()

	if err := svc.DeleteProject(ctx, 1); err != nil {
		t.Fatal(err)
	}
	if _, ok := repo.items[1]; ok {
		t.Error("project not deleted")
	}
	wantNotFound(t, svc.DeleteProject(ctx, 1))

	orders := []dto.ReorderItem{{ID: 3, SortOrder: 1}, {ID: 1, SortOrder: 2}}
	if err := svc.ReorderProjects(ctx, dto.ReorderReq{Orders: orders}); err != nil {
		t.Fatal(err)
	}
	if len(repo.reordered) != 2 || repo.reordered[0] != orders[0] || repo.reordered[1] != orders[1] {
		t.Errorf("orders not passed through: %+v", repo.reordered)
	}
	repo.reorderErr = errCrudRepo
	wantRepoErr(t, svc.ReorderProjects(ctx, dto.ReorderReq{Orders: orders}))
}
