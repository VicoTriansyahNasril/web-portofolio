import { describe as suite, expect, it, vi } from "vitest";
import { describe, newReporterState, report } from "./errorReporter";

suite("describe", () => {
  it("keeps message and stack of real errors", () => {
    const err = new TypeError("x is undefined");
    expect(describe(err)).toEqual({
      message: "x is undefined",
      stack: err.stack,
    });
    expect(describe("plain string")).toEqual({
      message: "plain string",
      stack: "",
    });
  });

  it("skips noise", () => {
    expect(describe(null)).toBeNull();
    expect(
      describe({ isAxiosError: true, message: "Network Error" }),
    ).toBeNull();
    expect(describe({ name: "AbortError", message: "aborted" })).toBeNull();
    expect(describe({ message: "  " })).toBeNull();
    expect(
      describe({ message: "boom", stack: "at x (chrome-extension://a/b.js)" }),
    ).toBeNull();
  });

  it("caps long fields", () => {
    const d = describe({ message: "m".repeat(900), stack: "s".repeat(9000) })!;
    expect(d.message).toHaveLength(500);
    expect(d.stack).toHaveLength(4000);
  });
});

suite("report", () => {
  it("sends each distinct error once, with the page path", () => {
    const send = vi.fn();
    const s = newReporterState();
    const err = new Error("boom");
    report(err, s, send, "/journal");
    report(err, s, send, "/journal");
    expect(send).toHaveBeenCalledTimes(1);
    expect(JSON.parse(send.mock.calls[0][0] as string)).toMatchObject({
      message: "boom",
      path: "/journal",
    });
  });

  it("stops after a handful of reports per page load", () => {
    const send = vi.fn();
    const s = newReporterState();
    for (let i = 0; i < 30; i++) report(new Error(`e${i}`), s, send, "/");
    expect(send).toHaveBeenCalledTimes(8);
  });
});
