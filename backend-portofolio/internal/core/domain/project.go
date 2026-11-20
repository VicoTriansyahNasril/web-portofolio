package domain

import "time"

type Project struct {
	ID          uint       `json:"id" gorm:"primaryKey"`
	Slug        string     `json:"slug" gorm:"uniqueIndex;size:160;not null"`
	Title       string     `json:"title" gorm:"size:220;not null"`
	Summary     string     `json:"summary" gorm:"size:1000"`
	Body        string     `json:"body" gorm:"type:text"`
	CoverURL    string     `json:"cover_url" gorm:"size:500"`
	RepoURL     string     `json:"repo_url" gorm:"size:500"`
	DemoURL     string     `json:"demo_url" gorm:"size:500"`
	TechStack   string     `json:"tech_stack" gorm:"size:500"`
	GalleryJSON string     `json:"gallery_json" gorm:"type:text"`
	Role        string     `json:"role" gorm:"size:40"`
	Status      string     `json:"status" gorm:"size:20;default:published;index"`
	IsFeatured  bool       `json:"is_featured" gorm:"default:false"`
	World       string     `json:"world" gorm:"size:20"` // planet diorama on the public site; empty = auto
	ViewCount   int        `json:"view_count" gorm:"default:0"`
	SortOrder   *int       `json:"sort_order" gorm:"index"`
	StartDate   *time.Time `json:"start_date"`
	EndDate     *time.Time `json:"end_date"`
	CreatedAt   time.Time  `json:"created_at" gorm:"index"`
	UpdatedAt   time.Time  `json:"updated_at"`
}
