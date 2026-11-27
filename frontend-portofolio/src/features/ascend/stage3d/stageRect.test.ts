import { describe, expect, it } from "vitest";
import { stageRect } from "./stageRect";

describe("stageRect", () => {
  it("covers the planet plus its extent, clipped to the viewport", () => {
    expect(stageRect({ x: 50, y: 50, r: 100 }, 1.2, 200, 200)).toEqual({
      left: 0,
      top: 0,
      width: 170,
      height: 170,
    });
  });
  it("rounds outwards to whole pixels", () => {
    expect(stageRect({ x: 100.5, y: 100.5, r: 10.2 }, 1, 400, 400)).toEqual({
      left: 90,
      top: 90,
      width: 21,
      height: 21,
    });
  });
  it("is null when the planet is off screen", () => {
    expect(stageRect({ x: -500, y: 50, r: 100 }, 1.2, 200, 200)).toBeNull();
  });
});
