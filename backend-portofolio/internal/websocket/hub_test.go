package websocket

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/gorilla/websocket"
)

// Regression: registering a client used to deadlock run(), after which every
// BroadcastEvent (called by all admin create/update/delete) blocked forever.
func TestBroadcastAfterClientConnectDoesNotBlock(t *testing.T) {
	up := websocket.Upgrader{}
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		c, err := up.Upgrade(w, r, nil)
		if err != nil {
			return
		}
		GetHub().RegisterClient(c)
		defer GetHub().UnregisterClient(c)
		for {
			if _, _, err := c.NextReader(); err != nil {
				return
			}
		}
	}))
	defer srv.Close()

	conn, _, err := websocket.DefaultDialer.Dial("ws"+strings.TrimPrefix(srv.URL, "http"), nil)
	if err != nil {
		t.Fatal(err)
	}
	defer conn.Close()

	done := make(chan struct{})
	go func() {
		GetHub().BroadcastEvent("change", "/api/skills")
		GetHub().BroadcastEvent("change", "/api/profile")
		close(done)
	}()
	select {
	case <-done:
	case <-time.After(3 * time.Second):
		t.Fatal("BroadcastEvent blocked: hub deadlocked after client registration")
	}

	_ = conn.SetReadDeadline(time.Now().Add(3 * time.Second))
	got := 0
	for got < 3 { // visitor_count + 2 change events
		if _, _, err := conn.ReadMessage(); err != nil {
			t.Fatalf("read %d: %v", got, err)
		}
		got++
	}
}
