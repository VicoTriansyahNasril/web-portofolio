import { describe, expect, it, vi } from "vitest";
import { sendContact, type ContactForm } from "./sendContact";

const form: ContactForm = {
  name: "Budi",
  email: "budi@example.com",
  message: "Halo, mari bekerja sama.",
  website: "",
};
const reply = (status: number, body?: unknown) =>
  vi.fn().mockResolvedValue(
    new Response(body === undefined ? null : JSON.stringify(body), {
      status,
    }),
  );

describe("sendContact", () => {
  it("posts the form, honeypot included", async () => {
    const f = reply(200, { message: "ok" });
    expect(await sendContact(form, f)).toEqual({ ok: true });
    const [url, init] = f.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/contact");
    expect(JSON.parse(init.body as string)).toEqual(form);
  });

  it("shows the server's validation message", async () => {
    expect(
      await sendContact(
        form,
        reply(400, { error: "Alamat email tidak valid." }),
      ),
    ).toEqual({ ok: false, error: "Alamat email tidak valid." });
  });

  it("explains rate limiting", async () => {
    const r = await sendContact(form, reply(429, { error: "x" }));
    expect(r.ok).toBe(false);
    expect(!r.ok && r.error).toMatch(/Terlalu banyak/);
  });

  it("hides server internals on 5xx", async () => {
    const r = await sendContact(form, reply(500, { error: "pq: boom" }));
    expect(!r.ok && r.error).toBe("Gagal mengirim. Coba lagi nanti.");
  });

  it("handles a network failure", async () => {
    const f = vi.fn().mockRejectedValue(new TypeError("Failed to fetch"));
    const r = await sendContact(form, f);
    expect(!r.ok && r.error).toMatch(/Tidak bisa terhubung/);
  });
});
