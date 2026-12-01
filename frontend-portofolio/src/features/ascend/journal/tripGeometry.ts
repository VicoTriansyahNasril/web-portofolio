/**
 * Geometry of the journal road trip: the logs are stops along one long road,
 * newest first, and scrolling drives the van down it. Everything here is in
 * "road px": one px of scroll is one px of road, so a stop's scroll distance
 * from the start of the trip is simply its position.
 */

/** how much the van eases off beside each stop (0 = steady, <1 to stay monotone) */
const DWELL = 0.8;

export function tripLayout(o: {
  /** number of logs */
  count: number;
  /** road between two stops */
  gap: number;
  /** road before the first stop */
  start: number;
  /** road after the last stop */
  tail: number;
  /** the closing stretch: the camera stays at the end of the road while the
   *  van drives on out of frame */
  exit: number;
}) {
  const stops = Array.from({ length: o.count }, (_, i) => o.start + i * o.gap);
  const end = o.count ? stops[o.count - 1] + o.tail : o.start + o.tail;
  const last = end + o.exit;
  return { stops, end, last, points: [0, ...stops, end, last] };
}

/**
 * Scroll distance for one tap of the steering keys: on to the next stop
 * ahead (dir 1) or back to the one behind (dir -1). Past the last stop it
 * drives out to the end; before the first, back to the start.
 */
export function stepStop(
  s: number,
  dir: 1 | -1,
  lay: { stops: number[]; last: number },
) {
  const EPS = 2;
  if (dir > 0) return lay.stops.find((p) => p > s + EPS) ?? lay.last;
  for (let i = lay.stops.length - 1; i >= 0; i--)
    if (lay.stops[i] < s - EPS) return lay.stops[i];
  return 0;
}

/**
 * Where the van is for a scroll distance. Each stretch between two points is
 * scrolled 1:1 overall, but eased so the van slows to a near halt beside each
 * sign (a moment to read it) and picks up speed on the open road between.
 */
export function driveAt(s: number, points: number[]) {
  const last = points[points.length - 1] ?? 0;
  if (s <= 0) return 0;
  if (s >= last) return last;
  let j = 0;
  while (j < points.length - 2 && s >= points[j + 1]) j++;
  const a = points[j],
    len = points[j + 1] - a;
  if (len <= 0) return a;
  const u = (s - a) / len;
  const f = u - (DWELL / (2 * Math.PI)) * Math.sin(2 * Math.PI * u);
  return a + f * len;
}

/** the stop the van is beside (within ~40% of a gap), or -1 on the open road */
export function nearestStop(v: number, stops: number[], gap: number) {
  let best = -1,
    bd = gap * 0.4;
  for (let i = 0; i < stops.length; i++) {
    const d = Math.abs(stops[i] - v);
    if (d <= bd) {
      bd = d;
      best = i;
    }
  }
  return best;
}

/**
 * Month boards along the road: one before the first stop, then one wherever
 * the month changes, halfway between the last stop of a month and the first
 * of the next.
 */
export function monthSigns(months: string[], stops: number[]) {
  const out: { x: number; label: string }[] = [];
  for (let i = 0; i < months.length; i++) {
    if (i > 0 && months[i] === months[i - 1]) continue;
    const prev = i > 0 ? stops[i - 1] : 0;
    out.push({ x: (prev + stops[i]) / 2, label: months[i] });
  }
  return out;
}
