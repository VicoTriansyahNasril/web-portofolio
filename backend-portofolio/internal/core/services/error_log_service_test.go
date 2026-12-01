package services

import (
	"backend-portofolio/internal/core/domain"
	"backend-portofolio/internal/dto"
	"context"
	"strings"
	"testing"
	"time"
	"unicode/utf8"
)

type fakeErrorRepo struct {
	byFP   map[string]*domain.ErrorReport
	order  []string
	pruned int
}

func newFakeErrorRepo() *fakeErrorRepo { return &fakeErrorRepo{byFP: map[string]*domain.ErrorReport{}} }

func (r *fakeErrorRepo) Upsert(_ context.Context, e *domain.ErrorReport) (bool, error) {
	if old, ok := r.byFP[e.Fingerprint]; ok {
		old.Count++
		old.LastSeen, old.Stack, old.Path, old.Resolved = e.LastSeen, e.Stack, e.Path, false
		return false, nil
	}
	cp := *e
	cp.ID = uint(len(r.order) + 1)
	r.byFP[e.Fingerprint] = &cp
	r.order = append(r.order, e.Fingerprint)
	return true, nil
}
func (r *fakeErrorRepo) List(context.Context, int) ([]domain.ErrorReport, error) {
	var out []domain.ErrorReport
	for _, fp := range r.order {
		out = append(out, *r.byFP[fp])
	}
	return out, nil
}
func (r *fakeErrorRepo) CountUnresolved(context.Context) (int64, error) { return 0, nil }
func (r *fakeErrorRepo) SetResolved(context.Context, uint, bool) error  { return nil }
func (r *fakeErrorRepo) Delete(context.Context, uint) error             { return nil }
func (r *fakeErrorRepo) DeleteResolved(context.Context) (int64, error)  { return 0, nil }
func (r *fakeErrorRepo) Prune(context.Context, int) error               { r.pruned++; return nil }

func newTestErrorLog(repo *fakeErrorRepo) (*errorLogService, *int) {
	s := NewErrorLogService(repo).(*errorLogService)
	s.spawn = func(f func()) { f() }
	n := 0
	s.broadcast = func() { n++ }
	return s, &n
}

const chromeStack = "TypeError: Cannot read properties of undefined (reading 'x')\n" +
	"    at Planet (https://site.dev/assets/index-ChW1GE4P.js:12:345)\n" +
	"    at render (https://site.dev/assets/react-vendor-Ab12Cd34.js:1:2)"

func TestReportClientGroupsOccurrences(t *testing.T) {
	repo := newFakeErrorRepo()
	s, broadcasts := newTestErrorLog(repo)
	ctx := context.Background()
	req := dto.ClientErrorReq{Message: "Cannot read properties of undefined (reading 'x')", Stack: chromeStack, Path: "/journal"}
	for i := 0; i < 3; i++ {
		if err := s.ReportClient(ctx, req, "Mozilla/5.0"); err != nil {
			t.Fatal(err)
		}
	}
	list, _ := repo.List(ctx, 10)
	if len(list) != 1 || list[0].Count != 3 || list[0].Source != domain.ErrorSourceClient || list[0].Path != "/journal" {
		t.Fatalf("want one grouped error seen 3 times, got %+v", list)
	}
	if *broadcasts != 1 || repo.pruned != 1 {
		t.Errorf("only a new error should broadcast/prune: broadcasts=%d prunes=%d", *broadcasts, repo.pruned)
	}
}

func TestFingerprintSurvivesRedeploys(t *testing.T) {
	msg := "Cannot read properties of undefined (reading 'x')"
	redeployed := strings.NewReplacer("index-ChW1GE4P.js:12:345", "index-Zz99Yy88.js:14:9", "https://site.dev", "https://other.app").Replace(chromeStack)
	if errorFingerprint("client", msg, chromeStack) != errorFingerprint("client", msg, redeployed) {
		t.Error("same error in a new build must keep its fingerprint")
	}
	if errorFingerprint("client", msg, chromeStack) == errorFingerprint("server", msg, chromeStack) {
		t.Error("source must be part of the fingerprint")
	}
	other := strings.Replace(chromeStack, "at Planet", "at Rover", 1)
	if errorFingerprint("client", msg, chromeStack) == errorFingerprint("client", msg, other) {
		t.Error("a different throwing function is a different error")
	}
	firefox := "Planet@https://site.dev/assets/index-ChW1GE4P.js:12:345\nrender@https://site.dev/x.js:1:1"
	if errorFingerprint("client", msg, firefox) == errorFingerprint("client", msg, "") {
		t.Error("Firefox frames (fn@url) must be used")
	}
}

func TestReportClientCleansAndFilters(t *testing.T) {
	repo := newFakeErrorRepo()
	s, _ := newTestErrorLog(repo)
	ctx := context.Background()
	for _, noise := range []dto.ClientErrorReq{
		{Message: ""},
		{Message: "   "},
		{Message: "ResizeObserver loop completed with undelivered notifications."},
		{Message: "Script error."},
		{Message: "boom", Stack: "at x (chrome-extension://abc/content.js:1:1)"},
	} {
		if err := s.ReportClient(ctx, noise, "UA"); err != nil {
			t.Fatal(err)
		}
	}
	if len(repo.order) != 0 {
		t.Fatalf("noise was stored: %v", repo.order)
	}

	_ = s.ReportClient(ctx, dto.ClientErrorReq{
		Message: "x\r\ny" + strings.Repeat("é", 600),
		Stack:   strings.Repeat("s", 5000),
		Path:    "javascript:alert(1)",
	}, strings.Repeat("u", 400))
	e := repo.byFP[repo.order[0]]
	if strings.ContainsAny(e.Message, "\r\n") || utf8.RuneCountInString(e.Message) != errMessageMax || !utf8.ValidString(e.Message) {
		t.Errorf("message not cleaned/cut: %d runes", utf8.RuneCountInString(e.Message))
	}
	if len(e.Stack) != errStackMax || len(e.UserAgent) != errUAMax || e.Path != "" {
		t.Errorf("stack %d, ua %d, path %q", len(e.Stack), len(e.UserAgent), e.Path)
	}
}

func TestReportHourlyCap(t *testing.T) {
	repo := newFakeErrorRepo()
	s, _ := newTestErrorLog(repo)
	now := time.Now()
	s.now = func() time.Time { return now }
	for i := 0; i < errHourlyCap+50; i++ {
		_ = s.ReportClient(context.Background(), dto.ClientErrorReq{Message: "e", Stack: "at f" + strings.Repeat("x", i%700) + " (a.js)"}, "")
	}
	total := 0
	for _, e := range repo.byFP {
		total += e.Count
	}
	if total != errHourlyCap {
		t.Fatalf("stored %d reports in one hour, want cap %d", total, errHourlyCap)
	}
	s.now = func() time.Time { return now.Add(time.Hour) }
	_ = s.ReportClient(context.Background(), dto.ClientErrorReq{Message: "next hour"}, "")
	if _, ok := repo.byFP[errorFingerprint("client", "next hour", "")]; !ok {
		t.Fatal("the cap must reset after an hour")
	}
}

func TestReportServer(t *testing.T) {
	repo := newFakeErrorRepo()
	s, _ := newTestErrorLog(repo)
	s.ReportServer("project.Create", "pq: relation \"projects\" does not exist", "goroutine 1 [running]:", "/api/admin/projects")
	e := repo.byFP[repo.order[0]]
	if e.Source != domain.ErrorSourceServer || !strings.HasPrefix(e.Message, "project.Create: pq:") || e.Path != "/api/admin/projects" {
		t.Fatalf("got %+v", e)
	}
}
