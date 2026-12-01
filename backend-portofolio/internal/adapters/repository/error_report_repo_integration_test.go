package repository

import (
	"backend-portofolio/internal/core/domain"
	"context"
	"fmt"
	"os"
	"testing"
	"time"

	"gorm.io/driver/postgres"
	"gorm.io/gorm"
)

// Runs only when TEST_DATABASE_DSN points at a disposable PostgreSQL database.
func TestErrorReportRepoIntegration(t *testing.T) {
	dsn := os.Getenv("TEST_DATABASE_DSN")
	if dsn == "" {
		t.Skip("TEST_DATABASE_DSN not set")
	}
	gdb, err := gorm.Open(postgres.Open(dsn), &gorm.Config{TranslateError: true})
	if err != nil {
		t.Fatal(err)
	}
	_ = gdb.Migrator().DropTable(&domain.ErrorReport{})
	if err := gdb.AutoMigrate(&domain.ErrorReport{}); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = gdb.Migrator().DropTable(&domain.ErrorReport{}) })

	ctx := context.Background()
	r := NewErrorReportRepo(gdb)
	t0 := time.Now().Add(-time.Hour).UTC().Truncate(time.Second)
	mk := func(fp string, at time.Time) *domain.ErrorReport {
		return &domain.ErrorReport{Source: "client", Fingerprint: fp, Message: "boom " + fp, Stack: "at " + fp,
			Path: "/" + fp, Count: 1, FirstSeen: at, LastSeen: at}
	}

	isNew, err := r.Upsert(ctx, mk("a", t0))
	if err != nil || !isNew {
		t.Fatalf("first insert: new=%v err=%v", isNew, err)
	}
	list, _ := r.List(ctx, 10)
	if err := r.SetResolved(ctx, list[0].ID, true); err != nil {
		t.Fatal(err)
	}
	again := mk("a", t0.Add(time.Minute))
	again.Path = "/later"
	if isNew, err = r.Upsert(ctx, again); err != nil || isNew {
		t.Fatalf("repeat: new=%v err=%v", isNew, err)
	}
	list, _ = r.List(ctx, 10)
	got := list[0]
	if got.Count != 2 || got.Path != "/later" || got.Resolved || !got.FirstSeen.Equal(t0) || !got.LastSeen.Equal(t0.Add(time.Minute)) {
		t.Fatalf("after repeat: %+v (want count 2, latest path, reopened, first seen kept)", got)
	}

	for i := 0; i < 4; i++ {
		_, _ = r.Upsert(ctx, mk(fmt.Sprintf("b%d", i), t0.Add(time.Duration(i+2)*time.Minute)))
	}
	if n, _ := r.CountUnresolved(ctx); n != 5 {
		t.Errorf("unresolved = %d, want 5", n)
	}
	if err := r.Prune(ctx, 3); err != nil {
		t.Fatal(err)
	}
	list, _ = r.List(ctx, 10)
	if len(list) != 3 {
		t.Fatalf("after prune: %d, want the 3 most recent", len(list))
	}
	for _, e := range list {
		if e.Fingerprint == "a" || e.Fingerprint == "b0" {
			t.Errorf("oldest error %q should have been pruned", e.Fingerprint)
		}
	}
	_ = r.SetResolved(ctx, list[0].ID, true)
	if n, err := r.DeleteResolved(ctx); err != nil || n != 1 {
		t.Errorf("delete resolved: n=%d err=%v", n, err)
	}
}
