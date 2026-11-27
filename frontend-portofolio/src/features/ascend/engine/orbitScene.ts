/**
 * OrbitScene — the canvas choreography of the home page:
 *   hero close-up planet → pull back into the solar system → pinned fly-through, one planet per project
 *   → landing on a home planet → descent through the atmosphere into a dusk sky with mountains + city lights.
 *
 * This class wires the pieces together (scene/*): the cinematic scroll controller, the star field, the
 * hero + overview, the fly-through, the landing and the dive. React renders the DOM; this class only reads
 * layout and toggles classes / inline opacity on it.
 * DOM contract: elements inside `root` carrying the data-* attributes queried in `bind()`.
 */
import { clamp, ease, sm, prefersReducedMotion } from "./math";
import { dawnLevel } from "./heroVista";
import type { BodyKey } from "./bodies";
import { drawPlanet } from "./planets";
import { layoutFor, type Layout, type Pos } from "./scene/layout";
import { CinematicScroll, HOLD_MS } from "./scene/cinematicScroll";
import { Starfield } from "./scene/starfield";
import { SystemScene } from "./scene/system";
import { drawNextPreview, workPlanet } from "./scene/flyThrough";
import { Ground, drawDuskSky, drawHorizon } from "./scene/landing";
import { runDive } from "./scene/dive";
import { isScrollLocked } from "../stage3d/scrollLock";

export interface ScenePlanet {
  key: BodyKey;
  color: string;
  title: string;
}
export interface SceneOptions {
  onOpen: (index: number) => void;
  forcedSy?: number | null;
}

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
  private stars = new Starfield();
  private ground = new Ground();
  private system: SystemScene;
  private scroll: CinematicScroll;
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
    this.system = new SystemScene(planets, this.L);
    this.scroll = new CinematicScroll({
      stops: () => this.stops(),
      zoneEnd: () => this.zoneEnd(),
      seg: () => this.seg(),
      vh: () => this.VH,
    });
    this.bind();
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
    scrollTo(0, y);
    this.sy = y;
    this.scroll.release();
  }
  next() {
    this.scroll.go(1);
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
    runDive(
      this.warpCv,
      this.W,
      this.H,
      origin,
      this.planets[i].key,
      this.t0,
      () => this.opts.onOpen(i),
      () => (this.warping = false),
    );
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
        this.system.meteors.spawn(e.clientX + 90, e.clientY - 60, true); // wish on the sky
    });
    // while a planet is inspected the scroll lock cancels the input itself; the scene just ignores it
    const blocked = () => this.warping || isScrollLocked();
    this.on(
      "wheel",
      (e) => {
        if (blocked()) return;
        const dy = e.deltaY * (e.deltaMode === 1 ? 32 : 1),
          dir = Math.sign(dy);
        if (!dir || !this.scroll.inZone(dir)) return;
        e.preventDefault();
        this.scroll.push(clamp(dy, -240, 240));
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
        if (!dir || !this.scroll.inZone(dir)) return;
        e.preventDefault();
        this.touchY = y;
        this.scroll.push(dy);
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
      if (!dir || !this.scroll.inZone(dir)) return;
      e.preventDefault();
      this.scroll.go(dir);
    });
  }

  /* ---------------- scene stops + next-scene hint ---------------- */

  private seg = () => this.VH * 1.2;
  private stops() {
    const wTop = this.work.offsetTop,
      s = [0, this.VH * 1.3];
    for (let i = 0; i < this.N; i++) s.push(wTop + (i + 0.5) * this.seg());
    s.push(wTop + this.N * this.seg() + this.VH); // landing
    return s;
  }
  private zoneEnd = () => this.about.offsetTop;
  private labels() {
    return [
      "Pembuka",
      "Tata surya",
      ...this.planets.map((p) => p.title),
      "Pendaratan",
    ];
  }
  private updateHint() {
    const st = this.stops(),
      ctl = this.scroll.ctl;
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
    this.nh.classList.toggle("busy", ctl.active && Math.abs(ctl.v) > 20);
    const hl = ctl.holdUntil - performance.now();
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
    this.scroll.step(dt);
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
        maxV = Math.max(this.VH * 1.6, this.scroll.ctl.boost * 1.2) * dt;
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

  private frame(t: number, sy: number, dt: number) {
    const { cx, W, H, VH, N } = this;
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
    drawDuskSky(cx, W, H, dsc);

    // stars: parallax, warp streaks between planets, drift during landing
    let warp = 0;
    if (inWork && wRaw >= 0 && wRaw < 1)
      warp = 1 - sm(0, 0.22, Math.min(loc, 1 - loc));
    if (N > 0 && wRaw < 0) warp = sm(-0.6, 0, (sy - wTop) / VH) * 0.6;
    if (this.reduce) warp = 0;
    this.stars.draw(cx, W, H, {
      t,
      sy,
      mx,
      my,
      after,
      dsc,
      dawn,
      warp,
      wc: [W * 0.32, H * 0.52],
      drift: ease(after) * H * 0.35 + Math.min(post, 3) * H * 0.08,
    });

    // landing: home planet horizon with a sunrise on its limb
    drawHorizon(cx, W, H, t, mx, after, post, eF);
    if (dsc > 0) this.ground.draw(cx, W, H, t, mx, dsc);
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
      this.sysPos = this.system.draw(cx, {
        W,
        H,
        VH,
        t,
        dt,
        sy,
        h,
        wTop,
        mx,
        my,
        dawn,
        reduce: this.reduce,
        hoverSys: this.hoverSys,
      });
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
      const wp = workPlanet(W, H, mx, my, loc);
      cx.globalAlpha = wp.alpha;
      drawPlanet(cx, this.planets[seg].key, wp.x, wp.y, wp.r, t);
      cx.globalAlpha = 1;
      this.curWork = { i: seg, x: wp.x, y: wp.y, r: wp.r };
      if (seg < N - 1)
        drawNextPreview(cx, W, H, this.planets[seg + 1].key, loc, t);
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
