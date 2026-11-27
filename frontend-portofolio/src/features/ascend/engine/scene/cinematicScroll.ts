/**
 * Speed-limited "cinematic" scroll controller: wheel / touch / key input moves a target, the page glides
 * towards it with capped speed and acceleration, snaps to the nearest scene stop after a short idle, and
 * holds briefly at the solar-system overview so fast scrolling cannot skip it.
 */
import { clamp } from "../math";

export const HOLD_MS = 1600; // forced pause at the solar-system overview
const IDLE_MS = 180; // input pause before gliding to the nearest scene

export interface ScrollGeometry {
  /** scroll positions of the scenes: hero, overview, one per project, landing */
  stops(): number[];
  /** where the controlled zone ends (the first normal section) */
  zoneEnd(): number;
  /** scroll length of one project */
  seg(): number;
  /** viewport height */
  vh(): number;
}

export class CinematicScroll {
  readonly ctl = {
    active: false,
    cur: 0,
    target: 0,
    v: 0,
    set: -1,
    lastInput: 0,
    dir: 1,
    snapped: true,
    boost: 0,
    holdUntil: 0,
  };
  constructor(private geo: ScrollGeometry) {}

  inZone(dir: number) {
    const z = this.geo.zoneEnd();
    if (scrollY < z - 4) return true;
    return dir < 0 && scrollY <= z + 4;
  }
  /** glide to an absolute target; long jumps may go faster, still continuous */
  glideTo(target: number) {
    this.engage();
    const c = this.ctl;
    c.target = target;
    c.dir = Math.sign(target - c.cur) || 1;
    c.snapped = true;
    c.boost = Math.abs(target - c.cur) / 1.8;
    c.lastInput = performance.now();
  }
  /** stop controlling (after a jump without animation) */
  release() {
    this.ctl.active = false;
  }
  push(delta: number) {
    this.engage();
    const c = this.ctl;
    if (delta > 0 && performance.now() < c.holdUntil) {
      c.lastInput = performance.now();
      return;
    } // swallow forward input while holding
    const z = this.geo.zoneEnd(),
      lead = this.geo.seg() * 0.9;
    c.target = clamp(
      c.target + delta,
      Math.max(0, c.cur - lead),
      Math.min(z, c.cur + lead),
    );
    c.dir = Math.sign(delta) || c.dir;
    c.lastInput = performance.now();
    c.snapped = false;
    c.boost = 0;
  }
  /** one scene forward (1) or back (-1) */
  go(dir: number) {
    this.engage();
    const s = this.geo.stops(),
      z = this.geo.zoneEnd(),
      c = this.ctl,
      y = c.target;
    c.dir = dir;
    if (dir > 0) c.target = s.find((v) => v > y + 8) ?? z;
    else {
      let n = 0;
      for (const v of s) if (v < y - 8) n = v;
      c.target = n;
    }
    c.snapped = true;
    c.boost = 0;
    c.lastInput = performance.now();
  }
  step(dt: number) {
    const c = this.ctl;
    if (!c.active) return;
    if (Math.abs(scrollY - c.set) > 3) {
      c.active = false;
      return;
    } // user grabbed the scrollbar: hand back
    if (!c.snapped && performance.now() - c.lastInput > IDLE_MS)
      this.snapTarget();
    const VH = this.geo.vh(),
      maxV = Math.max(VH * 1.1, c.boost),
      acc = Math.max(VH * 3.2, c.boost * 2.2);
    const d = c.target - c.cur,
      want = clamp(d * 4.2, -maxV, maxV);
    c.v += clamp(want - c.v, -acc * dt, acc * dt);
    c.cur += c.v * dt;
    // passing the overview while scrolling forward: stop there and hold
    if (c.v > 0 && !c.boost) {
      const s = this.geo.stops()[1],
        prev = c.cur - c.v * dt;
      if (prev < s - 1 && c.cur >= s - 1 && c.target > s + 1) {
        c.cur = c.target = s;
        c.v = 0;
        c.snapped = true;
        c.holdUntil = performance.now() + HOLD_MS;
      }
    }
    if (Math.abs(d) < 0.6 && Math.abs(c.v) < 12) {
      c.cur = c.target;
      c.v = 0;
      if (c.snapped) c.active = false;
    }
    scrollTo(0, c.cur);
    c.set = scrollY;
  }

  private engage() {
    const c = this.ctl;
    if (!c.active) {
      c.active = true;
      c.cur = c.target = scrollY;
      c.v = 0;
      c.set = scrollY;
    }
  }
  private snapTarget() {
    const s = this.geo.stops(),
      z = this.geo.zoneEnd(),
      c = this.ctl,
      t = c.target;
    if (c.dir > 0) c.target = s.find((v) => v >= t - 1) ?? z;
    else {
      let n = 0;
      for (const v of s) if (v <= t + 1) n = v;
      c.target = n;
    }
    c.snapped = true;
  }
}
