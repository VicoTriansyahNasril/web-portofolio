import { describe, expect, it } from "vitest";
import { roadPath, vanAngle } from "./roadPath";

describe("roadPath", () => {
  it("starts at the top above the first stop and ends at the bottom", () => {
    const d = roadPath(
      [
        { x: 40, y: 100 },
        { x: 40, y: 300 },
      ],
      500,
      20,
    );
    expect(d.startsWith("M40,0")).toBe(true);
    expect(d.trim().endsWith("40,500")).toBe(true);
  });

  it("passes through every stop", () => {
    const d = roadPath(
      [
        { x: 40, y: 100 },
        { x: 44, y: 300 },
      ],
      500,
      20,
    );
    expect(d).toContain(" 40,100");
    expect(d).toContain(" 44,300");
  });

  it("bends to alternating sides between stops", () => {
    const d = roadPath(
      [
        { x: 40, y: 100 },
        { x: 40, y: 300 },
      ],
      500,
      20,
    );
    const ctrl = [...d.matchAll(/C(-?[\d.]+),/g)].map((m) => +m[1]);
    expect(ctrl[0]).toBeLessThan(40);
    expect(ctrl[1]).toBeGreaterThan(40);
    expect(ctrl[2]).toBeLessThan(40);
  });

  it("is empty without stops", () => {
    expect(roadPath([], 500, 20)).toBe("");
  });
});

describe("vanAngle", () => {
  it("points the (downward-drawn) van along the road", () => {
    expect(vanAngle({ x: 0, y: 0 }, { x: 0, y: 10 })).toBeCloseTo(0);
    expect(vanAngle({ x: 0, y: 0 }, { x: -10, y: 0 })).toBeCloseTo(90);
    expect(vanAngle({ x: 0, y: 0 }, { x: 10, y: 0 })).toBeCloseTo(-90);
  });
});
