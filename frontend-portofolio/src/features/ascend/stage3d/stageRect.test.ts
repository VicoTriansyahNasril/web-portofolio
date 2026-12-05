import { describe, expect, it } from "vitest";
import { stageRect } from "./stageRect";

describe("stageRect", () => {
  it("covers the planet plus its extent, clipped to the viewport", () => {
    expect(
      stageRect({ x: 50, y: 50, r: 100 }, 1.2, { w: 200, h: 200 }),
    ).toEqual({ left: 0, top: 0, width: 170, height: 170 });
  });
  it("rounds outwards to whole pixels", () => {
    expect(
      stageRect({ x: 100.5, y: 100.5, r: 10.2 }, 1, { w: 400, h: 400 }),
    ).toEqual({ left: 90, top: 90, width: 21, height: 21 });
  });
  it("is null when the planet is off screen", () => {
    expect(
      stageRect({ x: -500, y: 50, r: 100 }, 1.2, { w: 200, h: 200 }),
    ).toBeNull();
  });
  it("does not clip inside a container (the ring may overhang its box)", () => {
    expect(stageRect({ x: 50, y: 50, r: 100 }, 1.2, null)).toEqual({
      left: -70,
      top: -70,
      width: 240,
      height: 240,
    });
  });
});
