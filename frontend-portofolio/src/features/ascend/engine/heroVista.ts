/**
 * Hero vista — the little scene on top of the hero planet, drawn in the same "Atlas" engraving style
 * as the planets (cream ink on navy, hatching instead of gradients, no glows):
 *
 *   - a camper rover parked on the planet's limb, warm lit windows, a traveller sitting on the roof
 *     looking up, a pennant in the wind and headlight rays engraved as fine lines
 *   - grass tufts swaying along the limb
 *   - shooting stars and the occasional comet crossing the sky (also spawned by clicking the sky)
 */
import { TAU, clamp } from "./math";

const INK = "#ece3cf";
const NAVY = "#0c0f22";
const AMBER = "#e0a458";
const WARM = "#f2c27e";

/* ------------------------------------------------------------ rover */

/**
 * Draws the rover standing on a circle (cx, cy, R) at angle `ang` (radians, canvas convention),
 * facing `dir` (1 = clockwise along the limb, -1 = counter-clockwise). `s` is the rover length in px.
 */
export function drawRover(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  R: number,
  ang: number,
  s: number,
  dir: 1 | -1,
  t: number,
  alpha: number,
) {
  if (alpha <= 0.01 || s < 8) return;
  const gx = cx + Math.cos(ang) * R,
    gy = cy + Math.sin(ang) * R;
  const lw = Math.max(0.8, s / 90);
  ctx.save();
  ctx.globalAlpha = alpha;
  grass(ctx, cx, cy, R, ang, s, t, lw);
  ctx.translate(gx, gy);
  ctx.rotate(ang + Math.PI / 2);
  ctx.scale(s * dir, s);
  ctx.lineWidth = lw / s;
  ctx.lineJoin = "round";
  ctx.lineCap = "round";

  // headlight rays: fine engraved lines fanning forward and down along the ground
  for (let k = 0; k < 9; k++) {
    const a = -0.04 + k * 0.045,
      len = 0.75 + (k % 3) * 0.12;
    ctx.globalAlpha = alpha * (0.42 - k * 0.035);
    ctx.strokeStyle = WARM;
    ctx.beginPath();
    ctx.moveTo(0.5, -0.25);
    ctx.lineTo(0.5 + Math.cos(a) * len, -0.25 + Math.sin(a) * len);
    ctx.stroke();
  }
  ctx.globalAlpha = alpha;

  // body: rounded box with a sloped nose
  const body = () => {
    ctx.beginPath();
    ctx.moveTo(-0.48, -0.13);
    ctx.lineTo(-0.48, -0.5);
    ctx.quadraticCurveTo(-0.48, -0.58, -0.4, -0.58);
    ctx.lineTo(0.3, -0.58);
    ctx.quadraticCurveTo(0.4, -0.58, 0.45, -0.46);
    ctx.lineTo(0.5, -0.3);
    ctx.quadraticCurveTo(0.52, -0.13, 0.44, -0.13);
    ctx.closePath();
  };
  body();
  ctx.fillStyle = NAVY;
  ctx.fill();
  // two-tone: hatched lower half in accent ink, clipped to the body
  ctx.save();
  body();
  ctx.clip();
  ctx.strokeStyle = AMBER;
  ctx.globalAlpha = alpha * 0.75;
  for (let y = -0.32; y < -0.12; y += 0.032) {
    ctx.beginPath();
    ctx.moveTo(-0.5, y);
    ctx.lineTo(0.55, y);
    ctx.stroke();
  }
  ctx.globalAlpha = alpha * 0.35;
  ctx.strokeStyle = INK;
  for (let x = -0.46; x < 0.5; x += 0.05) {
    ctx.beginPath();
    ctx.moveTo(x, -0.58);
    ctx.lineTo(x - 0.06, -0.36);
    ctx.stroke();
  } // shading on the roof side
  ctx.restore();
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = INK;
  body();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-0.48, -0.34);
  ctx.lineTo(0.49, -0.34);
  ctx.stroke(); // belt line

  // lit windows (flat warm fill, cream frames)
  ctx.fillStyle = WARM;
  const win = (x: number, w: number) => {
    ctx.beginPath();
    ctx.rect(x, -0.52, w, 0.13);
    ctx.fill();
    ctx.stroke();
  };
  win(-0.42, 0.17);
  win(-0.2, 0.17);
  win(0.02, 0.17);
  ctx.beginPath(); // windshield
  ctx.moveTo(0.24, -0.52);
  ctx.lineTo(0.36, -0.52);
  ctx.quadraticCurveTo(0.41, -0.52, 0.44, -0.44);
  ctx.lineTo(0.46, -0.39);
  ctx.lineTo(0.24, -0.39);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // door seam + handle
  ctx.beginPath();
  ctx.moveTo(0.2, -0.56);
  ctx.lineTo(0.2, -0.14);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0.13, -0.3);
  ctx.lineTo(0.17, -0.3);
  ctx.stroke();
  // headlight
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.arc(0.485, -0.25, 0.025, 0, TAU);
  ctx.fill();

  // wheels
  for (const wx of [-0.3, 0.3]) {
    ctx.fillStyle = NAVY;
    ctx.beginPath();
    ctx.arc(wx, -0.1, 0.1, 0, TAU);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(wx, -0.1, 0.045, 0, TAU);
    ctx.stroke();
  }

  // roof rack with a bag
  ctx.beginPath();
  ctx.moveTo(-0.42, -0.63);
  ctx.lineTo(0.22, -0.63);
  ctx.stroke();
  for (const rx of [-0.38, -0.1, 0.18]) {
    ctx.beginPath();
    ctx.moveTo(rx, -0.58);
    ctx.lineTo(rx, -0.63);
    ctx.stroke();
  }
  ctx.fillStyle = NAVY;
  ctx.beginPath();
  ctx.rect(0.0, -0.72, 0.18, 0.09);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0.09, -0.72);
  ctx.lineTo(0.09, -0.63);
  ctx.stroke();

  // traveller sitting on the roof hugging their knees, face turned up to the sky
  ctx.fillStyle = NAVY;
  ctx.beginPath(); // torso (back leans slightly back)
  ctx.moveTo(-0.3, -0.635);
  ctx.quadraticCurveTo(-0.33, -0.74, -0.29, -0.84);
  ctx.lineTo(-0.2, -0.83);
  ctx.quadraticCurveTo(-0.19, -0.73, -0.2, -0.635);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.beginPath(); // folded legs: thigh up to the knee, shin down to the roof
  ctx.moveTo(-0.22, -0.66);
  ctx.lineTo(-0.12, -0.76);
  ctx.lineTo(-0.07, -0.635);
  ctx.lineTo(-0.12, -0.635);
  ctx.lineTo(-0.14, -0.7);
  ctx.lineTo(-0.22, -0.635);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-0.23, -0.8);
  ctx.lineTo(-0.13, -0.74);
  ctx.stroke(); // arm around the knees
  ctx.strokeStyle = AMBER; // scarf trailing in the wind
  const sw = Math.sin(t * 2.2) * 0.015;
  ctx.beginPath();
  ctx.moveTo(-0.29, -0.84);
  ctx.lineTo(-0.2, -0.84);
  ctx.moveTo(-0.28, -0.84);
  ctx.quadraticCurveTo(-0.35, -0.83 + sw, -0.4, -0.8 + sw * 2);
  ctx.stroke();
  ctx.strokeStyle = INK;
  ctx.beginPath();
  ctx.arc(-0.24, -0.91, 0.06, 0, TAU);
  ctx.fill();
  ctx.stroke(); // head
  ctx.beginPath();
  ctx.moveTo(-0.205, -0.94);
  ctx.lineTo(-0.18, -0.96);
  ctx.stroke(); // nose tilted up: looking at the sky

  // antenna + pennant in the wind
  ctx.beginPath();
  ctx.moveTo(-0.44, -0.58);
  ctx.lineTo(-0.46, -0.9);
  ctx.stroke();
  const wv = Math.sin(t * 3.1) * 0.025;
  ctx.fillStyle = AMBER;
  ctx.beginPath();
  ctx.moveTo(-0.46, -0.9);
  ctx.quadraticCurveTo(-0.53, -0.87 + wv, -0.6, -0.86 + wv * 1.6);
  ctx.lineTo(-0.455, -0.82);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/** short cream strokes standing on the limb around the rover, swaying */
function grass(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  R: number,
  ang: number,
  s: number,
  t: number,
  lw: number,
) {
  ctx.strokeStyle = INK;
  ctx.lineWidth = lw * 0.8;
  ctx.lineCap = "round";
  const span = (s * 3.2) / R,
    n = 26;
  for (let k = 0; k < n; k++) {
    const u = k / (n - 1) - 0.5,
      a = ang + u * span + Math.sin(k * 12.9) * 0.01;
    if (Math.abs(u * span * R) < s * 0.55) continue; // keep the rover clear
    const bx = cx + Math.cos(a) * R,
      by = cy + Math.sin(a) * R;
    const h = s * (0.07 + (0.1 * ((k * 37) % 7)) / 7) * (1 - Math.abs(u) * 1.1);
    if (h <= 1) continue;
    const nx = Math.cos(a),
      ny = Math.sin(a),
      tx = -ny,
      ty = nx;
    const sway = Math.sin(t * 1.6 + k * 0.7) * h * 0.25;
    for (const f of [-0.35, 0, 0.35]) {
      ctx.beginPath();
      ctx.moveTo(bx + tx * f * h * 0.3, by + ty * f * h * 0.3);
      ctx.quadraticCurveTo(
        bx + nx * h * 0.6 + tx * f * h * 0.4,
        by + ny * h * 0.6 + ty * f * h * 0.4,
        bx + nx * h + tx * (f * h * 0.6 + sway),
        by + ny * h + ty * (f * h * 0.6 + sway),
      );
      ctx.stroke();
    }
  }
}

/* ------------------------------------------------------------ shooting stars */

interface Meteor {
  x: number;
  y: number;
  vx: number;
  vy: number;
  len: number;
  age: number;
  life: number;
  comet: boolean;
  seed: number;
}

export class SkyMeteors {
  private list: Meteor[] = [];
  private next = 1.2;

  /** a meteor (or comet) starting at x, y travelling down-left */
  spawn(x: number, y: number, comet = false) {
    // heading down-left (canvas y grows downwards): 140°–155° from +x
    const a = Math.PI * (0.78 + Math.random() * 0.08),
      sp = comet ? 170 + Math.random() * 60 : 650 + Math.random() * 400;
    this.list.push({
      x,
      y,
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp,
      len: comet ? 170 + Math.random() * 70 : 150 + Math.random() * 130,
      age: 0,
      life: comet ? 3.2 : 0.75 + Math.random() * 0.4,
      comet,
      seed: Math.random() * 1000,
    });
  }

  /** advance and draw; `on` scales the ambient spawn rate (0 = none, e.g. when the hero is scrolled away) */
  step(
    ctx: CanvasRenderingContext2D,
    W: number,
    H: number,
    dt: number,
    on: number,
  ) {
    if (on > 0.05) {
      this.next -= dt;
      if (this.next <= 0) {
        this.spawn(
          W * (0.35 + Math.random() * 0.7),
          H * (-0.02 + Math.random() * 0.3),
          Math.random() < 0.18,
        );
        this.next = 2.2 + Math.random() * 3.8;
      }
    }
    this.list = this.list.filter((m) => (m.age += dt) < m.life);
    for (const m of this.list) {
      m.x += m.vx * dt;
      m.y += m.vy * dt;
      const k = m.age / m.life,
        fade = Math.min(1, k * 6) * (1 - k * k) * on;
      if (fade <= 0.01) continue;
      const sp = Math.hypot(m.vx, m.vy),
        ux = m.vx / sp,
        uy = m.vy / sp,
        nx = -uy,
        ny = ux;
      ctx.lineCap = "round";
      ctx.strokeStyle = INK;
      if (m.comet) {
        // engraved comet: a small outlined head with five fine diverging tail lines and stipple dust
        for (let j = -2; j <= 2; j++) {
          const spread = j * 0.07,
            L = m.len * (1 - Math.abs(j) * 0.16);
          ctx.globalAlpha = fade * (0.7 - Math.abs(j) * 0.15);
          ctx.lineWidth = j === 0 ? 1.3 : 0.8;
          ctx.beginPath();
          ctx.moveTo(m.x + nx * j * 1.6, m.y + ny * j * 1.6);
          ctx.quadraticCurveTo(
            m.x - ux * L * 0.5 + nx * L * spread * 0.4,
            m.y - uy * L * 0.5 + ny * L * spread * 0.4,
            m.x - ux * L + nx * L * spread,
            m.y - uy * L + ny * L * spread,
          );
          ctx.stroke();
        }
        ctx.fillStyle = INK;
        for (let d = 0; d < 22; d++) {
          const r = (m.seed * (d + 1) * 9.13) % 1,
            q = ((m.seed * (d + 3) * 4.71) % 1) - 0.5;
          ctx.globalAlpha = fade * 0.55 * (1 - r);
          ctx.beginPath();
          ctx.arc(
            m.x - ux * m.len * r * 0.9 + nx * q * m.len * 0.22 * r,
            m.y - uy * m.len * r * 0.9 + ny * q * m.len * 0.22 * r,
            0.8,
            0,
            TAU,
          );
          ctx.fill();
        }
        ctx.globalAlpha = fade;
        ctx.fillStyle = NAVY;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(m.x, m.y, 4, 0, TAU);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = INK;
        ctx.beginPath();
        ctx.arc(m.x, m.y, 1.6, 0, TAU);
        ctx.fill();
      } else {
        // tapered streak drawn as segments that thin out and fade towards the tail
        const segs = 10,
          L = m.len * clamp(k * 4, 0.2, 1);
        for (let j = 0; j < segs; j++) {
          const a0 = j / segs,
            a1 = (j + 1) / segs;
          ctx.globalAlpha = fade * (1 - a0) * 0.9;
          ctx.lineWidth = 2.1 * (1 - a0) + 0.3;
          ctx.beginPath();
          ctx.moveTo(m.x - ux * L * a0, m.y - uy * L * a0);
          ctx.lineTo(m.x - ux * L * a1, m.y - uy * L * a1);
          ctx.stroke();
        }
        ctx.fillStyle = INK;
        ctx.globalAlpha = fade;
        ctx.beginPath();
        ctx.arc(m.x, m.y, 1.4, 0, TAU);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }
}

/* ------------------------------------------------------------ night → dawn */

const DAWN_CYCLE = 34; // s: ~14 s night, dawn rises over 5 s, holds, then night returns

/** 0 = night, 1 = full dawn; the first dawn arrives ~7 s after the page opens */
export function dawnLevel(t: number) {
  const c = (t + 7) % DAWN_CYCLE;
  const k = (a: number, b: number) => clamp((c - a) / (b - a), 0, 1);
  const up = k(14, 19),
    down = k(28, 33);
  const s = (x: number) => x * x * (3 - 2 * x);
  return s(up) * (1 - s(down));
}

/**
 * Sunrise seen from orbit (draw before the planet): the sun climbs out from behind the limb at `sunAng`
 * with a soft glare and a few thin diffraction spikes. Pair with drawDawnLimb() after the planet.
 */
export function drawDawn(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  cx: number,
  cy: number,
  R: number,
  k: number,
  t: number,
  sunAng: number,
) {
  if (k <= 0.01) return;
  const rise = R * (0.985 + 0.05 * k),
    sx = cx + Math.cos(sunAng) * rise,
    sy = cy + Math.sin(sunAng) * rise;
  const s = Math.min(W, H);
  ctx.save();
  for (const [rr, a] of [
    [s * 0.55, 0.16],
    [s * 0.22, 0.32],
    [s * 0.07, 0.75],
  ] as const) {
    const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, rr);
    g.addColorStop(0, `rgba(255,246,228,${a * k})`);
    g.addColorStop(0.4, `rgba(255,196,130,${a * 0.4 * k})`);
    g.addColorStop(1, "rgba(255,170,90,0)");
    ctx.fillStyle = g;
    ctx.fillRect(sx - rr, sy - rr, rr * 2, rr * 2);
  }
  // diffraction spikes, slowly breathing
  ctx.lineCap = "round";
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI + 0.26,
      L =
        s * (i % 3 === 0 ? 0.32 : 0.16) * (0.92 + 0.08 * Math.sin(t * 1.3 + i));
    const g = ctx.createLinearGradient(
      sx - Math.cos(a) * L,
      sy - Math.sin(a) * L,
      sx + Math.cos(a) * L,
      sy + Math.sin(a) * L,
    );
    g.addColorStop(0, "rgba(255,240,220,0)");
    g.addColorStop(0.5, `rgba(255,244,230,${0.55 * k})`);
    g.addColorStop(1, "rgba(255,240,220,0)");
    ctx.strokeStyle = g;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(sx - Math.cos(a) * L, sy - Math.sin(a) * L);
    ctx.lineTo(sx + Math.cos(a) * L, sy + Math.sin(a) * L);
    ctx.stroke();
  }
  ctx.fillStyle = `rgba(255,252,244,${k})`;
  ctx.beginPath();
  ctx.arc(sx, sy, Math.max(3, s * 0.008), 0, TAU);
  ctx.fill();
  ctx.restore();
}

/** the thin atmosphere lighting up along the limb near the rising sun (draw after the planet) */
export function drawDawnLimb(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  R: number,
  k: number,
  sunAng: number,
) {
  if (k <= 0.01) return;
  ctx.save();
  ctx.lineCap = "round";
  const span = 0.9,
    n = 24;
  for (let j = 0; j < n; j++) {
    const u = (j / n) * 2 - 1,
      a0 = sunAng + u * span,
      a1 = sunAng + (u + 2 / n) * span,
      d = Math.abs(u + 1 / n);
    const warm = Math.max(0, 1 - d * 2.2);
    ctx.strokeStyle = `rgba(${(255 * warm + 120 * (1 - warm)) | 0},${(170 * warm + 190 * (1 - warm)) | 0},${(110 * warm + 255 * (1 - warm)) | 0},${k * (1 - d) * 0.9})`;
    ctx.lineWidth = Math.max(1.5, R * 0.012) * (1 - d * 0.6);
    ctx.beginPath();
    ctx.arc(cx, cy, R * 1.004, a0, a1);
    ctx.stroke();
  }
  ctx.restore();
}
