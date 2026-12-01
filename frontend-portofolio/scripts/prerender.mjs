#!/usr/bin/env node
/**
 * Runs after `vite build`. Fetches the public API and writes, into dist/:
 *  - one static HTML file per shareable page (home, /journal, every project
 *    and journal entry) with its own title, description, canonical URL,
 *    Open Graph / Twitter tags and JSON-LD, in directory form
 *    (dist/projects/<slug>/index.html) so Vercel serves it before the SPA
 *    fallback; pages without a file still fall back to the SPA;
 *  - a 1200×630 preview card per page without its own image (dist/og/…);
 *  - app.html: the SPA fallback for every other route, with site-wide
 *    metadata and no canonical URL;
 *  - sitemap.xml, rss.xml and robots.txt.
 *
 * Link-preview crawlers don't run JavaScript and give up long before a
 * sleeping free Render instance wakes up, so baking this at build time is
 * what makes shared links look right. The backend triggers a new Vercel
 * build (deploy hook) after content changes.
 *
 * Env:
 *   PRERENDER_API_URL  API origin (default: the /api rewrite in vercel.json on
 *                      Vercel, http://localhost:8080 elsewhere); "off" skips
 *   SITE_URL           public origin (default: Vercel's production domain)
 *   PRERENDER_STRICT=1 fail the build when the API can't be reached
 *
 * Never fails the build otherwise: without data it still writes generic
 * metadata, robots.txt and a minimal sitemap, and says so loudly.
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  buildPages,
  cardPath,
  COPY_FALLBACK,
  fallbackTags,
  headTags,
  injectHead,
  resetHead,
  robotsTxt,
  rssXml,
  sitemapXml,
} from "./seo/lib.mjs";
import { renderCard } from "./seo/og.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dist = path.join(root, "dist");
const onVercel = !!process.env.VERCEL;
const log = (...a) => console.log("[prerender]", ...a);
const warn = (...a) => console.warn("[prerender] WARNING:", ...a);

async function apiOrigin() {
  const env = process.env.PRERENDER_API_URL;
  if (env) return env === "off" ? "" : env.replace(/\/+$/, "");
  if (!onVercel) return "http://localhost:8080";
  // single source of truth: the backend the site already proxies /api to
  const cfg = JSON.parse(
    await readFile(path.join(root, "vercel.json"), "utf8"),
  );
  const api = (cfg.rewrites ?? []).find((r) => r.source?.startsWith("/api/"));
  return api ? new URL(api.destination.replace(/:path\*.*/, "")).origin : "";
}

function siteOrigin() {
  const env =
    process.env.SITE_URL ||
    process.env.VERCEL_PROJECT_PRODUCTION_URL ||
    process.env.VERCEL_URL;
  if (!env) return "http://localhost:4173";
  return (/^https?:\/\//.test(env) ? env : `https://${env}`).replace(
    /\/+$/,
    "",
  );
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** GET JSON; a free Render instance may need up to a minute to wake up */
async function getJSON(origin, p, { tries, timeout }) {
  let last;
  for (let i = 1; i <= tries; i++) {
    try {
      const res = await fetch(origin + p, {
        signal: AbortSignal.timeout(timeout),
        headers: { accept: "application/json" },
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } catch (err) {
      last = err;
      if (i < tries) await sleep(Math.min(15_000, 2_000 * i));
    }
  }
  throw new Error(`${p}: ${last?.message ?? last}`);
}

async function loadData(origin) {
  if (!origin) return null;
  const opts = onVercel
    ? { tries: 5, timeout: 30_000 }
    : { tries: 1, timeout: 4_000 };
  try {
    // wake the backend once, then fetch everything in parallel
    await getJSON(origin, "/health", opts);
    const quick = { tries: 3, timeout: 20_000 };
    const [profile, copy, projects, journal] = await Promise.all([
      getJSON(origin, "/api/profile", quick),
      getJSON(origin, "/api/site-copy", quick).catch(() => ({ texts: {} })),
      getJSON(origin, "/api/projects", quick),
      getJSON(origin, "/api/journal", quick),
    ]);
    return {
      profile: profile ?? {},
      texts: copy?.texts ?? {},
      projects: Array.isArray(projects) ? projects : (projects?.data ?? []),
      journal: Array.isArray(journal) ? journal : (journal?.data ?? []),
    };
  } catch (err) {
    warn(
      `API ${origin} unreachable (${err.message}); writing generic metadata only.`,
    );
    return null;
  }
}

async function write(rel, content) {
  const file = path.join(dist, rel);
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, content);
}

async function main() {
  const template = resetHead(
    await readFile(path.join(dist, "index.html"), "utf8"),
  );
  const site = siteOrigin();
  const origin = await apiOrigin();
  const data = await loadData(origin);
  if (!data && process.env.PRERENDER_STRICT === "1")
    throw new Error("API unreachable and PRERENDER_STRICT=1");

  const { pages, siteName } = buildPages(data ?? {});
  const footer = site.replace(/^https?:\/\//, "");
  let cards = 0;
  for (const page of pages) {
    const file =
      page.path === "/" ? "index.html" : `${page.path.slice(1)}/index.html`;
    await write(file, injectHead(template, headTags(page, { site, siteName })));
    if (!page.image && page.card) {
      try {
        await write(
          cardPath(page.path).slice(1),
          await renderCard({ ...page.card, footer: `${siteName} · ${footer}` }),
        );
        cards++;
      } catch (err) {
        warn(`preview card for ${page.path} failed: ${err.message}`);
      }
    }
  }
  // SPA fallback for every other route (vercel.json rewrites to /app.html)
  await write(
    "app.html",
    injectHead(template, fallbackTags(pages[0], { site, siteName })),
  );
  await write("sitemap.xml", sitemapXml(site, pages));
  await write("robots.txt", robotsTxt(site));
  await write(
    "rss.xml",
    rssXml(
      site,
      {
        siteName,
        description:
          data?.texts?.["journal.seo_description"] ||
          COPY_FALLBACK["journal.seo_description"],
      },
      data?.journal ?? [],
    ),
  );
  log(
    `${pages.length} pages, ${cards} preview cards, sitemap, rss and robots for ${site}${data ? "" : " (generic: no API data)"}`,
  );
}

main().catch((err) => {
  console.error("[prerender] failed:", err);
  process.exit(1);
});
