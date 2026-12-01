/**
 * Live channel to the server: cache invalidation ("change" + SWR key), the
 * visitor count, and live presence. Each tab says hello with its anonymous
 * visitor id and current page, reports navigation, and pings every 25 s so
 * the server can drop tabs that went away without closing.
 */
import { getVisitorId, isAdminSession } from "@/lib/axios";

/** SWR's mutate(key): revalidates every hook using that key */
type Mutator = (key: string) => Promise<unknown>;
type CountListener = (count: number) => void;

let ws: WebSocket | null = null;
let reconnectTimeout: NodeJS.Timeout;
let isConnecting = false;
const countListeners: Set<CountListener> = new Set();
let heartbeat: ReturnType<typeof setInterval> | undefined;
/** what this tab is looking at (route, or home section like "/skills") */
let currentPath = location.pathname;

const send = (msg: Record<string, unknown>) => {
  if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify(msg));
};
const presence = (type: "hello" | "presence") =>
  send({
    type,
    visitorId: getVisitorId(),
    path: currentPath,
    admin: isAdminSession(),
    hidden: document.visibilityState === "hidden",
  });

/** report where this tab is now (called on navigation / section change) */
export const setPresence = (path: string) => {
  if (path === currentPath) return;
  currentPath = path;
  presence("presence");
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
    presence("hello");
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
      console.log(
        `[WS] Disconnected (code: ${event.code}), reconnecting in 3s...`,
      );
      clearTimeout(reconnectTimeout);
      reconnectTimeout = setTimeout(() => connect(mutate), 3000);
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
  document.addEventListener("visibilitychange", () => presence("presence"));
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
