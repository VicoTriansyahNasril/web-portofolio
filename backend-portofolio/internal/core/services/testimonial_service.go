package services

import (
	"backend-portofolio/internal/cache"
	"backend-portofolio/internal/core/domain"
	"backend-portofolio/internal/core/ports"
	"backend-portofolio/internal/dto"
	"backend-portofolio/internal/websocket"
	"context"
)

type testimonialService struct {
	repo ports.TestimonialRepository
}

func NewTestimonialService(repo ports.TestimonialRepository) ports.TestimonialService {
	return &testimonialService{repo: repo}
}

func (s *testimonialService) invalidateCache() {
	cache.DelByPattern("public_testimonials*")
	hub := websocket.GetHub()
	hub.BroadcastEvent("change", "/api/testimonials")
}

func (s *testimonialService) GetPublicTestimonials(ctx context.Context) ([]domain.Testimonial, error) {
	return s.repo.ListPublic(ctx)
}

func (s *testimonialService) GetAdminTestimonials(ctx context.Context) ([]domain.Testimonial, error) {
	return s.repo.ListAdmin(ctx)
}

func (s *testimonialService) CreateTestimonial(ctx context.Context, req dto.TestimonialReq) error {
	if err := validRating(req.Rating); err != nil {
		return err
	}
	if err := validLink("avatar_url", req.AvatarURL); err != nil {
		return err
	}
	maxOrder, err := s.repo.GetMaxSortOrder(ctx)
	if err != nil {
		return err
	}
	sortOrder := maxOrder + 1

	testimonial := &domain.Testimonial{
		Name:      req.Name,
		Role:      req.Role,
		Company:   req.Company,
		AvatarURL: req.AvatarURL,
		Content:   req.Content,
		SortOrder: &sortOrder,
	}

	if req.Rating != nil {
		testimonial.Rating = *req.Rating
	} else {
		testimonial.Rating = 5
	}

	if req.IsVisible != nil {
		testimonial.IsVisible = *req.IsVisible
	} else {
		testimonial.IsVisible = true
	}

	if err := s.repo.Create(ctx, testimonial); err != nil {
		return err
	}
	s.invalidateCache()
	return nil
}

func (s *testimonialService) UpdateTestimonial(ctx context.Context, id uint, req dto.TestimonialReq) error {
	if err := validRating(req.Rating); err != nil {
		return err
	}
	if err := validLink("avatar_url", req.AvatarURL); err != nil {
		return err
	}
	testimonial, err := s.repo.FindByID(ctx, id)
	if err != nil {
		return err
	}

	if req.Name != "" {
		testimonial.Name = req.Name
	}
	testimonial.Role = req.Role
	testimonial.Company = req.Company
	testimonial.AvatarURL = req.AvatarURL

	if req.Content != "" {
		testimonial.Content = req.Content
	}

	if req.Rating != nil {
		testimonial.Rating = *req.Rating
	}

	if req.IsVisible != nil {
		testimonial.IsVisible = *req.IsVisible
	}

	if req.SortOrder != nil {
		testimonial.SortOrder = req.SortOrder
	}

	if err := s.repo.Update(ctx, testimonial); err != nil {
		return err
	}
	s.invalidateCache()
	return nil
}

func (s *testimonialService) DeleteTestimonial(ctx context.Context, id uint) error {
	if err := s.repo.Delete(ctx, id); err != nil {
		return err
	}
	s.invalidateCache()
	return nil
}

func (s *testimonialService) ReorderTestimonials(ctx context.Context, req dto.ReorderReq) error {
	if err := s.repo.Reorder(ctx, req.Orders); err != nil {
		return err
	}
	s.invalidateCache()
	return nil
}

// validRating: a rating, when given, is 1–5 stars.
func validRating(r *int) error {
	if r != nil && (*r < 1 || *r > 5) {
		return domain.NewValidationError("rating must be between 1 and 5")
	}
	return nil
}
