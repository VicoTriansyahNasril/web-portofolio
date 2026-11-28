package repository

import (
	"backend-portofolio/internal/core/domain"
	"backend-portofolio/internal/db"
	"context"
	"errors"
	"os"
	"testing"
	"time"

	"gorm.io/driver/postgres"
	"gorm.io/gorm"
)

// Runs only when TEST_DATABASE_DSN points at a disposable PostgreSQL database
// (tables are dropped). Example:
//
//	TEST_DATABASE_DSN="host=localhost port=55432 user=postgres password=x dbname=postgres sslmode=disable" go test ./internal/adapters/repository/
func TestJournalRepoIntegration(t *testing.T) {
	dsn := os.Getenv("TEST_DATABASE_DSN")
	if dsn == "" {
		t.Skip("TEST_DATABASE_DSN not set")
	}
	gdb, err := gorm.Open(postgres.Open(dsn), &gorm.Config{TranslateError: true})
	if err != nil {
		t.Fatal(err)
	}
	_ = gdb.Migrator().DropTable(&domain.JournalEntry{})
	if err := gdb.AutoMigrate(&domain.JournalEntry{}); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = gdb.Migrator().DropTable(&domain.JournalEntry{}) })

	db.SeedJournal(gdb)
	db.SeedJournal(gdb) // idempotent
	var n int64
	gdb.Model(&domain.JournalEntry{}).Count(&n)
	if n != 6 {
		t.Fatalf("seed count = %d, want 6", n)
	}

	ctx := context.Background()
	r := NewJournalRepo(gdb)

	list, err := r.ListPublic(ctx)
	if err != nil || len(list) != 6 || list[0].Slug != "planet-3d-yang-bisa-diputar" || list[0].ID != 6 {
		t.Fatalf("ListPublic: %v %+v", err, list)
	}
	if list[0].Body != nil {
		t.Error("ListPublic should not load body")
	}
	if list[0].Date.Format("2006-01-02") != "2026-11-27" || len(list[0].Tags) != 3 {
		t.Errorf("date/tags roundtrip: %v %v", list[0].Date, list[0].Tags)
	}

	e, err := r.FindPublishedBySlug(ctx, "go-websocket-tanpa-drama")
	if err != nil || len(e.Body) != 5 || e.Body[2].Lang != "go" {
		t.Fatalf("FindPublishedBySlug: %v %+v", err, e)
	}

	// draft with explicit published=false must stay false
	d := &domain.JournalEntry{Slug: "draft", Title: "D", Kind: "catatan",
		Date: time.Date(2026, 12, 1, 0, 0, 0, 0, time.UTC), Tags: []string{}, Body: []domain.JournalBlock{}}
	if err := r.Create(ctx, d); err != nil {
		t.Fatal(err)
	}
	if _, err := r.FindPublishedBySlug(ctx, "draft"); !errors.Is(err, gorm.ErrRecordNotFound) {
		t.Errorf("draft visible publicly: %v", err)
	}
	if all, _ := r.ListAdmin(ctx); len(all) != 7 || all[0].Slug != "draft" {
		t.Errorf("ListAdmin should include draft first")
	}

	dup := &domain.JournalEntry{Slug: "draft", Title: "X", Kind: "catatan", Date: d.Date}
	if err := r.Create(ctx, dup); !errors.Is(err, gorm.ErrDuplicatedKey) {
		t.Errorf("duplicate slug: want ErrDuplicatedKey, got %v", err)
	}

	d.Published = true
	d.Title = "D2"
	if err := r.Update(ctx, d); err != nil {
		t.Fatal(err)
	}
	if got, err := r.FindPublishedBySlug(ctx, "draft"); err != nil || got.Title != "D2" {
		t.Errorf("update: %v %+v", err, got)
	}
	if err := r.Update(ctx, &domain.JournalEntry{ID: 9999, Slug: "zz", Title: "z"}); !errors.Is(err, gorm.ErrRecordNotFound) {
		t.Errorf("update unknown: %v", err)
	}
	if err := r.Delete(ctx, d.ID); err != nil {
		t.Fatal(err)
	}
	if err := r.Delete(ctx, d.ID); !errors.Is(err, gorm.ErrRecordNotFound) {
		t.Errorf("delete unknown: %v", err)
	}
}
