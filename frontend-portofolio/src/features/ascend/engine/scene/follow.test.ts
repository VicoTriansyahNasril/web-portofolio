import { describe, expect, it } from "vitest";
import { followScroll } from "./follow";

const H = 900;
const base = { H, dt: 1 / 60, boost: 0 };

describe("followScroll", () => {
  it("eases towards a nearby target with a capped speed", () => {
    const sy = followScroll({
      ...base,
      sy: 1000,
      target: 1200,
      snapFrom: 10000,
    });
    expect(sy).toBeGreaterThan(1000);
    expect(sy).toBeLessThan(1200);
  });

  it("animates a long jump inside the scene instead of teleporting", () => {
    const sy = followScroll({
      ...base,
      sy: 1000,
      target: 8000,
      snapFrom: 10000,
    });
    expect(sy - 1000).toBeLessThanOrEqual(H * 1.6 * base.dt + 1e-6);
  });

  it("snaps when the target lies past the end of the scene", () => {
    // e.g. nav to About lands 40px above the section, still past the scene's end
    expect(
      followScroll({ ...base, sy: 1000, target: 13910, snapFrom: 12000 }),
    ).toBe(13910);
  });

  it("does not snap for a small gap past the end (normal scrolling)", () => {
    const sy = followScroll({
      ...base,
      sy: 12300,
      target: 12500,
      snapFrom: 12000,
    });
    expect(sy).toBeLessThan(12500);
  });

  it("lands exactly once within half a pixel", () => {
    expect(
      followScroll({ ...base, sy: 499.8, target: 500, snapFrom: 10000 }),
    ).toBe(500);
  });
});
