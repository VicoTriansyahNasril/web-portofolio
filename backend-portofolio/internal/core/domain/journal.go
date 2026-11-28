package domain

import "time"

// Journal kinds ("Captain's Log").
const (
	JournalKindCatatan        = "catatan"
	JournalKindPelajaran      = "pelajaran"
	JournalKindBehindTheBuild = "behind-the-build"
	JournalKindRilis          = "rilis"
)

// Journal block types.
const (
	JournalBlockParagraph = "p"
	JournalBlockHeading   = "h"
	JournalBlockQuote     = "quote"
	JournalBlockList      = "list"
	JournalBlockCode      = "code"
)

// JournalBlock is one piece of an article body.
type JournalBlock struct {
	T     string   `json:"t"`
	Text  string   `json:"text,omitempty"`
	Items []string `json:"items,omitempty"`
	Lang  string   `json:"lang,omitempty"`
}

// JournalEntry is a Captain's Log article.
//
// Published deliberately has no gorm `default:true`: gorm would replace an
// explicit false with the default on Create. The service defaults it to true
// when the request omits it.
type JournalEntry struct {
	ID          uint           `json:"id" gorm:"primaryKey"`
	Slug        string         `json:"slug" gorm:"uniqueIndex;size:160;not null"`
	Title       string         `json:"title" gorm:"size:255;not null"`
	Excerpt     string         `json:"excerpt" gorm:"type:text"`
	Kind        string         `json:"kind" gorm:"size:30;index"`
	Date        time.Time      `json:"date" gorm:"type:date;index"`
	ReadMinutes int            `json:"read_minutes"`
	Tags        []string       `json:"tags" gorm:"type:text;serializer:json"`
	Body        []JournalBlock `json:"body" gorm:"type:text;serializer:json"`
	Published   bool           `json:"published" gorm:"not null;index"`
	CreatedAt   time.Time      `json:"created_at"`
	UpdatedAt   time.Time      `json:"updated_at"`
}
