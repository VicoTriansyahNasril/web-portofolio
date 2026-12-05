package domain

import (
	"errors"
	"time"
)

// Email notification state of a contact message.
const (
	MailPending = "pending" // being sent
	MailSent    = "sent"
	MailFailed  = "failed"
	MailOff     = "off" // no mail provider configured: the inbox is the only copy
)

// ContactMessage is a message left through the public contact form. Every
// message is stored first, so nothing is lost when the email notification
// fails (free hosting such as Render blocks SMTP entirely).
type ContactMessage struct {
	ID          uint      `json:"id" gorm:"primaryKey"`
	Name        string    `json:"name" gorm:"size:100;not null"`
	Email       string    `json:"email" gorm:"size:254;not null;index"`
	Message     string    `json:"message" gorm:"type:text;not null"`
	Read        bool      `json:"read" gorm:"column:is_read;not null;default:false;index"`
	EmailStatus string    `json:"email_status" gorm:"size:10;not null;default:pending"`
	CreatedAt   time.Time `json:"created_at" gorm:"index"`
}

// ErrRateLimited means the caller should slow down; handlers map it to 429.
var ErrRateLimited = errors.New("rate limited")
