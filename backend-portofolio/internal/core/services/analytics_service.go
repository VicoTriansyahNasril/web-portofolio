package services

import (
	"backend-portofolio/internal/cache"
	"backend-portofolio/internal/core/domain"
	"backend-portofolio/internal/core/ports"
	"backend-portofolio/internal/visitor"
	"backend-portofolio/internal/websocket"
	"context"
	"encoding/json"
	"log"
	"sort"
	"sync"
	"time"
)

const (
	publicStatsKey = "analytics_public_stats"
	publicStatsTTL = 5 * time.Minute
	// pruning runs at most this often, piggybacking on incoming visits
	pruneEvery = time.Hour
)

type analyticsService struct {
	repo ports.AnalyticsRepository
	// visits older than this are deleted; 0 keeps everything
	retention time.Duration

	mu        sync.Mutex
	lastPrune time.Time
}

func NewAnalyticsService(repo ports.AnalyticsRepository, retention time.Duration) ports.AnalyticsService {
	return &analyticsService{repo: repo, retention: retention}
}

// maybePrune deletes visits past the retention window, at most once per
// pruneEvery, in the background so the visitor's request isn't slowed.
func (s *analyticsService) maybePrune() {
	if s.retention <= 0 {
		return
	}
	s.mu.Lock()
	now := time.Now()
	if now.Sub(s.lastPrune) < pruneEvery {
		s.mu.Unlock()
		return
	}
	s.lastPrune = now
	s.mu.Unlock()
	go func() {
		ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
		defer cancel()
		n, err := s.repo.PruneBefore(ctx, now.Add(-s.retention))
		if err != nil {
			log.Printf("[analytics] prune: %v", err)
		} else if n > 0 {
			log.Printf("[analytics] pruned %d old page visits", n)
		}
	}()
}

func (s *analyticsService) TrackVisitor(ctx context.Context, visitorID, ip, userAgent, path string) error {
	// same identity as live presence: the browser's random id when present
	visitorHash := visitor.Hash(visitorID, ip, userAgent)

	visit := domain.PageVisit{
		Path:        path,
		VisitorHash: visitorHash,
		Timestamp:   time.Now(),
	}

	err := s.repo.RecordVisit(ctx, &visit)
	if err == nil {
		// coalesced: a burst of visits refreshes open admin tabs once
		websocket.GetHub().MarkChanged("/api/admin/analytics/visitors")
		s.maybePrune()
	}
	return err
}

func (s *analyticsService) GetVisitorsSummary(ctx context.Context) ([]map[string]interface{}, error) {
	rawSummaries, err := s.repo.GetVisitorSummaries(ctx)
	if err != nil {
		return nil, err
	}

	type parsedSummary struct {
		Data       domain.VisitorSummary
		FirstVisit time.Time
		LastVisit  time.Time
	}

	var parsed []parsedSummary
	for _, raw := range rawSummaries {
		fv, _ := time.Parse(time.RFC3339, raw.FirstVisit)
		if fv.IsZero() {
			fv, _ = time.Parse("2006-01-02 15:04:05.999999999-07:00", raw.FirstVisit)
		}

		lv, _ := time.Parse(time.RFC3339, raw.LastVisit)
		if lv.IsZero() {
			lv, _ = time.Parse("2006-01-02 15:04:05.999999999-07:00", raw.LastVisit)
		}

		parsed = append(parsed, parsedSummary{
			FirstVisit: fv,
			LastVisit:  lv,
			Data:       raw,
		})
	}

	sort.Slice(parsed, func(i, j int) bool {
		return parsed[i].FirstVisit.Before(parsed[j].FirstVisit)
	})

	result := make([]map[string]interface{}, len(parsed))
	for i, item := range parsed {
		result[i] = map[string]interface{}{
			"visitorHash":    item.Data.VisitorHash,
			"visitorNumber":  i + 1,
			"firstVisit":     item.FirstVisit,
			"lastVisit":      item.LastVisit,
			"totalPageViews": item.Data.TotalPageViews,
		}
	}

	sort.Slice(result, func(i, j int) bool {
		t1 := result[i]["lastVisit"].(time.Time)
		t2 := result[j]["lastVisit"].(time.Time)
		return t1.After(t2)
	})

	return result, nil
}

func (s *analyticsService) GetPresence(ctx context.Context) ([]map[string]interface{}, error) {
	live := websocket.GetHub().Presence()
	numbers := map[string]int{}
	if summaries, err := s.GetVisitorsSummary(ctx); err == nil {
		for _, sm := range summaries {
			if h, ok := sm["visitorHash"].(string); ok {
				numbers[h], _ = sm["visitorNumber"].(int)
			}
		}
	}
	out := make([]map[string]interface{}, 0, len(live))
	for _, p := range live {
		var number interface{} // nil: no recorded visit yet (brand new)
		if n, ok := numbers[p.VisitorHash]; ok && p.VisitorHash != "" {
			number = n
		}
		out = append(out, map[string]interface{}{
			"visitorHash":   p.VisitorHash,
			"visitorNumber": number,
			"path":          p.Path,
			"device":        p.Device,
			"tabs":          p.Tabs,
			"idle":          p.Idle,
			"since":         p.Since,
			"onPathSince":   p.OnPathSince,
		})
	}
	return out, nil
}

func (s *analyticsService) GetVisitorDetail(ctx context.Context, hash string) (map[string]interface{}, error) {
	visits, err := s.repo.GetVisitsByHash(ctx, hash)
	if err != nil {
		return nil, err
	}
	if len(visits) == 0 {
		return nil, nil
	}

	freqMap := make(map[string]int)
	for _, v := range visits {
		freqMap[v.Path]++
	}

	type PageFrequency struct {
		Path  string `json:"path"`
		Count int    `json:"count"`
	}
	pageFrequencies := make([]PageFrequency, 0, len(freqMap))
	for path, count := range freqMap {
		pageFrequencies = append(pageFrequencies, PageFrequency{Path: path, Count: count})
	}

	sort.Slice(pageFrequencies, func(i, j int) bool {
		return pageFrequencies[i].Count > pageFrequencies[j].Count
	})

	response := map[string]interface{}{
		"visitorHash":     hash,
		"firstVisit":      visits[len(visits)-1].Timestamp,
		"lastVisit":       visits[0].Timestamp,
		"totalPageViews":  len(visits),
		"pageFrequencies": pageFrequencies,
		"visitLog":        visits,
	}

	return response, nil
}

func (s *analyticsService) GetPublicStats(ctx context.Context) (map[string]interface{}, error) {
	type stats struct {
		Visitors int64 `json:"total_visitors"`
		Views    int64 `json:"total_page_views"`
	}
	var st stats
	if cached, err := cache.Get(publicStatsKey); err == nil && json.Unmarshal([]byte(cached), &st) == nil {
		return map[string]interface{}{"total_visitors": st.Visitors, "total_page_views": st.Views}, nil
	}
	visitors, views, err := s.repo.Totals(ctx)
	if err != nil {
		return nil, err
	}
	if b, err := json.Marshal(stats{visitors, views}); err == nil {
		_ = cache.Set(publicStatsKey, b, publicStatsTTL)
	}
	return map[string]interface{}{"total_visitors": visitors, "total_page_views": views}, nil
}
