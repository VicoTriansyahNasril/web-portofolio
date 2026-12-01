package handler

import (
	"backend-portofolio/internal/core/domain"
	"backend-portofolio/internal/dto"
	"context"
	"net/http"
	"strings"
	"testing"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

type fakeContactSvc struct {
	err     error
	got     dto.ContactReq
	readID  uint
	readVal bool
}

func (f *fakeContactSvc) Submit(_ context.Context, r dto.ContactReq) error { f.got = r; return f.err }
func (f *fakeContactSvc) List(context.Context) ([]domain.ContactMessage, error) {
	return []domain.ContactMessage{{ID: 1, Name: "Budi"}}, f.err
}
func (f *fakeContactSvc) UnreadCount(context.Context) (int64, error) { return 3, f.err }
func (f *fakeContactSvc) SetRead(_ context.Context, id uint, read bool) error {
	f.readID, f.readVal = id, read
	return f.err
}
func (f *fakeContactSvc) Delete(context.Context, uint) error { return f.err }

func contactRouter(svc *fakeContactSvc) *gin.Engine {
	gin.SetMode(gin.TestMode)
	h := NewContactHandler(svc)
	r := gin.New()
	r.POST("/api/contact", h.SendMessage)
	r.GET("/api/admin/messages", h.List)
	r.GET("/api/admin/messages/unread", h.UnreadCount)
	r.PUT("/api/admin/messages/:id/read", h.SetRead)
	r.DELETE("/api/admin/messages/:id", h.Delete)
	return r
}

func TestContactSubmitStatuses(t *testing.T) {
	cases := []struct {
		name string
		err  error
		body string
		want int
	}{
		{"ok", nil, `{"name":"B","email":"b@x.com","message":"halo halo halo","website":""}`, http.StatusOK},
		{"bad json", nil, `{`, http.StatusBadRequest},
		{"invalid", domain.NewValidationError("Alamat email tidak valid."), `{}`, http.StatusBadRequest},
		{"rate limited", domain.ErrRateLimited, `{}`, http.StatusTooManyRequests},
	}
	for _, c := range cases {
		svc := &fakeContactSvc{err: c.err}
		w := do(contactRouter(svc), "POST", "/api/contact", c.body)
		if w.Code != c.want {
			t.Errorf("%s: got %d %s, want %d", c.name, w.Code, w.Body.String(), c.want)
		}
	}
	svc := &fakeContactSvc{err: domain.NewValidationError("Pesan minimal 10 karakter.")}
	w := do(contactRouter(svc), "POST", "/api/contact", `{}`)
	if !strings.Contains(w.Body.String(), "Pesan minimal 10 karakter.") {
		t.Errorf("validation message should reach the visitor: %s", w.Body.String())
	}
}

func TestContactAdminEndpoints(t *testing.T) {
	svc := &fakeContactSvc{}
	r := contactRouter(svc)
	if w := do(r, "GET", "/api/admin/messages", ""); w.Code != 200 || !strings.Contains(w.Body.String(), `"data"`) {
		t.Errorf("list: %d %s", w.Code, w.Body.String())
	}
	if w := do(r, "GET", "/api/admin/messages/unread", ""); !strings.Contains(w.Body.String(), `"unread":3`) {
		t.Errorf("unread: %s", w.Body.String())
	}
	if w := do(r, "PUT", "/api/admin/messages/7/read", `{"read":true}`); w.Code != 200 || svc.readID != 7 || !svc.readVal {
		t.Errorf("set read: %d id=%d read=%v", w.Code, svc.readID, svc.readVal)
	}
	for _, body := range []string{`{}`, `{"read":"yes"}`} {
		if w := do(r, "PUT", "/api/admin/messages/7/read", body); w.Code != 400 {
			t.Errorf("set read %s: got %d, want 400", body, w.Code)
		}
	}
	if w := do(r, "DELETE", "/api/admin/messages/abc", ""); w.Code != 400 {
		t.Errorf("bad id: got %d", w.Code)
	}
	missing := &fakeContactSvc{err: gorm.ErrRecordNotFound}
	if w := do(contactRouter(missing), "DELETE", "/api/admin/messages/9", ""); w.Code != 404 {
		t.Errorf("missing: got %d, want 404", w.Code)
	}
}
