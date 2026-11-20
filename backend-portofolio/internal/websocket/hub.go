package websocket

import (
	"encoding/json"
	"log"
	"strconv"
	"sync"
	"time"

	"github.com/gorilla/websocket"
)

type Hub struct {
	clients    map[*websocket.Conn]bool
	broadcast  chan []byte
	register   chan *websocket.Conn
	unregister chan *websocket.Conn
	mu         sync.Mutex
}

const writeWait = 5 * time.Second

var hub *Hub

func init() {
	hub = &Hub{
		broadcast:  make(chan []byte),
		register:   make(chan *websocket.Conn),
		unregister: make(chan *websocket.Conn),
		clients:    make(map[*websocket.Conn]bool),
	}
	go hub.run()
}

func GetHub() *Hub {
	return hub
}

func (h *Hub) run() {
	for {
		select {
		case client := <-h.register:
			h.mu.Lock()
			h.clients[client] = true
			h.mu.Unlock()
			h.sendCount()

		case client := <-h.unregister:
			h.mu.Lock()
			if _, ok := h.clients[client]; ok {
				delete(h.clients, client)
				client.Close()
			}
			h.mu.Unlock()
			h.sendCount()

		case message := <-h.broadcast:
			h.writeAll(message)
		}
	}
}

// writeAll sends message to every client. It must only be called from run(),
// which is the single writer for all connections.
func (h *Hub) writeAll(message []byte) {
	h.mu.Lock()
	defer h.mu.Unlock()
	for client := range h.clients {
		_ = client.SetWriteDeadline(time.Now().Add(writeWait))
		if err := client.WriteMessage(websocket.TextMessage, message); err != nil {
			log.Printf("websocket error: %v", err)
			client.Close()
			delete(h.clients, client)
		}
	}
}

func (h *Hub) RegisterClient(client *websocket.Conn) {
	h.register <- client
}

func (h *Hub) UnregisterClient(client *websocket.Conn) {
	h.unregister <- client
}

type BroadcastMessage struct {
	Event   string      `json:"event"`
	Key     string      `json:"key"`
	Payload interface{} `json:"payload,omitempty"`
}

func (h *Hub) BroadcastEvent(event, key string) {
	message := BroadcastMessage{Event: event, Key: key}
	jsonMessage, err := json.Marshal(message)
	if err != nil {
		log.Printf("Error marshalling broadcast message: %v", err)
		return
	}
	h.broadcast <- jsonMessage
}

// sendCount writes the current visitor count directly. It is called from run()
// and must not go through h.broadcast, since run() is that channel's only reader.
func (h *Hub) sendCount() {
	h.mu.Lock()
	count := len(h.clients)
	h.mu.Unlock()
	message := BroadcastMessage{
		Event:   "visitor_count",
		Payload: strconv.Itoa(count),
	}
	jsonMessage, err := json.Marshal(message)
	if err != nil {
		log.Printf("Error marshalling count message: %v", err)
		return
	}
	h.writeAll(jsonMessage)
}
