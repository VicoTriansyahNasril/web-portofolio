/**
 * The 3D planet stage: one WebGL canvas that renders the single highlighted body at the exact position and
 * size the 2D scene computed for it (orthographic camera, 1 world unit = 1 CSS px).
 *
 * Two layouts:
 *  - "viewport": the canvas is position: fixed and covers only the planet's box clipped to the viewport
 *    (home page, where the 2D scene is a fixed full-screen layer);
 *  - "container": the canvas is position: absolute inside its parent and focus coordinates are relative to
 *    that parent, so page scrolling and CSS transforms move it natively (project page).
 *
 * `render()` returns false when it could not draw (textures not ready or failed, WebGL lost); the caller then
 * draws the 2D planet instead.
 */
import * as THREE from "three";
import { bodyExtent, type BodyKey, type V3 } from "../engine/bodies";
import { PlanetObject } from "./planetObject";
import { stageRect } from "./stageRect";
import { TextureCache } from "./textures";
import type { Quat } from "./trackball";

export interface Focus {
  body: BodyKey;
  /** centre and radius in CSS px (viewport, or container-relative in "container" layout) */
  x: number;
  y: number;
  r: number;
  alpha: number;
  /** direction to the sun in 2D screen space (x right, y down, z towards the viewer) */
  light: V3;
  /** scene time (s), the same clock the 2D renderer spins the planet with */
  t: number;
}

export type StageLayout = "viewport" | "container";

/** canvas sizes snap to this many CSS px so the drawing buffer is not reallocated every frame */
const SNAP = 64;
const snapUp = (v: number) => Math.ceil(v / SNAP) * SNAP;

export class PlanetStage {
  private scene = new THREE.Scene();
  private camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 20000);
  private textures: TextureCache;
  /** per body: its object once the textures are in, or where loading stands */
  private bodies = new Map<BodyKey, PlanetObject | "loading" | "broken">();
  private shown: PlanetObject | null = null;
  /** last values written to the canvas style, so unchanged frames write nothing */
  private css = { left: "", top: "", opacity: "", visible: true };
  private lost = false;
  private disposed = false;
  private bufW = 0;
  private bufH = 0;
  private dpr = 0;

  private constructor(
    private canvas: HTMLCanvasElement,
    private renderer: THREE.WebGLRenderer,
    private layout: StageLayout,
  ) {
    this.camera.position.z = 10000;
    this.textures = new TextureCache(
      Math.min(4, renderer.capabilities.getMaxAnisotropy()),
    );
    canvas.addEventListener("webglcontextlost", this.onLost);
    canvas.style.position = layout === "viewport" ? "fixed" : "absolute";
    canvas.style.pointerEvents = "none";
    this.hide();
  }

  /** null when WebGL is unavailable */
  static create(
    canvas: HTMLCanvasElement,
    layout: StageLayout = "viewport",
  ): PlanetStage | null {
    try {
      const renderer = new THREE.WebGLRenderer({
        canvas,
        alpha: true,
        antialias: true,
        premultipliedAlpha: true,
        powerPreference: "high-performance",
      });
      renderer.setClearColor(0x000000, 0);
      return new PlanetStage(canvas, renderer, layout);
    } catch {
      return null;
    }
  }

  /** start loading the bodies' textures */
  preload(keys: readonly BodyKey[]) {
    keys.forEach((k) => this.ensure(k));
  }
  /** the WebGL context was lost: the page should stay on the 2D planets */
  get failed() {
    return this.lost;
  }

  render(f: Focus | null, q: Quat): boolean {
    const obj = f && !this.lost ? this.ensure(f.body) : null;
    if (!f || !obj) {
      this.hide();
      return false;
    }
    const rect = stageRect(
      f,
      bodyExtent(f.body),
      this.layout === "viewport" ? { w: innerWidth, h: innerHeight } : null,
    );
    if (!rect || f.alpha <= 0.001) {
      this.hide();
      return true; // nothing visible either way
    }
    this.fit(rect.width, rect.height);
    this.place(rect.left + "px", rect.top + "px", String(f.alpha));
    // world: planet at the origin, y up; the canvas box in world units
    const c = this.camera;
    c.left = rect.left - f.x;
    c.right = rect.left + this.bufW - f.x;
    c.top = f.y - rect.top;
    c.bottom = f.y - (rect.top + this.bufH);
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

  private hide() {
    if (!this.css.visible) return;
    this.css.visible = false;
    this.canvas.style.visibility = "hidden";
  }
  private place(left: string, top: string, opacity: string) {
    const st = this.canvas.style,
      c = this.css;
    if (c.left !== left) st.left = c.left = left;
    if (c.top !== top) st.top = c.top = top;
    if (c.opacity !== opacity) st.opacity = c.opacity = opacity;
    if (!c.visible) {
      c.visible = true;
      st.visibility = "visible";
    }
  }

  dispose() {
    this.disposed = true;
    this.canvas.removeEventListener("webglcontextlost", this.onLost);
    this.bodies.forEach((o) => o instanceof PlanetObject && o.dispose());
    this.bodies.clear();
    this.textures.dispose();
    this.renderer.dispose();
  }

  /** resize the drawing buffer when the (snapped) box or the pixel ratio changes */
  private fit(width: number, height: number) {
    const w = snapUp(width),
      h = snapUp(height),
      dpr = Math.min(devicePixelRatio || 1, innerWidth < 700 ? 1.5 : 2);
    if (w === this.bufW && h === this.bufH && dpr === this.dpr) return;
    this.bufW = w;
    this.bufH = h;
    this.dpr = dpr;
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h, false);
    this.canvas.style.width = w + "px";
    this.canvas.style.height = h + "px";
  }

  /** the body's object once its textures are in; starts loading them otherwise */
  private ensure(key: BodyKey): PlanetObject | null {
    const s = this.bodies.get(key);
    if (s) return s instanceof PlanetObject ? s : null;
    this.bodies.set(key, "loading");
    this.textures
      .body(key)
      .then((tex) => {
        if (this.disposed) return;
        const obj = new PlanetObject(key, tex);
        obj.root.visible = false;
        this.scene.add(obj.root);
        this.bodies.set(key, obj);
      })
      .catch(() => this.bodies.set(key, "broken"));
    return null;
  }

  private onLost = (e: Event) => {
    e.preventDefault();
    this.lost = true;
    this.hide();
  };
}
