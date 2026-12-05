import { describe, expect, it } from "vitest";
import { reconnectDelay } from "./websocket";

describe("reconnectDelay", () => {
  it("doubles per attempt around the base, capped at 30 s", () => {
    const mid = () => 0.5; // jitter factor 1.0
    expect(reconnectDelay(0, mid)).toBe(1000);
    expect(reconnectDelay(1, mid)).toBe(2000);
    expect(reconnectDelay(3, mid)).toBe(8000);
    expect(reconnectDelay(10, mid)).toBe(30_000);
  });

  it("spreads tabs over ±50 %", () => {
    expect(reconnectDelay(2, () => 0)).toBe(2000);
    expect(reconnectDelay(2, () => 0.999)).toBeLessThan(6000);
    expect(reconnectDelay(2, () => 0.999)).toBeGreaterThan(5900);
  });
});
