import { describe, expect, it } from "vitest";
import { holdAt, holdHeight } from "./departureGate";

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

describe("holdHeight", () => {
  // viewport 800 tall, page root starting at the top of the document
  const base = { pinEnd, viewport: 800, rootTop: 0 };

  it("cuts the page so the furthest it can scroll is the end of the pin", () => {
    // max scroll = height - viewport = pinEnd: a fast flick stops right
    // there instead of overshooting and being pulled back
    expect(holdHeight({ ...base, shown: 0.3 })).toBe(pinEnd + 800);
  });

  it("accounts for content above the page root", () => {
    expect(holdHeight({ ...base, rootTop: 40, shown: 0 })).toBe(pinEnd + 760);
  });

  it("lets the page run its full length once the van has left", () => {
    expect(holdHeight({ ...base, shown: 0.995 })).toBeNull();
  });

  it("never cuts when there is no pinned stretch (reduced motion)", () => {
    expect(holdHeight({ ...base, pinEnd: 0, shown: 0 })).toBeNull();
  });
});
