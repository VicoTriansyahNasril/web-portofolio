import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  buildPages,
  cardPath,
  clip,
  COPY_FALLBACK,
  esc,
  fallbackTags,
  headTags,
  injectHead,
  isSafeSlug,
  resetHead,
  previewImage,
  robotsTxt,
  rssXml,
  sitemapXml,
} from "./lib.mjs";
import { COPY_DEFAULTS } from "../../src/features/siteCopy/fields";
import { cardFor } from "../../src/utils/previewCard";

const SITE = "https://example.dev";
const data = {
  profile: {
    full_name: "Vico Triansyah",
    headline: "Vico Triansyah Software Engineer",
    location: "Pelabuhanratu, Kabupaten Sukabumi, Jawa Barat 43364",
    socials: [
      { name: "GitHub", url: "https://github.com/x", active: true },
      { name: "Twitter", url: "", active: false },
    ],
  },
  texts: {},
  projects: [
    {
      slug: "sifa-mobile",
      title: "SIFA <Mobile>",
      summary: "Aplikasi enterprise",
      cover_url: "",
      status: "published",
      updated_at: "2026-11-28T15:10:51Z",
    },
    {
      slug: "with-cover",
      title: "Cover",
      summary: "s",
      cover_url:
        "https://res.cloudinary.com/demo/image/upload/v1/portfolio/a.jpg",
      status: "published",
    },
    { slug: "hidden", title: "Draft", status: "draft" },
    { slug: "../etc", title: "Evil", status: "published" },
  ],
  journal: [
    {
      slug: "planet-3d",
      title: "Planet 3D",
      excerpt: 'Catatan "trackball"',
      kind: "behind-the-build",
      date: "2026-11-27",
      read_minutes: 8,
      tags: ["three.js"],
    },
  ],
};

describe("buildPages", () => {
  const { pages, siteName } = buildPages(data);
  const byPath = Object.fromEntries(pages.map((p) => [p.path, p]));

  it("makes home, journal, public projects and entries; skips drafts and unsafe slugs", () => {
    expect(pages.map((p) => p.path)).toEqual([
      "/",
      "/journal",
      "/projects/sifa-mobile",
      "/projects/with-cover",
      "/journal/planet-3d",
    ]);
    expect(siteName).toBe("Vico Triansyah");
  });

  it("titles the home page with name and role, without repeating the name", () => {
    expect(byPath["/"].title).toBe("Vico Triansyah | Software Engineer");
    expect(byPath["/"].description).toBe(
      "Software Engineer · Pelabuhanratu, Kabupaten Sukabumi",
    );
  });

  it("prefers the admin's SEO texts", () => {
    const { pages: p } = buildPages({
      ...data,
      texts: { "seo.title": "Vico *Dev*", "seo.description": "Halo **dunia**" },
    });
    expect(p[0].title).toBe("Vico Dev");
    expect(p[0].description).toBe("Halo dunia");
  });

  it("uses a cropped Cloudinary cover, else a generated card", () => {
    expect(byPath["/projects/with-cover"].image).toBe(
      "https://res.cloudinary.com/demo/image/upload/c_fill,g_auto,w_1200,h_630,f_jpg,q_auto/v1/portfolio/a.jpg",
    );
    expect(byPath["/projects/with-cover"].card).toBeUndefined();
    expect(byPath["/projects/sifa-mobile"].card?.title).toBe("SIFA <Mobile>");
  });

  it("works with no data at all", () => {
    const { pages: p } = buildPages({});
    expect(p.map((x) => x.path)).toEqual(["/", "/journal"]);
    expect(p[0].title).toBe("Portfolio");
  });
});

describe("headTags / injectHead", () => {
  const { pages, siteName } = buildPages(data);
  const project = pages.find((p) => p.path === "/projects/sifa-mobile")!;
  const tags = headTags(project, { site: SITE, siteName });

  it("escapes values and marks every tag for removal at runtime", () => {
    expect(tags).toContain(
      "<title data-pr>SIFA &lt;Mobile&gt; | Vico Triansyah</title>",
    );
    expect(tags).not.toContain("<Mobile>");
    for (const line of tags.split("\n"))
      expect(line.trim()).toMatch(/^<\w+ data-pr/);
  });

  it("points canonical, og:url and og:image at absolute URLs", () => {
    expect(tags).toContain(
      `<link data-pr rel="canonical" href="${SITE}/projects/sifa-mobile" />`,
    );
    expect(tags).toContain(`content="${SITE}/og/projects/sifa-mobile.png"`);
    expect(tags).toContain('property="og:image:width" content="1200"');
  });

  it("keeps JSON-LD from closing the script tag", () => {
    const evil = headTags(
      { ...project, jsonLd: { name: "</script><script>alert(1)" } },
      { site: SITE, siteName },
    );
    expect(evil).not.toContain("</script><script>");
    expect(evil).toContain("\\u003c/script>");
  });

  it("replaces the template title", () => {
    const html = injectHead(
      "<head><title>Portfolio</title></head>",
      "<title data-pr>X</title>",
    );
    expect(html).toBe("<head><title data-pr>X</title></head>");
    expect(() => injectHead("<head></head>", "")).toThrow();
  });

  it("can run twice: resetHead restores the original template", () => {
    const template =
      '<head>\n    <meta charset="UTF-8" />\n    <title>Portfolio</title>\n  </head>';
    const once = injectHead(
      template,
      headTags(project, { site: SITE, siteName }),
    );
    expect(resetHead(once)).toBe(template);
    expect(resetHead(template)).toBe(template);
  });

  it("gives the SPA fallback no canonical URL", () => {
    const f = fallbackTags(pages[0], { site: SITE, siteName });
    expect(f).not.toContain("canonical");
    expect(f).not.toContain("og:url");
    expect(f).toContain(`${SITE}/og/home.png`);
  });
});

describe("sitemap, rss, robots", () => {
  const { pages, siteName } = buildPages(data);
  it("lists every page with lastmod dates", () => {
    const xml = sitemapXml(SITE, pages);
    expect(xml).toContain(
      `<loc>${SITE}/journal/planet-3d</loc><lastmod>2026-11-27</lastmod>`,
    );
    expect(xml).toContain(
      `<loc>${SITE}/projects/sifa-mobile</loc><lastmod>2026-11-28</lastmod>`,
    );
    expect(xml.match(/<url>/g)).toHaveLength(pages.length);
  });
  it("builds a valid-looking, escaped RSS feed", () => {
    const xml = rssXml(SITE, { siteName, description: "d" }, data.journal);
    expect(xml).toContain(`<link>${SITE}/journal/planet-3d</link>`);
    expect(xml).toContain("Catatan &quot;trackball&quot;");
    expect(xml).toContain("<category>three.js</category>");
    expect(xml).toContain("Fri, 27 Nov 2026 00:00:00 GMT");
  });
  it("keeps crawlers out of the admin", () => {
    expect(robotsTxt(SITE)).toContain("Disallow: /admin");
    expect(robotsTxt(SITE)).toContain(`Sitemap: ${SITE}/sitemap.xml`);
  });
});

describe("helpers", () => {
  it("clips at a word boundary", () => {
    expect(clip("satu dua tiga empat lima enam", 16)).toBe("satu dua tiga…");
    expect(clip("pendek", 16)).toBe("pendek");
  });
  it("escapes HTML", () => {
    expect(esc(`<a href="x">'&'</a>`)).toBe(
      "&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;",
    );
  });
  it("accepts only plain slugs", () => {
    expect(isSafeSlug("ok-slug-2")).toBe(true);
    for (const bad of ["../x", "a/b", "Upper", "", "a--b", null])
      expect(isSafeSlug(bad)).toBe(false);
  });
  it("only crops Cloudinary images", () => {
    expect(previewImage("https://example.com/a.jpg")).toBe("");
    expect(previewImage("")).toBe("");
  });
});

describe("kept in sync with the app", () => {
  it("uses the same journal SEO default as the site text", () => {
    expect(COPY_FALLBACK["journal.seo_description"]).toBe(
      COPY_DEFAULTS["journal.seo_description"],
    );
  });
  it("talks to one backend: vercel.json /api rewrite = websocket origin", () => {
    const vercel = JSON.parse(readFileSync("vercel.json", "utf8")) as {
      rewrites: { source: string; destination: string }[];
    };
    const api = vercel.rewrites.find((r) => r.source.startsWith("/api/"))!;
    const ws = /^VITE_WS_ORIGIN=(.+)$/m.exec(
      readFileSync(".env.production", "utf8"),
    )?.[1];
    expect(new URL(ws!).host).toBe(new URL(api.destination).host);
  });
  it("puts preview cards where the app looks for them", () => {
    for (const p of ["/", "/journal", "/journal/a-b", "/projects/x"])
      expect(cardFor(p)).toBe(cardPath(p));
  });
});
