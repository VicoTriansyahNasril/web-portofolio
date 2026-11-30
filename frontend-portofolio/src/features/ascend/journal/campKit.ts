/**
 * Camping kit for the journal van, built from primitives: a gutter roof rack
 * loaded with gear, a roll-out awning on the side facing the viewer, a rug
 * with two folding chairs, a little table with a lantern, a cooler, and a
 * campfire ringed with stones a few steps out.
 *
 * Authored in metres around the van's centre (front = +x, the side facing
 * the viewer = -z, ground y = 0) and scaled to the model's units, so it
 * stays attached to the van wherever the stage puts it.
 */
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

export type CampKit = {
  /** travels with the van: roof rack and the awning */
  group: THREE.Group;
  /** stays where the van camped: rug, chairs, table, lantern, cooler, fire */
  site: THREE.Group;
  /** n: night level 0 (day) … 1 (night) */
  update: (t: number, n: number, animate: boolean) => void;
  /**
   * Breaking camp, 0 (pitched) … 1 (packed): the fire dies down, the awning
   * rolls back into its case, and the furniture is packed away.
   */
  pack: (k: number) => void;
  dispose: () => void;
};

const sm = (e0: number, e1: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};

/** a real VW-type bus is about 4.5 m long */
const VAN_M = 4.5;

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

function canvasTex(
  w: number,
  h: number,
  paint: (x: CanvasRenderingContext2D) => void,
) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  paint(c.getContext("2d")!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** sun-faded striped awning canvas (stripes run outwards from the van) */
const awningTex = () =>
  canvasTex(256, 64, (x) => {
    const cols = ["#e9dcc0", "#c8693a"];
    for (let i = 0; i < 16; i++) {
      x.fillStyle = cols[i % 2];
      x.fillRect(i * 16, 0, 16, 64);
    }
    // weave and weathering
    for (let i = 0; i < 1400; i++) {
      x.fillStyle = `rgba(${Math.random() < 0.5 ? "0,0,0" : "255,255,255"},${Math.random() * 0.05})`;
      x.fillRect(Math.random() * 256, Math.random() * 64, 2, 1);
    }
  });

/** woven outdoor rug: border, diamonds, frayed texture */
const rugTex = () =>
  canvasTex(256, 192, (x) => {
    x.fillStyle = "#6b3a2a";
    x.fillRect(0, 0, 256, 192);
    x.fillStyle = "#d8c49a";
    x.fillRect(10, 10, 236, 172);
    x.fillStyle = "#3f5a5a";
    x.fillRect(20, 20, 216, 152);
    x.fillStyle = "#d8c49a";
    for (let i = 0; i < 5; i++) {
      const cx = 44 + i * 42;
      x.beginPath();
      x.moveTo(cx, 60);
      x.lineTo(cx + 16, 96);
      x.lineTo(cx, 132);
      x.lineTo(cx - 16, 96);
      x.closePath();
      x.fill();
    }
    for (let i = 0; i < 3000; i++) {
      x.fillStyle = `rgba(0,0,0,${Math.random() * 0.08})`;
      x.fillRect(Math.random() * 256, Math.random() * 192, 1, 2);
    }
  });

export type BodyFit = {
  /** length, roof height, overall width (model units) */
  L: number;
  H: number;
  W: number;
  /** extent of the flat crown of the roof */
  roof: { x0: number; x1: number; halfW: number };
  /** the rain gutter where the roof dome meets the sides: height, half-width */
  gutterY: number;
  gutterZ: number;
};

export function buildCampKit(dims: BodyFit): CampKit {
  const m = dims.L / VAN_M; // model units per metre
  const Hm = dims.H / m;
  const gY = dims.gutterY / m,
    gZ = dims.gutterZ / m;
  const side = -gZ; // the viewer-facing flank (z)
  const roofX0 = dims.roof.x0 / m,
    roofX1 = dims.roof.x1 / m,
    roofW = dims.roof.halfW / m;
  const group = new THREE.Group();
  group.scale.setScalar(m);

  const mats: THREE.Material[] = [];
  const std = (
    color: number,
    roughness = 0.8,
    extra: THREE.MeshPhysicalMaterialParameters = {},
  ) => {
    const mt = new THREE.MeshPhysicalMaterial({ color, roughness, ...extra });
    mats.push(mt);
    return mt;
  };
  const metal = std(0x9aa1a8, 0.35, { metalness: 0.85 });
  const black = std(0x1d1d1f, 0.6, { metalness: 0.4 });
  const wood = std(0x5b3a22, 0.85);

  /** a rod between two points */
  const rod = (
    a: THREE.Vector3,
    b: THREE.Vector3,
    r: number,
    mt: THREE.Material,
  ) => {
    const mesh = new THREE.Mesh(
      new THREE.CylinderGeometry(r, r, a.distanceTo(b), 8),
      mt,
    );
    mesh.position.copy(a).add(b).multiplyScalar(0.5);
    mesh.quaternion.setFromUnitVectors(
      V(0, 1, 0),
      b.clone().sub(a).normalize(),
    );
    return mesh;
  };
  const box = (
    w: number,
    h: number,
    d: number,
    mt: THREE.Material,
    p: THREE.Vector3,
    r = 0.02,
  ) => {
    const mesh = new THREE.Mesh(
      new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2, h / 2, d / 2)),
      mt,
    );
    mesh.position.copy(p);
    return mesh;
  };

  /* ---------- roof rack with gear (front half; the traveller sits behind) ---------- */
  const rack = new THREE.Group();
  {
    // over the front of the flat crown (the traveller sits behind it),
    // just clearing the roof, with legs angled down onto the rain gutters
    const x0 = Math.max(roofX0 + 0.05, 0.05),
      // stop short of the front, where the roof and gutter curve down
      x1 = Math.max(x0 + 0.9, roofX1 - 0.4),
      zr = Math.max(0.4, Math.min(gZ - 0.12, Math.max(roofW, gZ - 0.25))),
      deck = Hm + 0.03;
    const clamp = std(0x2a2a2c, 0.5, { metalness: 0.5 });
    for (const sz of [-1, 1]) {
      const z = sz * zr;
      rack.add(rod(V(x0, deck, z), V(x1, deck, z), 0.018, black)); // side rail
      for (let i = 0; i < 4; i++) {
        const xf = x0 + ((x1 - x0) * i) / 3;
        const foot = V(xf, gY + 0.03, sz * (gZ - 0.005));
        rack.add(rod(V(xf, deck, z), foot, 0.016, black)); // leg
        // gutter clamp hooked over the gutter lip
        const c = box(
          0.07,
          0.06,
          0.035,
          clamp,
          V(xf, gY + 0.015, sz * (gZ + 0.005)),
          0.008,
        );
        rack.add(c);
      }
    }
    for (let i = 0; i <= 5; i++) {
      const xx = x0 + ((x1 - x0) * i) / 5;
      rack.add(rod(V(xx, deck, -zr), V(xx, deck, zr), 0.012, black)); // slats
    }
    rack.add(
      rod(V(x1, deck, -zr), V(x1, deck + 0.12, -zr * 0.6), 0.014, black),
    );
    rack.add(rod(V(x1, deck, zr), V(x1, deck + 0.12, zr * 0.6), 0.014, black));
    rack.add(
      rod(
        V(x1, deck + 0.12, -zr * 0.6),
        V(x1, deck + 0.12, zr * 0.6),
        0.014,
        black,
      ),
    ); // wind deflector bar

    const top = deck + 0.015;
    const gx = (f: number) => x0 + (x1 - x0) * f; // spot along the rack
    // hard case
    rack.add(
      box(
        0.55,
        0.28,
        0.85,
        std(0x2b2d2f, 0.55),
        V(gx(0.25), top + 0.14, 0.12),
        0.04,
      ),
    );
    // duffel bag
    const duffel = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.17, 0.5, 6, 14),
      std(0x3c4a36, 0.92, { sheen: 0.5, sheenColor: 0x8a9a70 }),
    );
    duffel.rotation.x = Math.PI / 2;
    duffel.scale.set(1, 1, 0.8);
    duffel.position.set(gx(0.6), top + 0.14, -0.05);
    rack.add(duffel);
    // rolled sleeping mats
    const matA = new THREE.Mesh(
      new THREE.CylinderGeometry(0.085, 0.085, 0.6, 18),
      std(0xc4622d, 0.7),
    );
    matA.rotation.x = Math.PI / 2;
    matA.position.set(gx(0.88), top + 0.085, -0.28);
    const matB = matA.clone();
    matB.material = std(0x35607e, 0.7);
    matB.position.set(gx(0.88), top + 0.085, 0.32);
    rack.add(matA, matB);
    // jerrycan standing at the front corner
    rack.add(
      box(
        0.17,
        0.44,
        0.33,
        std(0x58623a, 0.5, { clearcoat: 0.3 }),
        V(gx(0.07), top + 0.22, -zr + 0.2),
        0.03,
      ),
    );
    // ratchet straps over the load
    const strap = std(0x1f1a14, 0.8);
    for (const f of [0.17, 0.33, 0.6])
      rack.add(
        box(
          0.04,
          0.012,
          0.92,
          strap,
          V(gx(f), f === 0.6 ? top + 0.3 : top + 0.285, 0.1),
          0.004,
        ),
      );
  }
  group.add(rack);

  /* ---------- roll-out awning on the viewer side ---------- */
  const awning = new THREE.Group();
  /** everything that rolls back into the case (scaled towards the gutter) */
  const roll = new THREE.Group();
  /** guy ropes and pegs: taken down first */
  const lines: THREE.Object3D[] = [];
  const ax0 = -1.6,
    ax1 = 1.3,
    ay0 = gY - 0.02, // fixed edge bolted along the rain gutter
    az0 = side - 0.035,
    depth = 1.8,
    ay1 = 1.92, // outer edge, sloped for rain
    az1 = az0 - depth;
  {
    // awning case along the gutter
    awning.add(
      rod(
        V(ax0 - 0.05, ay0 + 0.04, az0 + 0.02),
        V(ax1 + 0.05, ay0 + 0.04, az0 + 0.02),
        0.05,
        std(0xb9bcbf, 0.35, { metalness: 0.6 }),
      ),
    );
    awning.add(roll);
    // canvas: tensioned between the end rafters, sagging a little between
    const nu = 28,
      nv = 14;
    const pos: number[] = [],
      uv: number[] = [],
      idx: number[] = [];
    for (let j = 0; j <= nv; j++)
      for (let i = 0; i <= nu; i++) {
        const u = i / nu,
          v = j / nv;
        const sag = 0.07 * Math.sin(Math.PI * u) * Math.sin(Math.PI * v);
        pos.push(
          ax0 + (ax1 - ax0) * u,
          ay0 + (ay1 - ay0) * v - sag,
          az0 + (az1 - az0) * v,
        );
        uv.push(u, v);
      }
    for (let j = 0; j < nv; j++)
      for (let i = 0; i < nu; i++) {
        const a = j * (nu + 1) + i,
          b = a + 1,
          c = a + nu + 1,
          d = c + 1;
        idx.push(a, c, b, b, c, d);
      }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const tex = awningTex();
    tex.wrapS = THREE.RepeatWrapping;
    tex.repeat.set(1.6, 1);
    const canvas = std(0xffffff, 0.92, {
      map: tex,
      side: THREE.DoubleSide,
      sheen: 0.3,
      sheenColor: 0xfff0d8,
    });
    roll.add(new THREE.Mesh(geo, canvas));
    // valance hanging from the outer edge
    const val = new THREE.Mesh(
      new THREE.PlaneGeometry(ax1 - ax0, 0.16),
      canvas,
    );
    val.position.set((ax0 + ax1) / 2, ay1 - 0.08, az1);
    roll.add(val);
    // front bar, rafters, legs, guy ropes and pegs
    roll.add(rod(V(ax0, ay1, az1), V(ax1, ay1, az1), 0.022, metal));
    const rope = std(0xd9cfb8, 0.9);
    for (const xe of [ax0, ax1]) {
      roll.add(rod(V(xe, ay0, az0), V(xe, ay1, az1), 0.014, metal));
      roll.add(rod(V(xe, 0, az1), V(xe, ay1, az1), 0.018, metal));
      roll.add(box(0.07, 0.015, 0.07, black, V(xe, 0.008, az1), 0.005)); // foot plate
      const peg = V(xe + Math.sign(xe) * 0.35, 0, az1 - 0.85);
      const ropeMesh = rod(V(xe, ay1, az1), peg, 0.004, rope);
      const pegMesh = rod(peg, peg.clone().add(V(0, 0.08, 0)), 0.008, metal);
      roll.add(ropeMesh, pegMesh);
      lines.push(ropeMesh, pegMesh);
    }
  }
  group.add(awning);

  /* ---------- living area under the awning ---------- */
  const camp = new THREE.Group();
  {
    // rug lying flat on the grass
    const rug = new THREE.Mesh(
      new THREE.PlaneGeometry(2.1, 1.5),
      std(0xffffff, 0.95, { map: rugTex() }),
    );
    rug.rotation.x = -Math.PI / 2;
    rug.position.set(-0.05, 0.006, az0 - 0.9);
    camp.add(rug);

    // folding camp chairs (aluminium X-frame, canvas seat and back)
    const chair = (fabricColor: number, p: THREE.Vector3, yaw: number) => {
      const c = new THREE.Group();
      const fabric = std(fabricColor, 0.9, {
        sheen: 0.4,
        sheenColor: 0xffffff,
        side: THREE.DoubleSide,
      });
      const w = 0.5,
        seatH = 0.42;
      c.add(box(w, 0.035, 0.44, fabric, V(0, seatH, 0), 0.015));
      const back = box(w, 0.52, 0.03, fabric, V(0, seatH + 0.28, 0.22), 0.012);
      back.rotation.x = -0.22;
      c.add(back);
      for (const sx of [-1, 1]) {
        const xx = (sx * w) / 2;
        // X legs on each side
        c.add(rod(V(xx, 0, -0.22), V(xx, seatH, 0.22), 0.012, metal));
        c.add(rod(V(xx, 0, 0.22), V(xx, seatH, -0.22), 0.012, metal));
        // back upright and armrest
        c.add(rod(V(xx, seatH, 0.22), V(xx, seatH + 0.56, 0.34), 0.011, metal));
        c.add(box(0.05, 0.03, 0.4, black, V(xx, seatH + 0.2, 0.02), 0.01));
        c.add(
          rod(V(xx, seatH, -0.18), V(xx, seatH + 0.19, -0.16), 0.01, metal),
        );
      }
      // cup holder on the right arm
      c.add(
        rod(
          V(w / 2 + 0.05, seatH + 0.15, -0.12),
          V(w / 2 + 0.05, seatH + 0.21, -0.12),
          0.035,
          fabric,
        ),
      );
      c.position.copy(p);
      c.rotation.y = yaw;
      return c;
    };
    // facing out towards the fire and the view
    camp.add(chair(0x2f4a3c, V(-0.6, 0, az0 - 1.0), 0.9));
    camp.add(chair(0x7a3b2a, V(0.55, 0, az0 - 1.15), 0.2));

    // small slatted table
    const tbl = new THREE.Group();
    tbl.add(box(0.62, 0.025, 0.4, wood, V(0, 0.5, 0), 0.006));
    for (const sx of [-1, 1]) {
      tbl.add(
        rod(V(sx * 0.27, 0, -0.17), V(sx * 0.27, 0.49, 0.17), 0.01, metal),
      );
      tbl.add(
        rod(V(sx * 0.27, 0, 0.17), V(sx * 0.27, 0.49, -0.17), 0.01, metal),
      );
    }
    tbl.position.set(-0.05, 0, az0 - 0.6);
    tbl.rotation.y = 0.15;
    camp.add(tbl);
    // a tin mug and a book on the table
    tbl.add(
      rod(
        V(0.2, 0.513, 0.05),
        V(0.2, 0.6, 0.05),
        0.035,
        std(0xd8d2c4, 0.4, { clearcoat: 0.6 }),
      ),
    );
    const book = box(
      0.17,
      0.03,
      0.23,
      std(0x8a2f2a, 0.7),
      V(-0.15, 0.528, 0),
      0.006,
    );
    book.rotation.y = 0.4;
    tbl.add(book);

    // cooler box by the van's flank
    const cooler = new THREE.Group();
    cooler.add(
      box(
        0.56,
        0.32,
        0.36,
        std(0x2f6f8f, 0.45, { clearcoat: 0.4 }),
        V(0, 0.16, 0),
        0.04,
      ),
    );
    cooler.add(
      box(
        0.58,
        0.06,
        0.38,
        std(0xece8df, 0.4, { clearcoat: 0.4 }),
        V(0, 0.34, 0),
        0.025,
      ),
    );
    cooler.position.set(-1.25, 0, az0 - 0.35);
    cooler.rotation.y = -0.2;
    camp.add(cooler);
  }
  const site = new THREE.Group();
  site.scale.setScalar(m);
  site.add(camp);

  /* ---------- lantern on the table ---------- */
  const lanternGlass = std(0xfff2d8, 0.2, {
    transparent: true,
    opacity: 0.85,
    emissive: 0xffb25a,
    emissiveIntensity: 0,
  });
  const lantern = new THREE.Group();
  {
    lantern.add(rod(V(0, 0, 0), V(0, 0.03, 0), 0.055, black));
    lantern.add(rod(V(0, 0.03, 0), V(0, 0.16, 0), 0.045, lanternGlass));
    lantern.add(rod(V(0, 0.16, 0), V(0, 0.19, 0), 0.05, black));
    const handle = new THREE.Mesh(
      new THREE.TorusGeometry(0.045, 0.005, 6, 16, Math.PI),
      metal,
    );
    handle.position.y = 0.19;
    lantern.add(handle);
    lantern.position.set(0.05, 0.513, az0 - 0.63);
  }
  site.add(lantern);
  const lanternLight = new THREE.PointLight(0xffb866, 0, 7, 2);
  lanternLight.position.set(0.05, 0.65, az0 - 0.63);
  site.add(lanternLight);

  /* ---------- campfire a few steps out ---------- */
  const fire = new THREE.Group();
  // off the far flank by the cab: level with the van in depth (so the
  // near grass doesn't bury it) and clear of the text on the right
  const fireAt = V(1.6, 0, 3.0);
  const flames: { mesh: THREE.Mesh; base: number; ph: number }[] = [];
  const fireSprites: THREE.Sprite[] = [];
  const fireLight = new THREE.PointLight(0xff8a3a, 0, 10, 2);
  {
    const stone = std(0x77736b, 0.95);
    for (let i = 0; i < 11; i++) {
      const a = (i / 11) * Math.PI * 2;
      const s = new THREE.Mesh(
        new THREE.DodecahedronGeometry(0.08 + Math.random() * 0.04, 0),
        stone,
      );
      s.position.set(Math.cos(a) * 0.36, 0.04, Math.sin(a) * 0.36);
      s.scale.set(1, 0.65, 1.15);
      s.rotation.set(Math.random(), Math.random() * 3, Math.random());
      fire.add(s);
    }
    // charred ground inside the ring
    const ash = new THREE.Mesh(
      new THREE.CircleGeometry(0.34, 20),
      std(0x1a1512, 1),
    );
    ash.rotation.x = -Math.PI / 2;
    ash.position.y = 0.007;
    fire.add(ash);
    // logs leaning into a teepee
    const charred = std(0x2a1b12, 0.95);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + 0.4;
      fire.add(
        rod(
          V(Math.cos(a) * 0.26, 0.02, Math.sin(a) * 0.26),
          V(Math.cos(a) * 0.03, 0.3, Math.sin(a) * 0.03),
          0.04,
          i % 2 ? wood : charred,
        ),
      );
    }
    // flames: nested additive cones, hot core inside
    const flameCol = [0xff5a14, 0xff8c28, 0xffc04a, 0xffe7a0];
    flameCol.forEach((col, i) => {
      for (let k = 0; k < (i < 2 ? 3 : 1); k++) {
        const mt = new THREE.MeshBasicMaterial({
          color: col,
          transparent: true,
          opacity: 0.55,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          toneMapped: false,
        });
        mats.push(mt);
        const h = 0.5 - i * 0.09;
        const cone = new THREE.Mesh(
          new THREE.ConeGeometry(0.13 - i * 0.025, h, 10, 1, true),
          mt,
        );
        cone.geometry.translate(0, h / 2, 0);
        const a = k * 2.1 + i;
        cone.position.set(
          Math.cos(a) * 0.05 * (i < 2 ? 1 : 0),
          0.06,
          Math.sin(a) * 0.05 * (i < 2 ? 1 : 0),
        );
        fire.add(cone);
        flames.push({ mesh: cone, base: 1, ph: Math.random() * 10 });
      }
    });
    // glow halo and the warm pool of light on the grass
    const glow = (() => {
      const c = document.createElement("canvas");
      c.width = c.height = 64;
      const x = c.getContext("2d")!;
      const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
      g.addColorStop(0, "rgba(255,255,255,1)");
      g.addColorStop(0.4, "rgba(255,255,255,.35)");
      g.addColorStop(1, "rgba(255,255,255,0)");
      x.fillStyle = g;
      x.fillRect(0, 0, 64, 64);
      return new THREE.CanvasTexture(c);
    })();
    for (const [sc, y, col, peak] of [
      [1.1, 0.3, 0xffa040, 0.55],
      [3.2, 0.35, 0xff7a2a, 0.22],
    ] as const) {
      const sp = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: glow,
          color: col,
          blending: THREE.AdditiveBlending,
          transparent: true,
          depthWrite: false,
          toneMapped: false,
        }),
      );
      sp.scale.setScalar(sc);
      sp.position.y = y;
      sp.userData.peak = peak;
      fire.add(sp);
      fireSprites.push(sp);
    }
    const poolMat = new THREE.MeshBasicMaterial({
      map: glow,
      color: 0xff8a3a,
      blending: THREE.AdditiveBlending,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
    });
    mats.push(poolMat);
    const pool = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 3.4), poolMat);
    pool.rotation.x = -Math.PI / 2;
    pool.position.y = 0.01;
    fire.add(pool);
    fireSprites.push(pool as unknown as THREE.Sprite);
    pool.userData.peak = 0.35;
    fireLight.position.set(0, 0.45, 0);
    fire.add(fireLight);
    fire.position.copy(fireAt);
    // a couple of spare logs beside the ring
    fire.add(rod(V(0.5, 0.04, 0.25), V(0.95, 0.04, 0.05), 0.045, wood));
    fire.add(rod(V(0.52, 0.04, 0.38), V(0.98, 0.04, 0.2), 0.04, wood));
  }
  site.add(fire);

  // the packed-away things fade on their own materials (the rack shares
  // metal/black/wood with them and must stay solid)
  const fading: THREE.Material[] = [];
  const own = new Map<THREE.Material, THREE.Material>();
  for (const root of [camp, lantern])
    root.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      const mt = mesh.material as THREE.Material;
      let c = own.get(mt);
      if (!c) {
        c = mt.clone();
        c.userData.baseOpacity = mt.opacity;
        own.set(mt, c);
        fading.push(c);
        mats.push(c);
      }
      mesh.material = c;
    });
  if (own.has(lanternGlass))
    lanternGlass.userData.swapped = own.get(lanternGlass);

  for (const g of [group, site])
    g.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      const mt = mesh.material as THREE.Material;
      if ((mt as THREE.MeshBasicMaterial).blending === THREE.AdditiveBlending)
        return;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
    });

  /** how far the fire has died down (0 burning … 1 out) */
  let out = 0;
  const pack = (k: number) => {
    out = sm(0, 0.55, k);
    // ropes and pegs come down, then the awning rolls into its case
    for (const l of lines) l.visible = k < 0.12;
    const r = 1 - sm(0.12, 0.75, k);
    roll.visible = r > 0.03;
    roll.scale.z = Math.max(r, 0.001);
    roll.position.z = az0 * (1 - r);
    // furniture packed away
    const f = 1 - sm(0.3, 0.95, k);
    camp.visible = lantern.visible = f > 0.01;
    for (const mt of fading) {
      mt.transparent = f < 1 || mt.userData.baseOpacity < 1;
      mt.opacity = mt.userData.baseOpacity * f;
      mt.depthWrite = f > 0.6;
    }
    for (const root of [camp, lantern])
      root.traverse((o) => {
        if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).castShadow = f > 0.5;
      });
    lanternLight.visible = f > 0.3;
  };

  const update = (t: number, n: number, animate: boolean) => {
    // the fire is banked low by day and blazes at night
    const f = (0.35 + 0.65 * n) * (1 - out);
    const fl = animate
      ? 0.85 +
        0.1 * Math.sin(t * 9.1) +
        0.07 * Math.sin(t * 13.7 + 1.3) +
        0.05 * Math.sin(t * 23.3)
      : 0.95;
    for (const fm of flames) {
      fm.mesh.visible = out < 0.98;
      const w = animate ? Math.sin(t * 7 + fm.ph) : 0;
      fm.mesh.scale.set(
        f * (1 + 0.08 * w),
        f * fl * (1 + 0.18 * w),
        f * (1 - 0.06 * w),
      );
      fm.mesh.rotation.y = animate ? t * 0.8 + fm.ph : fm.ph;
      fm.mesh.rotation.z = animate ? 0.06 * Math.sin(t * 3.1 + fm.ph) : 0;
      (fm.mesh.material as THREE.MeshBasicMaterial).opacity = 0.35 + 0.3 * n;
    }
    for (const sp of fireSprites) {
      const mt = (sp as unknown as THREE.Mesh).material as THREE.Material;
      mt.opacity = sp.userData.peak * n * fl * (1 - out);
    }
    fireLight.intensity = 9 * n * fl * (1 - out);
    const glass = (lanternGlass.userData.swapped ??
      lanternGlass) as THREE.MeshPhysicalMaterial;
    glass.emissiveIntensity = 0.3 + 2.6 * n;
    lanternLight.intensity =
      2.2 * n * (animate ? 0.97 + 0.03 * Math.sin(t * 5.3) : 1);
  };

  const dispose = () => {
    for (const g of [group, site])
      g.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (mesh.isMesh) mesh.geometry.dispose();
        const mt = (o as THREE.Mesh).material as THREE.Material | undefined;
        if (mt && !mats.includes(mt)) mats.push(mt);
      });
    for (const mt of mats) {
      for (const v of Object.values(mt))
        if (v instanceof THREE.Texture) v.dispose();
      mt.dispose();
    }
  };

  return { group, site, update, pack, dispose };
}
