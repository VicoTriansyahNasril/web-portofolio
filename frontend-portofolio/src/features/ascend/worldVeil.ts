/**
 * Cinematic hand-over between the two "worlds" of the public site: the
 * night-space pages (orbit) and the journal's night-meadow camp (on Earth).
 *
 * Into the journal the camera dives from orbit: Earth swells until its limb
 * flattens into the camp's horizon, re-entry glow and streaks flare, it
 * punches through clouds and settles on the camp's night sky. Back to space
 * plays the same flight in reverse (the horizon curves away, clouds fall
 * behind, the sky turns black, Earth shrinks below).
 *
 * The flight is drawn on a full-screen canvas; the route changes underneath
 * once the screen shows the target world, and the veil dissolves after the new
 * page has painted. Back/forward navigation shows the end frame and dissolves.
 */
import { TAU, prefersReducedMotion } from "./engine/math";

export type World = "space" | "log";

/** flight length; the route switches when it ends */
const FLIGHT_MS = 1600;

let current: World | null = null;
let raf = 0;

type Star = { a: number; d: number; s: number };
type Puff = { a: number; d: number; r: number; k: number };
let stars: Star[] = [];
let puffs: Puff[] = [];

function seed() {
  if (stars.length) return;
  stars = Array.from({ length: 260 }, () => ({
    a: Math.random() * TAU,
    d: Math.pow(Math.random(), 0.6),
    s: 0.4 + Math.random() * 1.2,
  }));
  puffs = Array.from({ length: 18 }, () => ({
    a: Math.random() * TAU,
    d: 0.05 + Math.random() * 0.5,
    r: 0.18 + Math.random() * 0.3,
    k: Math.random(),
  }));
}

function veil() {
  let v = document.getElementById("world-veil");
  if (!v) {
    v = document.createElement("div");
    v.id = "world-veil";
    v.setAttribute("aria-hidden", "true");
    v.appendChild(document.createElement("canvas"));
    document.body.appendChild(v);
  }
  return v;
}

const clamp = (v: number) => Math.max(0, Math.min(1, v));
const smooth = (e0: number, e1: number, v: number) => {
  const t = clamp((v - e0) / (e1 - e0));
  return t * t * (3 - 2 * t);
};
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
type RGB = readonly [number, number, number];
const mixV = (a: RGB, b: RGB, k: number): RGB => [
  lerp(a[0], b[0], k),
  lerp(a[1], b[1], k),
  lerp(a[2], b[2], k),
];
const rgba = (c: RGB, a = 1) =>
  `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;

/* camp sky (matches CampScene's night palette) and deep space */
const CAMP_TOP: RGB = [7, 13, 36],
  CAMP_MID: RGB = [19, 32, 74],
  CAMP_LOW: RGB = [42, 45, 85],
  CAMP_BAND: RGB = [194, 85, 42],
  GROUND: RGB = [10, 18, 12],
  SPACE: RGB = [5, 6, 12],
  LIMB_BLUE: RGB = [120, 180, 255];

/**
 * One frame of the descent. k: 0 = in orbit, 1 = standing in the camp.
 * (The ascent draws the same frames with k running backwards.)
 */
function drawFlight(
  x: CanvasRenderingContext2D,
  W: number,
  H: number,
  k: number,
  t: number,
) {
  const GY = H * 0.72; // the camp's horizon line
  const air = smooth(0.42, 0.95, k); // how far inside the sky we are

  // sky: black space → the camp's night gradient
  const g = x.createLinearGradient(0, 0, 0, GY);
  g.addColorStop(0, rgba(mixV(SPACE, CAMP_TOP, air)));
  g.addColorStop(0.55, rgba(mixV(SPACE, CAMP_MID, air)));
  g.addColorStop(0.9, rgba(mixV(SPACE, CAMP_LOW, air)));
  g.addColorStop(1, rgba(mixV(SPACE, CAMP_BAND, air * 0.9)));
  x.fillStyle = g;
  x.fillRect(0, 0, W, H);

  // stars streaming outward as we dive (warp), thinning in the air
  const cx = W / 2,
    cy = H * 0.42;
  const speed = 0.15 + 2.6 * smooth(0.05, 0.6, k) * (1 - air);
  const reach = Math.hypot(W, H) * 0.6;
  x.strokeStyle = "#fff";
  x.lineCap = "round";
  for (const s of stars) {
    const d = (s.d + t * 0.0024 * speed * 0.1) % 1;
    // streaks while warping, back to points once we're in the air
    const r0 = d * reach,
      r1 = r0 + 0.5 + (6 + 140 * speed * d) * s.s * 0.4 * (1 - air);
    x.globalAlpha = (0.25 + 0.75 * d) * (1 - air * 0.75);
    x.lineWidth = s.s * (0.6 + d);
    x.beginPath();
    x.moveTo(cx + Math.cos(s.a) * r0, cy + Math.sin(s.a) * r0);
    x.lineTo(cx + Math.cos(s.a) * r1, cy + Math.sin(s.a) * r1);
    x.stroke();
  }
  x.globalAlpha = 1;

  // Earth: a disc below centre that swells until its limb is the horizon
  const R = lerp(H * 0.32, H * 40, Math.pow(k, 2.4));
  const top = lerp(H * 0.62, GY, smooth(0, 0.9, k)); // where the limb peaks
  const ex = W / 2,
    ey = top + R;
  // atmosphere on the limb: blue from orbit, the sunset band near the ground
  const halo = x.createRadialGradient(
    ex,
    ey,
    R * 0.98,
    ex,
    ey,
    R + H * lerp(0.06, 0.16, air),
  );
  halo.addColorStop(0, rgba(mixV(LIMB_BLUE, CAMP_BAND, air), 0.85));
  halo.addColorStop(1, rgba(LIMB_BLUE, 0));
  x.fillStyle = halo;
  x.beginPath();
  x.arc(ex, ey, R + H * 0.2, 0, TAU);
  x.fill();
  // the planet: night ocean with a teal terminator → the dark meadow
  const body = x.createRadialGradient(
    ex - R * 0.3,
    top + R * 0.15,
    R * 0.05,
    ex,
    ey,
    R,
  );
  body.addColorStop(0, rgba(mixV([40, 90, 140], [26, 46, 30], air)));
  body.addColorStop(0.5, rgba(mixV([12, 30, 60], GROUND, air)));
  body.addColorStop(1, rgba(mixV([4, 8, 18], GROUND, air)));
  x.fillStyle = body;
  x.beginPath();
  x.arc(ex, ey, R, 0, TAU);
  x.fill();
  // city lights on the night side while it still looks like a planet
  if (air < 0.6) {
    x.fillStyle = "rgb(255,200,120)";
    x.globalAlpha = (1 - air / 0.6) * 0.6;
    for (let i = 0; i < 70; i++) {
      const a = -Math.PI / 2 + (((i * 0.6180339) % 1) - 0.5) * 1.6;
      const rr = R * (0.55 + ((i * 0.37) % 0.42));
      const px = ex + Math.cos(a) * rr,
        py = ey + Math.sin(a) * rr;
      if (py < top || py > H) continue;
      x.fillRect(px, py, 1.4, 1.4);
    }
    x.globalAlpha = 1;
  }

  // re-entry: hot glow and plasma streaks rushing up past the view
  const heat = smooth(0.28, 0.5, k) * (1 - smooth(0.62, 0.8, k));
  if (heat > 0.01) {
    x.save();
    x.globalCompositeOperation = "lighter";
    const hg = x.createRadialGradient(
      W / 2,
      H * 1.05,
      0,
      W / 2,
      H * 1.05,
      H * 0.9,
    );
    hg.addColorStop(0, `rgba(255,150,70,${0.55 * heat})`);
    hg.addColorStop(0.5, `rgba(255,90,40,${0.18 * heat})`);
    hg.addColorStop(1, "rgba(255,90,40,0)");
    x.fillStyle = hg;
    x.fillRect(0, 0, W, H);
    for (let i = 0; i < 40; i++) {
      const sx = ((i * 0.618 + t * 0.0003) % 1) * W;
      const len = H * (0.15 + ((i * 0.37) % 0.35));
      const sy = H - ((t * 1.6 + i * 97) % (H + len));
      const sg = x.createLinearGradient(sx, sy, sx, sy + len);
      sg.addColorStop(0, "rgba(255,220,170,0)");
      sg.addColorStop(1, `rgba(255,170,90,${0.35 * heat})`);
      x.strokeStyle = sg;
      x.lineWidth = 1 + (i % 3);
      x.beginPath();
      x.moveTo(sx, sy);
      x.lineTo(sx, sy + len);
      x.stroke();
    }
    x.restore();
  }

  // clouds rushing outward as we punch through them: radial streaks,
  // moonlit tops and darker undersides, faster the closer they pass
  const cloud = smooth(0.52, 0.66, k) * (1 - smooth(0.78, 0.92, k));
  if (cloud > 0.01) {
    const zoom = smooth(0.5, 0.95, k);
    for (const p of puffs) {
      const d = p.d + zoom * 1.5 * (0.5 + p.k);
      const px = W / 2 + Math.cos(p.a) * d * W * 0.75;
      const py = H * 0.46 + Math.sin(p.a) * d * H * 0.65;
      const r = p.r * Math.min(W, H) * (0.35 + zoom * 1.3);
      x.save();
      x.translate(px, py);
      x.rotate(p.a);
      x.scale(1.6 + zoom * 2.2, 1); // stretched along the flight direction
      for (const [oy, col, a] of [
        [r * 0.18, [60, 68, 104] as RGB, 0.3], // shaded underside
        [-r * 0.1, [196, 204, 228] as RGB, 0.24], // moonlit top
      ] as const) {
        const cg = x.createRadialGradient(0, oy, 0, 0, oy, r);
        cg.addColorStop(0, rgba(col, a * cloud));
        cg.addColorStop(0.6, rgba(col, a * 0.5 * cloud));
        cg.addColorStop(1, rgba(col, 0));
        x.fillStyle = cg;
        x.beginPath();
        x.arc(0, oy, r, 0, TAU);
        x.fill();
      }
      x.restore();
    }
  }
}

/** the route switches here, while the screen is fully covered, so the new
 *  page loads behind the veil instead of after the flight */
const NAVIGATE_AT = 0.7;
/** how long the veil keeps drifting after it starts to dissolve */
const DISSOLVE_MS = 600;

/** flight state: lift only once the flight ended AND the page arrived */
let flightDone = true,
  liftPending = false,
  stopAt = Infinity;

/**
 * Size the canvas and play the flight. `onNavigate` fires at NAVIGATE_AT;
 * after the flight ends the end frame keeps drifting (stars twinkle) until
 * the veil has dissolved, so it never looks frozen.
 */
function startFlight(target: World, onNavigate: () => void) {
  seed();
  const cv = veil().querySelector("canvas")!;
  const d = Math.min(devicePixelRatio || 1, 1.5);
  const W = innerWidth,
    H = innerHeight;
  cv.width = Math.round(W * d);
  cv.height = Math.round(H * d);
  const x = cv.getContext("2d")!;
  x.setTransform(d, 0, 0, d, 0, 0);
  const down = target === "log";
  const t0 = performance.now();
  let navigated = false;
  stopAt = Infinity;
  cancelAnimationFrame(raf);
  const step = (now: number) => {
    const el = Math.max(0, now - t0);
    const p = Math.min(1, el / FLIGHT_MS);
    // gentle ease-in-out (sine) so the dive and re-entry get screen time;
    // the ascent plays it backwards
    const e = 0.5 - 0.5 * Math.cos(Math.PI * p);
    drawFlight(x, W, H, down ? e : 1 - e, el);
    if (!navigated && p >= NAVIGATE_AT) {
      navigated = true;
      onNavigate();
    }
    if (p >= 1 && !flightDone) {
      flightDone = true;
      if (liftPending) lift();
    }
    if (now < stopAt) raf = requestAnimationFrame(step);
  };
  return {
    play: () => {
      flightDone = false;
      liftPending = false;
      raf = requestAnimationFrame(step);
    },
    /** back/forward: the end frame, still drifting until dissolved */
    playEnd: () => {
      flightDone = true;
      const tEnd = performance.now() - FLIGHT_MS;
      const drift = (now: number) => {
        drawFlight(x, W, H, down ? 1 : 0, now - tEnd);
        if (now < stopAt) raf = requestAnimationFrame(drift);
      };
      raf = requestAnimationFrame(drift);
    },
  };
}

/** true while the veil fully covers the screen (pages under it can idle) */
export const veilCovering = () =>
  document.getElementById("world-veil")?.classList.contains("in") ?? false;

/** dissolve the veil into the page underneath */
function lift() {
  liftPending = false;
  const v = document.getElementById("world-veil");
  if (!v) return;
  // two frames so the new page has painted before we reveal it
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      v.className = "out";
      stopAt = performance.now() + DISSOLVE_MS;
    }),
  );
}

/**
 * Play the flight to the target world. `preload` (the target page's chunk)
 * starts at once so the page is ready when the route switches mid-flight.
 */
export function crossTo(
  target: World,
  go: () => void,
  preload?: () => Promise<unknown>,
) {
  if (current === null || current === target || prefersReducedMotion())
    return go();
  void preload?.().catch(() => {}); // a failed prefetch just loads later
  const v = veil();
  startFlight(target, go).play();
  v.className = "";
  void v.offsetWidth; // restart the transition
  v.className = "in";
}

/** called by the layout whenever a page mounts */
export function arrived(w: World) {
  const prev = current;
  current = w;
  let v = document.getElementById("world-veil");
  // world changed without crossTo (browser back/forward): show the end frame
  if (
    prev &&
    prev !== w &&
    !v?.classList.contains("in") &&
    !prefersReducedMotion()
  ) {
    v = veil();
    startFlight(w, () => {}).playEnd();
    v.className = "in now";
  }
  if (!v?.classList.contains("in")) return;
  if (flightDone) lift();
  else liftPending = true; // the flight finishes, then lifts
}
