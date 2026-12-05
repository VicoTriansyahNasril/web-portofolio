package cache

import (
	"testing"
	"time"

	"github.com/go-redis/redis/v8"
)

func TestMemoryFallback(t *testing.T) {
	Rdb = nil
	t0 := time.Date(2026, 1, 1, 0, 0, 0, 0, time.UTC)
	clock := t0
	now = func() time.Time { return clock }
	defer func() { now = time.Now }()

	if _, err := Get("public_x"); err != redis.Nil {
		t.Fatalf("miss: want redis.Nil, got %v", err)
	}
	_ = Set("public_x", []byte(`[1]`), time.Minute)
	_ = Set("public_x:2", "two", time.Minute)
	_ = Set("other", "keep", time.Minute)
	if v, err := Get("public_x"); err != nil || v != "[1]" {
		t.Fatalf("hit: got %q %v", v, err)
	}

	_ = DelByPattern("public_x*")
	if _, err := Get("public_x:2"); err != redis.Nil {
		t.Fatal("prefix delete left a key behind")
	}
	if v, _ := Get("other"); v != "keep" {
		t.Fatal("prefix delete removed an unrelated key")
	}

	clock = t0.Add(2 * time.Minute)
	if _, err := Get("other"); err != redis.Nil {
		t.Fatal("expired entry still served")
	}
}

func TestMemoryBounded(t *testing.T) {
	Rdb = nil
	memMu.Lock()
	mem = map[string]memEntry{}
	memMu.Unlock()
	for i := 0; i < memMax+50; i++ {
		_ = Set(string(rune('a'+i%26))+time.Duration(i).String(), "v", time.Hour)
	}
	memMu.Lock()
	n := len(mem)
	memMu.Unlock()
	if n > memMax {
		t.Fatalf("store grew to %d entries, cap %d", n, memMax)
	}
}
