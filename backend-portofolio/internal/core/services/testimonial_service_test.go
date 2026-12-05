package services

import (
	"backend-portofolio/internal/core/domain"
	"backend-portofolio/internal/dto"
	"context"
	"testing"

	"gorm.io/gorm"
)

// fakeTestimonialRepo is an in-memory ports.TestimonialRepository. Public and
// admin lists are configured directly; the is_visible filter is SQL in
// testimonialRepo and not covered here.
type fakeTestimonialRepo struct {
	items      map[uint]*domain.Testimonial
	public     []domain.Testimonial
	admin      []domain.Testimonial
	maxOrder   int
	maxErr     error
	createErr  error
	updateErr  error
	reorderErr error

	created   []domain.Testimonial
	updated   []domain.Testimonial
	reordered []dto.ReorderItem
}

func newFakeTestimonialRepo() *fakeTestimonialRepo {
	return &fakeTestimonialRepo{items: map[uint]*domain.Testimonial{}}
}

func (r *fakeTestimonialRepo) ListPublic(context.Context) ([]domain.Testimonial, error) {
	return r.public, nil
}

func (r *fakeTestimonialRepo) ListAdmin(context.Context) ([]domain.Testimonial, error) {
	return r.admin, nil
}

func (r *fakeTestimonialRepo) FindByID(_ context.Context, id uint) (*domain.Testimonial, error) {
	t, ok := r.items[id]
	if !ok {
		return nil, gorm.ErrRecordNotFound
	}
	cp := *t
	return &cp, nil
}

func (r *fakeTestimonialRepo) Create(_ context.Context, t *domain.Testimonial) error {
	if r.createErr != nil {
		return r.createErr
	}
	t.ID = uint(len(r.items) + 1)
	cp := *t
	r.items[t.ID] = &cp
	r.created = append(r.created, cp)
	return nil
}

func (r *fakeTestimonialRepo) Update(_ context.Context, t *domain.Testimonial) error {
	if r.updateErr != nil {
		return r.updateErr
	}
	cp := *t
	r.items[t.ID] = &cp
	r.updated = append(r.updated, cp)
	return nil
}

func (r *fakeTestimonialRepo) Delete(_ context.Context, id uint) error {
	if _, ok := r.items[id]; !ok {
		return gorm.ErrRecordNotFound
	}
	delete(r.items, id)
	return nil
}

func (r *fakeTestimonialRepo) Reorder(_ context.Context, orders []dto.ReorderItem) error {
	if r.reorderErr != nil {
		return r.reorderErr
	}
	r.reordered = orders
	return nil
}

func (r *fakeTestimonialRepo) GetMaxSortOrder(context.Context) (int, error) {
	return r.maxOrder, r.maxErr
}

func TestTestimonialCreateDefaults(t *testing.T) {
	repo := newFakeTestimonialRepo()
	repo.maxOrder = 2
	svc := NewTestimonialService(repo)

	err := svc.CreateTestimonial(context.Background(), dto.TestimonialReq{
		Name: "Budi", Role: "CTO", Company: "Acme", AvatarURL: "https://x/a.png", Content: "Great",
	})
	if err != nil {
		t.Fatal(err)
	}
	got := repo.created[0]
	if got.Name != "Budi" || got.Role != "CTO" || got.Company != "Acme" ||
		got.AvatarURL != "https://x/a.png" || got.Content != "Great" {
		t.Errorf("fields not copied: %+v", got)
	}
	if got.Rating != 5 {
		t.Errorf("missing rating must default to 5, got %d", got.Rating)
	}
	if !got.IsVisible {
		t.Error("missing is_visible must default to true")
	}
	if got.SortOrder == nil || *got.SortOrder != 3 {
		t.Errorf("new testimonial must be appended after max sort order 2, got %v", got.SortOrder)
	}
}

func TestTestimonialCreateExplicitValues(t *testing.T) {
	repo := newFakeTestimonialRepo()
	svc := NewTestimonialService(repo)

	err := svc.CreateTestimonial(context.Background(), dto.TestimonialReq{
		Name: "Sari", Content: "Ok", Rating: ptrOf(3), IsVisible: ptrOf(false), SortOrder: ptrOf(99),
	})
	if err != nil {
		t.Fatal(err)
	}
	got := repo.created[0]
	if got.Rating != 3 || got.IsVisible {
		t.Errorf("explicit rating 3 / is_visible false must be kept: %+v", got)
	}
	if *got.SortOrder != 1 {
		t.Errorf("client sort order must be ignored on create (append last), got %d", *got.SortOrder)
	}
}

func TestTestimonialCreateRepoErrors(t *testing.T) {
	// Unlike the other services, a GetMaxSortOrder failure aborts the create.
	repo := newFakeTestimonialRepo()
	repo.maxErr = errCrudRepo
	svc := NewTestimonialService(repo)
	wantRepoErr(t, svc.CreateTestimonial(context.Background(), dto.TestimonialReq{Name: "a", Content: "b"}))
	if len(repo.created) != 0 {
		t.Error("create must not run when GetMaxSortOrder fails")
	}

	repo.maxErr = nil
	repo.createErr = errCrudRepo
	wantRepoErr(t, svc.CreateTestimonial(context.Background(), dto.TestimonialReq{Name: "a", Content: "b"}))
}

func TestTestimonialUpdate(t *testing.T) {
	repo := newFakeTestimonialRepo()
	repo.items[1] = &domain.Testimonial{
		ID: 1, Name: "Budi", Role: "CTO", Company: "Acme", AvatarURL: "a.png",
		Content: "Great", Rating: 4, IsVisible: true, SortOrder: ptrOf(2),
	}
	svc := NewTestimonialService(repo)
	ctx := context.Background()

	// Empty name/content and nil pointers keep the stored values; role,
	// company and avatar are always replaced (cleared when empty).
	if err := svc.UpdateTestimonial(ctx, 1, dto.TestimonialReq{Role: "CEO"}); err != nil {
		t.Fatal(err)
	}
	got := repo.items[1]
	if got.Name != "Budi" || got.Content != "Great" {
		t.Errorf("empty name/content must keep stored values: %+v", got)
	}
	if got.Role != "CEO" || got.Company != "" || got.AvatarURL != "" {
		t.Errorf("role/company/avatar must be replaced: %+v", got)
	}
	if got.Rating != 4 || !got.IsVisible || *got.SortOrder != 2 {
		t.Errorf("nil rating/is_visible/sort_order must keep stored values: %+v", got)
	}

	err := svc.UpdateTestimonial(ctx, 1, dto.TestimonialReq{
		Name: "Budi S", Content: "Superb", Rating: ptrOf(5), IsVisible: ptrOf(false), SortOrder: ptrOf(1),
	})
	if err != nil {
		t.Fatal(err)
	}
	got = repo.items[1]
	if got.Name != "Budi S" || got.Content != "Superb" || got.Rating != 5 || got.IsVisible || *got.SortOrder != 1 {
		t.Errorf("set values not applied: %+v", got)
	}
}

func TestTestimonialUpdateErrors(t *testing.T) {
	repo := newFakeTestimonialRepo()
	svc := NewTestimonialService(repo)
	ctx := context.Background()

	wantNotFound(t, svc.UpdateTestimonial(ctx, 9, dto.TestimonialReq{Name: "x"}))
	if len(repo.updated) != 0 {
		t.Error("missing testimonial must not reach repo.Update")
	}

	repo.items[1] = &domain.Testimonial{ID: 1}
	repo.updateErr = errCrudRepo
	wantRepoErr(t, svc.UpdateTestimonial(ctx, 1, dto.TestimonialReq{Name: "x"}))
}

func TestTestimonialListsDeleteReorder(t *testing.T) {
	repo := newFakeTestimonialRepo()
	repo.public = []domain.Testimonial{{ID: 1, IsVisible: true}}
	repo.admin = []domain.Testimonial{{ID: 1, IsVisible: true}, {ID: 2, IsVisible: false}}
	repo.items[1] = &domain.Testimonial{ID: 1}
	svc := NewTestimonialService(repo)
	ctx := context.Background()

	pub, _ := svc.GetPublicTestimonials(ctx)
	if len(pub) != 1 || !pub[0].IsVisible {
		t.Errorf("public list must come from ListPublic: %+v", pub)
	}
	adm, _ := svc.GetAdminTestimonials(ctx)
	if len(adm) != 2 {
		t.Errorf("admin list must come from ListAdmin: %+v", adm)
	}

	if err := svc.DeleteTestimonial(ctx, 1); err != nil {
		t.Fatal(err)
	}
	wantNotFound(t, svc.DeleteTestimonial(ctx, 1))

	orders := []dto.ReorderItem{{ID: 2, SortOrder: 1}}
	if err := svc.ReorderTestimonials(ctx, dto.ReorderReq{Orders: orders}); err != nil {
		t.Fatal(err)
	}
	if len(repo.reordered) != 1 || repo.reordered[0] != orders[0] {
		t.Errorf("orders not passed through: %+v", repo.reordered)
	}
	repo.reorderErr = errCrudRepo
	wantRepoErr(t, svc.ReorderTestimonials(ctx, dto.ReorderReq{Orders: orders}))
}
