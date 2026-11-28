/**
 * Catalog of the solar-system bodies used as project worlds: order, names, colours, display sizes and the
 * render parameters (axial pose, spin, textures, atmosphere, ring, moons) shared by the 2D and 3D renderers.
 */

export const BODY_KEYS = [
  "earth",
  "saturn",
  "jupiter",
  "mars",
  "venus",
  "neptune",
  "uranus",
  "mercury",
  "moon",
  "pluto",
] as const;
export type BodyKey = (typeof BODY_KEYS)[number];
/** projects take bodies in this order: the first project is Earth (where the rover is parked) */
export const bodyForIndex = (i: number): BodyKey =>
  BODY_KEYS[((i % BODY_KEYS.length) + BODY_KEYS.length) % BODY_KEYS.length];
/** real distance order from the sun (the Moon travels with Earth) */
export const SUN_ORDER: BodyKey[] = [
  "mercury",
  "venus",
  "earth",
  "mars",
  "jupiter",
  "saturn",
  "uranus",
  "neptune",
  "pluto",
];

export type V3 = readonly [number, number, number];
export interface BodyInfo {
  name: string;
  color: string;
  /** display size relative to an average planet (compressed, not to scale) */
  size: number;
  /** axial tilt as seen on screen, and how far the north pole leans towards the viewer */
  roll: number;
  incl: number;
  /** rotation speed, rad/s */
  spin: number;
  tex: string;
  night?: string;
  clouds?: string;
  ring?: boolean;
  atmo?: [number, number, number, number];
  giant?: boolean;
  moons?: Array<{ d: number; r: number; s: number }>;
}
const INFO: Record<BodyKey, BodyInfo> = {
  earth: {
    name: "Bumi",
    color: "#6fa8dc",
    size: 0.9,
    roll: -0.41,
    incl: 0.28,
    spin: 0.035,
    tex: "earth",
    night: "earth_night",
    clouds: "earth_clouds",
    atmo: [0.38, 0.62, 1, 0.95],
  },
  saturn: {
    name: "Saturnus",
    color: "#d9b779",
    size: 1.12,
    roll: -0.47,
    incl: 0.42,
    spin: 0.12,
    tex: "saturn",
    ring: true,
    giant: true,
    atmo: [0.95, 0.85, 0.65, 0.12],
    moons: [{ d: 3.2, r: 0.05, s: 0.35 }],
  },
  jupiter: {
    name: "Jupiter",
    color: "#d8a878",
    size: 1.3,
    roll: -0.05,
    incl: 0.1,
    spin: 0.14,
    tex: "jupiter",
    giant: true,
    atmo: [0.95, 0.85, 0.75, 0.12],
    moons: [
      { d: 1.6, r: 0.028, s: 0.9 },
      { d: 2.0, r: 0.025, s: 0.65 },
      { d: 2.6, r: 0.04, s: 0.45 },
      { d: 3.4, r: 0.037, s: 0.3 },
    ],
  },
  mars: {
    name: "Mars",
    color: "#c9774f",
    size: 0.62,
    roll: -0.44,
    incl: 0.22,
    spin: 0.07,
    tex: "mars",
    atmo: [0.95, 0.62, 0.45, 0.28],
  },
  venus: {
    name: "Venus",
    color: "#e3c48d",
    size: 0.82,
    roll: -0.05,
    incl: 0.1,
    spin: 0.015,
    tex: "venus",
    atmo: [1, 0.9, 0.7, 0.5],
  },
  neptune: {
    name: "Neptunus",
    color: "#5b7fd6",
    size: 0.95,
    roll: -0.49,
    incl: 0.2,
    spin: 0.1,
    tex: "neptune",
    giant: true,
    atmo: [0.45, 0.62, 1, 0.45],
  },
  uranus: {
    name: "Uranus",
    color: "#8fd3dc",
    size: 0.97,
    roll: -1.7,
    incl: 0.15,
    spin: 0.08,
    tex: "uranus",
    giant: true,
    atmo: [0.6, 0.9, 0.95, 0.4],
  },
  mercury: {
    name: "Merkurius",
    color: "#a59d94",
    size: 0.5,
    roll: 0,
    incl: 0.1,
    spin: 0.03,
    tex: "mercury",
  },
  moon: {
    name: "Bulan",
    color: "#bdbab4",
    size: 0.32,
    roll: -0.1,
    incl: 0.1,
    spin: 0.02,
    tex: "moon",
  },
  pluto: {
    name: "Pluto",
    color: "#d8b48e",
    size: 0.36,
    roll: -0.3,
    incl: 0.25,
    spin: 0.03,
    tex: "pluto",
  },
};
export const BODY_COLOR = Object.fromEntries(
  BODY_KEYS.map((k) => [k, INFO[k].color]),
) as Record<BodyKey, string>;
export const bodySize = (k: BodyKey) => INFO[k].size;

/** default light: the sun up-left and a little in front of the viewer (hero, fly-through, detail page) */
export const DEFAULT_LIGHT: V3 = norm([-0.62, -0.5, 0.6]);
function norm(v: readonly number[]): V3 {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
}
// the sun shares the sphere machinery; it is not a project body
const SUN: BodyInfo = {
  name: "Matahari",
  color: "#ffcf7a",
  size: 1,
  roll: 0,
  incl: 0.12,
  spin: 0.02,
  tex: "sun",
};
export const bodyInfo = (k: BodyKey | "sun"): BodyInfo =>
  k === "sun" ? SUN : INFO[k];

/** Saturn's ring, in planet radii */
export const RING_IN = 1.24,
  RING_OUT = 2.27,
  /** drawn edge of the ring geometry (a little past the strip so its outer rim is antialiased) */
  RING_EDGE = RING_OUT + 0.05;

/** how far a body reaches beyond its radius (atmosphere haze, ring, moons), in radii */
export function bodyExtent(k: BodyKey): number {
  const i = INFO[k];
  let e = 1.12; // atmosphere haze
  if (i.ring) e = Math.max(e, RING_EDGE + 0.04);
  for (const m of i.moons ?? []) e = Math.max(e, m.d + m.r + 0.05);
  return e;
}

/** the Pluto mosaic has unimaged (black) areas: fill them with the average surface colour plus a little grain */
export function fillGaps(d: Uint8ClampedArray) {
  let r = 0,
    g = 0,
    b = 0,
    n = 0;
  for (let o = 0; o < d.length; o += 4)
    if (d[o] + d[o + 1] + d[o + 2] > 60) {
      r += d[o];
      g += d[o + 1];
      b += d[o + 2];
      n++;
    }
  if (!n) return;
  r /= n;
  g /= n;
  b /= n;
  for (let o = 0; o < d.length; o += 4) {
    if (d[o] + d[o + 1] + d[o + 2] > 24) continue;
    const k = 0.88 + (((o * 2654435761) >>> 0) / 4294967296) * 0.16;
    d[o] = r * k;
    d[o + 1] = g * k;
    d[o + 2] = b * k;
  }
}
