/** Contact: message form (POST /api/contact, unchanged) + links from the CMS social links. */
import { useState } from "react";
import type { SocialLink } from "@/features/profile/types";

const display = (s: SocialLink) => {
  const u = s.url.replace(/^mailto:/, "");
  if (/^mailto:/.test(s.url)) return u.split("?")[0];
  try {
    const x = new URL(s.url);
    return (x.host.replace(/^www\./, "") + x.pathname).replace(/\/$/, "");
  } catch {
    return u;
  }
};

export default function ContactSection({ socials }: { socials: SocialLink[] }) {
  const [form, setForm] = useState({ name: "", email: "", message: "" });
  const [status, setStatus] = useState<
    "idle" | "loading" | "success" | "error"
  >("idle");
  const [copied, setCopied] = useState(false);
  const email = socials.find(
    (s) => s.name.toLowerCase() === "email" || /^mailto:/.test(s.url),
  );
  const others = socials.filter((s) => s !== email);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatus("loading");
    try {
      const res = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      if (!res.ok) throw new Error("Failed to send message");
      setStatus("success");
      setForm({ name: "", email: "", message: "" });
    } catch (err) {
      setStatus("error");
      console.error(err);
    }
  };
  const copy = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!email) return;
    void navigator.clipboard?.writeText(display(email)).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    });
  };

  return (
    <section className="sec" id="contact">
      <div className="wrap">
        <div className="cpanel reveal">
          <div>
            <span className="mono">06 — Kontak</span>
            <h2 style={{ marginTop: 14 }}>
              Punya ide?
              <br />
              <i>Mari bicara.</i>
            </h2>
            <form className="cform" onSubmit={submit}>
              <div className="cform-row">
                <label>
                  Nama
                  <input
                    required
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    placeholder="Nama Anda"
                  />
                </label>
                <label>
                  Email
                  <input
                    required
                    type="email"
                    value={form.email}
                    onChange={(e) =>
                      setForm({ ...form, email: e.target.value })
                    }
                    placeholder="nama@contoh.com"
                  />
                </label>
              </div>
              <label>
                Pesan
                <textarea
                  required
                  rows={4}
                  value={form.message}
                  onChange={(e) =>
                    setForm({ ...form, message: e.target.value })
                  }
                  placeholder="Ceritakan project atau pertanyaan Anda…"
                />
              </label>
              <div className="cform-foot">
                <button
                  className="btn fill"
                  type="submit"
                  disabled={status === "loading"}
                >
                  {status === "loading" ? "Mengirim…" : "Kirim pesan →"}
                </button>
                {status === "success" && (
                  <span className="ok" role="status">
                    Pesan terkirim. Terima kasih!
                  </span>
                )}
                {status === "error" && (
                  <span className="err" role="alert">
                    Gagal mengirim. Coba lagi nanti.
                  </span>
                )}
              </div>
            </form>
          </div>
          <div className="links">
            {email && (
              <a
                href={
                  /^mailto:/.test(email.url)
                    ? `${email.url}${email.url.includes("?") ? "&" : "?"}subject=${encodeURIComponent("Halo — dari portofolio")}`
                    : email.url
                }
              >
                Email{" "}
                <span>
                  {display(email)}{" "}
                  <b
                    className="copy"
                    onClick={copy}
                    role="button"
                    title="Salin alamat email"
                  >
                    {copied ? "tersalin ✓" : "salin"}
                  </b>{" "}
                  →
                </span>
              </a>
            )}
            {others.map((s) => (
              <a
                key={s.id}
                href={s.url}
                target="_blank"
                rel="noopener noreferrer"
              >
                {s.name} <span>{display(s)} ↗</span>
              </a>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
