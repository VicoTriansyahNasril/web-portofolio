/**
 * The journal list as a road trip: a winding lane runs down the timeline
 * through every log (each a stop, marked by its kind), and a little van
 * drives along it as you scroll: the same van that broke camp in the hero.
 */
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import type { JournalKind } from "@/features/journal/types";
import { prefersReducedMotion } from "../engine/math";
import { approach } from "./approach";
import { roadPath, vanAngle, type Pt } from "./roadPath";

/** the little van's top speed along the road (px/s): about a screen a second */
const VAN_SPEED = 750;

/** stop markers: tent (note), signpost (lesson), wrench (behind the build), flag (release) */
const ICON: Record<JournalKind, string> = {
  catatan: "M2.5 13.5 8 3l5.5 10.5zM8 3v10.5M6.2 13.5 8 9.6l1.8 3.9",
  pelajaran:
    "M8 1.8v12.4M8 3.6h4.6l1.6 1.7-1.6 1.7H8M8 8.2H3.4L1.8 9.9l1.6 1.7H8M5.6 14.2h4.8",
  "behind-the-build":
    "M10.6 2.4a3.1 3.1 0 0 0-3.9 3.9L2.4 10.6a1.5 1.5 0 0 0 2.1 2.1l4.3-4.3a3.1 3.1 0 0 0 3.9-3.9l-1.9 1.9-1.7-.4-.4-1.7z",
  rilis: "M3.4 14.4V1.8M3.4 2.4h8.4l-1.9 2.7 1.9 2.7H3.4",
};

export function StopIcon({ kind }: { kind: JournalKind }) {
  return (
    <span className="lg-stop">
      <svg viewBox="0 0 16 16" aria-hidden="true">
        <path d={ICON[kind]} />
      </svg>
    </span>
  );
}

/** the camper seen from above, nose down: cream cab, rose body, loaded rack */
function VanTop() {
  return (
    <svg viewBox="0 0 24 44" aria-hidden="true">
      <rect x="1.5" y="1.5" width="21" height="41" rx="7" fill="#d99a8c" />
      <rect x="1.5" y="27" width="21" height="15.5" rx="7" fill="#efe7d6" />
      <path d="M4 33.5h16l-1.4 4.2H5.4z" fill="#2a3140" />
      <rect
        x="5"
        y="6"
        width="14"
        height="18"
        rx="2"
        fill="none"
        stroke="#2b2420"
        strokeWidth="1.2"
      />
      <path
        d="M5 10.5h14M5 15h14M5 19.5h14"
        stroke="#2b2420"
        strokeWidth=".7"
      />
      <rect x="6.5" y="7.5" width="5" height="9" rx="1.5" fill="#c4622d" />
      <rect x="12.5" y="9" width="5" height="6" rx="1.2" fill="#35607e" />
      <rect x="7" y="17.5" width="10" height="5" rx="1.4" fill="#3c4a36" />
      <circle cx="5.5" cy="41" r="1.3" fill="#fff4d6" />
      <circle cx="18.5" cy="41" r="1.3" fill="#fff4d6" />
    </svg>
  );
}

/** offset of an element from an ancestor, ignoring transforms (rows animate in) */
function offsetIn(el: HTMLElement, root: HTMLElement) {
  let x = 0,
    y = 0;
  let n: HTMLElement | null = el;
  while (n && n !== root) {
    x += n.offsetLeft;
    y += n.offsetTop;
    n = n.offsetParent as HTMLElement | null;
  }
  return { x, y };
}

export default function RoadRoute({
  children,
  layoutKey,
}: {
  children: ReactNode;
  /** changes whenever the set of rows changes (filter, data) */
  layoutKey: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const probe = useRef<SVGPathElement>(null);
  const trail = useRef<SVGPathElement>(null);
  const van = useRef<HTMLDivElement>(null);
  /** how far along the road the van is drawn (px); -1 until first placed */
  const shown = useRef(-1);
  const [geo, setGeo] = useState<{ d: string; h: number; start: Pt } | null>(
    null,
  );

  // lay the road through the stop markers; again whenever the list reflows
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => {
      const stops = [...el.querySelectorAll<HTMLElement>(".lg-stop")].map(
        (s) => {
          const o = offsetIn(s, el);
          return { x: o.x + s.offsetWidth / 2, y: o.y + s.offsetHeight / 2 };
        },
      );
      if (!stops.length) return setGeo(null);
      const amp = el.offsetWidth < 700 ? 7 : 20;
      setGeo({
        d: roadPath(stops, el.offsetHeight, amp),
        h: el.offsetHeight,
        start: stops[0],
      });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [layoutKey]);

  // drive the van to where the reader is (a line ~45% down the viewport),
  // at a steady pace: a fast scroll doesn't make it jump, it drives there
  useLayoutEffect(() => {
    const el = box.current,
      path = probe.current,
      v = van.current;
    if (!geo || !el || !path || !v) return;
    const total = path.getTotalLength();
    const still = prefersReducedMotion();
    let raf = 0,
      last = 0;
    /** road length under a given height (the road only runs downwards) */
    const lengthAt = (y: number) => {
      let lo = 0,
        hi = total;
      for (let i = 0; i < 22; i++) {
        const mid = (lo + hi) / 2;
        if (path.getPointAtLength(mid).y < y) lo = mid;
        else hi = mid;
      }
      return Math.max(0, Math.min(total, lo));
    };
    const target = () =>
      lengthAt(
        still
          ? geo.start.y
          : innerHeight * 0.45 - el.getBoundingClientRect().top,
      );
    const draw = (L: number) => {
      const p = path.getPointAtLength(L);
      const q = path.getPointAtLength(Math.min(total, L + 3));
      const a = L >= total - 3 ? 0 : vanAngle(p, q);
      v.style.transform = `translate(${p.x}px, ${p.y}px) rotate(${a}deg)`;
      trail.current?.style.setProperty("stroke-dasharray", `${L} ${total}`);
    };
    const step = (now: number) => {
      const dt = last ? Math.min(0.1, (now - last) / 1000) : 1 / 60;
      last = now;
      const goal = target();
      shown.current = approach(shown.current, goal, dt, {
        ease: 7,
        maxSpeed: VAN_SPEED,
        eps: 0.5,
      });
      draw(shown.current);
      raf = shown.current === goal ? 0 : requestAnimationFrame(step);
      if (!raf) last = 0;
    };
    // first placement (and after a reflow) lands straight on the reader
    shown.current =
      shown.current < 0 ? target() : Math.min(shown.current, total);
    draw(shown.current);
    if (still) return;
    const wake = () => {
      if (!raf) raf = requestAnimationFrame(step);
    };
    wake();
    addEventListener("scroll", wake, { passive: true });
    addEventListener("resize", wake);
    return () => {
      removeEventListener("scroll", wake);
      removeEventListener("resize", wake);
      cancelAnimationFrame(raf);
    };
  }, [geo]);

  return (
    <div className="lg-route" ref={box}>
      {geo && (
        <>
          <svg className="lg-road" height={geo.h} aria-hidden="true">
            <path className="edge" d={geo.d} />
            <path className="asphalt" d={geo.d} />
            <path className="lane" d={geo.d} />
            <path className="trail" d={geo.d} ref={trail} />
            <path className="probe" d={geo.d} ref={probe} />
          </svg>
          <span
            className="lg-depart mono"
            style={{ left: geo.start.x, top: 0 }}
            aria-hidden="true"
          >
            Titik berangkat
          </span>
          <div className="lg-van" ref={van} aria-hidden="true">
            <VanTop />
          </div>
        </>
      )}
      {children}
    </div>
  );
}
