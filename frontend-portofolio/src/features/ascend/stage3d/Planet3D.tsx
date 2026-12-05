/**
 * A single planet that the visitor can click and turn (project page header). Drawn by the 3D stage when it
 * can, otherwise by the 2D renderer. Both canvases live inside the wrapper, so page scrolling, the CSS
 * entrance animation and the stacking order apply to them natively. Only the inspect controls (fixed,
 * viewport-wide) are rendered into the page root.
 */
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { DEFAULT_LIGHT, type BodyKey } from "../engine/bodies";
import { acquireWorlds, drawPlanet, releaseWorlds } from "../engine/planets";
import { prefersReducedMotion } from "../engine/math";
import { FocusStage } from "./FocusStage";
import { InspectControls } from "./InspectControls";
import { useInspectRefs } from "./inspectRefs";
import { unlockAll } from "./scrollLock";

interface Props {
  body: BodyKey;
  /** the project's name, for the button label */
  label: string;
}

/** planet radius relative to the wrapper width (matches the previous 2D drawing: 88 of 320) */
const R_OF_WIDTH = 0.275;
/** the 2D fallback canvas is 320 CSS px drawn at 2x */
const FLAT = 320;
const FLAT_R = FLAT * R_OF_WIDTH;

export default function Planet3D({ body, label }: Props) {
  const wrap = useRef<HTMLDivElement>(null);
  const flat = useRef<HTMLCanvasElement>(null);
  const stage = useRef<HTMLCanvasElement>(null);
  const controls = useInspectRefs();
  const [host, setHost] = useState<Element | null>(null);

  useEffect(() => {
    setHost(wrap.current?.closest(".asc") ?? document.body);
  }, []);

  useEffect(() => {
    const el = wrap.current,
      c = controls;
    if (!host || !el || !stage.current || !c.button.current) return;
    const fx = new FocusStage(
      {
        stage: stage.current,
        button: c.button.current,
        tip: c.tip.current!,
        bar: c.bar.current!,
        close: c.close.current!,
      },
      [body],
      { reduce: prefersReducedMotion(), disabled: false, layout: "container" },
    );
    void acquireWorlds();
    const x = flat.current?.getContext("2d") ?? null;
    x?.setTransform(2, 0, 0, 2, 0, 0);

    const onClick = (e: MouseEvent) => {
      if (fx.click(e)) e.preventDefault();
    };
    const onMove = (e: PointerEvent) => fx.hover(e);
    addEventListener("click", onClick);
    addEventListener("pointermove", onMove, { passive: true });

    const t0 = performance.now();
    let last = t0,
      raf = 0,
      entered = false;
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const t = (now - t0) / 1000,
        dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      fx.step(dt);
      // turning only once the entrance animation has finished (checked until it has)
      entered ||= (el.getAnimations?.({ subtree: true }).length ?? 0) === 0;
      const w = el.offsetWidth,
        box = el.getBoundingClientRect();
      const drawn = fx.show(
        {
          body,
          x: w / 2,
          y: el.offsetHeight / 2,
          r: w * R_OF_WIDTH,
          alpha: 1,
          light: DEFAULT_LIGHT,
          t,
        },
        {
          label,
          canInspect: entered,
          at: {
            x: box.left + box.width / 2,
            y: box.top + box.height / 2,
            r: box.width * R_OF_WIDTH,
          },
        },
      );
      if (x) {
        x.clearRect(0, 0, FLAT, FLAT);
        if (!drawn) drawPlanet(x, body, FLAT / 2, FLAT / 2, FLAT_R, t);
      }
    };
    // render only while the planet is on screen
    const run = (on: boolean) => {
      cancelAnimationFrame(raf);
      if (on) {
        last = performance.now();
        raf = requestAnimationFrame(frame);
      } else fx.clear();
    };
    const io =
      typeof IntersectionObserver === "function"
        ? new IntersectionObserver(([e]) => run(e.isIntersecting))
        : null;
    io?.observe(el);
    run(true);
    return () => {
      cancelAnimationFrame(raf);
      io?.disconnect();
      removeEventListener("click", onClick);
      removeEventListener("pointermove", onMove);
      fx.destroy();
      unlockAll();
      releaseWorlds();
    };
  }, [host, body, label, controls]);

  return (
    <div ref={wrap} className="dplanet">
      <canvas
        ref={flat}
        width={FLAT * 2}
        height={FLAT * 2}
        aria-hidden="true"
      />
      <canvas ref={stage} className="stage3d" aria-hidden="true" />
      {host &&
        createPortal(<InspectControls refs={controls} label={label} />, host)}
    </div>
  );
}
