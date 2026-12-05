/**
 * Trackball rotation for the inspected planet, in three.js view space (x right, y up, z towards the viewer).
 * Dragging rotates about the axis perpendicular to the drag; one planet radius of drag = one radian.
 */
export type Quat = [number, number, number, number];
export const IDENTITY: Quat = Object.freeze([0, 0, 0, 1]) as Quat;

function quatMul(a: Quat, b: Quat): Quat {
  const [ax, ay, az, aw] = a,
    [bx, by, bz, bw] = b;
  return [
    aw * bx + ax * bw + ay * bz - az * by,
    aw * by - ax * bz + ay * bw + az * bx,
    aw * bz + ax * by - ay * bx + az * bw,
    aw * bw - ax * bx - ay * by - az * bz,
  ];
}

const normalize = (q: Quat): Quat => {
  const l = Math.hypot(q[0], q[1], q[2], q[3]) || 1;
  return [q[0] / l, q[1] / l, q[2] / l, q[3] / l];
};

/** rotation angle of a unit quaternion, 0..π */
export const quatAngle = (q: Quat) =>
  2 * Math.acos(Math.min(1, Math.abs(q[3])));

/** rotation for a screen drag of (dx, dy) CSS px (y down) on a sphere of radius r px */
export function dragRotation(dx: number, dy: number, r: number): Quat {
  const len = Math.hypot(dx, dy);
  if (!len || r <= 0) return [...IDENTITY];
  const angle = len / r,
    s = Math.sin(angle / 2) / len;
  return [dy * s, dx * s, 0, Math.cos(angle / 2)];
}

/** spherical interpolation from q towards the identity by fraction k */
function towardsIdentity(q: Quat, k: number): Quat {
  const sign = q[3] < 0 ? -1 : 1, // take the short way round
    a: Quat = [q[0] * sign, q[1] * sign, q[2] * sign, q[3] * sign];
  const theta = quatAngle(a) / 2;
  if (theta < 1e-6) return [...IDENTITY];
  const s = Math.sin(theta),
    wa = Math.sin((1 - k) * theta) / s,
    wb = Math.sin(k * theta) / s;
  return normalize([a[0] * wa, a[1] * wa, a[2] * wa, a[3] * wa + wb]);
}

const REST_EPS = 0.002; // rad
const FRICTION = 4; // 1/s, inertia decay
const RETURN = 9; // 1/s, ease back to the normal pose (~0.45 s)

export class Spin {
  /** the visitor's rotation; exactly IDENTITY (same reference) once at rest. Treat as read-only. */
  q: Quat = IDENTITY;
  /** angular velocity (rad/s) about the view x and y axes */
  private wx = 0;
  private wy = 0;

  drag(dx: number, dy: number, r: number) {
    this.wx = this.wy = 0;
    this.q = normalize(quatMul(dragRotation(dx, dy, r), this.q));
  }
  /** let go with a pointer velocity (CSS px/s) */
  release(vx: number, vy: number, r: number) {
    if (r <= 0) return;
    this.wx = vy / r;
    this.wy = vx / r;
  }
  step(dt: number, o: { inertia: boolean; rest: boolean }) {
    if (o.inertia && (this.wx || this.wy)) {
      this.q = normalize(
        quatMul(dragRotation(this.wy * dt, this.wx * dt, 1), this.q),
      );
      const k = Math.exp(-FRICTION * dt);
      this.wx *= k;
      this.wy *= k;
      if (Math.hypot(this.wx, this.wy) < 0.01) this.wx = this.wy = 0;
    } else this.wx = this.wy = 0;
    if (o.rest && this.q !== IDENTITY) {
      this.wx = this.wy = 0;
      this.q = towardsIdentity(this.q, 1 - Math.exp(-RETURN * dt));
      if (quatAngle(this.q) < REST_EPS) this.q = IDENTITY; // at rest: later steps skip the easing
    }
  }
  atRest() {
    return quatAngle(this.q) < REST_EPS && !this.wx && !this.wy;
  }
}
