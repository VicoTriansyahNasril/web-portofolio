import axios from "axios";

/** human-readable message from an API error (server `{error}` body first) */
export function apiErrorMessage(err: unknown, fallback: string): string {
  if (axios.isAxiosError(err)) {
    const body = err.response?.data as { error?: unknown } | undefined;
    if (typeof body?.error === "string" && body.error) return body.error;
    if (!err.response) return "Tidak bisa terhubung ke server.";
  }
  return fallback;
}
