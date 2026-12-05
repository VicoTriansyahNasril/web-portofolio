import { describe, expect, it } from "vitest";
import { shownTexts, textsToSave } from "./edit";
import { COPY_DEFAULTS, COPY_SECTIONS } from "./fields";

const fields = [
  { key: "about.title", def: "Kenalan dengan\nyang *membangun.*" },
  { key: "seo.title", def: "" },
  { key: "home.available", def: "on" },
];

describe("shownTexts", () => {
  it("shows the stored text, else the default", () => {
    expect(shownTexts({ "seo.title": "Vico" }, fields)).toEqual({
      "about.title": "Kenalan dengan\nyang *membangun.*",
      "seo.title": "Vico",
      "home.available": "on",
    });
  });
});

describe("textsToSave", () => {
  it("stores only texts that differ from their default", () => {
    expect(
      textsToSave(
        {},
        {
          "about.title": "Kenalan dengan\nyang *membangun.*",
          "seo.title": "  Vico | Engineer ",
          "home.available": "off",
        },
        fields,
      ),
    ).toEqual({ "seo.title": "Vico | Engineer", "home.available": "off" });
  });

  it("drops a text emptied or set back to its default", () => {
    expect(
      textsToSave(
        { "about.title": "Lama", "seo.title": "Lama" },
        {
          "about.title": "Kenalan dengan\r\nyang *membangun.*",
          "seo.title": "",
        },
        fields,
      ),
    ).toEqual({});
  });

  it("keeps stored keys the editor doesn't list", () => {
    expect(
      textsToSave({ "skills.group.mobile.title": "HP" }, {}, fields),
    ).toEqual({ "skills.group.mobile.title": "HP" });
  });
});

describe("COPY_SECTIONS", () => {
  it("lists every default exactly once", () => {
    const keys = COPY_SECTIONS.flatMap((s) => s.fields.map((f) => f.key));
    expect([...keys].sort()).toEqual(Object.keys(COPY_DEFAULTS).sort());
  });
});
