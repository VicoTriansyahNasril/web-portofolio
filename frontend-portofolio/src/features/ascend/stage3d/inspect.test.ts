import { afterEach, describe, expect, it, vi } from "vitest";
import { InspectController } from "./inspect";
import { isScrollLocked, unlockAll } from "./scrollLock";
import { Spin, quatAngle } from "./trackball";

// jsdom has no PointerEvent: a MouseEvent with a pointerId is enough for the controller
const ptr = (
  type: string,
  x: number,
  y: number,
  target: EventTarget = window,
) => {
  const e = new MouseEvent(type, {
    clientX: x,
    clientY: y,
    bubbles: true,
    cancelable: true,
  });
  Object.assign(e, { pointerId: 1 });
  target.dispatchEvent(e);
  return e;
};

function setup() {
  const hint = document.createElement("div"),
    close = document.createElement("button"),
    spin = new Spin(),
    onChange = vi.fn();
  document.body.append(hint, close);
  const c = new InspectController({
    hint,
    close,
    spin,
    getFocus: () => ({ x: 200, y: 200, r: 100 }),
    onChange,
  });
  return { c, hint, close, spin, onChange };
}

afterEach(() => {
  unlockAll();
  document.body.innerHTML = "";
});

describe("InspectController", () => {
  it("locks the page scroll and shows the hint while inspecting", () => {
    const { c, hint, onChange } = setup();
    c.enter();
    expect(c.active).toBe(true);
    expect(isScrollLocked()).toBe(true);
    expect(hint.classList.contains("on")).toBe(true);
    expect(onChange).toHaveBeenLastCalledWith(true);
    c.exit();
    expect(isScrollLocked()).toBe(false);
    expect(hint.classList.contains("on")).toBe(false);
    expect(onChange).toHaveBeenLastCalledWith(false);
  });
  it("grab turns the planet in the same gesture that entered", () => {
    const { c, spin } = setup();
    const down = new MouseEvent("pointerdown", {
      clientX: 200,
      clientY: 200,
      cancelable: true,
    });
    Object.assign(down, { pointerId: 1 });
    c.grab(down as PointerEvent); // ignored while not inspecting
    c.enter();
    c.grab(down as PointerEvent);
    ptr("pointermove", 260, 200);
    expect(quatAngle(spin.q)).toBeGreaterThan(0);
    c.exit();
  });
  it("rotates the planet when dragged on it", () => {
    const { c, spin } = setup();
    c.enter();
    ptr("pointerdown", 200, 200);
    ptr("pointermove", 300, 200);
    ptr("pointerup", 300, 200);
    expect(quatAngle(spin.q)).toBeCloseTo(1, 3);
    expect(c.active).toBe(true);
  });
  it("leaves with Escape", () => {
    const { c } = setup();
    c.enter();
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    expect(c.active).toBe(false);
  });
  it("leaves with the close button", () => {
    const { c, close } = setup();
    c.enter();
    close.click();
    expect(c.active).toBe(false);
  });
  it("leaves when pressing outside the planet, and swallows that click", () => {
    const { c } = setup();
    c.enter();
    ptr("pointerdown", 20, 20, document.body);
    expect(c.active).toBe(false);
    const click = ptr("click", 20, 20, document.body);
    expect(click.defaultPrevented).toBe(true);
  });
  it("lets a link pressed outside the planet act after leaving", () => {
    const { c } = setup();
    const a = document.createElement("a");
    document.body.append(a);
    c.enter();
    ptr("pointerdown", 20, 20, a);
    expect(c.active).toBe(false);
    expect(ptr("click", 20, 20, a).defaultPrevented).toBe(false);
  });
  it("turns with the arrow keys", () => {
    const { c, spin } = setup();
    c.enter();
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight" }));
    expect(quatAngle(spin.q)).toBeCloseTo(0.15, 3);
  });
  it("leaves on browser back", () => {
    const { c } = setup();
    c.enter();
    window.dispatchEvent(new PopStateEvent("popstate"));
    expect(c.active).toBe(false);
  });
});
