/**
 * About: profile card, bio whose first paragraph lights up word by word while scrolling,
 * counting stats, and an experience timeline whose rail + satellite follow the reading line.
 */
import { useEffect, useMemo, useRef } from "react";
import { clamp, ease, prefersReducedMotion } from "../engine/math";
import {
  monthYear,
  bioParagraphs,
  shortLocation,
  roleOf,
} from "../useAscendData";
import { transformedFileUrl } from "@/utils/url";
import type { Profile } from "@/features/profile/types";
import type { Experience } from "@/features/experiences/types";
import { useSiteCopy } from "@/features/siteCopy/useSiteCopy";
import { Inline } from "@/features/siteCopy/rich";
import { copyLines } from "@/features/siteCopy/parse";

interface Props {
  profile?: Profile;
  experiences: Experience[];
  projectCount: number;
  achievementCount: number;
}

const NON_WORK = /pendidikan|organisasi|education|organization/i;

function yearsOfExperience(list: Experience[]) {
  const starts = list
    .filter((e) => !NON_WORK.test(e.type))
    .map((e) => new Date(e.start_date).getTime())
    .filter((n) => !isNaN(n));
  if (!starts.length) return 0;
  return Math.max(
    1,
    Math.floor((Date.now() - Math.min(...starts)) / (365.25 * 864e5)),
  );
}

export default function AboutSection({
  profile,
  experiences,
  projectCount,
  achievementCount,
}: Props) {
  const { t } = useSiteCopy();
  const quoteRef = useRef<HTMLParagraphElement>(null);
  const statsRef = useRef<HTMLDivElement>(null);
  const tlRef = useRef<HTMLDivElement>(null);
  const paragraphs = useMemo(() => bioParagraphs(profile?.bio), [profile?.bio]);
  const sorted = useMemo(
    () =>
      [...experiences].sort((a, b) => {
        if (!a.end_date !== !b.end_date) return a.end_date ? 1 : -1; // ongoing first
        return (
          new Date(b.start_date).getTime() - new Date(a.start_date).getTime()
        );
      }),
    [experiences],
  );
  const stats = [
    {
      n: yearsOfExperience(experiences),
      s: "+",
      label: t("about.stat_years"),
      c: "var(--amber)",
    },
    {
      n: projectCount,
      s: "",
      label: t("about.stat_projects"),
      c: "var(--sage)",
    },
    {
      n: achievementCount,
      s: "",
      label: t("about.stat_awards"),
      c: "var(--lilac)",
    },
  ];

  useEffect(() => {
    const reduce = prefersReducedMotion();
    const words = [
      ...(quoteRef.current?.querySelectorAll<HTMLElement>(".w") ?? []),
    ];
    const items = [
      ...(tlRef.current?.querySelectorAll<HTMLElement>(".it") ?? []),
    ];
    let counted = false;
    const countUp = () => {
      counted = true;
      statsRef.current?.classList.add("go");
      statsRef.current
        ?.querySelectorAll<HTMLElement>("b[data-n]")
        .forEach((b, i) => {
          const n = +b.dataset.n!,
            s = b.dataset.s || "";
          if (reduce) {
            b.textContent = n + s;
            return;
          }
          const t0 = performance.now() + i * 150;
          const f = (now: number) => {
            const k = clamp((now - t0) / 1400, 0, 1);
            b.textContent = Math.round(n * ease(k)) + (k >= 1 ? s : "");
            if (k < 1) requestAnimationFrame(f);
          };
          requestAnimationFrame(f);
        });
    };
    const onScroll = () => {
      const VH = innerHeight;
      if (quoteRef.current) {
        const q = quoteRef.current.getBoundingClientRect();
        const lit = Math.round(
          (reduce ? 1 : clamp((VH * 0.88 - q.top) / (VH * 0.43), 0, 1)) *
            words.length,
        );
        words.forEach((w, i) => w.classList.toggle("on", i < lit));
      }
      if (
        !counted &&
        statsRef.current &&
        statsRef.current.getBoundingClientRect().top < VH * 0.9
      )
        countUp();
      if (tlRef.current) {
        const r = tlRef.current.getBoundingClientRect();
        tlRef.current.style.setProperty(
          "--h",
          clamp((VH * 0.7 - r.top) / r.height, 0, 1) * 100 + "%",
        );
        items.forEach((it) => {
          if (reduce || it.getBoundingClientRect().top < VH * 0.86)
            it.classList.add("lit");
        });
      }
    };
    onScroll();
    addEventListener("scroll", onScroll, { passive: true });
    return () => removeEventListener("scroll", onScroll);
  }, [paragraphs, sorted, projectCount, achievementCount]);

  const glow = (e: React.PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty("--mx", e.clientX - r.left + "px");
    e.currentTarget.style.setProperty("--my", e.clientY - r.top + "px");
  };
  // the big quote is the first sentence of the bio; everything else reads as normal paragraphs
  const [first = "", ...others] = paragraphs;
  const m =
    first.length > 180 ? first.match(/^(.{40,180}?[.!?])\s+(.*)$/s) : null;
  const lead = m ? m[1] : first;
  const rest = m ? [m[2], ...others] : others;

  return (
    <section className="sec" id="about" data-zone-end>
      <div className="wrap">
        <div className="sechead reveal">
          <div>
            <span className="mono">02 — {t("about.label")}</span>
            <h2 className="h2 lines" style={{ marginTop: 12 }}>
              {copyLines(t("about.title")).map((l, i) => (
                <span className="l" key={i}>
                  <span>
                    <Inline text={l} />
                  </span>
                </span>
              ))}
            </h2>
          </div>
        </div>
        <div className="about">
          <div className="reveal about-left">
            {profile && (
              <div className="who-card">
                {profile.photo_url && (
                  <img
                    src={transformedFileUrl(profile.photo_url, {
                      width: 160,
                      height: 160,
                    })}
                    alt={profile.full_name}
                  />
                )}
                <div>
                  <b>{profile.full_name}</b>
                  <span>
                    {[
                      roleOf(profile.headline, profile.full_name),
                      shortLocation(profile.location),
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                </div>
              </div>
            )}
            {lead && (
              <p className="quote" ref={quoteRef}>
                {lead.split(/(\s+)/).map((w, i) =>
                  /^\s+$/.test(w) || !w ? (
                    w
                  ) : (
                    <span key={i} className="w">
                      {w}
                    </span>
                  ),
                )}
              </p>
            )}
            {rest.map((p, i) => (
              <p className="more-p" key={i}>
                {p}
              </p>
            ))}
            <div className="stats" ref={statsRef}>
              {stats.map((s) => (
                <div
                  className="stat"
                  key={s.c}
                  style={{ ["--c" as string]: s.c }}
                >
                  <b data-n={s.n} data-s={s.s}>
                    0
                  </b>
                  <span>{s.label}</span>
                </div>
              ))}
            </div>
          </div>
          {sorted.length > 0 && (
            <div className="tl" ref={tlRef}>
              <div className="tl-rail">
                <i className="tl-fill" />
                <b className="tl-sat" />
              </div>
              {sorted.map((e) => {
                const now = !e.end_date;
                const lines = (e.description || "")
                  .split("\n")
                  .map((l) => l.replace(/^\s*[-•*]\s*/, "").trim())
                  .filter(Boolean);
                return (
                  <div
                    className={`it${now ? " now" : ""}`}
                    key={e.id}
                    onPointerMove={glow}
                  >
                    <span className="y">
                      {now && <i className="live" />}
                      {monthYear(e.start_date)} —{" "}
                      {now ? "KINI" : monthYear(e.end_date)}
                    </span>
                    <div>
                      <h4>{e.title}</h4>
                      <div className="o">
                        {[e.entity_name, e.location]
                          .filter(Boolean)
                          .join(" · ")}
                      </div>
                      {lines.length > 1 ? (
                        <ul>
                          {lines.map((l, i) => (
                            <li key={i}>{l}</li>
                          ))}
                        </ul>
                      ) : lines[0] ? (
                        <p className="desc">{lines[0]}</p>
                      ) : null}
                    </div>
                    <span className="k">{e.type}</span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
