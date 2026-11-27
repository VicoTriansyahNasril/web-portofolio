/** Pinned fly-through: one large planet per project glides in, holds beside its panel, then leaves. */
import { clamp, ease, lerp, sm } from "../math";
import { drawPlanet } from "../planets";
import type { BodyKey } from "../bodies";

export interface WorkPlanet {
  x: number;
  y: number;
  r: number;
  alpha: number;
}

/** where the active project's planet sits; loc = 0..1 progress through that project's segment */
export function workPlanet(
  W: number,
  H: number,
  mx: number,
  my: number,
  loc: number,
): WorkPlanet {
  const cxp = W * 0.32 + mx * 18,
    cyp = H * 0.52 + my * 12,
    R = Math.min(W, H) * 0.26;
  const ap = sm(0, 0.3, loc),
    ex = sm(0.72, 1, loc);
  return {
    x: lerp(W * 1.15, cxp, ease(ap)) + -W * 0.9 * ease(ex) * ex,
    y: lerp(H * 0.3, cyp, ease(ap)) + H * 0.15 * ex,
    r: lerp(R * 0.12, R, ease(ap)) * (1 + ex * 0.9),
    alpha: clamp(1 - ex * 1.1, 0, 1),
  };
}

/** the next project's planet appearing far away on the right near the end of a segment */
export function drawNextPreview(
  cx: CanvasRenderingContext2D,
  W: number,
  H: number,
  key: BodyKey,
  loc: number,
  t: number,
) {
  if (loc <= 0.6) return;
  const R = Math.min(W, H) * 0.26,
    k = sm(0.6, 1, loc);
  cx.globalAlpha = k * 0.9;
  drawPlanet(cx, key, lerp(W * 1.2, W * 1.15, k), H * 0.3, R * 0.12 * k, t);
  cx.globalAlpha = 1;
}
