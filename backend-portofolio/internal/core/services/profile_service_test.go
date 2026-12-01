package services

import (
	"backend-portofolio/internal/core/domain"
	"context"
	"testing"

	"gorm.io/gorm"
)

// fakeProfileRepo is an in-memory ports.ProfileRepository holding at most one
// profile (the site has a single owner profile).
type fakeProfileRepo struct {
	profile   *domain.Profile
	getErr    error
	upsertErr error
	socialErr error

	upserts       []domain.Profile
	socialsFor    uint
	socialsSaved  []domain.SocialLink
	socialsCalled bool
}

func (r *fakeProfileRepo) Get(context.Context) (*domain.Profile, error) {
	if r.getErr != nil {
		return nil, r.getErr
	}
	if r.profile == nil {
		return nil, gorm.ErrRecordNotFound
	}
	cp := *r.profile
	return &cp, nil
}

func (r *fakeProfileRepo) Upsert(_ context.Context, p *domain.Profile) error {
	if r.upsertErr != nil {
		return r.upsertErr
	}
	if p.ID == 0 {
		p.ID = 1
	}
	cp := *p
	r.profile = &cp
	r.upserts = append(r.upserts, cp)
	return nil
}

func (r *fakeProfileRepo) UpdateSocialLinks(_ context.Context, id uint, links []domain.SocialLink) error {
	r.socialsCalled = true
	if r.socialErr != nil {
		return r.socialErr
	}
	r.socialsFor = id
	r.socialsSaved = links
	return nil
}

func TestProfileGetPublic(t *testing.T) {
	repo := &fakeProfileRepo{profile: &domain.Profile{ID: 3, FullName: "Vico"}}
	svc := NewProfileService(repo)

	p, err := svc.GetPublicProfile(context.Background())
	if err != nil || p.ID != 3 || p.FullName != "Vico" {
		t.Fatalf("got %+v %v", p, err)
	}

	_, err = NewProfileService(&fakeProfileRepo{}).GetPublicProfile(context.Background())
	wantNotFound(t, err)
}

func TestProfileUpdateReusesExistingID(t *testing.T) {
	repo := &fakeProfileRepo{profile: &domain.Profile{ID: 5, FullName: "Old"}}
	svc := NewProfileService(repo)
	socials := []domain.SocialLink{{Name: "GitHub", URL: "https://github.com/x", Active: true}}

	// The request carries no (or a wrong) ID; the existing row must be updated
	// rather than a second profile created.
	if err := svc.UpdateProfile(context.Background(), domain.Profile{ID: 99, FullName: "New"}, socials); err != nil {
		t.Fatal(err)
	}
	if len(repo.upserts) != 1 || repo.upserts[0].ID != 5 || repo.upserts[0].FullName != "New" {
		t.Errorf("upsert must target existing profile 5: %+v", repo.upserts)
	}
	if repo.socialsFor != 5 || len(repo.socialsSaved) != 1 || repo.socialsSaved[0].Name != "GitHub" {
		t.Errorf("socials must be saved for profile 5: for=%d %+v", repo.socialsFor, repo.socialsSaved)
	}
}

func TestProfileUpdateCreatesWhenMissing(t *testing.T) {
	repo := &fakeProfileRepo{}
	svc := NewProfileService(repo)

	if err := svc.UpdateProfile(context.Background(), domain.Profile{FullName: "First"}, nil); err != nil {
		t.Fatal(err)
	}
	if repo.profile == nil || repo.profile.ID != 1 {
		t.Fatalf("profile not created: %+v", repo.profile)
	}
	if repo.socialsFor != 1 {
		t.Errorf("socials must use the ID assigned by Upsert, got %d", repo.socialsFor)
	}
}

func TestProfileUpdateErrors(t *testing.T) {
	ctx := context.Background()

	repo := &fakeProfileRepo{upsertErr: errCrudRepo}
	wantRepoErr(t, NewProfileService(repo).UpdateProfile(ctx, domain.Profile{}, nil))
	if repo.socialsCalled {
		t.Error("socials must not be touched when the profile upsert fails")
	}

	repo = &fakeProfileRepo{socialErr: errCrudRepo}
	wantRepoErr(t, NewProfileService(repo).UpdateProfile(ctx, domain.Profile{}, nil))
}
