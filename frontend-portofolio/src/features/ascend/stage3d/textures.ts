/** Loads the real surface maps (public/planets/real) as three.js textures, raw colour values like the 2D renderer. */
import * as THREE from "three";
import { bodyInfo, fillGaps, type BodyKey } from "../engine/bodies";

export interface BodyTextures {
  day: THREE.Texture;
  night?: THREE.Texture;
  clouds?: THREE.Texture;
  ring?: THREE.Texture;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = "async";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("texture failed: " + src));
    img.src = src;
  });
}

/** the Pluto mosaic has unimaged (black) areas: fill them like the 2D renderer does */
function patched(img: HTMLImageElement): HTMLCanvasElement {
  const cv = document.createElement("canvas");
  cv.width = img.naturalWidth;
  cv.height = img.naturalHeight;
  const x = cv.getContext("2d", { willReadFrequently: true })!;
  x.drawImage(img, 0, 0);
  const id = x.getImageData(0, 0, cv.width, cv.height);
  fillGaps(id.data);
  x.putImageData(id, 0, 0);
  return cv;
}

export class TextureCache {
  private map = new Map<string, Promise<THREE.Texture>>();
  private done = new Map<string, THREE.Texture>();
  constructor(private anisotropy: number) {}

  private get(name: string, ext = "jpg", wrap = true): Promise<THREE.Texture> {
    let p = this.map.get(name);
    if (!p) {
      p = loadImage(`/planets/real/${name}.${ext}`).then((img) => {
        const t = new THREE.Texture(name === "pluto" ? patched(img) : img);
        t.colorSpace = THREE.NoColorSpace;
        if (wrap) t.wrapS = THREE.RepeatWrapping;
        t.anisotropy = this.anisotropy;
        t.needsUpdate = true;
        this.done.set(name, t);
        return t;
      });
      this.map.set(name, p);
    }
    return p;
  }

  /** load everything a body needs; rejects when any map fails (the caller keeps the 2D planet) */
  async body(key: BodyKey): Promise<BodyTextures> {
    const i = bodyInfo(key);
    const [day, night, clouds, ring] = await Promise.all([
      this.get(i.tex),
      i.night ? this.get(i.night) : undefined,
      i.clouds ? this.get(i.clouds) : undefined,
      i.ring ? this.get("saturn_ring", "png", false) : undefined,
    ]);
    return { day, night, clouds, ring };
  }

  dispose() {
    this.done.forEach((t) => t.dispose());
    this.done.clear();
    this.map.clear();
  }
}
