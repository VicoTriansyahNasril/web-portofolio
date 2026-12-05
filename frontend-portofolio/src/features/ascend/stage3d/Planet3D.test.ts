import { afterEach, describe, expect, it, vi } from "vitest";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import Planet3D from "./Planet3D";
import { isScrollLocked } from "./scrollLock";

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root | null = null;
afterEach(() => {
  act(() => root?.unmount());
  root = null;
  document.body.innerHTML = "";
});

function mount() {
  vi.spyOn(console, "error").mockImplementation(() => {}); // jsdom: no canvas / WebGL
  const asc = document.createElement("div");
  asc.className = "asc";
  const host = document.createElement("div");
  asc.append(host);
  document.body.append(asc);
  root = createRoot(host);
  act(() =>
    root!.render(
      createElement(Planet3D, { body: "saturn", label: "EduTracer" }),
    ),
  );
  return asc;
}

describe("Planet3D", () => {
  it("renders the planet with its 2D fallback canvas", () => {
    const asc = mount();
    expect(asc.querySelector(".dplanet canvas")).not.toBeNull();
  });
  it("puts the inspect controls in the page root so fixed positioning works", () => {
    const asc = mount();
    expect(asc.querySelector(":scope > .inspect-bar")).not.toBeNull();
    expect(
      asc.querySelector(":scope > [data-inspect]")?.getAttribute("aria-label"),
    ).toBe("Putar planet EduTracer");
  });
  it("releases the scroll lock when unmounted", () => {
    mount();
    act(() => root!.unmount());
    root = null;
    expect(isScrollLocked()).toBe(false);
  });
});
