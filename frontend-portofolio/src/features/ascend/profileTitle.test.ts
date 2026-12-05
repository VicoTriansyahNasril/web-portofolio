import { describe, expect, it } from "vitest";
import { heroTitle, roleOf } from "./useAscendData";

const NAME = "Vico Triansyah Nasril";

describe("roleOf", () => {
  it("keeps a plain role", () => {
    expect(roleOf("Software Engineer", NAME)).toBe("Software Engineer");
  });
  it("drops the name when the headline starts with it", () => {
    expect(roleOf(`${NAME} Software Engineer`, NAME)).toBe("Software Engineer");
    expect(roleOf(`${NAME}, Software Engineer`, NAME)).toBe(
      "Software Engineer",
    );
    expect(roleOf(`${NAME} — Software Engineer`, NAME)).toBe(
      "Software Engineer",
    );
    expect(roleOf(`vico triansyah nasril software engineer`, NAME)).toBe(
      "software engineer",
    );
  });
  it("is empty when the headline is only the name or missing", () => {
    expect(roleOf(NAME, NAME)).toBe("");
    expect(roleOf(undefined, NAME)).toBe("");
  });
});

describe("heroTitle", () => {
  it("puts the name before the role", () => {
    expect(heroTitle(NAME, "Software Engineer")).toBe(
      `${NAME} Software Engineer`,
    );
  });
  it("never repeats the name", () => {
    expect(heroTitle(NAME, `${NAME} Software Engineer`)).toBe(
      `${NAME} Software Engineer`,
    );
  });
  it("falls back to whichever is set", () => {
    expect(heroTitle(NAME, "")).toBe(NAME);
    expect(heroTitle("", "Software Engineer")).toBe("Software Engineer");
  });
});
