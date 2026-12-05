package server

import (
	"net/http/httptest"
	"testing"
)

func TestOriginChecker(t *testing.T) {
	check := originChecker("https://site.vercel.app, https://example.com")
	cases := map[string]bool{
		"":                         true, // not a browser page
		"https://site.vercel.app":  true,
		"https://example.com":      true,
		"https://evil.com":         false,
		"http://localhost:5173":    false, // whitelist set: localhost not implied
		"https://api.onrender.com": true,  // same host as the request
	}
	for origin, want := range cases {
		r := httptest.NewRequest("GET", "http://api.onrender.com/ws", nil)
		if origin != "" {
			r.Header.Set("Origin", origin)
		}
		if got := check(r); got != want {
			t.Errorf("origin %q: got %v, want %v", origin, got, want)
		}
	}

	dev := originChecker("")
	r := httptest.NewRequest("GET", "http://localhost:8080/ws", nil)
	r.Header.Set("Origin", "http://localhost:5173")
	if !dev(r) {
		t.Error("no whitelist: localhost dev origin should be allowed")
	}
	r.Header.Set("Origin", "https://evil.com")
	if dev(r) {
		t.Error("no whitelist: foreign origin must be refused")
	}
}

func TestConnLimiter(t *testing.T) {
	l := &connLimiter{n: map[string]int{}, max: 2}
	if !l.acquire("a") || !l.acquire("a") {
		t.Fatal("first two connections refused")
	}
	if l.acquire("a") {
		t.Fatal("third connection from one address allowed")
	}
	if !l.acquire("b") {
		t.Fatal("other address refused")
	}
	l.release("a")
	if !l.acquire("a") {
		t.Fatal("slot not freed on release")
	}
	l.release("a")
	l.release("a")
	l.release("b")
	if len(l.n) != 0 {
		t.Fatalf("map not cleaned up: %v", l.n)
	}
}
