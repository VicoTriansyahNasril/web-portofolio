/**
 * "Click, then drag" planet inspection. While active the page scroll is locked, dragging on the planet
 * turns it (trackball), arrow keys turn it too, and Escape / the close button / pressing outside the planet
 * / browser back leave. Pressing outside also swallows the click that follows, unless it lands on a link or
 * button, which then does its normal job after leaving.
 *
 * Listeners are on window because the planet canvas sits underneath the page content.
 */
import { lockScroll } from "./scrollLock";
import type { Spin } from "./trackball";

export interface InspectOptions {
  hint: HTMLElement;
  close: HTMLButtonElement;
  spin: Spin;
  /** the inspected planet on screen (CSS px), null when it is gone */
  getFocus(): { x: number; y: number; r: number } | null;
  onChange(active: boolean): void;
}

const KEY_STEP = 0.15; // rad per arrow key press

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
  private swallowClick = false;
  private prevTouchAction = "";

  constructor(private o: InspectOptions) {}

  get active() {
    return this.on;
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
    addEventListener("pointerdown", this.onDown, true);
    addEventListener("pointermove", this.onMove, true);
    addEventListener("pointerup", this.onUp, true);
    addEventListener("pointercancel", this.onUp, true);
    addEventListener("keydown", this.onKey, true);
    addEventListener("popstate", this.onPop);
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
    removeEventListener("pointerdown", this.onDown, true);
    removeEventListener("pointermove", this.onMove, true);
    removeEventListener("pointerup", this.onUp, true);
    removeEventListener("pointercancel", this.onUp, true);
    removeEventListener("keydown", this.onKey, true);
    removeEventListener("popstate", this.onPop);
    this.o.close.removeEventListener("click", this.onClose);
    this.o.onChange(false);
  }

  destroy() {
    this.exit();
    removeEventListener("click", this.onClickAfterExit, true);
  }

  private inside(x: number, y: number) {
    const f = this.o.getFocus();
    return !!f && Math.hypot(x - f.x, y - f.y) <= f.r;
  }

  private onDown = (e: PointerEvent) => {
    const t = e.target instanceof Element ? e.target : null;
    if (t && this.o.close.contains(t)) return;
    if (this.inside(e.clientX, e.clientY)) {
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
      return;
    }
    // outside the planet: leave; a plain click on the background must not do anything else
    const actionable = !!t?.closest?.("a,button,[role=button],input,label");
    this.exit();
    if (!actionable) {
      this.swallowClick = true;
      addEventListener("click", this.onClickAfterExit, true);
      setTimeout(() => {
        this.swallowClick = false;
        removeEventListener("click", this.onClickAfterExit, true);
      }, 600);
    }
  };

  private onClickAfterExit = (e: MouseEvent) => {
    if (!this.swallowClick) return;
    this.swallowClick = false;
    removeEventListener("click", this.onClickAfterExit, true);
    e.preventDefault();
    e.stopPropagation();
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
    const f = this.o.getFocus();
    const r = f?.r || 100,
      step = KEY_STEP * r;
    const turn: Record<string, [number, number]> = {
      ArrowLeft: [-step, 0],
      ArrowRight: [step, 0],
      ArrowUp: [0, -step],
      ArrowDown: [0, step],
    };
    const v = turn[e.key];
    if (!v) return;
    e.preventDefault();
    e.stopPropagation(); // the scene must not treat arrows as "next scene" while inspecting
    this.o.spin.drag(v[0], v[1], r);
  };

  private onPop = () => this.exit();
  private onClose = (e: MouseEvent) => {
    e.preventDefault();
    this.exit();
  };
}
