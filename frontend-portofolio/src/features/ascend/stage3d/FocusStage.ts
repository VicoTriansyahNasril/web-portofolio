/**
 * Glue between a 2D scene and the 3D planet: owns the WebGL stage (loaded lazily so three.js stays out of the
 * first paint), the front 2D canvas for what must sit above the planet, the visitor's rotation and the
 * "click, then drag" inspection with its button, hover tip and close bar.
 *
 * Each frame the scene calls `show(focus)` with the planet it wants highlighted; when that returns false the
 * scene draws the planet in 2D itself (WebGL missing, textures still loading, stage failed, or disabled).
 */
import type { BodyKey } from "../engine/bodies";
import type { Focus, PlanetStage } from "./PlanetStage";
import { InspectController } from "./inspect";
import { Spin } from "./trackball";

export interface FocusDom {
  stage: HTMLCanvasElement;
  front: HTMLCanvasElement;
  /** keyboard entry point, kept over the planet (visible on focus only) */
  button: HTMLButtonElement;
  /** "Klik untuk memutar" tip near the pointer */
  tip: HTMLElement;
  /** "Seret untuk memutar · Esc untuk keluar" bar with the close button */
  bar: HTMLElement;
  close: HTMLButtonElement;
}

/** page content that keeps its own clicks even when it overlaps the planet */
const OWN_CLICKS =
  "a,button,input,textarea,select,label,[role=button],[data-panel],.nav";

export class FocusStage {
  readonly spin = new Spin();
  readonly front: CanvasRenderingContext2D;
  private stage: PlanetStage | null = null;
  private dead = false;
  private inspect: InspectController;
  /** the planet the 3D stage drew this frame */
  private focus: Focus | null = null;
  private allowed = false;
  private frontOn = true;
  private tipOn = false;

  constructor(
    private dom: FocusDom,
    keys: BodyKey[],
    private o: { reduce: boolean; disabled: boolean },
  ) {
    this.front = dom.front.getContext("2d")!;
    this.inspect = new InspectController({
      hint: dom.bar,
      close: dom.close,
      spin: this.spin,
      getFocus: () => this.focus,
      onChange: (active) => {
        dom.button.setAttribute("aria-pressed", String(active));
        if (active) this.setTip(false);
      },
    });
    dom.button.addEventListener("click", this.onButton);
    dom.button.tabIndex = -1;
    if (!o.disabled)
      void import("./PlanetStage").then(({ PlanetStage }) => {
        if (this.dead) return;
        this.stage = PlanetStage.create(dom.stage);
        this.stage?.preload(keys);
      });
  }

  get inspecting() {
    return this.inspect.active;
  }

  size(W: number, H: number, D: number) {
    const f = this.dom.front;
    f.width = W * D;
    f.height = H * D;
    this.front.setTransform(D, 0, 0, D, 0, 0);
  }

  /** start a frame of the front canvas; inactive = hidden and not drawn on */
  beginFront(active: boolean, W: number, H: number) {
    if (active || this.frontOn) this.front.clearRect(0, 0, W, H);
    if (active !== this.frontOn) {
      this.frontOn = active;
      this.dom.front.style.visibility = active ? "visible" : "hidden";
    }
  }

  /** highlight a planet in 3D; false = the caller must draw it in 2D */
  show(f: Focus | null, o: { label: string; canInspect: boolean }): boolean {
    const st = this.stage,
      drawn = !!f && !!st && !st.failed && st.render(f, this.spin.q);
    if (!drawn) st?.render(null, this.spin.q);
    this.focus = drawn ? f : null;
    if (!drawn && this.inspect.active) this.inspect.exit();
    this.allowed = drawn && o.canInspect && !this.inspect.active;
    const b = this.dom.button;
    b.tabIndex = this.allowed ? 0 : -1;
    b.classList.toggle("on", this.allowed);
    if (drawn && f) {
      b.style.left = f.x - f.r + "px";
      b.style.top = f.y - f.r + "px";
      b.style.width = b.style.height = f.r * 2 + "px";
      const name = `Putar planet ${o.label}`;
      if (b.getAttribute("aria-label") !== name)
        b.setAttribute("aria-label", name);
    }
    if (!this.allowed) this.setTip(false);
    return drawn;
  }

  /** advance the rotation; `urgent` = the scene is moving on, get back to the normal pose quickly */
  step(dt: number, urgent = false) {
    const rest = !this.inspect.active;
    this.spin.step(urgent && rest ? dt * 3 : dt, {
      inertia: !this.o.reduce,
      rest,
    });
  }

  exitInspect() {
    this.inspect.exit();
  }

  /** a click on the page: enters inspection when it hits the highlighted planet; true = consumed */
  click(e: MouseEvent): boolean {
    if (this.inspect.active) return this.hit(e.clientX, e.clientY);
    if (!this.allowed || !this.hit(e.clientX, e.clientY)) return false;
    if (e.target instanceof Element && e.target.closest(OWN_CLICKS))
      return false;
    this.inspect.enter();
    return true;
  }

  /** pointer over the page: shows the tip over an inspectable planet */
  hover(e: PointerEvent) {
    const over =
      this.allowed &&
      e.pointerType !== "touch" &&
      this.hit(e.clientX, e.clientY) &&
      !(e.target instanceof Element && e.target.closest(OWN_CLICKS));
    this.setTip(over);
    if (over) {
      this.dom.tip.style.left = e.clientX + "px";
      this.dom.tip.style.top = e.clientY + "px";
    }
  }

  /** resolves once the planet is back in its normal pose, or after maxMs */
  settle(maxMs = 500): Promise<void> {
    this.inspect.exit();
    const start = performance.now();
    return new Promise((resolve) => {
      const check = () => {
        if (this.spin.atRest() || performance.now() - start >= maxMs) resolve();
        else requestAnimationFrame(check);
      };
      check();
    });
  }

  destroy() {
    this.dead = true;
    this.inspect.destroy();
    this.dom.button.removeEventListener("click", this.onButton);
    this.setTip(false);
    this.stage?.dispose();
    this.stage = null;
  }

  private hit(x: number, y: number) {
    const f = this.focus;
    return !!f && Math.hypot(x - f.x, y - f.y) <= f.r;
  }
  private setTip(on: boolean) {
    if (on === this.tipOn) return;
    this.tipOn = on;
    this.dom.tip.classList.toggle("on", on);
    document.body.classList.toggle("asc-can-inspect", on);
  }
  private onButton = (e: MouseEvent) => {
    e.preventDefault();
    if (this.allowed) this.inspect.enter();
  };
}
