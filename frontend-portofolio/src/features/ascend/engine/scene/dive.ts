/** Planet dive + hyperspace streaks on the warp overlay, before handing over to the project page. */
import { TAU, clamp, ease, lerp } from "../math";
import { drawPlanet } from "../planets";
import type { BodyKey } from "../bodies";

const DUR = 950;

export function runDive(
  c: HTMLCanvasElement,
  W: number,
  H: number,
  origin: { x: number; y: number; r: number },
  key: BodyKey,
  t0: number,
  onOpen: () => void,
  onDone: () => void,
) {
  const d = Math.min(devicePixelRatio || 1, 2);
  c.width = W * d;
  c.height = H * d;
  const x = c.getContext("2d")!;
  x.setTransform(d, 0, 0, d, 0, 0);
  c.classList.add("on");
  const streaks = Array.from({ length: 220 }, () => ({
    a: Math.random() * TAU,
    d: Math.random(),
    s: 0.5 + Math.random() * 1.5,
  }));
  const start = performance.now();
  const step = (now: number) => {
    const k = clamp((now - start) / DUR, 0, 1),
      e = k * k;
    x.clearRect(0, 0, W, H);
    x.fillStyle = `rgba(7,8,15,${Math.min(1, k * 1.6)})`;
    x.fillRect(0, 0, W, H);
    for (const s of streaks) {
      const r0 = s.d * Math.hypot(W, H) * 0.6 * (0.2 + e * 1.4),
        len = e * 220 * s.s;
      const px = origin.x + Math.cos(s.a) * r0,
        py = origin.y + Math.sin(s.a) * r0;
      x.strokeStyle = `rgba(236,232,223,${0.15 + 0.6 * e})`;
      x.lineWidth = s.s;
      x.beginPath();
      x.moveTo(px, py);
      x.lineTo(px + Math.cos(s.a) * len, py + Math.sin(s.a) * len);
      x.stroke();
    }
    drawPlanet(
      x,
      key,
      lerp(origin.x, W / 2, ease(k)),
      lerp(origin.y, H / 2, ease(k)),
      origin.r * (1 + e * 6),
      (now - t0) / 1000,
    );
    if (k > 0.75) {
      x.fillStyle = `rgba(7,8,15,${(k - 0.75) / 0.25})`;
      x.fillRect(0, 0, W, H);
    }
    if (k < 1) requestAnimationFrame(step);
    else {
      onOpen();
      setTimeout(() => {
        c.classList.remove("on");
        x.clearRect(0, 0, W, H);
        onDone();
      }, 400);
    }
  };
  requestAnimationFrame(step);
}
