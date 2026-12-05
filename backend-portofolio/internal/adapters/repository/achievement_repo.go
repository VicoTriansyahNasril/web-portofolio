package repository

import (
	"backend-portofolio/internal/core/domain"
	"backend-portofolio/internal/core/ports"
	"context"
	"database/sql"
	"time"

	"gorm.io/gorm"
)

type achievementRepo struct {
	db *gorm.DB
}

func NewAchievementRepo(db *gorm.DB) ports.AchievementRepository {
	return &achievementRepo{db: db}
}

func (r *achievementRepo) ListPublic(ctx context.Context) ([]domain.Achievement, error) {
	var items []domain.Achievement
	err := r.db.WithContext(ctx).Order("sort_order asc, date desc").Find(&items).Error
	return items, err
}

func (r *achievementRepo) ListAdmin(ctx context.Context) ([]domain.Achievement, error) {
	var items []domain.Achievement
	err := r.db.WithContext(ctx).Order("sort_order asc, date desc").Find(&items).Error
	return items, err
}

func (r *achievementRepo) Create(ctx context.Context, achievement *domain.Achievement) error {
	return r.db.WithContext(ctx).Create(achievement).Error
}

// Update writes only the editable fields. sort_order is managed by Reorder and
// created_at must be preserved, so neither is overwritten here.
func (r *achievementRepo) Update(ctx context.Context, achievement *domain.Achievement) error {
	res := r.db.WithContext(ctx).Model(achievement).
		Select("*").Omit("id", "sort_order", "created_at").
		Updates(achievement)
	if res.Error != nil {
		return res.Error
	}
	if res.RowsAffected == 0 {
		return gorm.ErrRecordNotFound
	}
	return nil
}

func (r *achievementRepo) Delete(ctx context.Context, id uint) error {
	res := r.db.WithContext(ctx).Delete(&domain.Achievement{}, id)
	if res.Error != nil {
		return res.Error
	}
	if res.RowsAffected == 0 {
		return gorm.ErrRecordNotFound
	}
	return nil
}

func (r *achievementRepo) Reorder(ctx context.Context, orders []struct {
	ID        uint `json:"id"`
	SortOrder int  `json:"sort_order"`
}) error {
	tx := r.db.WithContext(ctx).Begin()
	now := time.Now()
	for _, o := range orders {
		if err := tx.Model(&domain.Achievement{}).
			Where("id = ?", o.ID).
			Updates(map[string]any{"sort_order": o.SortOrder, "updated_at": now}).Error; err != nil {
			tx.Rollback()
			return err
		}
	}
	return tx.Commit().Error
}

func (r *achievementRepo) GetMaxSortOrder(ctx context.Context) (int, error) {
	var max sql.NullInt64
	row := r.db.WithContext(ctx).Model(&domain.Achievement{}).Select("MAX(sort_order)").Row()
	if err := row.Scan(&max); err != nil {
		return 0, err
	}
	if max.Valid {
		return int(max.Int64), nil
	}
	return 0, nil
}
