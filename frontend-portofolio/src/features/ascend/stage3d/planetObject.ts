/**
 * One body as a three.js object, posed exactly like the 2D renderer draws it:
 *   pose (visitor's trackball rotation, screen space)
 *     → roll (axial tilt on screen)
 *       → tilt (north pole leaning towards the viewer by `incl`)
 *         → spin (rotation about the pole, t·spin) → sphere
 *         → ring, moons (equatorial plane, not spinning)
 *   halo (atmosphere outside the limb) stays screen aligned.
 * Sizes are in CSS pixels: the sphere has radius 1 and the whole object is scaled by r.
 */
import * as THREE from "three";
import {
  RING_EDGE,
  RING_IN,
  RING_OUT,
  bodyInfo,
  type BodyInfo,
  type BodyKey,
  type V3,
} from "../engine/bodies";
import { TAU } from "../engine/math";
import type { Quat } from "./trackball";
import type { BodyTextures } from "./textures";
import { haloShader, moonShader, planetShader, ringShader } from "./shaders";

interface Moon {
  mesh: THREE.Mesh;
  d: number;
  r: number;
  s: number;
}

export class PlanetObject {
  readonly root = new THREE.Group();
  private info: BodyInfo;
  private pose = new THREE.Group();
  private spin = new THREE.Group();
  /** direction to the sun, one uniform shared by the planet, ring and moon materials */
  private light = { value: new THREE.Vector3() };
  private cloudShift = { value: 0 };
  /** the ring's planet radius in px (its shadow test runs in world space) */
  private radiusPx = { value: 1 };
  private haloR = { value: 1 };
  private halo?: THREE.Mesh;
  private moons: Moon[] = [];
  private lastR = 0;
  /** geometries and materials are per object: shared ones would keep every disposed renderer alive */
  private owned: Array<{ dispose(): void }> = [];

  constructor(key: BodyKey, tex: BodyTextures) {
    const info = (this.info = bodyInfo(key));
    const roll = new THREE.Group(),
      tilt = new THREE.Group();
    roll.rotation.z = -info.roll;
    tilt.rotation.x = info.incl;
    this.root.add(this.pose);
    this.pose.add(roll);
    roll.add(tilt);
    tilt.add(this.spin);

    const planetMat = new THREE.ShaderMaterial({
      ...planetShader,
      uniforms: {
        uDay: { value: tex.day },
        uNight: { value: tex.night ?? tex.day },
        uClouds: { value: tex.clouds ?? tex.day },
        uHasNight: { value: !!tex.night },
        uHasClouds: { value: !!tex.clouds },
        uHasAtmo: { value: !!info.atmo },
        uGiant: { value: !!info.giant },
        uAtmo: { value: new THREE.Vector4(...(info.atmo ?? [0, 0, 0, 0])) },
        uLight: this.light,
        uCloudShift: this.cloudShift,
      },
    });
    const sphereGeo = new THREE.SphereGeometry(1, 128, 96);
    this.owned.push(planetMat, sphereGeo);
    this.spin.add(new THREE.Mesh(sphereGeo, planetMat));

    if (info.ring && tex.ring) {
      const geo = new THREE.RingGeometry(RING_IN, RING_EDGE, 160, 1);
      const mat = new THREE.ShaderMaterial({
        ...ringShader,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        uniforms: {
          uStrip: { value: tex.ring },
          uLight: this.light,
          uRadiusPx: this.radiusPx,
          uIn: { value: RING_IN },
          uOut: { value: RING_OUT },
        },
      });
      const ring = new THREE.Mesh(geo, mat);
      ring.rotation.x = -Math.PI / 2; // into the equatorial (xz) plane
      ring.renderOrder = 2;
      tilt.add(ring);
      this.owned.push(geo, mat);
    }

    if (info.moons) {
      const mat = new THREE.ShaderMaterial({
        ...moonShader,
        uniforms: { uLight: this.light },
      });
      const geo = new THREE.SphereGeometry(1, 24, 16);
      this.owned.push(mat, geo);
      for (const m of info.moons) {
        const mesh = new THREE.Mesh(geo, mat);
        tilt.add(mesh);
        this.moons.push({ mesh, ...m });
      }
    }

    if (info.atmo) {
      const geo = new THREE.PlaneGeometry(2, 2);
      const mat = new THREE.ShaderMaterial({
        ...haloShader,
        transparent: true,
        depthWrite: false,
        uniforms: {
          uAtmo: { value: new THREE.Vector4(...info.atmo) },
          uR: this.haloR,
        },
      });
      this.halo = new THREE.Mesh(geo, mat);
      this.halo.renderOrder = 1;
      this.root.add(this.halo);
      this.owned.push(geo, mat);
    }
  }

  /**
   * r: radius (CSS px), t: scene time (s), light: direction to the sun in 2D screen space (y down),
   * q: the visitor's rotation (identity = the normal pose)
   */
  update(r: number, t: number, light: V3, q: Quat) {
    const rot = t * this.info.spin;
    this.pose.quaternion.set(q[0], q[1], q[2], q[3]);
    this.spin.rotation.y = rot - Math.PI / 2;
    this.light.value.set(light[0], -light[1], light[2]).normalize();
    this.cloudShift.value = (rot * 0.18) / TAU + t * 0.002;
    this.moons.forEach((m, i) => {
      const a = t * m.s + i * 2.1;
      m.mesh.position.set(Math.cos(a) * m.d, 0, Math.sin(a) * m.d);
    });
    if (r !== this.lastR) this.resize(r);
  }

  dispose() {
    this.owned.forEach((o) => o.dispose());
  }

  /** everything that only depends on the on-screen radius */
  private resize(r: number) {
    this.lastR = r;
    this.pose.scale.setScalar(r);
    this.radiusPx.value = r;
    for (const m of this.moons) m.mesh.scale.setScalar(Math.max(0.7 / r, m.r));
    if (this.halo) {
      const R2 = r * 1.05 + 4; // the haze reaches 5% + 4px past the limb, like the 2D renderer
      this.halo.scale.setScalar(R2);
      this.haloR.value = r / R2;
    }
  }
}
