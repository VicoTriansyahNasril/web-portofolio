import { clamp } from "../math";

/**
 * One step of the rendered scroll position following the real one: eased,
 * with a hard speed cap so jumps within the scene animate instead of
 * teleporting. A long jump that lands past the end of the scene (nav to
 * About, Skills, …) snaps instead, so the planets don't keep flying behind
 * a section that is already on screen.
 */
export function followScroll(o: {
  sy: number;
  target: number;
  H: number;
  dt: number;
  /** cinematic scroll boost (px/s) while gliding between stops */
  boost: number;
  /** real scroll position from which the scene has nothing left to show */
  snapFrom: number;
}) {
  const { sy, target, H, dt, boost, snapFrom } = o;
  const d = target - sy;
  if (target >= snapFrom && Math.abs(d) > H * 1.2) return target;
  const maxV = Math.max(H * 1.6, boost * 1.2) * dt;
  const next = sy + clamp(d * Math.min(1, dt * 10), -maxV, maxV);
  return Math.abs(target - next) < 0.5 ? target : next;
}
