import { describe, expect, it } from "vitest";
import { FpsGuard } from "./fpsGuard";

const run = (g: FpsGuard, dt: number, seconds: number) => {
  let slow = false;
  for (let t = 0; t < seconds; t += dt) slow = g.frame(dt);
  return slow;
};

describe("FpsGuard", () => {
  it("trips after 3 seconds below 45 fps", () => {
    expect(run(new FpsGuard(), 1 / 30, 3.1)).toBe(true);
  });
  it("stays quiet at 60 fps", () => {
    expect(run(new FpsGuard(), 1 / 60, 6)).toBe(false);
  });
  it("ignores a single long frame (tab switch)", () => {
    const g = new FpsGuard();
    run(g, 1 / 60, 1.5);
    g.frame(1);
    expect(run(g, 1 / 60, 3)).toBe(false);
  });
  it("stays tripped once tripped", () => {
    const g = new FpsGuard();
    run(g, 1 / 20, 3.1);
    expect(run(g, 1 / 60, 3)).toBe(true);
  });
});
