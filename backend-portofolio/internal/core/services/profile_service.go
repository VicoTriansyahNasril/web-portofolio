package services

import (
	"backend-portofolio/internal/cache"
	"backend-portofolio/internal/core/domain"
	"backend-portofolio/internal/core/ports"
	"backend-portofolio/internal/websocket"
	"context"
	"encoding/json"
	"time"
)

type profileService struct {
	repo ports.ProfileRepository
}

func NewProfileService(repo ports.ProfileRepository) ports.ProfileService {
	return &profileService{repo: repo}
}

const publicProfileCacheKey = "public_profile"

func (s *profileService) invalidateCache() {
	cache.DelByPattern(publicProfileCacheKey + "*")
	// Skill group order is stored on the profile, so the sorted public skills
	// cache (public_skills_sorted) is stale too.
	cache.DelByPattern("public_skills*")
	hub := websocket.GetHub()
	hub.BroadcastEvent("change", "/api/profile")
	hub.BroadcastEvent("change", "/api/skills")
}

func (s *profileService) GetPublicProfile(ctx context.Context) (*domain.Profile, error) {
	cached, err := cache.Get(publicProfileCacheKey)
	if err == nil {
		var p domain.Profile
		if err := json.Unmarshal([]byte(cached), &p); err == nil {
			return &p, nil
		}
	}

	p, err := s.repo.Get(ctx)
	if err != nil {
		return nil, err
	}

	jsonData, _ := json.Marshal(p)
	cache.Set(publicProfileCacheKey, jsonData, 5*time.Minute)
	return p, nil
}

func (s *profileService) UpdateProfile(ctx context.Context, reqProfile domain.Profile, reqSocials []domain.SocialLink) error {
	if err := validLinks(
		[2]string{"photo_url", reqProfile.PhotoURL},
		[2]string{"resume_url", reqProfile.ResumeURL},
	); err != nil {
		return err
	}
	for _, sl := range reqSocials {
		if err := validLink("socials.url", sl.URL); err != nil {
			return err
		}
	}
	existing, err := s.repo.Get(ctx)
	if err == nil && existing != nil {
		reqProfile.ID = existing.ID
	}

	if err := s.repo.Upsert(ctx, &reqProfile); err != nil {
		return err
	}
	if err := s.repo.UpdateSocialLinks(ctx, reqProfile.ID, reqSocials); err != nil {
		return err
	}
	s.invalidateCache()
	return nil
}
