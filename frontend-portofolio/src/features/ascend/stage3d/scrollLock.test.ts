import { afterEach, describe, expect, it, vi } from "vitest";
import { isScrollLocked, lockScroll, unlockAll } from "./scrollLock";

const wheel = () => {
  const e = new WheelEvent("wheel", { deltaY: 100, cancelable: true });
  window.dispatchEvent(e);
  return e;
};

afterEach(() => unlockAll());

describe("scrollLock", () => {
  it("blocks wheel scrolling while locked", () => {
    lockScroll();
    expect(isScrollLocked()).toBe(true);
    expect(wheel().defaultPrevented).toBe(true);
  });
  it("blocks scroll keys but not other keys", () => {
    lockScroll();
    const space = new KeyboardEvent("keydown", { key: " ", cancelable: true });
    const esc = new KeyboardEvent("keydown", {
      key: "Escape",
      cancelable: true,
    });
    window.dispatchEvent(space);
    window.dispatchEvent(esc);
    expect(space.defaultPrevented).toBe(true);
    expect(esc.defaultPrevented).toBe(false);
  });
  it("stays locked until every holder releases", () => {
    const a = lockScroll(),
      b = lockScroll();
    a();
    expect(isScrollLocked()).toBe(true);
    b();
    expect(isScrollLocked()).toBe(false);
    expect(wheel().defaultPrevented).toBe(false);
  });
  it("unlockAll releases every lock", () => {
    lockScroll();
    lockScroll();
    unlockAll();
    expect(isScrollLocked()).toBe(false);
  });
  it("keeps the scroll position across resize and scrollbar drags", () => {
    const to = vi.spyOn(window, "scrollTo").mockImplementation(() => {});
    Object.defineProperty(window, "scrollY", {
      value: 420,
      configurable: true,
    });
    lockScroll();
    Object.defineProperty(window, "scrollY", {
      value: 700,
      configurable: true,
    });
    window.dispatchEvent(new Event("scroll"));
    window.dispatchEvent(new Event("resize"));
    expect(to).toHaveBeenCalledWith(0, 420);
    expect(to).toHaveBeenCalledTimes(2);
    to.mockRestore();
  });
});

describe("scrollLock after unlockAll", () => {
  it("ignores stale release functions from before unlockAll", () => {
    const old = lockScroll();
    unlockAll();
    lockScroll();
    old();
    expect(isScrollLocked()).toBe(true);
  });
});
