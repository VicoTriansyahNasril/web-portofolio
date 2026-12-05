package middleware

import (
	"net/http"
	"sync"
	"time"

	"github.com/gin-gonic/gin"
	"golang.org/x/time/rate"
)

// idleTTL: a client not seen for this long is forgotten. Long enough to
// outlive every limiter's refill time, so forgetting never grants extra
// requests.
const idleTTL = 30 * time.Minute

type visitorLimiter struct {
	lim  *rate.Limiter
	seen time.Time
}

// IPRateLimiter is a token bucket per client IP. Idle entries are swept out
// so the map can't grow without bound (memory is tight on free hosting).
type IPRateLimiter struct {
	mu    sync.Mutex
	ips   map[string]*visitorLimiter
	r     rate.Limit
	b     int
	now   func() time.Time
	sweep time.Time
}

func NewIPRateLimiter(r rate.Limit, b int) *IPRateLimiter {
	return &IPRateLimiter{ips: make(map[string]*visitorLimiter), r: r, b: b, now: time.Now}
}

// Allow reports whether one more request from ip may pass now.
func (i *IPRateLimiter) Allow(ip string) bool {
	i.mu.Lock()
	defer i.mu.Unlock()
	now := i.now()
	if now.Sub(i.sweep) > time.Minute {
		i.sweep = now
		for k, v := range i.ips {
			if now.Sub(v.seen) > idleTTL {
				delete(i.ips, k)
			}
		}
	}
	v, ok := i.ips[ip]
	if !ok {
		v = &visitorLimiter{lim: rate.NewLimiter(i.r, i.b)}
		i.ips[ip] = v
	}
	v.seen = now
	return v.lim.AllowN(now, 1)
}

// Len is the number of clients currently tracked.
func (i *IPRateLimiter) Len() int {
	i.mu.Lock()
	defer i.mu.Unlock()
	return len(i.ips)
}

func RateLimiter(r rate.Limit, b int) gin.HandlerFunc {
	limiter := NewIPRateLimiter(r, b)
	return func(c *gin.Context) {
		if !limiter.Allow(c.ClientIP()) {
			c.AbortWithStatusJSON(http.StatusTooManyRequests, gin.H{"error": "Terlalu banyak permintaan. Coba lagi nanti."})
			return
		}
		c.Next()
	}
}

// BodyLimit caps request bodies; larger ones fail to bind (400) instead of
// being read into memory.
func BodyLimit(n int64) gin.HandlerFunc {
	return func(c *gin.Context) {
		if c.Request.Body != nil {
			c.Request.Body = http.MaxBytesReader(c.Writer, c.Request.Body, n)
		}
		c.Next()
	}
}

var (
	// GlobalLimit is 100 requests per minute
	GlobalLimit = RateLimiter(rate.Every(time.Minute/100), 100)
	// LoginLimit is 5 requests per minute (very strict)
	LoginLimit = RateLimiter(rate.Every(time.Minute/5), 5)
	// ContactLimit: 3 messages at once, then one every 10 minutes per IP
	ContactLimit = RateLimiter(rate.Every(10*time.Minute), 3)
	// ClientErrorLimit: browser error reports, 10 at once then one per 6 s
	ClientErrorLimit = RateLimiter(rate.Every(6*time.Second), 10)
	// TrackLimit: page-view beacons, 20 at once then one per 3 s (normal
	// browsing is far below this; it stops scripted analytics flooding)
	TrackLimit = RateLimiter(rate.Every(3*time.Second), 20)
)
