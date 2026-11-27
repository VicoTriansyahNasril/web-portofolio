/** Orbit layout of the project bodies in the solar-system overview, plus the sun-lighting helpers. */
import { TILT } from "../orbitDetails";
import { SUN_ORDER, bodySize, type BodyKey, type V3 } from "../bodies";

export interface Layout {
  orbit: number;
  size: number;
  spd: number;
  ph: number;
  /** index of the body this one circles (the Moon around Earth), -1 = circles the sun */
  moonOf: number;
}

/** a body's screen position in the hero / overview scene */
export interface Pos {
  i: number;
  x: number;
  y: number;
  r: number;
  z: number;
  a: number;
  th: number;
  l: V3;
}

/**
 * orbit radius / size / speed per project body. Orbits follow the real order from the sun (evenly spaced,
 * not to scale), sizes are compressed real proportions, speeds follow Kepler (ω ∝ r^-1.5). The Moon circles Earth.
 */
export function layoutFor(keys: BodyKey[]): Layout[] {
  const n = keys.length;
  if (!n) return [];
  const solar = SUN_ORDER.filter((k) => keys.includes(k)),
    m = solar.length;
  const earth = keys.indexOf("earth"),
    big = n <= 3 ? 1.5 : n > 6 ? 0.8 : 1;
  return keys.map((k, i) => {
    const size = 0.068 * bodySize(k) * big;
    if (k === "moon" && earth >= 0)
      return { orbit: 0, size, spd: 0.7, ph: i, moonOf: earth };
    const rank = Math.max(0, solar.indexOf(k)),
      orbit = m <= 1 ? 0.8 : 0.42 + (rank / (m - 1)) * 0.95;
    return {
      orbit,
      size,
      spd: (0.18 / Math.pow(orbit, 1.5)) * 0.9,
      ph: i * 2.39 + rank * 0.7,
      moonOf: -1,
    };
  });
}

const COS_I = Math.sqrt(1 - TILT * TILT);
/** direction towards the sun for a body at orbit angle a, with a little fill from the viewer so near-side planets aren't black */
export function sunLight(a: number): V3 {
  const v = [-Math.cos(a), -Math.sin(a) * TILT, -Math.sin(a) * COS_I + 0.6],
    l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
}

export const mixLight = (a: V3, b: V3, k: number): V3 => {
  const v = [
      a[0] + (b[0] - a[0]) * k,
      a[1] + (b[1] - a[1]) * k,
      a[2] + (b[2] - a[2]) * k,
    ],
    l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};
