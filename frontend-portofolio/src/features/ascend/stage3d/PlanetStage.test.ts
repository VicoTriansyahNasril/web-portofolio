import { describe, expect, it, vi } from "vitest";
import { PlanetStage } from "./PlanetStage";
import { bodyExtent } from "../engine/bodies";

describe("PlanetStage", () => {
  it("reports unavailable without WebGL so the page keeps the 2D planets", () => {
    const warn = vi.spyOn(console, "error").mockImplementation(() => {});
    const canvas = document.createElement("canvas");
    expect(PlanetStage.create(canvas)).toBeNull();
    warn.mockRestore();
  });
  it("gives every body room for its ring, moons and atmosphere", () => {
    expect(bodyExtent("saturn")).toBeGreaterThan(2.27);
    expect(bodyExtent("jupiter")).toBeGreaterThan(3.4);
    expect(bodyExtent("mars")).toBeGreaterThan(1.05);
  });
});
