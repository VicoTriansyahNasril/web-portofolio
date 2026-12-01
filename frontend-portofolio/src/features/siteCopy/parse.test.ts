import { describe, expect, it } from "vitest";
import { parseInline } from "./parse";

describe("parseInline", () => {
  it("keeps plain text as one run", () => {
    expect(parseInline("Yang saya kuasai.")).toEqual([
      { t: "text", s: "Yang saya kuasai." },
    ]);
  });

  it("reads *accent* and **bold**", () => {
    expect(parseInline("Setiap **planet** itu *dunia.*")).toEqual([
      { t: "text", s: "Setiap " },
      { t: "b", s: "planet" },
      { t: "text", s: " itu " },
      { t: "i", s: "dunia." },
    ]);
  });

  it("leaves a lone asterisk alone", () => {
    expect(parseInline("5 * 3 bintang")).toEqual([
      { t: "text", s: "5 * 3 bintang" },
    ]);
  });

  it("returns nothing for an empty text", () => {
    expect(parseInline("")).toEqual([]);
  });
});
