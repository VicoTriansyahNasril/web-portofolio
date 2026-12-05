/**
 * The traveller on the van's roof: short dark hair, canvas jacket, jeans,
 * boots and a small pack. Built from simple shapes on a tiny rig (hips,
 * knees, ankles, shoulders, elbows, wrists) so he can get up, walk and climb
 * down instead of sliding about in one pose.
 *
 * Local frame: units ≈ metres, y up from the surface he's on, facing -z
 * (his knees point that way when seated, his toes when standing).
 */
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0);
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;

/** segment lengths, shared by every pose so limbs never stretch */
const THIGH = 0.44,
  SHIN = 0.345,
  UPPER_ARM = 0.27,
  FOREARM = 0.25;
/** hip height seated and standing (ankle 0.09 + shin + thigh, nearly straight) */
const HIP_SIT = 0.12,
  HIP_STAND = 0.09 + SHIN + THIGH - 0.01;

type Limb = { mesh: THREE.Mesh; len: number };

export class Traveller {
  readonly group = new THREE.Group();
  readonly materials: THREE.MeshPhysicalMaterial[] = [];
  /** torso, hood, neck and head: pivots at the hips */
  private upper = new THREE.Group();
  private head = new THREE.Group();
  private torso!: THREE.Mesh;
  private legs: {
    thigh: Limb;
    shin: Limb;
    boot: THREE.Mesh;
    sole: THREE.Mesh;
  }[] = [];
  private arms: {
    shoulder: THREE.Mesh;
    upper: Limb;
    fore: Limb;
    cuff: Limb;
    hand: THREE.Mesh;
  }[] = [];
  private bag = new THREE.Group();

  constructor() {
    const mat = (color: number, roughness = 0.9, extra = {}) => {
      const m = new THREE.MeshPhysicalMaterial({ color, roughness, ...extra });
      this.materials.push(m);
      return m;
    };
    const jacket = mat(0x9c7434, 0.82, { sheen: 0.4, sheenColor: 0xd8b070 }),
      jacketDark = mat(0x7a5a28, 0.85),
      denim = mat(0x34445c, 0.88, { sheen: 0.25, sheenColor: 0x7a8aa8 }),
      boot = mat(0x4a3020, 0.6, { clearcoat: 0.2 }),
      sole = mat(0x1d1712, 0.9),
      skin = mat(0xb9805e, 0.62, { sheen: 0.3, sheenColor: 0xffc0a0 }),
      hair = mat(0x241913, 0.75, { sheen: 0.6, sheenColor: 0x6a5040 }),
      pack = mat(0x3d4636, 0.9),
      strap = mat(0x231f1a, 0.8);

    const limb = (len: number, r: number, m: THREE.Material): Limb => ({
      mesh: new THREE.Mesh(
        new THREE.CapsuleGeometry(r, Math.max(0.01, len - 2 * r), 8, 16),
        m,
      ),
      len,
    });
    const ball = (
      r: number,
      m: THREE.Material,
      p = V(0, 0, 0),
      sc = V(1, 1, 1),
    ) => {
      const mesh = new THREE.Mesh(new THREE.SphereGeometry(r, 24, 18), m);
      mesh.position.copy(p);
      mesh.scale.copy(sc);
      return mesh;
    };

    // upper body, authored around the hip pivot (y = 0 at the hips)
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
    this.torso = new THREE.Mesh(new THREE.LatheGeometry(prof, 32), jacket);
    this.torso.scale.set(1.3, 1, 0.82);
    this.torso.position.set(0, -0.02, 0.03);
    const hem = new THREE.Mesh(
      new THREE.TorusGeometry(0.135, 0.022, 10, 32),
      jacketDark,
    );
    hem.rotation.x = Math.PI / 2;
    hem.scale.set(1.3, 0.82, 1);
    hem.position.set(0, 0.01, 0.03);
    const hood = new THREE.Mesh(
      new THREE.TorusGeometry(0.075, 0.042, 12, 28),
      jacketDark,
    );
    hood.rotation.x = Math.PI / 2 - 0.5;
    hood.scale.set(1.25, 1, 1);
    hood.position.set(0, 0.48, 0.06);
    const neck = limb(0.13, 0.048, skin);
    neck.mesh.position.set(0, 0.525, -0.01);
    this.head.position.set(0, 0.68, -0.03);
    this.head.add(
      ball(0.105, skin, V(0, 0, 0), V(0.9, 1.08, 1.02)),
      ball(0.08, skin, V(0, -0.05, -0.03), V(0.95, 0.8, 1)),
      ball(0.026, skin, V(-0.094, -0.005, 0.0), V(0.45, 1, 0.8)),
      ball(0.026, skin, V(0.094, -0.005, 0.0), V(0.45, 1, 0.8)),
    );
    const cap = new THREE.Mesh(
      new THREE.SphereGeometry(0.11, 32, 20, 0, Math.PI * 2, 0, Math.PI * 0.58),
      hair,
    );
    cap.scale.set(0.93, 1.08, 1.06);
    cap.rotation.x = 0.55;
    cap.position.set(0, 0.008, 0.004);
    this.head.add(cap, ball(0.07, hair, V(0, -0.05, 0.05), V(1.15, 0.55, 0.6)));
    this.upper.add(this.torso, hem, hood, neck.mesh, this.head);

    for (let i = 0; i < 2; i++) {
      const thigh = limb(THIGH, 0.078, denim),
        shin = limb(SHIN, 0.062, denim);
      const b = new THREE.Mesh(
        new RoundedBoxGeometry(0.1, 0.09, 0.22, 4, 0.04),
        boot,
      );
      const so = new THREE.Mesh(
        new RoundedBoxGeometry(0.106, 0.025, 0.23, 2, 0.01),
        sole,
      );
      b.add(so);
      so.position.set(0, -0.033, 0);
      this.legs.push({ thigh, shin, boot: b, sole: so });
      const upperArm = limb(UPPER_ARM, 0.062, jacket),
        fore = limb(FOREARM, 0.054, jacket),
        cuff = limb(0.05, 0.058, jacketDark);
      this.arms.push({
        shoulder: ball(0.075, jacket),
        upper: upperArm,
        fore,
        cuff,
        hand: ball(0.042, skin, V(0, 0, 0), V(1, 0.8, 1.2)),
      });
    }

    // the pack: on the roof beside him, on his back once he's up
    const bagBody = new THREE.Mesh(
      new RoundedBoxGeometry(0.26, 0.34, 0.16, 4, 0.05),
      pack,
    );
    const flap = new THREE.Mesh(
      new RoundedBoxGeometry(0.27, 0.1, 0.17, 3, 0.04),
      strap,
    );
    flap.position.set(0, 0.13, 0.005);
    bagBody.add(flap);
    this.bag.add(bagBody);

    this.group.add(this.upper, this.bag);
    for (const l of this.legs)
      this.group.add(l.thigh.mesh, l.shin.mesh, l.boot);
    for (const a of this.arms)
      this.group.add(
        a.shoulder,
        a.upper.mesh,
        a.fore.mesh,
        a.cuff.mesh,
        a.hand,
      );
    this.group.traverse((o) => {
      o.castShadow = true;
      o.receiveShadow = true;
    });
    this.pose(0, 0, 0);
  }

  /** put a limb between two joints */
  private set(l: Limb, a: THREE.Vector3, b: THREE.Vector3) {
    const d = this.tmp.copy(b).sub(a);
    const len = d.length();
    l.mesh.position.copy(a).addScaledVector(d, 0.5);
    l.mesh.quaternion.setFromUnitVectors(UP, d.normalize());
    l.mesh.scale.set(1, Math.max(0.2, len / l.len), 1);
  }
  private tmp = new THREE.Vector3();

  /**
   * stand: 0 seated (arms round his knees, gazing up) … 1 standing upright.
   * walk: gait phase (radians); stride: 0 still … 1 full walking stride.
   */
  pose(stand: number, walk: number, stride: number) {
    const s = stand * stand * (3 - 2 * stand);
    // rising: weight forward over the feet, then upright
    const lean = -0.18 * (1 - s) - 0.38 * Math.sin(Math.PI * s);
    const bob = stride * 0.025 * Math.abs(Math.cos(walk));
    const hipY = lerp(HIP_SIT, HIP_STAND, s) - bob;
    const hip = V(0, hipY, lerp(-0.02, -0.04, s));
    this.upper.position.copy(hip);
    this.upper.rotation.x = lean;
    this.head.rotation.x = lerp(0.32, 0.05, s) - lean * 0.6; // keeps looking ahead
    this.head.rotation.y = lerp(-0.12, 0, s);

    // a point on the upper body (authored at the hip pivot) in body space
    const onUpper = (p: THREE.Vector3) =>
      p.applyAxisAngle(V(1, 0, 0), lean).add(hip);

    for (let i = 0; i < 2; i++) {
      const sx = i ? 1 : -1;
      const leg = this.legs[i];
      const h = V(sx * 0.09, hipY, hip.z);
      // seated: knees up, boots flat on the roof
      const kneeSit = V(sx * 0.11, 0.42, -0.34),
        ankleSit = V(sx * 0.11, 0.09, -0.44);
      // standing / walking: thigh swings about the hip, the knee bends on the
      // way through so the foot clears the ground
      const sw = stride * 0.42 * Math.sin(walk + (i ? Math.PI : 0));
      const bend =
        stride * Math.max(0, Math.sin(walk + (i ? Math.PI : 0) + 1.2)) * 0.6;
      const kneeUp = h
        .clone()
        .add(V(0, -Math.cos(sw) * THIGH, -Math.sin(sw) * THIGH));
      const ankleUp = kneeUp
        .clone()
        .add(V(0, -Math.cos(sw - bend) * SHIN, -Math.sin(sw - bend) * SHIN));
      const knee = kneeSit.clone().lerp(kneeUp.setX(sx * 0.1), s);
      const ankle = ankleSit.clone().lerp(ankleUp.setX(sx * 0.1), s);
      this.set(leg.thigh, h, knee);
      this.set(leg.shin, knee, ankle);
      leg.boot.position.copy(ankle).add(V(0, -0.045, lerp(-0.06, -0.05, s)));
      leg.boot.rotation.x = s * (sw - bend) * 0.6;

      const arm = this.arms[i];
      const sh = onUpper(V(sx * 0.2, 0.4, -0.02));
      // seated: arms wrapped round the knees; standing: hanging, swinging
      const elbowSit = V(sx * 0.22, 0.36, -0.24),
        wristSit = V(sx * 0.05, 0.4, -0.42);
      const aw = -stride * 0.35 * Math.sin(walk + (i ? Math.PI : 0));
      const elbowUp = sh
        .clone()
        .add(
          V(sx * 0.03, -Math.cos(aw) * UPPER_ARM, -Math.sin(aw) * UPPER_ARM),
        );
      const wristUp = elbowUp
        .clone()
        .add(
          V(
            sx * 0.01,
            -Math.cos(aw - 0.25) * FOREARM,
            -Math.sin(aw - 0.25) * FOREARM,
          ),
        );
      const elbow = elbowSit.clone().lerp(elbowUp, s);
      const wrist = wristSit.clone().lerp(wristUp, s);
      arm.shoulder.position.copy(sh);
      this.set(arm.upper, sh, elbow);
      this.set(arm.fore, elbow, wrist);
      this.set(arm.cuff, wrist.clone().lerp(elbow, 0.15), wrist);
      arm.hand.position
        .copy(wrist)
        .add(V(-sx * 0.02 * (1 - s), -0.03 * s, -0.03 * (1 - s)));
    }

    // the pack: picked up as he rises, then worn on his back
    const k = Math.min(1, Math.max(0, (s - 0.35) / 0.5));
    const onBack = onUpper(V(0, 0.27, 0.17));
    this.bag.position.copy(V(0.36, 0.17, 0.12).lerp(onBack, k));
    this.bag.rotation.set(
      lerp(-0.15, lean + 0.08, k),
      lerp(-0.5, 0, k),
      lerp(0.12, 0, k),
    );
  }

  /** a little breathing while he sits still */
  breathe(t: number) {
    this.torso.scale.y = 1 + Math.sin(t * 1.4) * 0.015;
  }
}
