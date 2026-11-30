/**
 * Night-meadow camp scene for the journal: starry sky with a sunset band behind
 * the mountains, golden grass with fireflies, the moon, shooting stars and the
 * odd bright fireball; night slowly turns to dawn and back.
 * Three stacked layers: 2D back (sky, meadow, far grass) → 3D props (van and
 * the traveller on its roof; see campStage3d.ts, loaded lazily so the 2D
 * scene paints first) → 2D front (near grass, fireflies, grade).
 * If WebGL or the model fail, a hand-drawn 2D van stands in.
 * Click the sky to send a meteor across it. Animation pauses off screen.
 */
import { useEffect, useRef } from "react";
import { TAU, prefersReducedMotion } from "../engine/math";
import type { CampStage3D } from "./campStage3d";
import { drawMeteors, spawnMeteor, type Meteor } from "./meteor";
import { veilCovering } from "../worldVeil";
import { approach } from "./approach";

/** top speed of the departure (share of the whole per second): breaking
 *  camp and driving off never takes less than ~3 s, however fast the scroll */
const DEP_SPEED = 0.32;
import { buildRange, drawRange, meadowTexture, type Range } from "./terrain";

type RGB = [number, number, number];
const hex = (h: string): RGB => [
  parseInt(h.slice(1, 3), 16),
  parseInt(h.slice(3, 5), 16),
  parseInt(h.slice(5, 7), 16),
];
const mix = (a: string, b: string, k: number, alpha = 1) => {
  const A = hex(a),
    B = hex(b);
  const c = A.map((v, i) => Math.round(v + (B[i] - v) * k));
  return `rgba(${c[0]},${c[1]},${c[2]},${alpha})`;
};
/** mix two hex colours, returning hex (for nesting inside mix) */
const mix2 = (a: string, b: string, k: number) => {
  const A = hex(a),
    B = hex(b);
  return (
    "#" +
    A.map((v, i) =>
      Math.round(v + (B[i] - v) * k)
        .toString(16)
        .padStart(2, "0"),
    ).join("")
  );
};
const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const smooth = (e0: number, e1: number, v: number) => {
  const t = Math.max(0, Math.min(1, (v - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};

type Blade = {
  x: number;
  k: number;
  lean: number;
  p: number;
  h: number;
  /** 0..1 pick between the grass greens */
  c: number;
  /** palette bucket derived from c */
  bi: number;
  /** wildflower on the tip: 0 none, else palette index */
  f: number;
};
type Fly = { x: number; y: number; p: number; s: number };
type Star = { x: number; y: number; r: number; p: number; tint: string };
type Puff = { ox: number; oy: number; r: number };
type Cloud = {
  x: number;
  y: number;
  w: number;
  h: number;
  v: number;
  puffs: Puff[];
  /** where its shadow falls on the meadow (0 horizon … 1 bottom) */
  gk: number;
  /** painted lazily (one per idle slot) so mounting stays light */
  img: CloudImg | null;
};
type CloudImg = {
  night: HTMLCanvasElement;
  gold: HTMLCanvasElement;
  day: HTMLCanvasElement;
  /** offset of the cloud's anchor inside the image, and its draw size */
  ox: number;
  oy: number;
  w: number;
  h: number;
};

/**
 * Paints one cumulus three times (moonlit, golden hour, daylight): many
 * overlapping puffs, a shaded blue-grey underside, sunlit tops towards the
 * upper left (where the sun is), a soft flat base, blurred so no puff edges
 * show.
 */
function paintCloud(w: number, puffs: Puff[], d: number): CloudImg {
  const pad = w * 0.35;
  const W = w + pad * 2,
    H = w * 0.55 + pad;
  const ox = W / 2,
    oy = H * 0.68;
  // extra small puffs to break up the outline
  const all: Puff[] = [...puffs];
  for (const p of puffs)
    for (let i = 0; i < 4; i++)
      all.push({
        ox: p.ox + (Math.random() - 0.5) * p.r * 1.6,
        oy: p.oy + (Math.random() - 0.7) * p.r * 1.1,
        r: p.r * rnd(0.35, 0.65),
      });
  const make = (shade: string, lit: string, rim: string) => {
    const c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(W * d));
    c.height = Math.max(1, Math.round(H * d));
    const x = c.getContext("2d")!;
    x.scale(d, d);
    const puff = (
      px: number,
      py: number,
      r: number,
      col: string,
      a: number,
    ) => {
      const g = x.createRadialGradient(px, py, 0, px, py, r);
      g.addColorStop(0, `rgba(${col},${a})`);
      g.addColorStop(0.6, `rgba(${col},${a * 0.85})`);
      g.addColorStop(1, `rgba(${col},0)`);
      x.fillStyle = g;
      x.beginPath();
      x.arc(px, py, r, 0, TAU);
      x.fill();
    };
    x.filter = `blur(${Math.max(1.5, w * 0.012)}px)`;
    for (const p of all)
      puff(ox + p.ox, oy + p.oy + p.r * 0.15, p.r, shade, 0.9);
    for (const p of all)
      puff(
        ox + p.ox - p.r * 0.12,
        oy + p.oy - p.r * 0.2,
        p.r * 0.78,
        lit,
        0.85,
      );
    for (const p of all)
      if (p.oy < -p.r * 0.3)
        puff(
          ox + p.ox - p.r * 0.2,
          oy + p.oy - p.r * 0.35,
          p.r * 0.45,
          rim,
          0.5,
        );
    x.filter = "none";
    // soft flat base
    x.globalCompositeOperation = "destination-out";
    const b = x.createLinearGradient(0, oy + w * 0.02, 0, oy + w * 0.12);
    b.addColorStop(0, "rgba(0,0,0,0)");
    b.addColorStop(1, "rgba(0,0,0,1)");
    x.fillStyle = b;
    x.fillRect(0, oy, W, H - oy);
    return c;
  };
  return {
    night: make("38,44,82", "70,80,124", "110,118,160"),
    gold: make("120,90,120", "255,186,140", "255,226,190"),
    day: make("160,174,198", "246,246,242", "255,255,255"),
    ox,
    oy,
    w: W,
    h: H,
  };
}

/** star colours by spectral class (mostly white, some blue, some warm) */
const STAR_TINTS = [
  "#ffffff",
  "#ffffff",
  "#dfe8ff",
  "#cad8ff",
  "#fff1d8",
  "#ffd9b0",
];
/** wildflower colours */
const FLOWERS = ["", "#f4f1e6", "#f5d65a", "#c9a7f0", "#f2a7b8"];

/** 0 at night and full day, 1 in the middle of the transition (golden hour) */
const golden = (dl: number) => 4 * dl * (1 - dl);

/** night (0) → dawn (1) → night, ~48 s loop */
const CYCLE = 48;
function dawnLevel(t: number) {
  const c = t % CYCLE;
  return smooth(22, 30, c) * (1 - smooth(40, 47, c));
}

/**
 * The Milky Way, painted once per resize onto its own canvas: a diagonal band
 * of soft coloured haze, dense faint stars and dark dust lanes.
 */
function milkyWay(W: number, GY: number, d: number) {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(W * d));
  c.height = Math.max(1, Math.round(GY * d));
  const x = c.getContext("2d")!;
  x.scale(d, d);
  // band from lower-left to upper-right
  const x0 = W * 0.05,
    y0 = GY * 1.05,
    x1 = W * 0.95,
    y1 = -GY * 0.15;
  const len = Math.hypot(x1 - x0, y1 - y0);
  const ang = Math.atan2(y1 - y0, x1 - x0);
  const bw = Math.max(90, GY * 0.22);
  x.save();
  x.translate(x0, y0);
  x.rotate(ang);
  // haze: overlapping soft blobs, warmer towards the core (left-centre)
  for (let i = 0; i < 70; i++) {
    const u = Math.random();
    const px = u * len,
      py = (Math.random() - 0.5) * bw * (0.6 + Math.random() * 0.7);
    const r = bw * rnd(0.35, 0.9);
    const core = Math.exp(-((u - 0.38) ** 2) / 0.05);
    const col =
      core > 0.5
        ? "255,226,196"
        : Math.random() < 0.5
          ? "190,200,255"
          : "214,196,255";
    const g = x.createRadialGradient(px, py, 0, px, py, r);
    g.addColorStop(0, `rgba(${col},${0.05 + 0.06 * core})`);
    g.addColorStop(1, `rgba(${col},0)`);
    x.fillStyle = g;
    x.fillRect(px - r, py - r, r * 2, r * 2);
  }
  // dense faint stars inside the band
  for (let i = 0; i < Math.round(len * 1.6); i++) {
    const px = Math.random() * len;
    const py =
      (Math.random() + Math.random() + Math.random() - 1.5) * bw * 0.55;
    x.fillStyle = `rgba(255,255,255,${rnd(0.15, 0.6)})`;
    x.fillRect(px, py, rnd(0.4, 1), rnd(0.4, 1));
  }
  // dust lanes cutting through the middle
  x.globalCompositeOperation = "destination-out";
  for (let i = 0; i < 26; i++) {
    const px = rnd(0.1, 0.9) * len,
      py = (Math.random() - 0.5) * bw * 0.25;
    const r = bw * rnd(0.12, 0.3);
    const g = x.createRadialGradient(px, py, 0, px, py, r);
    g.addColorStop(0, "rgba(0,0,0,.55)");
    g.addColorStop(1, "rgba(0,0,0,0)");
    x.fillStyle = g;
    x.save();
    x.translate(px, py);
    x.scale(2.2, 0.7);
    x.translate(-px, -py);
    x.fillRect(px - r, py - r, r * 2, r * 2);
    x.restore();
  }
  x.restore();
  // fade towards the horizon glow
  x.globalCompositeOperation = "destination-out";
  const f = x.createLinearGradient(0, GY * 0.55, 0, GY);
  f.addColorStop(0, "rgba(0,0,0,0)");
  f.addColorStop(1, "rgba(0,0,0,1)");
  x.fillStyle = f;
  x.fillRect(0, 0, W, GY);
  return c;
}

/**
 * Soft light and shade across the meadow (uneven ground, thicker and thinner
 * grass), flattened by perspective: small and dense near the horizon.
 */
function meadowPatches(W: number, MH: number, d: number) {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(W * d * 0.5));
  c.height = Math.max(1, Math.round(MH * d * 0.5));
  const x = c.getContext("2d")!;
  x.scale(d * 0.5, d * 0.5);
  for (let i = 0; i < 46; i++) {
    const k = Math.random();
    const y = k * k * MH;
    const rx = (60 + 260 * k) * rnd(0.6, 1.4);
    const px = Math.random() * W;
    const light = Math.random() < 0.5;
    x.save();
    x.translate(px, y);
    x.scale(1, 0.12 + 0.2 * k);
    const g = x.createRadialGradient(0, 0, 0, 0, 0, rx);
    g.addColorStop(0, light ? "rgba(230,240,150,.22)" : "rgba(10,30,10,.3)");
    g.addColorStop(1, light ? "rgba(230,240,150,0)" : "rgba(10,30,10,0)");
    x.fillStyle = g;
    x.beginPath();
    x.arc(0, 0, rx, 0, TAU);
    x.fill();
    x.restore();
  }
  return c;
}

/** run when the browser is idle (falls back to a short timeout) */
const idle = (fn: () => void) =>
  "requestIdleCallback" in window
    ? requestIdleCallback(fn, { timeout: 500 })
    : setTimeout(fn, 60);

/** a soft round sprite (radial gradient), painted once and reused per frame */
function radialSprite(stops: [number, string][], size = 64) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const x = c.getContext("2d")!;
  const r = size / 2;
  const g = x.createRadialGradient(r, r, 0, r, r, r);
  for (const [k, col] of stops) g.addColorStop(k, col);
  x.fillStyle = g;
  x.fillRect(0, 0, size, size);
  return c;
}

/* grass palettes as numbers (bucketed by blade.c) — no string work per blade */
const GRASS_NIGHT = ["#1f4027", "#2b5233", "#3b5a2c"].map(hex);
const GRASS_DAY = ["#6fae3e", "#8cc152", "#c0c560"].map(hex);
const WARM_HEAD = hex("#d9d79a"); // headlight-lit
const WARM_HORIZON = hex("#c98a4a"); // sunset rim on the far grass
const HI_GREEN = hex("#b9dc6a"),
  HI_DRY = hex("#e2e08a"),
  HI_GOLD = hex("#ffd88a");
const rgb = (r: number, g: number, b: number) =>
  `rgb(${r | 0},${g | 0},${b | 0})`;

export default function CampScene({
  compact = false,
  className,
  departure,
  onDeparture,
}: {
  compact?: boolean;
  className?: string;
  /** scroll-driven departure, 0 (camped) … 1 (the van has driven off) */
  departure?: () => number;
  /** the departure as actually drawn this frame (it trails the scroll) */
  onDeparture?: (shown: number) => void;
}) {
  const backRef = useRef<HTMLCanvasElement>(null);
  const departureRef = useRef(departure);
  departureRef.current = departure;
  const onDepartureRef = useRef(onDeparture);
  onDepartureRef.current = onDeparture;
  /** host for the shared 3D stage's canvas */
  const glRef = useRef<HTMLDivElement>(null);
  const frontRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const cv = backRef.current!;
    const fv = frontRef.current!;
    const bx = cv.getContext("2d")!;
    const fx = fv.getContext("2d")!;
    let x = bx; // the 2D layer currently being drawn
    let stage: CampStage3D | null = null;
    let stageFailed = false,
      disposed = false;
    const still = prefersReducedMotion();
    // three.js is heavy: load it after the 2D scene is up. The stage itself
    // is shared for the session (usually already created during the world
    // transition) — we just attach its canvas here.
    import("./campStage3d")
      .then(({ acquireCampStage, campStageLoaded }) => {
        if (disposed) return;
        stage = acquireCampStage();
        glRef.current!.appendChild(stage.canvas);
        if (W) stage.place(layout3d());
        // reduced motion draws a single frame, so redraw once the model is in
        return campStageLoaded().then(() => {
          if (still && !disposed) frame(performance.now());
        });
      })
      .catch(() => {
        stageFailed = true; // no WebGL / chunk failed: the 2D van stands in
      });
    let W = 0,
      H = 0,
      GY = 0, // where the mountains meet the meadow
      S = 1,
      raf = 0;
    let stars: Star[] = [],
      blades: Blade[] = [],
      flies: Fly[] = [];
    let clouds: Cloud[] = [];
    let milky: HTMLCanvasElement | null = null;
    /** soft sun/shade patches on the meadow, painted once per resize */
    let patches: HTMLCanvasElement | null = null;
    /** far range, wooded mid hills, near foothills; and the meadow's texture */
    let ranges: Range[] = [];
    let meadowTex: HTMLCanvasElement | null = null;
    // dev only: ?dl=0..1 freezes the light level to inspect day/dusk
    const devDl = import.meta.env.DEV
      ? new URLSearchParams(location.search).get("dl")
      : null;
    const meteors: Meteor[] = [];
    const flySprite = radialSprite([
      [0, "rgba(255,226,120,1)"],
      [1, "rgba(255,226,120,0)"],
    ]);
    const shadowSprite = radialSprite([
      [0, "rgba(40,70,60,1)"],
      [0.6, "rgba(40,70,60,.57)"],
      [1, "rgba(40,70,60,0)"],
    ]);
    const sunGlowSprite = radialSprite(
      [
        [0, "rgba(255,190,110,0)"], // keep the sun disc white-hot
        [0.03, "rgba(255,190,110,1)"],
        [0.5, "rgba(255,200,130,.27)"],
        [1, "rgba(255,200,130,0)"],
      ],
      256,
    );
    let vignette: HTMLCanvasElement | null = null;
    let nextStreak = 1.5,
      nextComet = 6;

    const VX = () => W * (compact ? 0.72 : W < 700 ? 0.6 : 0.53);
    const narrow = () => W < 700;
    const VB = () => H * (compact ? 0.84 : narrow() ? 0.6 : 0.83);
    // on-screen RV length: tied to the strip height on the entry page and
    // to the width on phones, so it never shrinks into the grass
    const rvPx = () =>
      compact ? Math.min(W * 0.34, H * 0.7) : narrow() ? W * 0.66 : 400 * S;
    const layout3d = () => ({
      W,
      H,
      rvX: VX(),
      rvY: VB(),
      rvPx: rvPx(),
      horizonY: GY,
    });
    /** true unless the 3D stage failed (while it loads, nothing stands in) */
    const has3d = () => !stageFailed && !stage?.failed;
    /** departure progress for this frame (0 camped … 1 gone), chasing the
     *  scroll position at a capped pace; and when it was last stepped */
    let dep = 0,
      depT = 0;
    /** where the van's wheels meet the grass now (it moves as it drives off) */
    const vanY = () => {
      const g = has3d() ? stage?.vanGroundY() : null;
      return g == null ? VB() : Math.max(GY + 1, Math.min(H, g));
    };
    /** headlight glow on the grass stays with the camp until the van pulls away */
    const lampsHere = () => 1 - smooth(0.38, 0.55, dep);

    const fit = () => {
      const r = cv.getBoundingClientRect();
      const d = Math.min(devicePixelRatio || 1, 2);
      W = r.width;
      H = r.height;
      for (const c of [cv, fv]) {
        c.width = Math.round(W * d);
        c.height = Math.round(H * d);
      }
      bx.setTransform(d, 0, 0, d, 0, 0);
      fx.setTransform(d, 0, 0, d, 0, 0);
      GY = H * (compact ? 0.62 : W < 700 ? 0.5 : 0.72);
      S = Math.max(0.5, Math.min(1.2, Math.min(W / 1250, H / 820) * 1.1));
      S *= compact ? 0.5 : 0.78;
      stars = Array.from({ length: Math.round((W * H) / 2400) }, () => ({
        x: Math.random() * W,
        y: Math.pow(Math.random(), 1.3) * GY,
        r: Math.random() < 0.05 ? rnd(1.4, 2) : rnd(0.3, 1.1),
        p: rnd(0, TAU),
        tint: STAR_TINTS[Math.floor(Math.random() * STAR_TINTS.length)],
      }));
      milky = milkyWay(W, GY, Math.min(d, 1.5));
      clouds = Array.from({ length: compact ? 3 : 6 }, (_, i) => {
        const w = rnd(160, 340) * Math.max(S, 0.6) * (1 + i * 0.08);
        // cumulus: a domed row of puffs, biggest in the middle, flat-ish base
        const n = 6 + Math.floor(Math.random() * 4);
        const puffs = Array.from({ length: n }, (_, j) => {
          const u = j / (n - 1) - 0.5;
          const r = w * (0.2 - Math.abs(u) * 0.18) * rnd(0.85, 1.2);
          return { ox: u * w * 0.85, oy: -r * rnd(0.25, 0.6), r };
        });
        return {
          x: rnd(0, W),
          y: GY * rnd(0.16, 0.6),
          w,
          h: rnd(14, 30) * Math.max(S, 0.6),
          v: rnd(4, 10),
          puffs,
          gk: rnd(0.08, 0.8),
          img: null,
        };
      });
      patches = meadowPatches(W, H - GY, d);
      meadowTex = meadowTexture(W, H - GY, S / 0.78);
      ranges = [
        buildRange("far", W, GY - 6 * S, GY + 3, 130 * S, 0.37, S),
        buildRange("forest", W, GY + 1, GY + 3, 62 * S, 2.71, S),
        buildRange("hills", W, GY + 2, GY + 3, 24 * S, 5.13, S),
      ];
      // blurred cloud sprites are GPU-heavy: paint them one per idle slot at
      // half resolution (they're soft anyway) instead of all at mount
      const batch = clouds;
      const paintNext = () => {
        if (disposed || batch !== clouds) return;
        const c = batch.find((k) => !k.img);
        if (!c) return;
        c.img = paintCloud(c.w, c.puffs, 0.75);
        idle(paintNext);
      };
      idle(paintNext);
      // k = depth into the meadow (0 at the horizon, 1 at the bottom edge)
      blades = [];
      const n = Math.round(W / 0.75);
      for (let i = 0; i < n; i++) {
        const k = Math.pow(Math.random(), 0.8);
        blades.push({
          x: Math.random() * W,
          k,
          h: rnd(0.6, 1.15),
          lean: rnd(-0.28, 0.28),
          p: rnd(0, TAU),
          c: 0,
          bi: 0,
          f:
            k > 0.35 && Math.random() < 0.035
              ? 1 + Math.floor(Math.random() * (FLOWERS.length - 1))
              : 0,
        });
      }
      for (const b of blades) {
        b.c = Math.random();
        b.bi = b.c < 0.5 ? 0 : b.c < 0.85 ? 1 : 2;
      }
      blades.sort((a, b) => a.k - b.k);
      // per-resize caches: vignette and the sun's warm grade glow
      vignette = document.createElement("canvas");
      vignette.width = Math.max(1, Math.round(W / 2));
      vignette.height = Math.max(1, Math.round(H / 2));
      {
        const vx = vignette.getContext("2d")!;
        const v = vx.createRadialGradient(
          W / 4,
          H * 0.275,
          Math.min(W, H) * 0.175,
          W / 4,
          H * 0.275,
          Math.max(W, H) * 0.4,
        );
        v.addColorStop(0, "rgba(5,10,20,0)");
        v.addColorStop(1, "rgba(5,10,20,1)");
        vx.fillStyle = v;
        vx.fillRect(0, 0, W / 2, H / 2);
      }
      stage?.place(layout3d());
      flies = Array.from({ length: compact ? 12 : 26 }, () => ({
        x: Math.random() * W,
        y: rnd(GY + 10, H - 10),
        p: rnd(0, TAU),
        s: rnd(0.4, 1),
      }));
    };

    /** the sun climbs from behind the left ridge as night turns to day */
    const sunAt = (dl: number) => ({
      x: W * (narrow() ? 0.22 : 0.32),
      y: GY + 30 * S - dl * GY * 0.42,
    });

    /* ---------- sky ---------- */
    const sky = (t: number, dl: number) => {
      const gd = golden(dl);
      const g = x.createLinearGradient(0, 0, 0, GY);
      // clear morning sky: deep zenith blue fading to a pale, warm horizon;
      // pink-orange creeps in around the horizon during the golden hour
      g.addColorStop(0, mix("#070d24", "#2a64b8", dl));
      g.addColorStop(0.45, mix("#13204a", "#5f98d6", dl));
      g.addColorStop(0.75, mix(mix2("#2a2d55", "#b07a9a", gd), "#a9cbe6", dl));
      g.addColorStop(0.92, mix(mix2("#3a2f55", "#f0a070", gd), "#e6e2d2", dl));
      g.addColorStop(1, mix(mix2("#c2552a", "#ff9a50", gd), "#f8dcae", dl));
      x.fillStyle = g;
      x.fillRect(0, 0, W, GY + 2);
      // faint airglow: green-violet veil low in the night sky
      const sa = 1 - dl;
      if (sa > 0.02) {
        const ag = x.createLinearGradient(0, GY * 0.35, 0, GY);
        ag.addColorStop(0, "rgba(80,160,140,0)");
        ag.addColorStop(0.6, `rgba(80,170,140,${0.07 * sa})`);
        ag.addColorStop(1, `rgba(150,110,200,${0.06 * sa})`);
        x.fillStyle = ag;
        x.fillRect(0, GY * 0.35, W, GY * 0.65);
      }
      // Milky Way
      if (milky && sa > 0.02) {
        x.globalAlpha = sa * (still ? 0.9 : 0.85 + 0.08 * Math.sin(t * 0.2));
        x.drawImage(milky, 0, 0, W, GY);
        x.globalAlpha = 1;
      }
      // stars: tinted, the bright ones with a soft halo and a twinkle
      if (sa > 0.02) {
        for (const s of stars) {
          const tw = still ? 0.7 : 0.45 + 0.55 * Math.sin(t * 1.3 + s.p) ** 2;
          const a = sa * tw * (1 - (s.y / GY) * 0.55);
          x.globalAlpha = a;
          x.fillStyle = s.tint;
          x.beginPath();
          x.arc(s.x, s.y, s.r, 0, TAU);
          x.fill();
          if (s.r > 1.35) {
            x.globalAlpha = a * 0.18;
            x.beginPath();
            x.arc(s.x, s.y, s.r * 2.6, 0, TAU);
            x.fill();
            if (s.r > 1.8) {
              x.globalAlpha = a * 0.25;
              x.fillRect(s.x - s.r * 3.5, s.y - 0.3, s.r * 7, 0.6);
              x.fillRect(s.x - 0.3, s.y - s.r * 3.5, 0.6, s.r * 7);
            }
          }
        }
        x.globalAlpha = 1;
      }
      // moon (fades with dawn)
      const mx = W * 0.87,
        my = H * (compact ? 0.22 : 0.13),
        mr = 24 * Math.max(S, 0.7);
      const mg = x.createRadialGradient(mx, my, mr * 0.6, mx, my, mr * 3);
      mg.addColorStop(0, `rgba(255,236,200,${0.25 * sa})`);
      mg.addColorStop(1, "rgba(255,236,200,0)");
      x.fillStyle = mg;
      x.fillRect(mx - mr * 3, my - mr * 3, mr * 6, mr * 6);
      x.fillStyle = mix("#f6e6c4", "#eef3f8", dl, 0.12 + 0.88 * sa);
      x.beginPath();
      x.arc(mx, my, mr, 0, TAU);
      x.fill();
      x.fillStyle = `rgba(190,170,130,${0.35 * sa})`;
      for (const [ox, oy, rr] of [
        [-0.3, -0.2, 0.22],
        [0.25, 0.15, 0.16],
        [-0.05, 0.4, 0.12],
      ]) {
        x.beginPath();
        x.arc(mx + ox * mr, my + oy * mr, rr * mr, 0, TAU);
        x.fill();
      }
      // the sun: wide atmospheric glow, bright halo and a white-hot disc;
      // redder and softer while it is low (golden hour)
      if (dl > 0.01) {
        const { x: sx, y: sy } = sunAt(dl);
        const warm = gd > 0.5 ? "255,170,100" : "255,214,160";
        const R = Math.max(W, GY) * 0.75;
        x.save();
        x.globalCompositeOperation = "lighter";
        const wide = x.createRadialGradient(sx, sy, 0, sx, sy, R);
        wide.addColorStop(0, `rgba(${warm},${0.3 * dl})`);
        wide.addColorStop(0.12, `rgba(${warm},${0.1 * dl})`);
        wide.addColorStop(1, `rgba(${warm},0)`);
        x.fillStyle = wide;
        x.fillRect(sx - R, sy - R, R * 2, R * 2);
        const r = 15 * Math.max(S, 0.7);
        const halo = x.createRadialGradient(sx, sy, r * 0.8, sx, sy, r * 4);
        halo.addColorStop(0, `rgba(255,250,232,${0.55 * dl})`);
        halo.addColorStop(0.35, `rgba(255,240,210,${0.16 * dl})`);
        halo.addColorStop(1, "rgba(255,240,210,0)");
        x.fillStyle = halo;
        x.fillRect(sx - r * 4, sy - r * 4, r * 8, r * 8);
        x.restore();
        x.fillStyle = `rgba(255,252,240,${Math.min(1, dl * 1.4)})`;
        x.beginPath();
        x.arc(sx, sy, r, 0, TAU);
        x.fill();
      }
      // warm band on the horizon (sunset glow at night, soft haze at day)
      const hg = x.createLinearGradient(0, GY - 70 * S, 0, GY);
      hg.addColorStop(0, "rgba(232,110,50,0)");
      hg.addColorStop(1, mix("#e8743a", "#f4e6cc", dl, 0.85 - 0.25 * dl));
      x.fillStyle = hg;
      x.fillRect(0, GY - 70 * S, W, 70 * S);
      // cumulus, pre-painted per light: moonlit, golden hour, daylight
      const wN = (1 - dl) * (1 - gd),
        wG = gd,
        wD = dl * (1 - gd);
      for (const c of clouds) {
        if (!c.img) continue; // still being painted
        const cx = cloudX(c, t);
        const ox = cx - c.img.ox,
          oy = c.y - c.img.oy;
        for (const [img, w, k] of [
          [c.img.night, wN, 0.45],
          [c.img.gold, wG, 0.9],
          [c.img.day, wD, 0.95],
        ] as const) {
          if (w < 0.01) continue;
          x.globalAlpha = w * k;
          x.drawImage(img, ox, oy, c.img.w, c.img.h);
        }
        x.globalAlpha = 1;
      }
    };

    const cloudX = (c: Cloud, t: number) => {
      const span = W + c.w * 2;
      return ((((c.x + (still ? 0 : t * c.v)) % span) + span) % span) - c.w;
    };

    /** cloud shadows sliding over the meadow (and anything standing in it) */
    const cloudShadows = (t: number, dl: number, front: boolean) => {
      if (dl < 0.05) return;
      const kVan = (vanY() - GY) / (H - GY);
      const sun = sunAt(dl);
      x.save();
      x.globalCompositeOperation = "multiply";
      for (const c of clouds) {
        if (front !== c.gk > kVan) continue;
        const gy = GY + c.gk * (H - GY);
        // shadows fall away from the sun
        const gx =
          cloudX(c, t) + (gy - sun.y) * 0.35 * Math.sign(W * 0.5 - sun.x);
        const rx = c.w * (0.5 + c.gk * 0.9),
          ry = rx * (0.08 + c.gk * 0.1);
        x.globalAlpha = 0.35 * dl;
        x.drawImage(shadowSprite, gx - rx, gy - ry, rx * 2, ry * 2);
      }
      x.restore();
    };

    /** pale mist pooling at the foot of a range (blue at night, warm by day) */
    const valleyMist = (y0: number, y1: number, dl: number, k: number) => {
      const g = x.createLinearGradient(0, y0, 0, y1);
      const col = mix("#3a4470", "#e6e4da", dl, 0);
      g.addColorStop(0, col);
      g.addColorStop(1, mix("#3a4470", "#e6e4da", dl, k * (0.45 + 0.55 * dl)));
      x.fillStyle = g;
      x.fillRect(0, y0, W, y1 - y0);
    };

    /* ---------- meadow ---------- */
    const meadow = (dl: number) => {
      const g = x.createLinearGradient(0, GY, 0, H);
      g.addColorStop(0, mix("#26432c", "#9db86a", dl)); // hazy far field
      g.addColorStop(0.15, mix("#1d3624", "#709a3e", dl));
      g.addColorStop(0.5, mix("#15291a", "#4e7c2c", dl));
      g.addColorStop(1, mix("#060c08", "#2a4a18", dl));
      x.fillStyle = g;
      x.fillRect(0, GY, W, H - GY);
      // sun and shade patches
      if (patches) {
        x.globalAlpha = 0.25 + 0.75 * dl;
        x.drawImage(patches, 0, GY, W, H - GY);
        x.globalAlpha = 1;
      }
      // ground texture: tufts, swells and streaks in perspective
      if (meadowTex) {
        x.save();
        x.globalCompositeOperation = "overlay";
        x.globalAlpha = 0.35 + 0.35 * dl;
        x.drawImage(meadowTex, 0, GY, W, H - GY);
        x.restore();
      }
      // glare on the field under the sun
      if (dl > 0.02) {
        const sun = sunAt(dl);
        x.save();
        x.translate(sun.x, GY);
        x.scale(1, 0.22);
        const R = W * 0.45;
        const gl = x.createRadialGradient(0, 0, 0, 0, 0, R);
        gl.addColorStop(0, `rgba(255,230,170,${0.35 * dl})`);
        gl.addColorStop(1, "rgba(255,230,170,0)");
        x.fillStyle = gl;
        x.fillRect(-R, 0, R * 2, R);
        x.restore();
      }
    };

    /** grass between the horizon and the van's wheels (back) or in front of them */
    const grass = (t: number, dl: number, front: boolean) => {
      const vx = VX(),
        vb = VB();
      const kVan = (vanY() - GY) / (H - GY);
      const lamps = lampsHere();
      const sc = Math.max(0.75, S / 0.78);
      const sunX = sunAt(dl).x;
      // the three base greens for this light level, once per frame
      const kd = Math.min(1, dl * 0.95);
      const base = GRASS_NIGHT.map((n, i) =>
        n.map((v, j) => v + (GRASS_DAY[i][j] - v) * kd),
      );
      x.lineCap = "round";
      for (const b of blades) {
        if (front !== b.k > kVan) continue;
        const by = GY + b.k * (H - GY);
        const len = (5 + 78 * Math.pow(b.k, 1.6)) * b.h * sc;
        // gentle sway plus wind gusts rolling across the meadow
        const gust = still
          ? 0
          : Math.max(0, Math.sin(t * 0.55 - b.x * 0.0035 + b.k * 1.5)) ** 3;
        const sway = still
          ? 0
          : Math.sin(t * 1.1 + b.p + b.x * 0.008) * (0.06 + 0.1 * b.k) +
            gust * (0.12 + 0.2 * b.k);
        const a = b.lean + sway;
        const tx = b.x + Math.sin(a) * len,
          ty = by - Math.cos(a) * len;
        // warm light: horizon glow on the far grass, headlights near the van
        const head =
          lamps *
          (1 - dl) *
          Math.max(
            0,
            1 -
              Math.hypot((b.x - (vx - 60 * S)) / 2.4, by - vb - 20 * S) /
                (150 * S),
          );
        const horizon = (1 - b.k) * 0.35 * (1 - dl);
        // night: deep moonlit greens; day: fresh spring greens, a few dry tips
        const [r0, g0, b0] = base[b.bi];
        const lit = Math.min(
          1,
          head * 0.85 + horizon * 0.6 + gust * 0.12 * (1 - dl),
        );
        const w2 = head > horizon ? WARM_HEAD : WARM_HORIZON;
        const al = 0.6 + 0.4 * b.k;
        x.globalAlpha = al;
        x.strokeStyle = rgb(
          r0 + (w2[0] - r0) * lit,
          g0 + (w2[1] - g0) * lit,
          b0 + (w2[2] - b0) * lit,
        );
        x.lineWidth = 0.6 + 1.6 * b.k;
        x.beginPath();
        x.moveTo(b.x, by);
        x.quadraticCurveTo(b.x, by - len * 0.5, tx, ty);
        x.stroke();
        // daylight: sunlit upper blade, golden where the low sun backlights it
        if (dl > 0.05 && b.k > 0.12) {
          const back = Math.max(0, 1 - Math.abs(b.x - sunX) / (W * 0.4));
          const h0 = b.c < 0.6 ? HI_GREEN : HI_DRY,
            kb = back * 0.7;
          x.globalAlpha = dl * (0.35 + 0.4 * back) * al;
          x.strokeStyle = rgb(
            h0[0] + (HI_GOLD[0] - h0[0]) * kb,
            h0[1] + (HI_GOLD[1] - h0[1]) * kb,
            h0[2] + (HI_GOLD[2] - h0[2]) * kb,
          );
          x.lineWidth = (0.6 + 1.6 * b.k) * 0.7;
          const mx = b.x + (tx - b.x) * 0.45,
            my = by - len * 0.48;
          x.beginPath();
          x.moveTo(mx, my);
          x.quadraticCurveTo(b.x + (tx - b.x) * 0.7, by - len * 0.78, tx, ty);
          x.stroke();
        }
        if (b.f) {
          x.fillStyle = FLOWERS[b.f];
          x.globalAlpha = 0.35 + 0.65 * Math.max(dl, head, 0.25);
          x.beginPath();
          x.arc(tx, ty, (1 + 2.2 * b.k) * sc, 0, TAU);
          x.fill();
        }
      }
      x.globalAlpha = 1;
      x.lineCap = "butt";
    };

    /** colour grade over the whole scene: warm light from the sun's side, vignette */
    const grade = (dl: number) => {
      if (dl > 0.02) {
        const sun = sunAt(dl);
        const R = Math.max(W, H) * 0.9;
        x.save();
        x.globalCompositeOperation = "soft-light";
        x.globalAlpha = 0.45 * dl;
        x.drawImage(sunGlowSprite, sun.x - R, sun.y - R, R * 2, R * 2);
        x.restore();
      }
      if (vignette) {
        x.globalAlpha = 0.35 - 0.25 * dl;
        x.drawImage(vignette, 0, 0, W, H);
        x.globalAlpha = 1;
      }
    };

    const fireflies = (t: number, dl: number) => {
      const a = 1 - dl;
      if (a < 0.03) return;
      for (const f of flies) {
        const fx = f.x + Math.sin(t * 0.4 * f.s + f.p) * 30;
        const fy = f.y + Math.cos(t * 0.6 * f.s + f.p) * 12;
        const blink = still ? 0.7 : Math.max(0, Math.sin(t * 1.7 * f.s + f.p));
        if (blink <= 0) continue;
        x.globalAlpha = 0.85 * blink * a;
        x.drawImage(flySprite, fx - 9, fy - 9, 18, 18);
      }
      x.globalAlpha = 1;
    };

    /* ---------- van, traveller, cat ---------- */
    const van = (t: number, dl: number) => {
      const night = (1 - dl) * lampsHere();
      const cx = VX(),
        bottom = VB();
      // headlight light pooling softly on the grass in front of the van
      if (night > 0.05) {
        const px = cx - 120 * S,
          py = bottom + 40 * S,
          R = 340 * S;
        x.save();
        x.translate(px, py);
        x.rotate(-0.06);
        x.scale(1, 0.22);
        const g = x.createRadialGradient(R * 0.25, 0, 0, 0, 0, R);
        g.addColorStop(0, `rgba(255,244,222,${0.34 * night})`);
        g.addColorStop(0.45, `rgba(255,236,205,${0.12 * night})`);
        g.addColorStop(1, "rgba(255,236,205,0)");
        x.fillStyle = g;
        x.beginPath();
        x.arc(0, 0, R, 0, TAU);
        x.fill();
        x.restore();
      }
      // the 3D van brings its own contact shadows (see campStage3d)
      if (has3d()) return;
      x.save();
      x.translate(cx, bottom);
      x.scale(S, S);
      const body = mix("#e7e2d3", "#f2eee2", dl);
      const shade = mix("#8f8a80", "#c9c3b2", dl);
      const glass = (lit: number) =>
        `rgba(255,${190 + 30 * lit},${110 + 40 * lit},${0.25 + 0.7 * night})`;

      // side of the van (towards the back-right), drawn first
      x.fillStyle = shade;
      x.beginPath();
      x.moveTo(20, -30);
      x.lineTo(20, -150);
      x.quadraticCurveTo(22, -160, 34, -158);
      x.lineTo(170, -146);
      x.quadraticCurveTo(182, -144, 182, -132);
      x.lineTo(182, -40);
      x.lineTo(20, -30);
      x.fill();
      // side windows glow
      for (const [wx, ww] of [
        [32, 38],
        [78, 38],
        [124, 44],
      ]) {
        x.fillStyle = glass(0.6);
        x.beginPath();
        x.roundRect(wx, -138 + wx * 0.06, ww, 36, 5);
        x.fill();
      }
      // lower trim band
      x.fillStyle = mix("#6e675d", "#b3ab98", dl);
      x.fillRect(20, -62, 162, 8);

      // front of the van
      x.fillStyle = body;
      x.beginPath();
      x.moveTo(-90, -28);
      x.lineTo(-92, -140);
      x.quadraticCurveTo(-90, -168, -60, -170);
      x.lineTo(-4, -170);
      x.quadraticCurveTo(22, -168, 22, -140);
      x.lineTo(22, -28);
      x.closePath();
      x.fill();
      // two-pane windshield, warm cabin light
      for (const wx of [-82, -32]) {
        x.fillStyle = glass(1);
        x.beginPath();
        x.roundRect(wx, -158, 46, 44, 7);
        x.fill();
      }
      // V-shaped front panel line
      x.strokeStyle = mix("#bdb6a5", "#d6cfbd", dl);
      x.lineWidth = 3;
      x.beginPath();
      x.moveTo(-86, -106);
      x.lineTo(-34, -72);
      x.lineTo(18, -106);
      x.stroke();
      // headlights
      for (const hx of [-62, -14]) {
        const g = x.createRadialGradient(hx, -46, 0, hx, -46, 26);
        g.addColorStop(0, `rgba(255,244,210,${0.2 + 0.8 * night})`);
        g.addColorStop(0.4, `rgba(255,230,170,${0.35 * night})`);
        g.addColorStop(1, "rgba(255,230,170,0)");
        x.fillStyle = g;
        x.fillRect(hx - 26, -72, 52, 52);
        x.fillStyle = night > 0.3 ? "#fff6dc" : "#d9d4c6";
        x.beginPath();
        x.arc(hx, -46, 8, 0, TAU);
        x.fill();
      }
      // bumper + wheels
      x.fillStyle = mix("#5d5850", "#8c8679", dl);
      x.fillRect(-94, -30, 118, 9);
      x.fillStyle = "#16130f";
      for (const [wx, wr] of [
        [-74, 15],
        [6, 15],
        [160, 17],
      ]) {
        x.beginPath();
        x.ellipse(wx, -14, wr * 0.75, wr, 0, 0, TAU);
        x.fill();
      }
      // roof rack + luggage
      x.fillStyle = mix("#2c2721", "#5b5246", dl);
      x.fillRect(-70, -178, 230, 6);
      x.fillStyle = mix("#3b3128", "#7a6650", dl);
      x.beginPath();
      x.roundRect(60, -206, 70, 28, 6);
      x.fill();
      x.fillStyle = mix("#2d3a33", "#5f7a6a", dl);
      x.beginPath();
      x.roundRect(110, -196, 46, 18, 5);
      x.fill();

      // traveller on the roof, back to us, looking at the sky
      const breathe = still ? 0 : Math.sin(t * 1.4) * 0.6;
      x.fillStyle = mix("#c08a2e", "#d9a542", dl);
      x.beginPath();
      x.moveTo(-34, -178);
      x.quadraticCurveTo(-40, -222 + breathe, -12, -230 + breathe);
      x.quadraticCurveTo(14, -222 + breathe, 10, -178);
      x.closePath();
      x.fill();
      x.fillStyle = "#1c1612";
      x.beginPath();
      x.arc(-12, -242 + breathe, 13, 0, TAU);
      x.fill();
      // rim light from the horizon
      x.strokeStyle = mix("#f08a4a", "#ffe0a8", dl, 0.7);
      x.lineWidth = 1.5;
      x.beginPath();
      x.arc(-12, -242 + breathe, 13, -Math.PI * 0.9, -Math.PI * 0.4);
      x.stroke();
      x.restore();

      // cat sitting in the grass, looking up at the sky
      const kx = cx - 150 * S,
        ky = bottom - 6 * S;
      x.save();
      x.translate(kx, ky);
      x.scale(S, S);
      x.fillStyle = mix("#3a2a1a", "#d8964c", dl * 0.8 + 0.1);
      x.beginPath();
      x.ellipse(0, -22, 17, 22, 0, 0, TAU);
      x.fill();
      x.beginPath();
      x.arc(2, -52, 12, 0, TAU);
      x.fill();
      x.beginPath();
      x.moveTo(-8, -58);
      x.lineTo(-7, -72);
      x.lineTo(1, -62);
      x.moveTo(5, -62);
      x.lineTo(12, -72);
      x.lineTo(13, -57);
      x.fill();
      x.strokeStyle = x.fillStyle;
      x.lineWidth = 4.5;
      x.lineCap = "round";
      x.beginPath();
      x.moveTo(14, -6);
      x.quadraticCurveTo(34, -6, 30 + (still ? 0 : Math.sin(t * 1.6) * 3), -26);
      x.stroke();
      x.lineCap = "butt";
      x.restore();
    };

    /* ---------- frame ---------- */
    let lastT = 0;
    const frame = (now: number) => {
      if (!W || !H) return; // not laid out yet
      const t = now / 1000;
      lastT = t;
      const dl = devDl !== null ? +devDl : still ? 0 : dawnLevel(t);
      x = bx;
      x.clearRect(0, 0, W, H);
      sky(t, dl);
      drawMeteors(x, meteors, t, dl);
      // atmospheric perspective: the far range is pale and blue, the wooded
      // hills greener and darker, mist lying in the valleys between them
      if (ranges.length === 3) {
        const [far, forest, hills] = ranges;
        drawRange(
          x,
          far,
          W,
          mix("#1c2040", "#7f97bf", dl),
          mix("#272a4a", "#c4d1e0", dl),
          GY,
          0.22 + 0.33 * dl,
        );
        valleyMist(GY - 30 * S, GY + 2, dl, 0.22);
        drawRange(
          x,
          forest,
          W,
          mix("#121428", "#4d6b5c", dl),
          mix("#1a1c32", "#93aa9a", dl),
          GY,
          0.3 + 0.45 * dl,
        );
        valleyMist(GY - 12 * S, GY + 2, dl, 0.16);
        drawRange(
          x,
          hills,
          W,
          mix("#0f1a14", "#46703a", dl),
          mix("#1f3a26", "#90ad62", dl),
          GY + 3,
          0.3 + 0.4 * dl,
        );
      }
      // morning haze lying on the horizon
      if (dl > 0.02) {
        const hz = x.createLinearGradient(0, GY - 40 * S, 0, GY + 14 * S);
        hz.addColorStop(0, "rgba(236,232,220,0)");
        hz.addColorStop(0.7, `rgba(236,232,220,${0.45 * dl})`);
        hz.addColorStop(1, "rgba(236,232,220,0)");
        x.fillStyle = hz;
        x.fillRect(0, GY - 40 * S, W, 54 * S);
      }
      const depTarget = still ? 0 : (departureRef.current?.() ?? 0);
      // after a pause (off screen, under the veil) nobody watched: catch up
      const gap = depT ? t - depT : Infinity;
      depT = t;
      dep =
        gap > 0.25
          ? depTarget
          : approach(dep, depTarget, gap, { ease: 6, maxSpeed: DEP_SPEED });
      stage?.setDeparture(dep);
      onDepartureRef.current?.(dep);
      meadow(dl);
      grass(t, dl, false);
      cloudShadows(t, dl, false);
      van(t, dl);
      if (!has3d()) glRef.current!.style.display = "none";
      else stage?.render(t, dl, !still);
      x = fx;
      x.clearRect(0, 0, W, H);
      grass(t, dl, true);
      cloudShadows(t, dl, true);
      fireflies(t, dl);
      grade(dl);

      if (!still) {
        // faint background shooting stars now and then
        if (t > nextStreak) {
          meteors.push(
            spawnMeteor(
              rnd(W * 0.15, W * 0.95),
              rnd(0, GY * 0.45),
              t,
              S * 1.3,
              rnd(0.45, 0.7),
            ),
          );
          nextStreak = t + rnd(2.5, 6) * (dl > 0.5 ? 4 : 1);
        }
        // the odd bright fireball
        if (t > nextComet && dl < 0.3) {
          meteors.push(
            spawnMeteor(
              rnd(W * 0.35, W * 0.8),
              rnd(0, GY * 0.2),
              t,
              S * 1.3,
              2.2,
            ),
          );
          nextComet = t + rnd(22, 34);
        }
      }
    };
    /** schedule the next frame first, so a failing layer can't stop the loop */
    let visible = true;
    let drewOnce = false;
    const tick = (now: number) => {
      if (!visible) {
        raf = 0; // paused off screen; the observer restarts it
        return;
      }
      raf = requestAnimationFrame(tick);
      // under the world-transition veil one painted frame is enough; drawing
      // full-screen canvases nobody sees starves the veil's own animation
      if (drewOnce && veilCovering()) return;
      drewOnce = true;
      frame(now);
    };
    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      if (visible && !raf && !still) raf = requestAnimationFrame(tick);
    });
    io.observe(cv);

    const onClick = (e: PointerEvent) => {
      const r = cv.getBoundingClientRect();
      const px = e.clientX - r.left,
        py = e.clientY - r.top;
      if (py < GY) {
        // a bright meteor from where you clicked, heading away from the edge
        const now = lastT || performance.now() / 1000;
        meteors.push(
          spawnMeteor(
            px,
            py,
            now,
            S * 1.3,
            rnd(1.2, 1.6),
            px > W * 0.5 ? -1 : 1,
          ),
        );
      }
    };

    fit();
    const ro = new ResizeObserver(() => {
      fit();
      if (still) frame(performance.now());
    });
    ro.observe(cv);
    fv.addEventListener("pointerdown", onClick);
    raf = requestAnimationFrame(still ? frame : tick);
    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      fv.removeEventListener("pointerdown", onClick);
      // keep the shared stage alive for the next visit; just detach it
      stage?.canvas.remove();
    };
  }, [compact]);

  return (
    <div className={`camp ${className ?? ""}`} aria-hidden="true">
      <canvas ref={backRef} />
      <div ref={glRef} className="camp-gl" />
      <canvas ref={frontRef} />
    </div>
  );
}
