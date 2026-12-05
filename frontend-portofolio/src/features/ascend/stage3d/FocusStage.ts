/**
 * Glue between a 2D scene and the 3D planet: owns the WebGL stage (loaded lazily so three.js stays out of the
 * first paint), the front 2D canvas for what must sit above the planet, the visitor's rotation and the
 * "click, then drag" inspection with its button, hover tip and close bar.
 *
 * Each frame the scene calls `show(focus)` with the planet it wants highlighted; when that returns false the
 * scene draws the planet in 2D itself (WebGL missing, textures still loading, stage failed, or disabled).
 */
import type { BodyKey } from "../engine/bodies";
import type { Focus, PlanetStage, StageLayout } from "./PlanetStage";
import { InspectController } from "./inspect";
import { ownsPointer } from "./pointerTargets";
import { inCircle, type Circle } from "./stageRect";
import { Spin } from "./trackball";

export interface FocusDom {
  stage: HTMLCanvasElement;
  /** 2D layer above the planet (the home page's rover); optional */
  front?: HTMLCanvasElement;
  /** keyboard entry point, kept over the planet (visible on focus only) */
  button: HTMLButtonElement;
  /** "Klik untuk memutar" tip near the pointer */
  tip: HTMLElement;
  /** "Seret untuk memutar · Esc untuk keluar" bar with the close button */
  bar: HTMLElement;
  close: HTMLButtonElement;
}

export interface ShowOptions {
  /** the project's name, for the button label */
  label: string;
  canInspect: boolean;
  /** where the planet is in the viewport, when the focus is container-relative */
  at?: Circle;
}

/** how much faster the planet eases back to its normal pose when it cannot be turned (scene moving on) */
const QUICK_REST = 3;

export class FocusStage {
  private spin = new Spin();
  readonly front: CanvasRenderingContext2D | null;
  private stage: PlanetStage | null = null;
  private dead = false;
  private inspect: InspectController;
  /** the planet the 3D stage drew this frame, in viewport coordinates (hit-tests, drag radius) */
  private circle: Circle | null = null;
  private allowed = false;
  /** where the keyboard button was last put, so a still planet writes nothing */
  private placed: (Circle & { label: string }) | null = null;
  private frontOn = true;
  private tipOn = false;

  constructor(
    private dom: FocusDom,
    keys: BodyKey[],
    private o: { reduce: boolean; disabled: boolean; layout?: StageLayout },
  ) {
    this.front = dom.front?.getContext("2d") ?? null;
    this.inspect = new InspectController({
      hint: dom.bar,
      close: dom.close,
      spin: this.spin,
      getFocus: () => this.circle,
      onChange: (active) => {
        dom.button.setAttribute("aria-pressed", String(active));
        if (active) this.setTip(false);
      },
    });
    dom.button.addEventListener("click", this.onButton);
    dom.button.tabIndex = -1;
    dom.button.classList.remove("on");
    if (!o.disabled)
      import("./PlanetStage")
        .then(({ PlanetStage }) => {
          if (this.dead) return;
          this.stage = PlanetStage.create(dom.stage, o.layout);
          this.stage?.preload(keys);
        })
        .catch(() => {}); // chunk failed to load: the planets stay 2D
  }

  size(W: number, H: number, D: number) {
    const f = this.dom.front;
    if (!f || !this.front) return;
    f.width = W * D;
    f.height = H * D;
    this.front.setTransform(D, 0, 0, D, 0, 0);
  }

  /** start a frame of the front canvas; inactive = hidden and not drawn on */
  beginFront(active: boolean, W: number, H: number) {
    const f = this.dom.front;
    if (!f || !this.front) return;
    if (active || this.frontOn) this.front.clearRect(0, 0, W, H);
    if (active !== this.frontOn) {
      this.frontOn = active;
      f.style.visibility = active ? "visible" : "hidden";
    }
  }

  /** highlight a planet in 3D; false = the caller must draw it in 2D */
  show(f: Focus | null, o: ShowOptions): boolean {
    const st = this.stage,
      drawn = !!f && !!st && !st.failed && st.render(f, this.spin.q);
    if (!drawn) st?.render(null, this.spin.q);
    this.circle = drawn && f ? (o.at ?? f) : null;
    if (!drawn && this.inspect.active) this.inspect.exit();
    const allowed = drawn && o.canInspect && !this.inspect.active;
    if (allowed !== this.allowed) {
      this.allowed = allowed;
      this.dom.button.tabIndex = allowed ? 0 : -1;
      this.dom.button.classList.toggle("on", allowed);
      if (!allowed) this.setTip(false);
    }
    if (this.circle) this.placeButton(this.circle, o.label);
    return drawn;
  }

  /** nothing highlighted this frame */
  clear() {
    this.show(null, { label: "", canInspect: false });
  }

  /**
   * advance the rotation: free while inspecting, otherwise easing back to the normal pose — quickly once
   * the planet can no longer be turned, so it is in its normal pose when the 2D scene takes over again
   */
  step(dt: number) {
    const rest = !this.inspect.active;
    this.spin.step(rest && !this.allowed ? dt * QUICK_REST : dt, {
      inertia: !this.o.reduce,
      rest,
    });
  }

  exitInspect() {
    this.inspect.exit();
  }

  /** a click on the page: enters inspection when it hits the highlighted planet; true = consumed */
  click(e: MouseEvent): boolean {
    if (this.inspect.active) return inCircle(this.circle, e.clientX, e.clientY);
    if (!this.canGrab(e)) return false;
    this.inspect.enter();
    return true;
  }

  /**
   * a press on the page: a touch on the inspectable planet enters inspection and starts turning it in the
   * same gesture (mouse keeps "click, then drag"); true = consumed
   */
  press(e: PointerEvent): boolean {
    if (e.pointerType !== "touch" || this.inspect.active || !this.canGrab(e))
      return false;
    this.inspect.enter();
    this.inspect.grab(e);
    return true;
  }

  /** pointer over the page: shows the tip over an inspectable planet */
  hover(e: PointerEvent) {
    const over = e.pointerType !== "touch" && this.canGrab(e);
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
    // free the GPU resources once the browser is idle: done synchronously
    // on unmount it stalled the GPU for ~1 s right as the next page (and the
    // world-transition veil) needed it
    const st = this.stage;
    this.stage = null;
    if (st) {
      if ("requestIdleCallback" in window)
        requestIdleCallback(() => st.dispose(), { timeout: 4000 });
      else setTimeout(() => st.dispose(), 2000);
    }
  }

  /** keep the keyboard button over the planet (its focus ring shows where it is) */
  private placeButton(c: Circle, label: string) {
    const p = this.placed;
    if (p && p.x === c.x && p.y === c.y && p.r === c.r && p.label === label)
      return;
    this.placed = { ...c, label };
    const b = this.dom.button;
    b.style.left = c.x - c.r + "px";
    b.style.top = c.y - c.r + "px";
    b.style.width = b.style.height = c.r * 2 + "px";
    const name = `Putar planet ${label}`;
    if (b.getAttribute("aria-label") !== name)
      b.setAttribute("aria-label", name);
  }
  /** the pointer is on the inspectable planet, not on page UI drawn over it */
  private canGrab(e: MouseEvent) {
    return (
      this.allowed &&
      inCircle(this.circle, e.clientX, e.clientY) &&
      !ownsPointer(e.target)
    );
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
