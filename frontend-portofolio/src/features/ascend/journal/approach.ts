/**
 * One frame of a value chasing a scroll-driven target: eased, so small
 * moves follow closely, and speed-capped, so a fast flick of the wheel
 * plays out at the same calm pace instead of jumping.
 */
export function approach(
  cur: number,
  target: number,
  dt: number,
  o: {
    /** how quickly it closes the gap (1/s) */
    ease: number;
    /** hard top speed (units/s) */
    maxSpeed: number;
    /** snap when this close */
    eps?: number;
  },
) {
  const d = target - cur;
  const step = Math.max(
    -o.maxSpeed * dt,
    Math.min(o.maxSpeed * dt, d * Math.min(1, dt * o.ease)),
  );
  const next = cur + step;
  return Math.abs(target - next) <= (o.eps ?? 1e-4) ? target : next;
}
