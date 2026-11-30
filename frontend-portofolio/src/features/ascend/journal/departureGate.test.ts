import { describe, expect, it } from "vitest";
import { holdAt } from "./departureGate";

// pin: the hero is held for scroll 0 … 1350
const pinEnd = 1350;

describe("holdAt", () => {
  it("lets the page move freely inside the pinned stretch", () => {
    expect(holdAt({ scrollY: 600, pinEnd, shown: 0.1 })).toBeNull();
  });

  it("holds the page at the end of the pin until the van has left", () => {
    expect(holdAt({ scrollY: 1700, pinEnd, shown: 0.6 })).toBe(pinEnd);
    expect(holdAt({ scrollY: 1351, pinEnd, shown: 0.99 })).toBe(pinEnd);
  });

  it("releases once the departure has played out", () => {
    expect(holdAt({ scrollY: 1700, pinEnd, shown: 1 })).toBeNull();
  });

  it("never holds when there is no pinned stretch (reduced motion)", () => {
    expect(holdAt({ scrollY: 1700, pinEnd: 0, shown: 0 })).toBeNull();
  });
});
