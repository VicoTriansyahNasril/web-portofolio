package services

import (
	"backend-portofolio/internal/core/domain"
	"backend-portofolio/internal/core/ports"
	"backend-portofolio/internal/dto"
	"backend-portofolio/internal/websocket"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"log"
	"regexp"
	"strings"
	"sync"
	"time"
	"unicode/utf8"
)

const (
	errMessageMax = 500
	errStackMax   = 4000
	errPathMax    = 300
	errUAMax      = 300
	errKeep       = 500 // most recently seen errors kept
	errListLimit  = 500
	// at most this many reports are stored per hour, whatever is sent
	errHourlyCap = 600
	// keys the admin page and its badge listen on
	errChangeKey     = "/api/admin/errors"
	errUnresolvedKey = "/api/admin/errors/unresolved"
)

// browser noise that says nothing about the site: extension code, the
// benign ResizeObserver warning, cross-origin "Script error." without details
var errNoise = regexp.MustCompile(`(?i)ResizeObserver loop|^Script error\.?$|chrome-extension://|moz-extension://|safari-(web-)?extension://`)

var (
	// bundle hashes (index-ChW1GE4P.js) and :line:col change on every deploy
	assetHash = regexp.MustCompile(`-[A-Za-z0-9_-]{8}\.(js|mjs|css)`)
	lineCol   = regexp.MustCompile(`:\d+(:\d+)?`)
	urlOrigin = regexp.MustCompile(`https?://[^/\s)]+`)
)

type errorLogService struct {
	repo ports.ErrorReportRepository
	now  func() time.Time
	// background runner for server reports (inline in tests)
	spawn func(func())

	mu        sync.Mutex
	window    time.Time
	inWindow  int
	broadcast func()
}

func NewErrorLogService(repo ports.ErrorReportRepository) ports.ErrorLogService {
	s := &errorLogService{repo: repo, now: time.Now, spawn: func(f func()) { go f() }}
	s.broadcast = func() {
		hub := websocket.GetHub()
		hub.BroadcastEvent("change", errChangeKey)
		hub.BroadcastEvent("change", errUnresolvedKey)
	}
	return s
}

func (s *errorLogService) ReportClient(ctx context.Context, req dto.ClientErrorReq, userAgent string) error {
	msg := oneLineText(req.Message)
	if msg == "" || errNoise.MatchString(msg) || errNoise.MatchString(req.Stack) {
		return nil
	}
	path := cut(strings.TrimSpace(req.Path), errPathMax)
	if !strings.HasPrefix(path, "/") {
		path = ""
	}
	return s.record(ctx, &domain.ErrorReport{
		Source:    domain.ErrorSourceClient,
		Message:   cut(msg, errMessageMax),
		Stack:     cut(stripControlsKeepLines(req.Stack), errStackMax),
		Path:      path,
		UserAgent: cut(oneLineText(userAgent), errUAMax),
	})
}

func (s *errorLogService) ReportServer(op, message, stack, path string) {
	e := &domain.ErrorReport{
		Source:  domain.ErrorSourceServer,
		Message: cut(oneLineText(op+": "+message), errMessageMax),
		Stack:   cut(stack, errStackMax),
		Path:    cut(path, errPathMax),
	}
	s.spawn(func() {
		ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
		defer cancel()
		if err := s.record(ctx, e); err != nil {
			log.Printf("[errorlog] %v", err)
		}
	})
}

// record stores one occurrence, within the hourly cap.
func (s *errorLogService) record(ctx context.Context, e *domain.ErrorReport) error {
	now := s.now()
	s.mu.Lock()
	if now.Sub(s.window) >= time.Hour {
		s.window, s.inWindow = now, 0
	}
	if s.inWindow >= errHourlyCap {
		s.mu.Unlock()
		return nil // over the cap: dropped quietly, the visitor isn't affected
	}
	s.inWindow++
	s.mu.Unlock()

	e.Fingerprint = errorFingerprint(e.Source, e.Message, e.Stack)
	e.Count, e.FirstSeen, e.LastSeen = 1, now, now
	isNew, err := s.repo.Upsert(ctx, e)
	if err != nil {
		return err
	}
	if isNew {
		if err := s.repo.Prune(ctx, errKeep); err != nil {
			log.Printf("[errorlog] prune: %v", err)
		}
		s.broadcast()
	}
	return nil
}

// errorFingerprint groups occurrences of the same error across deploys:
// the message plus the first stack frame without bundle hashes, positions
// and origins.
func errorFingerprint(source, message, stack string) string {
	frame := ""
	for _, line := range strings.Split(stack, "\n") {
		// "at fn (url:1:2)" in Chrome, "fn@url:1:2" in Firefox and Safari
		if l := strings.TrimSpace(line); strings.HasPrefix(l, "at ") || strings.Contains(l, "@") {
			frame = l
			break
		}
	}
	norm := func(s string) string {
		s = urlOrigin.ReplaceAllString(s, "")
		s = assetHash.ReplaceAllString(s, ".$1")
		return lineCol.ReplaceAllString(s, "")
	}
	sum := sha256.Sum256([]byte(source + "\x00" + norm(message) + "\x00" + norm(frame)))
	return hex.EncodeToString(sum[:])
}

func (s *errorLogService) List(ctx context.Context) ([]domain.ErrorReport, error) {
	return s.repo.List(ctx, errListLimit)
}

func (s *errorLogService) UnresolvedCount(ctx context.Context) (int64, error) {
	return s.repo.CountUnresolved(ctx)
}

func (s *errorLogService) SetResolved(ctx context.Context, id uint, resolved bool) error {
	if err := s.repo.SetResolved(ctx, id, resolved); err != nil {
		return err
	}
	s.broadcast()
	return nil
}

func (s *errorLogService) Delete(ctx context.Context, id uint) error {
	if err := s.repo.Delete(ctx, id); err != nil {
		return err
	}
	s.broadcast()
	return nil
}

func (s *errorLogService) DeleteResolved(ctx context.Context) (int64, error) {
	n, err := s.repo.DeleteResolved(ctx)
	if err == nil && n > 0 {
		s.broadcast()
	}
	return n, err
}

// cut keeps at most n characters (never splitting one).
func cut(s string, n int) string {
	if utf8.RuneCountInString(s) <= n {
		return s
	}
	return string([]rune(s)[:n])
}

func oneLineText(s string) string {
	return strings.Join(strings.Fields(stripControls(s, false)), " ")
}

func stripControlsKeepLines(s string) string {
	return strings.TrimSpace(stripControls(strings.ReplaceAll(s, "\r\n", "\n"), true))
}
