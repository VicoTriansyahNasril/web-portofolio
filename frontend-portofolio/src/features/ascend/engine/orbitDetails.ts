/**
 * Small living details for the solar-system overview, drawn in the "Atlas" engraving style
 * (cream / amber ink on navy, lines and stipple, no glows):
 *
 *   - orbit ellipses shaded by depth (far half faint, near half stronger) + motion trails behind planets
 *   - an asteroid belt drifting at Kepler speed (placed between Mars and Jupiter by the scene)
 *   - a periodic comet on an eccentric orbit (fast at perihelion, tail always pointing away from the sun)
 *   - a tiny probe circling a planet, with a blinking beacon
 */
import { TAU } from "./math";

const INK = "#ece3cf";
const AMBER = "#e0a458";
export const TILT = 0.42; // vertical squash of the orbital plane (view inclination)

/* ------------------------------------------------------------ orbits */

/** one half of an orbit ellipse: `front` = the half nearer the viewer (lower on screen) */
export function drawOrbitHalf(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  R: number,
  front: boolean,
  alpha: number,
  color = INK,
) {
  if (alpha <= 0.01) return;
  ctx.globalAlpha = alpha * (front ? 0.32 : 0.12);
  ctx.strokeStyle = color;
  ctx.lineWidth = front ? 1 : 0.8;
  ctx.setLineDash(front ? [] : [2, 5]);
  ctx.beginPath();
  ctx.ellipse(
    cx,
    cy,
    R,
    R * TILT,
    0,
    front ? 0 : Math.PI,
    front ? Math.PI : TAU,
  );
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.globalAlpha = 1;
}

/** fading arc along the orbit behind a planet at angle `a` (planets move towards increasing angle) */
export function drawTrail(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  R: number,
  a: number,
  alpha: number,
  color: string,
) {
  if (alpha <= 0.01) return;
  const span = Math.min(0.9, 70 / Math.max(R, 1)),
    n = 14;
  ctx.strokeStyle = color;
  ctx.lineCap = "round";
  for (let k = 0; k < n; k++) {
    const a0 = a - (k / n) * span,
      a1 = a - ((k + 1) / n) * span;
    ctx.globalAlpha = alpha * 0.7 * (1 - k / n);
    ctx.lineWidth = 1.8 * (1 - k / n) + 0.4;
    ctx.beginPath();
    ctx.ellipse(cx, cy, R, R * TILT, 0, a1, a0);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

/* ------------------------------------------------------------ asteroid belt */

interface Rock {
  u: number;
  a: number;
  dy: number;
  s: number;
  rot: number;
  shape: number[];
}

export class AsteroidBelt {
  private rocks: Rock[] = [];
  constructor(n = 200) {
    for (let i = 0; i < n; i++) {
      const big = Math.random() < 0.18;
      this.rocks.push({
        u: Math.random(),
        a: Math.random() * TAU,
        dy: (Math.random() - 0.5) * 0.05,
        s: big ? 2 + Math.random() * 2 : 0.5 + Math.random() * 0.9,
        rot: Math.random() * TAU,
        shape: big
          ? Array.from({ length: 6 }, () => 0.7 + Math.random() * 0.5)
          : [],
      });
    }
  }
  /** `base` = px per orbit unit; `speed` = angular speed at orbit 1 */
  draw(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    base: number,
    t: number,
    speed: number,
    alpha: number,
    o0 = 1.48,
    o1 = 1.64,
  ) {
    if (alpha <= 0.01) return;
    ctx.lineWidth = 0.8;
    for (const r of this.rocks) {
      const o = o0 + r.u * (o1 - o0),
        a = r.a + (t * speed) / Math.pow(o, 1.5);
      const x = cx + Math.cos(a) * base * o,
        y = cy + Math.sin(a) * base * o * TILT + r.dy * base * 0.4;
      const depth = 0.5 + 0.5 * Math.sin(a);
      ctx.globalAlpha = alpha * (0.25 + 0.5 * depth);
      if (!r.shape.length) {
        ctx.fillStyle = "#a49c92";
        ctx.beginPath();
        ctx.arc(x, y, r.s * (0.7 + 0.3 * depth), 0, TAU);
        ctx.fill();
        continue;
      }
      const s = r.s * (0.8 + 0.35 * depth),
        rot = r.rot + t * 0.4;
      ctx.beginPath();
      r.shape.forEach((k, j) => {
        const q = rot + (j / r.shape.length) * TAU;
        if (j) ctx.lineTo(x + Math.cos(q) * s * k, y + Math.sin(q) * s * k);
        else ctx.moveTo(x + Math.cos(q) * s * k, y + Math.sin(q) * s * k);
      });
      ctx.closePath();
      ctx.fillStyle = "#6f6a63";
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
}

/* ------------------------------------------------------------ comet */

const COMET = { P: 26, a: 1.25, e: 0.84, w: -0.55 }; // period s, semi-major axis (orbit units), eccentricity, argument of perihelion

/** comet position relative to the sun in orbit units (x, y in the orbital plane) via Kepler's equation */
export function cometState(t: number) {
  const M = ((t / COMET.P) % 1) * TAU + 4.8; // phase offset: first perihelion ~6 s after the page opens
  let E = M;
  for (let i = 0; i < 6; i++)
    E -= (E - COMET.e * Math.sin(E) - M) / (1 - COMET.e * Math.cos(E));
  const b = COMET.a * Math.sqrt(1 - COMET.e * COMET.e);
  const px = COMET.a * (Math.cos(E) - COMET.e),
    py = b * Math.sin(E);
  const c = Math.cos(COMET.w),
    s = Math.sin(COMET.w);
  return { x: px * c - py * s, y: px * s + py * c };
}

export function drawComet(
  ctx: CanvasRenderingContext2D,
  sunX: number,
  sunY: number,
  base: number,
  t: number,
  alpha: number,
  seed = 7,
) {
  if (alpha <= 0.01) return;
  const p = cometState(t);
  const x = sunX + p.x * base,
    y = sunY + p.y * base * TILT;
  const dist = Math.hypot(p.x, p.y);
  // tail points away from the sun and grows near perihelion
  const ux = (x - sunX) / (Math.hypot(x - sunX, y - sunY) || 1),
    uy = (y - sunY) / (Math.hypot(x - sunX, y - sunY) || 1);
  const nx = -uy,
    ny = ux,
    L = Math.min(170, 26 / Math.max(dist, 0.15));
  ctx.lineCap = "round";
  ctx.strokeStyle = "#cfe2ff";
  for (let j = -2; j <= 2; j++) {
    ctx.globalAlpha = alpha * (0.55 - Math.abs(j) * 0.12);
    ctx.lineWidth = j ? 0.8 : 1.2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(
      x + ux * L * 0.5 + nx * j * L * 0.03,
      y + uy * L * 0.5 + ny * j * L * 0.03,
      x + ux * L + nx * j * L * 0.09,
      y + uy * L + ny * j * L * 0.09,
    );
    ctx.stroke();
  }
  ctx.fillStyle = INK;
  for (let d = 0; d < 16; d++) {
    const r = (seed * (d + 1) * 9.13) % 1,
      q = ((seed * (d + 3) * 4.71) % 1) - 0.5;
    ctx.globalAlpha = alpha * 0.5 * (1 - r);
    ctx.beginPath();
    ctx.arc(
      x + ux * L * r + nx * q * L * 0.2 * r,
      y + uy * L * r + ny * q * L * 0.2 * r,
      0.8,
      0,
      TAU,
    );
    ctx.fill();
  }
  ctx.globalAlpha = alpha;
  const coma = ctx.createRadialGradient(x, y, 0, x, y, 9);
  coma.addColorStop(0, "rgba(255,255,255,.95)");
  coma.addColorStop(0.3, "rgba(200,225,255,.45)");
  coma.addColorStop(1, "rgba(200,225,255,0)");
  ctx.fillStyle = coma;
  ctx.beginPath();
  ctx.arc(x, y, 9, 0, TAU);
  ctx.fill();
  ctx.globalAlpha = 1;
}

/* ------------------------------------------------------------ probe */

/** a small engraved satellite circling (x, y) at radius `R`; `behind` selects which half of its loop to draw */
export function drawProbe(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  R: number,
  t: number,
  alpha: number,
  behind: boolean,
) {
  if (alpha <= 0.01) return;
  const a = t * 0.9,
    z = Math.sin(a);
  if (z < 0 !== behind) return;
  const px = x + Math.cos(a) * R,
    py = y + Math.sin(a) * R * 0.35 - R * 0.12;
  const s = 5 * (0.85 + (0.25 * (z + 1)) / 2);
  ctx.save();
  ctx.globalAlpha = alpha * (behind ? 0.55 : 1);
  ctx.translate(px, py);
  ctx.rotate(-0.3 + Math.sin(t * 0.5) * 0.1);
  ctx.lineWidth = 0.9;
  ctx.strokeStyle = "#d4d7de";
  ctx.fillStyle = "#2b3550";
  // solar panels: hatched rectangles
  for (const sx of [-1, 1]) {
    ctx.beginPath();
    ctx.rect(sx > 0 ? s * 0.7 : -s * 2.3, -s * 0.35, s * 1.6, s * 0.7);
    ctx.fill();
    ctx.stroke();
    for (let k = 1; k < 4; k++) {
      const lx = (sx > 0 ? s * 0.7 : -s * 2.3) + (k / 4) * s * 1.6;
      ctx.beginPath();
      ctx.moveTo(lx, -s * 0.35);
      ctx.lineTo(lx, s * 0.35);
      ctx.stroke();
    }
  }
  ctx.beginPath();
  ctx.rect(-s * 0.6, -s * 0.6, s * 1.2, s * 1.2);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0, -s * 0.6);
  ctx.lineTo(0, -s * 1.3);
  ctx.stroke();
  // blinking beacon
  if (Math.sin(t * 4) > 0.55) {
    ctx.fillStyle = AMBER;
    ctx.beginPath();
    ctx.arc(0, -s * 1.45, 1.4, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
  ctx.globalAlpha = 1;
}
