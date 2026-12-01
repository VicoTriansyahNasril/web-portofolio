import { describe, expect, it } from "vitest";
import { previewHref, previewId, statusOf } from "./preview";

describe("previewId", () => {
  it("reads a positive numeric id", () => {
    expect(previewId(new URLSearchParams("preview=12"))).toBe(12);
  });
  it("ignores anything else", () => {
    for (const q of [
      "",
      "preview=",
      "preview=0",
      "preview=-1",
      "preview=1e3",
      "preview=abc",
      "preview=12345678901",
    ])
      expect(previewId(new URLSearchParams(q))).toBeNull();
  });
});

describe("helpers", () => {
  it("builds preview links and reads error statuses", () => {
    expect(previewHref("/journal/x", 3)).toBe("/journal/x?preview=3");
    expect(statusOf({ response: { status: 401 } })).toBe(401);
    expect(statusOf(new Error("x"))).toBeUndefined();
  });
});
