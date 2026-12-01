// Package deployhook rebuilds the static frontend after content changes.
//
// The frontend bakes page metadata, preview images, the sitemap and the RSS
// feed in at build time (link-preview crawlers don't run JavaScript), so
// those go stale when content changes. After a successful admin write to a
// route that feeds them, a Vercel deploy hook is called. Calls are debounced:
// a burst of edits produces one build (Vercel Hobby allows 100 deploys/day).
package deployhook

import (
	"context"
	"log"
	"net/http"
	"strings"
	"sync"
	"time"

	"github.com/gin-gonic/gin"
)

// Hook posts to a deploy hook URL once things have been quiet for a while.
// A nil *Hook (no URL configured) does nothing.
type Hook struct {
	url   string
	delay time.Duration
	post  func(ctx context.Context, url string) error

	mu    sync.Mutex
	timer *time.Timer
}

// New returns nil when url is empty, which disables the hook.
func New(url string, delay time.Duration) *Hook {
	url = strings.TrimSpace(url)
	if url == "" {
		return nil
	}
	client := &http.Client{Timeout: 20 * time.Second}
	return &Hook{url: url, delay: delay, post: func(ctx context.Context, u string) error {
		req, err := http.NewRequestWithContext(ctx, http.MethodPost, u, nil)
		if err != nil {
			return err
		}
		res, err := client.Do(req)
		if err != nil {
			return err
		}
		res.Body.Close()
		if res.StatusCode >= 300 {
			return &statusError{res.StatusCode}
		}
		return nil
	}}
}

type statusError struct{ code int }

func (e *statusError) Error() string { return "deploy hook: status " + http.StatusText(e.code) }

// Schedule (re)starts the quiet period; the hook fires when it ends.
func (h *Hook) Schedule() {
	if h == nil {
		return
	}
	h.mu.Lock()
	defer h.mu.Unlock()
	if h.timer != nil {
		h.timer.Stop()
	}
	h.timer = time.AfterFunc(h.delay, h.fire)
}

func (h *Hook) fire() {
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()
	if err := h.post(ctx, h.url); err != nil {
		log.Printf("[deployhook] %v", err)
		return
	}
	log.Printf("[deployhook] frontend rebuild requested")
}

// Middleware schedules the hook after every successful write (not GET) to a
// path under one of the prefixes.
func Middleware(h *Hook, prefixes ...string) gin.HandlerFunc {
	return func(c *gin.Context) {
		c.Next()
		if h == nil || c.Request.Method == http.MethodGet || c.Request.Method == http.MethodHead ||
			c.Writer.Status() >= 400 {
			return
		}
		p := c.Request.URL.Path
		for _, pre := range prefixes {
			if p == pre || strings.HasPrefix(p, pre+"/") {
				h.Schedule()
				return
			}
		}
	}
}
