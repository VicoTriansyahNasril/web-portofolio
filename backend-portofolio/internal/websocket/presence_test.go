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

// a test server whose handler mirrors the real one (register, read, update)
func presenceServer(t *testing.T) *httptest.Server {
	up := websocket.Upgrader{}
	return httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		c, err := up.Upgrade(w, r, nil)
		if err != nil {
			return
		}
		GetHub().Register(c, "10.0.0.1", r.UserAgent())
		defer GetHub().UnregisterClient(c)
		for {
			_, data, err := c.ReadMessage()
			if err != nil {
				return
			}
			var m ClientMessage
			if json.Unmarshal(data, &m) == nil {
				GetHub().Update(c, m)
			}
		}
	}))
}

func dial(t *testing.T, srv *httptest.Server, ua string) *websocket.Conn {
	h := http.Header{"User-Agent": {ua}}
	c, _, err := websocket.DefaultDialer.Dial("ws"+strings.TrimPrefix(srv.URL, "http"), h)
	if err != nil {
		t.Fatal(err)
	}
	// drain server messages so writes never block
	go func() {
		for {
			if _, _, err := c.ReadMessage(); err != nil {
				return
			}
		}
	}()
	return c
}

func send(t *testing.T, c *websocket.Conn, v interface{}) {
	if err := c.WriteJSON(v); err != nil {
		t.Fatal(err)
	}
}

// wait until the hub's snapshot satisfies ok (or fail)
func eventually(t *testing.T, ok func([]PresenceEntry) bool) []PresenceEntry {
	deadline := time.Now().Add(3 * time.Second)
	for {
		p := GetHub().Presence()
		if ok(p) {
			return p
		}
		if time.Now().After(deadline) {
			t.Fatalf("presence never reached the expected state: %+v", p)
		}
		time.Sleep(20 * time.Millisecond)
	}
}

func TestPresenceMergesTabsAndSkipsAdmin(t *testing.T) {
	srv := presenceServer(t)
	defer srv.Close()
	const id = "3f1c2b9e-1111-4a2b-9c3d-00000000abcd"
	T, F := true, false

	tab1 := dial(t, srv, "Mozilla/5.0 (iPhone) Mobile Safari")
	tab2 := dial(t, srv, "Mozilla/5.0 (iPhone) Mobile Safari")
	admin := dial(t, srv, "Mozilla/5.0 (Macintosh) Chrome/120")
	send(t, tab1, ClientMessage{Type: "hello", VisitorID: id, Path: "/journal", Hidden: &T})
	send(t, tab2, ClientMessage{Type: "hello", VisitorID: id, Path: "/skills", Hidden: &F})
	GetHub().SetAdminVerifier(func(ticket string) bool { return ticket == "valid-ticket" })
	send(t, admin, ClientMessage{Type: "hello", VisitorID: "admin-browser-0001", Path: "/admin/analytics", Admin: &T, AdminTicket: "valid-ticket"})

	p := eventually(t, func(p []PresenceEntry) bool { return len(p) == 1 && p[0].Tabs == 2 })
	if p[0].Path != "/skills" {
		t.Errorf("the visible tab should represent the visitor, got %q", p[0].Path)
	}
	if p[0].Idle {
		t.Error("one tab is visible, so the visitor is not idle")
	}
	if p[0].Device != "Mobile · Safari" {
		t.Errorf("device = %q", p[0].Device)
	}
	if n := GetHub().countVisitors(); n != 1 {
		t.Errorf("count = %d, want 1 (two tabs, one person; admin excluded)", n)
	}

	// navigating updates the path; a hostile path is ignored
	send(t, tab2, ClientMessage{Type: "presence", Path: "/contact"})
	send(t, tab2, ClientMessage{Type: "presence", Path: "https://evil.example"})
	eventually(t, func(p []PresenceEntry) bool { return len(p) == 1 && p[0].Path == "/contact" })

	// closing both tabs removes the visitor
	tab1.Close()
	tab2.Close()
	eventually(t, func(p []PresenceEntry) bool { return len(p) == 0 })
	admin.Close()
}

// A tab can't hide from the visitor count by claiming to be the admin: the
// claim needs a valid ticket. Giving up admin needs none.
func TestAdminClaimNeedsTicket(t *testing.T) {
	GetHub().SetAdminVerifier(func(ticket string) bool { return ticket == "valid-ticket" })
	T, F := true, false
	cases := []struct {
		name string
		in   ClientMessage
		want *bool
	}{
		{"claim without ticket ignored", ClientMessage{Admin: &T}, nil},
		{"forged ticket ignored", ClientMessage{Admin: &T, AdminTicket: "forged"}, nil},
		{"valid ticket grants admin", ClientMessage{AdminTicket: "valid-ticket"}, &T},
		{"dropping admin always allowed", ClientMessage{Admin: &F}, &F},
		{"no claim, no change", ClientMessage{}, nil},
	}
	for _, c := range cases {
		m := c.in
		authorize(&m)
		switch {
		case c.want == nil && m.Admin != nil:
			t.Errorf("%s: got admin=%v, want unchanged", c.name, *m.Admin)
		case c.want != nil && (m.Admin == nil || *m.Admin != *c.want):
			t.Errorf("%s: got %v, want %v", c.name, m.Admin, *c.want)
		}
		if m.AdminTicket != "" {
			t.Errorf("%s: ticket kept on the message", c.name)
		}
	}
}
