package repository

import (
	"backend-portofolio/internal/core/domain"
	"backend-portofolio/internal/core/ports"
	"context"
	"time"

	"gorm.io/gorm"
)

type skillRepo struct {
	db *gorm.DB
}

func NewSkillRepo(db *gorm.DB) ports.SkillRepository {
	return &skillRepo{db: db}
}

func (r *skillRepo) ListPublic(ctx context.Context) ([]domain.Skill, error) {
	var skills []domain.Skill
	err := r.db.WithContext(ctx).Order("sort_order asc, name asc").Find(&skills).Error
	return skills, err
}

func (r *skillRepo) ListAdmin(ctx context.Context) ([]domain.Skill, error) {
	var skills []domain.Skill
	err := r.db.WithContext(ctx).Order("sort_order asc").Find(&skills).Error
	return skills, err
}

func (r *skillRepo) Create(ctx context.Context, skill *domain.Skill) error {
	return r.db.WithContext(ctx).Create(skill).Error
}

// Update writes only the editable fields. sort_order is managed by Reorder and
// created_at must be preserved, so neither is overwritten here.
func (r *skillRepo) Update(ctx context.Context, skill *domain.Skill) error {
	res := r.db.WithContext(ctx).Model(skill).
		Select("*").Omit("id", "sort_order", "created_at").
		Updates(skill)
	if res.Error != nil {
		return res.Error
	}
	if res.RowsAffected == 0 {
		return gorm.ErrRecordNotFound
	}
	return nil
}

func (r *skillRepo) Delete(ctx context.Context, id uint) error {
	return r.db.WithContext(ctx).Delete(&domain.Skill{}, id).Error
}

func (r *skillRepo) Reorder(ctx context.Context, orders []struct {
	ID        uint `json:"id"`
	SortOrder int  `json:"sort_order"`
}) error {
	tx := r.db.WithContext(ctx).Begin()
	for _, o := range orders {
		if err := tx.Model(&domain.Skill{}).Where("id = ?", o.ID).
			Updates(map[string]interface{}{"sort_order": o.SortOrder, "updated_at": time.Now()}).Error; err != nil {
			tx.Rollback()
			return err
		}
	}
	return tx.Commit().Error
}
