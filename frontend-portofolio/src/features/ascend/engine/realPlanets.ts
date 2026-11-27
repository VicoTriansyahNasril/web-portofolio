/**
 * Realistic solar-system bodies for the 2D canvas scene.
 *
 * Real surface maps (public/planets/real, see CREDITS.txt) are projected per pixel onto a rotating sphere
 * and lit by a light direction the caller provides (in the overview every planet is lit from the sun at
 * the centre, so planets in front of the sun show a crescent). Extras: Earth's clouds drift separately and
 * its city lights glow on the night side, atmospheres brighten the limb, Saturn has its textured ring with
 * the planet's shadow, Jupiter and Saturn carry a few tiny moons.
 *
 * Geometry (texture coordinates + normals) is cached per diameter bucket; a frame is only re-shaded when the
 * rotation moved by about a pixel or the light changed.
 */
import { TAU } from "./math";
import {
  DEFAULT_LIGHT,
  RING_IN,
  RING_OUT,
  bodyInfo,
  fillGaps,
  type BodyInfo,
  type BodyKey,
  type V3,
} from "./bodies";

// re-exported so existing imports of the catalog keep working
export {
  BODY_COLOR,
  BODY_KEYS,
  BODY_NAME,
  DEFAULT_LIGHT,
  SUN_ORDER,
  bodyForIndex,
  bodySize,
} from "./bodies";
export type { BodyKey } from "./bodies";

const sst = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/* ------------------------------------------------------------ textures */

interface Tex {
  w: number;
  h: number;
  d: Uint8ClampedArray;
}
const texs = new Map<string, Tex>();
const pending = new Map<string, Promise<void>>();

function loadTex(name: string, ext = "jpg"): Promise<void> {
  if (texs.has(name)) return Promise.resolve();
  let p = pending.get(name);
  if (p) return p;
  p = new Promise<void>((resolve) => {
    const img = new Image();
    img.decoding = "async";
    img.onload = () => {
      const cv = document.createElement("canvas");
      cv.width = img.naturalWidth;
      cv.height = img.naturalHeight;
      const x = cv.getContext("2d", { willReadFrequently: true })!;
      x.drawImage(img, 0, 0);
      const d = x.getImageData(0, 0, cv.width, cv.height).data;
      if (name === "pluto") fillGaps(d);
      texs.set(name, { w: cv.width, h: cv.height, d });
      resolve();
    };
    img.onerror = () => resolve(); // keep the fallback disk
    img.src = `/planets/real/${name}.${ext}`;
  });
  pending.set(name, p);
  return p;
}

function sample(t: Tex, u: number, v: number, out: number[], smooth: boolean) {
  const fu = (u - Math.floor(u)) * t.w - 0.5,
    fv = Math.min(t.h - 1.001, Math.max(0, v * t.h - 0.5));
  if (!smooth) {
    const o = ((fv | 0) * t.w + (((Math.round(fu) % t.w) + t.w) % t.w)) * 4;
    out[0] = t.d[o];
    out[1] = t.d[o + 1];
    out[2] = t.d[o + 2];
    return;
  }
  let i0 = Math.floor(fu);
  const a = fu - i0,
    j0 = fv | 0,
    b = fv - j0;
  i0 = ((i0 % t.w) + t.w) % t.w;
  const i1 = i0 + 1 === t.w ? 0 : i0 + 1,
    j1 = Math.min(t.h - 1, j0 + 1);
  const o00 = (j0 * t.w + i0) * 4,
    o10 = (j0 * t.w + i1) * 4,
    o01 = (j1 * t.w + i0) * 4,
    o11 = (j1 * t.w + i1) * 4;
  const w00 = (1 - a) * (1 - b),
    w10 = a * (1 - b),
    w01 = (1 - a) * b,
    w11 = a * b;
  for (let c = 0; c < 3; c++)
    out[c] =
      t.d[o00 + c] * w00 +
      t.d[o10 + c] * w10 +
      t.d[o01 + c] * w01 +
      t.d[o11 + c] * w11;
}

/* ------------------------------------------------------------ sphere frames */

interface Geom {
  n: number;
  pix: Int32Array;
  u: Float32Array;
  v: Float32Array;
  nx: Float32Array;
  ny: Float32Array;
  nz: Float32Array;
  cov: Float32Array;
}
interface Frame {
  cv: HTMLCanvasElement;
  img: ImageData;
  geom: Geom;
  rot: number;
  lk: string;
  used: number;
}
const frames = new Map<string, Map<number, Frame>>();
const MAX_D = 600;

function buildGeom(info: BodyInfo, d: number): Geom {
  const R = d / 2,
    inv = 1 / R,
    lim = (1 + inv) * (1 + inv),
    cap = Math.ceil(d * d * 0.8) + 4 * d;
  const sa = Math.sin(info.incl),
    ca = Math.cos(info.incl);
  const g: Geom = {
    n: 0,
    pix: new Int32Array(cap),
    u: new Float32Array(cap),
    v: new Float32Array(cap),
    nx: new Float32Array(cap),
    ny: new Float32Array(cap),
    nz: new Float32Array(cap),
    cov: new Float32Array(cap),
  };
  let n = 0;
  for (let j = 0; j < d; j++) {
    const sy = (j + 0.5 - R) * inv;
    for (let i = 0; i < d; i++) {
      const sx = (i + 0.5 - R) * inv,
        rr = sx * sx + sy * sy;
      if (rr >= lim) continue;
      const cov = Math.min(1, Math.max(0, (1 - Math.sqrt(rr)) * R + 0.5));
      if (cov <= 0) continue;
      const nz = Math.sqrt(Math.max(0, 1 - rr));
      const py = -sy * ca + nz * sa,
        pz = sy * sa + nz * ca;
      g.pix[n] = j * d + i;
      g.u[n] = Math.atan2(sx, pz) / TAU + 0.5;
      g.v[n] = 0.5 - Math.asin(Math.max(-1, Math.min(1, py))) / Math.PI;
      g.nx[n] = sx;
      g.ny[n] = sy;
      g.nz[n] = nz;
      g.cov[n] = cov;
      n++;
    }
  }
  g.n = n;
  return g;
}

function shade(
  key: BodyKey,
  f: Frame,
  rot: number,
  L: V3,
  t: number,
  emissive: boolean,
) {
  const info = bodyInfo(key),
    g = f.geom,
    out = f.img.data;
  const day = texs.get(info.tex)!,
    night = info.night ? texs.get(info.night) : undefined,
    clouds = info.clouds ? texs.get(info.clouds) : undefined;
  const shift = rot / TAU,
    cshift = shift * 1.18 + t * 0.002,
    smooth = f.cv.width > 160;
  const atmo = info.atmo,
    c = [0, 0, 0],
    cl = [0, 0, 0],
    nl = [0, 0, 0];
  for (let p = 0; p < g.n; p++) {
    const o = g.pix[p] * 4,
      nx = g.nx[p],
      ny = g.ny[p],
      nz = g.nz[p];
    sample(day, g.u[p] - shift, g.v[p], c, smooth);
    let r: number, gg: number, b: number;
    if (emissive) {
      const k = (0.72 + 0.4 * Math.pow(nz, 0.45)) * 1.15;
      r = c[0] * k + 30;
      gg = c[1] * k + 12;
      b = c[2] * k;
    } else {
      const lam = nx * L[0] + ny * L[1] + nz * L[2];
      const dif = sst(-0.07, 0.14, lam) * (0.3 + 0.7 * Math.max(0, lam));
      const limb = info.giant ? 0.55 + 0.45 * Math.sqrt(nz) : 0.82 + 0.18 * nz;
      let lit = dif * limb + 0.028;
      r = c[0];
      gg = c[1];
      b = c[2];
      let cover = 0;
      if (clouds) {
        sample(clouds, g.u[p] - cshift, g.v[p], cl, smooth);
        cover = cl[0] / 255;
        r += (245 - r) * cover * 0.92;
        gg += (247 - gg) * cover * 0.92;
        b += (250 - b) * cover * 0.92;
      }
      if (atmo)
        lit += Math.pow(1 - nz, 3) * atmo[3] * 0.5 * sst(-0.15, 0.3, lam);
      r *= lit;
      gg *= lit;
      b *= lit;
      if (night) {
        const dark = 1 - sst(-0.06, 0.1, lam);
        if (dark > 0) {
          sample(night, g.u[p] - shift, g.v[p], nl, smooth);
          const k = dark * (1 - cover * 0.75) * 1.25;
          r += nl[0] * k;
          gg += nl[1] * k * 0.85;
          b += nl[2] * k * 0.55;
        }
      }
      if (atmo) {
        const rim =
          Math.pow(1 - nz, 2.2) * atmo[3] * sst(-0.25, 0.35, lam) * 255;
        r += atmo[0] * rim;
        gg += atmo[1] * rim;
        b += atmo[2] * rim;
      }
    }
    out[o] = r;
    out[o + 1] = gg;
    out[o + 2] = b;
    out[o + 3] = g.cov[p] * 255;
  }
  f.cv.getContext("2d")!.putImageData(f.img, 0, 0);
}

const bucket = (d: number) =>
  d <= 64
    ? d
    : Math.min(
        MAX_D,
        Math.round(
          64 * Math.pow(1.05, Math.round(Math.log(d / 64) / Math.log(1.05))),
        ),
      );

function sphereImage(
  key: BodyKey,
  d: number,
  t: number,
  L: V3,
  emissive: boolean,
) {
  const info = bodyInfo(key),
    rot = t * info.spin,
    now = performance.now();
  d = bucket(d);
  let m = frames.get(key);
  if (!m) frames.set(key, (m = new Map()));
  let f = m.get(d);
  if (!f) {
    if (m.size >= 2) {
      let old: number | undefined,
        ou = Infinity;
      for (const [k, v] of m)
        if (v.used < ou) {
          ou = v.used;
          old = k;
        }
      if (old !== undefined) m.delete(old);
    }
    const cv = document.createElement("canvas");
    cv.width = cv.height = d;
    f = {
      cv,
      img: cv.getContext("2d")!.createImageData(d, d),
      geom: buildGeom(info, d),
      rot: NaN,
      lk: "",
      used: now,
    };
    m.set(d, f);
  }
  f.used = now;
  const lk = L.map((v) => Math.round(v * 40)).join(",");
  if (!(Math.abs(rot - f.rot) * d * 0.5 < 1) || lk !== f.lk) {
    // re-shade after ~1px of rotation or a light change
    shade(key, f, rot, L, t, emissive);
    f.rot = rot;
    f.lk = lk;
  }
  return f.cv;
}

const deviceScale = (ctx: CanvasRenderingContext2D) => {
  const m = ctx.getTransform();
  return Math.hypot(m.a, m.b) || 1;
};

/** light vector rotated into the body's un-rolled frame (the image is drawn rotated by `roll`) */
function unroll(L: V3, roll: number): V3 {
  const c = Math.cos(-roll),
    s = Math.sin(-roll);
  return [L[0] * c - L[1] * s, L[0] * s + L[1] * c, L[2]];
}

/* ------------------------------------------------------------ Saturn's ring */

let ringCv: HTMLCanvasElement | null = null;
function ringImage(): HTMLCanvasElement | null {
  if (ringCv) return ringCv;
  const strip = texs.get("saturn_ring");
  if (!strip) return null;
  const S = 1024,
    c = S / 2,
    k = c / (RING_OUT + 0.05),
    cv = document.createElement("canvas");
  cv.width = cv.height = S;
  const x = cv.getContext("2d")!,
    id = x.createImageData(S, S),
    px = id.data;
  const info = bodyInfo("saturn"),
    sa = Math.sin(info.incl),
    ca = Math.cos(info.incl);
  const Lr = unroll(DEFAULT_LIGHT, info.roll);
  const L = [Lr[0], -Lr[1] * ca + Lr[2] * sa, Lr[1] * sa + Lr[2] * ca]; // into the planet frame (ring plane = XZ)
  const row = Math.floor(strip.h / 2);
  for (let j = 0; j < S; j++)
    for (let i = 0; i < S; i++) {
      const qx = (i + 0.5 - c) / k,
        qz = (j + 0.5 - c) / k,
        rho = Math.hypot(qx, qz);
      if (rho < RING_IN || rho > RING_OUT) continue;
      const so =
        (row * strip.w +
          Math.min(
            strip.w - 1,
            Math.floor(((rho - RING_IN) / (RING_OUT - RING_IN)) * strip.w),
          )) *
        4;
      const o = (j * S + i) * 4;
      let a = strip.d[so + 3];
      const bb = qx * L[0] + qz * L[2],
        cc = qx * qx + qz * qz - 1;
      const shadow = bb < 0 && bb * bb > cc;
      if (shadow) a *= 0.25;
      px[o] = strip.d[so];
      px[o + 1] = strip.d[so + 1];
      px[o + 2] = strip.d[so + 2];
      px[o + 3] = a;
    }
  x.putImageData(id, 0, 0);
  ringCv = cv;
  return cv;
}

function drawRingHalf(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  front: boolean,
) {
  const img = ringImage();
  if (!img) return;
  const info = bodyInfo("saturn"),
    Ro = (RING_OUT + 0.05) * r;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(info.roll);
  ctx.beginPath();
  ctx.rect(-Ro * 1.1, front ? 0 : -Ro, Ro * 2.2, Ro);
  ctx.clip();
  ctx.scale(1, Math.sin(info.incl));
  ctx.drawImage(img, -Ro, -Ro, Ro * 2, Ro * 2);
  ctx.restore();
}

/* ------------------------------------------------------------ drawing */

function fallbackDisk(
  ctx: CanvasRenderingContext2D,
  info: BodyInfo,
  cx: number,
  cy: number,
  r: number,
  L: V3,
) {
  const g = ctx.createRadialGradient(
    cx + L[0] * r * 0.5,
    cy + L[1] * r * 0.5,
    r * 0.05,
    cx,
    cy,
    r,
  );
  g.addColorStop(0, info.color);
  g.addColorStop(1, "#05060c");
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, TAU);
  ctx.fill();
}

function drawMoons(
  ctx: CanvasRenderingContext2D,
  info: BodyInfo,
  cx: number,
  cy: number,
  r: number,
  t: number,
  back: boolean,
) {
  if (!info.moons) return;
  const squash = Math.max(0.18, Math.sin(info.incl)),
    cr = Math.cos(info.roll),
    sr = Math.sin(info.roll);
  info.moons.forEach((m, i) => {
    const a = t * m.s + i * 2.1;
    if (Math.sin(a) > 0 === back) return;
    const ox = Math.cos(a) * r * m.d,
      oy = Math.sin(a) * r * m.d * squash,
      mr = Math.max(0.7, r * m.r);
    const mx = cx + ox * cr - oy * sr,
      my = cy + ox * sr + oy * cr;
    const g = ctx.createRadialGradient(
      mx - mr * 0.45,
      my - mr * 0.4,
      mr * 0.1,
      mx,
      my,
      mr,
    ); // lit from the default sun direction
    g.addColorStop(0, "#e8e1d6");
    g.addColorStop(0.7, "#8d867c");
    g.addColorStop(1, "#2a2722");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(mx, my, mr, 0, TAU);
    ctx.fill();
  });
}

/**
 * Draw one body at (cx, cy) with radius r. `light` is the direction towards the sun in screen space
 * (x right, y down, z towards the viewer). Respects the caller's globalAlpha.
 */
export function drawRealPlanet(
  ctx: CanvasRenderingContext2D,
  key: BodyKey,
  cx: number,
  cy: number,
  r: number,
  t: number,
  light: V3 = DEFAULT_LIGHT,
) {
  if (r <= 0.3) return;
  const info = bodyInfo(key),
    L = unroll(light, info.roll),
    a0 = ctx.globalAlpha;
  drawMoons(ctx, info, cx, cy, r, t, true);
  if (info.ring) drawRingHalf(ctx, cx, cy, r, false);
  // atmosphere haze just outside the limb
  if (info.atmo && r > 5) {
    const [ar, ag, ab, s] = info.atmo,
      R2 = r * (1 + 0.05 + 4 / r);
    const hg = ctx.createRadialGradient(cx, cy, r * 0.97, cx, cy, R2);
    hg.addColorStop(
      0,
      `rgba(${(ar * 255) | 0},${(ag * 255) | 0},${(ab * 255) | 0},${0.55 * s})`,
    );
    hg.addColorStop(
      1,
      `rgba(${(ar * 255) | 0},${(ag * 255) | 0},${(ab * 255) | 0},0)`,
    );
    ctx.fillStyle = hg;
    ctx.beginPath();
    ctx.arc(cx, cy, R2, 0, TAU);
    ctx.fill();
  }
  if (texs.has(info.tex)) {
    const img = sphereImage(
      key,
      Math.max(4, Math.min(MAX_D, Math.ceil(r * 2 * deviceScale(ctx)))),
      t,
      L,
      false,
    );
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(info.roll);
    ctx.drawImage(img, -r, -r, r * 2, r * 2);
    ctx.restore();
  } else fallbackDisk(ctx, info, cx, cy, r, light);
  if (info.ring) drawRingHalf(ctx, cx, cy, r, true);
  drawMoons(ctx, info, cx, cy, r, t, false);
  ctx.globalAlpha = a0;
}

/** the sun: textured, limb-darkened disk inside a soft corona */
export function drawRealSun(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  t: number,
  alpha = 1,
) {
  if (r <= 0.3 || alpha <= 0.01) return;
  ctx.globalAlpha = alpha;
  for (const [k, a] of [
    [7, 0.1],
    [3.2, 0.22],
    [1.7, 0.45],
  ] as const) {
    const g = ctx.createRadialGradient(x, y, r * 0.8, x, y, r * k);
    g.addColorStop(0, `rgba(255,214,150,${a})`);
    g.addColorStop(0.35, `rgba(255,170,80,${a * 0.35})`);
    g.addColorStop(1, "rgba(255,150,60,0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r * k, 0, TAU);
    ctx.fill();
  }
  if (texs.has("sun")) {
    const img = sphereImage(
      "sun" as BodyKey,
      Math.max(4, Math.min(MAX_D, Math.ceil(r * 2 * deviceScale(ctx)))),
      t,
      DEFAULT_LIGHT,
      true,
    );
    ctx.drawImage(img, x - r, y - r, r * 2, r * 2);
  } else {
    ctx.fillStyle = "#ffd08a";
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}
/** load the textures for the given bodies (plus the sun and Saturn's ring) */
export function prepareRealPlanets(keys: readonly BodyKey[]): Promise<void> {
  const names = new Set<string>(["sun"]);
  keys.forEach((k) => {
    const i = bodyInfo(k);
    names.add(i.tex);
    if (i.night) names.add(i.night);
    if (i.clouds) names.add(i.clouds);
  });
  const jobs = [...names].map((n) => loadTex(n));
  if (keys.includes("saturn")) jobs.push(loadTex("saturn_ring", "png"));
  return Promise.all(jobs).then(() => undefined);
}
export const realPlanetsReady = (keys: readonly BodyKey[]) =>
  keys.every((k) => texs.has(bodyInfo(k).tex));
