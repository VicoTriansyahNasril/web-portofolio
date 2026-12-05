package domain

import "time"

// RevokedToken is a logged-out session token (by its jti), kept until the
// token would have expired anyway.
type RevokedToken struct {
	JTI       string    `gorm:"primaryKey;size:64"`
	ExpiresAt time.Time `gorm:"index;not null"`
}
