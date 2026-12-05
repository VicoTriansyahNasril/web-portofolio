/**
 * Loading intro: a real preload (data, fonts, every project cover). Each cover that finishes loading lights
 * its planet up on its orbit; when everything is in, planets spiral into the sun, it flares, and stars streak
 * outward as the hero is revealed. Shown once per SPA session; repeat visits in the same tab are shorter.
 */
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { TAU, clamp, ease } from "../engine/math";
import { markIntroShown } from "../engine/introState";
import { drawPlanet, drawSun } from "../engine/planets";
import type { ProjectView } from "../useAscendData";

interface Props {
  name: string;
  projects: ProjectView[];
  covers: string[];
  dataReady: boolean;
  onDone: () => void;
}

export default function Intro({
  name,
  projects,
  covers,
  dataReady,
  onDone,
}: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const cvRef = useRef<HTMLCanvasElement>(null);
  const pctRef = useRef<HTMLSpanElement>(null);
  const statRef = useRef<HTMLSpanElement>(null);
  const [phase, setPhase] = useState<"load" | "warp" | "off">("load");
  // portal host: the layout root (so the overlay stacks above the fixed nav). Resolved after mount so the
  // container never changes afterwards — a changing portal container would remount the canvas under us.
  const [host, setHost] = useState<HTMLElement | null>(null);
  useEffect(() => {
    setHost(document.getElementById("asc-root") ?? document.body);
  }, []);
  const live = useRef({ dataReady, projects, covers, onDone });
  live.current = { dataReady, projects, covers, onDone };

  useEffect(() => {
    if (!host || !cvRef.current) return;
    const cv = cvRef.current,
      x = cv.getContext("2d")!;
    let w = 0,
      h = 0,
      raf = 0;
    const fit = () => {
      const d = Math.min(devicePixelRatio || 1, 2);
      w = innerWidth;
      h = innerHeight;
      cv.width = w * d;
      cv.height = h * d;
      x.setTransform(d, 0, 0, d, 0, 0);
    };
    fit();
    addEventListener("resize", fit);
    const MIN = sessionStorage.getItem("asc-seen") ? 1000 : 2300,
      HARD = 7000;
    const start = performance.now();
    let fontsOk = false;
    void (document.fonts ? document.fonts.ready : Promise.resolve()).then(
      () => {
        fontsOk = true;
      },
    );
    const imgDone = new Map<string, boolean>();
    const ensureImages = () =>
      live.current.covers.forEach((src) => {
        if (imgDone.has(src)) return;
        imgDone.set(src, false);
        const im = new Image();
        im.onload = im.onerror = () => imgDone.set(src, true);
        im.src = src;
      });
    const born: number[] = [];
    let shown = 0,
      ph: "load" | "ignite" | "warp" = "load",
      pt = 0,
      done = false;
    const dust = Array.from({ length: 170 }, () => ({
      a: Math.random() * TAU,
      d: 0.08 + Math.random() * 0.95,
      s: 0.4 + Math.random() * 1.1,
      p: Math.random() * TAU,
    }));
    document.body.style.overflow = "hidden";

    const frame = (now: number) => {
      const { projects: P, covers: Cv, dataReady: ready } = live.current;
      ensureImages();
      const N = P.length,
        t = (now - start) / 1000;
      const loadedCovers = Cv.filter((s) => imgDone.get(s)).length;
      const real = ready
        ? (loadedCovers + (fontsOk ? 1 : 0) + 1) / (Cv.length + 2)
        : 0.15 * Math.min(1, t);
      const gate = Math.min(1, (now - start) / MIN);
      let target = Math.min(real, gate);
      if (now - start > HARD) target = 1;
      shown += (target - shown) * 0.07;
      if (target >= 1 && shown > 0.996) shown = 1;
      if (pctRef.current)
        pctRef.current.textContent = String(Math.floor(shown * 100)).padStart(
          3,
          "0",
        );
      const cx0 = w * 0.5,
        cy0 = h * 0.48,
        base = Math.min(w, h) * 0.3;
      const ign =
        ph === "ignite" ? Math.min(1, (now - pt) / 750) : ph === "warp" ? 1 : 0;
      const wp = ph === "warp" ? Math.min(1, (now - pt) / 750) : 0;
      x.clearRect(0, 0, w, h);
      x.fillStyle = "#ece8df";
      for (const s of dust) {
        const r = s.d * Math.hypot(w, h) * 0.55 * (1 + wp * wp * 3);
        const px = cx0 + Math.cos(s.a) * r,
          py = cy0 + Math.sin(s.a) * r * 0.8;
        x.globalAlpha =
          (0.45 + 0.35 * Math.sin(t * 1.4 + s.p)) * (1 - wp * 0.3);
        if (wp > 0) {
          const L = wp * wp * 160 * s.s;
          x.strokeStyle = `rgba(236,232,223,${0.65 * wp})`;
          x.lineWidth = s.s;
          x.beginPath();
          x.moveTo(px, py);
          x.lineTo(px + Math.cos(s.a) * L, py + Math.sin(s.a) * L * 0.8);
          x.stroke();
        }
        x.beginPath();
        x.arc(px, py, s.s * 0.8, 0, TAU);
        x.fill();
      }
      x.globalAlpha = 1;
      const pull = ease(ign);
      P.forEach((p, i) => {
        const orbit = 0.45 + (N > 1 ? i / (N - 1) : 0.5) * 0.85;
        const prog = clamp(shown * (N + 1.2) - i * 0.85, 0, 1);
        if (prog <= 0) return;
        const oa = 1 - pull;
        if (oa > 0) {
          x.save();
          x.translate(cx0, cy0);
          x.scale(1, 0.42);
          x.beginPath();
          x.arc(
            0,
            0,
            base * orbit * (1 - pull * 0.6),
            -Math.PI / 2,
            -Math.PI / 2 + TAU * ease(prog),
          );
          x.restore();
          x.strokeStyle = `rgba(236,232,223,${0.16 * oa})`;
          x.lineWidth = 1;
          x.stroke();
        }
        if (prog >= 0.6) {
          if (!born[i]) born[i] = now;
          const b = ease(Math.min(1, (now - born[i]) / 600));
          const a = t * (0.4 / orbit) + i * 1.1 + pull * 3,
            rr = base * orbit * (1 - pull);
          const pr = Math.min(w, h) * 0.045 * b * (1 - pull * 0.85);
          if (pr > 0.5)
            drawPlanet(
              x,
              p.body,
              cx0 + Math.cos(a) * rr,
              cy0 + Math.sin(a) * rr * 0.42,
              pr,
              t,
            );
        }
      });
      const flare = ph === "ignite" ? Math.sin(ign * Math.PI) * 1.8 : 0;
      drawSun(
        x,
        cx0,
        cy0,
        Math.min(w, h) * (0.018 + 0.032 * shown) * (1 + flare) * (1 - wp),
      );
      if (statRef.current)
        statRef.current.textContent =
          ph === "load"
            ? shown < 0.12
              ? "MENYALAKAN MATAHARI"
              : shown < 1
                ? `MEMETAKAN ${N} DUNIA`
                : "SEMUA DUNIA SIAP"
            : ph === "ignite"
              ? "MENYATUKAN ORBIT"
              : "MELUNCUR";
      const lastBorn = born.length ? Math.max(...born.filter(Boolean)) : 0;
      if (ph === "load" && shown >= 1 && now - lastBorn > 450) {
        ph = "ignite";
        pt = now;
      } else if (ph === "ignite" && ign >= 1) {
        ph = "warp";
        pt = now;
        setPhase("warp");
      } else if (ph === "warp" && wp > 0.55 && !done) {
        done = true;
        markIntroShown();
        sessionStorage.setItem("asc-seen", "1");
        document.body.style.overflow = "";
        setPhase("off");
        live.current.onDone();
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      removeEventListener("resize", fit);
      document.body.style.overflow = "";
    };
  }, [host]);

  if (!host) return null;
  return createPortal(
    <div
      ref={ref}
      className={`intro${phase === "warp" ? " warp" : ""}${phase === "off" ? " warp off" : ""}`}
      aria-hidden={phase === "off"}
    >
      <canvas ref={cvRef} />
      <div className="ui">
        <div className="row">
          <div className="name">
            <span>{name}</span>
          </div>
          <span className="mono" ref={statRef}>
            MENYALAKAN MATAHARI
          </span>
        </div>
        <div />
        <div className="row">
          <div className="pct">
            <span ref={pctRef}>000</span>
            <small>%</small>
          </div>
          <div className="worlds">
            {projects.map((p) => (
              <span
                key={p.id}
                className="ok"
                style={{ ["--c" as string]: p.color }}
              >
                {p.title}
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>,
    host,
  );
}
