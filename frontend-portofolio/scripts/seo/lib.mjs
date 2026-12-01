/**
 * Pure helpers for the build-time prerender (scripts/prerender.mjs): page
 * metadata, sitemap, RSS and robots. Link-preview crawlers (WhatsApp,
 * LinkedIn, X, Slack …) don't run JavaScript, so every shareable page gets a
 * static HTML file with its own title, description and preview image.
 */

/** defaults mirrored from src/features/siteCopy/fields.ts (a test keeps them equal) */
export const COPY_FALLBACK = {
  "journal.seo_description": "Catatan dari perjalanan membangun.",
};

export const JOURNAL_KIND_LABEL = {
  catatan: "Catatan",
  pelajaran: "Pelajaran",
  "behind-the-build": "Di balik layar",
  rilis: "Rilis",
};

export const JOURNAL_KIND_COLOR = {
  catatan: "#93abe6",
  pelajaran: "#93c4a2",
  "behind-the-build": "#e9b35a",
  rilis: "#e39aa8",
};

const ESC = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};
export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ESC[c]);

/** a site text without its *accent* / **bold** marks and line breaks */
export const plain = (s) =>
  String(s ?? "")
    .replace(/\*\*(.+?)\*\*/g, "$1")
    .replace(/\*(\S(?:.*?\S)?)\*/g, "$1")
    .replace(/\s+/g, " ")
    .trim();

/** whitespace collapsed, cut at a word boundary to at most n characters */
export function clip(s, n) {
  const t = plain(s);
  if ([...t].length <= n) return t;
  const cut = [...t].slice(0, n - 1).join("");
  const sp = cut.lastIndexOf(" ");
  return (
    (sp > n * 0.6 ? cut.slice(0, sp) : cut).replace(/[\s,.;:—-]+$/, "") + "…"
  );
}

/** the role part of a headline that may start with the name (as in the app) */
export function roleOf(headline, name) {
  const h = String(headline ?? "").trim();
  const n = String(name ?? "").trim();
  if (!n || !h.toLowerCase().startsWith(n.toLowerCase())) return h;
  return h
    .slice(n.length)
    .replace(/^[\s,·|:–—-]+/, "")
    .trim();
}

/** "Kota, Kabupaten" without postal codes (as shortLocation in the app) */
export const shortLocation = (loc) =>
  String(loc ?? "")
    .replace(/\s*\d{4,}\s*$/, "")
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean)
    .slice(0, 2)
    .join(", ");

export const isSafeSlug = (s) =>
  typeof s === "string" &&
  s.length <= 160 &&
  /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(s);

/** Cloudinary image cropped to the 1200×630 preview size (JPEG: every crawler reads it) */
export function previewImage(url) {
  if (!url || !/^https:\/\/res\.cloudinary\.com\//.test(url)) return "";
  const [head, tail] = url.split("/upload/");
  if (!tail) return "";
  return `${head}/upload/c_fill,g_auto,w_1200,h_630,f_jpg,q_auto/${tail}`;
}

const isoDate = (s) => {
  const d = new Date(String(s ?? "").length === 10 ? `${s}T00:00:00Z` : s);
  return isNaN(+d) ? "" : d.toISOString();
};

/**
 * Every page to prerender, with its metadata and preview card. Data comes
 * from the public API; anything missing falls back to sensible text.
 */
export function buildPages({
  profile = {},
  texts = {},
  projects = [],
  journal = [],
}) {
  const name = String(profile.full_name ?? "").trim();
  const role = roleOf(profile.headline, name);
  const siteName = name || "Portfolio";
  const siteTitle =
    plain(texts["seo.title"]) ||
    [name, role].filter(Boolean).join(" | ") ||
    "Portfolio";
  const homeDesc = clip(
    texts["seo.description"] ||
      [role, shortLocation(profile.location)].filter(Boolean).join(" · ") ||
      profile.bio ||
      siteTitle,
    200,
  );
  const sameAs = (profile.socials ?? [])
    .filter((s) => s?.active !== false && /^https:\/\//.test(s?.url ?? ""))
    .map((s) => s.url);

  const pages = [
    {
      path: "/",
      title: siteTitle,
      description: homeDesc,
      type: "website",
      card: {
        eyebrow: "Portofolio",
        title: name || siteTitle,
        subtitle: role || homeDesc,
      },
      jsonLd: {
        "@context": "https://schema.org",
        "@type": "Person",
        name: name || undefined,
        jobTitle: role || undefined,
        description: homeDesc,
        image: profile.photo_url || undefined,
        sameAs: sameAs.length ? sameAs : undefined,
      },
    },
    {
      path: "/journal",
      title: `Captain's Log | ${siteName}`,
      description: clip(
        texts["journal.seo_description"] ||
          COPY_FALLBACK["journal.seo_description"],
        200,
      ),
      type: "website",
      card: {
        eyebrow: "Captain's Log",
        title: "Catatan dari perjalanan membangun",
        subtitle: `${journal.length} log tercatat`,
      },
    },
  ];

  for (const p of projects) {
    if (!isSafeSlug(p?.slug) || p.status === "draft") continue;
    const cover = previewImage(p.cover_url);
    pages.push({
      path: `/projects/${p.slug}`,
      title: `${plain(p.title)} | ${siteName}`,
      description: clip(p.summary || p.title, 200),
      type: "article",
      image: cover || undefined,
      card: cover
        ? undefined
        : {
            eyebrow: ["Project", p.role].filter(Boolean).join(" · "),
            title: plain(p.title),
            subtitle: clip(p.summary, 140),
          },
      modified: isoDate(p.updated_at),
      jsonLd: {
        "@context": "https://schema.org",
        "@type": "CreativeWork",
        name: plain(p.title),
        description: clip(p.summary || p.title, 300),
        image: cover || undefined,
        author: name ? { "@type": "Person", name } : undefined,
        dateModified: isoDate(p.updated_at) || undefined,
      },
    });
  }

  for (const e of journal) {
    if (!isSafeSlug(e?.slug)) continue;
    const kind = JOURNAL_KIND_LABEL[e.kind] ?? "Log";
    pages.push({
      path: `/journal/${e.slug}`,
      title: `${plain(e.title)} | ${siteName}`,
      description: clip(e.excerpt || e.title, 200),
      type: "article",
      card: {
        eyebrow: `Captain's Log · ${kind}`,
        title: plain(e.title),
        subtitle: [
          e.read_minutes ? `${e.read_minutes} menit baca` : "",
          ...(e.tags ?? []).slice(0, 3).map((t) => `#${t}`),
        ]
          .filter(Boolean)
          .join("  ·  "),
        accent: JOURNAL_KIND_COLOR[e.kind],
      },
      published: isoDate(e.date),
      tags: e.tags ?? [],
      jsonLd: {
        "@context": "https://schema.org",
        "@type": "BlogPosting",
        headline: plain(e.title),
        description: clip(e.excerpt || e.title, 300),
        datePublished: isoDate(e.date) || undefined,
        author: name ? { "@type": "Person", name } : undefined,
        keywords: (e.tags ?? []).join(", ") || undefined,
      },
    });
  }
  return { pages, siteName };
}

/** where a page's preview image lives: its own cover, or a generated card */
export const cardPath = (path) =>
  path === "/" ? "/og/home.png" : `/og${path}.png`;

/** the <head> tags of one page; all marked data-pr so the app can drop them */
export function headTags(page, { site, siteName }) {
  const url = site + (page.path === "/" ? "/" : page.path);
  const image = page.image || site + cardPath(page.path);
  const ld = page.jsonLd
    ? JSON.stringify(page.jsonLd, (_, v) =>
        v === undefined ? undefined : v,
      ).replace(/</g, "\\u003c")
    : "";
  const m = (attr, key, val) =>
    val ? `<meta data-pr ${attr}="${esc(key)}" content="${esc(val)}" />` : "";
  return [
    `<title data-pr>${esc(page.title)}</title>`,
    m("name", "description", page.description),
    `<link data-pr rel="canonical" href="${esc(url)}" />`,
    m("property", "og:type", page.type),
    m("property", "og:site_name", siteName),
    m("property", "og:locale", "id_ID"),
    m("property", "og:title", page.title),
    m("property", "og:description", page.description),
    m("property", "og:url", url),
    m("property", "og:image", image),
    page.image ? "" : m("property", "og:image:width", "1200"),
    page.image ? "" : m("property", "og:image:height", "630"),
    m("property", "og:image:alt", page.title),
    m("property", "article:published_time", page.published),
    m("property", "article:modified_time", page.modified),
    ...(page.tags ?? []).map((t) => m("property", "article:tag", t)),
    m("name", "twitter:card", "summary_large_image"),
    m("name", "twitter:title", page.title),
    m("name", "twitter:description", page.description),
    m("name", "twitter:image", image),
    ld ? `<script data-pr type="application/ld+json">${ld}</script>` : "",
  ]
    .filter(Boolean)
    .join("\n    ");
}

/**
 * Head of the SPA fallback (app.html): served for routes without their own
 * file (admin, pages created since the last build). Site-wide title and
 * description, no canonical/og:url so it never claims to be another page.
 */
export function fallbackTags(home, { site, siteName }) {
  const m = (attr, key, val) =>
    val ? `<meta data-pr ${attr}="${esc(key)}" content="${esc(val)}" />` : "";
  const image = site + cardPath("/");
  return [
    `<title data-pr>${esc(home.title)}</title>`,
    m("name", "description", home.description),
    m("property", "og:type", "website"),
    m("property", "og:site_name", siteName),
    m("property", "og:title", home.title),
    m("property", "og:description", home.description),
    m("property", "og:image", image),
    m("name", "twitter:card", "summary_large_image"),
    m("name", "twitter:image", image),
  ]
    .filter(Boolean)
    .join("\n    ");
}

/** undoes a previous prerender, so running it again is safe */
export const resetHead = (html) =>
  html
    .replace(/<title data-pr>[\s\S]*?<\/title>/, "<title>Portfolio</title>")
    .replace(/\s*<script data-pr[^>]*>[\s\S]*?<\/script>/g, "")
    .replace(/\s*<(?:meta|link) data-pr[^>]*\/>/g, "");

/** the template with its <title> replaced by a page's head tags */
export function injectHead(template, tags) {
  if (!/<title>[\s\S]*?<\/title>/.test(template))
    throw new Error("index.html has no <title> to replace");
  return template.replace(/<title>[\s\S]*?<\/title>/, () => tags);
}

export function sitemapXml(site, pages) {
  const urls = pages
    .map((p) => {
      const lastmod = p.modified || p.published;
      return `  <url><loc>${esc(site + p.path)}</loc>${lastmod ? `<lastmod>${lastmod.slice(0, 10)}</lastmod>` : ""}</url>`;
    })
    .join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
}

export function rssXml(site, { siteName, description }, journal) {
  const items = journal
    .filter((e) => isSafeSlug(e?.slug))
    .slice(0, 50)
    .map((e) => {
      const link = `${site}/journal/${e.slug}`;
      const date = isoDate(e.date);
      return [
        "    <item>",
        `      <title>${esc(plain(e.title))}</title>`,
        `      <link>${esc(link)}</link>`,
        `      <guid isPermaLink="true">${esc(link)}</guid>`,
        date ? `      <pubDate>${new Date(date).toUTCString()}</pubDate>` : "",
        `      <description>${esc(e.excerpt ?? "")}</description>`,
        ...(e.tags ?? []).map((t) => `      <category>${esc(t)}</category>`),
        "    </item>",
      ]
        .filter(Boolean)
        .join("\n");
    })
    .join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>${esc(`Captain's Log | ${siteName}`)}</title>
    <link>${esc(site)}/journal</link>
    <atom:link href="${esc(site)}/rss.xml" rel="self" type="application/rss+xml" />
    <description>${esc(description)}</description>
    <language>id</language>
${items}
  </channel>
</rss>
`;
}

export const robotsTxt = (site) =>
  `User-agent: *\nAllow: /\nDisallow: /admin\n\nSitemap: ${site}/sitemap.xml\n`;
