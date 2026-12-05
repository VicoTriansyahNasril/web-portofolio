import { api } from "@/lib/axios";
import { LoginCredentials, LoginResponse } from "../types";

export const authAPI = {
  login: async (credentials: LoginCredentials): Promise<LoginResponse> => {
    const { data } = await api.post<LoginResponse>(
      "/api/auth/login",
      credentials,
    );
    return data;
  },
  /** ends the server session (clears the HttpOnly cookie) */
  logout: async (): Promise<void> => {
    await api.post("/api/auth/logout");
  },
  /** true while the session cookie is valid */
  me: async (): Promise<boolean> => {
    try {
      await api.get("/api/auth/me");
      return true;
    } catch {
      return false;
    }
  },
};
