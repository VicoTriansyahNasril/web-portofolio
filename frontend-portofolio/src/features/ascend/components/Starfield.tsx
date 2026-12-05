/** Quiet twinkling starfield for pages without the orbit scene (project page, 404). */
import { useEffect, useRef } from "react";
import { TAU, prefersReducedMotion } from "../engine/math";

export default function Starfield() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current!,
      x = cv.getContext("2d")!;
    const stars = Array.from({ length: 220 }, () => ({
      x: Math.random(),
      y: Math.random(),
      r: Math.random() < 0.06 ? 1.6 : 0.4 + Math.random() * 0.8,
      p: Math.random() * TAU,
    }));
    let w = 0,
      h = 0,
      raf = 0;
    const fit = () => {
      const d = Math.min(devicePixelRatio || 1, 1.5);
      w = innerWidth;
      h = innerHeight;
      cv.width = w * d;
      cv.height = h * d;
      x.setTransform(d, 0, 0, d, 0, 0);
    };
    fit();
    addEventListener("resize", fit);
    const still = prefersReducedMotion();
    const draw = (now: number) => {
      const t = now / 1000;
      x.clearRect(0, 0, w, h);
      x.fillStyle = "#ece8df";
      for (const s of stars) {
        x.globalAlpha =
          0.3 + 0.45 * (still ? 0.5 : Math.sin(t * 1.1 + s.p) * 0.5 + 0.5);
        x.beginPath();
        x.arc(s.x * w, s.y * h, s.r, 0, TAU);
        x.fill();
      }
      if (!still) raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(raf);
      removeEventListener("resize", fit);
    };
  }, []);
  return <canvas ref={ref} className="starfield" aria-hidden="true" />;
}
