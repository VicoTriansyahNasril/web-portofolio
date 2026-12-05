import axios, { InternalAxiosRequestConfig } from "axios";

export const api = axios.create({
  baseURL: "/",
  headers: {
    "Content-Type": "application/json",
  },
  withCredentials: true, // Allow cookies to be sent with requests
});

api.interceptors.request.use(
  (config: InternalAxiosRequestConfig) => {
    // CSRF Protection Header
    if (config.headers) {
      config.headers["X-Requested-With"] = "XMLHttpRequest";
    }
    return config;
  },
  (error) => Promise.reject(error),
);

/** localStorage flag: the admin is (probably) logged in */
export const SESSION_FLAG = "admin-token";
/** window event fired when the API reports the session is gone */
export const SESSION_EXPIRED = "admin-session-expired";

api.interceptors.response.use(
  (response) => response,
  (error) => {
    // 401 = session missing/expired. Only the admin area cares; public
    // pages must never bounce visitors to the login screen. 403 (e.g. a
    // failed CSRF check) is a real error, not a logout.
    const onAdmin = window.location.pathname.startsWith("/admin");
    const isAuthProbe = error.config?.url?.includes("/api/auth/");
    if (error.response?.status === 401 && onAdmin && !isAuthProbe) {
      localStorage.removeItem(SESSION_FLAG);
      window.dispatchEvent(new Event(SESSION_EXPIRED));
      if (!window.location.pathname.includes("/login")) {
        window.location.assign("/admin/login");
      }
    }
    return Promise.reject(error);
  },
);

const VISITOR_ID_KEY = "portfolio_visitor_id";

/** random per-browser id (anonymous; the server only stores its hash) */
export function getVisitorId(): string {
  let visitorId = localStorage.getItem(VISITOR_ID_KEY);
  if (!visitorId) {
    visitorId = crypto.randomUUID();
    localStorage.setItem(VISITOR_ID_KEY, visitorId);
  }
  return visitorId;
}

/** the admin browsing their own site is not a visitor */
export const isAdminSession = () =>
  window.location.pathname.startsWith("/admin") ||
  localStorage.getItem(SESSION_FLAG) === "active";

export const trackPageVisit = async (path: string): Promise<void> => {
  if (isAdminSession()) return;
  try {
    const visitorId = getVisitorId();
    await api.post("/api/track", { path, visitorId });
  } catch (error) {
    console.error("Failed to track page visit:", error);
  }
};
