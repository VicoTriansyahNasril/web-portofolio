import { describe, expect, it } from "vitest";
import { approach } from "./approach";

const dt = 1 / 60;

describe("approach", () => {
  it("follows a small change closely (slow scroll feels direct)", () => {
    const v = approach(0.5, 0.502, dt, { ease: 8, maxSpeed: 0.35 });
    expect(v).toBeGreaterThan(0.5);
    expect(v).toBeLessThanOrEqual(0.502);
  });

  it("never moves faster than maxSpeed, however far the target jumps", () => {
    const v = approach(0, 1, dt, { ease: 8, maxSpeed: 0.35 });
    expect(v).toBeCloseTo(0.35 * dt, 6);
  });

  it("caps speed in both directions", () => {
    const v = approach(1, 0, dt, { ease: 8, maxSpeed: 0.35 });
    expect(v).toBeCloseTo(1 - 0.35 * dt, 6);
  });

  it("settles exactly on the target once within epsilon", () => {
    expect(
      approach(0.99995, 1, dt, { ease: 8, maxSpeed: 0.35, eps: 1e-4 }),
    ).toBe(1);
  });

  it("covers a full jump in no less than 1 / maxSpeed seconds", () => {
    let v = 0,
      t = 0;
    while (v < 1 && t < 10) {
      v = approach(v, 1, dt, { ease: 8, maxSpeed: 0.35, eps: 1e-4 });
      t += dt;
    }
    expect(t).toBeGreaterThanOrEqual(1 / 0.35 - dt);
  });
});
