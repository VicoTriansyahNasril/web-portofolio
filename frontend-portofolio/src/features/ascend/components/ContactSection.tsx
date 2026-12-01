/** Contact: message form (POST /api/contact, stored in the admin inbox) + links from the CMS social links. */
import { useState } from "react";
import type { SocialLink } from "@/features/profile/types";
import { useSiteCopy } from "@/features/siteCopy/useSiteCopy";
import { Lines } from "@/features/siteCopy/rich";
import {
  CONTACT_LIMITS as LIM,
  sendContact,
  type ContactForm,
} from "@/features/contact/sendContact";

const EMPTY: ContactForm = { name: "", email: "", message: "", website: "" };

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
  const { t } = useSiteCopy();
  const [form, setForm] = useState<ContactForm>(EMPTY);
  const [status, setStatus] = useState<
    "idle" | "loading" | "success" | "error"
  >("idle");
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const email = socials.find(
    (s) => s.name.toLowerCase() === "email" || /^mailto:/.test(s.url),
  );
  const others = socials.filter((s) => s !== email);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (status === "loading") return;
    setStatus("loading");
    const res = await sendContact(form);
    if (res.ok) {
      setStatus("success");
      setForm(EMPTY);
    } else {
      setError(res.error);
      setStatus("error");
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
            <span className="mono">06 — {t("contact.label")}</span>
            <h2 style={{ marginTop: 14 }}>
              <Lines text={t("contact.title")} />
            </h2>
            <form className="cform" onSubmit={submit}>
              <div className="cform-row">
                <label>
                  Nama
                  <input
                    required
                    name="name"
                    autoComplete="name"
                    maxLength={LIM.name}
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
                    name="email"
                    autoComplete="email"
                    maxLength={LIM.email}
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
                  name="message"
                  rows={4}
                  minLength={LIM.messageMin}
                  maxLength={LIM.messageMax}
                  value={form.message}
                  onChange={(e) =>
                    setForm({ ...form, message: e.target.value })
                  }
                  placeholder="Ceritakan project atau pertanyaan Anda…"
                />
              </label>
              {/* honeypot: off-screen, skipped by keyboard and screen readers */}
              <label className="cform-hp" aria-hidden="true">
                Website
                <input
                  tabIndex={-1}
                  autoComplete="off"
                  name="website"
                  value={form.website}
                  onChange={(e) =>
                    setForm({ ...form, website: e.target.value })
                  }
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
                    {error}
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
