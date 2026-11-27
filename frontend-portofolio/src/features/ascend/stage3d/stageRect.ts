/** Screen box of the 3D canvas: the planet plus its reach (atmosphere, ring, moons), clipped to the viewport. */
export interface Rect {
  left: number;
  top: number;
  width: number;
  height: number;
}

export function stageRect(
  f: { x: number; y: number; r: number },
  extent: number,
  vw: number,
  vh: number,
): Rect | null {
  const reach = f.r * extent,
    left = Math.max(0, Math.floor(f.x - reach)),
    top = Math.max(0, Math.floor(f.y - reach)),
    right = Math.min(vw, Math.ceil(f.x + reach)),
    bottom = Math.min(vh, Math.ceil(f.y + reach));
  if (right <= left || bottom <= top) return null;
  return { left, top, width: right - left, height: bottom - top };
}
