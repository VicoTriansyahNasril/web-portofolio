/**
 * Painted planet artwork. Each world is drawn from an image instead of the procedural 3D diorama,
 * so the site looks exactly like the illustrated reference.
 *
 * Sources, in order of preference:
 *   1. /planets/<key>.png   — one image per world (transparent background recommended, ≥1024px)
 *   2. /planets/sheet.png   — a 3×2 sheet (tree, galaxy, city / gyroscope, forge, crystal) on black;
 *                             the black background is keyed to transparent at load time.
 */
import { WORLD_KEYS, type WorldKey } from "../worldKeys";

export type Art = Partial<Record<WorldKey, HTMLCanvasElement>>;

/** tile order of the sheet, row-major */
const SHEET_ORDER: WorldKey[] = [
  "school",
  "voice",
  "kos",
  "clock",
  "bread",
  "core",
];

const load = (src: string) =>
  new Promise<HTMLImageElement | null>((res) => {
    const im = new Image();
    im.onload = () => res(im);
    im.onerror = () => res(null);
    im.src = src;
  });

/** copy an image region to a canvas, turning near-black pixels transparent (soft key) */
function keyed(
  im: HTMLImageElement,
  sx: number,
  sy: number,
  sw: number,
  sh: number,
  key = true,
) {
  const cv = document.createElement("canvas");
  cv.width = sw;
  cv.height = sh;
  const c = cv.getContext("2d", { willReadFrequently: true })!;
  c.drawImage(im, sx, sy, sw, sh, 0, 0, sw, sh);
  if (!key) return cv;
  const d = c.getImageData(0, 0, sw, sh),
    px = d.data;
  for (let i = 0; i < px.length; i += 4) {
    const m = Math.max(px[i], px[i + 1], px[i + 2]);
    const a = Math.min(1, Math.max(0, (m - 16) / 56)); // 0 at pure black → 1 at mid tones
    px[i + 3] = Math.round(px[i + 3] * a);
  }
  c.putImageData(d, 0, 0);
  // trim the stray star specks that survived keying: fade the outer 6% of each tile
  const g = c.createRadialGradient(
    sw / 2,
    sh / 2,
    Math.min(sw, sh) * 0.42,
    sw / 2,
    sh / 2,
    Math.min(sw, sh) * 0.56,
  );
  g.addColorStop(0, "rgba(0,0,0,1)");
  g.addColorStop(1, "rgba(0,0,0,0)");
  c.globalCompositeOperation = "destination-in";
  c.fillStyle = g;
  c.fillRect(0, 0, sw, sh);
  // and fade the tile edges so neighbouring panels of the sheet never bleed in
  for (const [x0, y0, x1, y1] of [
    [0, 0, 0, sh * 0.07],
    [0, sh, 0, sh * 0.93],
    [0, 0, sw * 0.05, 0],
    [sw, 0, sw * 0.95, 0],
  ] as const) {
    const lg = c.createLinearGradient(x0, y0, x1, y1);
    lg.addColorStop(0, "rgba(0,0,0,0)");
    lg.addColorStop(1, "rgba(0,0,0,1)");
    c.fillStyle = lg;
    c.fillRect(0, 0, sw, sh);
  }
  return cv;
}

let promise: Promise<Art | null> | null = null;
export function loadArt(): Promise<Art | null> {
  if (promise) return promise;
  promise = (async () => {
    const art: Art = {};
    const singles = await Promise.all(
      WORLD_KEYS.map((k) => load(`/planets/${k}.png`)),
    );
    singles.forEach((im, i) => {
      if (im)
        art[WORLD_KEYS[i]] = keyed(
          im,
          0,
          0,
          im.naturalWidth,
          im.naturalHeight,
          false,
        );
    });
    const missing = WORLD_KEYS.filter((k) => !art[k]);
    if (missing.length) {
      const sheet = await load("/planets/sheet.png");
      if (sheet) {
        const tw = sheet.naturalWidth / 3,
          th = sheet.naturalHeight / 2;
        SHEET_ORDER.forEach((k, i) => {
          if (!art[k])
            art[k] = keyed(
              sheet,
              (i % 3) * tw,
              Math.floor(i / 3) * th,
              Math.floor(tw),
              Math.floor(th),
            );
        });
      }
    }
    return Object.keys(art).length ? art : null;
  })();
  return promise;
}
