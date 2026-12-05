package middleware

import (
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/gin-gonic/gin"
)

func TestResolveClientIP(t *testing.T) {
	cases := []struct {
		name   string
		remote string
		xff    []string
		hops   int
		want   string
	}{
		{"direct, no header", "203.0.113.7:5555", nil, 1, "203.0.113.7"},
		{"behind host LB only", "10.0.0.5:1", []string{"203.0.113.7"}, 0, "203.0.113.7"},
		{"vercel rewrite then host LB", "10.0.0.5:1", []string{"198.51.100.1, 76.76.21.9"}, 1, "198.51.100.1"},
		{"forged left entries ignored with hops=0", "10.0.0.5:1", []string{"1.1.1.1, 2.2.2.2, 203.0.113.7"}, 0, "203.0.113.7"},
		{"forged left entries ignored beyond hops", "10.0.0.5:1", []string{"1.1.1.1, 198.51.100.1, 76.76.21.9"}, 1, "198.51.100.1"},
		{"websocket direct with hops=1 falls back", "10.0.0.5:1", []string{"203.0.113.7"}, 1, "203.0.113.7"},
		{"garbage stops the walk", "10.0.0.5:1", []string{"not-an-ip, 203.0.113.7"}, 3, "203.0.113.7"},
		{"multiple headers joined", "10.0.0.5:1", []string{"198.51.100.1", "76.76.21.9"}, 1, "198.51.100.1"},
		{"all internal (local dev)", "127.0.0.1:1", nil, 1, "127.0.0.1"},
		{"ipv6", "[2001:db8::1]:443", nil, 1, "2001:db8::1"},
	}
	for _, c := range cases {
		if got := ResolveClientIP(c.remote, c.xff, c.hops); got != c.want {
			t.Errorf("%s: got %q, want %q", c.name, got, c.want)
		}
	}
}

func TestClientIPOverridesForgedInternalHeader(t *testing.T) {
	gin.SetMode(gin.TestMode)
	r := gin.New()
	r.TrustedPlatform = ClientIPHeader
	r.Use(ClientIP(0))
	var got string
	r.GET("/", func(c *gin.Context) { got = c.ClientIP() })

	req := httptest.NewRequest(http.MethodGet, "/", nil)
	req.RemoteAddr = "10.0.0.5:1"
	req.Header.Set("X-Forwarded-For", "1.1.1.1, 203.0.113.7")
	req.Header.Set(ClientIPHeader, "9.9.9.9")
	r.ServeHTTP(httptest.NewRecorder(), req)
	if got != "203.0.113.7" {
		t.Fatalf("ClientIP = %q, want 203.0.113.7", got)
	}
}
