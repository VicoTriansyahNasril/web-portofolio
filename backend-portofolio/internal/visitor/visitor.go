// Package visitor turns what a browser tells us into an anonymous, stable
// visitor identity, shared by page-visit analytics and live presence so both
// name the same person the same way.
package visitor

import (
	"crypto/sha256"
	"encoding/base64"
	"os"
	"regexp"
	"strings"
)

// legacySalt keeps hashes of visitors without a browser id (and existing
// rows) stable when ANALYTICS_SALT is not configured.
const legacySalt = "your-very-secret-static-salt-for-hashing-visitors"

var salt = func() string {
	if s := os.Getenv("ANALYTICS_SALT"); s != "" {
		return s
	}
	return legacySalt
}()

var idRe = regexp.MustCompile(`^[A-Za-z0-9-]{8,64}$`)

// ValidID reports whether id looks like the random id the frontend keeps in
// localStorage (a UUID); anything else is ignored.
func ValidID(id string) bool { return idRe.MatchString(id) }

// Hash is the anonymous visitor id. It prefers the browser's own random id
// (one per browser, stable across networks); without one it falls back to
// IP + user agent, which merges people behind one NAT and splits one person
// across networks.
func Hash(visitorID, ip, userAgent string) string {
	raw := "ip:" + ip + "-" + userAgent + "-" + salt
	if ValidID(visitorID) {
		raw = "id:" + visitorID + "-" + salt
	}
	sum := sha256.Sum256([]byte(raw))
	return base64.URLEncoding.EncodeToString(sum[:])
}

// CleanPath accepts an in-site path ("/journal/x", "/skills"); ok=false for
// anything else (absolute URLs, control characters, oversized input).
func CleanPath(p string) (string, bool) {
	if p == "" || p[0] != '/' || len(p) > 200 || strings.HasPrefix(p, "//") {
		return "", false
	}
	for _, r := range p {
		if r < 0x20 || r == 0x7f {
			return "", false
		}
	}
	return p, true
}

// Device is a short, human label for a user agent ("Mobile · Safari").
func Device(ua string) string {
	u := strings.ToLower(ua)
	kind := "Desktop"
	switch {
	case strings.Contains(u, "ipad") || strings.Contains(u, "tablet"):
		kind = "Tablet"
	case strings.Contains(u, "mobi") || strings.Contains(u, "iphone") || strings.Contains(u, "android"):
		kind = "Mobile"
	}
	browser := "Browser"
	switch {
	case strings.Contains(u, "edg/"):
		browser = "Edge"
	case strings.Contains(u, "opr/") || strings.Contains(u, "opera"):
		browser = "Opera"
	case strings.Contains(u, "firefox") || strings.Contains(u, "fxios"):
		browser = "Firefox"
	case strings.Contains(u, "chrome") || strings.Contains(u, "crios"):
		browser = "Chrome"
	case strings.Contains(u, "safari"):
		browser = "Safari"
	}
	return kind + " · " + browser
}
