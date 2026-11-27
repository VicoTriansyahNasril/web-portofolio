/**
 * The end of the fly-through: landing on a home planet (a horizon with a sunrise on its limb), then the
 * descent into a dusk sky with mountain ridges and city lights.
 */
import { TAU, clamp, ease, sm } from "../math";

interface CityLight {
  x: number;
  y: number;
  r: number;
  p: number;
  w: boolean;
}

/** dusk sky behind everything once the descent starts (dsc 0..1) */
export function drawDuskSky(
  cx: CanvasRenderingContext2D,
  W: number,
  H: number,
  dsc: number,
) {
  if (dsc <= 0) return;
  cx.globalAlpha = dsc;
  const sk = cx.createLinearGradient(0, 0, 0, H);
  sk.addColorStop(0, "#070b1b");
  sk.addColorStop(0.5, "#0f1a36");
  sk.addColorStop(0.82, "#1c2748");
  sk.addColorStop(1, "#3a2b3e");
  cx.fillStyle = sk;
  cx.fillRect(0, 0, W, H);
  const hg = cx.createRadialGradient(
    W * 0.5,
    H * 1.08,
    0,
    W * 0.5,
    H * 1.08,
    W * 0.62,
  );
  hg.addColorStop(0, "rgba(232,150,90,.42)");
  hg.addColorStop(0.5, "rgba(201,119,79,.12)");
  hg.addColorStop(1, "rgba(201,119,79,0)");
  cx.fillStyle = hg;
  cx.fillRect(0, 0, W, H);
  cx.globalAlpha = 1;
}

/** home planet horizon rising with a sunrise on its limb (after 0..1, post = screens past the landing) */
export function drawHorizon(
  cx: CanvasRenderingContext2D,
  W: number,
  H: number,
  t: number,
  mx: number,
  after: number,
  post: number,
  eF: number,
) {
  if (after <= 0) return;
  const ha = after * (1 - sm(0.3, 2.2, post) * 0.82) * eF;
  const rise = ease(after) * H * 0.44 - ease(clamp(post / 2.2, 0, 1)) * H * 0.3;
  const R = Math.max(W, H) * 1.35,
    hx = W * 0.5 + mx * 25,
    hy = H + R - rise,
    top = hy - R;
  const sunx = W * 0.2 + mx * 12,
    suny = top + 4;
  const sg = cx.createRadialGradient(sunx, suny, 0, sunx, suny, W * 0.55);
  sg.addColorStop(0, `rgba(255,228,184,${0.6 * ha})`);
  sg.addColorStop(0.22, `rgba(224,164,88,${0.26 * ha})`);
  sg.addColorStop(1, "rgba(224,164,88,0)");
  cx.fillStyle = sg;
  cx.fillRect(0, 0, W, H);
  const ag = cx.createRadialGradient(hx, hy, R * 0.99, hx, hy, R * 1.07);
  ag.addColorStop(0, `rgba(160,200,250,${0.85 * ha})`);
  ag.addColorStop(0.3, `rgba(110,160,235,${0.32 * ha})`);
  ag.addColorStop(1, "rgba(110,160,235,0)");
  cx.fillStyle = ag;
  cx.beginPath();
  cx.arc(hx, hy, R * 1.07, 0, TAU);
  cx.fill();
  cx.save();
  cx.beginPath();
  cx.arc(hx, hy, R, 0, TAU);
  cx.clip();
  cx.globalAlpha = Math.min(1, after * 1.6) * eF;
  const g2 = cx.createLinearGradient(0, top, 0, top + H * 0.6);
  g2.addColorStop(0, "#6a97d4");
  g2.addColorStop(0.07, "#2d5594");
  g2.addColorStop(0.4, "#132544");
  g2.addColorStop(1, "#080c18");
  cx.fillStyle = g2;
  cx.fillRect(0, top, W, H * 1.3);
  const offX = (t * 9) % (W * 1.4),
    base0 = cx.globalAlpha;
  (
    [
      [0.08, 0.045, 0.3, 0.022],
      [0.52, 0.075, 0.38, 0.034],
      [0.93, 0.035, 0.24, 0.018],
      [0.3, 0.15, 0.34, 0.05],
      [0.75, 0.2, 0.28, 0.06],
    ] as const
  ).forEach(([u, v, a, b]) => {
    const ex = ((u * W * 1.4 + offX) % (W * 1.4)) - W * 0.2,
      ey = top + v * H,
      rx = a * W * 0.5,
      ry = b * H * 1.4;
    cx.save();
    cx.translate(ex, ey);
    cx.scale(1, ry / rx);
    const g = cx.createRadialGradient(0, 0, 0, 0, 0, rx);
    g.addColorStop(0, "rgba(92,128,96,.55)");
    g.addColorStop(0.55, "rgba(80,115,88,.3)");
    g.addColorStop(1, "rgba(70,100,80,0)");
    cx.globalAlpha = base0 * clamp(v * 6, 0.35, 1);
    cx.fillStyle = g;
    cx.beginPath();
    cx.arc(0, 0, rx, 0, TAU);
    cx.fill();
    cx.restore();
  });
  (
    [
      [0.2, 0.028, 0.26],
      [0.68, 0.06, 0.3],
      [0.45, 0.11, 0.22],
      [0.05, 0.13, 0.18],
    ] as const
  ).forEach(([u, v, a]) => {
    const ex = ((u * W * 1.4 + offX * 1.3) % (W * 1.4)) - W * 0.2,
      ey = top + v * H,
      rx = a * W * 0.5;
    cx.save();
    cx.translate(ex, ey);
    cx.scale(1, 0.022);
    const g = cx.createRadialGradient(0, 0, 0, 0, 0, rx);
    g.addColorStop(0, "rgba(255,255,255,.5)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    cx.globalAlpha = base0;
    cx.fillStyle = g;
    cx.beginPath();
    cx.arc(0, 0, rx, 0, TAU);
    cx.fill();
    cx.restore();
  });
  cx.globalAlpha = base0;
  const ns = cx.createLinearGradient(0, 0, W, 0);
  ns.addColorStop(0, "rgba(8,12,24,0)");
  ns.addColorStop(0.55, "rgba(8,12,24,.15)");
  ns.addColorStop(1, "rgba(8,12,24,.6)");
  cx.fillStyle = ns;
  cx.fillRect(0, top, W, H * 1.3);
  cx.restore();
  cx.globalAlpha = 1;
  const lg = cx.createLinearGradient(0, 0, W, 0);
  lg.addColorStop(0, `rgba(255,214,160,${0.95 * ha})`);
  lg.addColorStop(0.5, `rgba(205,228,255,${0.7 * ha})`);
  lg.addColorStop(1, `rgba(150,190,250,${0.3 * ha})`);
  cx.strokeStyle = lg;
  cx.lineWidth = 2;
  cx.beginPath();
  cx.arc(hx, hy, R, Math.PI * 1.02, Math.PI * 1.98);
  cx.stroke();
}

/** mountains + city lights rising after the landing */
export class Ground {
  private lights: CityLight[] = [];
  constructor() {
    for (let i = 0; i < 340; i++)
      this.lights.push({
        x: Math.random(),
        y: Math.pow(Math.random(), 0.7),
        r: Math.random() < 0.12 ? 1.5 : 0.5 + Math.random() * 0.7,
        p: Math.random() * TAU,
        w: Math.random() < 0.25,
      });
  }
  private ridge(x: number, base: number, amp: number, f: number, ph: number) {
    const pk = (v: number) => 1 - Math.abs(Math.sin(v));
    return (
      base -
      amp *
        (0.55 * pk(x * f + ph) +
          0.28 * pk(x * f * 2.3 + ph * 1.7) +
          0.1 * pk(x * f * 5.9 + ph * 0.3) +
          0.07 * Math.sin(x * f * 13 + ph))
    );
  }
  draw(
    cx: CanvasRenderingContext2D,
    W: number,
    H: number,
    t: number,
    mx: number,
    d: number,
  ) {
    const lift = (1 - ease(d)) * H * 0.3,
      px = mx * 30;
    const back = (x: number) =>
      this.ridge(x, H * 0.8 + lift, H * 0.2, 0.0042, 1.3);
    const front = (x: number) =>
      this.ridge(x, H * 0.9 + lift, H * 0.13, 0.0068, 4.2);
    cx.globalAlpha = Math.min(1, d * 2.5);
    cx.beginPath();
    cx.moveTo(0, H);
    for (let x = 0; x <= W; x += 8) cx.lineTo(x, back(x + px * 0.4));
    cx.lineTo(W, H);
    cx.closePath();
    const bg = cx.createLinearGradient(0, H * 0.6, 0, H);
    bg.addColorStop(0, "#1a2140");
    bg.addColorStop(1, "#0c1024");
    cx.fillStyle = bg;
    cx.fill();
    cx.strokeStyle = "rgba(232,170,120,.18)";
    cx.lineWidth = 1;
    cx.beginPath();
    for (let x = 0; x <= W; x += 8) {
      const y = back(x + px * 0.4);
      if (x) cx.lineTo(x, y);
      else cx.moveTo(x, y);
    }
    cx.stroke();
    cx.beginPath();
    cx.moveTo(0, H);
    for (let x = 0; x <= W; x += 8) cx.lineTo(x, front(x + px));
    cx.lineTo(W, H);
    cx.closePath();
    cx.fillStyle = "#070a15";
    cx.fill();
    const cg = cx.createLinearGradient(0, H * 0.82, 0, H);
    cg.addColorStop(0, "rgba(233,163,95,0)");
    cg.addColorStop(1, `rgba(233,163,95,${0.1 * d})`);
    cx.fillStyle = cg;
    cx.fillRect(0, H * 0.82, W, H * 0.18);
    for (const L of this.lights) {
      const x = L.x * W,
        top = front(x + px) + 6;
      if (top >= H) continue;
      const y = top + L.y * (H - top);
      cx.globalAlpha =
        d *
        (0.62 + 0.33 * Math.sin(t * (L.w ? 2.4 : 0.7) + L.p)) *
        clamp((y - top) / 30, 0, 1);
      cx.fillStyle = L.w ? "#f6d79a" : "#e9a35f";
      cx.beginPath();
      cx.arc(x, y, L.r, 0, TAU);
      cx.fill();
    }
    cx.globalAlpha = 1;
  }
}
