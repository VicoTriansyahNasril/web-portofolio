package config

import (
	"errors"
	"fmt"
	"os"
	"strconv"
	"strings"
)

type Config struct {
	AppPort       string
	DBHost        string
	DBPort        string
	DBUser        string
	DBPassword    string
	DBName        string
	DBSSLMode     string
	JWTSecret     string
	AdminEmail    string
	AdminPassword string
	CORSOrigins   string
	CloudinaryURL string
	RedisURL      string
	SMTPHost      string
	SMTPPort      string
	SMTPUser      string
	SMTPPass      string
	ContactEmail  string
	// ResendAPIKey enables email notifications over HTTPS (resend.com).
	// Needed on hosts that block SMTP, such as Render's free tier.
	ResendAPIKey string
	// MailFrom is the sender of notification emails. Resend's shared
	// onboarding@resend.dev may only send to the Resend account's own address.
	MailFrom string
	// DeployHookURL is a Vercel deploy hook; content changes trigger a new
	// frontend build so link previews, sitemap and RSS stay current.
	DeployHookURL string
	// CookieSecure sets the Secure attribute on the admin session cookie.
	// Enable (COOKIE_SECURE=true) in production behind HTTPS; default false
	// so local http dev keeps working.
	CookieSecure bool
	// ProxyHops is how many public proxies sit in front of this server and
	// append to X-Forwarded-For (private/internal hops are skipped on their
	// own). Production is browser -> Vercel rewrite -> Render, so 1.
	ProxyHops int
	// AnalyticsRetentionDays: page visits older than this are pruned so the
	// table stays inside the free database quota. 0 keeps everything.
	AnalyticsRetentionDays int
	// ProductionMode turns weak configuration into a startup error instead
	// of a warning. On when COOKIE_SECURE=true or APP_ENV=production.
	ProductionMode bool
}

// minJWTSecret: HS256 keys shorter than the hash output are guessable
// offline from a single captured token.
const minJWTSecret = 32

func getenv(k, def string) string {
	if v := os.Getenv(k); v != "" {
		return v
	}
	return def
}

func getbool(k string, def bool) bool {
	v, err := strconv.ParseBool(os.Getenv(k))
	if err != nil {
		return def
	}
	return v
}

func getint(k string, def int) int {
	v, err := strconv.Atoi(os.Getenv(k))
	if err != nil {
		return def
	}
	return v
}

// Validate reports configuration that would leave the server insecure.
// Fatal problems come back as errors; the rest as warnings to log.
func (c Config) Validate() (warnings []string, err error) {
	var fatal []string
	if len(c.JWTSecret) < minJWTSecret {
		fatal = append(fatal, fmt.Sprintf("JWT_SECRET must be at least %d characters (generate one: openssl rand -base64 48)", minJWTSecret))
	}
	if c.AdminEmail == "" || c.AdminPassword == "" {
		fatal = append(fatal, "ADMIN_EMAIL and ADMIN_PASSWORD must be set")
	} else if len(c.AdminPassword) < 12 {
		warnings = append(warnings, "ADMIN_PASSWORD is shorter than 12 characters; use a long random password")
	}
	if c.ProxyHops < 0 {
		fatal = append(fatal, "PROXY_HOPS must not be negative")
	}
	weak := []string{}
	if strings.TrimSpace(c.CORSOrigins) == "" {
		weak = append(weak, "CORS_ORIGINS is empty: cross-origin browsers are refused")
	}
	if !c.CookieSecure {
		weak = append(weak, "COOKIE_SECURE is false: the admin cookie is sent over plain http")
	}
	if os.Getenv("ANALYTICS_SALT") == "" {
		weak = append(weak, "ANALYTICS_SALT is not set: visitor hashes use the built-in salt")
	}
	if c.ProductionMode && !c.CookieSecure {
		fatal = append(fatal, "COOKIE_SECURE must be true in production")
	}
	warnings = append(warnings, weak...)
	if len(fatal) > 0 {
		return warnings, errors.New(strings.Join(fatal, "; "))
	}
	return warnings, nil
}

func Load() Config {
	cookieSecure := getbool("COOKIE_SECURE", false)
	return Config{
		ProxyHops:              getint("PROXY_HOPS", 1),
		AnalyticsRetentionDays: getint("ANALYTICS_RETENTION_DAYS", 180),
		ProductionMode:         cookieSecure || strings.EqualFold(os.Getenv("APP_ENV"), "production"),
		AppPort:                getenv("APP_PORT", "8080"),
		DBHost:                 getenv("DB_HOST", "db"),
		DBPort:                 getenv("DB_PORT", "5432"),
		DBUser:                 getenv("DB_USER", ""),
		DBPassword:             getenv("DB_PASSWORD", ""),
		DBName:                 getenv("DB_NAME", ""),
		DBSSLMode:              getenv("DB_SSL_MODE", "disable"),
		JWTSecret:              getenv("JWT_SECRET", ""),
		AdminEmail:             getenv("ADMIN_EMAIL", ""),
		AdminPassword:          getenv("ADMIN_PASSWORD", ""),
		CORSOrigins:            getenv("CORS_ORIGINS", ""),
		CloudinaryURL:          getenv("CLOUDINARY_URL", ""),
		RedisURL:               getenv("REDIS_URL", ""),
		SMTPHost:               getenv("SMTP_HOST", ""),
		SMTPPort:               getenv("SMTP_PORT", ""),
		SMTPUser:               getenv("SMTP_USER", ""),
		SMTPPass:               getenv("SMTP_PASS", ""),
		ContactEmail:           getenv("CONTACT_EMAIL", getenv("ADMIN_EMAIL", "")),
		CookieSecure:           cookieSecure,
		ResendAPIKey:           getenv("RESEND_API_KEY", ""),
		MailFrom:               getenv("MAIL_FROM", "Portfolio <onboarding@resend.dev>"),
		DeployHookURL:          getenv("DEPLOY_HOOK_URL", ""),
	}
}
