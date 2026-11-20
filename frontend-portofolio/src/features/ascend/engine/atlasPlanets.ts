/**
 * "Atlas" planets for the 2D canvas scene — drawn like plates from an antique star atlas:
 * cream engraving lines on deep navy, light rendered as stipple dots, one accent ink per
 * world, thin cream outlines. Invented worlds, each with a motif tied to its theme:
 *
 *   school → ruled like a notebook page, red margin meridian, ring of fine page lines
 *   voice  → waveform belt with echo lines around the equator
 *   kos    → lat/long plot grid with little house icons
 *   clock  → cratered planet inside a clock-face ring with roman numerals
 *   bread  → scored crust slashes, flour speckles towards the north
 *   core   → cut-away wedge showing contoured mantle and core
 *
 * The surface art (lines, motifs) is drawn once with Canvas2D onto an equirectangular map
 * and projected per pixel onto a rotating sphere; per diameter the lighting, stipple and
 * cut-away are precomputed, so a rotation frame is only texture lookups.
 */
import { TAU } from "./math";
import type { WorldKey } from "../worldKeys";

type RGB = [number, number, number];
const PI = Math.PI;
const hex = (h: string): RGB => [
  parseInt(h.slice(1, 3), 16) / 255,
  parseInt(h.slice(3, 5), 16) / 255,
  parseInt(h.slice(5, 7), 16) / 255,
];
const sst = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

const INK_HEX = "#ece3cf",
  NAVY_HEX = "#0c0f22";
const INK = hex(INK_HEX),
  NAVY = hex(NAVY_HEX);

function hash2(x: number, y: number, s: number) {
  let h =
    Math.imul(x, 374761393) ^
    Math.imul(y, 668265263) ^
    Math.imul(s, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ------------------------------------------------------------ surface art */

const TW = 1024,
  TH = 512,
  PR = TW / TAU; // texels per radian (same both axes)

/** drawing helpers in map space: longitude/latitude in radians */
class Map2D {
  constructor(readonly x: CanvasRenderingContext2D) {}
  X = (lon: number) => ((lon + PI) / TAU) * TW;
  Y = (lat: number) => (PI / 2 - lat) * PR;
  lat(lat: number, w = 1.5, c = INK_HEX) {
    this.x.fillStyle = c;
    this.x.fillRect(0, this.Y(lat) - w / 2, TW, w);
  }
  mer(lon: number, w = 1.5, c = INK_HEX) {
    this.x.fillStyle = c;
    for (let j = 0; j < TH; j += 2) {
      const la = PI / 2 - (j / TH) * PI,
        ww = w / Math.max(0.12, Math.cos(la));
      for (const o of [-TW, 0, TW])
        this.x.fillRect(this.X(lon) + o - ww / 2, j, ww, 2);
    }
  }
  /** draw fn at (lon, lat) in local units of radians (x east, y north), corrected for map stretch, wrapped */
  at(lon: number, lat: number, fn: (x: CanvasRenderingContext2D) => void) {
    const sx = PR / Math.max(0.15, Math.cos(lat));
    for (const o of [-TW, 0, TW]) {
      this.x.save();
      this.x.translate(this.X(lon) + o, this.Y(lat));
      this.x.scale(sx, -PR);
      fn(this.x);
      this.x.restore();
    }
  }
  /** polyline along longitude: lat = f(lon) */
  curve(f: (lon: number) => number, w = 1.5, c = INK_HEX) {
    const x = this.x;
    x.strokeStyle = c;
    x.lineWidth = w;
    x.lineJoin = "round";
    x.beginPath();
    for (let i = -8; i <= TW + 8; i += 2) {
      const lon = (i / TW) * TAU - PI;
      if (i === -8) x.moveTo(i, this.Y(f(lon)));
      else x.lineTo(i, this.Y(f(lon)));
    }
    x.stroke();
  }
}

interface Tex {
  col: Float32Array;
}

function drawTex(art: (m: Map2D) => void): Tex {
  const cv = document.createElement("canvas");
  cv.width = TW;
  cv.height = TH;
  const x = cv.getContext("2d", { willReadFrequently: true })!;
  x.fillStyle = NAVY_HEX;
  x.fillRect(0, 0, TW, TH);
  art(new Map2D(x));
  const d = x.getImageData(0, 0, TW, TH).data,
    col = new Float32Array(TW * TH * 3);
  for (let k = 0; k < TW * TH; k++) {
    col[k * 3] = d[k * 4] / 255;
    col[k * 3 + 1] = d[k * 4 + 1] / 255;
    col[k * 3 + 2] = d[k * 4 + 2] / 255;
  }
  return { col };
}

/* ----------------------------------------------------------------- worlds */

interface Ring {
  inner: number;
  outer: number;
  /** draw the ring in its own plane; k = pixels per planet radius, origin at the planet centre */
  draw: (x: CanvasRenderingContext2D, k: number) => void;
}
interface Cut {
  yaw: number;
  layer: (r: number) => RGB;
}
interface MoonDef {
  d: number;
  r: number;
  s: number;
  accent?: string;
}
interface Def {
  art: (m: Map2D) => void;
  incl: number;
  roll: number;
  spin: number;
  ring?: Ring;
  cut?: Cut;
  moons: MoonDef[];
}

const circle = (
  x: CanvasRenderingContext2D,
  r: number,
  w: number,
  c = INK_HEX,
) => {
  x.strokeStyle = c;
  x.lineWidth = w;
  x.beginPath();
  x.arc(0, 0, r, 0, TAU);
  x.stroke();
};

const DEFS: Record<WorldKey, Def> = {
  school: {
    incl: 0.32,
    roll: -0.28,
    spin: 0.07,
    art: (m) => {
      for (let la = -1.36; la < 1.4; la += 0.115) m.lat(la, 1.3);
      m.mer(0.55, 2.6, "#d8674f");
      m.mer(0.62, 1.2, "#d8674f");
    },
    ring: {
      inner: 1.3,
      outer: 2.02,
      draw: (x, k) =>
        [1.35, 1.42, 1.5, 1.58, 1.66, 1.74, 1.9, 1.97].forEach((r, i) =>
          circle(x, r * k, i === 6 ? 2.2 : 1.3),
        ),
    },
    moons: [{ d: 2.6, r: 0.09, s: 0.42 }],
  },
  voice: {
    incl: 0.22,
    roll: 0.1,
    spin: 0.1,
    art: (m) => {
      m.lat(1.1);
      m.lat(-1.1);
      m.lat(0.82, 1);
      m.lat(-0.82, 1);
      const env = (lon: number) =>
        0.035 +
        0.2 *
          Math.abs(Math.sin(lon * 5) * Math.sin(lon * 2 + 1)) *
          (0.65 + 0.35 * Math.abs(Math.sin(lon * 13)));
      for (let e = 3; e >= 0; e--)
        for (const s of [1, -1])
          m.curve(
            (lon) => s * (env(lon) + e * 0.075),
            e ? 1.3 : 2.6,
            e ? INK_HEX : "#9fb4f0",
          );
    },
    moons: [
      { d: 2.3, r: 0.08, s: 0.8, accent: "#9fb4f0" },
      { d: 3, r: 0.055, s: 0.45 },
    ],
  },
  kos: {
    incl: 0.3,
    roll: -0.12,
    spin: 0.08,
    art: (m) => {
      for (let la = -1.2; la < 1.3; la += 0.3) m.lat(la, 1.3);
      for (let lo = -PI; lo < PI; lo += PI / 9) m.mer(lo, 1.3);
      const R = rng(31);
      for (let i = 0; i < 26; i++) {
        const row = Math.floor(R() * 7) - 3,
          col = Math.floor(R() * 18);
        const la = row * 0.3 + 0.15,
          lo = -PI + (col + 0.5) * (PI / 9);
        const fill = R() < 0.55 ? "#8fd0ae" : NAVY_HEX;
        m.at(lo, la - 0.03, (x) => {
          x.lineWidth = 0.012;
          x.strokeStyle = INK_HEX;
          x.fillStyle = fill;
          x.beginPath();
          x.rect(-0.045, -0.035, 0.09, 0.06);
          x.fill();
          x.stroke();
          x.beginPath();
          x.moveTo(-0.062, 0.025);
          x.lineTo(0, 0.075);
          x.lineTo(0.062, 0.025);
          x.stroke();
        });
      }
    },
    moons: [{ d: 2.5, r: 0.09, s: 0.5, accent: "#8fd0ae" }],
  },
  clock: {
    incl: 0.42,
    roll: 0.16,
    spin: 0.06,
    art: (m) => {
      m.lat(1.15, 1);
      m.lat(-1.15, 1);
      const R = rng(77);
      for (let i = 0; i < 34; i++) {
        const la = Math.asin(R() * 2 - 1) * 0.9,
          lo = R() * TAU - PI,
          s = 0.04 + 0.16 * Math.pow(R(), 2.4);
        m.at(lo, la, (x) => {
          x.lineWidth = 0.011;
          x.strokeStyle = INK_HEX;
          x.beginPath();
          x.ellipse(0, 0, s, s * 0.9, 0, 0, TAU);
          x.stroke();
          x.beginPath();
          x.ellipse(
            s * 0.1,
            -s * 0.12,
            s * 0.72,
            s * 0.62,
            0,
            PI * 0.9,
            PI * 2.1,
          );
          x.stroke();
        });
      }
    },
    ring: {
      inner: 1.48,
      outer: 2.05,
      draw: (x, k) => {
        circle(x, 1.52 * k, 1.4);
        circle(x, 1.98 * k, 1.4);
        x.strokeStyle = INK_HEX;
        for (let i = 0; i < 60; i++) {
          const a = (i / 60) * TAU,
            l = i % 5 ? 0.06 : 0.12;
          x.lineWidth = i % 5 ? 1.1 : 2;
          x.beginPath();
          x.moveTo(Math.cos(a) * 1.52 * k, Math.sin(a) * 1.52 * k);
          x.lineTo(Math.cos(a) * (1.52 + l) * k, Math.sin(a) * (1.52 + l) * k);
          x.stroke();
        }
        const N = [
          "XII",
          "I",
          "II",
          "III",
          "IIII",
          "V",
          "VI",
          "VII",
          "VIII",
          "IX",
          "X",
          "XI",
        ];
        x.fillStyle = "#c7b6f0";
        x.font = `italic ${Math.round(0.17 * k)}px Georgia, serif`;
        x.textAlign = "center";
        x.textBaseline = "middle";
        N.forEach((n, i) => {
          // ring plane: +y is toward the viewer, so XII sits at the back (top) and the hours run clockwise
          const a = (i / 12) * TAU - PI / 2;
          x.save();
          x.translate(Math.cos(a) * 1.8 * k, Math.sin(a) * 1.8 * k);
          x.fillText(n, 0, 0);
          x.restore();
        });
      },
    },
    moons: [],
  },
  bread: {
    incl: 0.26,
    roll: -0.2,
    spin: 0.07,
    art: (m) => {
      for (let la = -1.3; la < 1.3; la += 0.2) m.lat(la, 0.9);
      for (let k = 0; k < 6; k++) {
        const lo = -PI + (k + 0.5) * (TAU / 6);
        m.at(lo, 0.05, (x) => {
          x.rotate(0.6);
          x.fillStyle = "#f0c9a0";
          x.strokeStyle = INK_HEX;
          x.lineWidth = 0.014;
          x.beginPath();
          x.ellipse(0, 0, 0.27, 0.055, 0, 0, TAU);
          x.fill();
          x.stroke();
        });
      }
      const R = rng(5);
      m.x.fillStyle = INK_HEX;
      for (let i = 0; i < 2600; i++) {
        const la = 0.45 + Math.pow(R(), 0.6) * 1.1,
          lo = R() * TAU - PI;
        if (R() > sst(0.4, 1.3, la)) continue;
        m.at(lo, la, (x) => {
          x.beginPath();
          x.arc(0, 0, 0.007, 0, TAU);
          x.fill();
        });
      }
    },
    moons: [
      { d: 2.2, r: 0.06, s: 0.95, accent: "#f0c9a0" },
      { d: 2.95, r: 0.045, s: 0.5 },
    ],
  },
  core: {
    incl: 0.4,
    roll: 0.1,
    spin: 0.06,
    art: (m) => {
      for (let la = -1.3; la < 1.35; la += 0.24) m.lat(la, 1.2);
      for (let lo = -PI; lo < PI; lo += PI / 6) m.mer(lo, 1);
    },
    cut: {
      yaw: -0.62,
      layer: (r) => {
        const line = (c: number, w = 0.012) => Math.abs(r - c) < w;
        if (line(1, 0.02) || line(0.9) || line(0.62) || line(0.34)) return INK;
        if (r > 0.9) return NAVY;
        if (r > 0.62)
          return line(0.715, 0.007) || line(0.81, 0.007) ? INK : NAVY; // contoured mantle
        if (r > 0.34) return hex("#e59a6a");
        return hex("#f3c98c");
      },
    },
    moons: [{ d: 2.3, r: 0.085, s: 0.55, accent: "#e59a6a" }],
  },
};

/* -------------------------------------------------------------- renderer */

/** sun direction in screen space (x right, y down, z toward viewer): upper-left, slightly in front */
const SUN = (() => {
  const v = [-0.62, -0.5, 0.6],
    l = Math.hypot(v[0], v[1], v[2]);
  return [v[0] / l, v[1] / l, v[2] / l] as const;
})();
const MAX_D = 640;

interface BodyDef {
  incl: number;
  roll: number;
  spin: number;
  ring?: Ring;
  cut?: Cut;
}
interface Body {
  def: BodyDef;
  tex: Tex;
  ringImg?: HTMLCanvasElement;
  frames: Map<number, Frame>;
}
interface Geom {
  n: number;
  pix: Int32Array;
  u: Float32Array;
  v: Float32Array;
  cov: Float32Array;
  /** how much of the line art shows (dimmer in shadow) */
  vis: Float32Array;
  /** stipple dot coverage (light) */
  dot: Float32Array;
  cut: Uint8Array;
  cutCol: Float32Array;
}
interface Frame {
  cv: HTMLCanvasElement;
  img: ImageData;
  geom: Geom;
  rot: number;
  used: number;
}

function planetFrame(d: BodyDef) {
  const cr = Math.cos(-d.roll),
    sr = Math.sin(-d.roll);
  const lx = SUN[0] * cr - SUN[1] * sr,
    ly = SUN[0] * sr + SUN[1] * cr,
    lz = SUN[2];
  const sa = Math.sin(d.incl),
    ca = Math.cos(d.incl);
  // screen -> planet: X = x, Y = -y*ca + z*sa, Z = y*sa + z*ca
  return { sa, ca, L: [lx, -ly * ca + lz * sa, ly * sa + lz * ca] as const };
}

/** ring opacity at radius rho (for its shadow on the globe), sampled from the baked image */
function ringShadowAt(b: Body, rho: number) {
  const R = b.def.ring!;
  return rho > R.inner && rho < R.outer ? 0.35 : 0;
}

function buildGeom(b: Body, d: number): Geom {
  const D = b.def;
  const { sa, ca, L } = planetFrame(D);
  const R = d / 2,
    inv = 1 / R,
    lim = (1 + inv) * (1 + inv);
  const cap = Math.ceil(d * d * 0.8) + 4 * d;
  const g: Geom = {
    n: 0,
    pix: new Int32Array(cap),
    u: new Float32Array(cap),
    v: new Float32Array(cap),
    cov: new Float32Array(cap),
    vis: new Float32Array(cap),
    dot: new Float32Array(cap),
    cut: new Uint8Array(cap),
    cutCol: new Float32Array(cap * 3),
  };
  // stipple: one jittered dot per cell, present with probability ~ light²
  const cell = Math.max(2.2, d / 95),
    dotR = cell * 0.3;
  const cy = D.cut ? Math.cos(D.cut.yaw) : 0,
    sy = D.cut ? Math.sin(D.cut.yaw) : 0;
  const A = [cy, 0, -sy],
    B = [sy, 0, cy],
    Yn = [0, 1, 0],
    dir = [0, -sa, -ca];
  let n = 0;
  for (let j = 0; j < d; j++) {
    const sy2 = (j + 0.5 - R) * inv;
    for (let i = 0; i < d; i++) {
      const sx = (i + 0.5 - R) * inv,
        rr = sx * sx + sy2 * sy2;
      if (rr >= lim) continue;
      const cov = Math.min(1, Math.max(0, (1 - Math.sqrt(rr)) * R + 0.5));
      if (cov <= 0) continue;
      const nz = Math.sqrt(Math.max(0, 1 - rr));
      const px = sx,
        py = -sy2 * ca + nz * sa,
        pz = sy2 * sa + nz * ca;
      let lit = Math.max(0, px * L[0] + py * L[1] + pz * L[2]);
      if (D.ring && L[1] !== 0) {
        const t = -py / L[1];
        if (t > 0)
          lit *= 1 - ringShadowAt(b, Math.hypot(px + t * L[0], pz + t * L[2]));
      }
      let cutHit = 0;
      if (
        D.cut &&
        px * A[0] + pz * A[2] > 0 &&
        py > 0 &&
        px * B[0] + pz * B[2] > 0
      ) {
        let best = Infinity,
          face: number[] | null = null;
        for (const N of [A, Yn, B]) {
          const nd = N[0] * dir[0] + N[1] * dir[1] + N[2] * dir[2];
          if (Math.abs(nd) < 1e-6) continue;
          const t = -(N[0] * px + N[1] * py + N[2] * pz) / nd;
          if (t <= 0 || t >= best) continue;
          const qx = px + t * dir[0],
            qy = py + t * dir[1],
            qz = pz + t * dir[2],
            e = 1e-4;
          if (qx * qx + qy * qy + qz * qz > 1) continue;
          if (
            qx * A[0] + qz * A[2] < -e ||
            qy < -e ||
            qx * B[0] + qz * B[2] < -e
          )
            continue;
          best = t;
          face = N;
        }
        if (!face) continue;
        const qx = px + best * dir[0],
          qy = py + best * dir[1],
          qz = pz + best * dir[2];
        // faces sharing an edge get an ink line along the seam
        const onEdge = [A, Yn, B].some(
          (N) =>
            N !== face && Math.abs(N[0] * qx + N[1] * qy + N[2] * qz) < 1.6 / R,
        );
        const c = onEdge
          ? INK
          : D.cut.layer(Math.sqrt(qx * qx + qy * qy + qz * qz));
        const fl =
          0.55 +
          0.45 * Math.max(0, face[0] * L[0] + face[1] * L[1] + face[2] * L[2]);
        g.cutCol[n * 3] = NAVY[0] + (c[0] - NAVY[0]) * fl;
        g.cutCol[n * 3 + 1] = NAVY[1] + (c[1] - NAVY[1]) * fl;
        g.cutCol[n * 3 + 2] = NAVY[2] + (c[2] - NAVY[2]) * fl;
        cutHit = 1;
      }
      const lat = Math.asin(Math.max(-1, Math.min(1, py))),
        lon = Math.atan2(px, pz);
      // stipple dot for this pixel's cell
      const ci = Math.floor(i / cell),
        cj = Math.floor(j / cell);
      const dx = (ci + 0.2 + hash2(ci, cj, 1) * 0.6) * cell - i - 0.5,
        dy = (cj + 0.2 + hash2(ci, cj, 2) * 0.6) * cell - j - 0.5;
      const on = hash2(ci, cj, 3) < lit * lit * 0.95 ? 1 : 0;
      g.pix[n] = j * d + i;
      g.u[n] = (lon / TAU + 0.5) * TW - 0.5;
      g.v[n] = Math.min(TH - 1.001, Math.max(0, (0.5 - lat / PI) * TH - 0.5));
      g.cov[n] = cov;
      g.vis[n] = 0.38 + 0.62 * sst(0, 0.3, lit);
      g.dot[n] =
        on *
        Math.min(1, Math.max(0, dotR + 0.5 - Math.sqrt(dx * dx + dy * dy)));
      g.cut[n] = cutHit;
      n++;
    }
  }
  g.n = n;
  return g;
}

function shade(b: Body, f: Frame, rot: number) {
  const col = b.tex.col,
    g = f.geom,
    out = f.img.data;
  const shift = (rot / TAU) * TW;
  const [NR, NG, NB] = NAVY,
    [IR, IG, IB] = INK;
  for (let p = 0; p < g.n; p++) {
    const o = g.pix[p] * 4;
    let r: number, gg: number, bb: number;
    if (g.cut[p]) {
      r = g.cutCol[p * 3];
      gg = g.cutCol[p * 3 + 1];
      bb = g.cutCol[p * 3 + 2];
    } else {
      let u = g.u[p] - shift;
      u -= Math.floor(u / TW) * TW;
      const v = g.v[p],
        i0 = u | 0,
        i1 = i0 + 1 === TW ? 0 : i0 + 1,
        j0 = v | 0,
        fu = u - i0,
        fv = v - j0;
      const k = j0 * TW + i0,
        k10 = k - i0 + i1,
        k01 = k + TW,
        k11 = k10 + TW;
      const w00 = (1 - fu) * (1 - fv),
        w10 = fu * (1 - fv),
        w01 = (1 - fu) * fv,
        w11 = fu * fv;
      const vis = g.vis[p];
      r =
        NR +
        (col[k * 3] * w00 +
          col[k10 * 3] * w10 +
          col[k01 * 3] * w01 +
          col[k11 * 3] * w11 -
          NR) *
          vis;
      gg =
        NG +
        (col[k * 3 + 1] * w00 +
          col[k10 * 3 + 1] * w10 +
          col[k01 * 3 + 1] * w01 +
          col[k11 * 3 + 1] * w11 -
          NG) *
          vis;
      bb =
        NB +
        (col[k * 3 + 2] * w00 +
          col[k10 * 3 + 2] * w10 +
          col[k01 * 3 + 2] * w01 +
          col[k11 * 3 + 2] * w11 -
          NB) *
          vis;
    }
    const dt = g.dot[p] * 0.85;
    out[o] = (r + (IR - r) * dt) * 255;
    out[o + 1] = (gg + (IG - gg) * dt) * 255;
    out[o + 2] = (bb + (IB - bb) * dt) * 255;
    out[o + 3] = g.cov[p] * 255;
  }
  f.cv.getContext("2d")!.putImageData(f.img, 0, 0);
}

/** ring drawn flat in its own plane (front half at the bottom), then dimmed where the planet shadows it */
function ringImage(b: Body): HTMLCanvasElement {
  if (b.ringImg) return b.ringImg;
  const R = b.def.ring!,
    S = 1024,
    c = S / 2,
    k = c / (R.outer + 0.05),
    cv = document.createElement("canvas");
  cv.width = cv.height = S;
  const x = cv.getContext("2d", { willReadFrequently: true })!;
  x.translate(c, c);
  R.draw(x, k);
  const id = x.getImageData(0, 0, S, S),
    px = id.data;
  const { L } = planetFrame(b.def);
  for (let j = 0; j < S; j++)
    for (let i = 0; i < S; i++) {
      const o = (j * S + i) * 4;
      if (!px[o + 3]) continue;
      const qx = (i + 0.5 - c) / k,
        qz = (j + 0.5 - c) / k;
      const bb = qx * L[0] + qz * L[2],
        cc = qx * qx + qz * qz - 1;
      if (bb < 0 && bb * bb > cc) px[o + 3] *= 0.3;
    }
  x.putImageData(id, 0, 0);
  b.ringImg = cv;
  return cv;
}

/* -------------------------------------------------------------- bodies */

const bodies = new Map<string, Body>();

function makeBody(id: string, def: BodyDef, art: (m: Map2D) => void): Body {
  let b = bodies.get(id);
  if (!b) {
    b = { def, tex: drawTex(art), frames: new Map() };
    bodies.set(id, b);
  }
  return b;
}
const worldBody = (key: WorldKey) => makeBody(key, DEFS[key], DEFS[key].art);

function moonBody(key: WorldKey, i: number, m: MoonDef) {
  return makeBody(
    `${key}:moon${i}`,
    { incl: 0.2, roll: 0, spin: 0.05 },
    (map) => {
      for (let la = -1.2; la < 1.3; la += 0.4) map.lat(la, 7);
      if (m.accent) map.lat(0, 26, m.accent);
    },
  );
}

/** sizes are bucketed (~5% steps above 64px) so zooming doesn't rebuild geometry every frame */
const bucket = (d: number) =>
  d <= 64
    ? d
    : Math.min(
        MAX_D,
        Math.round(
          64 * Math.pow(1.05, Math.round(Math.log(d / 64) / Math.log(1.05))),
        ),
      );

function sphereImage(b: Body, d: number, t: number) {
  const rot = t * b.def.spin,
    now = performance.now();
  d = bucket(d);
  let f = b.frames.get(d);
  if (!f) {
    if (b.frames.size >= 2) {
      let old: number | undefined,
        ou = Infinity;
      for (const [k, v] of b.frames)
        if (v.used < ou) {
          ou = v.used;
          old = k;
        }
      if (old !== undefined) b.frames.delete(old);
    }
    const cv = document.createElement("canvas");
    cv.width = d;
    cv.height = d;
    f = {
      cv,
      img: cv.getContext("2d")!.createImageData(d, d),
      geom: buildGeom(b, d),
      rot: NaN,
      used: now,
    };
    b.frames.set(d, f);
  }
  f.used = now;
  if (!(Math.abs(rot - f.rot) * d * 0.5 < 0.4)) {
    shade(b, f, rot);
    f.rot = rot;
  }
  return f.cv;
}

const deviceScale = (ctx: CanvasRenderingContext2D) => {
  const m = ctx.getTransform();
  return Math.hypot(m.a, m.b) || 1;
};

function drawBody(
  ctx: CanvasRenderingContext2D,
  b: Body,
  cx: number,
  cy: number,
  r: number,
  t: number,
) {
  const s = deviceScale(ctx);
  const img = sphereImage(
    b,
    Math.max(4, Math.min(MAX_D, Math.ceil(r * 2 * s))),
    t,
  );
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(b.def.roll);
  ctx.drawImage(img, -r, -r, r * 2, r * 2);
  ctx.restore();
  // engraved outline
  ctx.strokeStyle = INK_HEX;
  ctx.lineWidth = Math.max(0.6, Math.min(1.6, r * 0.014));
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, TAU);
  ctx.stroke();
}

function drawRingHalf(
  ctx: CanvasRenderingContext2D,
  b: Body,
  cx: number,
  cy: number,
  r: number,
  front: boolean,
) {
  if (!b.def.ring) return;
  const img = ringImage(b),
    Ro = (b.def.ring.outer + 0.05) * r;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(b.def.roll);
  ctx.beginPath();
  ctx.rect(-Ro * 1.1, front ? 0 : -Ro, Ro * 2.2, Ro);
  ctx.clip();
  ctx.scale(1, Math.sin(b.def.incl));
  ctx.drawImage(img, -Ro, -Ro, Ro * 2, Ro * 2);
  ctx.restore();
}

function drawMoons(
  ctx: CanvasRenderingContext2D,
  key: WorldKey,
  cx: number,
  cy: number,
  r: number,
  t: number,
  back: boolean,
) {
  const D = DEFS[key],
    squash = Math.max(0.3, Math.sin(D.incl) + 0.1),
    cr = Math.cos(D.roll),
    sr = Math.sin(D.roll);
  D.moons.forEach((m, i) => {
    const a = t * m.s + i * 2;
    if (Math.sin(a) > 0 === back) return;
    const ox = Math.cos(a) * r * m.d,
      oy = Math.sin(a) * r * m.d * squash,
      mr = r * m.r;
    if (mr < 0.8) return;
    drawBody(
      ctx,
      moonBody(key, i, m),
      cx + ox * cr - oy * sr,
      cy + ox * sr + oy * cr,
      mr,
      t,
    );
  });
}

/** draw every world's surface map ahead of time, one per idle slice */
export function prepareAtlasPlanets(keys: readonly WorldKey[]): Promise<void> {
  return new Promise((resolve) => {
    const todo = keys.filter((k) => !bodies.has(k));
    const next = () => {
      const k = todo.shift();
      if (!k) return resolve();
      worldBody(k);
      DEFS[k].moons.forEach((m, i) => moonBody(k, i, m));
      setTimeout(next, 0);
    };
    next();
  });
}
export const atlasPlanetsReady = (keys: readonly WorldKey[]) =>
  keys.every((k) => bodies.has(k));

/** draw one world; respects the caller's globalAlpha and transform */
export function drawAtlasPlanet(
  ctx: CanvasRenderingContext2D,
  key: WorldKey,
  cx: number,
  cy: number,
  r: number,
  t: number,
) {
  if (r <= 0.3) return;
  const b = worldBody(key);
  drawMoons(ctx, key, cx, cy, r, t, true);
  drawRingHalf(ctx, b, cx, cy, r, false);
  drawBody(ctx, b, cx, cy, r, t);
  drawRingHalf(ctx, b, cx, cy, r, true);
  drawMoons(ctx, key, cx, cy, r, t, false);
}
