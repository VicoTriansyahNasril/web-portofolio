/** Geometry for the winding road that runs down the journal list. */
export type Pt = { x: number; y: number };

const f = (v: number) => +v.toFixed(1);

/**
 * SVG path for a road from the top of the list (above the first stop),
 * through every stop, to the bottom edge. Each stretch bows out to
 * alternate sides by `amp`, so the road meanders like a country lane while
 * still passing exactly through each stop marker.
 */
export function roadPath(stops: Pt[], height: number, amp: number) {
  if (!stops.length) return "";
  const pts = [
    { x: stops[0].x, y: 0 },
    ...stops,
    { x: stops[stops.length - 1].x, y: height },
  ];
  let d = `M${f(pts[0].x)},0`;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1],
      b = pts[i];
    const dy = b.y - a.y;
    const w = amp * (i % 2 ? -1 : 1);
    d +=
      ` C${f(a.x + w)},${f(a.y + dy * 0.35)}` +
      ` ${f(b.x + w)},${f(b.y - dy * 0.35)}` +
      ` ${f(b.x)},${f(b.y)}`;
  }
  return d;
}

/** rotation (deg) for a van icon drawn nose-down, heading from p to q */
export const vanAngle = (p: Pt, q: Pt) =>
  (Math.atan2(q.y - p.y, q.x - p.x) * 180) / Math.PI - 90;
