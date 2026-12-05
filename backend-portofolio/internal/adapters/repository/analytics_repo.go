package repository

import (
	"backend-portofolio/internal/core/domain"
	"backend-portofolio/internal/core/ports"
	"context"
	"time"

	"gorm.io/gorm"
)

type analyticsRepo struct {
	db *gorm.DB
}

func NewAnalyticsRepo(db *gorm.DB) ports.AnalyticsRepository {
	return &analyticsRepo{db: db}
}

func (r *analyticsRepo) RecordVisit(ctx context.Context, visit *domain.PageVisit) error {
	return r.db.WithContext(ctx).Create(visit).Error
}

func (r *analyticsRepo) GetVisitorSummaries(ctx context.Context) ([]domain.VisitorSummary, error) {
	var results []domain.VisitorSummary

	err := r.db.WithContext(ctx).Model(&domain.PageVisit{}).
		Select("visitor_hash, MIN(timestamp) as first_visit, MAX(timestamp) as last_visit, COUNT(*) as total_page_views").
		Group("visitor_hash").
		Find(&results).Error

	return results, err
}

func (r *analyticsRepo) Totals(ctx context.Context) (visitors, views int64, err error) {
	var row struct {
		Visitors int64
		Views    int64
	}
	err = r.db.WithContext(ctx).Model(&domain.PageVisit{}).
		Select("COUNT(DISTINCT visitor_hash) AS visitors, COUNT(*) AS views").
		Scan(&row).Error
	return row.Visitors, row.Views, err
}

func (r *analyticsRepo) PruneBefore(ctx context.Context, t time.Time) (int64, error) {
	res := r.db.WithContext(ctx).Where("timestamp < ?", t).Delete(&domain.PageVisit{})
	return res.RowsAffected, res.Error
}

func (r *analyticsRepo) GetVisitsByHash(ctx context.Context, hash string) ([]domain.PageVisit, error) {
	var visits []domain.PageVisit
	err := r.db.WithContext(ctx).Where("visitor_hash = ?", hash).Order("timestamp desc").Find(&visits).Error
	return visits, err
}
