package handler

import (
	"backend-portofolio/internal/core/domain"
	"backend-portofolio/internal/dto"
	"context"
	"encoding/json"
	"errors"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

type fakeJournalSvc struct {
	list   []domain.JournalEntry
	one    *domain.JournalEntry
	err    error
	gotReq dto.JournalReq
}

func (f *fakeJournalSvc) GetPublicList(context.Context) ([]domain.JournalEntry, error) {
	return f.list, f.err
}
func (f *fakeJournalSvc) GetPublicBySlug(context.Context, string) (*domain.JournalEntry, error) {
	return f.one, f.err
}
func (f *fakeJournalSvc) GetAdminList(context.Context) ([]domain.JournalEntry, error) {
	return f.list, f.err
}
func (f *fakeJournalSvc) GetAdminByID(context.Context, uint) (*domain.JournalEntry, error) {
	return f.one, f.err
}
func (f *fakeJournalSvc) CreateEntry(_ context.Context, r dto.JournalReq) (*domain.JournalEntry, error) {
	f.gotReq = r
	return f.one, f.err
}
func (f *fakeJournalSvc) UpdateEntry(_ context.Context, _ uint, r dto.JournalReq) (*domain.JournalEntry, error) {
	f.gotReq = r
	return f.one, f.err
}
func (f *fakeJournalSvc) DeleteEntry(context.Context, uint) error { return f.err }

func journalRouter(svc *fakeJournalSvc) *gin.Engine {
	gin.SetMode(gin.TestMode)
	h := NewJournalHandler(svc)
	r := gin.New()
	r.GET("/api/journal", h.ListPublic)
	r.GET("/api/journal/:slug", h.GetBySlug)
	r.GET("/api/admin/journal", h.ListAdmin)
	r.GET("/api/admin/journal/:id", h.GetAdmin)
	r.POST("/api/admin/journal", h.Create)
	r.PUT("/api/admin/journal/:id", h.Update)
	r.DELETE("/api/admin/journal/:id", h.Delete)
	return r
}

func do(r *gin.Engine, method, path, body string) *httptest.ResponseRecorder {
	req := httptest.NewRequest(method, path, strings.NewReader(body))
	req.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)
	return w
}

func sampleEntry() domain.JournalEntry {
	return domain.JournalEntry{
		ID: 1, Slug: "menulis-lagi", Title: "T", Excerpt: "E", Kind: "catatan",
		Date: time.Date(2026, 9, 28, 0, 0, 0, 0, time.UTC), ReadMinutes: 2,
		Body:      []domain.JournalBlock{{T: "p", Text: "x"}, {T: "list", Items: []string{"a"}}},
		Published: true,
	}
}

func TestJournalListShape(t *testing.T) {
	e := sampleEntry() // Tags nil on purpose
	w := do(journalRouter(&fakeJournalSvc{list: []domain.JournalEntry{e}}), "GET", "/api/journal", "")
	if w.Code != 200 {
		t.Fatalf("status %d", w.Code)
	}
	var got struct {
		Data []map[string]any `json:"data"`
	}
	if err := json.Unmarshal(w.Body.Bytes(), &got); err != nil || len(got.Data) != 1 {
		t.Fatalf("bad body %s", w.Body.String())
	}
	item := got.Data[0]
	if item["date"] != "2026-09-28" {
		t.Errorf("date = %v, want 2026-09-28", item["date"])
	}
	if _, ok := item["body"]; ok {
		t.Error("public list must not include body")
	}
	if tags, ok := item["tags"].([]any); !ok || len(tags) != 0 {
		t.Errorf("tags must be [] not null, got %v", item["tags"])
	}
	for _, k := range []string{"id", "slug", "title", "excerpt", "kind", "read_minutes", "published", "created_at", "updated_at"} {
		if _, ok := item[k]; !ok {
			t.Errorf("missing field %q", k)
		}
	}
}

func TestJournalEmptyListIsArray(t *testing.T) {
	w := do(journalRouter(&fakeJournalSvc{}), "GET", "/api/journal", "")
	if strings.TrimSpace(w.Body.String()) != `{"data":[]}` {
		t.Errorf("got %s", w.Body.String())
	}
}

func TestJournalDetailShape(t *testing.T) {
	e := sampleEntry()
	w := do(journalRouter(&fakeJournalSvc{one: &e}), "GET", "/api/journal/menulis-lagi", "")
	var got struct {
		Data map[string]any `json:"data"`
	}
	_ = json.Unmarshal(w.Body.Bytes(), &got)
	body, ok := got.Data["body"].([]any)
	if w.Code != 200 || !ok || len(body) != 2 {
		t.Fatalf("status %d body %s", w.Code, w.Body.String())
	}
	p := body[0].(map[string]any)
	if _, ok := p["items"]; ok {
		t.Error("optional block fields must be omitted when empty")
	}
	if got.Data["date"] != "2026-09-28" {
		t.Errorf("date = %v", got.Data["date"])
	}
}

func TestJournalErrorMapping(t *testing.T) {
	cases := []struct {
		name, method, path, body string
		err                      error
		wantCode                 int
		wantBody                 string
	}{
		{"missing slug 404", "GET", "/api/journal/nope", "", gorm.ErrRecordNotFound, 404, `{"error":"not found"}`},
		{"put unknown id 404", "PUT", "/api/admin/journal/9", `{}`, gorm.ErrRecordNotFound, 404, `{"error":"not found"}`},
		{"delete unknown id 404", "DELETE", "/api/admin/journal/9", "", gorm.ErrRecordNotFound, 404, `{"error":"not found"}`},
		{"duplicate slug 409", "POST", "/api/admin/journal", `{}`, gorm.ErrDuplicatedKey, 409, `{"error":"slug already exists"}`},
		{"validation 400", "POST", "/api/admin/journal", `{}`, domain.NewValidationError("title is required"), 400, `{"error":"title is required"}`},
		{"500 does not leak", "GET", "/api/admin/journal", "", errors.New("pq: secret detail"), 500, `{"error":"internal server error"}`},
		{"bad id 400", "DELETE", "/api/admin/journal/abc", "", nil, 400, `{"error":"invalid id"}`},
		{"bad json 400", "POST", "/api/admin/journal", `{"read_minutes":"x"}`, nil, 400, `{"error":"invalid body"}`},
	}
	for _, c := range cases {
		w := do(journalRouter(&fakeJournalSvc{err: c.err}), c.method, c.path, c.body)
		if w.Code != c.wantCode || strings.TrimSpace(w.Body.String()) != c.wantBody {
			t.Errorf("%s: got %d %s", c.name, w.Code, w.Body.String())
		}
	}
}

func TestJournalCreateReturns201WithData(t *testing.T) {
	e := sampleEntry()
	svc := &fakeJournalSvc{one: &e}
	w := do(journalRouter(svc), "POST", "/api/admin/journal",
		`{"slug":"menulis-lagi","title":"T","kind":"catatan","date":"2026-09-28","tags":["a"],"body":[{"t":"p","text":"x"}],"published":false}`)
	if w.Code != 201 || !strings.Contains(w.Body.String(), `"data":{`) {
		t.Fatalf("got %d %s", w.Code, w.Body.String())
	}
	if svc.gotReq.Published == nil || *svc.gotReq.Published || len(svc.gotReq.Body) != 1 {
		t.Errorf("request not bound correctly: %+v", svc.gotReq)
	}
}

func TestAuthCookieAttributes(t *testing.T) {
	gin.SetMode(gin.TestMode)
	for _, secure := range []bool{false, true} {
		h := NewAuthHandler(nil, secure)
		r := gin.New()
		r.POST("/logout", h.Logout)
		w := do(r, "POST", "/logout", "")
		c := w.Header().Get("Set-Cookie")
		if !strings.Contains(c, "SameSite=Lax") || !strings.Contains(c, "HttpOnly") ||
			strings.Contains(c, "Secure") != secure || !strings.Contains(c, "Max-Age=0") {
			t.Errorf("secure=%v: unexpected cookie %q", secure, c)
		}
	}
}

func TestJournalGetAdminIncludesDrafts(t *testing.T) {
	draft := &domain.JournalEntry{ID: 4, Slug: "draft", Title: "Draft", Kind: "catatan", Published: false,
		Date: time.Date(2026, 11, 1, 0, 0, 0, 0, time.UTC)}
	r := journalRouter(&fakeJournalSvc{one: draft})
	w := do(r, "GET", "/api/admin/journal/4", "")
	if w.Code != 200 || !strings.Contains(w.Body.String(), `"slug":"draft"`) {
		t.Fatalf("got %d %s", w.Code, w.Body.String())
	}
	if w := do(r, "GET", "/api/admin/journal/x", ""); w.Code != 400 {
		t.Errorf("bad id: %d", w.Code)
	}
	if w := do(journalRouter(&fakeJournalSvc{err: gorm.ErrRecordNotFound}), "GET", "/api/admin/journal/9", ""); w.Code != 404 {
		t.Errorf("missing: %d", w.Code)
	}
}
