// Package cache keeps public read models out of the database.
//
// Redis is used when REDIS_URL points at a reachable server; otherwise an
// in-process store takes over. The fallback is correct because the backend
// runs as a single instance (free hosting), and it keeps the free database
// asleep between visits instead of answering every public request.
package cache

import (
	"context"
	"fmt"
	"log"
	"strings"
	"sync"
	"time"

	"backend-portofolio/internal/config"

	"github.com/go-redis/redis/v8"
)

var Ctx = context.Background()
var Rdb *redis.Client

// opTimeout bounds every Redis call: a hung Redis must slow a request down
// by at most this, then the caller falls back to the database.
const opTimeout = time.Second

// memMax bounds the in-process store (public read models only, a few dozen
// keys in practice).
const memMax = 512

type memEntry struct {
	val string
	exp time.Time
}

var (
	memMu sync.Mutex
	mem   = map[string]memEntry{}
	now   = time.Now
	// memOn: the in-process fallback is active (turned off by service tests
	// that need every read to reach their fake repository)
	memOn = true
)

// SetMemoryFallback turns the in-process store on or off; when off and Redis
// is absent every call is a no-op/miss.
func SetMemoryFallback(on bool) {
	memMu.Lock()
	defer memMu.Unlock()
	memOn = on
	mem = map[string]memEntry{}
}

func Init(cfg config.Config) {
	if cfg.RedisURL == "" {
		log.Println("Redis not configured: using in-memory cache.")
		return
	}
	opt, err := redis.ParseURL(cfg.RedisURL)
	if err != nil {
		log.Printf("Warning: Could not parse Redis URL, using in-memory cache: %v", err)
		return
	}
	opt.DialTimeout = 3 * time.Second
	opt.ReadTimeout = opTimeout
	opt.WriteTimeout = opTimeout
	client := redis.NewClient(opt)
	ctx, cancel := context.WithTimeout(Ctx, 3*time.Second)
	defer cancel()
	if err := client.Ping(ctx).Err(); err != nil {
		log.Printf("Warning: Could not connect to Redis, using in-memory cache: %v", err)
		_ = client.Close()
		return
	}
	Rdb = client
	log.Println("Successfully connected to Redis.")
}

func opCtx() (context.Context, context.CancelFunc) {
	return context.WithTimeout(Ctx, opTimeout)
}

func Get(key string) (string, error) {
	if Rdb != nil {
		ctx, cancel := opCtx()
		defer cancel()
		return Rdb.Get(ctx, key).Result()
	}
	memMu.Lock()
	defer memMu.Unlock()
	if !memOn {
		return "", redis.Nil
	}
	e, ok := mem[key]
	if !ok || now().After(e.exp) {
		delete(mem, key)
		return "", redis.Nil
	}
	return e.val, nil
}

func Set(key string, value interface{}, expiration time.Duration) error {
	if Rdb != nil {
		ctx, cancel := opCtx()
		defer cancel()
		return Rdb.Set(ctx, key, value, expiration).Err()
	}
	var s string
	switch v := value.(type) {
	case string:
		s = v
	case []byte:
		s = string(v)
	default:
		s = fmt.Sprint(v)
	}
	memMu.Lock()
	defer memMu.Unlock()
	if !memOn {
		return nil
	}
	if _, exists := mem[key]; !exists && len(mem) >= memMax {
		t := now()
		for k, e := range mem {
			if t.After(e.exp) {
				delete(mem, k)
			}
		}
		if len(mem) >= memMax {
			return nil // full of live entries: skip caching, never grow
		}
	}
	mem[key] = memEntry{val: s, exp: now().Add(expiration)}
	return nil
}

// matches supports the patterns used by callers: an exact key or a prefix
// followed by '*'.
func matches(pattern, key string) bool {
	if p, ok := strings.CutSuffix(pattern, "*"); ok {
		return strings.HasPrefix(key, p)
	}
	return pattern == key
}

func DelByPattern(pattern string) error {
	if Rdb == nil {
		memMu.Lock()
		defer memMu.Unlock()
		for k := range mem {
			if matches(pattern, k) {
				delete(mem, k)
			}
		}
		return nil
	}
	ctx, cancel := context.WithTimeout(Ctx, 5*time.Second)
	defer cancel()
	var cursor uint64
	var err error
	for {
		var keys []string
		keys, cursor, err = Rdb.Scan(ctx, cursor, pattern, 100).Result()
		if err != nil {
			return err
		}
		if len(keys) > 0 {
			if err := Rdb.Del(ctx, keys...).Err(); err != nil {
				log.Printf("Failed to delete keys: %v", err)
			}
		}
		if cursor == 0 {
			break
		}
	}
	return nil
}

// Ping reports whether the cache backend answers (always true in memory).
func Ping(ctx context.Context) bool {
	if Rdb == nil {
		return true
	}
	ctx, cancel := context.WithTimeout(ctx, opTimeout)
	defer cancel()
	return Rdb.Ping(ctx).Err() == nil
}

// Backend names the active store, for the health check.
func Backend() string {
	if Rdb == nil {
		return "memory"
	}
	return "redis"
}
