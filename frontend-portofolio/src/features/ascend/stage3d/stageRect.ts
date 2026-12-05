/**
 * Box of the 3D canvas: the planet plus its reach (atmosphere, ring, moons). In viewport mode it is clipped
 * to the viewport (`clip`); inside a container it is not, so a ring may overhang the container's box.
 */
/** a planet on screen: centre and radius in CSS px */
export interface Circle {
  x: number;
  y: number;
  r: number;
}
export const inCircle = (c: Circle | null, x: number, y: number) =>
  !!c && Math.hypot(x - c.x, y - c.y) <= c.r;

interface Rect {
  left: number;
  top: number;
  width: number;
  height: number;
}

export function stageRect(
  f: Circle,
  extent: number,
  clip: { w: number; h: number } | null,
): Rect | null {
  const reach = f.r * extent;
  let left = Math.floor(f.x - reach),
    top = Math.floor(f.y - reach),
    right = Math.ceil(f.x + reach),
    bottom = Math.ceil(f.y + reach);
  if (clip) {
    left = Math.max(0, left);
    top = Math.max(0, top);
    right = Math.min(clip.w, right);
    bottom = Math.min(clip.h, bottom);
  }
  if (right <= left || bottom <= top) return null;
  return { left, top, width: right - left, height: bottom - top };
}
