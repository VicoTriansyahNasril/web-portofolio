package handler

import (
	"backend-portofolio/internal/core/domain"
	"backend-portofolio/internal/dto"
	"context"
	"errors"
	"net/http"
	"strings"
	"testing"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

type fakeErrorLog struct {
	client  []dto.ClientErrorReq
	ua      string
	server  []string
	err     error
	resID   uint
	resolve bool
}

func (f *fakeErrorLog) ReportClient(_ context.Context, r dto.ClientErrorReq, ua string) error {
	f.client = append(f.client, r)
	f.ua = ua
	return f.err
}
func (f *fakeErrorLog) ReportServer(op, msg, _ string, path string) {
	f.server = append(f.server, op+"|"+msg+"|"+path)
}
func (f *fakeErrorLog) List(context.Context) ([]domain.ErrorReport, error) {
	return []domain.ErrorReport{{ID: 1, Message: "boom", Count: 2}}, f.err
}
func (f *fakeErrorLog) UnresolvedCount(context.Context) (int64, error) { return 4, f.err }
func (f *fakeErrorLog) SetResolved(_ context.Context, id uint, r bool) error {
	f.resID, f.resolve = id, r
	return f.err
}
func (f *fakeErrorLog) Delete(context.Context, uint) error            { return f.err }
func (f *fakeErrorLog) DeleteResolved(context.Context) (int64, error) { return 3, f.err }

func errorRouter(svc *fakeErrorLog) *gin.Engine {
	gin.SetMode(gin.TestMode)
	h := NewErrorReportHandler(svc)
	r := gin.New()
	r.POST("/api/client-errors", h.Report)
	r.GET("/api/admin/errors", h.List)
	r.GET("/api/admin/errors/unresolved", h.Unresolved)
	r.PUT("/api/admin/errors/:id/resolved", h.SetResolved)
	r.DELETE("/api/admin/errors/:id", h.Delete)
	r.DELETE("/api/admin/errors", h.DeleteResolved)
	return r
}

func TestClientErrorReport(t *testing.T) {
	svc := &fakeErrorLog{}
	r := errorRouter(svc)
	if w := do(r, "POST", "/api/client-errors", `{"message":"boom","stack":"at x","path":"/"}`); w.Code != http.StatusNoContent {
		t.Fatalf("report: got %d", w.Code)
	}
	if len(svc.client) != 1 || svc.client[0].Message != "boom" {
		t.Fatalf("service got %+v", svc.client)
	}
	if w := do(r, "POST", "/api/client-errors", `nope`); w.Code != http.StatusBadRequest {
		t.Errorf("bad body: got %d", w.Code)
	}
}

func TestErrorAdminEndpoints(t *testing.T) {
	svc := &fakeErrorLog{}
	r := errorRouter(svc)
	if w := do(r, "GET", "/api/admin/errors", ""); !strings.Contains(w.Body.String(), `"count":2`) {
		t.Errorf("list: %s", w.Body.String())
	}
	if w := do(r, "GET", "/api/admin/errors/unresolved", ""); !strings.Contains(w.Body.String(), `"unresolved":4`) {
		t.Errorf("unresolved: %s", w.Body.String())
	}
	if w := do(r, "PUT", "/api/admin/errors/5/resolved", `{"resolved":true}`); w.Code != 200 || svc.resID != 5 || !svc.resolve {
		t.Errorf("resolve: %d %d %v", w.Code, svc.resID, svc.resolve)
	}
	if w := do(r, "PUT", "/api/admin/errors/5/resolved", `{}`); w.Code != 400 {
		t.Errorf("resolve without flag: got %d", w.Code)
	}
	if w := do(r, "DELETE", "/api/admin/errors", ""); !strings.Contains(w.Body.String(), `"deleted":3`) {
		t.Errorf("delete resolved: %s", w.Body.String())
	}
	missing := errorRouter(&fakeErrorLog{err: gorm.ErrRecordNotFound})
	if w := do(missing, "DELETE", "/api/admin/errors/9", ""); w.Code != 404 {
		t.Errorf("missing: got %d", w.Code)
	}
}

func TestServerFailuresAreReported(t *testing.T) {
	sink := &fakeErrorLog{}
	SetServerErrorSink(sink)
	t.Cleanup(func() { SetServerErrorSink(nil) })
	gin.SetMode(gin.TestMode)
	r := gin.New()
	r.Use(Recovery())
	r.GET("/panic", func(*gin.Context) { panic("nil map") })
	r.GET("/fail", func(c *gin.Context) { respondError(c, "thing.Do", errors.New("db down")) })
	r.GET("/bad", func(c *gin.Context) { respondError(c, "thing.Do", domain.NewValidationError("nope")) })

	if w := do(r, "GET", "/panic", ""); w.Code != 500 || strings.Contains(w.Body.String(), "nil map") {
		t.Errorf("panic: %d %s (must not leak the panic)", w.Code, w.Body.String())
	}
	if w := do(r, "GET", "/fail", ""); w.Code != 500 {
		t.Errorf("fail: %d", w.Code)
	}
	do(r, "GET", "/bad", "")
	want := []string{"panic|nil map|/panic", "thing.Do|db down|/fail"}
	if strings.Join(sink.server, ",") != strings.Join(want, ",") {
		t.Errorf("reported %v, want %v (validation errors are not server errors)", sink.server, want)
	}
}
