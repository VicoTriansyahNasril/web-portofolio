/**
 * OrbitScene — the canvas choreography of the home page:
 *   hero close-up planet → pull back into the solar system → pinned fly-through, one planet per project
 *   → landing on a home planet → descent through the atmosphere into a dusk sky with mountains + city lights.
 * Plus a speed-limited "cinematic" scroll controller that glides between scenes and holds briefly at the
 * solar-system overview so fast scrolling cannot skip it.
 *
 * React renders the DOM; this class only reads layout and toggles classes / inline opacity on it.
 * DOM contract: elements inside `root` carrying the data-* attributes queried in `bind()`.
 */
import { TAU, clamp, ease, lerp, sm, prefersReducedMotion } from "./math";
import { drawPlanet, drawSun } from "./planets";
import {
  dawnLevel,
  drawDawn,
  drawDawnLimb,
  drawRover,
  SkyMeteors,
} from "./heroVista";
import {
  AsteroidBelt,
  TILT,
  drawComet,
  drawOrbitHalf,
  drawProbe,
  drawTrail,
} from "./orbitDetails";
import {
  DEFAULT_LIGHT,
  SUN_ORDER,
  bodySize,
  type BodyKey,
} from "./realPlanets";

export interface ScenePlanet {
  key: BodyKey;
  color: string;
  title: string;
}
export interface SceneOptions {
  onOpen: (index: number) => void;
  forcedSy?: number | null;
}
interface Layout {
  orbit: number;
  size: number;
  spd: number;
  ph: number;
  moonOf: number;
}
type V3 = readonly [number, number, number];
interface Star {
  x: number;
  y: number;
  z: number;
  r: number;
  p: number;
}
interface Light {
  x: number;
  y: number;
  r: number;
  p: number;
  w: boolean;
}
interface Pos {
  i: number;
  x: number;
  y: number;
  r: number;
  z: number;
  a: number;
  th: number;
  l: V3;
}

const HOLD_MS = 1600; // forced pause at the solar-system overview
const IDLE_MS = 180; // input pause before gliding to the nearest scene

/**
 * orbit radius / size / speed per project body. Orbits follow the real order from the sun (evenly spaced,
 * not to scale), sizes are compressed real proportions, speeds follow Kepler (ω ∝ r^-1.5). The Moon circles Earth.
 */
function layoutFor(keys: BodyKey[]): Layout[] {
  const n = keys.length;
  if (!n) return [];
  const solar = SUN_ORDER.filter((k) => keys.includes(k)),
    m = solar.length;
  const earth = keys.indexOf("earth"),
    big = n <= 3 ? 1.5 : n > 6 ? 0.8 : 1;
  return keys.map((k, i) => {
    const size = 0.068 * bodySize(k) * big;
    if (k === "moon" && earth >= 0)
      return { orbit: 0, size, spd: 0.7, ph: i, moonOf: earth };
    const rank = Math.max(0, solar.indexOf(k)),
      orbit = m <= 1 ? 0.8 : 0.42 + (rank / (m - 1)) * 0.95;
    return {
      orbit,
      size,
      spd: (0.18 / Math.pow(orbit, 1.5)) * 0.9,
      ph: i * 2.39 + rank * 0.7,
      moonOf: -1,
    };
  });
}
const COS_I = Math.sqrt(1 - TILT * TILT);
/** direction towards the sun for a body at orbit angle a, with a little fill from the viewer so near-side planets aren't black */
function sunLight(a: number): V3 {
  const v = [-Math.cos(a), -Math.sin(a) * TILT, -Math.sin(a) * COS_I + 0.6],
    l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
}
const mixLight = (a: V3, b: V3, k: number): V3 => {
  const v = [
      a[0] + (b[0] - a[0]) * k,
      a[1] + (b[1] - a[1]) * k,
      a[2] + (b[2] - a[2]) * k,
    ],
    l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};

export class OrbitScene {
  private root: HTMLElement;
  private planets: ScenePlanet[];
  private opts: SceneOptions;
  private N: number;
  private L: Layout[];
  private cv!: HTMLCanvasElement;
  private cx!: CanvasRenderingContext2D;
  private warpCv!: HTMLCanvasElement;
  private W = 0;
  private H = 0;
  private VH = 0;
  private stars: Star[] = [];
  private lights: Light[] = [];
  private mx = 0;
  private my = 0;
  private tmx = 0;
  private tmy = 0;
  private sy = 0;
  private t0 = performance.now();
  private lastNow = performance.now();
  private raf = 0;
  private reduce = prefersReducedMotion();
  private sysPos: Pos[] = [];
  private hoverSys = -1;
  private curWork: { i: number; x: number; y: number; r: number } | null = null;
  private warping = false;
  private meteors = new SkyMeteors();
  private belt = new AsteroidBelt();
  private ctl = {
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
  private touchY: number | null = null;
  private off: Array<() => void> = [];
  // DOM
  private heroText!: HTMLElement;
  private scrollHint!: HTMLElement | null;
  private sysline!: HTMLElement;
  private work!: HTMLElement;
  private workhead!: HTMLElement;
  private progEl!: HTMLElement;
  private progs: HTMLElement[] = [];
  private panels: HTMLElement[] = [];
  private outro!: HTMLElement;
  private syslbl!: HTMLElement;
  private about!: HTMLElement;
  private nh!: HTMLElement;
  private nhText!: HTMLElement;
  private nhBar!: HTMLElement;
  private nhNum!: HTMLElement;

  constructor(root: HTMLElement, planets: ScenePlanet[], opts: SceneOptions) {
    this.root = root;
    this.planets = planets;
    this.opts = opts;
    this.N = planets.length;
    this.L = layoutFor(planets.map((p) => p.key));
    this.bind();
    for (let i = 0; i < 260; i++)
      this.stars.push({
        x: Math.random(),
        y: Math.random(),
        z: 0.2 + Math.random() * 0.8,
        r: Math.random() < 0.06 ? 1.8 : 0.5 + Math.random() * 0.9,
        p: Math.random() * TAU,
      });
    for (let i = 0; i < 340; i++)
      this.lights.push({
        x: Math.random(),
        y: Math.pow(Math.random(), 0.7),
        r: Math.random() < 0.12 ? 1.5 : 0.5 + Math.random() * 0.7,
        p: Math.random() * TAU,
        w: Math.random() < 0.25,
      });
    this.size();
    this.listen();
    this.sy = opts.forcedSy ?? scrollY;
    this.raf = requestAnimationFrame(this.loop);
  }

  destroy() {
    cancelAnimationFrame(this.raf);
    this.off.forEach((f) => f());
    this.off = [];
    document.body.style.cursor = "";
  }

  /* ---------------- public API (used by React) ---------------- */

  /** fly to scene i: 0 = hero, 1 = solar system, 2.. = projects, last = landing */
  goIndex(i: number) {
    this.engage();
    const s = this.stops();
    const target = s[clamp(i, 0, s.length - 1)];
    this.ctl.target = target;
    this.ctl.dir = Math.sign(target - this.ctl.cur) || 1;
    this.ctl.snapped = true;
    this.ctl.boost = Math.abs(target - this.ctl.cur) / 1.8; // long jumps may go faster, still continuous
    this.ctl.lastInput = performance.now();
  }
  /** jump without animation (e.g. returning from a project page) */
  jumpTo(i: number) {
    const s = this.stops();
    const y = s[clamp(i, 0, s.length - 1)];
    scrollTo(0, y);
    this.sy = y;
    this.ctl.active = false;
  }
  /** jump to an absolute scroll position without animation */
  setScroll(y: number) {
    scrollTo(0, y);
    this.sy = y;
    this.ctl.active = false;
  }
  next() {
    this.go(1);
  }
  /** swap the open handler without rebuilding the scene */
  setOnOpen(fn: SceneOptions["onOpen"]) {
    this.opts = { ...this.opts, onOpen: fn };
  }

  /** planet dive + hyperspace streaks, then hand over to the router */
  dive(i: number) {
    if (this.warping) return;
    if (this.reduce) {
      this.opts.onOpen(i);
      return;
    }
    const origin =
      this.curWork && this.curWork.i === i
        ? this.curWork
        : (this.sysPos.find((o) => o.i === i) ?? {
            x: this.W * 0.32,
            y: this.H * 0.52,
            r: Math.min(this.W, this.H) * 0.2,
          });
    this.warping = true;
    const c = this.warpCv,
      d = Math.min(devicePixelRatio || 1, 2);
    c.width = this.W * d;
    c.height = this.H * d;
    const x = c.getContext("2d")!;
    x.setTransform(d, 0, 0, d, 0, 0);
    c.classList.add("on");
    const streaks = Array.from({ length: 220 }, () => ({
      a: Math.random() * TAU,
      d: Math.random(),
      s: 0.5 + Math.random() * 1.5,
    }));
    const start = performance.now(),
      DUR = 950,
      key = this.planets[i].key;
    const step = (now: number) => {
      const k = clamp((now - start) / DUR, 0, 1),
        e = k * k;
      x.clearRect(0, 0, this.W, this.H);
      x.fillStyle = `rgba(7,8,15,${Math.min(1, k * 1.6)})`;
      x.fillRect(0, 0, this.W, this.H);
      for (const s of streaks) {
        const r0 = s.d * Math.hypot(this.W, this.H) * 0.6 * (0.2 + e * 1.4),
          len = e * 220 * s.s;
        const px = origin.x + Math.cos(s.a) * r0,
          py = origin.y + Math.sin(s.a) * r0;
        x.strokeStyle = `rgba(236,232,223,${0.15 + 0.6 * e})`;
        x.lineWidth = s.s;
        x.beginPath();
        x.moveTo(px, py);
        x.lineTo(px + Math.cos(s.a) * len, py + Math.sin(s.a) * len);
        x.stroke();
      }
      drawPlanet(
        x,
        key,
        lerp(origin.x, this.W / 2, ease(k)),
        lerp(origin.y, this.H / 2, ease(k)),
        origin.r * (1 + e * 6),
        (now - this.t0) / 1000,
      );
      if (k > 0.75) {
        x.fillStyle = `rgba(7,8,15,${(k - 0.75) / 0.25})`;
        x.fillRect(0, 0, this.W, this.H);
      }
      if (k < 1) requestAnimationFrame(step);
      else {
        this.opts.onOpen(i);
        setTimeout(() => {
          c.classList.remove("on");
          x.clearRect(0, 0, this.W, this.H);
          this.warping = false;
        }, 400);
      }
    };
    requestAnimationFrame(step);
  }

  /* ---------------- setup ---------------- */

  private q<T extends HTMLElement>(sel: string) {
    return this.root.querySelector(sel) as T;
  }
  private bind() {
    this.cv = this.q<HTMLCanvasElement>("[data-scene]");
    this.cx = this.cv.getContext("2d")!;
    this.warpCv = this.q<HTMLCanvasElement>("[data-warp]");
    this.heroText = this.q("[data-hero-text]");
    this.scrollHint = this.q("[data-scroll-hint]");
    this.sysline = this.q("[data-sysline]");
    this.work = this.q("[data-work]");
    this.workhead = this.q("[data-workhead]");
    this.progEl = this.q("[data-prog]");
    this.progs = [...this.root.querySelectorAll<HTMLElement>("[data-prog-i]")];
    this.panels = [...this.root.querySelectorAll<HTMLElement>("[data-panel]")];
    this.outro = this.q("[data-outro]");
    this.syslbl = this.q("[data-syslbl]");
    this.about = this.q("[data-zone-end]");
    this.nh = this.q("[data-nh]");
    this.nhText = this.q("[data-nh-text]");
    this.nhBar = this.q("[data-nh-bar]");
    this.nhNum = this.q("[data-nh-num]");
  }
  private size = () => {
    const D = Math.min(devicePixelRatio || 1, 1.5);
    this.W = innerWidth;
    this.H = this.VH = innerHeight;
    this.cv.width = this.W * D;
    this.cv.height = this.H * D;
    this.cx.setTransform(D, 0, 0, D, 0, 0);
  };
  private on<K extends keyof WindowEventMap>(
    type: K,
    fn: (e: WindowEventMap[K]) => void,
    o?: AddEventListenerOptions,
  ) {
    addEventListener(type, fn as EventListener, o);
    this.off.push(() => removeEventListener(type, fn as EventListener, o));
  }
  private listen() {
    this.on("resize", this.size);
    this.on(
      "pointermove",
      (e) => {
        this.tmx = e.clientX / this.W - 0.5;
        this.tmy = e.clientY / this.H - 0.5;
        this.hover(e);
      },
      { passive: true },
    );
    this.on("click", (e) => {
      if ((e.target as HTMLElement).closest("a,button")) return;
      if (this.hoverSys >= 0) this.dive(this.hoverSys);
      else if (scrollY < this.VH * 0.25 && !this.reduce)
        this.meteors.spawn(e.clientX + 90, e.clientY - 60, true); // wish on the sky
    });
    const blocked = () =>
      this.warping || document.body.dataset.ascLocked === "1";
    this.on(
      "wheel",
      (e) => {
        if (blocked()) return;
        const dy = e.deltaY * (e.deltaMode === 1 ? 32 : 1),
          dir = Math.sign(dy);
        if (!dir || !this.inZone(dir)) return;
        e.preventDefault();
        this.push(clamp(dy, -240, 240));
      },
      { passive: false },
    );
    this.on(
      "touchstart",
      (e) => {
        this.touchY = e.touches[0].clientY;
      },
      { passive: true },
    );
    this.on(
      "touchmove",
      (e) => {
        if (this.touchY == null || blocked()) return;
        const y = e.touches[0].clientY,
          dy = (this.touchY - y) * 1.6,
          dir = Math.sign(dy);
        if (!dir || !this.inZone(dir)) return;
        e.preventDefault();
        this.touchY = y;
        this.push(dy);
      },
      { passive: false },
    );
    this.on(
      "touchend",
      () => {
        this.touchY = null;
      },
      { passive: true },
    );
    this.on("keydown", (e) => {
      if (
        blocked() ||
        (e.target as HTMLElement).closest(
          "input,textarea,select,[contenteditable]",
        )
      )
        return;
      const dir = ["ArrowDown", "PageDown", " "].includes(e.key)
        ? 1
        : ["ArrowUp", "PageUp"].includes(e.key)
          ? -1
          : 0;
      if (!dir || !this.inZone(dir)) return;
      e.preventDefault();
      this.go(dir);
    });
  }

  /* ---------------- scroll controller ---------------- */

  private seg = () => this.VH * 1.2;
  private stops() {
    const wTop = this.work.offsetTop,
      s = [0, this.VH * 1.3];
    for (let i = 0; i < this.N; i++) s.push(wTop + (i + 0.5) * this.seg());
    s.push(wTop + this.N * this.seg() + this.VH); // landing
    return s;
  }
  private zoneEnd = () => this.about.offsetTop;
  private inZone(dir: number) {
    const z = this.zoneEnd();
    if (scrollY < z - 4) return true;
    return dir < 0 && scrollY <= z + 4;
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
  private push(delta: number) {
    this.engage();
    const c = this.ctl;
    if (delta > 0 && performance.now() < c.holdUntil) {
      c.lastInput = performance.now();
      return;
    } // swallow forward input while holding
    const z = this.zoneEnd(),
      lead = this.seg() * 0.9;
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
  private snapTarget() {
    const s = this.stops(),
      z = this.zoneEnd(),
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
  private go(dir: number) {
    this.engage();
    const s = this.stops(),
      z = this.zoneEnd(),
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
  private ctlStep(dt: number) {
    const c = this.ctl;
    if (!c.active) return;
    if (Math.abs(scrollY - c.set) > 3) {
      c.active = false;
      return;
    } // user grabbed the scrollbar: hand back
    if (!c.snapped && performance.now() - c.lastInput > IDLE_MS)
      this.snapTarget();
    const maxV = Math.max(this.VH * 1.1, c.boost),
      acc = Math.max(this.VH * 3.2, c.boost * 2.2);
    const d = c.target - c.cur,
      want = clamp(d * 4.2, -maxV, maxV);
    c.v += clamp(want - c.v, -acc * dt, acc * dt);
    c.cur += c.v * dt;
    // passing the overview while scrolling forward: stop there and hold
    if (c.v > 0 && !c.boost) {
      const s = this.stops()[1],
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
  private labels() {
    return [
      "Pembuka",
      "Tata surya",
      ...this.planets.map((p) => p.title),
      "Pendaratan",
    ];
  }
  private updateHint() {
    const st = this.stops();
    const on =
      scrollY > this.VH * 0.2 && scrollY < st[st.length - 1] + this.VH * 0.15;
    this.nh.classList.toggle("on", on);
    if (!on) return;
    let i = 0,
      bd = Infinity;
    st.forEach((v, k) => {
      const d = Math.abs(v - scrollY);
      if (d < bd) {
        bd = d;
        i = k;
      }
    });
    this.nh.classList.toggle(
      "busy",
      this.ctl.active && Math.abs(this.ctl.v) > 20,
    );
    const hl = this.ctl.holdUntil - performance.now();
    this.nh.classList.toggle("hold", hl > 0);
    this.nh.style.setProperty("--hold", String(hl > 0 ? 1 - hl / HOLD_MS : 0));
    this.nhNum.textContent = `${String(i + 1).padStart(2, "0")} / ${String(st.length).padStart(2, "0")}`;
    this.nhBar.style.setProperty("--w", ((i + 1) / st.length) * 100 + "%");
    const L = this.labels();
    this.nhText.textContent =
      i < st.length - 1
        ? "BERIKUTNYA · " + L[i + 1].toUpperCase()
        : "LANJUT KE TENTANG SAYA";
  }

  /* ---------------- loop ---------------- */

  private loop = (now: number) => {
    const t = Math.max(0, (now - this.t0) / 1000),
      dt = clamp((now - this.lastNow) / 1000, 0, 0.05);
    this.lastNow = now;
    this.ctlStep(dt);
    // rendered scroll follows real scroll with easing + a hard speed cap so jumps animate instead of teleporting
    const fsy = this.opts.forcedSy;
    if (fsy != null) this.sy = fsy;
    else if (
      scrollY >= this.zoneEnd() - 2 &&
      Math.abs(scrollY - this.sy) > this.VH * 1.2
    )
      this.sy = scrollY;
    else {
      const d = scrollY - this.sy,
        maxV = Math.max(this.VH * 1.6, this.ctl.boost * 1.2) * dt;
      this.sy += clamp(d * Math.min(1, dt * 10), -maxV, maxV);
      if (Math.abs(scrollY - this.sy) < 0.5) this.sy = scrollY;
    }
    this.updateHint();
    this.frame(t, this.sy, dt);
    this.raf = requestAnimationFrame(this.loop);
  };

  private hover(e: PointerEvent) {
    const { VH } = this;
    if (scrollY > VH * 1.3 || scrollY < VH * 0.6) {
      if (this.hoverSys !== -1) {
        this.hoverSys = -1;
        this.syslbl.classList.remove("on");
        document.body.style.cursor = "";
      }
      return;
    }
    let h = -1,
      bd = Infinity;
    this.sysPos.forEach((o) => {
      if (o.i === 0 && o.r > Math.min(this.W, this.H) * 0.2) return;
      const d = Math.hypot(o.x - e.clientX, o.y - e.clientY);
      if (d < o.r * 1.4 && d < bd) {
        bd = d;
        h = o.i;
      }
    });
    this.hoverSys = h;
    document.body.style.cursor = h >= 0 ? "pointer" : "";
    if (h >= 0) {
      const o = this.sysPos.find((q) => q.i === h)!;
      this.syslbl.style.left = o.x + "px";
      this.syslbl.style.top = o.y - o.r + "px";
      this.syslbl.textContent = this.planets[h].title;
      this.syslbl.classList.add("on");
    } else this.syslbl.classList.remove("on");
  }

  private ridge(x: number, base: number, amp: number, f: number, ph: number) {
    const pk = (v: number) => 1 - Math.abs(Math.sin(v));
    return (
      base -
      amp *
        (0.55 * pk(x * f + ph) +
          0.28 * pk(x * f * 2.3 + ph * 1.7) +
          0.1 * pk(x * f * 5.9 + ph * 0.3) +
          0.07 * Math.sin(x * f * 13 + ph))
    );
  }
  /** mountains + city lights rising after the landing */
  private ground(t: number, d: number) {
    const { cx, W, H } = this;
    const lift = (1 - ease(d)) * H * 0.3,
      px = this.mx * 30;
    const back = (x: number) =>
      this.ridge(x, H * 0.8 + lift, H * 0.2, 0.0042, 1.3);
    const front = (x: number) =>
      this.ridge(x, H * 0.9 + lift, H * 0.13, 0.0068, 4.2);
    cx.globalAlpha = Math.min(1, d * 2.5);
    cx.beginPath();
    cx.moveTo(0, H);
    for (let x = 0; x <= W; x += 8) cx.lineTo(x, back(x + px * 0.4));
    cx.lineTo(W, H);
    cx.closePath();
    const bg = cx.createLinearGradient(0, H * 0.6, 0, H);
    bg.addColorStop(0, "#1a2140");
    bg.addColorStop(1, "#0c1024");
    cx.fillStyle = bg;
    cx.fill();
    cx.strokeStyle = "rgba(232,170,120,.18)";
    cx.lineWidth = 1;
    cx.beginPath();
    for (let x = 0; x <= W; x += 8) {
      const y = back(x + px * 0.4);
      if (x) cx.lineTo(x, y);
      else cx.moveTo(x, y);
    }
    cx.stroke();
    cx.beginPath();
    cx.moveTo(0, H);
    for (let x = 0; x <= W; x += 8) cx.lineTo(x, front(x + px));
    cx.lineTo(W, H);
    cx.closePath();
    cx.fillStyle = "#070a15";
    cx.fill();
    const cg = cx.createLinearGradient(0, H * 0.82, 0, H);
    cg.addColorStop(0, "rgba(233,163,95,0)");
    cg.addColorStop(1, `rgba(233,163,95,${0.1 * d})`);
    cx.fillStyle = cg;
    cx.fillRect(0, H * 0.82, W, H * 0.18);
    for (const L of this.lights) {
      const x = L.x * W,
        top = front(x + px) + 6;
      if (top >= H) continue;
      const y = top + L.y * (H - top);
      cx.globalAlpha =
        d *
        (0.62 + 0.33 * Math.sin(t * (L.w ? 2.4 : 0.7) + L.p)) *
        clamp((y - top) / 30, 0, 1);
      cx.fillStyle = L.w ? "#f6d79a" : "#e9a35f";
      cx.beginPath();
      cx.arc(x, y, L.r, 0, TAU);
      cx.fill();
    }
    cx.globalAlpha = 1;
  }

  private frame(t: number, sy: number, dt: number) {
    const { cx, W, H, VH, N, L } = this;
    this.mx += (this.tmx - this.mx) * 0.05;
    this.my += (this.tmy - this.my) * 0.05;
    const mx = this.mx,
      my = this.my;
    const h = clamp(sy / (VH * 1.3), 0, 1); // hero progress (pull back)
    const wTop = this.work.offsetTop,
      wLen = Math.max(N, 1) * VH * 1.2;
    const wRaw = (sy - wTop) / wLen,
      inWork = N > 0 && wRaw > -0.3 && wRaw < 1.25;
    const w = clamp(wRaw, 0, 1),
      seg = Math.min(N - 1, Math.floor(w * N)),
      loc = clamp(w * N - seg, 0, 1);
    const OUT = VH * 1.4;
    const after = clamp((sy - wTop - wLen) / OUT, 0, 1);
    const post = Math.max(0, (sy - wTop - wLen - OUT) / VH);
    cx.clearRect(0, 0, W, H);
    // night → dawn cycle, only while the hero is on screen
    const dawn =
      this.reduce || (N > 0 && wRaw >= 0)
        ? 0
        : dawnLevel(t) * (1 - sm(0.05, 0.35, h));

    // descent: dusk sky after the landing
    const dsc = sm(0.02, 1.1, post),
      eF = 1 - sm(0.15, 0.75, post);
    if (dsc > 0) {
      cx.globalAlpha = dsc;
      const sk = cx.createLinearGradient(0, 0, 0, H);
      sk.addColorStop(0, "#070b1b");
      sk.addColorStop(0.5, "#0f1a36");
      sk.addColorStop(0.82, "#1c2748");
      sk.addColorStop(1, "#3a2b3e");
      cx.fillStyle = sk;
      cx.fillRect(0, 0, W, H);
      const hg = cx.createRadialGradient(
        W * 0.5,
        H * 1.08,
        0,
        W * 0.5,
        H * 1.08,
        W * 0.62,
      );
      hg.addColorStop(0, "rgba(232,150,90,.42)");
      hg.addColorStop(0.5, "rgba(201,119,79,.12)");
      hg.addColorStop(1, "rgba(201,119,79,0)");
      cx.fillStyle = hg;
      cx.fillRect(0, 0, W, H);
      cx.globalAlpha = 1;
    }

    // stars: parallax, warp streaks between planets, drift during landing
    let warp = 0;
    if (inWork && wRaw >= 0 && wRaw < 1)
      warp = 1 - sm(0, 0.22, Math.min(loc, 1 - loc));
    if (N > 0 && wRaw < 0) warp = sm(-0.6, 0, (sy - wTop) / VH) * 0.6;
    if (this.reduce) warp = 0;
    const wc = [W * 0.32, H * 0.52],
      drift = ease(after) * H * 0.35 + Math.min(post, 3) * H * 0.08;
    cx.fillStyle = "#ece8df";
    for (const s of this.stars) {
      const bx = (((s.x * W - mx * 40 * s.z - sy * 0.03 * s.z) % W) + W) % W,
        by = (((s.y * H - my * 30 * s.z - drift * s.z) % H) + H) % H;
      cx.globalAlpha =
        (0.35 + 0.5 * Math.sin(t * 1.1 + s.p)) *
        (1 - after * 0.45) *
        (1 - dsc * (s.z > 0.6 ? 0.55 : 0.9)) *
        (1 - dawn * 0.6);
      if (warp > 0.02) {
        const dx = bx - wc[0],
          dy = by - wc[1],
          len = warp * s.z * 60,
          n = Math.hypot(dx, dy) || 1;
        cx.strokeStyle = `rgba(236,232,223,${0.5 * warp})`;
        cx.lineWidth = s.r;
        cx.beginPath();
        cx.moveTo(bx, by);
        cx.lineTo(bx + (dx / n) * len, by + (dy / n) * len);
        cx.stroke();
      }
      cx.beginPath();
      cx.arc(bx, by, s.r, 0, TAU);
      cx.fill();
    }
    cx.globalAlpha = 1;

    // landing: home planet horizon with a sunrise on its limb
    if (after > 0) {
      const ha = after * (1 - sm(0.3, 2.2, post) * 0.82) * eF;
      const rise =
        ease(after) * H * 0.44 - ease(clamp(post / 2.2, 0, 1)) * H * 0.3;
      const R = Math.max(W, H) * 1.35,
        hx = W * 0.5 + mx * 25,
        hy = H + R - rise,
        top = hy - R;
      const sunx = W * 0.2 + mx * 12,
        suny = top + 4;
      const sg = cx.createRadialGradient(sunx, suny, 0, sunx, suny, W * 0.55);
      sg.addColorStop(0, `rgba(255,228,184,${0.6 * ha})`);
      sg.addColorStop(0.22, `rgba(224,164,88,${0.26 * ha})`);
      sg.addColorStop(1, "rgba(224,164,88,0)");
      cx.fillStyle = sg;
      cx.fillRect(0, 0, W, H);
      const ag = cx.createRadialGradient(hx, hy, R * 0.99, hx, hy, R * 1.07);
      ag.addColorStop(0, `rgba(160,200,250,${0.85 * ha})`);
      ag.addColorStop(0.3, `rgba(110,160,235,${0.32 * ha})`);
      ag.addColorStop(1, "rgba(110,160,235,0)");
      cx.fillStyle = ag;
      cx.beginPath();
      cx.arc(hx, hy, R * 1.07, 0, TAU);
      cx.fill();
      cx.save();
      cx.beginPath();
      cx.arc(hx, hy, R, 0, TAU);
      cx.clip();
      cx.globalAlpha = Math.min(1, after * 1.6) * eF;
      const g2 = cx.createLinearGradient(0, top, 0, top + H * 0.6);
      g2.addColorStop(0, "#6a97d4");
      g2.addColorStop(0.07, "#2d5594");
      g2.addColorStop(0.4, "#132544");
      g2.addColorStop(1, "#080c18");
      cx.fillStyle = g2;
      cx.fillRect(0, top, W, H * 1.3);
      const offX = (t * 9) % (W * 1.4),
        base0 = cx.globalAlpha;
      (
        [
          [0.08, 0.045, 0.3, 0.022],
          [0.52, 0.075, 0.38, 0.034],
          [0.93, 0.035, 0.24, 0.018],
          [0.3, 0.15, 0.34, 0.05],
          [0.75, 0.2, 0.28, 0.06],
        ] as const
      ).forEach(([u, v, a, b]) => {
        const ex = ((u * W * 1.4 + offX) % (W * 1.4)) - W * 0.2,
          ey = top + v * H,
          rx = a * W * 0.5,
          ry = b * H * 1.4;
        cx.save();
        cx.translate(ex, ey);
        cx.scale(1, ry / rx);
        const g = cx.createRadialGradient(0, 0, 0, 0, 0, rx);
        g.addColorStop(0, "rgba(92,128,96,.55)");
        g.addColorStop(0.55, "rgba(80,115,88,.3)");
        g.addColorStop(1, "rgba(70,100,80,0)");
        cx.globalAlpha = base0 * clamp(v * 6, 0.35, 1);
        cx.fillStyle = g;
        cx.beginPath();
        cx.arc(0, 0, rx, 0, TAU);
        cx.fill();
        cx.restore();
      });
      (
        [
          [0.2, 0.028, 0.26],
          [0.68, 0.06, 0.3],
          [0.45, 0.11, 0.22],
          [0.05, 0.13, 0.18],
        ] as const
      ).forEach(([u, v, a]) => {
        const ex = ((u * W * 1.4 + offX * 1.3) % (W * 1.4)) - W * 0.2,
          ey = top + v * H,
          rx = a * W * 0.5;
        cx.save();
        cx.translate(ex, ey);
        cx.scale(1, 0.022);
        const g = cx.createRadialGradient(0, 0, 0, 0, 0, rx);
        g.addColorStop(0, "rgba(255,255,255,.5)");
        g.addColorStop(1, "rgba(255,255,255,0)");
        cx.globalAlpha = base0;
        cx.fillStyle = g;
        cx.beginPath();
        cx.arc(0, 0, rx, 0, TAU);
        cx.fill();
        cx.restore();
      });
      cx.globalAlpha = base0;
      const ns = cx.createLinearGradient(0, 0, W, 0);
      ns.addColorStop(0, "rgba(8,12,24,0)");
      ns.addColorStop(0.55, "rgba(8,12,24,.15)");
      ns.addColorStop(1, "rgba(8,12,24,.6)");
      cx.fillStyle = ns;
      cx.fillRect(0, top, W, H * 1.3);
      cx.restore();
      cx.globalAlpha = 1;
      const lg = cx.createLinearGradient(0, 0, W, 0);
      lg.addColorStop(0, `rgba(255,214,160,${0.95 * ha})`);
      lg.addColorStop(0.5, `rgba(205,228,255,${0.7 * ha})`);
      lg.addColorStop(1, `rgba(150,190,250,${0.3 * ha})`);
      cx.strokeStyle = lg;
      cx.lineWidth = 2;
      cx.beginPath();
      cx.arc(hx, hy, R, Math.PI * 1.02, Math.PI * 1.98);
      cx.stroke();
    }
    if (dsc > 0) this.ground(t, dsc);
    this.outro.style.opacity = String(
      sm(0.22, 0.55, after) * (1 - sm(0.08, 0.5, post)),
    );
    this.outro.style.transform = `translateY(${(1 - sm(0.22, 0.6, after)) * 36}px)`;
    this.progEl.style.opacity = wRaw < 0.995 ? "1" : "0";
    if (after >= 1) {
      this.clearWork();
      return;
    }

    // hero close-up planet pulling back into the solar system
    if (wRaw < 0 || N === 0) {
      const e = ease(h),
        sysc = [W * 0.5 + mx * 20, H * 0.5 + my * 14],
        base = Math.min(W, H) * 0.4;
      // the overview fades out over the last 0.8 screen before the fly-through (pixel based, independent of project count)
      const leave = N ? clamp((sy - wTop) / (VH * 0.8) + 1, 0, 1) : 0;
      const sysA = sm(0.45, 0.9, h) * (1 - leave);
      const sunR = Math.min(W, H) * 0.05,
        live = this.reduce ? 0 : 1;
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
          r: orr * (this.hoverSys === i ? 1.2 : 1),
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
            (this.hoverSys === i ? 1.2 : 1),
          z: host.z + Math.sin(a) * 0.05,
          a: fi * (1 - leave),
          th: host.th,
          l: host.l,
        };
      });
      this.sysPos = pos;
      const op = this.sysPos[0];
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
      this.meteors.step(cx, W, H, dt, this.reduce ? 0 : 1 - sm(0.05, 0.35, h));
      if (h < 0.6 && this.sysPos[0]) {
        const o = this.sysPos[0];
        const fg = cx.createRadialGradient(
          o.x - o.r * 0.55,
          o.y - o.r * 0.75,
          0,
          o.x - o.r * 0.55,
          o.y - o.r * 0.75,
          o.r * 0.9,
        );
        fg.addColorStop(0, `rgba(255,235,200,${0.35 * (1 - h / 0.6)})`);
        fg.addColorStop(1, "rgba(255,235,200,0)");
        cx.fillStyle = fg;
        cx.fillRect(0, 0, W, H);
      }
      // back layer: far halves of the orbits, the outer belt, planets behind the sun
      const orbitCol = (i: number) =>
        this.hoverSys === i ? this.planets[i].color : undefined;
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
      const order = this.sysPos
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
        cx.globalAlpha = o.a * depth;
        drawPlanet(cx, this.planets[o.i].key, o.x, o.y, o.r, t, o.l);
        cx.globalAlpha = 1;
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
      const o0 = this.sysPos[0];
      if (o0 && dawn > 0)
        drawDawnLimb(
          cx,
          o0.x,
          o0.y,
          o0.r,
          dawn,
          -Math.PI / 2 + (W < 700 ? 0.75 : 0.5),
        );
      if (o0 && h < 0.3)
        drawRover(
          cx,
          o0.x,
          o0.y,
          o0.r,
          -Math.PI / 2 + (W < 700 ? 0.3 : 0.12),
          o0.r * 0.2,
          -1,
          t,
          1 - sm(0.02, 0.25, h),
        );
      this.heroText.style.opacity = String(1 - sm(0.05, 0.4, h));
      this.heroText.style.transform = `translateY(${-h * 60}px)`;
      if (this.scrollHint)
        this.scrollHint.style.opacity = String(1 - sm(0, 0.15, h));
      this.sysline.style.opacity = String(
        N
          ? sm(0.7, 0.92, h) *
              (1 - clamp((sy - (wTop - VH * 0.55)) / (VH * 0.4), 0, 1))
          : 0,
      );
    } else this.sysPos = [];

    // pinned fly-through, one planet per project
    if (inWork && wRaw >= 0) {
      this.workhead.classList.toggle("on", wRaw < 1);
      const p = this.planets[seg],
        cxp = W * 0.32 + mx * 18,
        cyp = H * 0.52 + my * 12,
        R = Math.min(W, H) * 0.26;
      const ap = sm(0, 0.3, loc),
        ex = sm(0.72, 1, loc);
      const x = lerp(W * 1.15, cxp, ease(ap)) + -W * 0.9 * ease(ex) * ex,
        y = lerp(H * 0.3, cyp, ease(ap)) + H * 0.15 * ex;
      const r = lerp(R * 0.12, R, ease(ap)) * (1 + ex * 0.9);
      cx.globalAlpha = clamp(1 - ex * 1.1, 0, 1);
      drawPlanet(cx, p.key, x, y, r, t);
      cx.globalAlpha = 1;
      this.curWork = { i: seg, x, y, r };
      if (seg < N - 1 && loc > 0.6) {
        const k = sm(0.6, 1, loc);
        cx.globalAlpha = k * 0.9;
        drawPlanet(
          cx,
          this.planets[seg + 1].key,
          lerp(W * 1.2, W * 1.15, k),
          H * 0.3,
          R * 0.12 * k,
          t,
        );
        cx.globalAlpha = 1;
      }
      this.panels.forEach((pn, i) =>
        pn.classList.toggle("on", i === seg && loc > 0.22 && loc < 0.72),
      );
      this.progs.forEach((b, i) => b.classList.toggle("on", i === seg));
    } else this.clearWork();
  }
  private clearWork() {
    this.curWork = null;
    this.workhead.classList.remove("on");
    this.panels.forEach((pn) => pn.classList.remove("on"));
  }
}
