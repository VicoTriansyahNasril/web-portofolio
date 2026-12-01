package services

import (
	"backend-portofolio/internal/core/domain"
	"backend-portofolio/internal/dto"
	"context"
	"testing"
	"time"

	"gorm.io/gorm"
)

// fakeExperienceRepo is an in-memory ports.ExperienceRepository.
type fakeExperienceRepo struct {
	items      map[uint]domain.Experience
	public     []domain.Experience
	admin      []domain.Experience
	listErr    error
	maxOrder   int
	maxErr     error
	createErr  error
	reorderErr error

	created   []domain.Experience
	updated   []domain.Experience
	reordered []dto.ReorderItem
}

func newFakeExperienceRepo() *fakeExperienceRepo {
	return &fakeExperienceRepo{items: map[uint]domain.Experience{}}
}

func (r *fakeExperienceRepo) ListPublic(context.Context) ([]domain.Experience, error) {
	return r.public, r.listErr
}

func (r *fakeExperienceRepo) ListAdmin(context.Context) ([]domain.Experience, error) {
	return r.admin, nil
}

func (r *fakeExperienceRepo) Create(_ context.Context, e *domain.Experience) error {
	if r.createErr != nil {
		return r.createErr
	}
	e.ID = uint(len(r.items) + 1)
	r.items[e.ID] = *e
	r.created = append(r.created, *e)
	return nil
}

func (r *fakeExperienceRepo) Update(_ context.Context, e *domain.Experience) error {
	if _, ok := r.items[e.ID]; !ok {
		return gorm.ErrRecordNotFound
	}
	r.items[e.ID] = *e
	r.updated = append(r.updated, *e)
	return nil
}

func (r *fakeExperienceRepo) Delete(_ context.Context, id uint) error {
	if _, ok := r.items[id]; !ok {
		return gorm.ErrRecordNotFound
	}
	delete(r.items, id)
	return nil
}

func (r *fakeExperienceRepo) Reorder(_ context.Context, orders []dto.ReorderItem) error {
	if r.reorderErr != nil {
		return r.reorderErr
	}
	r.reordered = orders
	return nil
}

func (r *fakeExperienceRepo) GetMaxSortOrder(context.Context) (int, error) {
	return r.maxOrder, r.maxErr
}

func validExperienceReq() dto.ExperienceReq {
	return dto.ExperienceReq{
		Type: "work", Title: "Backend Engineer", EntityName: "Acme", Location: "Jakarta",
		Description: "APIs", StartDate: "2022-01-01T00:00:00Z",
	}
}

func TestExperienceCreate(t *testing.T) {
	repo := newFakeExperienceRepo()
	repo.maxOrder = 2
	svc := NewExperienceService(repo)
	ctx := context.Background()

	// Ongoing role: no end date (nil or empty string).
	req := validExperienceReq()
	if err := svc.CreateExperience(ctx, req); err != nil {
		t.Fatal(err)
	}
	req.EndDate = ptrOf("")
	if err := svc.CreateExperience(ctx, req); err != nil {
		t.Fatal(err)
	}
	req.EndDate = ptrOf("2023-06-30T00:00:00+07:00")
	if err := svc.CreateExperience(ctx, req); err != nil {
		t.Fatal(err)
	}

	if len(repo.created) != 3 {
		t.Fatalf("want 3 creates, got %d", len(repo.created))
	}
	e := repo.created[0]
	if e.Type != "work" || e.Title != "Backend Engineer" || e.EntityName != "Acme" ||
		e.Location != "Jakarta" || e.Description != "APIs" {
		t.Errorf("fields not copied: %+v", e)
	}
	if !e.StartDate.Equal(time.Date(2022, 1, 1, 0, 0, 0, 0, time.UTC)) {
		t.Errorf("start date = %v", e.StartDate)
	}
	if e.SortOrder != 3 {
		t.Errorf("new experience must be appended after max sort order 2, got %d", e.SortOrder)
	}
	if e.CreatedAt.IsZero() || e.UpdatedAt.IsZero() {
		t.Error("timestamps not set")
	}
	if repo.created[0].EndDate != nil || repo.created[1].EndDate != nil {
		t.Error("nil/empty end_date must be stored as nil (ongoing)")
	}
	want := time.Date(2023, 6, 30, 0, 0, 0, 0, time.FixedZone("", 7*3600))
	if end := repo.created[2].EndDate; end == nil || !end.Equal(want) {
		t.Errorf("end date = %v, want %v", end, want)
	}
}

func TestExperienceCreateSortOrderFallbackAndRepoError(t *testing.T) {
	repo := newFakeExperienceRepo()
	repo.maxOrder = 5
	repo.maxErr = errCrudRepo
	svc := NewExperienceService(repo)
	if err := svc.CreateExperience(context.Background(), validExperienceReq()); err != nil {
		t.Fatal(err)
	}
	if repo.created[0].SortOrder != 1 {
		t.Errorf("GetMaxSortOrder failure must fall back to 1, got %d", repo.created[0].SortOrder)
	}
	repo.createErr = errCrudRepo
	wantRepoErr(t, svc.CreateExperience(context.Background(), validExperienceReq()))
}

func TestExperienceDateValidation(t *testing.T) {
	// Only RFC3339 is accepted (the admin form sends ISO timestamps).
	badStart := []string{"", "01/01/2022", "garbage", "2022-13-01T00:00:00Z", "2022-02-30"}
	badEnd := []string{"30/06/2023", "nope", "2023-02-30T00:00:00Z"}

	for _, op := range []string{"create", "update"} {
		repo := newFakeExperienceRepo()
		repo.items[1] = domain.Experience{ID: 1}
		svc := NewExperienceService(repo)
		call := func(req dto.ExperienceReq) error {
			if op == "create" {
				return svc.CreateExperience(context.Background(), req)
			}
			return svc.UpdateExperience(context.Background(), 1, req)
		}

		for _, s := range badStart {
			req := validExperienceReq()
			req.StartDate = s
			err := call(req)
			if !isValidationErr(err) || err.Error() != "invalid start_date" {
				t.Errorf("%s start %q: want validation error 'invalid start_date', got %v", op, s, err)
			}
		}
		for _, e := range badEnd {
			req := validExperienceReq()
			req.EndDate = ptrOf(e)
			err := call(req)
			if !isValidationErr(err) || err.Error() != "invalid end_date" {
				t.Errorf("%s end %q: want validation error 'invalid end_date', got %v", op, e, err)
			}
		}
		if len(repo.created) != 0 || len(repo.updated) != 0 {
			t.Errorf("%s: invalid input must not reach the repo", op)
		}
	}
}

func TestExperienceUpdate(t *testing.T) {
	repo := newFakeExperienceRepo()
	repo.items[4] = domain.Experience{ID: 4, Title: "Old"}
	svc := NewExperienceService(repo)
	ctx := context.Background()

	req := validExperienceReq()
	req.Title = "New"
	req.EndDate = ptrOf("2024-01-01T00:00:00Z")
	if err := svc.UpdateExperience(ctx, 4, req); err != nil {
		t.Fatal(err)
	}
	got := repo.updated[0]
	if got.ID != 4 || got.Title != "New" || got.EndDate == nil || got.UpdatedAt.IsZero() {
		t.Errorf("update not applied: %+v", got)
	}

	wantNotFound(t, svc.UpdateExperience(ctx, 99, validExperienceReq()))
}

func TestExperienceListsDeleteReorder(t *testing.T) {
	repo := newFakeExperienceRepo()
	repo.public = []domain.Experience{{ID: 1}}
	repo.admin = []domain.Experience{{ID: 1}, {ID: 2}}
	repo.items[1] = domain.Experience{ID: 1}
	svc := NewExperienceService(repo)
	ctx := context.Background()

	pub, err := svc.GetPublicExperiences(ctx)
	if err != nil || len(pub) != 1 {
		t.Errorf("public list must come from ListPublic: %+v %v", pub, err)
	}
	adm, _ := svc.GetAdminExperiences(ctx)
	if len(adm) != 2 {
		t.Errorf("admin list must come from ListAdmin: %+v", adm)
	}
	repo.listErr = errCrudRepo
	_, err = svc.GetPublicExperiences(ctx)
	wantRepoErr(t, err)

	if err := svc.DeleteExperience(ctx, 1); err != nil {
		t.Fatal(err)
	}
	wantNotFound(t, svc.DeleteExperience(ctx, 1))

	orders := []dto.ReorderItem{{ID: 2, SortOrder: 1}}
	if err := svc.ReorderExperiences(ctx, dto.ReorderReq{Orders: orders}); err != nil {
		t.Fatal(err)
	}
	if len(repo.reordered) != 1 || repo.reordered[0] != orders[0] {
		t.Errorf("orders not passed through: %+v", repo.reordered)
	}
	repo.reorderErr = errCrudRepo
	wantRepoErr(t, svc.ReorderExperiences(ctx, dto.ReorderReq{Orders: orders}))
}
