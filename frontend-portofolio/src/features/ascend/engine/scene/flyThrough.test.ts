import { describe, expect, it } from "vitest";
import { NARROW_W, workCenter, workPlanet } from "./flyThrough";

describe("workPlanet", () => {
  it("holds beside the panel on wide screens", () => {
    const p = workPlanet(1440, 900, 0, 0, 0.5);
    expect(p.x).toBeCloseTo(1440 * 0.32);
    expect(p.y).toBeCloseTo(900 * 0.52);
    expect(p.r).toBeCloseTo(900 * 0.26);
  });
  it("is centred above the stacked panel on narrow screens", () => {
    const [W, H] = [390, 844];
    expect(W).toBeLessThanOrEqual(NARROW_W);
    const p = workPlanet(W, H, 0, 0, 0.5);
    expect(p.x).toBeCloseTo(W / 2);
    expect(p.y).toBeCloseTo(H * 0.39);
    expect(p.y + p.r).toBeLessThan(H * 0.6); // clear of the panel text
    expect(workCenter(W, H)).toEqual([W / 2, H * 0.39]);
  });
  it("shrinks a ringed planet so it stays on a narrow screen", () => {
    const W = 390,
      extent = 2.36,
      p = workPlanet(W, 844, 0, 0, 0.5, extent);
    expect(p.r * extent * 2).toBeLessThanOrEqual(W);
  });
});
