/**
 * Scenery for the journal road trip, seen from the side at night: the same
 * moonlit ranges as the camp hero, a meadow with stands of pines, the road
 * the van drives along and a grassy verge with reflector posts. Every layer
 * pans at its own rate (parallax), so driving reads as depth: the far peaks
 * barely move, the verge rushes past.
 *
 * Heavy work (ranges, textures) happens in `resize`; `draw` only blits and
 * fills, and is called while the van is moving.
 */
import { buildRange, drawRange, meadowTexture, type Range } from "./terrain";

export type SceneDims = {
  W: number;
  H: number;
  /** drawing scale, as in the camp hero */
  S: number;
  /** horizon: where the ranges meet the meadow */
  GY: number;
  roadTop: number;
  roadBot: number;
  /** total road length the camera will pan over */
  travel: number;
};

/** pan rate of each layer relative to the road */
const PAR = {
  far: 0.06,
  forest: 0.18,
  hills: 0.38,
  meadow: 0.6,
  pinesFar: 0.62,
  pinesNear: 0.88,
  verge: 1.18,
};
/** widest layer we build; beyond it a layer wraps (only on very long trips) */
const MAX_LAYER = 24000;

const hash = (n: number) => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};
/** smooth 1D value noise: stands of trees and open meadow */
const clump = (x: number) => {
  const i = Math.floor(x),
    f = x - i;
  const k = f * f * (3 - 2 * f);
  return hash(i) + (hash(i + 1) - hash(i)) * k;
};

type Layer = { range: Range; w: number; f: number };

export function createRoadScene(canvas: HTMLCanvasElement) {
  const x = canvas.getContext("2d")!;
  let dims: SceneDims | null = null;
  let layers: Layer[] = [];
  let meadowTex: HTMLCanvasElement | null = null;
  let vergeTex: HTMLCanvasElement | null = null;

  const layerWidth = (W: number, travel: number, f: number) =>
    Math.min(MAX_LAYER, Math.ceil(W + travel * f + 4));

  function resize(d: SceneDims, dpr: number) {
    dims = d;
    const { W, H, S, GY, roadTop, roadBot, travel } = d;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    x.setTransform(dpr, 0, 0, dpr, 0, 0);
    const mk = (
      kind: "far" | "forest" | "hills",
      f: number,
      base: number,
      amp: number,
      seed: number,
    ) => {
      const w = layerWidth(W, travel, f);
      return {
        range: buildRange(kind, w, base, GY + 3, amp, seed, S, W),
        w,
        f,
      };
    };
    layers = [
      mk("far", PAR.far, GY - 6 * S, 150 * S, 0.37),
      mk("forest", PAR.forest, GY + 1, 70 * S, 2.71),
      mk("hills", PAR.hills, GY + 2, 28 * S, 5.13),
    ];
    meadowTex = meadowTexture(W, Math.max(1, roadTop - GY), S);
    vergeTex = meadowTexture(W, Math.max(1, H - roadBot), S * 1.6);
  }

  /** a texture as wide as the screen, tiled as it pans */
  const tile = (img: HTMLCanvasElement, off: number, y: number, h: number) => {
    const W = dims!.W;
    const o = ((off % W) + W) % W;
    x.drawImage(img, -o, y, W, h);
    x.drawImage(img, W - o, y, W, h);
  };

  /** a pine: stacked tiers on a short trunk, a cool moonlit rim on the left */
  const pine = (
    px: number,
    base: number,
    h: number,
    col: string,
    rim: string,
  ) => {
    const w = h * 0.36;
    x.fillStyle = col;
    x.fillRect(px - h * 0.025, base - h * 0.14, h * 0.05, h * 0.14);
    x.beginPath();
    for (let k = 0; k < 3; k++) {
      const top = base - h + k * h * 0.26;
      const bot = base - h * 0.1 - (2 - k) * h * 0.2;
      const ww = w * (0.55 + k * 0.25);
      x.moveTo(px, top);
      x.lineTo(px + ww, bot);
      x.lineTo(px - ww, bot);
      x.closePath();
    }
    x.fill();
    x.strokeStyle = rim;
    x.lineWidth = 1;
    x.beginPath();
    x.moveTo(px, base - h);
    x.lineTo(px - w * 0.6, base - h * 0.55);
    x.stroke();
  };

  /** one row of trees at its own depth, laid out along the world */
  const pines = (
    cam: number,
    f: number,
    spacing: number,
    seed: number,
    base: (i: number) => number,
    height: (i: number) => number,
    col: string,
    rim: string,
  ) => {
    const { W } = dims!;
    const off = cam * f;
    const i0 = Math.floor((off - 60) / spacing),
      i1 = Math.ceil((off + W + 60) / spacing);
    for (let i = i0; i <= i1; i++) {
      if (clump(i / 7 + seed) < 0.48) continue; // open meadow
      if (hash(i * 3.1 + seed) < 0.25) continue;
      const px = i * spacing + (hash(i + seed) - 0.5) * spacing * 0.8 - off;
      pine(px, base(i), height(i), col, rim);
    }
  };

  function draw(cam: number) {
    if (!dims) return;
    const { W, H, S, GY, roadTop, roadBot } = dims;
    x.clearRect(0, 0, W, H);

    // the ranges, far to near, with blue mist pooling at their feet
    const [far, forest, hills] = layers;
    const range = (l: Layer, top: string, foot: string, relief: number) => {
      // the camera starts left of the road's origin (the van isn't at the
      // screen's edge): measure from a screen further left so a layer's
      // offset is never negative and its left end never shows
      let off = (cam + W) * l.f;
      if (off > l.w - W) off %= Math.max(1, l.w - W);
      x.save();
      x.translate(-off, 0);
      drawRange(x, l.range, l.w, top, foot, GY, relief);
      x.restore();
    };
    const mist = (y0: number, k: number) => {
      const g = x.createLinearGradient(0, y0, 0, GY + 2);
      g.addColorStop(0, "rgba(58,68,112,0)");
      g.addColorStop(1, `rgba(58,68,112,${k})`);
      x.fillStyle = g;
      x.fillRect(0, y0, W, GY + 2 - y0);
    };
    if (far) range(far, "#1c2040", "#272a4a", 0.22);
    mist(GY - 34 * S, 0.12);
    if (forest) range(forest, "#121428", "#1a1c32", 0.3);
    mist(GY - 14 * S, 0.08);
    if (hills) range(hills, "#0f1a14", "#1f3a26", 0.3);

    // meadow out to the road
    const mg = x.createLinearGradient(0, GY, 0, roadTop);
    mg.addColorStop(0, "#26432c");
    mg.addColorStop(0.25, "#1d3624");
    mg.addColorStop(1, "#122417");
    x.fillStyle = mg;
    x.fillRect(0, GY, W, roadTop - GY);
    if (meadowTex) {
      x.save();
      x.globalCompositeOperation = "overlay";
      x.globalAlpha = 0.4;
      tile(meadowTex, cam * PAR.meadow, GY, roadTop - GY);
      x.restore();
    }

    // stands of pines: a small far row near the horizon, a tall near row
    const band = roadTop - GY;
    pines(
      cam,
      PAR.pinesFar,
      30 * S,
      11.3,
      (i) => GY + band * 0.3 + hash(i * 1.7) * 5 * S,
      (i) => (16 + 16 * hash(i * 2.3)) * S,
      "#0b1813",
      "rgba(150,170,210,.12)",
    );
    pines(
      cam,
      PAR.pinesNear,
      54 * S,
      47.9,
      (i) => roadTop - 5 * S - hash(i * 1.3) * 7 * S,
      (i) => (44 + 46 * hash(i * 2.9)) * S,
      "#07110c",
      "rgba(170,190,230,.16)",
    );

    // the road: asphalt, pale shoulder lines, a dashed centre line
    const rg = x.createLinearGradient(0, roadTop, 0, roadBot);
    rg.addColorStop(0, "#1b1f2c");
    rg.addColorStop(1, "#11141e");
    x.fillStyle = rg;
    x.fillRect(0, roadTop, W, roadBot - roadTop);
    x.fillStyle = "rgba(236,226,205,.22)";
    x.fillRect(0, roadTop + 3 * S, W, 1.5 * S);
    x.fillRect(0, roadBot - 5 * S, W, 2 * S);
    const dash = 46 * S,
      gap = 40 * S,
      period = dash + gap;
    const cy = roadTop + (roadBot - roadTop) * 0.5;
    x.fillStyle = "rgba(255,214,150,.55)";
    for (let px = -(((cam % period) + period) % period); px < W; px += period)
      x.fillRect(px, cy - 1.2 * S, dash, 2.4 * S);

    // the verge in front: dark grass rushing past, reflector posts
    const vg = x.createLinearGradient(0, roadBot, 0, H);
    vg.addColorStop(0, "#0e1c12");
    vg.addColorStop(1, "#040806");
    x.fillStyle = vg;
    x.fillRect(0, roadBot, W, H - roadBot);
    if (vergeTex) {
      x.save();
      x.globalCompositeOperation = "overlay";
      x.globalAlpha = 0.5;
      tile(vergeTex, cam * PAR.verge, roadBot, H - roadBot);
      x.restore();
    }
    const postGap = 210 * S,
      off = cam * PAR.verge;
    for (
      let i = Math.floor(off / postGap) - 1;
      i * postGap - off < W + postGap;
      i++
    ) {
      const px = i * postGap - off;
      const top = roadBot - 8 * S,
        h = 26 * S;
      x.fillStyle = "#cfc8b8";
      x.fillRect(px, top, 4 * S, h);
      x.fillStyle = "#e0893a";
      x.fillRect(px, top + 3 * S, 4 * S, 5 * S);
    }
  }

  return { resize, draw };
}
