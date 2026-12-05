package domain

import "time"

// SiteCopy holds the editable wording of the public site (section titles,
// taglines, journal intro, SEO description …) as key -> text. There is one
// row. A key that is absent means "use the default written in the frontend",
// so the site reads the same until a text is actually changed in the admin.
type SiteCopy struct {
	ID        uint              `json:"-" gorm:"primaryKey"`
	Texts     map[string]string `json:"texts" gorm:"type:text;serializer:json"`
	UpdatedAt time.Time         `json:"updated_at"`
}
