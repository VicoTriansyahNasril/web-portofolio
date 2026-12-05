package middleware

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/gin-gonic/gin"
	"golang.org/x/time/rate"
)

func TestIPRateLimiterAllowsBurstThenRefills(t *testing.T) {
	now := time.Unix(0, 0)
	l := NewIPRateLimiter(rate.Every(10*time.Minute), 3)
	l.now = func() time.Time { return now }
	for i := 0; i < 3; i++ {
		if !l.Allow("1.1.1.1") {
			t.Fatalf("request %d should pass", i)
		}
	}
	if l.Allow("1.1.1.1") {
		t.Fatal("4th request should be limited")
	}
	if !l.Allow("2.2.2.2") {
		t.Fatal("another IP has its own bucket")
	}
	now = now.Add(10 * time.Minute)
	if !l.Allow("1.1.1.1") {
		t.Fatal("one token should refill after 10 minutes")
	}
}

func TestIPRateLimiterForgetsIdleClients(t *testing.T) {
	now := time.Unix(0, 0)
	l := NewIPRateLimiter(rate.Every(time.Second), 1)
	l.now = func() time.Time { return now }
	for _, ip := range []string{"a", "b", "c"} {
		l.Allow(ip)
	}
	now = now.Add(idleTTL + 2*time.Minute)
	l.Allow("d")
	if n := l.Len(); n != 1 {
		t.Fatalf("tracked clients = %d, want 1 (idle ones swept)", n)
	}
}

func TestBodyLimit(t *testing.T) {
	gin.SetMode(gin.TestMode)
	r := gin.New()
	r.POST("/", BodyLimit(16), func(c *gin.Context) {
		var v map[string]string
		if err := c.ShouldBindJSON(&v); err != nil {
			c.Status(http.StatusBadRequest)
			return
		}
		c.Status(http.StatusOK)
	})
	for body, want := range map[string]int{
		`{"a":"b"}`: http.StatusOK,
		`{"a":"` + strings.Repeat("x", 64) + `"}`: http.StatusBadRequest,
	} {
		w := httptest.NewRecorder()
		r.ServeHTTP(w, httptest.NewRequest("POST", "/", strings.NewReader(body)))
		if w.Code != want {
			t.Errorf("body len %d: got %d, want %d", len(body), w.Code, want)
		}
	}
}
