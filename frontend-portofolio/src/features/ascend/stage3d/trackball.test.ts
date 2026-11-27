import { describe, expect, it } from "vitest";
import { IDENTITY, Spin, dragRotation, quatAngle } from "./trackball";

const close = (a: readonly number[], b: readonly number[]) =>
  a.forEach((v, i) => expect(v).toBeCloseTo(b[i], 6));

describe("trackball", () => {
  it("does not rotate without movement", () => {
    close(dragRotation(0, 0, 100), IDENTITY);
  });
  it("turns about the vertical axis when dragged sideways (one radius = one radian)", () => {
    close(dragRotation(100, 0, 100), [0, Math.sin(0.5), 0, Math.cos(0.5)]);
  });
  it("tips the front down when dragged down", () => {
    close(dragRotation(0, 50, 100), [Math.sin(0.25), 0, 0, Math.cos(0.25)]);
  });
});

describe("Spin", () => {
  it("accumulates drags", () => {
    const s = new Spin();
    s.drag(50, 0, 100);
    s.drag(50, 0, 100);
    expect(quatAngle(s.q)).toBeCloseTo(1, 6);
  });
  it("keeps turning after release with inertia, slowing down", () => {
    const s = new Spin();
    s.release(100, 0, 100); // 1 rad/s
    s.step(0.1, { inertia: true, rest: false });
    const a1 = quatAngle(s.q);
    s.step(0.1, { inertia: true, rest: false });
    const a2 = quatAngle(s.q) - a1;
    expect(a1).toBeGreaterThan(0.05);
    expect(a2).toBeLessThan(a1);
  });
  it("does not coast without inertia (reduced motion)", () => {
    const s = new Spin();
    s.release(100, 0, 100);
    s.step(0.1, { inertia: false, rest: false });
    expect(quatAngle(s.q)).toBe(0);
  });
  it("eases back to the normal pose within a second", () => {
    const s = new Spin();
    s.drag(300, 120, 100);
    expect(s.atRest()).toBe(false);
    for (let i = 0; i < 60; i++) s.step(1 / 60, { inertia: true, rest: true });
    expect(s.atRest()).toBe(true);
    close(s.q, IDENTITY);
  });
});
