package dto

import "time"

// JournalBlockRes mirrors domain.JournalBlock on the wire.
type JournalBlockRes struct {
	T     string   `json:"t"`
	Text  string   `json:"text,omitempty"`
	Items []string `json:"items,omitempty"`
	Lang  string   `json:"lang,omitempty"`
}

// JournalListItem is a journal entry without its body (public list).
type JournalListItem struct {
	ID          uint      `json:"id"`
	Slug        string    `json:"slug"`
	Title       string    `json:"title"`
	Excerpt     string    `json:"excerpt"`
	Kind        string    `json:"kind"`
	Date        string    `json:"date"` // YYYY-MM-DD
	ReadMinutes int       `json:"read_minutes"`
	Tags        []string  `json:"tags"`
	Published   bool      `json:"published"`
	CreatedAt   time.Time `json:"created_at"`
	UpdatedAt   time.Time `json:"updated_at"`
}

// JournalDetail is a full journal entry including its body.
type JournalDetail struct {
	ID          uint              `json:"id"`
	Slug        string            `json:"slug"`
	Title       string            `json:"title"`
	Excerpt     string            `json:"excerpt"`
	Kind        string            `json:"kind"`
	Date        string            `json:"date"` // YYYY-MM-DD
	ReadMinutes int               `json:"read_minutes"`
	Tags        []string          `json:"tags"`
	Body        []JournalBlockRes `json:"body"`
	Published   bool              `json:"published"`
	CreatedAt   time.Time         `json:"created_at"`
	UpdatedAt   time.Time         `json:"updated_at"`
}
