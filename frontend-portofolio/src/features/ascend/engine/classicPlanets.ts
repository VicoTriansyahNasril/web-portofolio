/**
 * The original hand-drawn canvas planets from the first Ascend prototype
 * (docs/design-preview/ascend.html): shaded spheres with bands, craters, a network,
 * dunes or ember cracks, plus optional rings and orbiting moons.
 */
import { TAU } from "./math";
import type { WorldKey } from "../worldKeys";

type Band = [y: number, h: number, color: string, alpha: number];
type Ring = [inner: number, outer: number, color: string, alpha: number];
interface Moon {
  d: number;
  r: number;
  s: number;
  c: string;
}
interface Style {
  type: "bands" | "craters" | "network" | "ember" | "dunes";
  base: string;
  light: string;
  dark: string;
  bands?: Band[];
  storm?: string;
  ring?: Ring[];
  tilt?: number;
  moons: Moon[];
  speed: number;
  atmo?: string;
}

const STYLES: Record<WorldKey, Style> = {
  school: {
    type: "bands",
    base: "#d9a362",
    light: "#f2d5a6",
    dark: "#7a4c24",
    bands: [
      [-0.6, 0.1, "#b97b3f", 0.5],
      [-0.25, 0.07, "#f0cf9a", 0.35],
      [0.05, 0.16, "#a8622c", 0.5],
      [0.45, 0.08, "#f2d5a6", 0.3],
      [0.75, 0.12, "#8d4f22", 0.45],
    ],
    storm: "#f4e2c2",
    ring: [
      [1.35, 1.6, "#d9c4a2", 0.55],
      [1.62, 1.95, "#b79a74", 0.4],
      [1.97, 2.05, "#e9dcc4", 0.3],
    ],
    tilt: -0.35,
    moons: [{ d: 2.5, r: 0.12, s: 0.5, c: "#9fb4d6" }],
    speed: 0.25,
    atmo: "rgba(224,164,88,.22)",
  },
  voice: {
    type: "bands",
    base: "#6f86c8",
    light: "#c3cff0",
    dark: "#273463",
    bands: [
      [-0.5, 0.12, "#4e63a8", 0.5],
      [-0.1, 0.08, "#b7c3ea", 0.3],
      [0.3, 0.18, "#3f5399", 0.5],
      [0.7, 0.1, "#8ea2de", 0.35],
    ],
    storm: "#a394cf",
    moons: [
      { d: 2.3, r: 0.09, s: 0.8, c: "#e0a458" },
      { d: 3, r: 0.06, s: 0.45, c: "#c98a95" },
    ],
    speed: 0.35,
    atmo: "rgba(124,147,214,.25)",
  },
  kos: {
    type: "network",
    base: "#3f6b55",
    light: "#b9e3c9",
    dark: "#16291f",
    moons: [{ d: 2.4, r: 0.08, s: 0.6, c: "#c9774f" }],
    speed: 0.2,
    atmo: "rgba(134,181,156,.22)",
  },
  clock: {
    type: "craters",
    base: "#8f82b8",
    light: "#d6cdee",
    dark: "#3e3560",
    moons: [],
    speed: 0.2,
  },
  bread: {
    type: "dunes",
    base: "#c28a6a",
    light: "#efcfb6",
    dark: "#6b3f2c",
    ring: [
      [1.4, 1.5, "#d8b7a5", 0.45],
      [1.55, 1.8, "#a87c6a", 0.35],
    ],
    tilt: -0.5,
    moons: [{ d: 2.6, r: 0.07, s: 0.7, c: "#ece8df" }],
    speed: 0.22,
    atmo: "rgba(201,138,149,.18)",
  },
  core: {
    type: "ember",
    base: "#5a2e24",
    light: "#f0a26a",
    dark: "#1d0f0b",
    moons: [{ d: 2.3, r: 0.1, s: 0.55, c: "#86b59c" }],
    speed: 0.25,
    atmo: "rgba(201,119,79,.25)",
  },
};

function ring(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  P: Style,
  a0: number,
  a1: number,
) {
  if (!P.ring) return;
  const a = ctx.globalAlpha;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(P.tilt ?? -0.3);
  ctx.scale(1, 0.3);
  for (const [ri, ro, c, al] of P.ring) {
    ctx.globalAlpha = a * al;
    ctx.lineWidth = (ro - ri) * r;
    ctx.strokeStyle = c;
    ctx.beginPath();
    ctx.arc(0, 0, ((ri + ro) / 2) * r, a0, a1);
    ctx.stroke();
  }
  ctx.restore();
}

function moon(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  c: string,
) {
  const g = ctx.createRadialGradient(x - r * 0.4, y - r * 0.4, 0, x, y, r);
  g.addColorStop(0, "#fff");
  g.addColorStop(0.4, c);
  g.addColorStop(1, "#07080f");
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fill();
}

/** moons behind the planet (back = true) or in front of it */
function moons(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  P: Style,
  t: number,
  back: boolean,
) {
  P.moons.forEach((m, i) => {
    const a = t * m.s + i * 2;
    if (Math.sin(a) > 0 === back) return;
    moon(
      ctx,
      cx + Math.cos(a) * r * m.d,
      cy + Math.sin(a) * r * m.d * 0.42,
      r * m.r,
      m.c,
    );
  });
}

function surface(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  P: Style,
  t: number,
  a: number,
) {
  const off = (t * P.speed * r) % (r * 2);
  const feat = (fn: (o: number) => void) => {
    fn(off);
    fn(off - r * 2);
    fn(off + r * 2);
  };
  const alpha = (v: number) => {
    ctx.globalAlpha = a * v;
  };

  if (P.type === "bands") {
    for (const [y, h, c, al] of P.bands ?? []) {
      alpha(al);
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.ellipse(cx, cy + y * r, r * 1.4, h * r, 0, 0, TAU);
      ctx.fill();
    }
    if (P.storm) {
      const sx = cx + Math.sin(t * 0.25) * r * 0.3;
      alpha(0.75);
      ctx.fillStyle = P.storm;
      ctx.beginPath();
      ctx.ellipse(sx, cy + r * 0.28, r * 0.26, r * 0.13, 0, 0, TAU);
      ctx.fill();
      alpha(0.4);
      ctx.fillStyle = P.light;
      ctx.beginPath();
      ctx.ellipse(sx - r * 0.05, cy + r * 0.26, r * 0.14, r * 0.06, 0, 0, TAU);
      ctx.fill();
    }
  }
  if (P.type === "craters") {
    feat((o) => {
      for (const [x, y, s] of [
        [-0.5, -0.4, 0.2],
        [0.25, -0.55, 0.13],
        [0.45, 0.2, 0.26],
        [-0.35, 0.45, 0.15],
        [0.05, 0, 0.09],
        [0.7, -0.15, 0.08],
      ]) {
        const g = ctx.createRadialGradient(
          cx + x * r + o - s * r * 0.3,
          cy + y * r - s * r * 0.3,
          0,
          cx + x * r + o,
          cy + y * r,
          s * r,
        );
        g.addColorStop(0, P.light);
        g.addColorStop(0.6, P.dark);
        g.addColorStop(1, P.base);
        alpha(0.8);
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(cx + x * r + o, cy + y * r, s * r, 0, TAU);
        ctx.fill();
      }
    });
  }
  if (P.type === "network") {
    alpha(0.25);
    ctx.strokeStyle = P.light;
    ctx.lineWidth = Math.max(1, r * 0.012);
    for (let k = -3; k <= 3; k++) {
      const yy = cy + k * r * 0.28;
      const w = Math.sqrt(Math.max(0, r * r - (yy - cy) * (yy - cy)));
      ctx.beginPath();
      ctx.ellipse(cx, yy, w, w * 0.18, 0, 0, TAU);
      ctx.stroke();
    }
    for (let k = 0; k < 6; k++) {
      ctx.beginPath();
      ctx.ellipse(
        cx,
        cy,
        r * Math.abs(Math.cos(k * 0.52 + t * 0.15)),
        r,
        0,
        0,
        TAU,
      );
      ctx.stroke();
    }
    const nodes = [
      [-0.4, -0.3],
      [0.3, -0.45],
      [0.5, 0.1],
      [-0.1, 0.3],
      [-0.55, 0.35],
      [0.1, -0.05],
      [0.65, -0.2],
    ];
    alpha(0.9);
    const pts = nodes.map(([x, y]) => [
      cx + ((x * r + off * 0.4 + r) % (r * 2)) - r,
      cy + y * r,
    ]);
    for (let i = 0; i < pts.length - 1; i++) {
      ctx.beginPath();
      ctx.moveTo(pts[i][0], pts[i][1]);
      ctx.lineTo(pts[i + 1][0], pts[i + 1][1]);
      ctx.stroke();
    }
    pts.forEach(([x, y], i) => {
      const g = ctx.createRadialGradient(x, y, 0, x, y, r * 0.09);
      g.addColorStop(0, P.light);
      g.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r * 0.09, 0, TAU);
      ctx.fill();
      ctx.fillStyle = "#fff";
      ctx.beginPath();
      ctx.arc(
        x,
        y,
        r * 0.02 + (Math.sin(t * 2 + i) > 0.6 ? r * 0.01 : 0),
        0,
        TAU,
      );
      ctx.fill();
    });
  }
  if (P.type === "ember") {
    alpha(0.8);
    ctx.strokeStyle = P.light;
    ctx.lineWidth = Math.max(1.2, r * 0.025);
    ctx.lineCap = "round";
    const cracks = [
      [
        -1, 0.1, -0.6, -0.1, -0.35, 0.25, 0, -0.3, 0.3, 0.15, 0.7, -0.1, 1,
        0.05,
      ],
      [-0.9, -0.5, -0.5, -0.4, -0.2, -0.6, 0.2, -0.5, 0.6, -0.7],
      [-0.8, 0.6, -0.4, 0.5, 0, 0.7, 0.4, 0.5, 0.9, 0.6],
    ];
    feat((o) => {
      for (const seg of cracks) {
        ctx.beginPath();
        for (let i = 0; i < seg.length; i += 2) {
          const x = cx + seg[i] * r + o,
            y = cy + seg[i + 1] * r;
          if (i) ctx.lineTo(x, y);
          else ctx.moveTo(x, y);
        }
        ctx.stroke();
      }
    });
    alpha(0.35);
    ctx.lineWidth = Math.max(3, r * 0.07);
    feat((o) => {
      ctx.beginPath();
      ctx.moveTo(cx - r + o, cy + r * 0.1);
      ctx.lineTo(cx - r * 0.35 + o, cy + r * 0.25);
      ctx.lineTo(cx + r * 0.3 + o, cy + r * 0.15);
      ctx.lineTo(cx + r + o, cy + r * 0.05);
      ctx.stroke();
    });
  }
  if (P.type === "dunes") {
    alpha(0.5);
    ctx.fillStyle = P.dark;
    feat((o) => {
      for (let k = 0; k < 5; k++) {
        const y = cy - r * 0.7 + k * r * 0.36;
        ctx.beginPath();
        ctx.moveTo(cx - r * 1.2 + o, y);
        for (let i = 0; i <= 8; i++)
          ctx.quadraticCurveTo(
            cx - r * 1.2 + o + i * r * 0.3 + r * 0.15,
            y - r * 0.1,
            cx - r * 1.2 + o + (i + 1) * r * 0.3,
            y,
          );
        ctx.lineTo(cx + r * 1.5 + o, y + r * 0.18);
        ctx.lineTo(cx - r * 1.2 + o, y + r * 0.18);
        ctx.fill();
      }
    });
  }
}

/** draw one world as its original canvas planet; respects the caller's globalAlpha */
export function drawClassicPlanet(
  ctx: CanvasRenderingContext2D,
  key: WorldKey,
  cx: number,
  cy: number,
  r: number,
  t: number,
) {
  if (r <= 0) return;
  const P = STYLES[key];
  const a = ctx.globalAlpha;
  const lx = cx - r * 0.45,
    ly = cy - r * 0.5;

  moons(ctx, cx, cy, r, P, t, true);
  if (P.atmo) {
    const g = ctx.createRadialGradient(cx, cy, r * 0.95, cx, cy, r * 1.35);
    g.addColorStop(0, P.atmo);
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, r * 1.35, 0, TAU);
    ctx.fill();
  }
  ring(ctx, cx, cy, r, P, Math.PI, TAU);

  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, TAU);
  ctx.clip();
  const base = ctx.createRadialGradient(lx, ly, r * 0.1, cx, cy, r * 1.25);
  base.addColorStop(0, P.light);
  base.addColorStop(0.55, P.base);
  base.addColorStop(1, P.dark);
  ctx.fillStyle = base;
  ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
  surface(ctx, cx, cy, r, P, t, a);
  ctx.globalAlpha = a;
  const sh = ctx.createRadialGradient(
    lx,
    ly,
    r * 0.3,
    cx + r * 0.15,
    cy + r * 0.15,
    r * 1.5,
  );
  sh.addColorStop(0, "rgba(0,0,0,0)");
  sh.addColorStop(0.55, "rgba(0,0,0,.05)");
  sh.addColorStop(1, "rgba(2,3,8,.88)");
  ctx.fillStyle = sh;
  ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
  const rim = ctx.createRadialGradient(cx, cy, r * 0.88, cx, cy, r);
  rim.addColorStop(0, "rgba(255,255,255,0)");
  rim.addColorStop(1, "rgba(255,255,255,.28)");
  ctx.fillStyle = rim;
  ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
  ctx.restore();

  ring(ctx, cx, cy, r, P, 0, Math.PI);
  moons(ctx, cx, cy, r, P, t, false);
  ctx.globalAlpha = a;
}
