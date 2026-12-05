/** Parallax star field: twinkles, stretches into warp streaks between planets, drifts during the landing. */
import { TAU } from "../math";

interface Star {
  x: number;
  y: number;
  z: number;
  r: number;
  p: number;
}

export interface StarState {
  t: number;
  sy: number;
  mx: number;
  my: number;
  /** 0..1 landing progress, descent sky, dawn level */
  after: number;
  dsc: number;
  dawn: number;
  /** 0..1 warp streak strength, streaks point away from wc */
  warp: number;
  wc: readonly [number, number];
  drift: number;
}

export class Starfield {
  private stars: Star[] = [];
  constructor(count = 260) {
    for (let i = 0; i < count; i++)
      this.stars.push({
        x: Math.random(),
        y: Math.random(),
        z: 0.2 + Math.random() * 0.8,
        r: Math.random() < 0.06 ? 1.8 : 0.5 + Math.random() * 0.9,
        p: Math.random() * TAU,
      });
  }

  draw(cx: CanvasRenderingContext2D, W: number, H: number, s: StarState) {
    const { t, sy, mx, my, after, dsc, dawn, warp, wc, drift } = s;
    cx.fillStyle = "#ece8df";
    for (const st of this.stars) {
      const bx = (((st.x * W - mx * 40 * st.z - sy * 0.03 * st.z) % W) + W) % W,
        by = (((st.y * H - my * 30 * st.z - drift * st.z) % H) + H) % H;
      cx.globalAlpha =
        (0.35 + 0.5 * Math.sin(t * 1.1 + st.p)) *
        (1 - after * 0.45) *
        (1 - dsc * (st.z > 0.6 ? 0.55 : 0.9)) *
        (1 - dawn * 0.6);
      if (warp > 0.02) {
        const dx = bx - wc[0],
          dy = by - wc[1],
          len = warp * st.z * 60,
          n = Math.hypot(dx, dy) || 1;
        cx.strokeStyle = `rgba(236,232,223,${0.5 * warp})`;
        cx.lineWidth = st.r;
        cx.beginPath();
        cx.moveTo(bx, by);
        cx.lineTo(bx + (dx / n) * len, by + (dy / n) * len);
        cx.stroke();
      }
      cx.beginPath();
      cx.arc(bx, by, st.r, 0, TAU);
      cx.fill();
    }
    cx.globalAlpha = 1;
  }
}
