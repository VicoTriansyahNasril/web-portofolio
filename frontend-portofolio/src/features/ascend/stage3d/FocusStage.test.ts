import { afterEach, describe, expect, it } from "vitest";
import { FocusStage } from "./FocusStage";
import { isScrollLocked, unlockAll } from "./scrollLock";
import { DEFAULT_LIGHT } from "../engine/bodies";

function dom() {
  const el = <T extends HTMLElement>(tag: string) => {
    const e = document.createElement(tag) as T;
    document.body.append(e);
    return e;
  };
  return {
    stage: el<HTMLCanvasElement>("canvas"),
    front: el<HTMLCanvasElement>("canvas"),
    button: el<HTMLButtonElement>("button"),
    tip: el<HTMLElement>("div"),
    bar: el<HTMLElement>("div"),
    close: el<HTMLButtonElement>("button"),
  };
}
const focus = {
  body: "earth" as const,
  x: 200,
  y: 200,
  r: 100,
  alpha: 1,
  light: DEFAULT_LIGHT,
  t: 0,
};

afterEach(() => {
  unlockAll();
  document.body.innerHTML = "";
});

describe("FocusStage without WebGL (2D fallback)", () => {
  it("asks the scene to draw the planet in 2D and offers no inspection", () => {
    const d = dom(),
      fs = new FocusStage(d, ["earth"], { reduce: false, disabled: true });
    expect(fs.show(focus, { label: "EduTracer", canInspect: true })).toBe(
      false,
    );
    expect(d.button.tabIndex).toBe(-1);
    const click = new MouseEvent("click", { clientX: 200, clientY: 200 });
    expect(fs.click(click)).toBe(false);
    expect(isScrollLocked()).toBe(false);
    fs.destroy();
  });
  it("is already settled when nothing was turned", async () => {
    const fs = new FocusStage(dom(), ["earth"], {
      reduce: false,
      disabled: true,
    });
    await expect(fs.settle(50)).resolves.toBeUndefined();
    fs.destroy();
  });
});
