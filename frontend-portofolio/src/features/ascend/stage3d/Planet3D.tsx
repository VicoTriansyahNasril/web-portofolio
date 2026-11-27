/**
 * A single planet that the visitor can click and turn (project page header). Drawn by the 3D stage when it
 * can, otherwise by the 2D renderer on its own canvas. The planet follows the wrapper's box, so the CSS
 * entrance animation (scale + fade) still applies to the 3D planet.
 *
 * The 3D canvas and the inspect controls are position: fixed, so they are rendered into the page root
 * (`.asc`) rather than inside the animated (transformed) header, which would offset them.
 */
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { DEFAULT_LIGHT, type BodyKey } from "../engine/bodies";
import { acquireWorlds, drawPlanet, releaseWorlds } from "../engine/planets";
import { prefersReducedMotion } from "../engine/math";
import { FocusStage } from "./FocusStage";
import { unlockAll } from "./scrollLock";

interface Props {
  body: BodyKey;
  /** the project's name, for the button label */
  label: string;
  className?: string;
}

/** planet radius relative to the wrapper width (matches the previous 2D drawing: 88 of 320) */
const R_OF_WIDTH = 0.275;

export default function Planet3D({ body, label, className }: Props) {
  const wrap = useRef<HTMLDivElement>(null);
  const flat = useRef<HTMLCanvasElement>(null);
  const stage = useRef<HTMLCanvasElement>(null);
  const front = useRef<HTMLCanvasElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const tip = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  const close = useRef<HTMLButtonElement>(null);
  const [host, setHost] = useState<Element | null>(null);

  useEffect(() => {
    setHost(wrap.current?.closest(".asc") ?? document.body);
  }, []);

  useEffect(() => {
    if (!host || !wrap.current || !flat.current) return;
    const dom = {
      stage: stage.current!,
      front: front.current!,
      button: button.current!,
      tip: tip.current!,
      bar: bar.current!,
      close: close.current!,
    };
    const fx = new FocusStage(dom, [body], {
      reduce: prefersReducedMotion(),
      disabled: false,
    });
    void acquireWorlds();
    const x = flat.current.getContext("2d");
    x?.setTransform(2, 0, 0, 2, 0, 0);
    const onClick = (e: MouseEvent) => {
      if (fx.click(e)) e.preventDefault();
    };
    const onMove = (e: PointerEvent) => fx.hover(e);
    addEventListener("click", onClick);
    addEventListener("pointermove", onMove, { passive: true });
    const t0 = performance.now();
    let last = t0,
      raf = 0;
    const frame = (now: number) => {
      const el = wrap.current;
      if (!el) return;
      const t = (now - t0) / 1000,
        dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const box = el.getBoundingClientRect(),
        alpha = +getComputedStyle(el).opacity || 0,
        onScreen = box.bottom > 0 && box.top < innerHeight && box.width > 0;
      fx.step(dt);
      const drawn = fx.show(
        onScreen
          ? {
              body,
              x: box.left + box.width / 2,
              y: box.top + box.height / 2,
              r: box.width * R_OF_WIDTH,
              alpha,
              light: DEFAULT_LIGHT,
              t,
            }
          : null,
        { label, canInspect: alpha > 0.95 },
      );
      if (x) {
        x.clearRect(0, 0, 320, 320);
        if (!drawn) drawPlanet(x, body, 160, 160, 88, t);
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      removeEventListener("click", onClick);
      removeEventListener("pointermove", onMove);
      fx.destroy();
      unlockAll();
      releaseWorlds();
    };
  }, [host, body, label]);

  return (
    <div
      ref={wrap}
      className={["dplanet", className].filter(Boolean).join(" ")}
    >
      <canvas ref={flat} width={640} height={640} aria-hidden="true" />
      {host &&
        createPortal(
          <>
            <canvas ref={stage} className="stage3d" aria-hidden="true" />
            <canvas ref={front} hidden aria-hidden="true" />
            <button
              ref={button}
              type="button"
              className="inspect-btn"
              data-inspect
              aria-label={`Putar planet ${label}`}
            />
            <div ref={tip} className="inspect-tip" aria-hidden="true">
              Klik untuk memutar
            </div>
            <div ref={bar} className="inspect-bar" role="status">
              <span className="k-mouse">
                Seret untuk memutar · Esc untuk keluar
              </span>
              <span className="k-touch">
                Geser untuk memutar · ketuk ✕ untuk keluar
              </span>
              <button ref={close} type="button" aria-label="Tutup mode putar">
                ✕
              </button>
            </div>
          </>,
          host,
        )}
    </div>
  );
}
