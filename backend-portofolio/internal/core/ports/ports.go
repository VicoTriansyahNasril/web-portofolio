package ports

import (
	"backend-portofolio/internal/core/domain"
	"backend-portofolio/internal/dto"
	"context"
	"time"
)

// --- Repositories ---

type ProjectRepository interface {
	Create(ctx context.Context, project *domain.Project) error
	Update(ctx context.Context, project *domain.Project) error
	Delete(ctx context.Context, id uint) error
	FindByID(ctx context.Context, id uint) (*domain.Project, error)
	FindBySlug(ctx context.Context, slug string) (*domain.Project, error)
	FindAllPublic(ctx context.Context) ([]domain.Project, error)
	FindAllAdmin(ctx context.Context) ([]domain.Project, error)
	GetMaxSortOrder(ctx context.Context) (int, error)
	Reorder(ctx context.Context, orders []dto.ReorderItem) error
}

type ProfileRepository interface {
	Get(ctx context.Context) (*domain.Profile, error)
	Upsert(ctx context.Context, profile *domain.Profile) error
	UpdateSocialLinks(ctx context.Context, profileID uint, links []domain.SocialLink) error
}

type SkillRepository interface {
	ListPublic(ctx context.Context) ([]domain.Skill, error)
	ListAdmin(ctx context.Context) ([]domain.Skill, error)
	Create(ctx context.Context, skill *domain.Skill) error
	Update(ctx context.Context, skill *domain.Skill) error
	Delete(ctx context.Context, id uint) error
	Reorder(ctx context.Context, orders []struct {
		ID        uint `json:"id"`
		SortOrder int  `json:"sort_order"`
	}) error
	GetMaxSortOrder(ctx context.Context) (int, error)
}

type AchievementRepository interface {
	ListPublic(ctx context.Context) ([]domain.Achievement, error)
	ListAdmin(ctx context.Context) ([]domain.Achievement, error)
	Create(ctx context.Context, achievement *domain.Achievement) error
	Update(ctx context.Context, achievement *domain.Achievement) error
	Delete(ctx context.Context, id uint) error
	Reorder(ctx context.Context, orders []struct {
		ID        uint `json:"id"`
		SortOrder int  `json:"sort_order"`
	}) error
	GetMaxSortOrder(ctx context.Context) (int, error)
}

type ExperienceRepository interface {
	ListPublic(ctx context.Context) ([]domain.Experience, error)
	ListAdmin(ctx context.Context) ([]domain.Experience, error)
	Create(ctx context.Context, experience *domain.Experience) error
	Update(ctx context.Context, experience *domain.Experience) error
	Delete(ctx context.Context, id uint) error
	Reorder(ctx context.Context, orders []dto.ReorderItem) error
	GetMaxSortOrder(ctx context.Context) (int, error)
}

type AnalyticsRepository interface {
	RecordVisit(ctx context.Context, visit *domain.PageVisit) error
	GetVisitorSummaries(ctx context.Context) ([]domain.VisitorSummary, error)
	GetVisitsByHash(ctx context.Context, hash string) ([]domain.PageVisit, error)
	// Totals counts unique visitors and page views in one aggregate query.
	Totals(ctx context.Context) (visitors, views int64, err error)
	// PruneBefore deletes visits older than t, returning how many went.
	PruneBefore(ctx context.Context, t time.Time) (int64, error)
}

type TestimonialRepository interface {
	ListPublic(ctx context.Context) ([]domain.Testimonial, error)
	ListAdmin(ctx context.Context) ([]domain.Testimonial, error)
	FindByID(ctx context.Context, id uint) (*domain.Testimonial, error)
	Create(ctx context.Context, testimonial *domain.Testimonial) error
	Update(ctx context.Context, testimonial *domain.Testimonial) error
	Delete(ctx context.Context, id uint) error
	Reorder(ctx context.Context, orders []dto.ReorderItem) error
	GetMaxSortOrder(ctx context.Context) (int, error)
}

type JournalRepository interface {
	ListPublic(ctx context.Context) ([]domain.JournalEntry, error)
	ListAdmin(ctx context.Context) ([]domain.JournalEntry, error)
	FindPublishedBySlug(ctx context.Context, slug string) (*domain.JournalEntry, error)
	FindByID(ctx context.Context, id uint) (*domain.JournalEntry, error)
	Create(ctx context.Context, entry *domain.JournalEntry) error
	Update(ctx context.Context, entry *domain.JournalEntry) error
	Delete(ctx context.Context, id uint) error
}

// --- Services ---

type ProjectService interface {
	GetPublicList(ctx context.Context) ([]domain.Project, error)
	GetPublicBySlug(ctx context.Context, slug string) (*domain.Project, error)
	GetAdminList(ctx context.Context) ([]domain.Project, error)
	GetAdminByID(ctx context.Context, id uint) (*domain.Project, error)
	CreateProject(ctx context.Context, req dto.CreateProjectReq) (*domain.Project, error)
	UpdateProject(ctx context.Context, id uint, req dto.UpdateProjectReq) error
	DeleteProject(ctx context.Context, id uint) error
	ReorderProjects(ctx context.Context, req dto.ReorderReq) error
}

type SiteCopyRepository interface {
	Get(ctx context.Context) (*domain.SiteCopy, error)
	Save(ctx context.Context, texts map[string]string) (*domain.SiteCopy, error)
}

type SiteCopyService interface {
	GetSiteCopy(ctx context.Context) (*domain.SiteCopy, error)
	UpdateSiteCopy(ctx context.Context, texts map[string]string) (*domain.SiteCopy, error)
}

type ProfileService interface {
	GetPublicProfile(ctx context.Context) (*domain.Profile, error)
	UpdateProfile(ctx context.Context, reqProfile domain.Profile, reqSocials []domain.SocialLink) error
}

type SkillService interface {
	GetPublicSkills(ctx context.Context) ([]domain.Skill, error)
	GetAdminSkills(ctx context.Context) ([]domain.Skill, error)
	CreateSkill(ctx context.Context, skill *domain.Skill) error
	UpdateSkill(ctx context.Context, id uint, reqSkill domain.Skill) error
	DeleteSkill(ctx context.Context, id uint) error
	ReorderSkills(ctx context.Context, orders []struct {
		ID        uint `json:"id"`
		SortOrder int  `json:"sort_order"`
	}) error
}

type AchievementService interface {
	GetPublicAchievements(ctx context.Context) ([]domain.Achievement, error)
	GetAdminAchievements(ctx context.Context) ([]domain.Achievement, error)
	CreateAchievement(ctx context.Context, req dto.AchievementReq) error
	UpdateAchievement(ctx context.Context, id uint, req dto.AchievementReq) error
	DeleteAchievement(ctx context.Context, id uint) error
	ReorderAchievements(ctx context.Context, orders []struct {
		ID        uint `json:"id"`
		SortOrder int  `json:"sort_order"`
	}) error
}

type ExperienceService interface {
	GetPublicExperiences(ctx context.Context) ([]domain.Experience, error)
	GetAdminExperiences(ctx context.Context) ([]domain.Experience, error)
	CreateExperience(ctx context.Context, req dto.ExperienceReq) error
	UpdateExperience(ctx context.Context, id uint, req dto.ExperienceReq) error
	DeleteExperience(ctx context.Context, id uint) error
	ReorderExperiences(ctx context.Context, req dto.ReorderReq) error
}

type AnalyticsService interface {
	TrackVisitor(ctx context.Context, visitorID, ip, userAgent, path string) error
	// visitors on the site right now, with their Visitor # where known
	GetPresence(ctx context.Context) ([]map[string]interface{}, error)
	GetVisitorsSummary(ctx context.Context) ([]map[string]interface{}, error)
	GetVisitorDetail(ctx context.Context, hash string) (map[string]interface{}, error)
	GetPublicStats(ctx context.Context) (map[string]interface{}, error)
}

type AuthService interface {
	Login(ctx context.Context, email, password string) (string, error)
	// ValidateToken accepts a session token that is correctly signed,
	// unexpired and not logged out.
	ValidateToken(token string) error
	// Logout revokes the session token; invalid tokens are ignored.
	Logout(ctx context.Context, token string) error
	// LoadRevocations reads logged-out tokens from storage (startup).
	LoadRevocations(ctx context.Context) error
	// IssueWSTicket returns a short-lived proof of an admin session that
	// the browser hands to the websocket (which can't see the cookie).
	IssueWSTicket() (string, error)
	VerifyWSTicket(ticket string) bool
}

type RevokedTokenRepository interface {
	Revoke(ctx context.Context, jti string, exp time.Time) error
	ListActive(ctx context.Context, now time.Time) ([]domain.RevokedToken, error)
	PruneExpired(ctx context.Context, now time.Time) error
}

type UploadService interface {
	GenerateSignature(ctx context.Context) (map[string]interface{}, error)
}

type ContactRepository interface {
	Create(ctx context.Context, m *domain.ContactMessage) error
	CountSince(ctx context.Context, since time.Time) (int64, error)
	ExistsRecent(ctx context.Context, email, message string, since time.Time) (bool, error)
	List(ctx context.Context, limit int) ([]domain.ContactMessage, error)
	CountUnread(ctx context.Context) (int64, error)
	SetRead(ctx context.Context, id uint, read bool) error
	SetEmailStatus(ctx context.Context, id uint, status string) error
	Delete(ctx context.Context, id uint) error
	Prune(ctx context.Context, keep int) error
}

// Mail is one notification email.
type Mail struct {
	To      string
	ReplyTo string
	Subject string
	Text    string
	HTML    string
}

// Mailer sends notification emails (Resend over HTTPS, or SMTP).
type Mailer interface {
	Send(ctx context.Context, m Mail) error
	// Enabled reports whether a provider is configured at all.
	Enabled() bool
}

type ErrorReportRepository interface {
	Upsert(ctx context.Context, e *domain.ErrorReport) (isNew bool, err error)
	List(ctx context.Context, limit int) ([]domain.ErrorReport, error)
	CountUnresolved(ctx context.Context) (int64, error)
	SetResolved(ctx context.Context, id uint, resolved bool) error
	Delete(ctx context.Context, id uint) error
	DeleteResolved(ctx context.Context) (int64, error)
	Prune(ctx context.Context, keep int) error
}

type ErrorLogService interface {
	// ReportClient records an error sent by a visitor's browser.
	ReportClient(ctx context.Context, req dto.ClientErrorReq, userAgent string) error
	// ReportServer records a server-side failure in the background.
	ReportServer(op, message, stack, path string)
	List(ctx context.Context) ([]domain.ErrorReport, error)
	UnresolvedCount(ctx context.Context) (int64, error)
	SetResolved(ctx context.Context, id uint, resolved bool) error
	Delete(ctx context.Context, id uint) error
	DeleteResolved(ctx context.Context) (int64, error)
}

type ContactService interface {
	// Submit validates and stores a message from the public form, then
	// notifies the owner by email in the background.
	Submit(ctx context.Context, req dto.ContactReq) error
	List(ctx context.Context) ([]domain.ContactMessage, error)
	UnreadCount(ctx context.Context) (int64, error)
	SetRead(ctx context.Context, id uint, read bool) error
	Delete(ctx context.Context, id uint) error
}

type TestimonialService interface {
	GetPublicTestimonials(ctx context.Context) ([]domain.Testimonial, error)
	GetAdminTestimonials(ctx context.Context) ([]domain.Testimonial, error)
	CreateTestimonial(ctx context.Context, req dto.TestimonialReq) error
	UpdateTestimonial(ctx context.Context, id uint, req dto.TestimonialReq) error
	DeleteTestimonial(ctx context.Context, id uint) error
	ReorderTestimonials(ctx context.Context, req dto.ReorderReq) error
}

type JournalService interface {
	GetPublicList(ctx context.Context) ([]domain.JournalEntry, error)
	GetPublicBySlug(ctx context.Context, slug string) (*domain.JournalEntry, error)
	GetAdminList(ctx context.Context) ([]domain.JournalEntry, error)
	// GetAdminByID returns any entry, drafts included (admin preview).
	GetAdminByID(ctx context.Context, id uint) (*domain.JournalEntry, error)
	CreateEntry(ctx context.Context, req dto.JournalReq) (*domain.JournalEntry, error)
	UpdateEntry(ctx context.Context, id uint, req dto.JournalReq) (*domain.JournalEntry, error)
	DeleteEntry(ctx context.Context, id uint) error
}
