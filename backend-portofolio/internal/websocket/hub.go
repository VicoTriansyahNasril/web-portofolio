// Package websocket runs the live channel between the site and the server:
// cache-invalidation events ("change" + SWR key), the public visitor count,
// and live presence (who is on which page right now).
//
// Every connection is one browser tab. Tabs introduce themselves with a
// "hello" (anonymous visitor id, current path, whether it is the admin) and
// report navigation with "presence"; a "ping" every ~25 s keeps the tab alive.
// Tabs of the same visitor are merged, admin tabs are never counted.
package websocket

import (
	"encoding/json"
	"log"
	"strconv"
	"sync"
	"sync/atomic"
	"time"

	"backend-portofolio/internal/visitor"

	"github.com/gorilla/websocket"
)

// PresenceKey is the SWR key the admin analytics page refetches when
// presence changes (the list itself is served over authenticated HTTP).
const PresenceKey = "/api/admin/analytics/presence"

const writeWait = 5 * time.Second

// sendBuffer is how many messages may queue for one tab. A tab that falls
// this far behind (dead network, frozen device) is dropped instead of
// stalling everyone else.
const sendBuffer = 32

// client is one connected tab.
type client struct {
	ip, ua string
	// anonymous visitor hash; empty until the tab says hello
	visitor string
	admin   bool
	path    string
	hidden  bool
	since   time.Time
	// when the path/visibility last changed
	moved time.Time
	// outgoing messages; drained by this tab's own writer goroutine
	send chan []byte
}

// ClientMessage is what a tab sends.
type ClientMessage struct {
	Type      string `json:"type"` // hello | presence | ping
	VisitorID string `json:"visitorId"`
	Path      string `json:"path"`
	// Admin as claimed by the tab: only "false" is taken at its word;
	// "true" needs a valid AdminTicket (see authorize)
	Admin       *bool  `json:"admin"`
	AdminTicket string `json:"adminTicket"`
	Hidden      *bool  `json:"hidden"`
}

type registration struct {
	conn   *websocket.Conn
	ip, ua string
}

type update struct {
	conn *websocket.Conn
	msg  ClientMessage
}

type Hub struct {
	clients    map[*websocket.Conn]*client
	broadcast  chan []byte
	register   chan registration
	unregister chan *websocket.Conn
	updates    chan update
	// keys marked changed, sent as "change" events at most once per tick
	marks   chan string
	pending map[string]struct{}
	mu      sync.Mutex
	// presence changed since the last "change" event (sent at most 1/s)
	dirty     bool
	lastCount int
}

var hub *Hub

// adminVerifier checks websocket admin tickets (set at startup).
var adminVerifier atomic.Pointer[func(string) bool]

// SetAdminVerifier installs the admin ticket check. Without one no tab can
// become admin.
func (h *Hub) SetAdminVerifier(v func(ticket string) bool) {
	adminVerifier.Store(&v)
}

// authorize replaces the tab's own admin claim with what can be trusted:
// admin only with a valid ticket; giving up admin (after logout) is always
// fine; anything else leaves the current state unchanged.
func authorize(m *ClientMessage) {
	claimed := m.Admin
	m.Admin = nil
	if m.AdminTicket != "" {
		if v := adminVerifier.Load(); v != nil && (*v)(m.AdminTicket) {
			t := true
			m.Admin = &t
		}
	} else if claimed != nil && !*claimed {
		f := false
		m.Admin = &f
	}
	m.AdminTicket = ""
}

func init() {
	hub = &Hub{
		broadcast:  make(chan []byte, 64),
		marks:      make(chan string, 64),
		pending:    map[string]struct{}{},
		register:   make(chan registration),
		unregister: make(chan *websocket.Conn),
		updates:    make(chan update, 64),
		clients:    make(map[*websocket.Conn]*client),
		lastCount:  -1,
	}
	go hub.run()
}

func GetHub() *Hub {
	return hub
}

func (h *Hub) run() {
	tick := time.NewTicker(time.Second)
	defer tick.Stop()
	for {
		select {
		case r := <-h.register:
			now := time.Now()
			c := &client{ip: r.ip, ua: r.ua, since: now, moved: now, send: make(chan []byte, sendBuffer)}
			h.mu.Lock()
			h.clients[r.conn] = c
			h.mu.Unlock()
			go writePump(r.conn, c.send)
			h.changed()

		case conn := <-h.unregister:
			h.mu.Lock()
			h.drop(conn)
			h.mu.Unlock()
			h.changed()

		case key := <-h.marks:
			h.pending[key] = struct{}{}

		case u := <-h.updates:
			if h.apply(u) {
				h.changed()
			}

		case message := <-h.broadcast:
			h.writeAll(message)

		case <-tick.C:
			if h.dirty {
				h.dirty = false
				h.writeAll(mustJSON(BroadcastMessage{Event: "change", Key: PresenceKey}))
			}
			for key := range h.pending {
				delete(h.pending, key)
				h.writeAll(mustJSON(BroadcastMessage{Event: "change", Key: key}))
			}
		}
	}
}

// apply folds a tab's message into its state; true when presence changed.
func (h *Hub) apply(u update) bool {
	h.mu.Lock()
	defer h.mu.Unlock()
	c := h.clients[u.conn]
	if c == nil {
		return false
	}
	m := u.msg
	before := *c
	switch m.Type {
	case "hello":
		c.visitor = visitor.Hash(m.VisitorID, c.ip, c.ua)
		fallthrough
	case "presence":
		if p, ok := visitor.CleanPath(m.Path); ok {
			c.path = p
		}
		if m.Admin != nil {
			c.admin = *m.Admin
		}
		if m.Hidden != nil {
			c.hidden = *m.Hidden
		}
	default: // ping: liveness only (the read deadline was already extended)
		return false
	}
	if c.path != before.path || c.hidden != before.hidden {
		c.moved = time.Now()
	}
	return *c != before
}

// changed marks presence dirty and pushes the visitor count when it moved.
// Called from run() only.
func (h *Hub) changed() {
	h.dirty = true
	n := h.countVisitors()
	if n == h.lastCount {
		return
	}
	h.lastCount = n
	h.writeAll(mustJSON(BroadcastMessage{Event: "visitor_count", Payload: strconv.Itoa(n)}))
}

// countVisitors counts people, not tabs: tabs of one visitor count once and
// admin tabs not at all. Tabs that never said hello (outdated frontend code
// still open somewhere, which can't tell us whether it's the admin) are
// left out rather than guessed at.
func (h *Hub) countVisitors() int {
	h.mu.Lock()
	defer h.mu.Unlock()
	seen := make(map[string]struct{}, len(h.clients))
	for _, c := range h.clients {
		if c.admin || c.visitor == "" {
			continue
		}
		seen[c.visitor] = struct{}{}
	}
	return len(seen)
}

// writeAll queues message for every client without blocking: a tab whose
// queue is full is dropped. Called from run() only, which also owns closing
// the send channels, so a channel is never written after it was closed.
func (h *Hub) writeAll(message []byte) {
	h.mu.Lock()
	defer h.mu.Unlock()
	for conn, c := range h.clients {
		select {
		case c.send <- message:
		default:
			log.Printf("websocket: dropping slow client %s", c.ip)
			h.drop(conn)
		}
	}
}

// drop forgets a tab and stops its writer. Caller holds h.mu; run() only.
func (h *Hub) drop(conn *websocket.Conn) {
	c, ok := h.clients[conn]
	if !ok {
		return
	}
	delete(h.clients, conn)
	close(c.send)
	conn.Close()
}

// writePump is the only goroutine writing to conn (gorilla allows one
// concurrent writer). On a write error it closes the connection; the
// reader then fails and unregisters the tab.
func writePump(conn *websocket.Conn, send <-chan []byte) {
	for msg := range send {
		_ = conn.SetWriteDeadline(time.Now().Add(writeWait))
		if err := conn.WriteMessage(websocket.TextMessage, msg); err != nil {
			conn.Close()
			for range send { // drain until run() closes the channel
			}
			return
		}
	}
}

// RegisterClient adds a tab without request details (tests, legacy callers).
func (h *Hub) RegisterClient(conn *websocket.Conn) {
	h.register <- registration{conn: conn}
}

// Register adds a tab; ip and user agent back the fallback visitor id.
func (h *Hub) Register(conn *websocket.Conn, ip, ua string) {
	h.register <- registration{conn: conn, ip: ip, ua: ua}
}

func (h *Hub) UnregisterClient(conn *websocket.Conn) {
	h.unregister <- conn
}

// Update hands a tab's message to the hub (never blocks the reader for long).
func (h *Hub) Update(conn *websocket.Conn, msg ClientMessage) {
	authorize(&msg) // in the reader goroutine, off the hub's lock
	h.updates <- update{conn: conn, msg: msg}
}

type BroadcastMessage struct {
	Event   string      `json:"event"`
	Key     string      `json:"key"`
	Payload interface{} `json:"payload,omitempty"`
}

func (h *Hub) BroadcastEvent(event, key string) {
	h.broadcast <- mustJSON(BroadcastMessage{Event: event, Key: key})
}

// MarkChanged schedules a "change" event for key, coalesced: many marks
// within one second produce a single event. Never blocks: under a burst
// large enough to fill the queue extra marks are dropped, which only
// matters for refresh hints, never for data.
func (h *Hub) MarkChanged(key string) {
	select {
	case h.marks <- key:
	default:
	}
}

// Count is the number of connected tabs.
func (h *Hub) Count() int {
	h.mu.Lock()
	defer h.mu.Unlock()
	return len(h.clients)
}

func mustJSON(v interface{}) []byte {
	b, err := json.Marshal(v)
	if err != nil {
		log.Printf("websocket: marshal: %v", err)
		return []byte("{}")
	}
	return b
}

// PresenceEntry is one visitor currently on the site (all their tabs merged).
type PresenceEntry struct {
	VisitorHash string `json:"visitorHash"`
	// the page/section of their most recently active visible tab
	Path   string `json:"path"`
	Device string `json:"device"`
	Tabs   int    `json:"tabs"`
	// every tab is in the background
	Idle bool `json:"idle"`
	// connected since (earliest tab)
	Since time.Time `json:"since"`
	// on the current path since
	OnPathSince time.Time `json:"onPathSince"`
}

// Presence is a snapshot of who is on the site now (admin tabs excluded),
// most recently active first. Safe to call from any goroutine.
func (h *Hub) Presence() []PresenceEntry {
	h.mu.Lock()
	defer h.mu.Unlock()
	by := map[string]*PresenceEntry{}
	best := map[string]*client{}
	order := []string{}
	for _, c := range h.clients {
		if c.admin || c.visitor == "" {
			continue // admin tabs and tabs that never said hello
		}
		key := c.visitor
		e := by[key]
		if e == nil {
			e = &PresenceEntry{VisitorHash: c.visitor, Since: c.since, Idle: true}
			by[key] = e
			order = append(order, key)
		}
		e.Tabs++
		if c.since.Before(e.Since) {
			e.Since = c.since
		}
		if !c.hidden {
			e.Idle = false
		}
		// the tab that represents them: visible beats hidden, then newest move
		b := best[key]
		if b == nil || (b.hidden && !c.hidden) || (b.hidden == c.hidden && c.moved.After(b.moved)) {
			best[key] = c
		}
	}
	out := make([]PresenceEntry, 0, len(order))
	for _, k := range order {
		e, b := by[k], best[k]
		e.Path, e.Device, e.OnPathSince = b.path, visitor.Device(b.ua), b.moved
		out = append(out, *e)
	}
	// most recently active first
	for i := 1; i < len(out); i++ {
		for j := i; j > 0 && out[j].OnPathSince.After(out[j-1].OnPathSince); j-- {
			out[j], out[j-1] = out[j-1], out[j]
		}
	}
	return out
}
