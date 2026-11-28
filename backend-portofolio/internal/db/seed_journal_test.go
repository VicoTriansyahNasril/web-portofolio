package db

import (
	"testing"
)

func TestJournalSeedEntries(t *testing.T) {
	entries := journalSeedEntries()
	if len(entries) != 6 {
		t.Fatalf("want 6 seed entries, got %d", len(entries))
	}
	kinds := map[string]bool{"catatan": true, "pelajaran": true, "behind-the-build": true, "rilis": true}
	types := map[string]bool{"p": true, "h": true, "quote": true, "list": true, "code": true}
	slugs := map[string]bool{}
	for i, e := range entries {
		if slugs[e.Slug] {
			t.Errorf("duplicate slug %q", e.Slug)
		}
		slugs[e.Slug] = true
		if !kinds[e.Kind] || !e.Published || e.ReadMinutes <= 0 || len(e.Tags) == 0 || len(e.Body) == 0 {
			t.Errorf("entry %q invalid: %+v", e.Slug, e)
		}
		for _, b := range e.Body {
			if !types[b.T] {
				t.Errorf("entry %q: invalid block type %q", e.Slug, b.T)
			}
		}
		if i > 0 && !entries[i-1].Date.Before(e.Date) {
			t.Errorf("seed must be ordered oldest first (ids 1..6): %q", e.Slug)
		}
	}
	if entries[0].Slug != "menulis-lagi" || entries[5].Slug != "planet-3d-yang-bisa-diputar" {
		t.Error("seed order changed; ids would no longer match the frontend dummy ids")
	}
}
