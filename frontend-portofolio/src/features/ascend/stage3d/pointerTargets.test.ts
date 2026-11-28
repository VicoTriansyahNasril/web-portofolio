import { afterEach, describe, expect, it } from "vitest";
import { isControl, ownsPointer } from "./pointerTargets";

afterEach(() => {
  document.body.innerHTML = "";
});

const el = (html: string) => {
  document.body.insertAdjacentHTML("beforeend", html);
  return document.body.lastElementChild!;
};

describe("ownsPointer", () => {
  it("lets overlays above the page keep the pointer (intro, lightbox, dialogs)", () => {
    expect(
      ownsPointer(
        el('<div class="intro"><span></span></div>').firstElementChild,
      ),
    ).toBe(true);
    expect(ownsPointer(el("<div data-overlay></div>"))).toBe(true);
    expect(ownsPointer(el('<div role="dialog"></div>'))).toBe(true);
  });
  it("lets page controls, project panels and the nav keep the pointer", () => {
    expect(ownsPointer(el("<a href='#'>x</a>"))).toBe(true);
    expect(
      ownsPointer(el("<div data-panel><p></p></div>").firstElementChild),
    ).toBe(true);
    expect(ownsPointer(el('<nav class="nav"></nav>'))).toBe(true);
  });
  it("leaves plain page content and the window to the planet", () => {
    expect(ownsPointer(el("<p>text</p>"))).toBe(false);
    expect(ownsPointer(window)).toBe(false);
  });
});

describe("isControl", () => {
  it("is true for links and buttons only", () => {
    expect(isControl(el("<button></button>"))).toBe(true);
    expect(isControl(el("<div data-panel></div>"))).toBe(false);
  });
});
