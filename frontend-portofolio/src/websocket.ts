/**
 * Live channel to the server: cache invalidation ("change" + SWR key), the
 * visitor count, and live presence. Each tab says hello with its anonymous
 * visitor id and current page, reports navigation, and pings every 25 s so
 * the server can drop tabs that went away without closing.
 */
import { api, getVisitorId, isAdminSession } from "@/lib/axios";

/** SWR's mutate(key): revalidates every hook using that key */
type Mutator = (key: string) => Promise<unknown>;
type CountListener = (count: number) => void;

let ws: WebSocket | null = null;
let reconnectTimeout: ReturnType<typeof setTimeout> | undefined;
let isConnecting = false;
/** consecutive failed connects, for the reconnect backoff */
let attempts = 0;

/**
 * Exponential backoff with jitter (1 s, 2 s, 4 s ... capped at 30 s, each
 * ±50 %). When the server restarts or wakes from sleep every open tab
 * reconnects, and a fixed delay would make them all knock at once.
 */
export const reconnectDelay = (attempt: number, rand = Math.random) =>
  Math.round(Math.min(30_000, 1000 * 2 ** attempt) * (0.5 + rand()));
const countListeners: Set<CountListener> = new Set();
let heartbeat: ReturnType<typeof setInterval> | undefined;
/** what this tab is looking at (route, or home section like "/skills") */
let currentPath = location.pathname;

const send = (msg: Record<string, unknown>) => {
  if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify(msg));
};

/** this connection has proven the admin session to the server */
let adminProven = false;

/**
 * The websocket runs on the API host and never sees the admin cookie, so
 * the server only believes "I am the admin" with a short-lived ticket from
 * the (cookie-authenticated) API. Resolves null when not logged in.
 */
const fetchAdminTicket = async (): Promise<string | null> => {
  try {
    const { data } = await api.get<{ ticket: string }>("/api/auth/ws-ticket");
    return data.ticket || null;
  } catch {
    return null;
  }
};

const presence = async (type: "hello" | "presence") => {
  let adminTicket: string | undefined;
  if (!isAdminSession()) {
    adminProven = false; // logged out: "admin: false" drops it server-side
  } else if (!adminProven) {
    const socket = ws;
    const ticket = await fetchAdminTicket();
    if (ws !== socket) return; // reconnected meanwhile; its hello handles it
    if (ticket) {
      adminTicket = ticket;
      adminProven = true;
    }
  }
  // read after the await so a navigation meanwhile isn't overwritten
  send({
    type,
    visitorId: getVisitorId(),
    path: currentPath,
    admin: isAdminSession(),
    hidden: document.visibilityState === "hidden",
    ...(adminTicket ? { adminTicket } : {}),
  });
};

/** report where this tab is now (called on navigation / section change) */
export const setPresence = (path: string) => {
  if (path === currentPath) return;
  currentPath = path;
  void presence("presence");
};

const notifyCountListeners = (count: number) => {
  countListeners.forEach((listener) => listener(count));
};

const connect = (mutate: Mutator) => {
  if (
    ws &&
    (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)
  ) {
    return;
  }

  if (isConnecting) return;
  isConnecting = true;

  // the backend's websocket origin: Vercel can't proxy websockets, so in
  // production this points straight at the API host (.env.production)
  const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
  const origin =
    import.meta.env.VITE_WS_ORIGIN ||
    (import.meta.env.DEV
      ? "ws://localhost:8080"
      : `${protocol}//${window.location.host}`);

  const wsUrl = `${origin.replace(/\/+$/, "")}/ws`;

  console.log("[WS] Connecting to:", wsUrl);

  ws = new WebSocket(wsUrl);

  ws.onopen = () => {
    console.log("[WS] Connected");
    isConnecting = false;
    attempts = 0;
    adminProven = false; // a new connection starts as a visitor
    void presence("hello");
    clearInterval(heartbeat);
    heartbeat = setInterval(() => send({ type: "ping" }), 25_000);
  };

  ws.onmessage = (event) => {
    try {
      const message = JSON.parse(event.data);

      if (message.event === "change" && message.key) {
        console.log("♻️ [WS] Live Update Triggered for:", message.key);
        mutate(message.key).catch((err) => console.error("Mutate error:", err));
      }
      if (message.event === "visitor_count" && message.payload) {
        const count = parseInt(message.payload, 10);
        if (!isNaN(count)) {
          notifyCountListeners(count);
        }
      }
    } catch (e) {
      console.error("[WS] Parse error", e);
    }
  };

  ws.onclose = (event) => {
    isConnecting = false;
    clearInterval(heartbeat);
    if (event.code !== 1000) {
      const delay = reconnectDelay(attempts++);
      console.log(
        `[WS] Disconnected (code: ${event.code}), reconnecting in ${Math.round(delay / 1000)}s...`,
      );
      clearTimeout(reconnectTimeout);
      reconnectTimeout = setTimeout(() => connect(mutate), delay);
    }
  };

  ws.onerror = (err) => {
    console.error("[WS] Error:", err);
    isConnecting = false;
    if (ws) ws.close();
  };
};

export const initWebSocket = (mutate: Mutator) => {
  connect(mutate);
  // background tabs show as idle in the admin's live view
  document.addEventListener("visibilitychange", () => {
    void presence("presence");
    // back in front after a long backoff: try now instead of waiting
    if (document.visibilityState === "visible" && attempts > 0) {
      clearTimeout(reconnectTimeout);
      connect(mutate);
    }
  });
  window.addEventListener("beforeunload", () => {
    if (ws) ws.close(1000);
  });
};

export const subscribeToVisitorCount = (callback: CountListener) => {
  countListeners.add(callback);
  return () => {
    countListeners.delete(callback);
  };
};
