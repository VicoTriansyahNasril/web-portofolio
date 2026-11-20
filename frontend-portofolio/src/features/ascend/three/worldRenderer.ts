/**
 * Renders a project's 3D world off-screen and blits it into a 2D canvas with drawImage,
 * so the 2D scene keeps full control of position, scale, fades and choreography.
 * Loaded lazily (dynamic import) — the 2D fallback planet is drawn until this is ready.
 */
import * as THREE from "three";
import { createWorld, type World } from "./worlds";
import type { WorldKey } from "../worldKeys";

export interface WorldRenderer {
  draw(
    ctx: CanvasRenderingContext2D,
    key: WorldKey,
    x: number,
    y: number,
    r: number,
    t: number,
  ): boolean;
  dispose(): void;
}

export function createWorldRenderer(): WorldRenderer | null {
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
  camera.position.set(0, 2.2, 9.4);
  camera.lookAt(0, 0, 0);
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0x9aa6ff, 0x120a06, 0.6));
  const sun = new THREE.DirectionalLight(0xfff0dc, 2.6);
  sun.position.set(-8, 10, 8);
  scene.add(sun);
  const rim = new THREE.DirectionalLight(0x6f86ff, 0.8);
  rim.position.set(8, 2, -6);
  scene.add(rim);

  // one renderer per output size bucket: resizing a WebGL canvas every call would be costly
  const make = (size: number) => {
    const r = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: "high-performance",
    });
    r.setPixelRatio(1);
    r.setSize(size, size, false);
    r.setClearColor(0x000000, 0);
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.15;
    r.outputColorSpace = THREE.SRGBColorSpace;
    return r;
  };
  let buckets: Array<[number, THREE.WebGLRenderer]>;
  try {
    buckets = [
      [70, make(288)],
      [220, make(640)],
      [Infinity, make(1280)],
    ];
  } catch {
    return null; // no WebGL: caller keeps the 2D planets
  }

  const built = new Map<WorldKey, World | null>(); // null = failed to build, keep the 2D fallback for that world
  const get = (k: WorldKey) => {
    if (built.has(k)) return built.get(k)!;
    try {
      const w = createWorld(k, camera);
      w.g.rotation.x = 0.3;
      scene.add(w.g);
      built.set(k, w);
      return w;
    } catch (e) {
      console.error(
        "[ascend] world failed to build:",
        k,
        (e as Error)?.stack ?? e,
      );
      built.set(k, null);
      return null;
    }
  };
  const canBlur =
    typeof CanvasRenderingContext2D !== "undefined" &&
    "filter" in CanvasRenderingContext2D.prototype;
  // output image size per unit of on-screen planet radius (world body ≈ 1.5 units)
  const span =
    (2 * Math.tan((15 * Math.PI) / 180) * camera.position.length()) / 1.5;

  return {
    draw(ctx, key, x, y, r, t) {
      if (r < 1) return false;
      t = Math.max(0, t); // rAF timestamps can precede the construction time by a few ms; negative t breaks curve sampling
      const w = get(key);
      if (!w) return false;
      built.forEach((o) => {
        if (o) o.g.visible = o === w;
      });
      w.g.rotation.y = t * 0.22;
      try {
        w.up.forEach((f) => f(t));
      } catch (e) {
        console.error(
          "[ascend] world update failed:",
          key,
          (e as Error)?.stack ?? e,
        );
        built.set(key, null);
        return false;
      }
      const renderer = buckets.find(([max]) => r <= max)![1];
      renderer.render(scene, camera);
      const s = r * span,
        img = renderer.domElement;
      // cheap bloom: an additive blurred copy under the sharp image
      if (canBlur && r >= 18) {
        const a = ctx.globalAlpha;
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        ctx.globalAlpha = a * (r > 300 ? 0.22 : 0.42); // gentler on the hero close-up
        ctx.filter = `blur(${Math.min(22, Math.max(5, r * 0.07)).toFixed(1)}px)`;
        ctx.drawImage(img, x - s * 0.54, y - s * 0.54, s * 1.08, s * 1.08);
        ctx.restore();
      }
      ctx.drawImage(img, x - s / 2, y - s / 2, s, s);
      return true;
    },
    dispose() {
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        m.geometry?.dispose();
        const mat = m.material;
        (Array.isArray(mat) ? mat : mat ? [mat] : []).forEach((x) =>
          x.dispose(),
        );
      });
      buckets.forEach(([, r]) => {
        r.dispose();
        r.forceContextLoss();
      });
      built.clear();
    },
  };
}
