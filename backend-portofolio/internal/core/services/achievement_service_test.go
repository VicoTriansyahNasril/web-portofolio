package services

import (
	"backend-portofolio/internal/core/domain"
	"backend-portofolio/internal/dto"
	"context"
	"testing"
	"time"

	"gorm.io/gorm"
)

type achievementReorderItem = struct {
	ID        uint `json:"id"`
	SortOrder int  `json:"sort_order"`
}

// fakeAchievementRepo is an in-memory ports.AchievementRepository.
type fakeAchievementRepo struct {
	items      map[uint]domain.Achievement
	public     []domain.Achievement
	admin      []domain.Achievement
	listErr    error
	maxOrder   int
	maxErr     error
	createErr  error
	reorderErr error

	created   []domain.Achievement
	updated   []domain.Achievement
	reordered []achievementReorderItem
}

func newFakeAchievementRepo() *fakeAchievementRepo {
	return &fakeAchievementRepo{items: map[uint]domain.Achievement{}}
}

func (r *fakeAchievementRepo) ListPublic(context.Context) ([]domain.Achievement, error) {
	return r.public, r.listErr
}

func (r *fakeAchievementRepo) ListAdmin(context.Context) ([]domain.Achievement, error) {
	return r.admin, nil
}

func (r *fakeAchievementRepo) Create(_ context.Context, a *domain.Achievement) error {
	if r.createErr != nil {
		return r.createErr
	}
	a.ID = uint(len(r.items) + 1)
	r.items[a.ID] = *a
	r.created = append(r.created, *a)
	return nil
}

func (r *fakeAchievementRepo) Update(_ context.Context, a *domain.Achievement) error {
	if _, ok := r.items[a.ID]; !ok {
		return gorm.ErrRecordNotFound
	}
	r.items[a.ID] = *a
	r.updated = append(r.updated, *a)
	return nil
}

func (r *fakeAchievementRepo) Delete(_ context.Context, id uint) error {
	if _, ok := r.items[id]; !ok {
		return gorm.ErrRecordNotFound
	}
	delete(r.items, id)
	return nil
}

func (r *fakeAchievementRepo) Reorder(_ context.Context, orders []achievementReorderItem) error {
	if r.reorderErr != nil {
		return r.reorderErr
	}
	r.reordered = orders
	return nil
}

func (r *fakeAchievementRepo) GetMaxSortOrder(context.Context) (int, error) {
	return r.maxOrder, r.maxErr
}

func validAchievementReq() dto.AchievementReq {
	return dto.AchievementReq{
		Title: "AWS SAA", Issuer: "AWS", Date: "2024-05-17", Description: "cert",
		CredentialURL: "https://x/cred", LinkText: "Verify",
	}
}

func TestAchievementCreate(t *testing.T) {
	repo := newFakeAchievementRepo()
	repo.maxOrder = 3
	svc := NewAchievementService(repo)
	ctx := context.Background()

	if err := svc.CreateAchievement(ctx, validAchievementReq()); err != nil {
		t.Fatal(err)
	}
	a := repo.created[0]
	if a.Title != "AWS SAA" || a.Issuer != "AWS" || a.Description != "cert" ||
		a.CredentialURL != "https://x/cred" || a.LinkText != "Verify" {
		t.Errorf("fields not copied: %+v", a)
	}
	if !a.Date.Equal(time.Date(2024, 5, 17, 0, 0, 0, 0, time.UTC)) {
		t.Errorf("YYYY-MM-DD date = %v", a.Date)
	}
	if a.SortOrder != 4 {
		t.Errorf("new achievement must be appended after max sort order 3, got %d", a.SortOrder)
	}
	if a.CreatedAt.IsZero() || a.UpdatedAt.IsZero() {
		t.Error("timestamps not set")
	}

	req := validAchievementReq()
	req.Date = "2024-05-17T09:30:00+07:00"
	if err := svc.CreateAchievement(ctx, req); err != nil {
		t.Fatal(err)
	}
	want := time.Date(2024, 5, 17, 9, 30, 0, 0, time.FixedZone("", 7*3600))
	if got := repo.created[1].Date; !got.Equal(want) {
		t.Errorf("RFC3339 date = %v, want %v", got, want)
	}
}

func TestAchievementCreateSortOrderFallbackAndRepoError(t *testing.T) {
	repo := newFakeAchievementRepo()
	repo.maxOrder = 8
	repo.maxErr = errCrudRepo
	svc := NewAchievementService(repo)
	if err := svc.CreateAchievement(context.Background(), validAchievementReq()); err != nil {
		t.Fatal(err)
	}
	if repo.created[0].SortOrder != 1 {
		t.Errorf("GetMaxSortOrder failure must fall back to 1, got %d", repo.created[0].SortOrder)
	}
	repo.createErr = errCrudRepo
	wantRepoErr(t, svc.CreateAchievement(context.Background(), validAchievementReq()))
}

func TestAchievementDateValidation(t *testing.T) {
	bad := []string{"", "17/05/2024", "2024-5-17", "2024-13-01", "2024-02-30", "yesterday"}
	for _, op := range []string{"create", "update"} {
		repo := newFakeAchievementRepo()
		repo.items[1] = domain.Achievement{ID: 1}
		svc := NewAchievementService(repo)
		for _, d := range bad {
			req := validAchievementReq()
			req.Date = d
			var err error
			if op == "create" {
				err = svc.CreateAchievement(context.Background(), req)
			} else {
				err = svc.UpdateAchievement(context.Background(), 1, req)
			}
			if !isValidationErr(err) || err.Error() != "invalid date" {
				t.Errorf("%s date %q: want validation error 'invalid date', got %v", op, d, err)
			}
		}
		if len(repo.created) != 0 || len(repo.updated) != 0 {
			t.Errorf("%s: invalid input must not reach the repo", op)
		}
	}
}

func TestAchievementUpdate(t *testing.T) {
	repo := newFakeAchievementRepo()
	repo.items[2] = domain.Achievement{ID: 2, Title: "Old"}
	svc := NewAchievementService(repo)
	ctx := context.Background()

	req := validAchievementReq()
	req.Title = "New"
	if err := svc.UpdateAchievement(ctx, 2, req); err != nil {
		t.Fatal(err)
	}
	got := repo.updated[0]
	if got.ID != 2 || got.Title != "New" || got.Date.Format("2006-01-02") != "2024-05-17" || got.UpdatedAt.IsZero() {
		t.Errorf("update not applied: %+v", got)
	}
	wantNotFound(t, svc.UpdateAchievement(ctx, 99, validAchievementReq()))
}

func TestAchievementListsDeleteReorder(t *testing.T) {
	repo := newFakeAchievementRepo()
	repo.public = []domain.Achievement{{ID: 1}}
	repo.admin = []domain.Achievement{{ID: 1}, {ID: 2}}
	repo.items[1] = domain.Achievement{ID: 1}
	svc := NewAchievementService(repo)
	ctx := context.Background()

	pub, err := svc.GetPublicAchievements(ctx)
	if err != nil || len(pub) != 1 {
		t.Errorf("public list must come from ListPublic: %+v %v", pub, err)
	}
	adm, _ := svc.GetAdminAchievements(ctx)
	if len(adm) != 2 {
		t.Errorf("admin list must come from ListAdmin: %+v", adm)
	}
	repo.listErr = errCrudRepo
	_, err = svc.GetPublicAchievements(ctx)
	wantRepoErr(t, err)

	if err := svc.DeleteAchievement(ctx, 1); err != nil {
		t.Fatal(err)
	}
	wantNotFound(t, svc.DeleteAchievement(ctx, 1))

	orders := []achievementReorderItem{{ID: 2, SortOrder: 1}, {ID: 5, SortOrder: 2}}
	if err := svc.ReorderAchievements(ctx, orders); err != nil {
		t.Fatal(err)
	}
	if len(repo.reordered) != 2 || repo.reordered[1] != orders[1] {
		t.Errorf("orders not passed through: %+v", repo.reordered)
	}
	repo.reorderErr = errCrudRepo
	wantRepoErr(t, svc.ReorderAchievements(ctx, orders))
}
