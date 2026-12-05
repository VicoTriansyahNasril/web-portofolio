package dto

// --- Auth ---
type LoginReq struct {
	Email    string `json:"email" binding:"required,email"`
	Password string `json:"password" binding:"required"`
}

// --- Projects ---
type CreateProjectReq struct {
	Slug       string   `json:"slug" binding:"required"`
	Title      string   `json:"title" binding:"required"`
	Summary    string   `json:"summary" binding:"required"`
	Body       string   `json:"body"`
	CoverURL   string   `json:"cover_url"`
	RepoURL    string   `json:"repo_url"`
	DemoURL    string   `json:"demo_url"`
	Role       string   `json:"role"`
	Status     string   `json:"status"`
	IsFeatured bool     `json:"is_featured"`
	World      string   `json:"world"`
	Gallery    []string `json:"gallery"`
	TechStack  string   `json:"tech_stack"`
	StartDate  string   `json:"start_date"`
	EndDate    string   `json:"end_date"`
}

type UpdateProjectReq struct {
	Slug       *string   `json:"slug"`
	Title      *string   `json:"title"`
	Summary    *string   `json:"summary"`
	Body       *string   `json:"body"`
	CoverURL   *string   `json:"cover_url"`
	RepoURL    *string   `json:"repo_url"`
	DemoURL    *string   `json:"demo_url"`
	Role       *string   `json:"role"`
	Status     *string   `json:"status"`
	IsFeatured *bool     `json:"is_featured"`
	World      *string   `json:"world"`
	Gallery    *[]string `json:"gallery"`
	SortOrder  *int      `json:"sort_order"`
	TechStack  *string   `json:"tech_stack"`
	StartDate  *string   `json:"start_date"`
	EndDate    *string   `json:"end_date"`
}

// --- Common Reorder ---
type ReorderItem struct {
	ID        uint `json:"id"`
	SortOrder int  `json:"sort_order"`
}

type ReorderReq struct {
	Orders []ReorderItem `json:"orders" binding:"required"`
}

// --- Skills ---
type SkillReq struct {
	Group string `json:"group" binding:"required"`
	Name  string `json:"name" binding:"required"`
}

// --- Achievements ---
type AchievementReq struct {
	Title         string `json:"title" binding:"required"`
	Issuer        string `json:"issuer" binding:"required"`
	Date          string `json:"date" binding:"required"`
	Description   string `json:"description"`
	CredentialURL string `json:"credential_url"`
	LinkText      string `json:"link_text"`
}

// --- Experiences ---
type ExperienceReq struct {
	Type        string  `json:"type" binding:"required"`
	Title       string  `json:"title" binding:"required"`
	EntityName  string  `json:"entity_name" binding:"required"`
	Location    string  `json:"location"`
	Description string  `json:"description"`
	StartDate   string  `json:"start_date" binding:"required"`
	EndDate     *string `json:"end_date"`
	SortOrder   int     `json:"sort_order"`
}

// --- Profile ---
type SocialLinkReq struct {
	Name   string `json:"name"`
	URL    string `json:"url"`
	Icon   string `json:"icon"`
	Active bool   `json:"active"`
}

type ProfileReq struct {
	FullName        string          `json:"full_name"`
	Headline        string          `json:"headline"`
	Bio             string          `json:"bio"`
	PhotoURL        string          `json:"photo_url"`
	Location        string          `json:"location"`
	ResumeURL       string          `json:"resume_url"`
	SkillGroupOrder string          `json:"skill_group_order"`
	Socials         []SocialLinkReq `json:"socials"`
}

// --- Analytics ---
type TrackVisitReq struct {
	Path string `json:"path" binding:"required"`
	// random per-browser id from localStorage (preferred visitor identity)
	VisitorID string `json:"visitorId"`
}

// --- Contact ---
// Fields are validated (and cleaned) by the contact service so visitors get
// readable messages. Website is a honeypot: hidden from people, filled in by
// bots; a request that fills it is accepted and silently dropped.
type ContactReq struct {
	Name    string `json:"name"`
	Email   string `json:"email"`
	Message string `json:"message"`
	Website string `json:"website"`
}

// --- Testimonials ---
type TestimonialReq struct {
	Name      string `json:"name" binding:"required"`
	Role      string `json:"role"`
	Company   string `json:"company"`
	AvatarURL string `json:"avatar_url"`
	Content   string `json:"content" binding:"required"`
	Rating    *int   `json:"rating"`
	IsVisible *bool  `json:"is_visible"`
	SortOrder *int   `json:"sort_order"`
}

// --- Journal ---
type JournalBlockReq struct {
	T     string   `json:"t"`
	Text  string   `json:"text"`
	Items []string `json:"items"`
	Lang  string   `json:"lang"`
}

// JournalReq is the body of POST/PUT /api/admin/journal. Validation happens in
// the service so errors can be human readable.
type JournalReq struct {
	Slug        string            `json:"slug"`
	Title       string            `json:"title"`
	Excerpt     string            `json:"excerpt"`
	Kind        string            `json:"kind"`
	Date        string            `json:"date"`
	ReadMinutes int               `json:"read_minutes"`
	Tags        []string          `json:"tags"`
	Body        []JournalBlockReq `json:"body"`
	Published   *bool             `json:"published"`
}

// --- Client errors ---
// An error caught in a visitor's browser (window.onerror, unhandled
// rejections, the React error boundary). Long fields are cut, not rejected.
type ClientErrorReq struct {
	Message string `json:"message"`
	Stack   string `json:"stack"`
	Path    string `json:"path"`
}
