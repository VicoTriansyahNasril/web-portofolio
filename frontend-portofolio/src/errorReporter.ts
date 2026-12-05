/**
 * Sends errors from visitors' browsers to the backend (admin → Errors): a
 * tiny self-hosted alternative to an external tracker, no SDK in the bundle.
 * Reports are deduplicated and capped per page load, and noise (API
 * failures the UI already handles, extension code) is skipped.
 */

type Send = (body: string) => void;

const MAX_PER_LOAD = 8;

export interface ReporterState {
  sent: number;
  seen: Set<string>;
}

export const newReporterState = (): ReporterState => ({
  sent: 0,
  seen: new Set(),
});

/** message + stack of anything thrown, or null when it isn't worth a report */
export function describe(
  err: unknown,
): { message: string; stack: string } | null {
  if (err == null) return null;
  const e = err as {
    message?: unknown;
    stack?: unknown;
    isAxiosError?: boolean;
    name?: unknown;
  };
  // API failures (backend asleep, offline…) are shown in the UI already
  if (e.isAxiosError || e.name === "AbortError") return null;
  const message =
    typeof e.message === "string"
      ? e.message
      : typeof err === "string"
        ? err
        : "";
  if (!message.trim()) return null;
  const stack = typeof e.stack === "string" ? e.stack : "";
  if (/chrome-extension:|moz-extension:|safari-(web-)?extension:/.test(stack))
    return null;
  return { message: message.slice(0, 500), stack: stack.slice(0, 4000) };
}

/** reports one error (deduplicated, at most MAX_PER_LOAD per page load) */
export function report(
  err: unknown,
  state: ReporterState,
  send: Send,
  path: string,
) {
  const d = describe(err);
  if (!d || state.sent >= MAX_PER_LOAD) return;
  const key = `${d.message}\n${d.stack.split("\n")[1] ?? ""}`;
  if (state.seen.has(key)) return;
  state.seen.add(key);
  state.sent++;
  send(JSON.stringify({ ...d, path }));
}

const beacon: Send = (body) => {
  void fetch("/api/client-errors", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body,
    keepalive: true,
  }).catch(() => {
    /* reporting must never cause another error */
  });
};

const state = newReporterState();

/** report an error caught by code (e.g. the React error boundary) */
export const reportError = (err: unknown) => {
  if (import.meta.env.PROD) report(err, state, beacon, location.pathname);
};

/**
 * Installs the global handlers (production only), and recovers from stale
 * chunks: after a new deploy an open tab may ask for a file that no longer
 * exists; reloading once fetches the new build instead of breaking.
 */
export function installErrorReporter() {
  window.addEventListener("vite:preloadError", (event) => {
    const key = "asc-chunk-reload";
    if (sessionStorage.getItem(key)) return; // already tried: let it surface
    sessionStorage.setItem(key, "1");
    event.preventDefault();
    location.reload();
  });
  if (!import.meta.env.PROD) return;
  window.addEventListener("error", (e) => {
    // resource load failures (img, script tags) have no error object
    if (e.error || e.message) reportError(e.error ?? e.message);
  });
  window.addEventListener("unhandledrejection", (e) => reportError(e.reason));
}
