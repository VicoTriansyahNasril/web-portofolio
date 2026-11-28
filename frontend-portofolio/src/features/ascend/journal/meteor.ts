/**
 * Realistic meteors for the journal night skies (camp hero and the log list).
 * A meteor is a straight, fast streak: the head brightens as it enters the air,
 * flares once, sheds a few fragments and burns out before reaching the ground,
 * leaving a faint persistent train that drifts and fades.
 */
import { TAU } from "../engine/math";

export type Meteor = {
  x: number;
  y: number;
  /** unit direction */
  dx: number;
  dy: number;
  /** px per second */
  speed: number;
  /** seconds of visible flight */
  life: number;
  t0: number;
  /** 1 = ordinary shooting star, ~2.5 = fireball */
  size: number;
};

const rnd = (a: number, b: number) => a + Math.random() * (b - a);

/** a meteor starting at (x, y), heading down-left or down-right */
export function spawnMeteor(
  x: number,
  y: number,
  t: number,
  scale: number,
  size = 1,
  dir?: -1 | 1,
): Meteor {
  const side = dir ?? (Math.random() < 0.5 ? -1 : 1);
  const a = rnd(0.32, 0.7); // radians below horizontal
  return {
    x,
    y,
    dx: Math.cos(a) * side,
    dy: Math.sin(a),
    speed: rnd(780, 1150) * Math.max(0.6, scale) * (size > 1.5 ? 0.7 : 1),
    life: rnd(0.55, 0.95) * (size > 1.5 ? 1.8 : 1),
    t0: t,
    size,
  };
}

/** brightness over the flight: quick rise, a flare near the end, burn-out */
function light(k: number) {
  const base = Math.sin(Math.PI * Math.pow(k, 0.75));
  const flare = Math.exp(-((k - 0.72) ** 2) / 0.004) * 0.9;
  return Math.min(1.6, base + flare);
}

/** draws all meteors; returns false once a meteor (and its train) is gone */
export function drawMeteors(
  x: CanvasRenderingContext2D,
  meteors: Meteor[],
  t: number,
  /** sky brightness 0 (night) … 1 (day): meteors fade out at dawn */
  day = 0,
) {
  const vis = 1 - day * 0.85;
  x.save();
  x.globalCompositeOperation = "lighter";
  x.lineCap = "round";
  for (let i = meteors.length - 1; i >= 0; i--) {
    const m = meteors[i];
    const el = t - m.t0;
    // a meteor spawned by a click can be a hair "in the future" relative to
    // the frame clock; skip it this frame (a negative age would be NaN below)
    if (!(el >= 0) || !Number.isFinite(m.x + m.y + m.speed + m.life)) continue;
    const k = el / m.life;
    const trainLife = 1.6 * m.size;
    if (k > 1 + trainLife / m.life) {
      meteors.splice(i, 1);
      continue;
    }
    const kk = Math.min(1, k);
    const dist = m.speed * m.life * kk;
    const hx = m.x + m.dx * dist,
      hy = m.y + m.dy * dist;

    // persistent train: faint, wider, drifting a little, fading after burn-out
    const trainA =
      (k < 1 ? 0.5 * kk : 0.5 * (1 - (el - m.life) / trainLife)) *
      0.1 *
      m.size *
      vis;
    if (trainA > 0.003) {
      const drift = Math.max(0, el - m.life) * 6;
      const sx = m.x + m.dx * dist * 0.25,
        sy = m.y + m.dy * dist * 0.25 + drift;
      const g = x.createLinearGradient(sx, sy, hx, hy + drift);
      g.addColorStop(0, "rgba(120,200,170,0)");
      g.addColorStop(0.7, `rgba(150,215,190,${trainA})`);
      g.addColorStop(1, "rgba(150,215,190,0)");
      x.strokeStyle = g;
      x.lineWidth = 3 * m.size;
      x.beginPath();
      x.moveTo(sx, sy);
      x.lineTo(hx, hy + drift);
      x.stroke();
    }
    if (k >= 1) continue;

    const b = light(k) * vis;
    // tail: tapered wedge, longest around the flare
    const tail = Math.min(dist, (90 + 160 * kk) * m.size * Math.max(0.6, b));
    const tx = hx - m.dx * tail,
      ty = hy - m.dy * tail;
    const w = (1.1 + 1.4 * b) * m.size;
    const nx = -m.dy,
      ny = m.dx;
    const g = x.createLinearGradient(hx, hy, tx, ty);
    g.addColorStop(0, `rgba(255,255,255,${Math.min(1, 0.95 * b)})`);
    g.addColorStop(0.12, `rgba(210,255,230,${0.6 * b})`); // ionised oxygen green
    g.addColorStop(0.45, `rgba(255,190,120,${0.22 * b})`); // sodium orange
    g.addColorStop(1, "rgba(255,160,90,0)");
    x.fillStyle = g;
    x.beginPath();
    x.moveTo(hx + nx * w, hy + ny * w);
    x.lineTo(tx, ty);
    x.lineTo(hx - nx * w, hy - ny * w);
    x.closePath();
    x.fill();

    // head glow
    const r = (5 + 9 * b) * m.size;
    const hg = x.createRadialGradient(hx, hy, 0, hx, hy, r);
    hg.addColorStop(0, `rgba(255,255,255,${Math.min(1, b)})`);
    hg.addColorStop(0.25, `rgba(220,255,235,${0.45 * b})`);
    hg.addColorStop(1, "rgba(180,255,220,0)");
    x.fillStyle = hg;
    x.beginPath();
    x.arc(hx, hy, r, 0, TAU);
    x.fill();

    // fragments shed after the flare
    if (k > 0.72) {
      const fk = (k - 0.72) / 0.28;
      for (let j = 0; j < 2 + Math.round(m.size * 2); j++) {
        const spread = (j % 2 ? 1 : -1) * (4 + j * 3) * m.size * fk;
        const lag = (10 + j * 14) * m.size * fk;
        const fx = hx - m.dx * lag + nx * spread,
          fy = hy - m.dy * lag + ny * spread;
        x.fillStyle = `rgba(255,${200 + j * 10},150,${0.7 * (1 - fk)})`;
        x.beginPath();
        x.arc(fx, fy, 1.1 * m.size, 0, TAU);
        x.fill();
      }
    }
  }
  x.restore();
}
