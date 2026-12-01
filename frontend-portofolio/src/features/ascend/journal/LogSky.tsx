/**
 * Living night sky behind the journal list, continuing the camp hero above:
 * slow aurora curtains, parallax star layers, soft nebula haze, the odd
 * meteor, fireflies drifting up, and a pine treeline that rises into view as
 * you reach the end of the list. One viewport-sized canvas, sticky inside the
 * list body, so its cost doesn't grow with the page length.
 */
import { useEffect, useRef } from "react";
import { TAU, prefersReducedMotion } from "../engine/math";
import { drawMeteors, spawnMeteor, type Meteor } from "./meteor";
import { veilCovering } from "../worldVeil";

type Star = {
  x: number;
  y: number;
  r: number;
  p: number;
  z: number;
  c: string;
};
type Fly = { x: number; y: number; p: number; s: number };
type Tree = { x: number; h: number; w: number; far: boolean };

const TINTS = [
  "#ffffff",
  "#ffffff",
  "#dfe8ff",
  "#cad8ff",
  "#fff1d8",
  "#ffd9b0",
];
const rnd = (a: number, b: number) => a + Math.random() * (b - a);

export default function LogSky({
  /** aurora strength: lower behind long-form text (journal entries) */
  aurora: auroraK = 1,
  /** the pines rising at the end of the page (off when the road trip
   *  already draws its own landscape) */
  treeline: showTrees = true,
}: {
  aurora?: number;
  treeline?: boolean;
}) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const cvRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const wrap = wrapRef.current!;
    const cv = cvRef.current!;
    const x = cv.getContext("2d")!;
    const still = prefersReducedMotion();
    let W = 0,
      H = 0,
      raf = 0,
      visible = false;
    let stars: Star[] = [],
      flies: Fly[] = [],
      trees: Tree[] = [];
    const meteors: Meteor[] = [];
    let nextMeteor = 3;

    const fit = () => {
      const d = Math.min(devicePixelRatio || 1, 2);
      W = cv.clientWidth;
      H = cv.clientHeight;
      cv.width = Math.round(W * d);
      cv.height = Math.round(H * d);
      x.setTransform(d, 0, 0, d, 0, 0);
      stars = Array.from({ length: Math.round((W * H) / 2200) }, () => {
        const z = Math.random();
        return {
          x: Math.random() * W,
          y: Math.random() * H * 3,
          r: z > 0.93 ? rnd(1.2, 1.8) : rnd(0.3, 1),
          p: rnd(0, TAU),
          z,
          c: TINTS[Math.floor(Math.random() * TINTS.length)],
        };
      });
      flies = Array.from({ length: W < 700 ? 10 : 18 }, () => ({
        x: Math.random() * W,
        y: Math.random(),
        p: rnd(0, TAU),
        s: rnd(0.5, 1),
      }));
      trees = [];
      for (const far of [true, false])
        for (let tx = -20; tx < W + 20; tx += far ? rnd(14, 26) : rnd(22, 44))
          trees.push({
            x: tx,
            h: far ? rnd(50, 95) : rnd(80, 160),
            w: far ? rnd(16, 24) : rnd(26, 40),
            far,
          });
    };

    /** scroll progress through the list body (0 top … 1 end) and px scrolled
     *  into it — one layout read per frame */
    const scrollState = () => {
      const r = wrap.getBoundingClientRect();
      const span = Math.max(1, r.height - innerHeight);
      return {
        p: Math.max(0, Math.min(1, -r.top / span)),
        scroll: Math.max(0, -r.top),
      };
    };

    const aurora = (t: number, p: number) => {
      const a = 0.55 * (1 - p * 0.6) * auroraK;
      if (a < 0.02) return;
      x.save();
      x.globalCompositeOperation = "lighter";
      const ribbons = [
        { y: H * 0.2, amp: 46, col: "90,255,170", ph: 0, h: 150 },
        { y: H * 0.27, amp: 34, col: "120,200,255", ph: 2.1, h: 110 },
        { y: H * 0.16, amp: 28, col: "190,130,255", ph: 4.2, h: 90 },
      ];
      const step = 5;
      for (const rb of ribbons) {
        const g = x.createLinearGradient(0, 0, 0, 1);
        g.addColorStop(0, `rgba(${rb.col},1)`);
        g.addColorStop(0.25, `rgba(${rb.col},.45)`);
        g.addColorStop(1, `rgba(${rb.col},0)`);
        x.fillStyle = g;
        for (let cx = 0; cx < W; cx += step) {
          const yy =
            rb.y +
            Math.sin(cx * 0.0035 + t * 0.12 + rb.ph) * rb.amp +
            Math.sin(cx * 0.011 - t * 0.21 + rb.ph) * rb.amp * 0.35;
          // vertical rays that shimmer along the curtain
          const ray =
            0.35 +
            0.65 *
              Math.sin(cx * 0.045 + t * 0.6 + rb.ph) ** 2 *
              (0.6 + 0.4 * Math.sin(cx * 0.013 - t * 0.35));
          const edge = Math.min(1, cx / (W * 0.15), (W - cx) / (W * 0.15));
          const hh = rb.h * (0.75 + 0.35 * Math.sin(cx * 0.006 + t * 0.18));
          x.globalAlpha = a * ray * Math.max(0, edge) * 0.32;
          x.save();
          x.translate(cx, yy);
          x.scale(1, -hh);
          x.fillRect(0, 0, step + 0.5, 1);
          x.restore();
          // faint downward glow below the curtain edge
          x.globalAlpha = a * ray * Math.max(0, edge) * 0.08;
          x.save();
          x.translate(cx, yy);
          x.scale(1, hh * 0.35);
          x.fillRect(0, 0, step + 0.5, 1);
          x.restore();
        }
      }
      x.restore();
    };

    const nebula = (scroll: number) => {
      x.save();
      x.globalCompositeOperation = "lighter";
      for (const [nx, ny, r, col, a] of [
        [0.18, 0.55, 0.45, "120,90,220", 0.07],
        [0.82, 0.4, 0.5, "60,150,170", 0.06],
        [0.55, 0.85, 0.4, "200,110,160", 0.045],
      ] as const) {
        const cx = nx * W,
          cy =
            ((((ny * H - scroll * 0.08) % (H * 1.4)) + H * 1.4) % (H * 1.4)) -
            H * 0.2;
        const R = r * Math.max(W, H);
        const g = x.createRadialGradient(cx, cy, 0, cx, cy, R);
        g.addColorStop(0, `rgba(${col},${a})`);
        g.addColorStop(1, `rgba(${col},0)`);
        x.fillStyle = g;
        x.fillRect(cx - R, cy - R, R * 2, R * 2);
      }
      x.restore();
    };

    const drawStars = (t: number, scroll: number) => {
      const span = H * 3;
      for (const s of stars) {
        const yy = (((s.y - scroll * (0.05 + s.z * 0.2)) % span) + span) % span;
        if (yy > H) continue;
        const tw = still
          ? 0.75
          : 0.45 + 0.55 * Math.sin(t * (0.8 + s.z) + s.p) ** 2;
        x.globalAlpha = tw * (0.35 + 0.65 * s.z);
        x.fillStyle = s.c;
        x.beginPath();
        x.arc(s.x, yy, s.r, 0, TAU);
        x.fill();
        if (s.r > 1.4) {
          x.globalAlpha *= 0.2;
          x.beginPath();
          x.arc(s.x, yy, s.r * 2.8, 0, TAU);
          x.fill();
        }
      }
      x.globalAlpha = 1;
    };

    const fireflies = (t: number, p: number) => {
      for (const f of flies) {
        // drift upward slowly, wrapping, weaving side to side
        const k = (f.y + (still ? 0 : t * 0.012 * f.s)) % 1;
        const fy = H * (1.02 - k * 0.6);
        const fx = f.x + Math.sin(t * 0.5 * f.s + f.p) * 28;
        const blink = still ? 0.7 : Math.max(0, Math.sin(t * 1.6 * f.s + f.p));
        const a = blink * Math.min(1, k * 5, (1 - k) * 3) * (0.45 + 0.55 * p);
        if (a < 0.02) continue;
        const g = x.createRadialGradient(fx, fy, 0, fx, fy, 10);
        g.addColorStop(0, `rgba(220,255,140,${0.85 * a})`);
        g.addColorStop(1, "rgba(220,255,140,0)");
        x.fillStyle = g;
        x.fillRect(fx - 10, fy - 10, 20, 20);
      }
    };

    const treeline = (t: number, p: number) => {
      const rise = Math.max(0, (p - 0.55) / 0.45);
      if (rise <= 0) return;
      const e = rise * rise * (3 - 2 * rise);
      const base = H + 10 - e * 40;
      // low moonlit mist behind the trees
      const mg = x.createLinearGradient(0, base - 200, 0, H);
      mg.addColorStop(0, "rgba(120,150,200,0)");
      mg.addColorStop(1, `rgba(120,150,200,${0.12 * e})`);
      x.fillStyle = mg;
      x.fillRect(0, base - 200, W, H - base + 200);
      for (const tr of trees) {
        const sway = still
          ? 0
          : Math.sin(t * 0.6 + tr.x * 0.02) * (tr.far ? 0.6 : 1.2);
        const hh = tr.h * e * (tr.far ? 0.8 : 1);
        const by = tr.far ? base - 14 * e : base;
        x.fillStyle = tr.far ? "rgba(16,26,40,.92)" : "#060a10";
        x.beginPath();
        // stacked tiers of a pine
        const tiers = 4;
        for (let i = 0; i < tiers; i++) {
          const ty = by - (hh * i) / tiers;
          const w = tr.w * (1 - i / (tiers + 0.6));
          x.moveTo(tr.x - w / 2, ty);
          x.lineTo(tr.x + sway * (i + 1) * 0.5, ty - hh / tiers - hh * 0.18);
          x.lineTo(tr.x + w / 2, ty);
        }
        x.fill();
      }
      // ground
      x.fillStyle = "#05080d";
      x.fillRect(0, base - 2, W, H - base + 4);
    };

    const frame = (now: number) => {
      if (!W || !H) return; // not laid out yet
      const t = now / 1000;
      const { p, scroll } = scrollState();
      x.clearRect(0, 0, W, H);
      nebula(scroll);
      drawStars(t, scroll);
      aurora(t, p);
      drawMeteors(x, meteors, t);
      fireflies(t, p);
      if (showTrees) treeline(t, p);
      if (!still) {
        if (t > nextMeteor) {
          meteors.push(
            spawnMeteor(
              rnd(W * 0.15, W * 0.9),
              rnd(0, H * 0.35),
              t,
              1.1,
              rnd(0.5, 1),
            ),
          );
          nextMeteor = t + rnd(4, 9);
        }
      }
    };
    /** schedule the next frame first, so a failing layer can't stop the loop */
    const tick = (now: number) => {
      if (visible) raf = requestAnimationFrame(tick);
      if (!veilCovering()) frame(now); // nothing to animate under the veil
    };

    fit();
    const ro = new ResizeObserver(() => {
      fit();
      frame(performance.now());
    });
    ro.observe(cv);
    const io = new IntersectionObserver(([e]) => {
      const was = visible;
      visible = e.isIntersecting;
      if (visible && !was && !still) {
        cancelAnimationFrame(raf); // never run two loops
        raf = requestAnimationFrame(tick);
      }
    });
    io.observe(wrap);
    const onScroll = () => still && frame(performance.now());
    addEventListener("scroll", onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      removeEventListener("scroll", onScroll);
    };
  }, [auroraK, showTrees]);

  return (
    <div className="lg-sky" ref={wrapRef} aria-hidden="true">
      <canvas ref={cvRef} />
    </div>
  );
}
