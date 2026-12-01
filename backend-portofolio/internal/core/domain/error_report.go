package domain

import "time"

// Where an error report comes from.
const (
	ErrorSourceClient = "client" // a visitor's browser
	ErrorSourceServer = "server" // a 500 or a recovered panic in the API
)

// ErrorReport groups occurrences of one error (same fingerprint): a small,
// self-hosted alternative to an external error tracker, shown in the admin.
type ErrorReport struct {
	ID          uint      `json:"id" gorm:"primaryKey"`
	Source      string    `json:"source" gorm:"size:10;not null;index"`
	Fingerprint string    `json:"-" gorm:"size:64;not null;uniqueIndex"`
	Message     string    `json:"message" gorm:"size:500;not null"`
	Stack       string    `json:"stack" gorm:"type:text"`
	Path        string    `json:"path" gorm:"size:300"`
	UserAgent   string    `json:"user_agent" gorm:"size:300"`
	Count       int       `json:"count" gorm:"not null;default:1"`
	Resolved    bool      `json:"resolved" gorm:"not null;default:false;index"`
	FirstSeen   time.Time `json:"first_seen"`
	LastSeen    time.Time `json:"last_seen" gorm:"index"`
}
