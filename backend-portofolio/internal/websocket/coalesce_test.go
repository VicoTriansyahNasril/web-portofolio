package websocket

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/gorilla/websocket"
)

// A burst of MarkChanged calls (one per tracked page view) must reach each
// tab as a single "change" event, not one per visit.
func TestMarkChangedCoalesces(t *testing.T) {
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

	const key = "/api/admin/analytics/visitors-coalesce-test"
	for i := 0; i < 50; i++ {
		GetHub().MarkChanged(key)
	}

	got := 0
	deadline := time.Now().Add(2500 * time.Millisecond)
	for time.Now().Before(deadline) {
		_ = conn.SetReadDeadline(deadline)
		_, data, err := conn.ReadMessage()
		if err != nil {
			break
		}
		var m BroadcastMessage
		if json.Unmarshal(data, &m) == nil && m.Key == key {
			got++
		}
	}
	if got != 1 {
		t.Fatalf("got %d change events for 50 marks, want 1", got)
	}
}
