package services

import (
	"errors"
	"testing"

	"gorm.io/gorm"
)

// Shared helpers for the CRUD service tests (project, profile, skill,
// experience, achievement, testimonial). cache.Rdb stays nil, so every cache
// call is a no-op, and websocket.GetHub().BroadcastEvent is drained by the
// hub goroutine even with no clients connected.

var errCrudRepo = errors.New("repo failure")

func ptrOf[T any](v T) *T { return &v }

func wantNotFound(t *testing.T, err error) {
	t.Helper()
	if !errors.Is(err, gorm.ErrRecordNotFound) {
		t.Fatalf("want gorm.ErrRecordNotFound passthrough, got %v", err)
	}
}

func wantRepoErr(t *testing.T, err error) {
	t.Helper()
	if !errors.Is(err, errCrudRepo) {
		t.Fatalf("want repo error passthrough, got %v", err)
	}
}
