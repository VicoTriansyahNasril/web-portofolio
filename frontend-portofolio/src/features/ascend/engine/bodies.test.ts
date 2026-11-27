import { describe, expect, it } from "vitest";
import { bodyForIndex, bodyInfo, RING_IN, RING_OUT } from "./bodies";

describe("celestial body catalog", () => {
  it("assigns Earth to the first project and wraps around the list", () => {
    expect(bodyForIndex(0)).toBe("earth");
    expect(bodyForIndex(10)).toBe("earth");
    expect(bodyForIndex(-1)).toBe("pluto");
  });
  it("exposes per-body render info, including the sun", () => {
    expect(bodyInfo("saturn").ring).toBe(true);
    expect(bodyInfo("sun").tex).toBe("sun");
    expect(RING_IN).toBe(1.24);
    expect(RING_OUT).toBe(2.27);
  });
});
