/**
 * Project "worlds": stylised three.js dioramas, one per kind of product.
 * Each builder returns a group plus per-frame updaters. Body radius is ~1.5 units; keep everything within ~2.4.
 *
 *  school → golden tree of knowledge on floating islands (school, homes, tracking satellites)
 *  voice  → violet spiral galaxy threaded with sound waves
 *  kos    → neon-green isometric city block with map pins
 *  clock  → blue gyroscope: rotating rings, light core, holographic clock
 *  bread  → bronze forge sphere with pipes, windmills, delivery ring
 *  core   → dark data crystal with green circuitry, server blocks and code waterfalls
 */
import * as THREE from "three";
import type { WorldKey } from "../worldKeys";

export interface World {
  g: THREE.Group;
  up: Array<(t: number) => void>;
}

const TAU = Math.PI * 2;
type Mat = THREE.Material;
type StdOpts = THREE.MeshStandardMaterialParameters;

const C = (c: string) => new THREE.Color(c);
const std = (c: string, o: StdOpts = {}) =>
  new THREE.MeshStandardMaterial({
    color: c,
    roughness: 0.65,
    metalness: 0.08,
    ...o,
  });
const emi = (c: string, i = 2, o: StdOpts = {}) =>
  new THREE.MeshStandardMaterial({
    color: c,
    emissive: c,
    emissiveIntensity: i,
    roughness: 0.4,
    ...o,
  });
const glowMat = (c: string, op = 0.5) =>
  new THREE.MeshBasicMaterial({
    color: c,
    transparent: true,
    opacity: op,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
function M<G extends THREE.BufferGeometry, T extends Mat | Mat[]>(
  g: G,
  m: T,
  x = 0,
  y = 0,
  z = 0,
) {
  const o = new THREE.Mesh(g, m);
  o.position.set(x, y, z);
  return o;
}
/** seeded pseudo-random so worlds look the same on every build */
function rng(seed: number) {
  let s = seed;
  return () => (s = (s * 9301 + 49297) % 233280) / 233280;
}

let haloTex: THREE.Texture | null = null;
function halo() {
  if (haloTex) return haloTex;
  const cv = document.createElement("canvas");
  cv.width = cv.height = 256;
  const g = cv.getContext("2d")!;
  const r = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  r.addColorStop(0, "rgba(255,255,255,.6)");
  r.addColorStop(0.3, "rgba(255,255,255,.25)");
  r.addColorStop(0.7, "rgba(255,255,255,.05)");
  r.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = r;
  g.fillRect(0, 0, 256, 256);
  haloTex = new THREE.CanvasTexture(cv);
  return haloTex;
}
/** soft camera-facing glow sprite */
function glowSprite(size: number, color: string, opacity = 0.8) {
  const sp = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: halo(),
      color,
      transparent: true,
      opacity,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      depthTest: false,
    }),
  );
  sp.scale.setScalar(size);
  sp.renderOrder = -1;
  return sp;
}
const atmo = (R: number, color: string, amt = 1) =>
  glowSprite(R * 2.6, color, 0.85 * amt);
function canvasTex(
  w: number,
  h: number,
  draw: (c: CanvasRenderingContext2D, w: number, h: number) => void,
) {
  const cv = document.createElement("canvas");
  cv.width = w;
  cv.height = h;
  draw(cv.getContext("2d")!, w, h);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
function windowMat(
  wall: string,
  lit: string,
  cols: number,
  rows: number,
  seed = 1,
  glow = 1.6,
) {
  const rnd = rng(seed);
  const on: boolean[] = [];
  for (let i = 0; i < cols * rows; i++) on.push(rnd() < 0.62);
  const draw =
    (emissive: boolean) =>
    (g: CanvasRenderingContext2D, w: number, h: number) => {
      g.fillStyle = emissive ? "#000" : wall;
      g.fillRect(0, 0, w, h);
      const cw = w / cols,
        ch = h / rows;
      for (let i = 0; i < cols; i++)
        for (let j = 0; j < rows; j++) {
          const k = i * rows + j;
          if (emissive && !on[k]) continue;
          g.fillStyle = on[k] ? lit : "#1b2430";
          g.fillRect(
            i * cw + cw * 0.24,
            j * ch + ch * 0.22,
            cw * 0.52,
            ch * 0.5,
          );
        }
    };
  return new THREE.MeshStandardMaterial({
    map: canvasTex(128, 128, draw(false)),
    emissiveMap: canvasTex(128, 128, draw(true)),
    emissive: 0xffffff,
    emissiveIntensity: glow,
    roughness: 0.7,
  });
}
function bldg(
  w: number,
  h: number,
  d: number,
  wall: string,
  lit: string,
  roof: string,
  cols: number,
  rows: number,
  seed: number,
  glow = 1.6,
) {
  const side = windowMat(wall, lit, cols, rows, seed, glow),
    top = std(roof, { roughness: 0.5 });
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), [
    side,
    side,
    top,
    top,
    side,
    side,
  ]);
  m.position.y = h / 2;
  const g = new THREE.Group();
  g.add(m);
  return g;
}
function gable(w: number, h: number, d: number, color: string) {
  const s = new THREE.Shape();
  s.moveTo(-w / 2, 0);
  s.lineTo(w / 2, 0);
  s.lineTo(0, h);
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false });
  g.translate(0, 0, -d / 2);
  return new THREE.Mesh(g, std(color, { roughness: 0.55 }));
}
function house(
  w: number,
  h: number,
  d: number,
  wall: string,
  roof: string,
  seed: number,
) {
  const g = bldg(w, h, d, wall, "#ffd27a", "#000", 2, 1, seed);
  const r = gable(w * 1.15, h * 0.7, d * 1.1, roof);
  r.position.y = h;
  g.add(r);
  return g;
}
function pine(s = 1, c = "#3f8f4f") {
  const g = new THREE.Group();
  g.add(
    M(
      new THREE.CylinderGeometry(0.025 * s, 0.035 * s, 0.16 * s, 6),
      std("#5a3b22"),
      0,
      0.08 * s,
      0,
    ),
  );
  g.add(
    M(
      new THREE.ConeGeometry(0.13 * s, 0.32 * s, 8),
      std(c, { roughness: 0.8 }),
      0,
      0.3 * s,
      0,
    ),
  );
  g.add(
    M(
      new THREE.ConeGeometry(0.1 * s, 0.24 * s, 8),
      std(c, { roughness: 0.8 }),
      0,
      0.44 * s,
      0,
    ),
  );
  return g;
}
/** floating-island base: hemisphere with a flat ground, strata rings and a glowing rim */
function island(
  R: number,
  ground: string,
  top: string,
  bot: string,
  rim: string,
) {
  const g = new THREE.Group();
  const geo = new THREE.SphereGeometry(
    R,
    56,
    28,
    0,
    TAU,
    Math.PI / 2,
    Math.PI / 2,
  );
  const p = geo.attributes.position,
    a = C(top),
    b = C(bot),
    col: number[] = [];
  for (let i = 0; i < p.count; i++) {
    const c = a.clone().lerp(b, Math.pow(Math.min(1, -p.getY(i) / R), 0.8));
    col.push(c.r, c.g, c.b);
  }
  geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  g.add(
    new THREE.Mesh(
      geo,
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.85,
        metalness: 0.05,
      }),
    ),
  );
  for (const y of [-0.22, -0.5, -0.82]) {
    const rr = Math.sqrt(R * R - (y * R) ** 2);
    const t = M(
      new THREE.TorusGeometry(rr, 0.012 * R, 6, 72),
      std(bot, { roughness: 1 }),
      0,
      y * R,
      0,
    );
    t.rotation.x = Math.PI / 2;
    g.add(t);
  }
  g.add(
    M(
      new THREE.CylinderGeometry(R, R, 0.06, 56),
      std(ground, { roughness: 0.9 }),
      0,
      -0.03,
      0,
    ),
  );
  const rr = M(new THREE.TorusGeometry(R, 0.022, 8, 96), emi(rim, 2.4));
  rr.rotation.x = Math.PI / 2;
  g.add(rr);
  return g;
}
function ring(R: number, tube: number, mat: Mat, tiltX = 0, tiltZ = 0) {
  const r = new THREE.Mesh(new THREE.TorusGeometry(R, tube, 8, 160), mat);
  r.rotation.x = Math.PI / 2 + tiltX;
  r.rotation.z = tiltZ;
  return r;
}
function gear(
  r: number,
  color: string,
  metal: StdOpts,
  teeth: number,
  thick = 0.08,
) {
  const gr = new THREE.Group();
  gr.add(
    M(new THREE.CylinderGeometry(r, r, thick, 32), std(color, metal)).rotateX(
      Math.PI / 2,
    ),
  );
  for (let k = 0; k < teeth; k++) {
    const a = (k / teeth) * TAU;
    const tt = M(
      new THREE.BoxGeometry(thick, thick, thick),
      std(color, metal),
      Math.cos(a) * (r + thick * 0.4),
      Math.sin(a) * (r + thick * 0.4),
      0,
    );
    tt.rotation.z = a;
    gr.add(tt);
  }
  return gr;
}
function edges(geo: THREE.BufferGeometry, color: string, opacity = 0.6) {
  return new THREE.LineSegments(
    new THREE.EdgesGeometry(geo),
    new THREE.LineBasicMaterial({
      color,
      transparent: true,
      opacity,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    }),
  );
}
function tube(pts: THREE.Vector3[], radius: number, mat: Mat, segs = 48) {
  return new THREE.Mesh(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), segs, radius, 8),
    mat,
  );
}
function cloud(
  n: number,
  fill: (i: number, p: THREE.Vector3, c: THREE.Color) => void,
  size: number,
  opacity = 0.9,
) {
  const pos = new Float32Array(n * 3),
    col = new Float32Array(n * 3),
    p = new THREE.Vector3(),
    c = new THREE.Color();
  for (let i = 0; i < n; i++) {
    fill(i, p, c);
    pos.set([p.x, p.y, p.z], i * 3);
    col.set([c.r, c.g, c.b], i * 3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
  return new THREE.Points(
    geo,
    new THREE.PointsMaterial({
      size,
      vertexColors: true,
      transparent: true,
      opacity,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      sizeAttenuation: true,
      toneMapped: false,
    }),
  );
}

/* ================= worlds ================= */

/** golden tree of knowledge on floating islands; glowing roots link school and homes; tracking satellites orbit */
function school(): World {
  const g = new THREE.Group(),
    up: World["up"] = [],
    acc = "#f2c14e",
    R = 1.3;
  g.add(island(R, "#4f7f3f", "#7f6238", "#2a1a0c", acc));
  g.add(atmo(R * 1.5, "#f0a94a", 1));
  const islets: Array<[number, number, number, number]> = [
    [-1.75, -0.5, 0.55, 0.52],
    [1.7, -0.35, 0.45, 0.46],
    [0.2, -0.95, 1.6, 0.34],
  ];
  islets.forEach(([x, y, z, s]) => {
    const b = island(s, "#4f7f3f", "#7f6238", "#2a1a0c", acc);
    b.position.set(x, y, z);
    g.add(b);
  });
  // trunk + branches
  const gold = std("#7a4e24", {
    roughness: 0.6,
    emissive: "#c07a22",
    emissiveIntensity: 0.22,
  });
  const trunk = M(
    new THREE.CylinderGeometry(0.1, 0.24, 1.15, 10),
    gold,
    0,
    0.57,
    0,
  );
  g.add(trunk);
  const canopy = new THREE.Group();
  canopy.position.y = 1.15;
  g.add(canopy);
  const rnd = rng(7);
  const leafMat = std("#e9b84f", {
    roughness: 0.55,
    emissive: "#f0b445",
    emissiveIntensity: 0.55,
  });
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU + rnd() * 0.4,
      tilt = 0.55 + rnd() * 0.45,
      len = 0.55 + rnd() * 0.35;
    const br = new THREE.Group();
    br.rotation.y = a;
    const seg = M(
      new THREE.CylinderGeometry(0.025, 0.06, len, 8),
      gold,
      0,
      len / 2,
      0,
    );
    seg.rotation.z = -tilt;
    seg.position.set(Math.sin(tilt) * len * 0.5, Math.cos(tilt) * len * 0.5, 0);
    br.add(seg);
    const ex = Math.sin(tilt) * len,
      ey = Math.cos(tilt) * len;
    for (let k = 0; k < 3; k++) {
      const s = 0.13 + rnd() * 0.13;
      br.add(
        M(
          new THREE.IcosahedronGeometry(s, 1),
          leafMat,
          ex + (rnd() - 0.5) * 0.34,
          ey + 0.08 + (rnd() - 0.3) * 0.3,
          (rnd() - 0.5) * 0.34,
        ),
      );
    }
    canopy.add(br);
  }
  canopy.add(M(new THREE.IcosahedronGeometry(0.34, 1), leafMat, 0, 0.72, 0));
  canopy.add(glowSprite(2.0, "#ffd27a", 0.32).translateY(0.55));
  const leaves = cloud(
    160,
    (_, p, c) => {
      const a = rnd() * TAU,
        r = 0.3 + rnd() * 1.1,
        y = 0.2 + rnd() * 1.2;
      p.set(Math.cos(a) * r, y, Math.sin(a) * r);
      c.set("#ffe3a0");
    },
    0.05,
  );
  canopy.add(leaves);
  up.push((t) => {
    leaves.rotation.y = t * 0.08;
    leaves.position.y = Math.sin(t * 0.7) * 0.05;
  });
  // glowing roots: down the island and across to the islets
  const rootMat = emi("#ffcf6a", 2.2);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU + 0.3;
    g.add(
      tube(
        [
          new THREE.Vector3(0, 0.05, 0),
          new THREE.Vector3(Math.cos(a) * 0.7, -0.15, Math.sin(a) * 0.7),
          new THREE.Vector3(
            Math.cos(a) * R * 0.85,
            -0.75,
            Math.sin(a) * R * 0.85,
          ),
          new THREE.Vector3(
            Math.cos(a) * R * 0.45,
            -1.35,
            Math.sin(a) * R * 0.45,
          ),
        ],
        0.03,
        rootMat,
      ),
    );
  }
  islets.forEach(([x, y, z]) =>
    g.add(
      tube(
        [
          new THREE.Vector3(0, 0.02, 0),
          new THREE.Vector3(x * 0.5, 0.15, z * 0.5),
          new THREE.Vector3(x * 0.9, y + 0.08, z * 0.9),
        ],
        0.028,
        rootMat,
        32,
      ),
    ),
  );
  // school on the left islet, homes on the right one and the main island
  const sch = new THREE.Group();
  sch.position.set(-1.75, -0.5, 0.55);
  sch.scale.setScalar(0.8);
  sch.add(bldg(0.8, 0.36, 0.42, "#f2e4c6", "#ffd889", "#000", 5, 2, 3));
  const roof = gable(0.5, 0.24, 0.9, "#b4492b");
  roof.position.y = 0.36;
  roof.rotation.y = Math.PI / 2;
  sch.add(roof);
  const tw = bldg(0.2, 0.26, 0.2, "#f2e4c6", "#ffd889", "#8e3a20", 1, 1, 5);
  tw.position.y = 0.36;
  sch.add(tw);
  const tr = gable(0.26, 0.16, 0.26, "#8e3a20");
  tr.position.y = 0.62;
  sch.add(tr);
  sch.add(
    M(
      new THREE.CylinderGeometry(0.01, 0.01, 0.4, 6),
      std("#dddddd"),
      0,
      0.95,
      0,
    ),
  );
  const flag = M(
    new THREE.PlaneGeometry(0.18, 0.11),
    emi("#e0a458", 0.6, { side: THREE.DoubleSide }),
    0.09,
    1.1,
    0,
  );
  sch.add(flag);
  up.push((t) => {
    flag.rotation.y = Math.sin(t * 3) * 0.35;
  });
  g.add(sch);
  (
    [
      [1.6, -0.35, 0.35, "#5f86d6"],
      [1.85, -0.35, 0.6, "#3fa58f"],
      [0.9, 0, 0.75, "#d0753d"],
      [-0.85, 0, 0.7, "#a46cc9"],
      [0.2, -0.95, 1.6, "#c98a95"],
    ] as const
  ).forEach(([x, y, z, rc], i) => {
    const h = house(0.24, 0.16, 0.2, "#f6ecda", rc, 7 + i);
    h.position.set(x, y, z);
    h.rotation.y = i * 0.7;
    g.add(h);
  });
  [
    [-0.9, -0.6],
    [0.95, -0.55],
    [0.6, 0.95],
    [-0.5, 0.95],
    [1.95, -0.1],
  ].forEach(([x, z], i) => {
    const p = pine(0.7 + (i % 3) * 0.12, i % 2 ? "#4f9a4a" : "#6aa84a");
    p.position.set(x, x > 1.5 ? -0.35 : 0, z);
    g.add(p);
  });
  // satellites
  const orbitTilt = new THREE.Euler(-0.2, 0, 0.15);
  g.add(ring(2.3, 0.01, emi(acc, 2.5), -0.2, 0.15));
  const sats = [0, 1].map((i) => {
    const sat = new THREE.Group();
    sat.add(
      M(
        new THREE.BoxGeometry(0.14, 0.1, 0.1),
        std("#d9dde6", { metalness: 0.7, roughness: 0.3 }),
      ),
    );
    for (const s of [-1, 1])
      sat.add(
        M(
          new THREE.BoxGeometry(0.26, 0.01, 0.1),
          std("#2f5fb8", {
            metalness: 0.6,
            roughness: 0.25,
            emissive: "#1b3d8a",
            emissiveIntensity: 0.6,
          }),
          s * 0.22,
          0,
          0,
        ),
      );
    sat.add(
      M(new THREE.SphereGeometry(0.03, 8, 8), emi("#ff7b5c", 4), 0, 0.09, 0),
    );
    g.add(sat);
    return { sat, ph: i * Math.PI };
  });
  up.push((t) =>
    sats.forEach(({ sat, ph }) => {
      const a = t * 0.35 + ph;
      sat.position
        .set(Math.cos(a) * 2.3, 0, Math.sin(a) * 2.3)
        .applyEuler(orbitTilt);
      sat.rotation.y = -a;
    }),
  );
  const pl = new THREE.PointLight("#ffcc70", 6, 7);
  pl.position.set(0, 1.9, 0.6);
  g.add(pl);
  return { g, up };
}

/** violet spiral galaxy threaded with sound waves (speech → AI) */
function voice(): World {
  const g = new THREE.Group(),
    up: World["up"] = [];
  const disc = new THREE.Group();
  disc.rotation.set(-1.05, 0, 0.35);
  g.add(disc);
  const spin = new THREE.Group();
  disc.add(spin);
  const rnd = rng(21);
  const inner = C("#fff1ff"),
    mid = C("#b06cff"),
    outer = C("#ff5fd2"),
    cyan = C("#7fe3ff");
  const stars = cloud(
    3200,
    (i, p, c) => {
      const arm = i % 3,
        t = Math.pow(rnd(), 0.75),
        r = 0.2 + t * 2.1;
      const spread = (0.05 + 0.32 * t) * (rnd() - 0.5);
      const a = (arm * TAU) / 3 + t * 4.4 + spread * 2;
      p.set(
        Math.cos(a) * r + (rnd() - 0.5) * 0.08,
        (rnd() - 0.5) * 0.12 * (1 - t),
        Math.sin(a) * r + (rnd() - 0.5) * 0.08,
      );
      const k = rnd();
      c.copy(
        t < 0.25
          ? inner.clone().lerp(mid, t * 4)
          : k < 0.12
            ? cyan
            : mid.clone().lerp(outer, (t - 0.25) / 0.75),
      );
    },
    0.055,
  );
  spin.add(stars);
  const dust = cloud(
    900,
    (_, p, c) => {
      const a = rnd() * TAU,
        r = Math.pow(rnd(), 0.6) * 2.3;
      p.set(Math.cos(a) * r, (rnd() - 0.5) * 0.25, Math.sin(a) * r);
      c.set("#6a3fd6");
    },
    0.11,
    0.35,
  );
  spin.add(dust);
  // sound waves riding the arms
  for (let arm = 0; arm < 3; arm++) {
    const pts: THREE.Vector3[] = [];
    for (let k = 0; k <= 40; k++) {
      const t = 0.15 + (k / 40) * 0.8,
        r = 0.2 + t * 2.0,
        a = (arm * TAU) / 3 + t * 4.4;
      pts.push(
        new THREE.Vector3(
          Math.cos(a) * r,
          Math.sin(k * 1.9) * 0.1 * (1 - t * 0.5),
          Math.sin(a) * r,
        ),
      );
    }
    spin.add(tube(pts, 0.018, emi(arm === 1 ? "#7fe3ff" : "#ff8ae0", 3), 80));
  }
  spin.add(M(new THREE.SphereGeometry(0.2, 24, 16), emi("#ffffff", 4)));
  g.add(glowSprite(2.2, "#d9b3ff", 0.9));
  g.add(glowSprite(4.6, "#7a3fd6", 0.5));
  const sparks = [0, 1, 2, 3, 4, 5].map((i) => {
    const m = M(new THREE.SphereGeometry(0.05, 10, 8), emi("#ffffff", 5));
    spin.add(m);
    return { m, r: 0.6 + i * 0.3, ph: i * 1.1 };
  });
  up.push((t) => {
    spin.rotation.y = t * 0.16;
    disc.rotation.z = 0.35 + Math.sin(t * 0.25) * 0.08;
    sparks.forEach(({ m, r, ph }) => {
      const a = -t * 0.6 + ph;
      m.position.set(
        Math.cos(a) * r,
        Math.sin(t * 2 + ph) * 0.06,
        Math.sin(a) * r,
      );
    });
  });
  const pl = new THREE.PointLight("#b06cff", 8, 7);
  pl.position.set(0, 0.6, 1.5);
  g.add(pl);
  return { g, up };
}

/** neon-green isometric city block: terraces, lit towers, map pins */
function kos(): World {
  const g = new THREE.Group(),
    up: World["up"] = [],
    acc = "#49e39a";
  const blockMat = std("#163f2f", {
    metalness: 0.35,
    roughness: 0.45,
    emissive: "#0a2a1e",
    emissiveIntensity: 0.6,
  });
  const tiers: Array<[number, number, number]> = [
    [3.1, 0.55, 0],
    [2.4, 0.45, -0.5],
    [1.6, 0.4, -0.93],
  ];
  tiers.forEach(([w, h, y]) => {
    const geo = new THREE.BoxGeometry(w, h, w);
    g.add(M(geo, blockMat, 0, y - h / 2, 0));
    const e = edges(geo, acc, 0.55);
    e.position.y = y - h / 2;
    g.add(e);
  });
  g.add(atmo(1.9, acc, 0.9));
  // terraced steps on one corner
  for (let k = 0; k < 5; k++) {
    const s = 0.5 - k * 0.08;
    g.add(
      M(
        new THREE.BoxGeometry(s, 0.08, 0.5),
        std("#1f5a42", { emissive: "#0f3d2b", emissiveIntensity: 0.8 }),
        1.3 - k * 0.1,
        0.04 + k * 0.08,
        1.3,
      ),
    );
  }
  // glowing road grid
  const road = emi("#5fffbf", 1.4);
  for (const [x, z, w, d] of [
    [0, 0.15, 2.9, 0.07],
    [-0.5, 0, 0.07, 2.9],
    [0.65, 0, 0.07, 2.9],
    [0, -0.85, 2.9, 0.06],
  ])
    g.add(M(new THREE.BoxGeometry(w, 0.012, d), road, x, 0.006, z));
  // towers
  const rnd = rng(31);
  const spots: Array<[number, number, number]> = [
    [-1.15, -0.45, 0.9],
    [-0.95, -1.2, 0.6],
    [-0.1, -0.4, 1.45],
    [0.2, -1.2, 0.8],
    [1.05, -0.4, 1.1],
    [1.15, 0.6, 0.55],
    [0.15, 0.6, 0.95],
    [-1.05, 0.6, 0.7],
    [-0.2, 1.15, 0.5],
    [1.0, 1.0, 0.4],
    [-1.3, 0.05, 0.45],
    [0.3, 0.1, 0.35],
  ];
  spots.forEach(([x, z, h], i) => {
    const w = 0.28 + rnd() * 0.12;
    const b = bldg(
      w,
      h,
      w,
      i % 3 ? "#1f4e3e" : "#2a6a52",
      "#a8ffd8",
      "#0d2a1f",
      2,
      Math.max(2, Math.round(h * 5)),
      11 + i,
      2.2,
    );
    b.position.set(x, 0, z);
    g.add(b);
    if (h > 0.8) {
      const e = edges(new THREE.BoxGeometry(w, h, w), acc, 0.45);
      e.position.set(x, h / 2, z);
      g.add(e);
    }
  });
  g.add(
    M(
      new THREE.TorusGeometry(0.2, 0.025, 8, 24, Math.PI),
      emi("#ffd27a", 2),
      0.65,
      0,
      1.5,
    ),
  );
  // pins with sonar pulses
  const pins = [
    [-0.1, -0.4, 2.0],
    [-1.05, 0.6, 1.35],
    [1.05, -0.4, 1.7],
    [1.0, 1.0, 1.05],
    [-1.3, 0.05, 1.15],
  ].map(([x, z, y], i) => {
    const p = new THREE.Group(),
      mat = emi(i % 2 ? acc : "#9b7bff", 1.8, { metalness: 0.2 });
    p.add(M(new THREE.SphereGeometry(0.16, 24, 16), mat));
    const cone = M(new THREE.ConeGeometry(0.14, 0.32, 24), mat, 0, -0.21, 0);
    cone.rotation.x = Math.PI;
    p.add(cone);
    p.add(
      M(new THREE.SphereGeometry(0.065, 16, 12), emi("#ffffff", 3), 0, 0, 0.12),
    );
    p.position.set(x, y, z);
    g.add(p);
    const pulse = M(
      new THREE.TorusGeometry(0.2, 0.012, 8, 48),
      glowMat(acc, 0.8),
      x,
      y - 0.5,
      z,
    );
    pulse.rotation.x = Math.PI / 2;
    g.add(pulse);
    return { p, pulse, y, i };
  });
  up.push((t) =>
    pins.forEach((o) => {
      o.p.position.y = o.y + Math.sin(t * 1.8 + o.i * 2) * 0.07;
      const k = (t * 0.6 + o.i * 0.33) % 1;
      o.pulse.scale.setScalar(0.4 + k * 1.6);
      o.pulse.material.opacity = 0.9 * (1 - k);
    }),
  );
  const orbitTilt = new THREE.Euler(-0.15, 0, 0.1);
  g.add(ring(2.25, 0.012, emi(acc, 2.4), -0.15, 0.1));
  const drones = [0, 1].map((i) => {
    const d = M(new THREE.BoxGeometry(0.14, 0.05, 0.1), emi(acc, 2));
    g.add(d);
    return { d, ph: i * Math.PI };
  });
  up.push((t) =>
    drones.forEach(({ d, ph }) => {
      const a = t * 0.45 + ph;
      d.position
        .set(Math.cos(a) * 2.25, 0, Math.sin(a) * 2.25)
        .applyEuler(orbitTilt);
      d.rotation.y = -a;
    }),
  );
  const pl = new THREE.PointLight(acc, 8, 7);
  pl.position.set(0, 1.8, 1.2);
  g.add(pl);
  return { g, up };
}

/** blue gyroscope: nested rotating rings, a light core and beam, holographic clock face, ID pods */
function clock(camera: THREE.Camera): World {
  const g = new THREE.Group(),
    up: World["up"] = [],
    acc = "#5cc8ff";
  const metal = std("#1e3a6e", {
    metalness: 0.85,
    roughness: 0.3,
    emissive: "#1b5fc0",
    emissiveIntensity: 0.55,
  });
  const rings = [
    [1.75, 0.075],
    [1.4, 0.065],
    [1.05, 0.055],
  ].map(([R, tube], i) => {
    const gr = new THREE.Group();
    gr.add(new THREE.Mesh(new THREE.TorusGeometry(R, tube, 10, 120), metal));
    gr.add(
      new THREE.Mesh(
        new THREE.TorusGeometry(R, tube * 0.3, 8, 120),
        emi("#8fe4ff", 3),
      ).translateZ(tube * 0.9),
    );
    gr.add(
      new THREE.Mesh(
        new THREE.TorusGeometry(R, tube * 0.3, 8, 120),
        emi("#8fe4ff", 3),
      ).translateZ(-tube * 0.9),
    );
    const n = i === 0 ? 12 : 8;
    for (let k = 0; k < n; k++) {
      const a = (k / n) * TAU;
      const m = M(
        new THREE.BoxGeometry(0.06, 0.16, tube * 2.6),
        std("#dfe9ff", { metalness: 0.8, roughness: 0.25 }),
        Math.cos(a) * R,
        Math.sin(a) * R,
        0,
      );
      m.rotation.z = a + Math.PI / 2;
      gr.add(m);
    }
    g.add(gr);
    return gr;
  });
  up.push((t) => {
    rings[0].rotation.set(t * 0.35, t * 0.2, 0);
    rings[1].rotation.set(0.6 + t * 0.5, 0, t * 0.4);
    rings[2].rotation.set(t * 0.8, t * 0.6, 0.3);
  });
  g.add(M(new THREE.SphereGeometry(0.34, 24, 16), emi("#e8f8ff", 3.5)));
  g.add(glowSprite(2.4, "#9fe8ff", 0.95));
  g.add(glowSprite(5, "#2a6fd6", 0.45));
  g.add(
    M(
      new THREE.CylinderGeometry(0.045, 0.045, 5.2, 12, 1, true),
      glowMat("#c8f1ff", 0.75),
    ),
  );
  g.add(
    M(
      new THREE.CylinderGeometry(0.16, 0.16, 4.8, 16, 1, true),
      glowMat("#6fd0ff", 0.18),
    ),
  );
  // holographic clock face that faces the viewer
  const ck = new THREE.Group();
  ck.position.set(0, 0, 0.5);
  ck.add(M(new THREE.CircleGeometry(0.68, 64), glowMat("#5cc8ff", 0.1)));
  ck.add(M(new THREE.TorusGeometry(0.68, 0.02, 8, 96), emi("#cfeeff", 3)));
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU,
      q = i % 3 === 0;
    const m = M(
      new THREE.BoxGeometry(q ? 0.04 : 0.022, q ? 0.14 : 0.08, 0.02),
      emi("#f2fbff", 3),
      Math.sin(a) * 0.56,
      Math.cos(a) * 0.56,
      0.01,
    );
    m.rotation.z = -a;
    ck.add(m);
  }
  const hand = (len: number, w: number, col: string) => {
    const p = new THREE.Group();
    p.add(
      M(
        new THREE.BoxGeometry(w, len, 0.02),
        emi(col, 3.2),
        0,
        len / 2 - 0.04,
        0.03,
      ),
    );
    ck.add(p);
    return p;
  };
  const hh = hand(0.34, 0.045, "#ffffff"),
    mh = hand(0.5, 0.03, "#ffffff"),
    sh = hand(0.56, 0.012, "#ffb070");
  g.add(ck);
  const target = new THREE.Vector3();
  up.push((t) => {
    hh.rotation.z = -(t * 0.05 + 2.1);
    mh.rotation.z = -t * 0.6;
    sh.rotation.z = -t * 2.4;
    ck.lookAt(target.copy(camera.position));
  });
  // ID pods + gear fragments orbiting
  const pods = ["#e0a458", "#4fe0a0", "#7c93d6", "#ff8ad8"].map((c, i) => {
    const pd = new THREE.Group();
    pd.add(
      new THREE.Mesh(
        new THREE.TorusGeometry(0.17, 0.035, 10, 32),
        std("#1e3a6e", { metalness: 0.85, roughness: 0.3 }),
      ),
    );
    pd.add(
      new THREE.Mesh(
        new THREE.TorusGeometry(0.17, 0.012, 8, 32),
        emi("#8fe4ff", 3),
      ),
    );
    pd.add(
      M(
        new THREE.BoxGeometry(0.2, 0.26, 0.02),
        std("#f4f1ea", { roughness: 0.4 }),
      ),
    );
    pd.add(M(new THREE.BoxGeometry(0.2, 0.06, 0.024), emi(c, 1.6), 0, 0.1, 0));
    pd.add(M(new THREE.CircleGeometry(0.045, 24), emi(c, 1.2), 0, 0.01, 0.012));
    g.add(pd);
    return { pd, ph: (i * TAU) / 4 };
  });
  const frags = [0, 1, 2].map((i) => {
    const gr = gear(
      0.16 + i * 0.04,
      "#2b4f8f",
      {
        metalness: 0.85,
        roughness: 0.3,
        emissive: "#1b5fc0",
        emissiveIntensity: 0.4,
      },
      8,
      0.06,
    );
    g.add(gr);
    return { gr, i };
  });
  up.push((t) => {
    pods.forEach(({ pd, ph }) => {
      const a = t * 0.4 + ph;
      pd.position.set(
        Math.cos(a) * 2.15,
        Math.sin(a * 2) * 0.25,
        Math.sin(a) * 1.2,
      );
      pd.lookAt(target.copy(camera.position));
    });
    frags.forEach(({ gr, i }) => {
      const a = -t * 0.3 + i * 2.1;
      gr.position.set(Math.cos(a) * 2.0, 0.9 - i * 0.8, Math.sin(a) * 1.4);
      gr.rotation.set(0.6, a, t * (i % 2 ? 1 : -1));
    });
  });
  const pl = new THREE.PointLight(acc, 10, 7);
  pl.position.set(0, 0.4, 1.6);
  g.add(pl);
  return { g, up };
}

/** bronze forge sphere: banded pipes, windmills, molten core, delivery ring */
function bread(): World {
  const g = new THREE.Group(),
    up: World["up"] = [],
    R = 1.25;
  const bronze = std("#a86a2c", { metalness: 0.85, roughness: 0.38 }),
    dark = std("#5a3515", { metalness: 0.8, roughness: 0.45 });
  g.add(M(new THREE.SphereGeometry(R, 64, 48), bronze));
  g.add(atmo(R * 1.5, "#f0a040", 0.9));
  // horizontal pipe bands with rivets
  const rnd = rng(41);
  for (const y of [-0.75, -0.3, 0.2, 0.65]) {
    const rr = Math.sqrt(R * R - y * y) + 0.05;
    const band = M(new THREE.TorusGeometry(rr, 0.065, 10, 96), dark, 0, y, 0);
    band.rotation.x = Math.PI / 2;
    g.add(band);
    for (let k = 0; k < 14; k++) {
      const a = (k / 14) * TAU + rnd();
      g.add(
        M(
          new THREE.SphereGeometry(0.03, 8, 6),
          std("#d9a65a", { metalness: 0.9, roughness: 0.3 }),
          Math.cos(a) * (rr + 0.05),
          y,
          Math.sin(a) * (rr + 0.05),
        ),
      );
    }
  }
  // spiral pipe
  const sp: THREE.Vector3[] = [];
  for (let k = 0; k <= 60; k++) {
    const u = k / 60,
      a = u * TAU * 1.6,
      y = -0.9 + u * 1.8,
      rr = Math.sqrt(Math.max(0.1, R * R - y * y)) + 0.09;
    sp.push(new THREE.Vector3(Math.cos(a) * rr, y, Math.sin(a) * rr));
  }
  g.add(
    tube(
      sp,
      0.05,
      std("#c4833a", {
        metalness: 0.85,
        roughness: 0.35,
        emissive: "#7a3a0a",
        emissiveIntensity: 0.4,
      }),
      120,
    ),
  );
  // molten core visible through the top and bottom openings
  const top = M(new THREE.TorusGeometry(0.5, 0.08, 12, 48), dark, 0, 1.13, 0);
  top.rotation.x = Math.PI / 2;
  g.add(top);
  g.add(
    M(new THREE.CircleGeometry(0.46, 48), emi("#ff9a3a", 4))
      .rotateX(-Math.PI / 2)
      .translateZ(0)
      .translateY(0)
      .translateX(0),
  );
  const coreDisc = g.children[g.children.length - 1];
  coreDisc.position.y = 1.1;
  const bot = M(new THREE.CircleGeometry(0.3, 32), emi("#ff7a2a", 3));
  bot.rotation.x = Math.PI / 2;
  bot.position.y = -1.22;
  g.add(bot);
  g.add(glowSprite(1.9, "#ff9a3a", 0.95).translateY(1.25));
  g.add(glowSprite(1.2, "#ff7a2a", 0.7).translateY(-1.3));
  // pipes from the crown down the sides
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + 0.4;
    g.add(
      tube(
        [
          new THREE.Vector3(Math.cos(a) * 0.45, 1.12, Math.sin(a) * 0.45),
          new THREE.Vector3(Math.cos(a) * 0.95, 1.1, Math.sin(a) * 0.95),
          new THREE.Vector3(Math.cos(a) * 1.3, 0.75, Math.sin(a) * 1.3),
          new THREE.Vector3(Math.cos(a) * 1.36, 0.25, Math.sin(a) * 1.36),
        ],
        0.055,
        dark,
        40,
      ),
    );
  }
  // windmills on the equator
  const mills = [0, 1, 2, 3].map((i) => {
    const a = (i / 4) * TAU + 0.95;
    const mg = new THREE.Group();
    mg.position.set(
      Math.cos(a) * (R + 0.02) * 0.95,
      0.42,
      Math.sin(a) * (R + 0.02) * 0.95,
    );
    mg.lookAt(Math.cos(a) * 5, 0.42, Math.sin(a) * 5);
    mg.add(
      M(new THREE.CylinderGeometry(0.04, 0.06, 0.5, 8), dark, 0, 0, 0)
        .rotateX(Math.PI / 2)
        .translateY(0),
    );
    const hub = new THREE.Group();
    hub.position.z = 0.3;
    hub.add(
      M(
        new THREE.SphereGeometry(0.06, 10, 8),
        std("#d9a65a", { metalness: 0.9, roughness: 0.3 }),
      ),
    );
    for (let k = 0; k < 4; k++) {
      const b = M(
        new THREE.BoxGeometry(0.06, 0.42, 0.012),
        std("#f1dcb8", { roughness: 0.7 }),
        0,
        0.22,
        0,
      );
      const pv = new THREE.Group();
      pv.rotation.z = (k * TAU) / 4;
      pv.add(b);
      hub.add(pv);
    }
    mg.add(hub);
    g.add(mg);
    return hub;
  });
  up.push((t) =>
    mills.forEach((h, i) => {
      h.rotation.z = t * (1.2 + i * 0.2);
    }),
  );
  // smoke from two stacks
  const smoke: Array<{
    m: THREE.Mesh<THREE.SphereGeometry, THREE.MeshStandardMaterial>;
    x: number;
    z: number;
    o: number;
  }> = [];
  [
    [-0.35, -0.55],
    [0.4, -0.5],
  ].forEach(([x, z], ci) => {
    g.add(M(new THREE.CylinderGeometry(0.06, 0.08, 0.5, 12), dark, x, 1.25, z));
    g.add(
      M(
        new THREE.CylinderGeometry(0.07, 0.07, 0.05, 12),
        emi("#ff6a3d", 1.5),
        x,
        1.5,
        z,
      ),
    );
    for (let i = 0; i < 6; i++) {
      const m = M(
        new THREE.SphereGeometry(0.08, 10, 8),
        new THREE.MeshStandardMaterial({
          color: "#8a8580",
          transparent: true,
          opacity: 0.45,
          roughness: 1,
          depthWrite: false,
        }),
        x,
        1.6,
        z,
      );
      g.add(m);
      smoke.push({ m, x, z, o: i / 6 + ci * 0.13 });
    }
  });
  up.push((t) =>
    smoke.forEach(({ m, x, z, o }) => {
      const k = (t * 0.25 + o) % 1;
      m.position.set(x + k * 0.3, 1.6 + k * 0.9, z - k * 0.1);
      m.scale.setScalar(0.6 + k * 2);
      m.material.opacity = 0.5 * (1 - k);
    }),
  );
  // delivery ring with trucks
  const roadTilt = new THREE.Euler(-0.14, 0, 0.12);
  const road = ring(2.05, 0.1, std("#2e2522", { roughness: 0.9 }), -0.14, 0.12);
  road.scale.z = 0.35;
  g.add(road);
  g.add(ring(2.05, 0.012, emi("#ffd08a", 2.2), -0.14, 0.12));
  const trucks = [0, 1, 2].map(() => {
    const tk = new THREE.Group();
    tk.add(
      M(new THREE.BoxGeometry(0.3, 0.16, 0.15), std("#f4ead8"), -0.04, 0.08, 0),
    );
    tk.add(
      M(
        new THREE.BoxGeometry(0.3, 0.03, 0.152),
        emi("#ff7a59", 1.2),
        -0.04,
        0.06,
        0,
      ),
    );
    tk.add(
      M(
        new THREE.BoxGeometry(0.12, 0.13, 0.14),
        std("#e0a458"),
        0.19,
        0.065,
        0,
      ),
    );
    tk.add(
      M(
        new THREE.BoxGeometry(0.01, 0.06, 0.1),
        emi("#bfe6ff", 1.5),
        0.25,
        0.09,
        0,
      ),
    );
    g.add(tk);
    return tk;
  });
  up.push((t) =>
    trucks.forEach((tk, i) => {
      const a = t * 0.3 + (i * TAU) / 3;
      tk.position
        .set(Math.cos(a) * 2.05, 0.06, Math.sin(a) * 2.05)
        .applyEuler(roadTilt);
      tk.rotation.set(-0.14, -a - Math.PI / 2, 0.12);
    }),
  );
  const gr = gear(0.26, "#8a5a2a", { metalness: 0.8, roughness: 0.35 }, 12);
  gr.position.set(-1.55, -0.55, 0.5);
  gr.rotation.y = 0.8;
  g.add(gr);
  up.push((t) => {
    gr.rotation.z = t * 0.5;
  });
  const pl = new THREE.PointLight("#ff9a3a", 9, 7);
  pl.position.set(0, 1.6, 0.8);
  g.add(pl);
  return { g, up };
}

/** dark data crystal: obsidian shards with green circuitry, server blocks, code waterfalls, data packets */
function core(camera: THREE.Camera): World {
  const g = new THREE.Group(),
    up: World["up"] = [],
    acc = "#3fff9a";
  const shardMat = std("#131a17", {
    metalness: 0.65,
    roughness: 0.28,
    emissive: "#0a3322",
    emissiveIntensity: 0.6,
  });
  const rnd = rng(61);
  const shards: Array<[number, number, number, number, number, number]> = [
    [0, 0.1, 0, 0.75, 2.1, 0],
    [-0.75, -0.3, 0.35, 0.45, 1.3, -0.5],
    [0.8, -0.2, 0.2, 0.5, 1.45, 0.55],
    [0.25, -0.5, -0.75, 0.4, 1.1, 0.25],
    [-0.45, -0.6, -0.5, 0.35, 0.95, -0.3],
    [0.1, -0.2, 0.85, 0.35, 1.0, 0.1],
  ];
  shards.forEach(([x, y, z, w, h, tilt]) => {
    const geo = new THREE.OctahedronGeometry(1, 0);
    geo.scale(w, h, w);
    const m = M(geo, shardMat, x, y, z);
    m.rotation.set(tilt * 0.4, rnd() * TAU, tilt);
    g.add(m);
    const e = edges(geo, acc, 0.9);
    e.position.copy(m.position);
    e.rotation.copy(m.rotation);
    g.add(e);
    // circuit traces: a few bright segments on the faces
    for (let k = 0; k < 4; k++) {
      const a = rnd() * TAU,
        s = 0.2 + rnd() * 0.5;
      const seg = M(
        new THREE.BoxGeometry(0.012, s, 0.012),
        emi(acc, 3),
        Math.cos(a) * w * 0.5,
        (rnd() - 0.5) * h * 0.7,
        Math.sin(a) * w * 0.5,
      );
      seg.rotation.z = (rnd() - 0.5) * 0.6;
      m.add(seg);
    }
  });
  g.add(glowSprite(2.6, "#2fe08a", 0.75));
  g.add(glowSprite(4.8, "#0f7a4a", 0.45));
  // server blocks
  const servers = [
    [-1.35, 0.9, 0.3],
    [1.45, 0.75, -0.1],
    [-1.5, -0.4, -0.3],
    [1.3, -0.55, 0.65],
    [0.2, 1.75, -0.5],
  ].map(([x, y, z], i) => {
    const b = new THREE.Group();
    b.add(
      M(
        new THREE.BoxGeometry(0.42, 0.26, 0.26),
        std("#0e1412", { metalness: 0.6, roughness: 0.4 }),
      ),
    );
    for (let k = 0; k < 3; k++)
      b.add(
        M(
          new THREE.BoxGeometry(0.36, 0.02, 0.27),
          emi(k === 1 ? "#bfffdf" : acc, 2.6),
          0,
          -0.07 + k * 0.07,
          0,
        ),
      );
    b.add(
      M(
        new THREE.SphereGeometry(0.02, 8, 6),
        emi("#ff6a5c", 4),
        0.17,
        0.09,
        0.14,
      ),
    );
    b.position.set(x, y, z);
    b.rotation.y = i * 0.9;
    g.add(b);
    g.add(
      tube(
        [
          new THREE.Vector3(x * 0.4, y * 0.4, z * 0.4),
          new THREE.Vector3(x * 0.75, y * 0.7 + 0.1, z * 0.75),
          new THREE.Vector3(x, y, z),
        ],
        0.012,
        emi(acc, 2.5),
        24,
      ),
    );
    return { b, y, i };
  });
  up.push((t) =>
    servers.forEach(({ b, y, i }) => {
      b.position.y = y + Math.sin(t * 1.2 + i) * 0.06;
    }),
  );
  // code waterfalls falling from under the shards
  const falls = [
    [-0.55, -0.9, 0.3],
    [0.45, -1.0, -0.2],
    [0.05, -0.8, 0.7],
  ].map(([x, y0, z]) => {
    const n = 220,
      pts = cloud(
        n,
        (_, p, c) => {
          p.set(
            x + (rnd() - 0.5) * 0.14,
            y0 - rnd() * 1.6,
            z + (rnd() - 0.5) * 0.14,
          );
          c.set(rnd() < 0.2 ? "#d8ffe9" : acc);
        },
        0.035,
        0.95,
      );
    g.add(pts);
    return { pts, y0 };
  });
  up.push((t) =>
    falls.forEach(({ pts, y0 }) => {
      const arr = pts.geometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < arr.count; i++) {
        let y = arr.getY(i) - 0.012 - (i % 5) * 0.003;
        if (y < y0 - 1.6) y = y0;
        arr.setY(i, y);
      }
      arr.needsUpdate = true;
      pts.material.opacity = 0.8 + Math.sin(t * 3) * 0.15;
    }),
  );
  // dark roots
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * TAU;
    g.add(
      tube(
        [
          new THREE.Vector3(Math.cos(a) * 0.3, -0.6, Math.sin(a) * 0.3),
          new THREE.Vector3(Math.cos(a) * 0.7, -1.3, Math.sin(a) * 0.7),
          new THREE.Vector3(Math.cos(a) * 0.5, -2.0, Math.sin(a) * 0.5),
        ],
        0.035,
        std("#0d1210", { roughness: 0.8 }),
        24,
      ),
    );
  }
  // data packets on a tilted orbit + floating code panels
  const orbitTilt = new THREE.Euler(-0.25, 0, -0.1);
  g.add(ring(2.2, 0.01, emi(acc, 2.4), -0.25, -0.1));
  const packets = [0, 1, 2, 3, 4, 5].map(() => {
    const m = M(new THREE.SphereGeometry(0.045, 12, 8), emi("#d8ffe9", 5));
    g.add(m);
    return m;
  });
  const panelTex = canvasTex(256, 160, (c, w, h) => {
    c.fillStyle = "rgba(4,20,14,.85)";
    c.fillRect(0, 0, w, h);
    c.strokeStyle = acc;
    c.lineWidth = 3;
    c.strokeRect(2, 2, w - 4, h - 4);
    for (let l = 0; l < 8; l++) {
      let x = 14 + (l % 3) * 14;
      const y = 24 + l * 16;
      for (let k = 0; k < 2 + ((l * 7) % 3); k++) {
        const ww = 18 + ((l * 13 + k * 29) % 50);
        c.fillStyle = k % 2 ? "#9cffcf" : "#3fff9a";
        c.fillRect(x, y, ww, 6);
        x += ww + 8;
      }
    }
  });
  const panels = [0, 1, 2].map(() => {
    const m = M(
      new THREE.PlaneGeometry(0.56, 0.35),
      new THREE.MeshBasicMaterial({
        map: panelTex,
        transparent: true,
        side: THREE.DoubleSide,
        toneMapped: false,
      }),
    );
    g.add(m);
    return m;
  });
  up.push((t) => {
    packets.forEach((m, i) => {
      const a = t * 0.7 + (i * TAU) / 6;
      m.position
        .set(Math.cos(a) * 2.2, 0, Math.sin(a) * 2.2)
        .applyEuler(orbitTilt);
    });
    panels.forEach((m, i) => {
      const a = t * 0.15 + (i * TAU) / 3;
      m.position.set(
        Math.cos(a) * 1.9,
        0.9 + Math.sin(t + i) * 0.1 - i * 0.5,
        Math.sin(a) * 1.0,
      );
      m.lookAt(camera.position);
    });
  });
  const pl = new THREE.PointLight(acc, 9, 7);
  pl.position.set(0, 0.8, 1.6);
  g.add(pl);
  return { g, up };
}

export function createWorld(key: WorldKey, camera: THREE.Camera): World {
  switch (key) {
    case "school":
      return school();
    case "voice":
      return voice();
    case "kos":
      return kos();
    case "clock":
      return clock(camera);
    case "bread":
      return bread();
    case "core":
      return core(camera);
  }
}
