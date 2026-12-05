package repository

import (
	"backend-portofolio/internal/core/domain"
	"backend-portofolio/internal/core/ports"
	"context"

	"gorm.io/gorm"
)

type journalRepo struct {
	db *gorm.DB
}

func NewJournalRepo(db *gorm.DB) ports.JournalRepository {
	return &journalRepo{db: db}
}

const journalOrder = "date desc, id desc"

// ListPublic returns published entries without their body (list view).
func (r *journalRepo) ListPublic(ctx context.Context) ([]domain.JournalEntry, error) {
	var items []domain.JournalEntry
	err := r.db.WithContext(ctx).Omit("body").
		Where("published = ?", true).
		Order(journalOrder).Find(&items).Error
	return items, err
}

func (r *journalRepo) ListAdmin(ctx context.Context) ([]domain.JournalEntry, error) {
	var items []domain.JournalEntry
	err := r.db.WithContext(ctx).Order(journalOrder).Find(&items).Error
	return items, err
}

func (r *journalRepo) FindPublishedBySlug(ctx context.Context, slug string) (*domain.JournalEntry, error) {
	var e domain.JournalEntry
	if err := r.db.WithContext(ctx).Where("slug = ? AND published = ?", slug, true).First(&e).Error; err != nil {
		return nil, err
	}
	return &e, nil
}

func (r *journalRepo) FindByID(ctx context.Context, id uint) (*domain.JournalEntry, error) {
	var e domain.JournalEntry
	if err := r.db.WithContext(ctx).First(&e, id).Error; err != nil {
		return nil, err
	}
	return &e, nil
}

func (r *journalRepo) Create(ctx context.Context, entry *domain.JournalEntry) error {
	return r.db.WithContext(ctx).Create(entry).Error
}

// Update writes every editable field (including zero values such as
// published=false) and preserves created_at.
func (r *journalRepo) Update(ctx context.Context, entry *domain.JournalEntry) error {
	res := r.db.WithContext(ctx).Model(entry).
		Select("*").Omit("id", "created_at").
		Updates(entry)
	if res.Error != nil {
		return res.Error
	}
	if res.RowsAffected == 0 {
		return gorm.ErrRecordNotFound
	}
	return nil
}

func (r *journalRepo) Delete(ctx context.Context, id uint) error {
	res := r.db.WithContext(ctx).Delete(&domain.JournalEntry{}, id)
	if res.Error != nil {
		return res.Error
	}
	if res.RowsAffected == 0 {
		return gorm.ErrRecordNotFound
	}
	return nil
}
