package repository

import (
	"backend-portofolio/internal/core/domain"
	"backend-portofolio/internal/core/ports"
	"context"

	"gorm.io/gorm"
)

type experienceRepo struct {
	db *gorm.DB
}

func NewExperienceRepo(db *gorm.DB) ports.ExperienceRepository {
	return &experienceRepo{db: db}
}

func (r *experienceRepo) ListPublic(ctx context.Context) ([]domain.Experience, error) {
	var items []domain.Experience
	err := r.db.WithContext(ctx).Order("sort_order asc, start_date desc").Find(&items).Error
	return items, err
}

func (r *experienceRepo) ListAdmin(ctx context.Context) ([]domain.Experience, error) {
	var items []domain.Experience
	err := r.db.WithContext(ctx).Order("sort_order asc, start_date desc").Find(&items).Error
	return items, err
}

func (r *experienceRepo) Create(ctx context.Context, experience *domain.Experience) error {
	return r.db.WithContext(ctx).Create(experience).Error
}

// Update writes only the editable fields. sort_order is managed by Reorder and
// created_at must be preserved, so neither is overwritten here.
func (r *experienceRepo) Update(ctx context.Context, experience *domain.Experience) error {
	res := r.db.WithContext(ctx).Model(experience).
		Select("*").Omit("id", "sort_order", "created_at").
		Updates(experience)
	if res.Error != nil {
		return res.Error
	}
	if res.RowsAffected == 0 {
		return gorm.ErrRecordNotFound
	}
	return nil
}

func (r *experienceRepo) Delete(ctx context.Context, id uint) error {
	return r.db.WithContext(ctx).Delete(&domain.Experience{}, id).Error
}
