package repository

import (
	"backend-portofolio/internal/core/domain"
	"backend-portofolio/internal/core/ports"
	"context"
	"time"

	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

type revokedTokenRepo struct {
	db *gorm.DB
}

func NewRevokedTokenRepo(db *gorm.DB) ports.RevokedTokenRepository {
	return &revokedTokenRepo{db: db}
}

func (r *revokedTokenRepo) Revoke(ctx context.Context, jti string, exp time.Time) error {
	return r.db.WithContext(ctx).Clauses(clause.OnConflict{DoNothing: true}).
		Create(&domain.RevokedToken{JTI: jti, ExpiresAt: exp}).Error
}

func (r *revokedTokenRepo) ListActive(ctx context.Context, now time.Time) ([]domain.RevokedToken, error) {
	var list []domain.RevokedToken
	err := r.db.WithContext(ctx).Where("expires_at > ?", now).Find(&list).Error
	return list, err
}

func (r *revokedTokenRepo) PruneExpired(ctx context.Context, now time.Time) error {
	return r.db.WithContext(ctx).Where("expires_at <= ?", now).Delete(&domain.RevokedToken{}).Error
}
