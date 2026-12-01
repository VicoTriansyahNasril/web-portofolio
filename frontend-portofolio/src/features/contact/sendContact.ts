/** Limits shared with the backend (internal/core/services/contact_service.go). */
export const CONTACT_LIMITS = {
  name: 100,
  email: 254,
  messageMin: 10,
  messageMax: 5000,
};

export type ContactForm = {
  name: string;
  email: string;
  message: string;
  /** honeypot: hidden from people, only bots fill it */
  website: string;
};

export type SendResult = { ok: true } | { ok: false; error: string };

/**
 * Sends the contact form. The server stores every message before trying to
 * notify by email, so a success here means the message is safely kept.
 */
export async function sendContact(
  form: ContactForm,
  doFetch: typeof fetch = fetch,
): Promise<SendResult> {
  let res: Response;
  try {
    res = await doFetch("/api/contact", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });
  } catch {
    return {
      ok: false,
      error: "Tidak bisa terhubung ke server. Periksa koneksi lalu coba lagi.",
    };
  }
  if (res.ok) return { ok: true };
  if (res.status === 429)
    return {
      ok: false,
      error: "Terlalu banyak pesan dalam waktu singkat. Coba lagi nanti.",
    };
  let message = "";
  try {
    const body = (await res.json()) as { error?: unknown };
    if (typeof body.error === "string") message = body.error;
  } catch {
    /* not JSON */
  }
  return {
    ok: false,
    error:
      res.status === 400 && message
        ? message
        : "Gagal mengirim. Coba lagi nanti.",
  };
}
