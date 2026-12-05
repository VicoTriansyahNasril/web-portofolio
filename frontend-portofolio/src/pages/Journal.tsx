import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import SEO from "@/components/ui/SEO";
import { cardFor } from "@/utils/previewCard";
import CampScene from "@/features/ascend/journal/CampScene";
import LogSky from "@/features/ascend/journal/LogSky";
import RoadTrip from "@/features/ascend/journal/RoadTrip";
import StopIcon from "@/features/ascend/journal/StopIcon";
import { prefersReducedMotion } from "@/features/ascend/engine/math";
import {
  DOWN_KEYS,
  holdAt,
  holdHeight,
} from "@/features/ascend/journal/departureGate";
import {
  JOURNAL_KIND_COLOR,
  JOURNAL_KIND_LABEL,
  fmtDate,
  logNo,
  monthKey,
  stardate,
} from "@/features/journal/format";
import { JOURNAL_KINDS, type JournalKind } from "@/features/journal/types";
import { useJournalList } from "@/features/journal/usePublicJournal";
import { useSiteCopy } from "@/features/siteCopy/useSiteCopy";
import { withTag } from "@/features/journal/related";
import { Inline, Lines } from "@/features/siteCopy/rich";

const KINDS = JOURNAL_KINDS;

/** Public journal index ("Captain's Log"): its own page, outside the orbit scroll. */
export default function Journal() {
  const { list: all, isLoading, error, retry } = useJournalList();
  const { t } = useSiteCopy();
  const [kind, setKind] = useState<JournalKind | "all">("all");
  const [params, setParams] = useSearchParams();

  useEffect(() => {
    scrollTo(0, 0);
  }, []);

  // the hero stays pinned while the van breaks camp and drives off; how far
  // through that stretch the reader has scrolled is the departure (0 … 1)
  const pinRef = useRef<HTMLDivElement>(null);
  const heroRef = useRef<HTMLElement>(null);
  const departure = useCallback(() => {
    const pin = pinRef.current,
      hero = heroRef.current;
    if (!pin || !hero) return 0;
    const span = pin.offsetHeight - hero.offsetHeight;
    if (span <= 0) return 0;
    return Math.min(1, Math.max(0, -pin.getBoundingClientRect().top / span));
  }, []);
  useEffect(() => {
    let raf = 0;
    const apply = () => {
      raf = 0;
      const d = departure();
      const hero = heroRef.current;
      if (!hero) return;
      hero.style.setProperty("--dep", d.toFixed(3));
      hero.classList.toggle("lk-leaving", d > 0.2);
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(apply);
    };
    apply();
    addEventListener("scroll", onScroll, { passive: true });
    addEventListener("resize", onScroll);
    return () => {
      removeEventListener("scroll", onScroll);
      removeEventListener("resize", onScroll);
      cancelAnimationFrame(raf);
    };
  }, [departure]);

  // don't let the page run on to the list before the van has driven off:
  // scrolling down is held at the end of the pinned hero until the
  // departure (which plays at a capped pace) has caught up; up stays free
  const shownDep = useRef(0);
  /** the reader wants to go on (held scroll, "Mulai membaca"): carry on to
   *  the list as soon as the van is gone */
  const toList = useRef(false);
  const pinEnd = useCallback(() => {
    const pin = pinRef.current,
      hero = heroRef.current;
    if (!pin || !hero) return 0;
    const span = pin.offsetHeight - hero.offsetHeight;
    return span > 0 ? pin.getBoundingClientRect().top + scrollY + span : 0;
  }, []);
  // ride along: to the end of the hero, watch the van leave, then on to the list
  const startReading = useCallback(() => {
    const end = pinEnd();
    if (end > 0 && shownDep.current < 0.995) {
      toList.current = true;
      scrollTo({ top: end, behavior: "smooth" });
    } else
      document
        .getElementById("log-list")
        ?.scrollIntoView({ behavior: "smooth" });
  }, [pinEnd]);
  // arriving with ?tag= (a tag clicked on a log): go straight to the list
  const tagParam = Boolean(params.get("tag"));
  const listReady = all.length > 0;
  useEffect(() => {
    if (!tagParam || !listReady) return;
    const id = setTimeout(startReading, 400);
    return () => clearTimeout(id);
  }, [tagParam, listReady, startReading]);

  // the page is cut off at the end of the hero while the van is leaving, so
  // the browser itself stops a fast scroll there: nothing overshoots and has
  // to be pulled back (which read as a bounce)
  const applyHold = useCallback(() => {
    const root = document.getElementById("asc-root");
    if (!root) return;
    const h = holdHeight({
      pinEnd: pinEnd(),
      viewport: innerHeight,
      rootTop: root.getBoundingClientRect().top + scrollY,
      shown: shownDep.current,
    });
    root.style.maxHeight = h === null ? "" : `${h}px`;
    root.classList.toggle("lk-hold", h !== null);
    // and no rubber-band at the cut either
    document.documentElement.style.overscrollBehaviorY =
      h === null ? "" : "none";
  }, [pinEnd]);
  const gone = useRef(false);
  const onDeparture = useCallback(
    (d: number) => {
      shownDep.current = d;
      if (d >= 0.995 === gone.current) return;
      gone.current = d >= 0.995;
      applyHold();
      if (gone.current && toList.current) {
        toList.current = false;
        document
          .getElementById("log-list")
          ?.scrollIntoView({ behavior: "smooth" });
      }
    },
    [applyHold],
  );
  useEffect(() => {
    applyHold();
    addEventListener("resize", applyHold);
    return () => {
      removeEventListener("resize", applyHold);
      const root = document.getElementById("asc-root");
      root?.style.removeProperty("max-height");
      root?.classList.remove("lk-hold");
      document.documentElement.style.overscrollBehaviorY = "";
    };
  }, [applyHold]);
  useEffect(() => {
    // at the cut, trying to go on is remembered (and swallowed, so there is
    // no overscroll): it carries on to the list once the van is gone
    const held = () =>
      holdAt({
        scrollY: scrollY + 2,
        pinEnd: pinEnd(),
        shown: shownDep.current,
      }) !== null;
    const block = (e: Event) => {
      if (e.cancelable) e.preventDefault();
      toList.current = true;
    };
    const onWheel = (e: WheelEvent) => {
      if (e.deltaY > 0 && held()) block(e);
      else if (e.deltaY < 0) toList.current = false; // changed their mind
    };
    let touchY = 0;
    const onTouchStart = (e: TouchEvent) => {
      touchY = e.touches[0]?.clientY ?? 0;
    };
    const onTouchMove = (e: TouchEvent) => {
      const y = e.touches[0]?.clientY ?? touchY;
      // finger moving up scrolls the page down
      if (y < touchY && held()) block(e);
    };
    const onKey = (e: KeyboardEvent) => {
      const t = e.target instanceof Element ? e.target : null;
      if (t?.closest("input,textarea,select,[contenteditable]")) return;
      if (DOWN_KEYS.has(e.key) && held()) block(e);
    };
    const opt = { capture: true, passive: false } as const;
    addEventListener("wheel", onWheel, opt);
    addEventListener("touchstart", onTouchStart, { passive: true });
    addEventListener("touchmove", onTouchMove, opt);
    addEventListener("keydown", onKey, true);
    return () => {
      removeEventListener("wheel", onWheel, opt);
      removeEventListener("touchstart", onTouchStart);
      removeEventListener("touchmove", onTouchMove, opt);
      removeEventListener("keydown", onKey, true);
    };
  }, [pinEnd]);

  const tag = params.get("tag")?.trim() || "";
  const byKind = kind === "all" ? all : all.filter((e) => e.kind === kind);
  const shown = tag ? withTag(byKind, tag) : byKind;
  const clearTag = () =>
    setParams(
      (p) => {
        p.delete("tag");
        return p;
      },
      { replace: true },
    );
  const groups = useMemo(() => {
    const m = new Map<string, typeof shown>();
    for (const e of shown) {
      const k = monthKey(e.date);
      m.set(k, [...(m.get(k) || []), e]);
    }
    return [...m.entries()];
  }, [shown]);

  const still = useMemo(() => prefersReducedMotion(), []);
  const layoutKey = `${kind}:${tag}:${shown.map((e) => e.id).join(",")}`;
  const tabs = (
    <div className="lg-tabs" role="tablist" aria-label="Jenis catatan">
      <button
        role="tab"
        aria-selected={kind === "all"}
        className={kind === "all" ? "on" : ""}
        onClick={() => setKind("all")}
      >
        Semua <small>{all.length}</small>
      </button>
      {KINDS.map((k) => (
        <button
          key={k}
          role="tab"
          aria-selected={kind === k}
          className={kind === k ? "on" : ""}
          style={{ ["--c" as string]: JOURNAL_KIND_COLOR[k] }}
          onClick={() => setKind(k)}
        >
          <i />
          {JOURNAL_KIND_LABEL[k]}{" "}
          <small>{all.filter((e) => e.kind === k).length}</small>
        </button>
      ))}
      {tag && (
        <button
          type="button"
          className="on lg-tagchip"
          onClick={clearTag}
          aria-label={`Hapus filter tag ${tag}`}
        >
          #{tag} <small>✕</small>
        </button>
      )}
    </div>
  );

  return (
    <div className="lg">
      <SEO
        title="Captain's Log"
        description={t("journal.seo_description")}
        image={cardFor("/journal")}
      />
      <div className="lk-pin" ref={pinRef}>
        <section className="lk-hero" ref={heroRef}>
          <CampScene
            className="lk-canvas"
            departure={departure}
            onDeparture={onDeparture}
          />
          <div className="lk-shade" aria-hidden="true" />

          <div className="lk-card">
            <div className="lk-thumbs">
              {all.slice(0, 2).map((e) => (
                <Link
                  key={e.id}
                  to={`/journal/${e.slug}`}
                  style={{ ["--c" as string]: JOURNAL_KIND_COLOR[e.kind] }}
                >
                  <span className="lk-thumb">
                    <b>#{logNo(e.id)}</b>
                    <i>{JOURNAL_KIND_LABEL[e.kind]}</i>
                  </span>
                  <small>{e.title}</small>
                </Link>
              ))}
            </div>
            <p>{t("journal.card_text")}</p>
          </div>

          <h1 className="lk-title">
            <Lines text={t("journal.title")} />
          </h1>
          <div className="lk-cta">
            <p>{t("journal.intro")}</p>
            <button type="button" onClick={startReading}>
              Mulai membaca ↓
            </button>
          </div>
          <span className="lk-stat l mono">
            ◎ {all.length} log tercatat
            {all[0] && <> · {stardate(all[0].date)}</>}
          </span>
          <span className="lk-stat r mono">
            {all.reduce((s, e) => s + e.read_minutes, 0)} menit bacaan
          </span>
        </section>
      </div>

      <div className="lg-body">
        <LogSky treeline={still || shown.length === 0} />
        <div className="wrap" id="log-list">
          <span className="mono">Captain's Log</span>
          <h2 className="lg-h2">
            <Inline text={t("journal.list_title")} />
          </h2>
        </div>

        {shown.length > 0 && !still ? (
          <RoadTrip entries={shown} layoutKey={layoutKey} toolbar={tabs} />
        ) : (
          <div className="wrap">
            {tabs}
            {isLoading && (
              <p className="lg-state mono" role="status">
                Memuat catatan…
              </p>
            )}
            {error && (
              <p className="lg-state">
                Catatan belum bisa dimuat.{" "}
                <button type="button" onClick={() => void retry()}>
                  Coba lagi
                </button>
              </p>
            )}
            {!isLoading && !error && shown.length === 0 && (
              <p className="lg-state">Belum ada catatan di sini.</p>
            )}
            {/* reduced motion: the logs as a plain list, no drive */}
            {groups.map(([month, entries]) => (
              <section className="lg-month" key={month}>
                <h2 className="mono">
                  {month}
                  <small>KM {logNo(entries[0].id)}</small>
                </h2>
                <ol>
                  {entries.map((e, n) => (
                    <li
                      key={e.id}
                      style={{
                        ["--c" as string]: JOURNAL_KIND_COLOR[e.kind],
                        ["--i" as string]: n,
                      }}
                    >
                      <Link to={`/journal/${e.slug}`} className="lg-row">
                        <span className="lg-sd">
                          <b>LOG #{logNo(e.id)}</b>
                          {stardate(e.date)}
                        </span>
                        <span className="lg-dot" aria-hidden="true">
                          <StopIcon kind={e.kind} />
                        </span>
                        <span className="lg-main">
                          <span className="lg-kind">
                            {JOURNAL_KIND_LABEL[e.kind]}
                          </span>
                          <h3>{e.title}</h3>
                          <p>{e.excerpt}</p>
                          <span className="lg-meta">
                            {fmtDate(e.date)} · {e.read_minutes} mnt baca
                            {e.tags.map((t) => (
                              <em key={t}>#{t}</em>
                            ))}
                          </span>
                        </span>
                        <span className="lg-go" aria-hidden="true">
                          →
                        </span>
                      </Link>
                    </li>
                  ))}
                </ol>
              </section>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
