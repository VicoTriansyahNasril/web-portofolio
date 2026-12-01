package deployhook

import (
	"context"
	"net/http"
	"net/http/httptest"
	"sync/atomic"
	"testing"
	"time"

	"github.com/gin-gonic/gin"
)

func counting(delay time.Duration) (*Hook, *int32) {
	var n int32
	h := New("https://hook.example/x", delay)
	h.post = func(context.Context, string) error { atomic.AddInt32(&n, 1); return nil }
	return h, &n
}

func TestNewWithoutURLIsDisabled(t *testing.T) {
	if New("  ", time.Second) != nil {
		t.Fatal("empty URL must disable the hook")
	}
	var h *Hook
	h.Schedule() // nil-safe
}

func TestScheduleDebounces(t *testing.T) {
	h, n := counting(40 * time.Millisecond)
	for i := 0; i < 5; i++ {
		h.Schedule()
		time.Sleep(10 * time.Millisecond)
	}
	time.Sleep(120 * time.Millisecond)
	if got := atomic.LoadInt32(n); got != 1 {
		t.Fatalf("a burst of edits fired %d times, want 1", got)
	}
}

func TestMiddlewareOnlySuccessfulContentWrites(t *testing.T) {
	gin.SetMode(gin.TestMode)
	h, n := counting(5 * time.Millisecond)
	r := gin.New()
	r.Use(Middleware(h, "/api/admin/projects", "/api/admin/journal"))
	r.Any("/*p", func(c *gin.Context) {
		if c.Query("fail") != "" {
			c.Status(http.StatusBadRequest)
			return
		}
		c.Status(http.StatusOK)
	})
	cases := []struct {
		method, path string
		fires        bool
	}{
		{"PUT", "/api/admin/projects/3", true},
		{"POST", "/api/admin/journal", true},
		{"GET", "/api/admin/projects", false},
		{"PUT", "/api/admin/projects/3?fail=1", false},
		{"DELETE", "/api/admin/messages/1", false},
		{"POST", "/api/admin/projectsX", false},
	}
	for _, c := range cases {
		before := atomic.LoadInt32(n)
		r.ServeHTTP(httptest.NewRecorder(), httptest.NewRequest(c.method, c.path, nil))
		time.Sleep(25 * time.Millisecond)
		if fired := atomic.LoadInt32(n) > before; fired != c.fires {
			t.Errorf("%s %s: fired=%v, want %v", c.method, c.path, fired, c.fires)
		}
	}
}

func TestRealPostReportsStatus(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPost {
			t.Errorf("method %s", r.Method)
		}
		w.WriteHeader(http.StatusCreated)
	}))
	defer srv.Close()
	if err := New(srv.URL, time.Second).post(context.Background(), srv.URL); err != nil {
		t.Fatal(err)
	}
	bad := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusNotFound)
	}))
	defer bad.Close()
	if err := New(bad.URL, time.Second).post(context.Background(), bad.URL); err == nil {
		t.Fatal("a 404 from the hook must be an error")
	}
}
