/**
 * Painted terrain for the journal camp scene: mountain ranges with real
 * relief and a textured meadow. Everything heavy is built once per resize;
 * per frame the scene only fills a cached outline with the light-level
 * colours and lays the cached relief over it (overlay blend), so the same
 * shading works from moonlit night to bright day.
 */

/* ---------- seeded value noise ---------- */
const hash = (n: number) => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};
const hash2 = (x: number, y: number) => {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
};
const fade = (t: number) => t * t * (3 - 2 * t);

function noise1(x: number) {
  const i = Math.floor(x),
    f = x - i;
  return hash(i) + (hash(i + 1) - hash(i)) * fade(f);
}
function noise2(x: number, y: number) {
  const ix = Math.floor(x),
    iy = Math.floor(y);
  const fx = fade(x - ix),
    fy = fade(y - iy);
  const a = hash2(ix, iy),
    b = hash2(ix + 1, iy),
    c = hash2(ix, iy + 1),
    d = hash2(ix + 1, iy + 1);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}
function fbm1(x: number, oct: number) {
  let v = 0,
    a = 0.5,
    f = 1,
    n = 0;
  for (let i = 0; i < oct; i++) {
    v += a * noise1(x * f + i * 17.3);
    n += a;
    a *= 0.5;
    f *= 2.03;
  }
  return v / n;
}
/** sharp crests: folded noise, squared */
function ridged1(x: number, oct: number) {
  let v = 0,
    a = 0.5,
    f = 1,
    n = 0;
  for (let i = 0; i < oct; i++) {
    const r = 1 - Math.abs(noise1(x * f + i * 9.1) * 2 - 1);
    v += a * r * r;
    n += a;
    a *= 0.5;
    f *= 2.1;
  }
  return v / n;
}
function ridged2(x: number, y: number, oct: number) {
  let v = 0,
    a = 0.5,
    f = 1,
    n = 0;
  for (let i = 0; i < oct; i++) {
    const r = 1 - Math.abs(noise2(x * f + i * 5.3, y * f - i * 3.7) * 2 - 1);
    v += a * r * r;
    n += a;
    a *= 0.5;
    f *= 2.07;
  }
  return v / n;
}

export type RangeKind = "far" | "forest" | "hills";

export type Range = {
  /** filled outline, from the crest down to the bottom edge */
  path: Path2D;
  /** grey relief map (128 = no change), drawn with overlay inside the path */
  relief: HTMLCanvasElement;
  /** top of the relief map (screen px) and its height */
  top: number;
  h: number;
};

/**
 * One mountain range. `base` is the screen y of its foot, `amp` its height.
 * far: tall, ridged and hazy; forest: wooded mid hills with a canopy edge;
 * hills: low rolling foothills with clumps of trees on the crest.
 */
export function buildRange(
  kind: RangeKind,
  W: number,
  base: number,
  bottom: number,
  amp: number,
  seed: number,
  S: number,
  /** width one "screen" of features spans (defaults to W); a wider W then
   *  carries on the same landscape instead of stretching it */
  featureW = W,
): Range {
  const step = 2;
  const n = Math.ceil(W / step) + 1;
  const crest = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const px = i * step;
    const u = px / Math.max(featureW, 1) + seed;
    let h: number;
    if (kind === "far") {
      // massifs (contrast-stretched so it isn't one long plateau) with
      // sharp crests and saddles riding on them
      let b = Math.min(1, Math.max(0, (fbm1(u * 1.8, 4) - 0.3) / 0.42));
      b = b * b * (3 - 2 * b);
      const sharp = ridged1(u * 5.5, 5);
      h = 0.1 + 0.55 * b + 0.4 * sharp * (0.35 + 0.65 * b);
    } else if (kind === "forest") {
      let b = Math.min(1, Math.max(0, (fbm1(u * 3, 4) - 0.28) / 0.45));
      b = b * b * (3 - 2 * b);
      h = 0.15 + 0.7 * b + 0.15 * ridged1(u * 9, 3);
      // tree canopy: fine, soft-topped bumps along the skyline
      h += ((noise1(px / (3.2 * S)) - 0.5) * 3.2 * S) / amp;
    } else {
      h = 0.3 + 0.7 * fbm1(u * 2.6, 3);
      // clumps of trees sitting on the crest
      const clump = Math.max(0, noise1(px / (90 * S) + seed * 7) - 0.55) / 0.45;
      h += (clump * (6 + 6 * noise1(px / (5 * S))) * S) / amp;
    }
    crest[i] = base - Math.max(0, h) * amp;
  }
  const crestAt = (px: number) => {
    const f = Math.min(n - 1, Math.max(0, px / step));
    const i = Math.floor(f),
      k = f - i;
    return (
      crest[i] + ((crest[Math.min(n - 1, i + 1)] ?? crest[i]) - crest[i]) * k
    );
  };

  const path = new Path2D();
  path.moveTo(0, bottom);
  for (let i = 0; i < n; i++) path.lineTo(i * step, crest[i]);
  path.lineTo(W, bottom);
  path.closePath();

  // relief at half resolution (soft by nature, scaled up smoothly)
  let top = Infinity;
  for (let i = 0; i < n; i++) top = Math.min(top, crest[i]);
  top = Math.floor(top - 2);
  const h = Math.max(1, Math.ceil(bottom - top));
  const r = 0.5;
  const cw = Math.max(1, Math.round(W * r)),
    ch = Math.max(1, Math.round(h * r));
  const c = document.createElement("canvas");
  c.width = cw;
  c.height = ch;
  const x = c.getContext("2d")!;
  const img = x.createImageData(cw, ch);
  const d = img.data;
  // light from the low sun on the left, a little from above
  const lx = -0.75,
    ly = -0.45,
    lz = 0.5;
  const sc = (kind === "far" ? 120 : kind === "forest" ? 60 : 70) * S;
  const relief = kind === "far" ? 0.55 : kind === "forest" ? 0.4 : 0.3;
  for (let py = 0; py < ch; py++) {
    const y = top + py / r;
    for (let px = 0; px < cw; px++) {
      const X = px / r;
      const cy = crestAt(X);
      const o = (py * cw + px) * 4;
      let g = 128;
      if (y >= cy - 1) {
        const depth = (y - cy) / amp; // 0 at the crest
        // spurs: the crest's slope carries down the face, fading with depth
        // which side of the massif this point is on: the crest's slope,
        // averaged over a window that widens with depth, so light and shade
        // part along lines running diagonally down from each peak
        const w = 4 + (y - cy) * 1.3;
        const slope = (crestAt(X - w) - crestAt(X + w)) / (2 * w); // >0: rising right
        const spur = Math.tanh(slope * 3) * Math.exp(-depth * 0.9);
        // gullies and ribs: ridged noise stretched down the slope
        const hx = X / sc,
          hy = (y - base) / (sc * (kind === "far" ? 0.9 : 1.3));
        const e = 0.6;
        const h0 = ridged2(hx, hy, 4);
        const dx = ridged2(hx + e / sc, hy, 4) - h0;
        const dy = ridged2(hx, hy + e / sc, 4) - h0;
        const nx = -dx * 40,
          ny = -dy * 40;
        const len = Math.hypot(nx, ny, 1);
        const shade = (nx * lx + ny * ly + lz) / len - 0.35;
        g += 70 * spur + 120 * relief * shade * Math.exp(-depth * 0.8);
        // crests catch light, valleys hold shade
        g += (h0 - 0.5) * 40 * relief;
        if (kind === "forest" || kind === "hills") {
          // tree crowns: dark speckle with lit tops
          const t = noise2(X / (2.2 * S), y / (1.8 * S));
          if (t > 0.62) g -= (t - 0.62) * 160;
          else if (t < 0.18) g += 12;
        }
        if (kind === "hills") {
          // grassy slopes between the clumps stay smooth and light
          g += 8 * Math.exp(-depth * 3);
        }
        // fade the relief into the haze at the foot
        const foot = Math.min(1, Math.max(0, (base - y) / (amp * 0.35) + 0.15));
        g = 128 + (g - 128) * (0.35 + 0.65 * foot);
      }
      g = Math.max(0, Math.min(255, g));
      d[o] = d[o + 1] = d[o + 2] = g;
      d[o + 3] = 255;
    }
  }
  x.putImageData(img, 0, 0);
  return { path, relief: c, top, h };
}

/** draw a range: outline filled with a vertical gradient, relief on top */
export function drawRange(
  x: CanvasRenderingContext2D,
  r: Range,
  W: number,
  topCol: string,
  footCol: string,
  footY: number,
  reliefAlpha: number,
) {
  const g = x.createLinearGradient(0, r.top, 0, footY);
  g.addColorStop(0, topCol);
  g.addColorStop(1, footCol);
  x.fillStyle = g;
  x.fill(r.path);
  if (reliefAlpha <= 0) return;
  x.save();
  x.clip(r.path);
  x.globalCompositeOperation = "overlay";
  x.globalAlpha = reliefAlpha;
  x.drawImage(r.relief, 0, r.top, W, r.h);
  x.restore();
}

/**
 * Meadow texture (grey, 128 = no change, for an overlay blend): tufts and
 * streaks that shrink and crowd towards the horizon, mown-looking bands and
 * the odd bare patch, so the field reads as ground rather than a gradient.
 */
export function meadowTexture(W: number, MH: number, S: number) {
  const r = 0.75;
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(W * r));
  c.height = Math.max(1, Math.round(MH * r));
  const x = c.getContext("2d")!;
  x.scale(r, r);
  x.fillStyle = "rgb(128,128,128)";
  x.fillRect(0, 0, W, MH);
  // broad undulations: soft light/dark bands following the ground's swells
  for (let i = 0; i < 14; i++) {
    const k = Math.random();
    const y = k * k * MH;
    const hgt = (6 + 60 * k) * S;
    const g = x.createLinearGradient(0, y - hgt, 0, y + hgt);
    const v = Math.random() < 0.5 ? 150 : 100;
    g.addColorStop(0, `rgba(${v},${v},${v},0)`);
    g.addColorStop(0.5, `rgba(${v},${v},${v},.35)`);
    g.addColorStop(1, `rgba(${v},${v},${v},0)`);
    x.fillStyle = g;
    x.fillRect(0, y - hgt, W, hgt * 2);
  }
  // tufts: short strokes, tiny and dense near the horizon
  const N = Math.round((W * MH) / 55);
  x.lineCap = "round";
  for (let i = 0; i < N; i++) {
    const k = Math.pow(Math.random(), 0.75);
    const y = k * MH;
    const px = Math.random() * W;
    const len = (1 + 14 * k * k) * S * (0.6 + Math.random() * 0.8);
    const v =
      Math.random() < 0.55 ? 70 + Math.random() * 40 : 165 + Math.random() * 45;
    x.strokeStyle = `rgba(${v | 0},${v | 0},${v | 0},${0.25 + 0.35 * Math.random()})`;
    x.lineWidth = (0.4 + 1.4 * k) * S;
    const a = (Math.random() - 0.5) * 0.9;
    x.beginPath();
    x.moveTo(px, y);
    x.lineTo(px + Math.sin(a) * len, y - Math.cos(a) * len * 0.6);
    x.stroke();
  }
  return c;
}
