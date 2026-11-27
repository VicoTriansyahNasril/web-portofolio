/**
 * The 3D planet stage: one WebGL canvas that renders the single highlighted body at the exact screen
 * position and size the 2D scene computed for it (orthographic camera, 1 world unit = 1 CSS px).
 * The canvas only covers the planet's box (clipped to the viewport) to keep the pixel cost low on phones.
 *
 * `render()` returns false when it could not draw (textures not ready, WebGL lost, too slow); the caller
 * then draws the 2D planet instead.
 */
import * as THREE from "three";
import { bodyInfo, type BodyKey, type V3 } from "../engine/bodies";
import { FpsGuard } from "./fpsGuard";
import { PlanetObject } from "./planetObject";
import { stageRect } from "./stageRect";
import { TextureCache } from "./textures";
import type { Quat } from "./trackball";

export interface Focus {
  body: BodyKey;
  /** centre and radius in CSS px, viewport coordinates */
  x: number;
  y: number;
  r: number;
  alpha: number;
  /** direction to the sun in 2D screen space (x right, y down, z towards the viewer) */
  light: V3;
  /** scene time (s), the same clock the 2D renderer spins the planet with */
  t: number;
}

/** canvas sizes snap to this many CSS px so the drawing buffer is not reallocated every frame */
const SNAP = 64;
const WARMUP = 90;
const snapUp = (v: number) => Math.ceil(v / SNAP) * SNAP;

export class PlanetStage {
  private scene = new THREE.Scene();
  private camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 20000);
  private textures: TextureCache;
  private objects = new Map<BodyKey, PlanetObject>();
  private loading = new Set<BodyKey>();
  private broken = new Set<BodyKey>();
  private shown: PlanetObject | null = null;
  private guard = new FpsGuard();
  private lastRender = 0;
  /** frames rendered so far; the first ones (texture upload, shader compile) do not count against the fps */
  private frames = 0;
  private lost = false;
  private bufW = 0;
  private bufH = 0;
  private dpr = 1;

  private constructor(
    private canvas: HTMLCanvasElement,
    private renderer: THREE.WebGLRenderer,
  ) {
    this.camera.position.z = 10000;
    this.textures = new TextureCache(
      Math.min(4, renderer.capabilities.getMaxAnisotropy()),
    );
    canvas.addEventListener("webglcontextlost", this.onLost);
    canvas.style.position = "fixed";
    canvas.style.pointerEvents = "none";
    this.hide();
  }

  /** null when WebGL is unavailable */
  static create(canvas: HTMLCanvasElement): PlanetStage | null {
    try {
      const renderer = new THREE.WebGLRenderer({
        canvas,
        alpha: true,
        antialias: true,
        premultipliedAlpha: true,
        powerPreference: "high-performance",
      });
      renderer.setClearColor(0x000000, 0);
      return new PlanetStage(canvas, renderer);
    } catch {
      return null;
    }
  }

  /** how far the body reaches beyond its radius (ring, moons, atmosphere), in radii */
  static extent(key: BodyKey): number {
    const i = bodyInfo(key);
    let e = 1.12;
    if (i.ring) e = Math.max(e, 2.36);
    for (const m of i.moons ?? []) e = Math.max(e, m.d + m.r + 0.05);
    return e;
  }

  /** start loading the bodies' textures */
  preload(keys: readonly BodyKey[]) {
    keys.forEach((k) => this.ensure(k));
  }
  ready(key: BodyKey) {
    return this.objects.has(key);
  }
  /** WebGL context lost or the frame rate stayed too low: the page should stay on the 2D planets */
  get failed() {
    return this.lost;
  }

  render(f: Focus | null, q: Quat): boolean {
    if (this.lost || !f) {
      this.hide();
      return false;
    }
    const obj = this.ensure(f.body);
    if (!obj) {
      this.hide();
      return false;
    }
    const now = performance.now();
    if (
      this.lastRender &&
      ++this.frames > WARMUP &&
      this.guard.frame((now - this.lastRender) / 1000)
    ) {
      this.lost = true;
      this.hide();
      return false;
    }
    this.lastRender = now;

    const rect = stageRect(
      f,
      PlanetStage.extent(f.body),
      innerWidth,
      innerHeight,
    );
    if (!rect || f.alpha <= 0.001) {
      this.hide();
      return true; // nothing visible either way
    }
    const w = snapUp(rect.width),
      h = snapUp(rect.height);
    const dpr = Math.min(devicePixelRatio || 1, innerWidth < 700 ? 1.5 : 2);
    if (w !== this.bufW || h !== this.bufH || dpr !== this.dpr) {
      this.bufW = w;
      this.bufH = h;
      this.dpr = dpr;
      this.renderer.setPixelRatio(dpr);
      this.renderer.setSize(w, h, false);
      this.canvas.style.width = w + "px";
      this.canvas.style.height = h + "px";
    }
    this.canvas.style.left = rect.left + "px";
    this.canvas.style.top = rect.top + "px";
    this.canvas.style.opacity = String(f.alpha);
    this.canvas.style.visibility = "visible";
    // world: planet at the origin, y up; the canvas box in world units
    const c = this.camera;
    c.left = rect.left - f.x;
    c.right = rect.left + w - f.x;
    c.top = f.y - rect.top;
    c.bottom = f.y - (rect.top + h);
    c.updateProjectionMatrix();

    if (this.shown !== obj) {
      if (this.shown) this.shown.root.visible = false;
      obj.root.visible = true;
      this.shown = obj;
    }
    obj.update(f.r, f.t, f.light, q);
    this.renderer.render(this.scene, c);
    return true;
  }

  hide() {
    this.canvas.style.visibility = "hidden";
    this.lastRender = 0;
  }

  dispose() {
    this.canvas.removeEventListener("webglcontextlost", this.onLost);
    this.objects.forEach((o) => o.dispose());
    this.objects.clear();
    this.textures.dispose();
    this.renderer.dispose();
  }

  private ensure(key: BodyKey): PlanetObject | null {
    const o = this.objects.get(key);
    if (o) return o;
    if (!this.loading.has(key) && !this.broken.has(key)) {
      this.loading.add(key);
      this.textures
        .body(key)
        .then((tex) => {
          const obj = new PlanetObject(key, tex);
          obj.root.visible = false;
          this.scene.add(obj.root);
          this.objects.set(key, obj);
        })
        .catch(() => this.broken.add(key))
        .finally(() => this.loading.delete(key));
    }
    return null;
  }

  private onLost = (e: Event) => {
    e.preventDefault();
    this.lost = true;
    this.hide();
  };
}
