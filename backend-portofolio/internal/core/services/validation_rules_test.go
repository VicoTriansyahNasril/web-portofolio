package services

import (
	"backend-portofolio/internal/core/domain"
	"backend-portofolio/internal/dto"
	"context"
	"testing"
)

// Regression tests for input rules that used to be missing: such input was
// stored as-is (empty slugs and titles, hidden projects, reversed periods,
// out-of-range ratings).

func TestProjectRejectsInvalidInput(t *testing.T) {
	ctx := context.Background()
	cases := map[string]dto.CreateProjectReq{
		"slug without letters": {Slug: "!!!", Title: "A"},
		"blank title":          {Slug: "a", Title: "   "},
		"unknown status":       {Slug: "a", Title: "A", Status: "archived"},
		"bad start date":       {Slug: "a", Title: "A", StartDate: "17/05/2024"},
		"bad end date":         {Slug: "a", Title: "A", EndDate: "soon"},
		"end before start":     {Slug: "a", Title: "A", StartDate: "2024-05-01", EndDate: "2024-04-30"},
	}
	for name, req := range cases {
		repo := newFakeProjectRepo()
		if _, err := NewProjectService(repo).CreateProject(ctx, req); !isValidationErr(err) {
			t.Errorf("%s: want ValidationError, got %v", name, err)
		}
		if len(repo.items) != 0 {
			t.Errorf("%s: invalid project reached the repo", name)
		}
	}

	repo := newFakeProjectRepo()
	repo.items[1] = &domain.Project{ID: 1, Slug: "a", Title: "A", Status: "published"}
	svc := NewProjectService(repo)
	for name, req := range map[string]dto.UpdateProjectReq{
		"blank status hides the project": {Status: ptrOf(" ")},
		"blank title":                    {Title: ptrOf("")},
		"slug without letters":           {Slug: ptrOf("---")},
		"bad date":                       {StartDate: ptrOf("yesterday")},
	} {
		if err := svc.UpdateProject(ctx, 1, req); !isValidationErr(err) {
			t.Errorf("update %s: want ValidationError, got %v", name, err)
		}
	}
	if len(repo.updated) != 0 {
		t.Error("invalid updates reached the repo")
	}
}

func TestExperienceRejectsEndBeforeStart(t *testing.T) {
	repo := newFakeExperienceRepo()
	svc := NewExperienceService(repo)
	req := dto.ExperienceReq{Type: "Kerja", Title: "Dev", EntityName: "PT X",
		StartDate: "2024-05-01T00:00:00Z", EndDate: ptrOf("2024-04-01T00:00:00Z")}
	if err := svc.CreateExperience(context.Background(), req); !isValidationErr(err) {
		t.Fatalf("create: want ValidationError, got %v", err)
	}
	if err := svc.UpdateExperience(context.Background(), 1, req); !isValidationErr(err) {
		t.Fatalf("update: want ValidationError, got %v", err)
	}
	if len(repo.created)+len(repo.updated) != 0 {
		t.Fatal("invalid experience reached the repo")
	}
	same := req
	same.EndDate = ptrOf(req.StartDate) // a period may start and end the same day
	if err := svc.CreateExperience(context.Background(), same); err != nil {
		t.Fatalf("same-day period: %v", err)
	}
}

func TestTestimonialRatingRange(t *testing.T) {
	ctx := context.Background()
	for _, r := range []int{0, -1, 6, 99} {
		repo := newFakeTestimonialRepo()
		svc := NewTestimonialService(repo)
		if err := svc.CreateTestimonial(ctx, dto.TestimonialReq{Name: "A", Content: "B", Rating: ptrOf(r)}); !isValidationErr(err) {
			t.Errorf("create rating %d: want ValidationError, got %v", r, err)
		}
		repo.items[1] = &domain.Testimonial{ID: 1, Name: "A", Content: "B", Rating: 5}
		if err := svc.UpdateTestimonial(ctx, 1, dto.TestimonialReq{Rating: ptrOf(r)}); !isValidationErr(err) {
			t.Errorf("update rating %d: want ValidationError, got %v", r, err)
		}
	}
	repo := newFakeTestimonialRepo()
	if err := NewTestimonialService(repo).CreateTestimonial(ctx, dto.TestimonialReq{Name: "A", Content: "B", Rating: ptrOf(1)}); err != nil {
		t.Errorf("rating 1 must be accepted: %v", err)
	}
}

func TestSkillCreateFillsStoredValues(t *testing.T) {
	repo := &fakeSkillRepo{maxOrder: 4}
	s := &domain.Skill{Group: "Backend", Name: "Go"}
	if err := NewSkillService(repo, &fakeProfileRepo{}).CreateSkill(context.Background(), s); err != nil {
		t.Fatal(err)
	}
	if s.ID == 0 || s.SortOrder != 5 {
		t.Fatalf("the caller's skill must carry the stored id and order, got %+v", s)
	}
}

func TestExperienceAcceptsPlainDates(t *testing.T) {
	repo := newFakeExperienceRepo()
	req := dto.ExperienceReq{Type: "Kerja", Title: "Dev", EntityName: "PT X",
		StartDate: "2024-01-15", EndDate: ptrOf("2024-06-30")}
	if err := NewExperienceService(repo).CreateExperience(context.Background(), req); err != nil {
		t.Fatalf("YYYY-MM-DD must be accepted like achievements: %v", err)
	}
	got := repo.created[0]
	if got.StartDate.Format("2006-01-02") != "2024-01-15" || got.EndDate.Format("2006-01-02") != "2024-06-30" {
		t.Fatalf("dates stored as %v / %v", got.StartDate, got.EndDate)
	}
}
