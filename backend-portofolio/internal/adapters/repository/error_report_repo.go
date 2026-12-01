package repository

import (
	"backend-portofolio/internal/core/domain"
	"backend-portofolio/internal/core/ports"
	"context"

	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

type errorReportRepo struct {
	db *gorm.DB
}

func NewErrorReportRepo(db *gorm.DB) ports.ErrorReportRepository {
	return &errorReportRepo{db: db}
}

// Upsert stores a new error, or counts one more occurrence of a known one
// (same fingerprint): latest details are kept and a resolved error that
// comes back is reopened. It reports whether the error is new.
func (r *errorReportRepo) Upsert(ctx context.Context, e *domain.ErrorReport) (bool, error) {
	res := r.db.WithContext(ctx).Clauses(clause.OnConflict{
		Columns: []clause.Column{{Name: "fingerprint"}},
		DoUpdates: clause.Assignments(map[string]any{
			"count":      gorm.Expr("error_reports.count + 1"),
			"last_seen":  e.LastSeen,
			"stack":      e.Stack,
			"path":       e.Path,
			"user_agent": e.UserAgent,
			"resolved":   false,
		}),
	}).Create(e)
	if res.Error != nil {
		return false, res.Error
	}
	var n int64
	err := r.db.WithContext(ctx).Model(&domain.ErrorReport{}).
		Where("fingerprint = ? AND count = 1", e.Fingerprint).Count(&n).Error
	return n == 1, err
}

func (r *errorReportRepo) List(ctx context.Context, limit int) ([]domain.ErrorReport, error) {
	var list []domain.ErrorReport
	err := r.db.WithContext(ctx).Order("resolved ASC, last_seen DESC, id DESC").Limit(limit).Find(&list).Error
	return list, err
}

func (r *errorReportRepo) CountUnresolved(ctx context.Context) (int64, error) {
	var n int64
	err := r.db.WithContext(ctx).Model(&domain.ErrorReport{}).Where("resolved = ?", false).Count(&n).Error
	return n, err
}

func (r *errorReportRepo) SetResolved(ctx context.Context, id uint, resolved bool) error {
	res := r.db.WithContext(ctx).Model(&domain.ErrorReport{}).Where("id = ?", id).Update("resolved", resolved)
	if res.Error != nil {
		return res.Error
	}
	if res.RowsAffected == 0 {
		return gorm.ErrRecordNotFound
	}
	return nil
}

func (r *errorReportRepo) Delete(ctx context.Context, id uint) error {
	res := r.db.WithContext(ctx).Delete(&domain.ErrorReport{}, id)
	if res.Error != nil {
		return res.Error
	}
	if res.RowsAffected == 0 {
		return gorm.ErrRecordNotFound
	}
	return nil
}

func (r *errorReportRepo) DeleteResolved(ctx context.Context) (int64, error) {
	res := r.db.WithContext(ctx).Where("resolved = ?", true).Delete(&domain.ErrorReport{})
	return res.RowsAffected, res.Error
}

// Prune keeps the `keep` most recently seen errors (bounded storage on a
// free database, whatever is thrown at the report endpoint).
func (r *errorReportRepo) Prune(ctx context.Context, keep int) error {
	return r.db.WithContext(ctx).Exec(`
		DELETE FROM error_reports WHERE id NOT IN (
			SELECT id FROM error_reports ORDER BY last_seen DESC, id DESC LIMIT ?
		)`, keep).Error
}
