package repository

import (
	"backend-portofolio/internal/core/domain"
	"backend-portofolio/internal/core/ports"
	"context"
	"time"

	"gorm.io/gorm"
)

type contactRepo struct {
	db *gorm.DB
}

func NewContactRepo(db *gorm.DB) ports.ContactRepository {
	return &contactRepo{db: db}
}

func (r *contactRepo) Create(ctx context.Context, m *domain.ContactMessage) error {
	return r.db.WithContext(ctx).Create(m).Error
}

func (r *contactRepo) CountSince(ctx context.Context, since time.Time) (int64, error) {
	var n int64
	err := r.db.WithContext(ctx).Model(&domain.ContactMessage{}).
		Where("created_at >= ?", since).Count(&n).Error
	return n, err
}

func (r *contactRepo) ExistsRecent(ctx context.Context, email, message string, since time.Time) (bool, error) {
	var n int64
	err := r.db.WithContext(ctx).Model(&domain.ContactMessage{}).
		Where("email = ? AND message = ? AND created_at >= ?", email, message, since).
		Limit(1).Count(&n).Error
	return n > 0, err
}

func (r *contactRepo) List(ctx context.Context, limit int) ([]domain.ContactMessage, error) {
	var list []domain.ContactMessage
	err := r.db.WithContext(ctx).Order("created_at DESC, id DESC").Limit(limit).Find(&list).Error
	return list, err
}

func (r *contactRepo) CountUnread(ctx context.Context) (int64, error) {
	var n int64
	err := r.db.WithContext(ctx).Model(&domain.ContactMessage{}).Where("is_read = ?", false).Count(&n).Error
	return n, err
}

func (r *contactRepo) SetRead(ctx context.Context, id uint, read bool) error {
	res := r.db.WithContext(ctx).Model(&domain.ContactMessage{}).Where("id = ?", id).Update("is_read", read)
	if res.Error != nil {
		return res.Error
	}
	if res.RowsAffected == 0 {
		return gorm.ErrRecordNotFound
	}
	return nil
}

func (r *contactRepo) SetEmailStatus(ctx context.Context, id uint, status string) error {
	return r.db.WithContext(ctx).Model(&domain.ContactMessage{}).Where("id = ?", id).
		Update("email_status", status).Error
}

func (r *contactRepo) Delete(ctx context.Context, id uint) error {
	res := r.db.WithContext(ctx).Delete(&domain.ContactMessage{}, id)
	if res.Error != nil {
		return res.Error
	}
	if res.RowsAffected == 0 {
		return gorm.ErrRecordNotFound
	}
	return nil
}

// Prune keeps the newest `keep` messages and deletes older ones that were
// already read (unread messages are never dropped).
func (r *contactRepo) Prune(ctx context.Context, keep int) error {
	return r.db.WithContext(ctx).Exec(`
		DELETE FROM contact_messages
		WHERE is_read = true AND id NOT IN (
			SELECT id FROM contact_messages ORDER BY created_at DESC, id DESC LIMIT ?
		)`, keep).Error
}
