package repository

import (
	"backend-portofolio/internal/core/domain"
	"backend-portofolio/internal/core/ports"
	"backend-portofolio/internal/dto"
	"context"
	"database/sql"
	"time"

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
	res := r.db.WithContext(ctx).Delete(&domain.Experience{}, id)
	if res.Error != nil {
		return res.Error
	}
	if res.RowsAffected == 0 {
		return gorm.ErrRecordNotFound
	}
	return nil
}

func (r *experienceRepo) Reorder(ctx context.Context, orders []dto.ReorderItem) error {
	return r.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		now := time.Now()
		for _, o := range orders {
			if err := tx.Model(&domain.Experience{}).
				Where("id = ?", o.ID).
				Updates(map[string]any{"sort_order": o.SortOrder, "updated_at": now}).Error; err != nil {
				return err
			}
		}
		return nil
	})
}

func (r *experienceRepo) GetMaxSortOrder(ctx context.Context) (int, error) {
	var max sql.NullInt64
	row := r.db.WithContext(ctx).Model(&domain.Experience{}).Select("MAX(sort_order)").Row()
	if err := row.Scan(&max); err != nil {
		return 0, err
	}
	if max.Valid {
		return int(max.Int64), nil
	}
	return 0, nil
}
