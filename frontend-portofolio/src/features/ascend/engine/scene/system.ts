/**
 * Hero + solar-system overview: the hero planet (with the parked rover and the dawn) pulls back into an
 * orbiting overview of every project body around the sun, with orbit lines, trails, the asteroid belt,
 * a comet and a probe.
 */
import { clamp, ease, lerp, sm } from "../math";
import { drawPlanet, drawSun } from "../planets";
import { drawDawn, drawDawnLimb, drawRover, SkyMeteors } from "../heroVista";
import {
  AsteroidBelt,
  TILT,
  drawComet,
  drawOrbitHalf,
  drawProbe,
  drawTrail,
} from "../orbitDetails";
import { DEFAULT_LIGHT, type BodyKey } from "../bodies";
import { mixLight, sunLight, type Layout, type Pos } from "./layout";

export interface SystemPlanet {
  key: BodyKey;
  color: string;
}

export interface SystemFrame {
  W: number;
  H: number;
  VH: number;
  t: number;
  dt: number;
  sy: number;
  /** hero pull-back progress 0..1 */
  h: number;
  /** top of the fly-through section */
  wTop: number;
  mx: number;
  my: number;
  dawn: number;
  reduce: boolean;
  hoverSys: number;
}

export class SystemScene {
  readonly meteors = new SkyMeteors();
  private belt = new AsteroidBelt();
  constructor(
    private planets: SystemPlanet[],
    private L: Layout[],
  ) {}

  /** screen positions of every body for this frame (index = project index) */
  positions(f: SystemFrame) {
    const { W, H, VH, t, h, sy, wTop, mx, my, hoverSys } = f,
      L = this.L,
      N = L.length;
    const e = ease(h),
      sysc: [number, number] = [W * 0.5 + mx * 20, H * 0.5 + my * 14],
      base = Math.min(W, H) * 0.4;
    // the overview fades out over the last 0.8 screen before the fly-through (pixel based, independent of project count)
    const leave = N ? clamp((sy - wTop) / (VH * 0.8) + 1, 0, 1) : 0;
    const sysA = sm(0.45, 0.9, h) * (1 - leave);
    const live = f.reduce ? 0 : 1;
    const pos: Pos[] = [];
    L.forEach((p, i) => {
      if (p.moonOf >= 0) return;
      const a = t * p.spd * live + p.ph,
        z = Math.sin(a);
      // perspective: the near side of the orbit is closer, so planets there are bigger
      const persp = 0.72 + (0.36 * (z + 1)) / 2;
      const ox = sysc[0] + Math.cos(a) * base * p.orbit,
        oy = sysc[1] + Math.sin(a) * base * p.orbit * TILT,
        orr = Math.min(W, H) * p.size * persp;
      const l = sunLight(a);
      if (i === 0) {
        // hero planet: a large close-up rising from the bottom right
        const sx = W * 0.74 + mx * 30,
          syy = H * 0.98 + my * 20,
          sr = Math.min(W * 0.5, H * 0.62);
        pos[i] = {
          i,
          x: lerp(sx, ox, e),
          y: lerp(syy, oy, e),
          r: lerp(sr, orr, e),
          z,
          a: 1 - leave,
          th: a,
          l: mixLight(DEFAULT_LIGHT, l, sm(0.4, 0.9, h)),
        };
        return;
      }
      const fi = sm(0.35 + i * 0.06, 0.8 + i * 0.03, h),
        ang = i * 1.3;
      const fx = sysc[0] + Math.cos(ang) * W * 0.9,
        fy = sysc[1] + Math.sin(ang) * H * 0.9;
      pos[i] = {
        i,
        x: lerp(fx, ox, ease(fi)),
        y: lerp(fy, oy, ease(fi)),
        r: orr * (hoverSys === i ? 1.2 : 1),
        z,
        a: fi * (1 - leave),
        th: a,
        l,
      };
    });
    L.forEach((p, i) => {
      if (p.moonOf < 0) return;
      const host = pos[p.moonOf],
        hp = L[p.moonOf];
      const a = t * p.spd * live + p.ph,
        d = Math.max(host.r * 2.2, Math.min(W, H) * hp.size * 2.2);
      const fi = sm(0.45, 0.9, h);
      pos[i] = {
        i,
        x: host.x + Math.cos(a) * d,
        y: host.y + Math.sin(a) * d * 0.42,
        r:
          Math.min(W, H) *
          p.size *
          (0.85 + 0.15 * Math.sin(a)) *
          (hoverSys === i ? 1.2 : 1),
        z: host.z + Math.sin(a) * 0.05,
        a: fi * (1 - leave),
        th: host.th,
        l: host.l,
      };
    });
    return { pos, sysc, base, sysA };
  }

  /**
   * Draw the hero + overview from `positions()`. `front` receives what must sit above the hero planet
   * (the dawn on its limb, the rover) because the planet itself may be drawn by the 3D stage in between;
   * with `skipHero` the 2D hero planet is left out for that reason.
   */
  draw(
    cx: CanvasRenderingContext2D,
    front: CanvasRenderingContext2D,
    f: SystemFrame,
    P: ReturnType<SystemScene["positions"]>,
    skipHero: boolean,
  ) {
    const { W, H, t, h, dawn } = f,
      L = this.L;
    const { pos, sysc, base, sysA } = P;
    const sunR = Math.min(W, H) * 0.05,
      live = f.reduce ? 0 : 1;
    const op = pos[0];
    if (op && dawn > 0)
      drawDawn(
        cx,
        W,
        H,
        op.x,
        op.y,
        op.r,
        dawn,
        t,
        -Math.PI / 2 + (W < 700 ? 0.75 : 0.5),
      );
    // shooting stars behind the hero planet, only while the hero is in view
    this.meteors.step(cx, W, H, f.dt, f.reduce ? 0 : 1 - sm(0.05, 0.35, h));
    if (h < 0.6 && op) {
      const fg = cx.createRadialGradient(
        op.x - op.r * 0.55,
        op.y - op.r * 0.75,
        0,
        op.x - op.r * 0.55,
        op.y - op.r * 0.75,
        op.r * 0.9,
      );
      fg.addColorStop(0, `rgba(255,235,200,${0.35 * (1 - h / 0.6)})`);
      fg.addColorStop(1, "rgba(255,235,200,0)");
      cx.fillStyle = fg;
      cx.fillRect(0, 0, W, H);
    }
    // back layer: far halves of the orbits, the outer belt, planets behind the sun
    const orbitCol = (i: number) =>
      f.hoverSys === i ? this.planets[i].color : undefined;
    if (sysA > 0) {
      L.forEach((p, i) =>
        drawOrbitHalf(
          cx,
          sysc[0],
          sysc[1],
          base * p.orbit,
          false,
          sysA,
          orbitCol(i),
        ),
      );
      // main belt between Mars and Jupiter, as in the real system
      const iM = this.planets.findIndex((p) => p.key === "mars"),
        iJ = this.planets.findIndex((p) => p.key === "jupiter");
      if (iM >= 0 && iJ >= 0) {
        const o0 = L[iM].orbit,
          o1 = L[iJ].orbit,
          g = o1 - o0;
        this.belt.draw(
          cx,
          sysc[0],
          sysc[1],
          base,
          t * live,
          0.16,
          sysA * 0.9,
          o0 + g * 0.3,
          o0 + g * 0.7,
        );
      }
    }
    const heroBig = (o: Pos) => o.i === 0 && h < 0.85; // the close-up stays at the back while it shrinks
    const order = pos
      .slice()
      .sort((a, b) => (heroBig(a) ? -9 : a.z) - (heroBig(b) ? -9 : b.z));
    const drawOne = (o: Pos) => {
      if (o.a <= 0) return;
      const depth = heroBig(o) ? 1 : 0.72 + (0.28 * (o.z + 1)) / 2; // far planets slightly dimmer
      if (sysA > 0 && !heroBig(o) && L[o.i].moonOf < 0)
        drawTrail(
          cx,
          sysc[0],
          sysc[1],
          base * L[o.i].orbit,
          o.th,
          sysA * o.a * depth,
          this.planets[o.i].color,
        );
      if (o.i === 0 && sysA > 0)
        drawProbe(cx, o.x, o.y, o.r * 1.9, t, sysA, true);
      if (!(skipHero && o.i === 0)) {
        cx.globalAlpha = o.a * depth;
        drawPlanet(cx, this.planets[o.i].key, o.x, o.y, o.r, t, o.l);
        cx.globalAlpha = 1;
      }
      if (o.i === 0 && sysA > 0)
        drawProbe(cx, o.x, o.y, o.r * 1.9, t, sysA, false);
    };
    order.filter((o) => heroBig(o) || o.z < 0).forEach(drawOne);
    // middle: sun, comet, near halves of the orbits
    if (sysA > 0) {
      drawSun(cx, sysc[0], sysc[1], sunR, sysA, t);
      drawComet(cx, sysc[0], sysc[1], base, t, sysA);
      L.forEach((p, i) =>
        drawOrbitHalf(
          cx,
          sysc[0],
          sysc[1],
          base * p.orbit,
          true,
          sysA,
          orbitCol(i),
        ),
      );
    }
    // front layer: planets on the near side
    order.filter((o) => !heroBig(o) && o.z >= 0).forEach(drawOne);
    // camper rover parked on the hero planet's limb, fading as the camera pulls back
    if (op && dawn > 0)
      drawDawnLimb(
        front,
        op.x,
        op.y,
        op.r,
        dawn,
        -Math.PI / 2 + (W < 700 ? 0.75 : 0.5),
      );
    if (op && h < 0.3)
      drawRover(
        front,
        op.x,
        op.y,
        op.r,
        -Math.PI / 2 + (W < 700 ? 0.3 : 0.12),
        op.r * 0.2,
        -1,
        t,
        1 - sm(0.02, 0.25, h),
      );
  }
}
