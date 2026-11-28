import { useState, useEffect, ReactNode, useCallback, useMemo } from "react";
import { AuthContext } from "./AuthContext";
import { authAPI } from "../api/authAPI";
import { LoginCredentials } from "../types";
import { SESSION_FLAG, SESSION_EXPIRED } from "@/lib/axios";

/**
 * Admin session. The JWT lives in an HttpOnly cookie the page can't read, so
 * a localStorage flag remembers "probably logged in" for instant paint, and
 * the server confirms it on mount (/api/auth/me).
 */
export default function AuthProvider({ children }: { children: ReactNode }) {
  const [authed, setAuthed] = useState(
    () => localStorage.getItem(SESSION_FLAG) === "active",
  );
  const [checking, setChecking] = useState(authed);

  const setSession = useCallback((on: boolean) => {
    if (on) localStorage.setItem(SESSION_FLAG, "active");
    else localStorage.removeItem(SESSION_FLAG);
    setAuthed(on);
  }, []);

  // confirm a remembered session with the server once
  useEffect(() => {
    if (!checking) return;
    let alive = true;
    void authAPI.me().then((ok) => {
      if (!alive) return;
      setSession(ok);
      setChecking(false);
    });
    return () => {
      alive = false;
    };
  }, [checking, setSession]);

  // any 401 from the API (see lib/axios) ends the session here too
  useEffect(() => {
    const onExpired = () => setSession(false);
    addEventListener(SESSION_EXPIRED, onExpired);
    return () => removeEventListener(SESSION_EXPIRED, onExpired);
  }, [setSession]);

  const login = useCallback(
    async (credentials: LoginCredentials) => {
      const data = await authAPI.login(credentials);
      if (data.message !== "success") throw new Error("Login failed");
      setSession(true);
    },
    [setSession],
  );

  const logout = useCallback(async () => {
    try {
      await authAPI.logout();
    } finally {
      setSession(false);
    }
  }, [setSession]);

  const value = useMemo(
    () => ({ isAuthenticated: authed, checking, login, logout }),
    [authed, checking, login, logout],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
