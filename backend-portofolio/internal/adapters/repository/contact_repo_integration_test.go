package repository

import (
	"backend-portofolio/internal/core/domain"
	"context"
	"errors"
	"fmt"
	"os"
	"testing"
	"time"

	"gorm.io/driver/postgres"
	"gorm.io/gorm"
)

// Runs only when TEST_DATABASE_DSN points at a disposable PostgreSQL database
// (the table is dropped), like TestJournalRepoIntegration.
func TestContactRepoIntegration(t *testing.T) {
	dsn := os.Getenv("TEST_DATABASE_DSN")
	if dsn == "" {
		t.Skip("TEST_DATABASE_DSN not set")
	}
	gdb, err := gorm.Open(postgres.Open(dsn), &gorm.Config{TranslateError: true})
	if err != nil {
		t.Fatal(err)
	}
	_ = gdb.Migrator().DropTable(&domain.ContactMessage{})
	if err := gdb.AutoMigrate(&domain.ContactMessage{}); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = gdb.Migrator().DropTable(&domain.ContactMessage{}) })

	ctx := context.Background()
	r := NewContactRepo(gdb)
	base := time.Now().Add(-2 * time.Hour)
	for i := 0; i < 5; i++ {
		m := &domain.ContactMessage{Name: "N", Email: fmt.Sprintf("v%d@x.com", i), Message: fmt.Sprintf("pesan nomor %d", i),
			EmailStatus: domain.MailOff, CreatedAt: base.Add(time.Duration(i) * 30 * time.Minute)}
		if err := r.Create(ctx, m); err != nil {
			t.Fatal(err)
		}
	}

	if n, _ := r.CountSince(ctx, base.Add(61*time.Minute)); n != 2 {
		t.Errorf("CountSince = %d, want 2", n)
	}
	if ok, _ := r.ExistsRecent(ctx, "v4@x.com", "pesan nomor 4", base); !ok {
		t.Error("ExistsRecent should find message 4")
	}
	if n, _ := r.CountUnread(ctx); n != 5 {
		t.Errorf("unread = %d, want 5", n)
	}

	list, _ := r.List(ctx, 10)
	if len(list) != 5 || list[0].Email != "v4@x.com" {
		t.Fatalf("list not newest first: %+v", list)
	}

	// the two oldest read: pruning to 3 drops only those; unread are kept
	oldest, second := list[4].ID, list[3].ID
	for _, id := range []uint{oldest, second, list[0].ID} {
		if err := r.SetRead(ctx, id, true); err != nil {
			t.Fatal(err)
		}
	}
	if err := r.Prune(ctx, 3); err != nil {
		t.Fatal(err)
	}
	list, _ = r.List(ctx, 10)
	if len(list) != 3 {
		t.Fatalf("after prune: %d messages, want 3", len(list))
	}
	for _, m := range list {
		if m.ID == oldest || m.ID == second {
			t.Fatalf("old read message %d should have been pruned", m.ID)
		}
	}

	if err := r.SetEmailStatus(ctx, list[0].ID, domain.MailSent); err != nil {
		t.Fatal(err)
	}
	if err := r.Delete(ctx, list[0].ID); err != nil {
		t.Fatal(err)
	}
	if err := r.Delete(ctx, list[0].ID); !errors.Is(err, gorm.ErrRecordNotFound) {
		t.Errorf("deleting twice: want ErrRecordNotFound, got %v", err)
	}
	if err := r.SetRead(ctx, 99999, true); !errors.Is(err, gorm.ErrRecordNotFound) {
		t.Errorf("SetRead missing: want ErrRecordNotFound, got %v", err)
	}
}
