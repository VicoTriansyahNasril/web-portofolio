/**
 * Real 3D props for the journal camp scene: a classic minibus (van) with a
 * traveller sitting on its roof. Rendered with three.js on a transparent
 * canvas sandwiched between the 2D back layer (sky, meadow) and the 2D front
 * layer (front grass, fireflies). The 2D scene decides where things stand
 * (screen x, ground y, pixel width); this stage just puts them there.
 *
 * Models: public/models/journal (see CREDITS.txt there).
 */
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { toCreasedNormals } from "three/examples/jsm/utils/BufferGeometryUtils.js";

export type CampLayout = {
  W: number;
  H: number;
  /** RV: bottom-centre on screen and target on-screen length in px */
  rvX: number;
  rvY: number;
  rvPx: number;
};

const night = new THREE.Color();
const tmp = new THREE.Color();
const lerpHex = (a: number, b: number, k: number) =>
  night.setHex(a).lerp(tmp.setHex(b), k);

/** the vehicle model: file, yaw that turns its cab front-left towards us, and
 *  which local x direction points to its rear (for seating the traveller) */
const VEHICLE = { file: "van.glb", yaw: -2.0, rear: -1 };

/**
 * Maps for a single-texture vehicle, derived from its colour atlas:
 *  - glow: the dark, neutral-grey glass pixels, cleaned of JPEG speckle and
 *    feathered, with soft variation so the cabin light isn't a flat fill;
 *  - rough: glossy glass, satin paint and chrome, matte tyres and filler.
 */
function vehicleMaps(map: THREE.Texture) {
  const img = map.image as CanvasImageSource & {
    width: number;
    height: number;
  };
  if (!img?.width) return null;
  const S = 1024;
  const canvas = () => {
    const c = document.createElement("canvas");
    c.width = c.height = S;
    return [c, c.getContext("2d", { willReadFrequently: true })!] as const;
  };
  const [, sx] = canvas();
  sx.drawImage(img, 0, 0, S, S);
  const px = sx.getImageData(0, 0, S, S).data;

  // 1. raw glass mask + roughness
  const [raw, rx] = canvas();
  const [rough, gx] = canvas();
  const md = rx.createImageData(S, S),
    rd = gx.createImageData(S, S);
  for (let i = 0; i < px.length; i += 4) {
    const r = px[i],
      g = px[i + 1],
      b = px[i + 2];
    const mx = Math.max(r, g, b),
      mn = Math.min(r, g, b);
    // glass is cool grey (b ≥ g ≥ r); tyres and filler are warm (r > b)
    const glass =
      mx >= 34 && mx <= 88 && mx - mn <= 12 && b >= r - 2 && g >= r - 2;
    const v = glass ? 255 : 0;
    md.data[i] = md.data[i + 1] = md.data[i + 2] = v;
    md.data[i + 3] = 255;
    // roughness lives in G: glass 0.1, bright paint/chrome 0.4, darks 0.85
    const rgh = glass ? 26 : mx > 150 ? 100 : mx > 90 ? 130 : 215;
    rd.data[i] = rd.data[i + 2] = 0;
    rd.data[i + 1] = rgh;
    rd.data[i + 3] = 255;
  }
  rx.putImageData(md, 0, 0);
  gx.putImageData(rd, 0, 0);

  // 2. close speckle holes: blur, re-threshold
  const [closed, cx] = canvas();
  cx.filter = "blur(3px)";
  cx.drawImage(raw, 0, 0);
  cx.filter = "none";
  const cd = cx.getImageData(0, 0, S, S);
  for (let i = 0; i < cd.data.length; i += 4) {
    const v = cd.data[i] > 120 ? 255 : 0;
    cd.data[i] = cd.data[i + 1] = cd.data[i + 2] = v;
  }
  cx.putImageData(cd, 0, 0);

  // 3. feather the edge and modulate with soft blobs (curtains, lamp falloff)
  const [glow, wx] = canvas();
  wx.filter = "blur(1.5px)";
  wx.drawImage(closed, 0, 0);
  wx.filter = "none";
  wx.globalCompositeOperation = "multiply";
  wx.fillStyle = "#8c8c8c";
  wx.fillRect(0, 0, S, S);
  wx.globalCompositeOperation = "lighter";
  const [blobs, bx] = canvas();
  for (let i = 0; i < 40; i++) {
    const x = Math.random() * S,
      y = Math.random() * S,
      r = 40 + Math.random() * 90;
    const g = bx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, "rgba(255,255,255,.5)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    bx.fillStyle = g;
    bx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  bx.globalCompositeOperation = "destination-in";
  bx.drawImage(closed, 0, 0);
  wx.drawImage(blobs, 0, 0);

  // glass in the roughness map follows the cleaned mask
  gx.globalCompositeOperation = "source-over";
  const gd = gx.getImageData(0, 0, S, S);
  const cl = cx.getImageData(0, 0, S, S).data;
  for (let i = 0; i < gd.data.length; i += 4)
    gd.data[i + 1] =
      cl[i] > 0 ? 26 : gd.data[i + 1] === 26 ? 130 : gd.data[i + 1];
  gx.putImageData(gd, 0, 0);

  const tex = (c: HTMLCanvasElement, srgb: boolean) => {
    const t = new THREE.CanvasTexture(c);
    t.flipY = map.flipY;
    t.channel = map.channel;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };
  return { glow: tex(glow, true), rough: tex(rough, false) };
}

/**
 * Environment for reflections: a clear-sky dome (deep blue zenith, warm pale
 * horizon, green meadow below) with a bright sun low on the left, so paint
 * and glass reflect the same world the 2D layers paint.
 */
function skyEnvironment() {
  const scene = new THREE.Scene();
  const geo = new THREE.SphereGeometry(50, 48, 24);
  const pos = geo.attributes.position;
  const col = new Float32Array(pos.count * 3);
  const zen = new THREE.Color(0x3f78c8),
    hor = new THREE.Color(0xeadfc8),
    grd = new THREE.Color(0x3a5524),
    c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i) / 50;
    if (y >= 0) c.copy(hor).lerp(zen, Math.pow(y, 0.55));
    else c.copy(hor).lerp(grd, Math.min(1, -y * 6));
    col.set([c.r, c.g, c.b], i * 3);
  }
  geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
  scene.add(
    new THREE.Mesh(
      geo,
      new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide }),
    ),
  );
  const sun = new THREE.Mesh(
    new THREE.SphereGeometry(3.5, 16, 12),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(18, 15, 11) }),
  );
  sun.position.set(-38, 22, -18);
  scene.add(sun);
  return scene;
}

/** key-light directions: the moon (upper right) and the sun (low, left, behind) */
const MOON_DIR = new THREE.Vector3(5, 9, -3).normalize();
const SUN_LOW = new THREE.Vector3(-10, 2.2, -1.5).normalize();
const SUN_HIGH = new THREE.Vector3(-6, 9, 1.2).normalize();

let glowTex: THREE.Texture | null = null;
function glowTexture() {
  if (glowTex) return glowTex;
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const x = c.getContext("2d")!;
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.35, "rgba(255,255,255,.45)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  x.fillStyle = g;
  x.fillRect(0, 0, 64, 64);
  glowTex = new THREE.CanvasTexture(c);
  return glowTex;
}

export class CampStage3D {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(32, 1, 0.1, 200);
  private hemi = new THREE.HemisphereLight(0x3a4878, 0x1c2a18, 1);
  private moon = new THREE.DirectionalLight(0xc8d6ff, 1);
  private rim = new THREE.DirectionalLight(0xff8a4a, 1);
  private sun = new THREE.DirectionalLight(0xffe2b0, 0);
  private shadowMat = new THREE.ShadowMaterial({
    color: 0x14223a, // outdoor shadows are lit by the blue sky
    opacity: 0.5,
    transparent: true,
    depthWrite: false,
  });
  private groundShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(400, 400),
    this.shadowMat,
  );
  /** where the van stands and its size, for aiming the shadow camera */
  private focus = new THREE.Vector3();
  private focusLen = 4;
  private keyDir = new THREE.Vector3();
  /** soft moonlight from the viewer's side so the van's face isn't black */
  private fill = new THREE.DirectionalLight(0xb9c4e2, 0.6);
  private rv: THREE.Object3D | null = null;
  /** textured materials whose glass pixels light up warm at night */
  private litGlass: THREE.MeshPhysicalMaterial[] = [];
  /** headlight sprites (core + halo per lamp) */
  private glows: THREE.Sprite[] = [];
  private traveller = new THREE.Group();
  private layout: CampLayout | null = null;
  private ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private ray = new THREE.Raycaster();
  /** scratch + last key-light direction (shadow map re-renders only on change) */
  private dir = new THREE.Vector3();
  private lastDir = new THREE.Vector3();
  ready = false;
  failed = false;
  /** the WebGL canvas (attached into whichever camp scene is mounted) */
  get canvas() {
    return this.renderer.domElement;
  }

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      alpha: true,
      antialias: true,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.2;
    this.renderer.setClearColor(0x000000, 0);
    // reading shader info logs forces a synchronous wait for every compile;
    // keep the checks for development only (three.js recommends this)
    this.renderer.debug.checkShaderErrors = import.meta.env.DEV;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap; // honours shadow.radius
    // the scene is static apart from the key light: re-render shadows only
    // when the light moves or the layout changes (see render / place)
    this.renderer.shadowMap.autoUpdate = false;
    // sky reflections so the paint and glass read as real surfaces
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(skyEnvironment(), 0.03).texture;
    pmrem.dispose();
    // the sun (moon at night) casts real shadows onto an invisible ground
    // plane that only darkens the 2D meadow behind it
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.02;
    this.sun.shadow.radius = 7;
    this.scene.add(this.sun.target);
    this.groundShadow.rotation.x = -Math.PI / 2;
    this.groundShadow.position.y = 0.002;
    this.groundShadow.receiveShadow = true;
    this.scene.add(this.groundShadow);
    // camera a little above the grass, looking slightly down at the camp
    this.camera.position.set(0, 1.5, 12);
    this.camera.lookAt(0, 1.1, 0);
    this.moon.position.set(6, 9, 4);
    this.rim.position.set(-2, 2.5, -10); // sunset glow behind the camp
    this.fill.position.set(-2, 3, 10);
    this.scene.add(this.fill);
    this.scene.add(this.hemi, this.moon, this.rim, this.sun, this.traveller);
    this.buildTraveller();
  }

  async load(base = "/models/journal") {
    const loader = new GLTFLoader();
    try {
      const rv = await loader.loadAsync(`${base}/${VEHICLE.file}`);
      this.setupRv(rv.scene);
      // compile every shader now, in parallel and without blocking (the
      // first synchronous render took ~1 s of shader compiles and froze the
      // world transition). compile() only visits visible objects.
      const was = this.traveller.visible;
      this.traveller.visible = true;
      this.sun.intensity = 1; // lights as they are in use, so programs match
      await this.renderer.compileAsync(this.scene, this.camera);
      // one warm-up render now, while the GPU is idle: uploads the textures,
      // allocates the shadow map and links the programs. Done later (right
      // after the home page released its planets) this first frame stalled
      // for about a second waiting on the busy GPU.
      this.renderer.shadowMap.needsUpdate = true;
      this.renderer.render(this.scene, this.camera);
      this.traveller.visible = was;
      this.ready = true;
      if (this.layout) this.place(this.layout);
    } catch {
      this.failed = true;
    }
  }

  private setupRv(o: THREE.Object3D) {
    // normalise: ground at y=0, centred, unit length along its longest axis
    const box = new THREE.Box3().setFromObject(o);
    const size = box.getSize(new THREE.Vector3());
    const ctr = box.getCenter(new THREE.Vector3());
    o.position.set(-ctr.x, -box.min.y, -ctr.z);
    const pivot = new THREE.Group();
    pivot.add(o);
    pivot.userData.len = Math.max(size.x, size.z);
    pivot.userData.h = size.y;
    this.addGlows(o, box, size);
    const aniso = this.renderer.capabilities.getMaxAnisotropy();
    o.traverse((m) => {
      const mesh = m as THREE.Mesh;
      if (!mesh.isMesh) return;
      // smooth the faceted scan-like surface, keeping real creases sharp
      if (mesh.geometry.index || mesh.geometry.attributes.normal) {
        const smooth = toCreasedNormals(mesh.geometry, Math.PI / 5);
        mesh.geometry.dispose();
        mesh.geometry = smooth;
      }
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      const mats = Array.isArray(mesh.material)
        ? mesh.material
        : [mesh.material];
      const out = (mats as THREE.MeshStandardMaterial[]).map((mat) => {
        if (!mat.map?.image) {
          mat.roughness = Math.max(mat.roughness, 0.5);
          mat.metalness = 0;
          return mat;
        }
        mat.map.anisotropy = aniso;
        const maps = vehicleMaps(mat.map);
        // glossy, clear-coated paint
        const pm = new THREE.MeshPhysicalMaterial({
          map: mat.map,
          roughness: 1,
          roughnessMap: maps?.rough ?? null,
          metalness: 0,
          clearcoat: 0.55,
          clearcoatRoughness: 0.22,
          emissive: 0xff9c4a,
          emissiveMap: maps?.glow ?? null,
          emissiveIntensity: maps ? 1 : 0,
        });
        if (maps) this.litGlass.push(pm);
        mat.dispose();
        return pm;
      });
      mesh.material = Array.isArray(mesh.material) ? out : out[0];
    });
    this.rv = pivot;
    this.scene.add(pivot);
  }

  /**
   * The van is one textured mesh, so its windows can't glow by material.
   * Instead: soft additive sprites just outside each window and headlight
   * (front = +x, length along x, width along z, as the model is authored).
   * Sprites on the far side are hidden by the depth test.
   */
  private addGlows(o: THREE.Object3D, box: THREE.Box3, size: THREE.Vector3) {
    if (size.x < size.z) return; // only for the van's known orientation
    const tex = glowTexture();
    const L = size.x,
      Hh = size.y,
      Wd = size.z;
    const x0 = box.min.x,
      z0 = (box.min.z + box.max.z) / 2,
      y0 = box.min.y;
    const add = (
      fx: number,
      fy: number,
      fz: number,
      r: number,
      color: number,
      peak: number,
    ) => {
      const sp = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: tex,
          color,
          blending: THREE.AdditiveBlending,
          transparent: true,
          depthWrite: false,
          depthTest: false, // both lamps face the viewer; never hide behind the fender
          toneMapped: false,
        }),
      );
      sp.position.set(x0 + fx * L, y0 + fy * Hh, z0 + fz * (Wd / 2));
      sp.scale.setScalar(r * Hh);
      sp.userData.peak = peak;
      o.add(sp);
      this.glows.push(sp);
    };
    // halogen headlights (~3200 K): near-white core, warm-white halo.
    // Lens centres measured from the van's front-face geometry.
    for (const side of [-0.58, 0.58]) {
      add(0.985, 0.39, side, 0.17, 0xfff8ec, 0.95);
      add(0.985, 0.39, side, 0.5, 0xffe6c4, 0.3);
    }
  }

  /**
   * A man sitting on the roof, back to us, arms round his knees, head tilted
   * up at the sky: short dark hair, canvas jacket with the hood down, jeans,
   * leather boots, a small pack beside him. Units ≈ metres (seated ~0.95).
   */
  private buildTraveller() {
    const mat = (color: number, roughness = 0.9, extra = {}) =>
      new THREE.MeshPhysicalMaterial({ color, roughness, ...extra });
    const jacket = mat(0x9c7434, 0.82, { sheen: 0.4, sheenColor: 0xd8b070 }),
      jacketDark = mat(0x7a5a28, 0.85),
      denim = mat(0x34445c, 0.88, { sheen: 0.25, sheenColor: 0x7a8aa8 }),
      boot = mat(0x4a3020, 0.6, { clearcoat: 0.2 }),
      sole = mat(0x1d1712, 0.9),
      skin = mat(0xb9805e, 0.62, { sheen: 0.3, sheenColor: 0xffc0a0 }),
      hair = mat(0x241913, 0.75, { sheen: 0.6, sheenColor: 0x6a5040 }),
      pack = mat(0x3d4636, 0.9),
      strap = mat(0x231f1a, 0.8);
    const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
    /** a rounded limb between two points, optionally tapering */
    const limb = (
      a: THREE.Vector3,
      b: THREE.Vector3,
      r: number,
      m: THREE.Material,
    ) => {
      const len = a.distanceTo(b);
      const mesh = new THREE.Mesh(
        new THREE.CapsuleGeometry(r, Math.max(0.01, len - 2 * r), 8, 16),
        m,
      );
      mesh.position.copy(a).add(b).multiplyScalar(0.5);
      mesh.quaternion.setFromUnitVectors(
        V(0, 1, 0),
        b.clone().sub(a).normalize(),
      );
      return mesh;
    };
    const ball = (
      r: number,
      m: THREE.Material,
      p: THREE.Vector3,
      sc = V(1, 1, 1),
    ) => {
      const mesh = new THREE.Mesh(new THREE.SphereGeometry(r, 24, 18), m);
      mesh.position.copy(p);
      mesh.scale.copy(sc);
      return mesh;
    };

    // torso: lathe profile (hips → waist → broad shoulders), leaning forward
    const prof = [
      [0.0, 0.0],
      [0.13, 0.0],
      [0.145, 0.08],
      [0.135, 0.2],
      [0.155, 0.32],
      [0.17, 0.4],
      [0.14, 0.46],
      [0.07, 0.5],
      [0.0, 0.505],
    ].map(([r, y]) => new THREE.Vector2(r, y));
    const torso = new THREE.Mesh(new THREE.LatheGeometry(prof, 32), jacket);
    torso.scale.set(1.3, 1, 0.82);
    torso.position.set(0, 0.1, 0.03);
    torso.rotation.x = -0.18;
    // jacket hem and the hood bunched behind the neck
    const hem = new THREE.Mesh(
      new THREE.TorusGeometry(0.135, 0.022, 10, 32),
      jacketDark,
    );
    hem.rotation.x = Math.PI / 2;
    hem.scale.set(1.3, 0.82, 1);
    hem.position.set(0, 0.13, 0.03);
    const hood = new THREE.Mesh(
      new THREE.TorusGeometry(0.075, 0.042, 12, 28),
      jacketDark,
    );
    hood.rotation.x = Math.PI / 2 - 0.5;
    hood.scale.set(1.25, 1, 1);
    hood.position.set(0, 0.6, 0.06);

    // neck and head, tilted up towards the sky
    const neck = limb(V(0, 0.58, 0.0), V(0, 0.71, -0.02), 0.048, skin);
    const head = new THREE.Group();
    head.position.set(0, 0.8, -0.03);
    head.rotation.x = 0.32;
    head.rotation.y = -0.12;
    head.add(
      ball(0.105, skin, V(0, 0, 0), V(0.9, 1.08, 1.02)),
      // jaw
      ball(0.08, skin, V(0, -0.05, -0.03), V(0.95, 0.8, 1)),
      // ears
      ball(0.026, skin, V(-0.094, -0.005, 0.0), V(0.45, 1, 0.8)),
      ball(0.026, skin, V(0.094, -0.005, 0.0), V(0.45, 1, 0.8)),
    );
    // short hair: a cap over the top and back of the skull, fade at the nape
    const cap = new THREE.Mesh(
      new THREE.SphereGeometry(0.11, 32, 20, 0, Math.PI * 2, 0, Math.PI * 0.58),
      hair,
    );
    cap.scale.set(0.93, 1.08, 1.06);
    cap.rotation.x = 0.55;
    cap.position.set(0, 0.008, 0.004);
    const nape = ball(0.07, hair, V(0, -0.05, 0.05), V(1.15, 0.55, 0.6));
    head.add(cap, nape);

    const parts: THREE.Object3D[] = [torso, hem, hood, neck, head];
    for (const sx of [-1, 1]) {
      // legs: knees up, boots flat on the roof
      const hip = V(sx * 0.09, 0.12, -0.02),
        knee = V(sx * 0.11, 0.42, -0.34),
        ankle = V(sx * 0.11, 0.09, -0.44);
      parts.push(
        limb(hip, knee, 0.078, denim),
        limb(knee, ankle, 0.062, denim),
      );
      const b = new THREE.Mesh(
        new RoundedBoxGeometry(0.1, 0.09, 0.22, 4, 0.04),
        boot,
      );
      b.position.set(sx * 0.11, 0.045, -0.5);
      const so = new THREE.Mesh(
        new RoundedBoxGeometry(0.106, 0.025, 0.23, 2, 0.01),
        sole,
      );
      so.position.set(sx * 0.11, 0.012, -0.5);
      parts.push(b, so);
      // arms wrapped round the knees, hands clasped in front
      const shoulder = V(sx * 0.2, 0.52, -0.02),
        elbow = V(sx * 0.22, 0.36, -0.24),
        wrist = V(sx * 0.05, 0.4, -0.42);
      parts.push(
        ball(0.075, jacket, shoulder),
        limb(shoulder, elbow, 0.062, jacket),
        limb(elbow, wrist, 0.054, jacket),
        // cuff + hand
        limb(wrist.clone().lerp(elbow, 0.12), wrist, 0.058, jacketDark),
        ball(
          0.042,
          skin,
          wrist.clone().add(V(-sx * 0.02, 0, -0.03)),
          V(1, 0.8, 1.2),
        ),
      );
    }
    // small backpack on the roof beside him
    const bag = new THREE.Mesh(
      new RoundedBoxGeometry(0.26, 0.34, 0.16, 4, 0.05),
      pack,
    );
    bag.position.set(0.36, 0.17, 0.12);
    bag.rotation.set(-0.15, -0.5, 0.12);
    const flap = new THREE.Mesh(
      new RoundedBoxGeometry(0.27, 0.1, 0.17, 3, 0.04),
      strap,
    );
    flap.position.set(0, 0.13, 0.005);
    bag.add(flap);
    parts.push(bag);

    for (const p of parts)
      p.traverse((o) => {
        o.castShadow = true;
        o.receiveShadow = true;
      });
    this.traveller.add(...parts);
    this.traveller.visible = false;
  }

  /** world point on the ground under a screen pixel */
  private groundAt(px: number, py: number, W: number, H: number) {
    const ndc = new THREE.Vector2((px / W) * 2 - 1, -(py / H) * 2 + 1);
    this.ray.setFromCamera(ndc, this.camera);
    const p = new THREE.Vector3();
    return this.ray.ray.intersectPlane(this.ground, p) ?? p.set(0, 0, 0);
  }

  /** world units per screen pixel at a given world point */
  private unitsPerPx(p: THREE.Vector3, H: number) {
    const d = this.camera.position.distanceTo(p);
    return (
      (2 * d * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2))) / H
    );
  }

  /** size the drawing buffer — only when it really changes: a resize
   *  reallocates GPU memory and can stall while the GPU is busy (e.g. right
   *  after the home page tore down its planets). setPixelRatio resizes too. */
  private sizeTo(W: number, H: number) {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    const cur = this.renderer.getSize(this.size);
    if (this.renderer.getPixelRatio() === dpr && cur.x === W && cur.y === H)
      return;
    if (this.renderer.getPixelRatio() !== dpr) this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(W, H, false);
  }
  private size = new THREE.Vector2();

  /** pre-size for the journal hero (100vh, 640–1000px) during the transition */
  presize() {
    this.sizeTo(innerWidth, Math.min(1000, Math.max(640, innerHeight)));
  }

  place(l: CampLayout) {
    this.layout = l;
    this.sizeTo(l.W, l.H);
    this.camera.aspect = l.W / l.H;
    this.camera.updateProjectionMatrix();
    if (!this.ready) return;
    if (this.rv) {
      const p = this.groundAt(l.rvX, l.rvY, l.W, l.H);
      const s = (l.rvPx * this.unitsPerPx(p, l.H)) / this.rv.userData.len;
      this.rv.position.copy(p);
      this.rv.scale.setScalar(s);
      const devYaw = import.meta.env.DEV
        ? new URLSearchParams(location.search).get("yaw")
        : null; // dev only: ?yaw=<rad> to try poses
      this.rv.rotation.y = devYaw ? +devYaw : VEHICLE.yaw;
      // traveller sits on the roof, towards the back of the RV
      const roof = this.rv.userData.h * s;
      const back = new THREE.Vector3(
        VEHICLE.rear * 0.12 * this.rv.userData.len * s,
        0,
        0,
      ).applyAxisAngle(new THREE.Vector3(0, 1, 0), this.rv.rotation.y);
      this.traveller.position.set(
        p.x + back.x,
        p.y + roof * 0.96,
        p.z + back.z,
      );
      this.traveller.scale.setScalar(roof * 0.36);
      this.traveller.rotation.y = 0.5; // gazing at the horizon, away from us
      this.traveller.visible = true;
      // fit the shadow camera snugly around the van (sharper shadows)
      const L = this.rv.userData.len * s;
      this.focus.copy(p);
      this.focusLen = L;
      const cam = this.sun.shadow.camera;
      cam.left = cam.bottom = -L * 1.1;
      cam.right = cam.top = L * 1.1;
      cam.near = 0.1;
      cam.far = L * 14;
      cam.updateProjectionMatrix();
      this.sun.target.position.copy(p);
      this.sun.target.updateMatrixWorld();
      this.renderer.shadowMap.needsUpdate = true;
    }
  }

  /** dl: 0 night … 1 dawn */
  render(t: number, dl: number, animate: boolean) {
    // nothing to draw until the model is in and its shaders are compiled;
    // rendering earlier would compile programs synchronously on the spot
    if (!this.ready) return;
    const n = 1 - dl;
    const gd = 4 * dl * (1 - dl); // golden hour
    // sky light: blue from above, green bounce from the meadow; kept modest
    // by day so the sun can model the forms and cast shadows
    this.hemi.color.copy(lerpHex(0x3e4a7a, 0xa9c6ea, dl));
    this.hemi.groundColor.copy(lerpHex(0x16241a, 0x4f7a30, dl));
    this.hemi.intensity = 1.15 * n + 0.7 * dl;
    this.moon.intensity = 0.9 * n;
    this.rim.color.copy(lerpHex(0xff8a4a, 0xffb070, gd));
    this.rim.intensity = 1.6 * n + 1.4 * gd;
    // the key light rises from the moon's side to the low then higher sun;
    // the shadow swings with it during the change
    const sk = Math.min(1, Math.max(0, (dl - 0.15) / 0.45));
    const sunDir = this.keyDir.copy(SUN_LOW).lerp(SUN_HIGH, dl).normalize();
    const dir = this.dir
      .copy(MOON_DIR)
      .lerp(sunDir, sk * sk * (3 - 2 * sk))
      .normalize();
    this.sun.position.copy(this.focus).addScaledVector(dir, this.focusLen * 6);
    if (dir.dot(this.lastDir) < 0.99999) {
      this.lastDir.copy(dir);
      this.renderer.shadowMap.needsUpdate = true;
    }
    this.sun.color.copy(lerpHex(0xfff3e0, 0xffa560, gd * 0.9));
    this.sun.intensity = 3.4 * dl;
    this.shadowMat.opacity = 0.3 * n + 0.5 * dl;
    this.fill.intensity = 0.7 * n + 0.12 * dl;
    this.scene.environmentIntensity = 0.22 * n + 0.55 * dl;
    // tungsten cabin light: warm, dimmer than the sky-lit glass by day
    for (const m of this.litGlass)
      m.emissiveIntensity = n * (0.62 + 0.04 * Math.sin(t * 0.7));
    for (const g of this.glows)
      (g.material as THREE.SpriteMaterial).opacity = n * g.userData.peak;
    if (animate) {
      // the traveller breathes a little
      this.traveller.children[0].scale.y = 1 + Math.sin(t * 1.4) * 0.015;
    }
    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    this.scene.environment?.dispose();
    for (const g of this.glows) g.material.dispose();
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      m.geometry.dispose();
      const mats = Array.isArray(m.material) ? m.material : [m.material];
      for (const mat of mats) {
        for (const v of Object.values(mat))
          if (v instanceof THREE.Texture) v.dispose();
        mat.dispose();
      }
    });
    this.renderer.dispose();
  }
}

/* ---------- one stage per session ---------- */

let shared: CampStage3D | null = null;
let loaded: Promise<void> = Promise.resolve();

/**
 * The camp's 3D stage is created once and re-attached on every visit.
 * Creating a WebGL context is cheap on its own, but it stalls for about a
 * second right while another page's context is being torn down (the home
 * planets), which froze the world transition. So the stage is made early
 * (see prewarmCampStage, called when the Log link is clicked) and reused.
 */
export function acquireCampStage(): CampStage3D {
  if (!shared || shared.failed) {
    shared = new CampStage3D(document.createElement("canvas"));
    loaded = shared.load();
  }
  return shared;
}

/** resolves once the van model is in (or failed) */
export const campStageLoaded = () => loaded;

/** create the stage and start loading the model ahead of time */
export function prewarmCampStage() {
  try {
    acquireCampStage().presize();
  } catch {
    // no WebGL: the scene falls back to its 2D van when it mounts
  }
}
