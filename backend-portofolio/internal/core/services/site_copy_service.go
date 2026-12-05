package services

import (
	"backend-portofolio/internal/cache"
	"backend-portofolio/internal/core/domain"
	"backend-portofolio/internal/core/ports"
	"backend-portofolio/internal/websocket"
	"context"
	"encoding/json"
	"fmt"
	"regexp"
	"strings"
	"time"
	"unicode/utf8"
)

const (
	publicSiteCopyCacheKey = "public_site_copy"
	maxSiteCopyKeys        = 200
	maxSiteCopyText        = 2000
)

// keys look like "about.title" or "skills.group.backend.desc"
var siteCopyKeyRe = regexp.MustCompile(`^[a-z0-9][a-z0-9._-]{0,99}$`)

type siteCopyService struct {
	repo ports.SiteCopyRepository
}

func NewSiteCopyService(repo ports.SiteCopyRepository) ports.SiteCopyService {
	return &siteCopyService{repo: repo}
}

func (s *siteCopyService) GetSiteCopy(ctx context.Context) (*domain.SiteCopy, error) {
	if cached, err := cache.Get(publicSiteCopyCacheKey); err == nil {
		var c domain.SiteCopy
		if json.Unmarshal([]byte(cached), &c) == nil && c.Texts != nil {
			return &c, nil
		}
	}
	c, err := s.repo.Get(ctx)
	if err != nil {
		return nil, err
	}
	if data, err := json.Marshal(c); err == nil {
		cache.Set(publicSiteCopyCacheKey, data, 5*time.Minute)
	}
	return c, nil
}

func (s *siteCopyService) UpdateSiteCopy(ctx context.Context, texts map[string]string) (*domain.SiteCopy, error) {
	clean, err := NormalizeSiteCopy(texts)
	if err != nil {
		return nil, err
	}
	c, err := s.repo.Save(ctx, clean)
	if err != nil {
		return nil, err
	}
	cache.DelByPattern(publicSiteCopyCacheKey + "*")
	websocket.GetHub().BroadcastEvent("change", "/api/site-copy")
	return c, nil
}

// NormalizeSiteCopy trims every text, unifies line endings and drops blank
// ones (a blank text means "use the default"). It returns a
// *domain.ValidationError for malformed keys, too many keys or too long texts.
func NormalizeSiteCopy(in map[string]string) (map[string]string, error) {
	if len(in) > maxSiteCopyKeys {
		return nil, domain.NewValidationError(fmt.Sprintf("at most %d texts can be saved", maxSiteCopyKeys))
	}
	out := make(map[string]string, len(in))
	for k, v := range in {
		if !siteCopyKeyRe.MatchString(k) {
			return nil, domain.NewValidationError(fmt.Sprintf("invalid text key %q", k))
		}
		v = strings.TrimSpace(strings.ReplaceAll(v, "\r\n", "\n"))
		if v == "" {
			continue
		}
		if utf8.RuneCountInString(v) > maxSiteCopyText {
			return nil, domain.NewValidationError(fmt.Sprintf("text %q must be at most %d characters", k, maxSiteCopyText))
		}
		out[k] = v
	}
	return out, nil
}
