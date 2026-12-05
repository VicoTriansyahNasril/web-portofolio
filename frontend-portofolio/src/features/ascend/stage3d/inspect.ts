/**
 * "Click, then drag" planet inspection. While active the page scroll is locked, dragging on the planet
 * turns it (trackball), arrow keys turn it too, and Escape / the close button / pressing outside the planet
 * / browser back leave. Pressing outside also swallows the click that follows, unless it lands on a link or
 * button, which then does its normal job after leaving.
 *
 * Listeners are on window because the planet canvas sits underneath the page content.
 */
import { isControl } from "./pointerTargets";
import { lockScroll } from "./scrollLock";
import { inCircle, type Circle } from "./stageRect";
import type { Spin } from "./trackball";

export interface InspectOptions {
  hint: HTMLElement;
  close: HTMLButtonElement;
  spin: Spin;
  /** the inspected planet on screen (CSS px), null when it is gone */
  getFocus(): Circle | null;
  onChange(active: boolean): void;
}

const KEY_STEP = 0.15; // rad per arrow key press
/** arrow key → turn direction (screen x, y) */
const KEY_TURN: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};
/** a click arriving this long after leaving by pressing outside is a new click, not the leaving one */
const SWALLOW_MS = 600;

export class InspectController {
  private on = false;
  private unlock: (() => void) | null = null;
  private drag: {
    id: number;
    x: number;
    y: number;
    vx: number;
    vy: number;
    t: number;
  } | null = null;
  private prevTouchAction = "";

  constructor(private o: InspectOptions) {}

  get active() {
    return this.on;
  }

  /** window listeners while inspecting (capture phase: the planet canvas sits under the page content) */
  private get listeners(): Array<[string, EventListener, boolean]> {
    return [
      ["pointerdown", this.onDown as EventListener, true],
      ["pointermove", this.onMove as EventListener, true],
      ["pointerup", this.onUp as EventListener, true],
      ["pointercancel", this.onUp as EventListener, true],
      ["keydown", this.onKey as EventListener, true],
      ["popstate", this.onPop, false],
    ];
  }

  enter() {
    if (this.on) return;
    this.on = true;
    this.unlock = lockScroll();
    this.prevTouchAction = document.documentElement.style.touchAction;
    document.documentElement.style.touchAction = "none";
    document.body.classList.add("asc-inspecting");
    this.o.hint.classList.add("on");
    this.o.close.classList.add("on");
    for (const [type, fn, cap] of this.listeners)
      addEventListener(type, fn, cap);
    this.o.close.addEventListener("click", this.onClose);
    this.o.onChange(true);
  }

  exit() {
    if (!this.on) return;
    this.on = false;
    this.drag = null;
    this.unlock?.();
    this.unlock = null;
    document.documentElement.style.touchAction = this.prevTouchAction;
    document.body.classList.remove("asc-inspecting", "asc-grabbing");
    this.o.hint.classList.remove("on");
    this.o.close.classList.remove("on");
    for (const [type, fn, cap] of this.listeners)
      removeEventListener(type, fn, cap);
    this.o.close.removeEventListener("click", this.onClose);
    this.o.onChange(false);
  }

  destroy() {
    this.exit();
  }

  /** start dragging the planet with this pointer (also used to begin turning in the press that entered) */
  grab(e: PointerEvent) {
    if (!this.on) return;
    e.preventDefault();
    this.drag = {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      vx: 0,
      vy: 0,
      t: performance.now(),
    };
    document.body.classList.add("asc-grabbing");
  }

  private onDown = (e: PointerEvent) => {
    const t = e.target instanceof Element ? e.target : null;
    if (t && this.o.close.contains(t)) return;
    if (inCircle(this.o.getFocus(), e.clientX, e.clientY)) {
      this.grab(e);
      return;
    }
    // outside the planet: leave; a plain click on the background must not do anything else,
    // while a link or button still does its job
    this.exit();
    if (!isControl(t)) swallowNextClick();
  };

  private onMove = (e: PointerEvent) => {
    const d = this.drag,
      f = this.o.getFocus();
    if (!d || e.pointerId !== d.id || !f) return;
    e.preventDefault();
    const dx = e.clientX - d.x,
      dy = e.clientY - d.y,
      now = performance.now(),
      dt = Math.max(1, now - d.t) / 1000;
    this.o.spin.drag(dx, dy, f.r);
    // smoothed pointer velocity for the throw
    d.vx = d.vx * 0.5 + (dx / dt) * 0.5;
    d.vy = d.vy * 0.5 + (dy / dt) * 0.5;
    d.x = e.clientX;
    d.y = e.clientY;
    d.t = now;
  };

  private onUp = (e: PointerEvent) => {
    const d = this.drag,
      f = this.o.getFocus();
    if (!d || e.pointerId !== d.id) return;
    this.drag = null;
    document.body.classList.remove("asc-grabbing");
    // a pause before letting go means no throw
    if (f && performance.now() - d.t < 80) this.o.spin.release(d.vx, d.vy, f.r);
  };

  private onKey = (e: KeyboardEvent) => {
    if (e.key === "Escape") {
      e.preventDefault();
      this.exit();
      return;
    }
    const v = KEY_TURN[e.key];
    if (!v) return;
    e.preventDefault();
    e.stopPropagation(); // the scene must not treat arrows as "next scene" while inspecting
    const r = this.o.getFocus()?.r || 100;
    this.o.spin.drag(v[0] * KEY_STEP * r, v[1] * KEY_STEP * r, r);
  };

  private onPop = () => this.exit();
  private onClose = (e: MouseEvent) => {
    e.preventDefault();
    this.exit();
  };
}

/** cancel the click that follows the press used to leave (if it comes soon) */
function swallowNextClick() {
  const swallow = (e: Event) => {
    e.preventDefault();
    e.stopPropagation();
  };
  addEventListener("click", swallow, { capture: true, once: true });
  setTimeout(
    () => removeEventListener("click", swallow, { capture: true }),
    SWALLOW_MS,
  );
}
