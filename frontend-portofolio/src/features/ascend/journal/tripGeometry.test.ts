import { describe, expect, it } from "vitest";
import {
  driveAt,
  monthSigns,
  nearestStop,
  stepStop,
  tripLayout,
} from "./tripGeometry";

const lay = tripLayout({
  count: 3,
  gap: 500,
  start: 300,
  tail: 400,
  exit: 600,
});

describe("tripLayout", () => {
  it("puts a stop for every log, newest first, a gap apart", () => {
    expect(lay.stops).toEqual([300, 800, 1300]);
  });

  it("runs on past the last stop to the end of the road, then out of frame", () => {
    expect(lay.end).toBe(1700);
    expect(lay.last).toBe(2300);
    expect(lay.points).toEqual([0, 300, 800, 1300, 1700, 2300]);
  });

  it("has no stops (but still a road) when there are no logs", () => {
    const empty = tripLayout({
      count: 0,
      gap: 500,
      start: 300,
      tail: 400,
      exit: 0,
    });
    expect(empty.stops).toEqual([]);
    expect(empty.points).toEqual([0, 700, 700]);
  });
});

describe("driveAt", () => {
  it("lands exactly on every stop at its own scroll distance", () => {
    for (const p of lay.points) expect(driveAt(p, lay.points)).toBeCloseTo(p);
  });

  it("clamps before the start and after the end", () => {
    expect(driveAt(-50, lay.points)).toBe(0);
    expect(driveAt(99999, lay.points)).toBe(2300);
  });

  it("never drives backwards while scrolling forwards", () => {
    let prev = -1;
    for (let s = 0; s <= 2300; s += 7) {
      const v = driveAt(s, lay.points);
      expect(v).toBeGreaterThanOrEqual(prev);
      prev = v;
    }
  });

  it("eases into each stop: slow beside the sign, quick between", () => {
    const near = driveAt(810, lay.points) - driveAt(800, lay.points);
    const mid = driveAt(1060, lay.points) - driveAt(1050, lay.points);
    expect(near).toBeLessThan(5);
    expect(mid).toBeGreaterThan(15);
  });
});

describe("nearestStop", () => {
  it("is the stop the van is beside", () => {
    expect(nearestStop(790, lay.stops, 500)).toBe(1);
    expect(nearestStop(1300, lay.stops, 500)).toBe(2);
  });

  it("is none on the open road between stops", () => {
    expect(nearestStop(1050, lay.stops, 500)).toBe(-1);
    expect(nearestStop(0, lay.stops, 500)).toBe(-1);
  });
});

describe("monthSigns", () => {
  it("puts a sign where the month changes, between the two stops", () => {
    const months = ["Desember 2026", "Desember 2026", "November 2026"];
    expect(monthSigns(months, lay.stops)).toEqual([
      { x: 150, label: "Desember 2026" },
      { x: 1050, label: "November 2026" },
    ]);
  });
});

describe("stepStop", () => {
  it("goes on to the next stop ahead", () => {
    expect(stepStop(0, 1, lay)).toBe(300);
    expect(stepStop(300, 1, lay)).toBe(800);
    expect(stepStop(500, 1, lay)).toBe(800);
  });

  it("goes back to the stop behind", () => {
    expect(stepStop(800, -1, lay)).toBe(300);
    expect(stepStop(1000, -1, lay)).toBe(800);
  });

  it("past the last stop drives out to the end; before the first, back to the start", () => {
    expect(stepStop(1300, 1, lay)).toBe(2300);
    expect(stepStop(2300, 1, lay)).toBe(2300);
    expect(stepStop(300, -1, lay)).toBe(0);
    expect(stepStop(0, -1, lay)).toBe(0);
  });
});
