package handler

import (
	"backend-portofolio/internal/core/domain"
	"context"
	"net/http"
	"strings"
	"testing"

	"github.com/gin-gonic/gin"
)

type fakeSiteCopySvc struct {
	got map[string]string
	err error
}

func (f *fakeSiteCopySvc) GetSiteCopy(context.Context) (*domain.SiteCopy, error) {
	return &domain.SiteCopy{Texts: map[string]string{"about.label": "Profil"}}, f.err
}
func (f *fakeSiteCopySvc) UpdateSiteCopy(_ context.Context, t map[string]string) (*domain.SiteCopy, error) {
	f.got = t
	if f.err != nil {
		return nil, f.err
	}
	return &domain.SiteCopy{Texts: t}, nil
}

func siteCopyRouter(svc *fakeSiteCopySvc) *gin.Engine {
	gin.SetMode(gin.TestMode)
	h := NewSiteCopyHandler(svc)
	r := gin.New()
	r.GET("/api/site-copy", h.Get)
	r.PUT("/api/admin/site-copy", h.Update)
	return r
}

func TestSiteCopyGet(t *testing.T) {
	w := do(siteCopyRouter(&fakeSiteCopySvc{}), "GET", "/api/site-copy", "")
	if w.Code != http.StatusOK || !strings.Contains(w.Body.String(), `"about.label":"Profil"`) {
		t.Fatalf("got %d %s", w.Code, w.Body.String())
	}
}

func TestSiteCopyUpdate(t *testing.T) {
	svc := &fakeSiteCopySvc{}
	w := do(siteCopyRouter(svc), "PUT", "/api/admin/site-copy", `{"texts":{"footer.note":"Halo"}}`)
	if w.Code != http.StatusOK || svc.got["footer.note"] != "Halo" {
		t.Fatalf("got %d %s, svc saw %v", w.Code, w.Body.String(), svc.got)
	}

	for _, body := range []string{`{}`, `not json`, `{"texts":"x"}`} {
		if w := do(siteCopyRouter(&fakeSiteCopySvc{}), "PUT", "/api/admin/site-copy", body); w.Code != http.StatusBadRequest {
			t.Errorf("body %s: got %d, want 400", body, w.Code)
		}
	}

	bad := &fakeSiteCopySvc{err: domain.NewValidationError("invalid text key")}
	if w := do(siteCopyRouter(bad), "PUT", "/api/admin/site-copy", `{"texts":{"X":"y"}}`); w.Code != http.StatusBadRequest {
		t.Errorf("validation error: got %d, want 400", w.Code)
	}
}
