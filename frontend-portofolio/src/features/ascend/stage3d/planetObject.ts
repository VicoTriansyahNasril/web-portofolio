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
  RING_IN,
  RING_OUT,
  bodyInfo,
  type BodyKey,
  type V3,
} from "../engine/bodies";
import type { Quat } from "./trackball";
import type { BodyTextures } from "./textures";
import { haloShader, moonShader, planetShader, ringShader } from "./shaders";

const TAU = Math.PI * 2;
const sphereGeo = new THREE.SphereGeometry(1, 128, 96);
const moonGeo = new THREE.SphereGeometry(1, 24, 16);

export class PlanetObject {
  readonly root = new THREE.Group();
  private pose = new THREE.Group();
  private spin = new THREE.Group();
  private planetMat: THREE.ShaderMaterial;
  private ringMat?: THREE.ShaderMaterial;
  private ringMesh?: THREE.Mesh;
  private haloMat?: THREE.ShaderMaterial;
  private halo?: THREE.Mesh;
  private moons: Array<{ mesh: THREE.Mesh; d: number; r: number; s: number }> =
    [];
  private moonMat?: THREE.ShaderMaterial;
  private owned: Array<{ dispose(): void }> = [];

  constructor(
    private key: BodyKey,
    tex: BodyTextures,
  ) {
    const info = bodyInfo(key);
    const roll = new THREE.Group(),
      tilt = new THREE.Group();
    roll.rotation.z = -info.roll;
    tilt.rotation.x = info.incl;
    this.root.add(this.pose);
    this.pose.add(roll);
    roll.add(tilt);
    tilt.add(this.spin);

    this.planetMat = new THREE.ShaderMaterial({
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
        uLight: { value: new THREE.Vector3() },
        uCloudShift: { value: 0 },
      },
    });
    this.owned.push(this.planetMat);
    this.spin.add(new THREE.Mesh(sphereGeo, this.planetMat));

    if (info.ring && tex.ring) {
      const geo = new THREE.RingGeometry(RING_IN, RING_OUT + 0.05, 160, 1);
      this.ringMat = new THREE.ShaderMaterial({
        ...ringShader,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        uniforms: {
          uStrip: { value: tex.ring },
          uLight: { value: new THREE.Vector3() },
          uCenter: { value: new THREE.Vector3() },
          uRadiusPx: { value: 1 },
          uIn: { value: RING_IN },
          uOut: { value: RING_OUT },
        },
      });
      this.ringMesh = new THREE.Mesh(geo, this.ringMat);
      this.ringMesh.rotation.x = -Math.PI / 2; // into the equatorial (xz) plane
      this.ringMesh.renderOrder = 2;
      tilt.add(this.ringMesh);
      this.owned.push(geo, this.ringMat);
    }

    if (info.moons) {
      this.moonMat = new THREE.ShaderMaterial({
        ...moonShader,
        uniforms: { uLight: { value: new THREE.Vector3() } },
      });
      this.owned.push(this.moonMat);
      for (const m of info.moons) {
        const mesh = new THREE.Mesh(moonGeo, this.moonMat);
        tilt.add(mesh);
        this.moons.push({ mesh, ...m });
      }
    }

    if (info.atmo) {
      const geo = new THREE.PlaneGeometry(2, 2);
      this.haloMat = new THREE.ShaderMaterial({
        ...haloShader,
        transparent: true,
        depthWrite: false,
        uniforms: {
          uAtmo: { value: new THREE.Vector4(...info.atmo) },
          uR: { value: 1 },
          uR2: { value: 1.1 },
        },
      });
      this.halo = new THREE.Mesh(geo, this.haloMat);
      this.halo.renderOrder = 1;
      this.root.add(this.halo);
      this.owned.push(geo, this.haloMat);
    }
  }

  /**
   * r: radius (CSS px), t: scene time (s), light: direction to the sun in 2D screen space (y down),
   * q: the visitor's rotation (identity = the normal pose)
   */
  update(r: number, t: number, light: V3, q: Quat) {
    const info = bodyInfo(this.key);
    const L = new THREE.Vector3(light[0], -light[1], light[2]).normalize();
    const rot = t * info.spin;
    this.pose.quaternion.set(q[0], q[1], q[2], q[3]);
    this.pose.scale.setScalar(r);
    this.spin.rotation.y = rot - Math.PI / 2;
    const u = this.planetMat.uniforms;
    u.uLight.value.copy(L);
    u.uCloudShift.value = (rot * 0.18) / TAU + t * 0.002;
    if (this.ringMat) {
      const ru = this.ringMat.uniforms;
      ru.uLight.value.copy(L);
      ru.uRadiusPx.value = r; // world positions are in px, the planet sits at the origin
    }
    if (this.moonMat) this.moonMat.uniforms.uLight.value.copy(L);
    this.moons.forEach((m, i) => {
      const a = t * m.s + i * 2.1;
      m.mesh.position.set(Math.cos(a) * m.d, 0, Math.sin(a) * m.d);
      m.mesh.scale.setScalar(Math.max(0.7 / r, m.r));
    });
    if (this.halo && this.haloMat) {
      const R2 = r * (1 + 0.05 + 4 / r);
      this.halo.scale.setScalar(R2);
      this.haloMat.uniforms.uR.value = r / R2;
      this.haloMat.uniforms.uR2.value = 1;
    }
  }

  dispose() {
    this.owned.forEach((o) => o.dispose());
  }
}
