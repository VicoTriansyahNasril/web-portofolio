/**
 * OrbitScene — the canvas choreography of the home page:
 *   hero close-up planet → pull back into the solar system → pinned fly-through, one planet per project
 *   → landing on a home planet → descent through the atmosphere into a dusk sky with mountains + city lights.
 *
 * This class wires the pieces together (scene/*): the cinematic scroll controller, the star field, the
 * hero + overview, the fly-through, the landing and the dive. The highlighted planet (hero Earth, the active
 * project) is handed to the 3D stage (stage3d/FocusStage), which the visitor can click and turn; when it
 * cannot draw, the planet is drawn in 2D here. React renders the DOM; this class only reads layout and
 * toggles classes / inline opacity on it.
 * DOM contract: elements inside `root` carrying the data-* attributes queried in `bind()`.
 */
import { clamp, ease, sm, prefersReducedMotion } from "./math";
import { dawnLevel } from "./heroVista";
import { DEFAULT_LIGHT, bodyExtent, type BodyKey } from "./bodies";
import { drawPlanet } from "./planets";
import { layoutFor, type Pos } from "./scene/layout";
import { CinematicScroll } from "./scene/cinematicScroll";
import { Starfield } from "./scene/starfield";
import { SystemScene, type SystemFrame } from "./scene/system";
import { drawNextPreview, workCenter, workPlanet } from "./scene/flyThrough";
import { followScroll } from "./scene/follow";
import { Ground, drawDuskSky, drawHorizon } from "./scene/landing";
import { runDive } from "./scene/dive";
import { NextHint } from "./scene/nextHint";
import { isScrollLocked, unlockAll } from "../stage3d/scrollLock";
import { isControl } from "../stage3d/pointerTargets";
import { FocusStage } from "../stage3d/FocusStage";

/** the hero planet is 3D until this pull-back progress, cross-fading to 2D from HERO_FADE */
const HERO_FADE = 0.12,
  HERO_3D_END = 0.2;
/** part of a project's scroll segment in which its planet holds still beside the panel and can be turned */
const WORK_HOLD: readonly [number, number] = [0.3, 0.65];
/** scroll keys → scene direction */
const KEY_DIR: Record<string, 1 | -1> = {
  ArrowDown: 1,
  PageDown: 1,
  " ": 1,
  ArrowUp: -1,
  PageUp: -1,
};

export interface ScenePlanet {
  key: BodyKey;
  color: string;
  title: string;
}
export interface SceneOptions {
  onOpen: (index: number) => void;
  forcedSy?: number | null;
  /** keep every planet 2D (dev: ?no3d=1) */
  no3d?: boolean;
}

/** where the page is in the choreography, derived from the (eased) scroll position */
interface Progress {
  sy: number;
  /** hero pull-back 0..1 */
  h: number;
  wTop: number;
  /** fly-through progress (may be <0 before and >1 after it) */
  wRaw: number;
  inWork: boolean;
  /** active project and the progress through its segment */
  seg: number;
  loc: number;
  /** landing 0..1, then screens of descent */
  after: number;
  post: number;
  heroOn: boolean;
}

/** what the scene is doing with the planet the visitor clicked to open */
type DivePhase = "idle" | "settling" | "diving";

export class OrbitScene {
  private N: number;
  private cx!: CanvasRenderingContext2D;
  private W = 0;
  private H = 0;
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
  private dive_: DivePhase = "idle";
  private dead = false;
  private stars = new Starfield();
  private ground = new Ground();
  private system: SystemScene;
  private scroll: CinematicScroll;
  private fx: FocusStage;
  private hint: NextHint;
  private off: Array<() => void> = [];
  private dom!: ReturnType<OrbitScene["bind"]>;

  constructor(
    private root: HTMLElement,
    private planets: ScenePlanet[],
    private opts: SceneOptions,
  ) {
    this.N = planets.length;
    this.system = new SystemScene(
      planets,
      layoutFor(planets.map((p) => p.key)),
    );
    this.scroll = new CinematicScroll({
      stops: () => this.stops(),
      zoneEnd: () => this.dom.about.offsetTop,
      seg: () => this.seg(),
      vh: () => this.H,
    });
    this.dom = this.bind();
    this.hint = new NextHint(
      {
        root: this.q("[data-nh]"),
        text: this.q("[data-nh-text]"),
        bar: this.q("[data-nh-bar]"),
        num: this.q("[data-nh-num]"),
      },
      planets.map((p) => p.title),
    );
    this.fx = new FocusStage(
      {
        stage: this.q<HTMLCanvasElement>("[data-stage3d]"),
        front: this.q<HTMLCanvasElement>("[data-front]"),
        button: this.q<HTMLButtonElement>("[data-inspect]"),
        tip: this.q("[data-inspect-tip]"),
        bar: this.q("[data-inspect-bar]"),
        close: this.q<HTMLButtonElement>("[data-inspect-close]"),
      },
      [...new Set(planets.map((p) => p.key))],
      { reduce: this.reduce, disabled: !!opts.no3d },
    );
    this.size();
    this.listen();
    this.sy = opts.forcedSy ?? scrollY;
    this.raf = requestAnimationFrame(this.loop);
  }

  destroy() {
    cancelAnimationFrame(this.raf);
    this.off.forEach((f) => f());
    this.off = [];
    this.dead = true;
    this.fx.destroy();
    unlockAll();
    document.body.style.cursor = "";
  }

  /* ---------------- public API (used by React) ---------------- */

  /** fly to scene i: 0 = hero, 1 = solar system, 2.. = projects, last = landing */
  goIndex(i: number) {
    this.fx.exitInspect();
    const s = this.stops();
    this.scroll.glideTo(s[clamp(i, 0, s.length - 1)]);
  }
  /** jump without animation (e.g. returning from a project page) */
  jumpTo(i: number) {
    const s = this.stops();
    this.setScroll(s[clamp(i, 0, s.length - 1)]);
  }
  /** jump to an absolute scroll position without animation */
  setScroll(y: number) {
    this.fx.exitInspect();
    scrollTo(0, y);
    this.sy = y;
    this.scroll.release();
  }
  next() {
    this.fx.exitInspect();
    this.scroll.go(1);
  }
  /** swap the open handler without rebuilding the scene */
  setOnOpen(fn: SceneOptions["onOpen"]) {
    this.opts = { ...this.opts, onOpen: fn };
  }

  /** planet dive + hyperspace streaks, then hand over to the router */
  dive(i: number) {
    if (this.dive_ !== "idle") return;
    if (this.reduce) {
      this.fx.exitInspect();
      this.opts.onOpen(i);
      return;
    }
    // the dive is drawn in 2D: let a turned 3D planet ease back to its normal pose first, so the handover
    // to the 2D copy on the warp canvas does not jump
    this.dive_ = "settling";
    void this.fx.settle(500).then(() => !this.dead && this.startDive(i));
  }
  private startDive(i: number) {
    this.dive_ = "diving";
    const origin =
      this.curWork?.i === i
        ? this.curWork
        : (this.sysPos.find((o) => o.i === i) ?? {
            x: this.W * 0.32,
            y: this.H * 0.52,
            r: Math.min(this.W, this.H) * 0.2,
          });
    runDive(
      this.q<HTMLCanvasElement>("[data-warp]"),
      this.W,
      this.H,
      origin,
      this.planets[i].key,
      this.t0,
      () => this.opts.onOpen(i),
      () => (this.dive_ = "idle"),
    );
  }

  /* ---------------- setup ---------------- */

  private q<T extends HTMLElement>(sel: string) {
    return this.root.querySelector(sel) as T;
  }
  private qa(sel: string) {
    return [...this.root.querySelectorAll<HTMLElement>(sel)];
  }
  private bind() {
    const cv = this.q<HTMLCanvasElement>("[data-scene]");
    this.cx = cv.getContext("2d")!;
    return {
      cv,
      heroText: this.q("[data-hero-text]"),
      scrollHint: this.q("[data-scroll-hint]") as HTMLElement | null,
      sysline: this.q("[data-sysline]"),
      work: this.q("[data-work]"),
      workhead: this.q("[data-workhead]"),
      prog: this.q("[data-prog]"),
      progs: this.qa("[data-prog-i]"),
      panels: this.qa("[data-panel]"),
      outro: this.q("[data-outro]"),
      syslbl: this.q("[data-syslbl]"),
      about: this.q("[data-zone-end]"),
    };
  }
  private size = () => {
    const D = Math.min(devicePixelRatio || 1, 1.5),
      cv = this.dom.cv;
    this.W = innerWidth;
    this.H = innerHeight;
    cv.width = this.W * D;
    cv.height = this.H * D;
    this.cx.setTransform(D, 0, 0, D, 0, 0);
    this.fx.size(this.W, this.H, D);
  };
  private on<K extends keyof WindowEventMap>(
    type: K,
    fn: (e: WindowEventMap[K]) => void,
    o?: AddEventListenerOptions,
  ) {
    addEventListener(type, fn as EventListener, o);
    this.off.push(() => removeEventListener(type, fn as EventListener, o));
  }

  /* ---------------- input ---------------- */

  private listen() {
    this.on("resize", this.size);
    this.listenPointer();
    this.listenScroll();
  }
  private listenPointer() {
    this.on(
      "pointermove",
      (e) => {
        this.tmx = e.clientX / this.W - 0.5;
        this.tmy = e.clientY / this.H - 0.5;
        this.hover(e);
        this.fx.hover(e);
      },
      { passive: true },
    );
    // touch: pressing the highlighted planet starts turning it at once (no tap-then-swipe)
    this.on("pointerdown", (e) => this.fx.press(e));
    this.on("click", (e) => {
      if (this.fx.click(e)) return; // click on the highlighted planet: turn it
      if (isControl(e.target)) return;
      if (this.hoverSys >= 0) this.dive(this.hoverSys);
      else if (scrollY < this.H * 0.25 && !this.reduce)
        this.system.meteors.spawn(e.clientX + 90, e.clientY - 60, true); // wish on the sky
    });
  }
  /** wheel / touch / keys drive the cinematic scroll; the scroll lock (planet inspection) cancels input itself */
  private listenScroll() {
    const blocked = () => this.dive_ !== "idle" || isScrollLocked();
    /** forward a scroll gesture of dy px to the controller; true when the scene took it */
    const nudge = (e: Event, dy: number) => {
      const dir = Math.sign(dy);
      if (blocked() || !dir || !this.scroll.inZone(dir)) return false;
      e.preventDefault();
      this.scroll.push(dy);
      return true;
    };
    this.on(
      "wheel",
      (e) => {
        const dy = e.deltaY * (e.deltaMode === 1 ? 32 : 1);
        nudge(e, clamp(dy, -240, 240));
      },
      { passive: false },
    );
    let touchY: number | null = null;
    this.on("touchstart", (e) => (touchY = e.touches[0].clientY), {
      passive: true,
    });
    this.on(
      "touchmove",
      (e) => {
        if (touchY == null) return;
        const y = e.touches[0].clientY;
        if (nudge(e, (touchY - y) * 1.6)) touchY = y;
      },
      { passive: false },
    );
    this.on("touchend", () => (touchY = null), { passive: true });
    this.on("keydown", (e) => {
      const dir = KEY_DIR[e.key];
      if (
        !dir ||
        blocked() ||
        (e.target as HTMLElement).closest(
          "input,textarea,select,[contenteditable]",
        ) ||
        !this.scroll.inZone(dir)
      )
        return;
      e.preventDefault();
      this.scroll.go(dir);
    });
  }
  /** overview: hovering a planet highlights its orbit and shows its name */
  private hover(e: PointerEvent) {
    const { H, dom } = this;
    if (scrollY > H * 1.3 || scrollY < H * 0.6) {
      if (this.hoverSys !== -1) {
        this.hoverSys = -1;
        dom.syslbl.classList.remove("on");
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
      dom.syslbl.style.left = o.x + "px";
      dom.syslbl.style.top = o.y - o.r + "px";
      dom.syslbl.textContent = this.planets[h].title;
      dom.syslbl.classList.add("on");
    } else dom.syslbl.classList.remove("on");
  }

  /* ---------------- scene stops ---------------- */

  private seg = () => this.H * 1.2;
  private stops() {
    const wTop = this.dom.work.offsetTop,
      s = [0, this.H * 1.3];
    for (let i = 0; i < this.N; i++) s.push(wTop + (i + 0.5) * this.seg());
    s.push(wTop + this.N * this.seg() + this.H); // landing
    return s;
  }

  /* ---------------- loop ---------------- */

  private loop = (now: number) => {
    const t = Math.max(0, (now - this.t0) / 1000),
      dt = clamp((now - this.lastNow) / 1000, 0, 0.05);
    this.lastNow = now;
    this.scroll.step(dt);
    this.followScroll(dt);
    this.hint.update(this.stops(), this.H, this.scroll);
    this.frame(t, dt);
    this.raf = requestAnimationFrame(this.loop);
  };
  /** rendered scroll follows real scroll with easing + a hard speed cap so jumps animate instead of teleporting */
  private followScroll(dt: number) {
    const fsy = this.opts.forcedSy;
    if (fsy != null) {
      this.sy = fsy;
      return;
    }
    // past the landing (progress().after === 1) the work scene is cleared;
    // never later than the About section itself
    const { wTop, wLen, OUT } = this.workSpan();
    this.sy = followScroll({
      sy: this.sy,
      target: scrollY,
      H: this.H,
      dt,
      boost: this.scroll.ctl.boost,
      snapFrom: Math.min(wTop + wLen + OUT, this.dom.about.offsetTop - 2),
    });
  }

  /** where the work fly-through starts, its length, and the landing after it */
  private workSpan() {
    const { H, N } = this;
    return {
      wTop: this.dom.work.offsetTop,
      wLen: Math.max(N, 1) * H * 1.2,
      OUT: H * 1.4,
    };
  }

  private progress(): Progress {
    const { sy, H, N } = this,
      { wTop, wLen, OUT } = this.workSpan(),
      wRaw = (sy - wTop) / wLen,
      w = clamp(wRaw, 0, 1),
      seg = Math.min(N - 1, Math.floor(w * N));
    return {
      sy,
      h: clamp(sy / (H * 1.3), 0, 1),
      wTop,
      wRaw,
      inWork: N > 0 && wRaw > -0.3 && wRaw < 1.25,
      seg,
      loc: clamp(w * N - seg, 0, 1),
      after: clamp((sy - wTop - wLen) / OUT, 0, 1),
      post: Math.max(0, (sy - wTop - wLen - OUT) / H),
      heroOn: wRaw < 0 || N === 0,
    };
  }

  private frame(t: number, dt: number) {
    const { cx, W, H } = this;
    this.mx += (this.tmx - this.mx) * 0.05;
    this.my += (this.tmy - this.my) * 0.05;
    const p = this.progress();
    cx.clearRect(0, 0, W, H);
    this.fx.beginFront(p.heroOn && p.h < 0.36, W, H); // rover + dawn limb live above the planet
    this.fx.step(dt);
    // night → dawn cycle, only while the hero is on screen
    const dawn =
      this.reduce || (this.N > 0 && p.wRaw >= 0)
        ? 0
        : dawnLevel(t) * (1 - sm(0.05, 0.35, p.h));
    this.backdrop(p, t, dawn);
    if (p.after >= 1) {
      this.clearWork();
      this.fx.clear();
      return;
    }
    // the planet stays put and the page is not gliding: the visitor can stop and turn it
    const settled =
      !this.scroll.ctl.active &&
      Math.abs(scrollY - p.sy) < 2 &&
      this.dive_ === "idle";
    const focused =
      (p.heroOn && this.hero(p, t, dt, dawn, settled)) ||
      (p.inWork && p.wRaw >= 0 && this.flyThrough(p, t, settled));
    if (!p.heroOn) this.sysPos = [];
    if (!(p.inWork && p.wRaw >= 0)) this.clearWork();
    if (!focused) this.fx.clear();
  }

  /** dusk sky, stars, the landing horizon and ground, and the overlays tied to them */
  private backdrop(p: Progress, t: number, dawn: number) {
    const { cx, W, H, N, mx, my, dom } = this;
    const dsc = sm(0.02, 1.1, p.post),
      eF = 1 - sm(0.15, 0.75, p.post);
    drawDuskSky(cx, W, H, dsc);
    // warp streaks between planets and on the approach to the fly-through
    let warp = 0;
    if (p.inWork && p.wRaw >= 0 && p.wRaw < 1)
      warp = 1 - sm(0, 0.22, Math.min(p.loc, 1 - p.loc));
    if (N > 0 && p.wRaw < 0) warp = sm(-0.6, 0, (p.sy - p.wTop) / H) * 0.6;
    if (this.reduce) warp = 0;
    this.stars.draw(cx, W, H, {
      t,
      sy: p.sy,
      mx,
      my,
      after: p.after,
      dsc,
      dawn,
      warp,
      wc: workCenter(W, H),
      drift: ease(p.after) * H * 0.35 + Math.min(p.post, 3) * H * 0.08,
    });
    drawHorizon(cx, W, H, t, mx, p.after, p.post, eF);
    if (dsc > 0) this.ground.draw(cx, W, H, t, mx, dsc);
    dom.outro.style.opacity = String(
      sm(0.22, 0.55, p.after) * (1 - sm(0.08, 0.5, p.post)),
    );
    dom.outro.style.transform = `translateY(${(1 - sm(0.22, 0.6, p.after)) * 36}px)`;
    dom.prog.style.opacity = p.wRaw < 0.995 ? "1" : "0";
  }

  /** hero close-up planet pulling back into the solar system; true = the 3D stage drew the hero planet */
  private hero(
    p: Progress,
    t: number,
    dt: number,
    dawn: number,
    settled: boolean,
  ) {
    const { H, N, dom } = this,
      h = p.h;
    const sf: SystemFrame = {
      W: this.W,
      H,
      VH: H,
      t,
      dt,
      sy: p.sy,
      h,
      wTop: p.wTop,
      mx: this.mx,
      my: this.my,
      dawn,
      reduce: this.reduce,
      hoverSys: this.hoverSys,
    };
    const P = this.system.positions(sf),
      op = P.pos[0];
    let focused = false;
    if (op && h < HERO_3D_END && this.dive_ !== "diving")
      // the close-up planet is 3D; it cross-fades over the full 2D planet before the overview takes over
      focused = this.fx.show(
        {
          body: this.planets[0].key,
          x: op.x,
          y: op.y,
          r: op.r,
          alpha: op.a * (1 - sm(HERO_FADE, HERO_3D_END, h)),
          light: op.l,
          t,
        },
        { label: this.planets[0].title, canInspect: settled && scrollY < 4 },
      );
    this.system.draw(
      this.cx,
      this.fx.front ?? this.cx,
      sf,
      P,
      focused && h < HERO_FADE,
    );
    this.sysPos = P.pos;
    dom.heroText.style.opacity = String(1 - sm(0.05, 0.4, h));
    dom.heroText.style.transform = `translateY(${-h * 60}px)`;
    if (dom.scrollHint)
      dom.scrollHint.style.opacity = String(1 - sm(0, 0.15, h));
    dom.sysline.style.opacity = String(
      N
        ? sm(0.7, 0.92, h) *
            (1 - clamp((p.sy - (p.wTop - H * 0.55)) / (H * 0.4), 0, 1))
        : 0,
    );
    return focused;
  }

  /** pinned fly-through, one planet per project; true = the 3D stage drew the project planet */
  private flyThrough(p: Progress, t: number, settled: boolean) {
    const { cx, W, H, N, dom } = this,
      { seg, loc } = p,
      planet = this.planets[seg];
    dom.workhead.classList.toggle("on", p.wRaw < 1);
    const wp = workPlanet(W, H, this.mx, this.my, loc, bodyExtent(planet.key));
    const focused =
      this.dive_ !== "diving" &&
      this.fx.show(
        { body: planet.key, ...wp, light: DEFAULT_LIGHT, t },
        {
          label: planet.title,
          canInspect: settled && loc > WORK_HOLD[0] && loc < WORK_HOLD[1],
        },
      );
    if (!focused) {
      cx.globalAlpha = wp.alpha;
      drawPlanet(cx, planet.key, wp.x, wp.y, wp.r, t);
      cx.globalAlpha = 1;
    }
    this.curWork = { i: seg, x: wp.x, y: wp.y, r: wp.r };
    if (seg < N - 1)
      drawNextPreview(cx, W, H, this.planets[seg + 1].key, loc, t);
    dom.panels.forEach((pn, i) =>
      pn.classList.toggle("on", i === seg && loc > 0.22 && loc < 0.72),
    );
    dom.progs.forEach((b, i) => b.classList.toggle("on", i === seg));
    return focused;
  }

  private clearWork() {
    this.curWork = null;
    this.dom.workhead.classList.remove("on");
    this.dom.panels.forEach((pn) => pn.classList.remove("on"));
  }
}
