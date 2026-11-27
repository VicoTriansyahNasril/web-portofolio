import { describe, expect, it } from "vitest";
import { layoutFor, mixLight, sunLight } from "./layout";

const len = (v: readonly number[]) => Math.hypot(v[0], v[1], v[2]);

describe("solar-system layout", () => {
  it("puts the Moon in orbit around Earth", () => {
    const L = layoutFor(["earth", "moon"]);
    expect(L[1].moonOf).toBe(0);
    expect(L[0].moonOf).toBe(-1);
  });
  it("orders orbits by real distance from the sun", () => {
    const L = layoutFor(["pluto", "mercury", "earth"]);
    expect(L[1].orbit).toBeLessThan(L[2].orbit);
    expect(L[2].orbit).toBeLessThan(L[0].orbit);
  });
  it("returns unit light vectors", () => {
    expect(len(sunLight(0))).toBeCloseTo(1, 6);
    expect(len(mixLight([1, 0, 0], [0, 1, 0], 0.5))).toBeCloseTo(1, 6);
  });
  it("is empty without bodies", () => {
    expect(layoutFor([])).toEqual([]);
  });
});
