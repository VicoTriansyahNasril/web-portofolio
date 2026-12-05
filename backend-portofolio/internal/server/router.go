package server

import (
	"context"
	"encoding/json"
	"log"
	"net/http"
	"net/url"
	"strings"
	"sync"
	"time"

	"backend-portofolio/internal/adapters/handler"
	"backend-portofolio/internal/adapters/repository"
	"backend-portofolio/internal/cache"
	"backend-portofolio/internal/config"
	"backend-portofolio/internal/core/services"
	"backend-portofolio/internal/deployhook"
	"backend-portofolio/internal/middleware"
	"backend-portofolio/internal/websocket"

	"github.com/gin-contrib/gzip"
	"github.com/gin-gonic/gin"
	gows "github.com/gorilla/websocket"
	"gorm.io/gorm"
)

// wsIdle drops tabs that went silent (closed laptop, dead network): the
// frontend pings every ~25 s, so 70 s without a message means it is gone.
const wsIdle = 70 * time.Second

// wsPerIP caps open websocket connections from one address (a person's tabs
// or an office behind one NAT), so one client can't exhaust memory.
const wsPerIP = 20

// connLimiter counts open connections per client address.
type connLimiter struct {
	mu  sync.Mutex
	n   map[string]int
	max int
}

func (l *connLimiter) acquire(ip string) bool {
	l.mu.Lock()
	defer l.mu.Unlock()
	if l.n[ip] >= l.max {
		return false
	}
	l.n[ip]++
	return true
}

func (l *connLimiter) release(ip string) {
	l.mu.Lock()
	defer l.mu.Unlock()
	if l.n[ip]--; l.n[ip] <= 0 {
		delete(l.n, ip)
	}
}

// originChecker accepts websocket handshakes from the configured frontend
// origins (CORS_ORIGINS). Without a whitelist only same-host and localhost
// pages may connect (local development). Requests without an Origin header
// don't come from a browser page and can't be cross-site hijacked.
func originChecker(origins string) func(r *http.Request) bool {
	allowed := map[string]struct{}{}
	for _, o := range strings.Split(origins, ",") {
		if o = strings.TrimSpace(o); o != "" {
			allowed[o] = struct{}{}
		}
	}
	return func(r *http.Request) bool {
		origin := r.Header.Get("Origin")
		if origin == "" {
			return true
		}
		if _, ok := allowed[origin]; ok {
			return true
		}
		u, err := url.Parse(origin)
		if err != nil {
			return false
		}
		if strings.EqualFold(u.Host, r.Host) {
			return true
		}
		if len(allowed) == 0 {
			h := u.Hostname()
			return h == "localhost" || h == "127.0.0.1" || h == "::1"
		}
		return false
	}
}

func wsHandler(upgrader *gows.Upgrader, limit *connLimiter) gin.HandlerFunc {
	return func(c *gin.Context) {
		ip := c.ClientIP()
		if !limit.acquire(ip) {
			c.AbortWithStatusJSON(http.StatusTooManyRequests, gin.H{"error": "too many connections"})
			return
		}
		defer limit.release(ip)
		conn, err := upgrader.Upgrade(c.Writer, c.Request, nil)
		if err != nil {
			return
		}
		hub := websocket.GetHub()
		hub.Register(conn, ip, c.Request.UserAgent())
		defer hub.UnregisterClient(conn)
		conn.SetReadLimit(2048)
		for {
			_ = conn.SetReadDeadline(time.Now().Add(wsIdle))
			_, data, err := conn.ReadMessage()
			if err != nil {
				break
			}
			var msg websocket.ClientMessage
			if json.Unmarshal(data, &msg) == nil && msg.Type != "" {
				hub.Update(conn, msg)
			}
		}
	}
}

// liveCheck answers without touching the database or cache: point uptime
// pingers here so keeping the server awake doesn't keep the (serverless,
// per-hour billed) database awake too.
func liveCheck(c *gin.Context) {
	c.JSON(http.StatusOK, gin.H{"status": "active", "time": time.Now().Unix()})
}

// healthCheck reports the database and cache too (wakes the database).
func healthCheck(dbConn *gorm.DB) gin.HandlerFunc {
	return func(c *gin.Context) {
		ctx, cancel := context.WithTimeout(c.Request.Context(), 3*time.Second)
		defer cancel()
		dbStatus := "up"
		sqlDB, err := dbConn.DB()
		if err != nil || sqlDB.PingContext(ctx) != nil {
			dbStatus = "down"
		}
		cacheStatus := "up"
		if !cache.Ping(ctx) {
			cacheStatus = "down"
		}
		c.JSON(http.StatusOK, gin.H{
			"status":        "active",
			"database":      dbStatus,
			"cache":         cacheStatus,
			"cache_backend": cache.Backend(),
			"time":          time.Now().Unix(),
		})
	}
}

func SetupRouter(cfg *config.Config, dbConn *gorm.DB) *gin.Engine {
	gin.SetMode(gin.ReleaseMode)

	r := gin.New()
	// client address: resolved once from the forwarding chain (see
	// middleware.ClientIP); gin's own X-Forwarded-For trust is off
	_ = r.SetTrustedProxies(nil)
	r.TrustedPlatform = middleware.ClientIPHeader
	r.Use(middleware.ClientIP(cfg.ProxyHops))
	errorLog := services.NewErrorLogService(repository.NewErrorReportRepo(dbConn))
	handler.SetServerErrorSink(errorLog)
	errorHdl := handler.NewErrorReportHandler(errorLog)
	r.Use(handler.Recovery())
	r.Use(gin.Logger())

	r.Use(middleware.SecurityHeaders())
	r.Use(middleware.CORSMiddleware(cfg.CORSOrigins))
	r.Use(middleware.GlobalLimit)
	r.Use(middleware.BodyLimit(2 << 20))
	r.Use(gzip.Gzip(gzip.DefaultCompression))

	r.Match([]string{"GET", "HEAD"}, "/health/live", liveCheck)
	r.Match([]string{"GET", "HEAD"}, "/health", healthCheck(dbConn))
	upgrader := &gows.Upgrader{
		ReadBufferSize:  1024,
		WriteBufferSize: 1024,
		CheckOrigin:     originChecker(cfg.CORSOrigins),
	}
	r.GET("/ws", wsHandler(upgrader, &connLimiter{n: map[string]int{}, max: wsPerIP}))

	projectRepo := repository.NewProjectRepo(dbConn)
	projectSvc := services.NewProjectService(projectRepo)
	projectHdl := handler.NewProjectHandler(projectSvc)

	profileRepo := repository.NewProfileRepo(dbConn)
	profileSvc := services.NewProfileService(profileRepo)
	profileHdl := handler.NewProfileHandler(profileSvc)

	skillRepo := repository.NewSkillRepo(dbConn)
	skillSvc := services.NewSkillService(skillRepo, profileRepo)
	skillHdl := handler.NewSkillHandler(skillSvc)

	achievementRepo := repository.NewAchievementRepo(dbConn)
	achievementSvc := services.NewAchievementService(achievementRepo)
	achievementHdl := handler.NewAchievementHandler(achievementSvc)

	experienceRepo := repository.NewExperienceRepo(dbConn)
	experienceSvc := services.NewExperienceService(experienceRepo)
	experienceHdl := handler.NewExperienceHandler(experienceSvc)

	analyticsRepo := repository.NewAnalyticsRepo(dbConn)
	analyticsSvc := services.NewAnalyticsService(analyticsRepo, time.Duration(cfg.AnalyticsRetentionDays)*24*time.Hour)
	analyticsHdl := handler.NewAnalyticsHandler(analyticsSvc)

	testimonialRepo := repository.NewTestimonialRepo(dbConn)
	testimonialSvc := services.NewTestimonialService(testimonialRepo)
	testimonialHdl := handler.NewTestimonialHandler(testimonialSvc)

	journalRepo := repository.NewJournalRepo(dbConn)
	journalSvc := services.NewJournalService(journalRepo)
	journalHdl := handler.NewJournalHandler(journalSvc)

	siteCopyHdl := handler.NewSiteCopyHandler(services.NewSiteCopyService(repository.NewSiteCopyRepo(dbConn)))

	authSvc := services.NewAuthService(cfg.JWTSecret, cfg.AdminEmail, cfg.AdminPassword, repository.NewRevokedTokenRepo(dbConn))
	loadCtx, cancelLoad := context.WithTimeout(context.Background(), 10*time.Second)
	if err := authSvc.LoadRevocations(loadCtx); err != nil {
		// retried on the first admin request; until then sessions are refused
		log.Printf("[auth] load revoked tokens: %v", err)
	}
	cancelLoad()
	websocket.GetHub().SetAdminVerifier(authSvc.VerifyWSTicket)
	authHdl := handler.NewAuthHandler(authSvc, cfg.CookieSecure)

	uploadSvc := services.NewUploadService(cfg.CloudinaryURL)
	uploadHdl := handler.NewUploadHandler(uploadSvc)

	mailer := services.NewMailer(cfg.ResendAPIKey, cfg.MailFrom, cfg.SMTPHost, cfg.SMTPPort, cfg.SMTPUser, cfg.SMTPPass)
	contactSvc := services.NewContactService(repository.NewContactRepo(dbConn), mailer, cfg.ContactEmail)
	contactHdl := handler.NewContactHandler(contactSvc)

	publicAPI := r.Group("/api")
	publicAPI.Use(middleware.NoStore())
	{
		publicAPI.GET("/projects", projectHdl.ListPublic)
		publicAPI.GET("/projects/:slug", projectHdl.GetBySlug)
		publicAPI.GET("/profile", profileHdl.GetPublic)
		publicAPI.GET("/site-copy", siteCopyHdl.Get)
		publicAPI.GET("/skills", skillHdl.ListPublic)
		publicAPI.GET("/experiences", experienceHdl.ListPublic)
		publicAPI.GET("/achievements", achievementHdl.ListPublic)
		publicAPI.GET("/testimonials", testimonialHdl.ListPublic)
		publicAPI.GET("/journal", journalHdl.ListPublic)
		publicAPI.GET("/journal/:slug", journalHdl.GetBySlug)
		publicAPI.GET("/analytics/stats", analyticsHdl.GetPublicStats)
	}

	r.POST("/api/track", middleware.TrackLimit, middleware.BodyLimit(4<<10), analyticsHdl.TrackVisit)
	r.POST("/api/client-errors", middleware.ClientErrorLimit, middleware.BodyLimit(16<<10), errorHdl.Report)
	r.POST("/api/contact", middleware.ContactLimit, middleware.BodyLimit(16<<10), contactHdl.SendMessage)
	r.POST("/api/auth/login", middleware.LoginLimit, authHdl.Login)
	r.POST("/api/auth/logout", authHdl.Logout)
	r.GET("/api/auth/me", middleware.JWTAuth(authSvc), authHdl.Me)
	r.GET("/api/auth/ws-ticket", middleware.JWTAuth(authSvc), authHdl.WSTicket)

	// content that is baked into the static frontend (page metadata, preview
	// images, sitemap, RSS) triggers a debounced rebuild after it changes
	rebuild := deployhook.Middleware(deployhook.New(cfg.DeployHookURL, 2*time.Minute),
		"/api/admin/projects", "/api/admin/journal", "/api/admin/profile", "/api/admin/site-copy")
	admin := r.Group("/api/admin", middleware.JWTAuth(authSvc), middleware.CSRFProtection(), rebuild)
	{
		admin.GET("/projects", projectHdl.AdminList)
		admin.GET("/projects/:id", projectHdl.GetAdminByID)
		admin.POST("/projects", projectHdl.Create)
		admin.PUT("/projects/:id", projectHdl.Update)
		admin.DELETE("/projects/:id", projectHdl.Delete)
		admin.POST("/projects/reorder", projectHdl.Reorder)

		admin.PUT("/profile", profileHdl.Upsert)
		admin.PUT("/site-copy", siteCopyHdl.Update)

		admin.GET("/skills", skillHdl.ListAdmin)
		admin.POST("/skills", skillHdl.Create)
		admin.PUT("/skills/:id", skillHdl.Update)
		admin.DELETE("/skills/:id", skillHdl.Delete)
		admin.POST("/skills/reorder", skillHdl.Reorder)

		admin.GET("/experiences", experienceHdl.ListAdmin)
		admin.POST("/experiences", experienceHdl.Create)
		admin.PUT("/experiences/:id", experienceHdl.Update)
		admin.DELETE("/experiences/:id", experienceHdl.Delete)
		admin.POST("/experiences/reorder", experienceHdl.Reorder)

		admin.GET("/achievements", achievementHdl.ListAdmin)
		admin.POST("/achievements", achievementHdl.Create)
		admin.PUT("/achievements/:id", achievementHdl.Update)
		admin.DELETE("/achievements/:id", achievementHdl.Delete)
		admin.POST("/achievements/reorder", achievementHdl.Reorder)

		admin.GET("/testimonials", testimonialHdl.ListAdmin)
		admin.POST("/testimonials", testimonialHdl.Create)
		admin.PUT("/testimonials/:id", testimonialHdl.Update)
		admin.DELETE("/testimonials/:id", testimonialHdl.Delete)
		admin.POST("/testimonials/reorder", testimonialHdl.Reorder)

		admin.GET("/journal", journalHdl.ListAdmin)
		admin.GET("/journal/:id", journalHdl.GetAdmin)
		admin.POST("/journal", journalHdl.Create)
		admin.PUT("/journal/:id", journalHdl.Update)
		admin.DELETE("/journal/:id", journalHdl.Delete)

		admin.GET("/errors", errorHdl.List)
		admin.GET("/errors/unresolved", errorHdl.Unresolved)
		admin.PUT("/errors/:id/resolved", errorHdl.SetResolved)
		admin.DELETE("/errors/:id", errorHdl.Delete)
		admin.DELETE("/errors", errorHdl.DeleteResolved)

		admin.GET("/messages", contactHdl.List)
		admin.GET("/messages/unread", contactHdl.UnreadCount)
		admin.PUT("/messages/:id/read", contactHdl.SetRead)
		admin.DELETE("/messages/:id", contactHdl.Delete)

		admin.GET("/analytics/visitors", analyticsHdl.GetVisitorsSummary)
		admin.GET("/analytics/presence", analyticsHdl.GetPresence)
		admin.GET("/analytics/visitors/:visitorHash", analyticsHdl.GetVisitorDetail)

		admin.GET("/upload/signature", uploadHdl.GetSignature)
	}

	return r
}
