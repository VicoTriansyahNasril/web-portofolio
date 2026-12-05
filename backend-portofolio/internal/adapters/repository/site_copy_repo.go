package repository

import (
	"backend-portofolio/internal/core/domain"
	"backend-portofolio/internal/core/ports"
	"context"
	"errors"

	"gorm.io/gorm"
)

type siteCopyRepo struct {
	db *gorm.DB
}

func NewSiteCopyRepo(db *gorm.DB) ports.SiteCopyRepository {
	return &siteCopyRepo{db: db}
}

// Get returns the single site copy row, or an empty one when none was saved yet.
func (r *siteCopyRepo) Get(ctx context.Context) (*domain.SiteCopy, error) {
	var c domain.SiteCopy
	err := r.db.WithContext(ctx).Order("id").First(&c).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return &domain.SiteCopy{Texts: map[string]string{}}, nil
	}
	if err != nil {
		return nil, err
	}
	if c.Texts == nil {
		c.Texts = map[string]string{}
	}
	return &c, nil
}

// Save replaces all texts (creating the row on first save).
func (r *siteCopyRepo) Save(ctx context.Context, texts map[string]string) (*domain.SiteCopy, error) {
	c, err := r.Get(ctx)
	if err != nil {
		return nil, err
	}
	c.Texts = texts
	if err := r.db.WithContext(ctx).Save(c).Error; err != nil {
		return nil, err
	}
	return c, nil
}
