import type { Testimonial } from "@/features/testimonials/types";
import { transformedFileUrl } from "@/utils/url";

/** Testimonials as a slow, pausable marquee (static grid when there are only a few). */
export default function TestimonialsSection({
  testimonials,
}: {
  testimonials: Testimonial[];
}) {
  if (!testimonials.length) return null;
  const list = [...testimonials].sort(
    (a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0),
  );
  const marquee = list.length > 3;
  const card = (t: Testimonial, k: string) => (
    <figure className="tm" key={k}>
      <div className="tm-stars" aria-label={`Rating ${t.rating} dari 5`}>
        {"★".repeat(Math.max(0, Math.min(5, t.rating || 0)))}
        <span>{"★".repeat(5 - Math.max(0, Math.min(5, t.rating || 0)))}</span>
      </div>
      <blockquote>“{t.content}”</blockquote>
      <figcaption>
        {t.avatar_url ? (
          <img
            src={transformedFileUrl(t.avatar_url, { width: 96, height: 96 })}
            alt=""
          />
        ) : (
          <span className="tm-ava">{t.name.slice(0, 1)}</span>
        )}
        <span>
          <b>{t.name}</b>
          <small>{[t.role, t.company].filter(Boolean).join(" · ")}</small>
        </span>
      </figcaption>
    </figure>
  );
  return (
    <section className="sec" id="testimonials">
      <div className="wrap">
        <div className="sechead reveal">
          <div>
            <span className="mono">05 — Kata mereka</span>
            <h2 className="h2" style={{ marginTop: 12 }}>
              Dari yang pernah <i>bekerja bersama.</i>
            </h2>
          </div>
        </div>
      </div>
      {marquee ? (
        <div className="tm-row reveal">
          <div>{[...list, ...list].map((t, i) => card(t, `${t.id}-${i}`))}</div>
        </div>
      ) : (
        <div className="wrap">
          <div className="tm-grid reveal">
            {list.map((t) => card(t, String(t.id)))}
          </div>
        </div>
      )}
    </section>
  );
}
