package services

import (
	"backend-portofolio/internal/core/domain"
	"context"
	"testing"

	"gorm.io/gorm"
)

type skillReorderItem = struct {
	ID        uint `json:"id"`
	SortOrder int  `json:"sort_order"`
}

// fakeSkillRepo is an in-memory ports.SkillRepository. ListPublic returns the
// stored slice as-is (unsorted) so the service's own ordering is visible.
type fakeSkillRepo struct {
	items      []domain.Skill
	admin      []domain.Skill
	listErr    error
	maxOrder   int
	maxErr     error
	createErr  error
	reorderErr error

	created   []domain.Skill
	updated   []domain.Skill
	reordered []skillReorderItem
}

func (r *fakeSkillRepo) ListPublic(context.Context) ([]domain.Skill, error) {
	if r.listErr != nil {
		return nil, r.listErr
	}
	return append([]domain.Skill(nil), r.items...), nil
}

func (r *fakeSkillRepo) ListAdmin(context.Context) ([]domain.Skill, error) {
	return r.admin, nil
}

func (r *fakeSkillRepo) Create(_ context.Context, s *domain.Skill) error {
	if r.createErr != nil {
		return r.createErr
	}
	s.ID = uint(len(r.items) + 1)
	r.items = append(r.items, *s)
	r.created = append(r.created, *s)
	return nil
}

func (r *fakeSkillRepo) Update(_ context.Context, s *domain.Skill) error {
	for i := range r.items {
		if r.items[i].ID == s.ID {
			r.items[i] = *s
			r.updated = append(r.updated, *s)
			return nil
		}
	}
	return gorm.ErrRecordNotFound
}

func (r *fakeSkillRepo) Delete(_ context.Context, id uint) error {
	for i := range r.items {
		if r.items[i].ID == id {
			r.items = append(r.items[:i], r.items[i+1:]...)
			return nil
		}
	}
	return gorm.ErrRecordNotFound
}

func (r *fakeSkillRepo) Reorder(_ context.Context, orders []skillReorderItem) error {
	if r.reorderErr != nil {
		return r.reorderErr
	}
	r.reordered = orders
	return nil
}

func (r *fakeSkillRepo) GetMaxSortOrder(context.Context) (int, error) {
	return r.maxOrder, r.maxErr
}

func skillNames(skills []domain.Skill) []string {
	out := make([]string, len(skills))
	for i, s := range skills {
		out[i] = s.Name
	}
	return out
}

func equalStrings(a, b []string) bool {
	if len(a) != len(b) {
		return false
	}
	for i := range a {
		if a[i] != b[i] {
			return false
		}
	}
	return true
}

func sampleSkills() []domain.Skill {
	return []domain.Skill{
		{ID: 1, Group: "Backend", Name: "Go", SortOrder: 3},
		{ID: 2, Group: "Frontend", Name: "React", SortOrder: 2},
		{ID: 3, Group: "Tools", Name: "Docker", SortOrder: 1},
		{ID: 4, Group: "Backend", Name: "Postgres", SortOrder: 1},
		{ID: 5, Group: "Frontend", Name: "CSS", SortOrder: 5},
		{ID: 6, Group: "Other", Name: "Figma", SortOrder: 0},
	}
}

func TestSkillPublicSortedBySortOrderWithoutGroupOrder(t *testing.T) {
	want := []string{"Figma", "Docker", "Postgres", "React", "Go", "CSS"}
	profiles := map[string]*fakeProfileRepo{
		"no profile":        {},
		"profile error":     {getErr: errCrudRepo},
		"empty group order": {profile: &domain.Profile{ID: 1}},
	}
	for name, prof := range profiles {
		svc := NewSkillService(&fakeSkillRepo{items: sampleSkills()}, prof)
		got, err := svc.GetPublicSkills(context.Background())
		if err != nil {
			t.Fatalf("%s: %v", name, err)
		}
		if names := skillNames(got); !equalStrings(names, want) {
			t.Errorf("%s: got %v, want %v", name, names, want)
		}
	}
}

func TestSkillPublicFollowsProfileGroupOrder(t *testing.T) {
	prof := &fakeProfileRepo{profile: &domain.Profile{ID: 1, SkillGroupOrder: `["Frontend","Backend"]`}}
	svc := NewSkillService(&fakeSkillRepo{items: sampleSkills()}, prof)

	got, err := svc.GetPublicSkills(context.Background())
	if err != nil {
		t.Fatal(err)
	}
	// Listed groups first, in profile order, each by sort_order; groups not in
	// the list go last, by sort_order.
	want := []string{"React", "CSS", "Postgres", "Go", "Figma", "Docker"}
	if names := skillNames(got); !equalStrings(names, want) {
		t.Errorf("got %v, want %v", names, want)
	}
}

func TestSkillPublicListError(t *testing.T) {
	svc := NewSkillService(&fakeSkillRepo{listErr: errCrudRepo}, &fakeProfileRepo{})
	_, err := svc.GetPublicSkills(context.Background())
	wantRepoErr(t, err)
}

func TestSkillAdminList(t *testing.T) {
	repo := &fakeSkillRepo{items: sampleSkills()[:1], admin: sampleSkills()}
	got, err := NewSkillService(repo, &fakeProfileRepo{}).GetAdminSkills(context.Background())
	if err != nil || len(got) != 6 {
		t.Errorf("admin list must come from ListAdmin: %d items, %v", len(got), err)
	}
}

func TestSkillCreateAppendsLast(t *testing.T) {
	repo := &fakeSkillRepo{maxOrder: 7}
	svc := NewSkillService(repo, &fakeProfileRepo{})
	ctx := context.Background()

	// A client-supplied sort order is ignored: new skills always go last.
	if err := svc.CreateSkill(ctx, &domain.Skill{Group: "Backend", Name: "Go", SortOrder: 1}); err != nil {
		t.Fatal(err)
	}
	if len(repo.created) != 1 || repo.created[0].SortOrder != 8 || repo.created[0].Name != "Go" {
		t.Errorf("want sort order 8, got %+v", repo.created)
	}

	repo.maxErr = errCrudRepo
	if err := svc.CreateSkill(ctx, &domain.Skill{Name: "Rust"}); err != nil {
		t.Fatal(err)
	}
	if repo.created[1].SortOrder != 1 {
		t.Errorf("GetMaxSortOrder failure must fall back to 1, got %d", repo.created[1].SortOrder)
	}

	repo.createErr = errCrudRepo
	wantRepoErr(t, svc.CreateSkill(ctx, &domain.Skill{Name: "Zig"}))
}

func TestSkillUpdateUsesPathID(t *testing.T) {
	repo := &fakeSkillRepo{items: sampleSkills()}
	svc := NewSkillService(repo, &fakeProfileRepo{})
	ctx := context.Background()

	if err := svc.UpdateSkill(ctx, 2, domain.Skill{ID: 1, Group: "Frontend", Name: "Vue"}); err != nil {
		t.Fatal(err)
	}
	if len(repo.updated) != 1 || repo.updated[0].ID != 2 || repo.updated[0].Name != "Vue" {
		t.Errorf("update must target the path id 2: %+v", repo.updated)
	}
	wantNotFound(t, svc.UpdateSkill(ctx, 99, domain.Skill{Name: "x"}))
}

func TestSkillDeleteAndReorder(t *testing.T) {
	repo := &fakeSkillRepo{items: sampleSkills()}
	svc := NewSkillService(repo, &fakeProfileRepo{})
	ctx := context.Background()

	if err := svc.DeleteSkill(ctx, 1); err != nil {
		t.Fatal(err)
	}
	wantNotFound(t, svc.DeleteSkill(ctx, 1))

	orders := []skillReorderItem{{ID: 2, SortOrder: 1}, {ID: 3, SortOrder: 2}}
	if err := svc.ReorderSkills(ctx, orders); err != nil {
		t.Fatal(err)
	}
	if len(repo.reordered) != 2 || repo.reordered[0] != orders[0] || repo.reordered[1] != orders[1] {
		t.Errorf("orders not passed through: %+v", repo.reordered)
	}
	repo.reorderErr = errCrudRepo
	wantRepoErr(t, svc.ReorderSkills(ctx, orders))
}
