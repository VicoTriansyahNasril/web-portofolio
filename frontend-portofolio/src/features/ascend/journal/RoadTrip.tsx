/**
 * The journal list as a road trip, seen from the side: the camper that broke
 * camp in the hero drives along a night road through the mountains, and every
 * log is a sign at the roadside, newest first. Scrolling drives: the stage is
 * pinned while the page scrolls past it, the van eases to a halt beside each
 * sign (which lights up in the headlights and opens to its excerpt) and picks
 * up speed on the open road between.
 *
 * The signs are real links in an ordered list (newest first), so the trip
 * reads as a plain list to keyboards and screen readers; focusing one drives
 * the van to it.
 */
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { Link } from "react-router-dom";
import {
  JOURNAL_KIND_COLOR,
  JOURNAL_KIND_LABEL,
  fmtDate,
  logNo,
  monthKey,
  stardate,
} from "@/features/journal/format";
import type { JournalListItem } from "@/features/journal/types";
import { useSiteCopy } from "@/features/siteCopy/useSiteCopy";
import { approach } from "./approach";
import { createRoadScene } from "./roadScene";
import {
  driveAt,
  monthSigns,
  nearestStop,
  stepStop,
  tripLayout,
} from "./tripGeometry";
import StopIcon from "./StopIcon";
import VanSide from "./VanSide";

/** the van's cruising top speed (road px/s); long jumps go quicker */
const VAN_SPEED = 1400;
/** wheel radius and centres in the van drawing's own units (viewBox 200 wide) */
const WHEEL_R = 17;
/** steering keys: hold to drive (scroll px/s at full speed), tap for the next log */
const KEY_SPEED = 950;
const KEY_FWD = new Set(["ArrowRight", "d", "D", "w", "W"]);
const KEY_BACK = new Set(["ArrowLeft", "a", "A", "s", "S"]);
/** a press shorter than this is a tap */
const TAP_MS = 180;

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

type Dims = ReturnType<typeof measure>;

/** stage geometry for the current viewport */
function measure() {
  const W = document.documentElement.clientWidth;
  const H = innerHeight;
  const compact = W < 700;
  const S = Math.max(0.5, Math.min(1.2, Math.min(W / 1250, H / 820) * 1.1));
  const GY = H * (compact ? 0.6 : 0.56);
  const roadTop = H * (compact ? 0.76 : 0.74);
  const roadBot = H * (compact ? 0.87 : 0.88);
  const vanW = 180 * S;
  const vanH = vanW * (118 / 200);
  // wheels run in the near lane
  const wheelY = roadTop + (roadBot - roadTop) * 0.66;
  const VX = W * (compact ? 0.24 : 0.3);
  /** a sign's post stands just past the nose of the parked van */
  const ahead = vanW * 0.5 + (compact ? 22 : 48);
  const gap = compact ? 440 : 660;
  const bw = Math.round(
    Math.max(210, Math.min(compact ? 300 : 360, W - (VX + ahead) - 6)),
  );
  return {
    W,
    H,
    S,
    GY,
    roadTop,
    roadBot,
    vanW,
    vanTop: wheelY - vanH * (113 / 118),
    VX,
    ahead,
    gap,
    bw,
    postH: H * (compact ? 0.1 : 0.12),
  };
}

export default function RoadTrip({
  entries,
  layoutKey,
  toolbar,
}: {
  /** logs to drive past, newest first */
  entries: JournalListItem[];
  /** changes whenever the set of logs changes (filter, data) */
  layoutKey: string;
  /** controls shown over the stage (the kind filter) */
  toolbar?: ReactNode;
}) {
  const { t: copy } = useSiteCopy();
  const box = useRef<HTMLElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const world = useRef<HTMLDivElement>(null);
  const van = useRef<HTMLDivElement>(null);
  const odo = useRef<HTMLSpanElement>(null);
  const marker = useRef<HTMLSpanElement>(null);
  const scene = useRef<ReturnType<typeof createRoadScene> | null>(null);
  /** where along the road the van is drawn (road px) */
  const shown = useRef(0);
  const [dims, setDims] = useState<Dims>(measure);
  const [active, setActive] = useState(-1);
  const activeRef = useRef(-1);

  const months = useMemo(() => entries.map((e) => monthKey(e.date)), [entries]);
  const lay = useMemo(
    () =>
      tripLayout({
        count: entries.length,
        gap: dims.gap,
        start: dims.gap * 0.8,
        tail: Math.max(dims.W * 0.7, dims.gap),
        // out of frame, then a little longer while the night closes in
        exit: dims.W - dims.VX + dims.vanW + dims.H * 0.45,
      }),
    [entries.length, dims.gap, dims.W, dims.VX, dims.vanW, dims.H],
  );
  const boards = useMemo(() => monthSigns(months, lay.stops), [months, lay]);

  // re-measure on resize; a mobile toolbar sliding in/out (small height
  // change) isn't worth rebuilding the scenery for
  useEffect(() => {
    const onResize = () =>
      setDims((d) => {
        const n = measure();
        return n.W !== d.W || Math.abs(n.H - d.H) > 80 ? n : d;
      });
    addEventListener("resize", onResize);
    return () => removeEventListener("resize", onResize);
  }, []);

  /** scroll position (document) where the trip starts */
  const tripTop = useCallback(
    () => (box.current ? box.current.getBoundingClientRect().top + scrollY : 0),
    [],
  );

  /** draw everything for the van at road position v */
  const render = useCallback(
    (v: number, speed: number, now: number) => {
      // past the end of the road the camera stays put and the van drives on
      const cam = Math.min(v, lay.end) - dims.VX;
      const out = Math.max(0, v - lay.end);
      const k = lay.last > lay.end ? out / (lay.last - lay.end) : 0;
      const st = stage.current;
      if (st) {
        st.style.setProperty("--dusk", smooth(0.12, 0.8, k).toFixed(3));
        st.style.setProperty("--outro", smooth(0.55, 0.95, k).toFixed(3));
        st.style.setProperty("--hud", (1 - smooth(0, 0.3, k)).toFixed(3));
        st.classList.toggle("rt-ending", k > 0.6);
      }
      scene.current?.draw(cam);
      if (world.current)
        world.current.style.transform = `translate3d(${-cam}px,0,0)`;
      const vEl = van.current;
      if (vEl) {
        vEl.style.transform = out ? `translate3d(${out}px,0,0)` : "";
        const deg = ((v / ((WHEEL_R / 200) * dims.vanW)) * 180) / Math.PI;
        vEl.querySelectorAll<SVGGElement>(".rt-wheel").forEach((w) => {
          w.querySelector(".rt-spin")?.setAttribute(
            "transform",
            `rotate(${deg.toFixed(1)} ${w.dataset.cx} 96)`,
          );
        });
        const k = Math.min(1, Math.abs(speed) / VAN_SPEED);
        vEl
          .querySelector(".rt-body")
          ?.setAttribute(
            "transform",
            `translate(0 ${(Math.sin(now / 45) * 0.9 * k).toFixed(2)})`,
          );
      }
      const i = nearestStop(v, lay.stops, dims.gap);
      if (i !== activeRef.current) {
        activeRef.current = i;
        setActive(i);
      }
      if (odo.current) {
        // the month of the last sign passed (or the first one ahead)
        let m = 0;
        while (m < lay.stops.length - 1 && lay.stops[m + 1] <= v + 1) m++;
        const km = String(Math.round(v / 40)).padStart(3, "0");
        odo.current.textContent =
          v < (lay.stops[0] ?? 0) * 0.5
            ? `KM ${km} · Titik berangkat`
            : `KM ${km} · ${months[m] ?? ""}`;
      }
      if (marker.current)
        marker.current.style.left = `${Math.min(1, v / lay.end) * 100}%`;
    },
    [dims, lay, months],
  );

  // scenery: rebuilt when the viewport or the length of the road changes
  useLayoutEffect(() => {
    const c = canvas.current;
    if (!c) return;
    scene.current ??= createRoadScene(c);
    scene.current.resize(
      {
        W: dims.W,
        H: dims.H,
        S: dims.S,
        GY: dims.GY,
        roadTop: dims.roadTop,
        roadBot: dims.roadBot,
        travel: lay.end + dims.W,
      },
      Math.min(devicePixelRatio || 1, 1.75),
    );
    shown.current = Math.min(shown.current, lay.last);
    render(shown.current, 0, performance.now());
  }, [dims, lay.end, lay.last, render]);

  // a new filter: back to the start of the road, newest log first
  const firstKey = useRef(layoutKey);
  useLayoutEffect(() => {
    if (layoutKey === firstKey.current) return;
    firstKey.current = layoutKey;
    const top = tripTop();
    if (scrollY > top) scrollTo(0, top);
    shown.current = 0;
    render(0, 0, performance.now());
  }, [layoutKey, tripTop, render]);

  // drive: the van chases the scroll position at a road-going pace
  useEffect(() => {
    let raf = 0,
      last = 0;
    const target = () => {
      const el = box.current;
      if (!el) return 0;
      return driveAt(-el.getBoundingClientRect().top, lay.points);
    };
    const step = (now: number) => {
      const dt = last ? Math.min(0.1, (now - last) / 1000) : 1 / 60;
      last = now;
      const goal = target();
      const cur = shown.current;
      const next = approach(cur, goal, dt, {
        ease: 5,
        maxSpeed: Math.max(VAN_SPEED, Math.abs(goal - cur) * 1.6),
        eps: 0.3,
      });
      shown.current = next;
      const parked = next === goal;
      render(next, parked ? 0 : (next - cur) / dt, now);
      raf = parked ? 0 : requestAnimationFrame(step);
      if (parked) last = 0;
    };
    shown.current = target();
    render(shown.current, 0, performance.now());
    const wake = () => {
      if (!raf) raf = requestAnimationFrame(step);
    };
    addEventListener("scroll", wake, { passive: true });
    return () => {
      removeEventListener("scroll", wake);
      cancelAnimationFrame(raf);
    };
  }, [lay.points, render]);

  // steering keys while the road is on screen: hold → / D / W to drive on,
  // ← / A / S to back up (eased in and out); a tap drives to the next or
  // previous log. ↑ ↓ are left alone: they scroll, which drives anyway.
  useEffect(() => {
    let dir: -1 | 0 | 1 = 0,
      downAt = 0,
      vel = 0,
      s = 0,
      raf = 0,
      last = 0;
    const keyDir = (e: KeyboardEvent) =>
      KEY_FWD.has(e.key) ? 1 : KEY_BACK.has(e.key) ? -1 : 0;
    const onRoad = () => {
      const r = box.current?.getBoundingClientRect();
      return !!r && r.top <= 2 && r.bottom >= innerHeight - 2;
    };
    const stop = () => {
      cancelAnimationFrame(raf);
      raf = 0;
      last = 0;
      vel = 0;
    };
    const tick = (now: number) => {
      const dt = last ? Math.min(0.05, (now - last) / 1000) : 1 / 60;
      last = now;
      // the wheel or scrollbar moved the page meanwhile: carry on from there
      const actual = scrollY - tripTop();
      if (Math.abs(actual - s) > 2) s = actual;
      vel = approach(vel, dir * KEY_SPEED, dt, {
        ease: dir ? 3 : 7,
        maxSpeed: 2600, // how hard it can speed up or brake (px/s²)
        eps: 4,
      });
      s = Math.max(0, Math.min(lay.last, s + vel * dt));
      scrollTo(0, Math.round(tripTop() + s));
      if (!dir && !vel) return stop();
      raf = requestAnimationFrame(tick);
    };
    const onDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target instanceof Element ? e.target : null;
      if (t?.closest("input,textarea,select,[contenteditable]")) return;
      const d = keyDir(e);
      if (!d || !onRoad()) return;
      e.preventDefault();
      if (e.repeat || dir === d) return;
      if (!raf) s = scrollY - tripTop();
      dir = d;
      downAt = performance.now();
      if (!raf) raf = requestAnimationFrame(tick);
    };
    const onUp = (e: KeyboardEvent) => {
      const d = keyDir(e);
      if (!d || d !== dir) return;
      dir = 0;
      if (performance.now() - downAt < TAP_MS) {
        stop();
        const here = scrollY - tripTop();
        scrollTo({
          top: tripTop() + stepStop(here, d, lay),
          behavior: "instant",
        });
      }
    };
    const release = () => {
      dir = 0;
    };
    addEventListener("keydown", onDown);
    addEventListener("keyup", onUp);
    addEventListener("blur", release);
    return () => {
      removeEventListener("keydown", onDown);
      removeEventListener("keyup", onUp);
      removeEventListener("blur", release);
      cancelAnimationFrame(raf);
    };
  }, [lay, tripTop]);

  /** scroll so the van drives to stop i */
  const go = (i: number) => {
    const s = lay.stops[i];
    if (s !== undefined) scrollTo({ top: tripTop() + s, behavior: "instant" });
  };

  const stageVars = {
    height: dims.H,
    "--rt-top": `${dims.roadTop}px`,
    "--rt-post": `${dims.postH}px`,
    "--rt-bw": `${dims.bw}px`,
  } as CSSProperties;

  return (
    <section
      className="rt"
      ref={box}
      style={{ height: lay.last + dims.H }}
      aria-label="Perjalanan log, terbaru dulu"
    >
      <div className="rt-stage" ref={stage} style={stageVars}>
        {/* first in the DOM so Tab goes filter → signs in reading order */}
        <div className="rt-hud">
          {toolbar}
          <span className="rt-hud-r">
            <span className="rt-odo mono" ref={odo} aria-hidden="true" />
            <span className="rt-keys mono" aria-hidden="true">
              Setir <kbd>←</kbd>
              <kbd>→</kbd> atau <kbd>A</kbd>
              <kbd>D</kbd>
            </span>
          </span>
        </div>

        <canvas className="rt-scene" ref={canvas} aria-hidden="true" />

        <div className="rt-world" ref={world}>
          <div aria-hidden="true">
            {boards.map((b) => (
              <span
                key={b.label}
                className="rt-month mono"
                style={{ left: b.x + dims.ahead }}
              >
                <b>{b.label}</b>
              </span>
            ))}
            <span
              className="rt-month rt-end mono"
              style={{ left: lay.end - dims.W * 0.25 }}
            >
              <b>Ujung jalan</b>
              <small>sampai di sini dulu</small>
            </span>
          </div>
          <ol className="rt-stops">
            {entries.map((e, i) => (
              <li
                key={e.id}
                className={i === active ? "rt-stop on" : "rt-stop"}
                style={
                  {
                    left: lay.stops[i] + dims.ahead,
                    "--c": JOURNAL_KIND_COLOR[e.kind],
                  } as CSSProperties
                }
              >
                <span className="rt-post" aria-hidden="true" />
                <Link
                  to={`/journal/${e.slug}`}
                  className="rt-board"
                  onFocus={(ev) => {
                    if (ev.currentTarget.matches(":focus-visible")) go(i);
                  }}
                >
                  <span className="rt-board-top mono">
                    <StopIcon kind={e.kind} />
                    <b>LOG #{logNo(e.id)}</b>
                    <i>{JOURNAL_KIND_LABEL[e.kind]}</i>
                  </span>
                  <h3>{e.title}</h3>
                  <span className="rt-more">
                    <span>
                      <span className="rt-sd mono">{stardate(e.date)}</span>
                      <p>{e.excerpt}</p>
                      <span className="lg-meta">
                        {fmtDate(e.date)} · {e.read_minutes} mnt baca
                        {e.tags.map((t) => (
                          <em key={t}>#{t}</em>
                        ))}
                      </span>
                      <span className="rt-go mono">Baca log →</span>
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ol>
        </div>

        <div
          className="rt-van"
          ref={van}
          style={{
            left: dims.VX - dims.vanW / 2,
            top: dims.vanTop,
            width: dims.vanW,
          }}
          aria-hidden="true"
        >
          <span className="rt-beam" />
          <span className="rt-shadow" />
          <VanSide />
        </div>

        <div className="rt-map" aria-hidden="true">
          <span className="rt-map-line" />
          {lay.stops.map((s, i) => (
            <button
              key={entries[i].id}
              type="button"
              tabIndex={-1}
              className={i === active ? "on" : ""}
              style={
                {
                  left: `${(s / lay.end) * 100}%`,
                  "--c": JOURNAL_KIND_COLOR[entries[i].kind],
                } as CSSProperties
              }
              title={entries[i].title}
              onClick={() => go(i)}
            />
          ))}
          <span className="rt-map-van" ref={marker} />
        </div>

        {/* the van has driven on into the night */}
        <div className="rt-dusk" aria-hidden="true" />
        <div className="rt-outro">
          <span className="mono">
            Ujung jalan · {entries.length} log dilewati
          </span>
          <h3>{copy("journal.end_title")}</h3>
          <p>{copy("journal.end_text")}</p>
          <button
            type="button"
            onClick={() => scrollTo({ top: tripTop(), behavior: "instant" })}
          >
            ↺ Kembali ke titik berangkat
          </button>
        </div>
      </div>
    </section>
  );
}
