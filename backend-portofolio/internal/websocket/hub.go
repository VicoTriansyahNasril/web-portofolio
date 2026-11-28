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
	"time"

	"backend-portofolio/internal/visitor"

	"github.com/gorilla/websocket"
)

// PresenceKey is the SWR key the admin analytics page refetches when
// presence changes (the list itself is served over authenticated HTTP).
const PresenceKey = "/api/admin/analytics/presence"

const writeWait = 5 * time.Second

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
}

// ClientMessage is what a tab sends.
type ClientMessage struct {
	Type      string `json:"type"` // hello | presence | ping
	VisitorID string `json:"visitorId"`
	Path      string `json:"path"`
	Admin     *bool  `json:"admin"`
	Hidden    *bool  `json:"hidden"`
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
	mu         sync.Mutex
	// presence changed since the last "change" event (sent at most 1/s)
	dirty     bool
	lastCount int
}

var hub *Hub

func init() {
	hub = &Hub{
		broadcast:  make(chan []byte),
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
			h.mu.Lock()
			h.clients[r.conn] = &client{ip: r.ip, ua: r.ua, since: now, moved: now}
			h.mu.Unlock()
			h.changed()

		case conn := <-h.unregister:
			h.mu.Lock()
			if _, ok := h.clients[conn]; ok {
				delete(h.clients, conn)
				conn.Close()
			}
			h.mu.Unlock()
			h.changed()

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

// writeAll sends message to every client. It must only be called from run(),
// which is the single writer for all connections.
func (h *Hub) writeAll(message []byte) {
	h.mu.Lock()
	defer h.mu.Unlock()
	for conn := range h.clients {
		_ = conn.SetWriteDeadline(time.Now().Add(writeWait))
		if err := conn.WriteMessage(websocket.TextMessage, message); err != nil {
			log.Printf("websocket error: %v", err)
			conn.Close()
			delete(h.clients, conn)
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
