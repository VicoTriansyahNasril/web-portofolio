import { describe, expect, it } from "vitest";
import { relatedLogs, shareLinks, withTag } from "./related";

const log = (slug: string, kind: string, date: string, tags: string[]) => ({
  slug,
  kind: kind as "catatan",
  date,
  tags,
});
const current = log("now", "pelajaran", "2026-11-20", ["go", "websocket"]);
const list = [
  current,
  log("same-kind", "pelajaran", "2026-11-25", []),
  log("one-tag", "rilis", "2026-11-01", ["Go"]),
  log("two-tags", "catatan", "2026-10-01", ["go", "websocket"]),
  log("unrelated", "rilis", "2026-11-30", ["css"]),
  log("one-tag-newer", "rilis", "2026-11-10", ["websocket"]),
];

describe("relatedLogs", () => {
  it("ranks by shared tags, then kind, then date; skips unrelated", () => {
    expect(relatedLogs(current, list, { limit: 5 }).map((e) => e.slug)).toEqual(
      ["two-tags", "one-tag-newer", "one-tag", "same-kind"],
    );
  });
  it("leaves out the current log, excluded ones and respects the limit", () => {
    expect(
      relatedLogs(current, list, { limit: 2, exclude: ["two-tags"] }).map(
        (e) => e.slug,
      ),
    ).toEqual(["one-tag-newer", "one-tag"]);
  });
  it("returns nothing when nothing is related", () => {
    expect(
      relatedLogs(log("x", "behind-the-build", "2026-01-01", ["zzz"]), list),
    ).toEqual([]);
  });
});

describe("withTag", () => {
  it("matches tags case-insensitively", () => {
    expect(withTag(list, "GO").map((e) => e.slug)).toEqual([
      "now",
      "one-tag",
      "two-tags",
    ]);
  });
});

describe("shareLinks", () => {
  it("encodes the url and title", () => {
    const links = shareLinks("https://a.dev/journal/x?y=1", "Judul & cerita");
    expect(links.map((l) => l.name)).toEqual(["LinkedIn", "X", "WhatsApp"]);
    expect(links[0].href).toContain(
      "url=https%3A%2F%2Fa.dev%2Fjournal%2Fx%3Fy%3D1",
    );
    expect(links[1].href).toContain("text=Judul%20%26%20cerita");
    expect(decodeURIComponent(links[2].href.split("text=")[1])).toBe(
      "Judul & cerita https://a.dev/journal/x?y=1",
    );
  });
});
