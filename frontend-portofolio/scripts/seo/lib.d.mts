/** Types for lib.mjs (the build-time prerender helpers). */

export interface PreviewCard {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  footer?: string;
  accent?: string;
}

export interface Page {
  path: string;
  title: string;
  description: string;
  type: "website" | "article";
  image?: string;
  card?: PreviewCard;
  published?: string;
  modified?: string;
  tags?: string[];
  jsonLd?: Record<string, unknown>;
}

export interface SiteData {
  profile?: Record<string, unknown>;
  texts?: Record<string, string>;
  projects?: Array<Record<string, unknown>>;
  journal?: Array<Record<string, unknown>>;
}

export const COPY_FALLBACK: Record<"journal.seo_description", string>;
export const JOURNAL_KIND_LABEL: Record<string, string>;
export const JOURNAL_KIND_COLOR: Record<string, string>;
export function esc(s: unknown): string;
export function plain(s: unknown): string;
export function clip(s: unknown, n: number): string;
export function roleOf(headline?: string, name?: string): string;
export function shortLocation(loc?: string): string;
export function isSafeSlug(s: unknown): boolean;
export function previewImage(url?: string): string;
export function buildPages(data: SiteData): { pages: Page[]; siteName: string };
export function cardPath(path: string): string;
export function headTags(
  page: Page,
  opts: { site: string; siteName: string },
): string;
export function fallbackTags(
  home: Page,
  opts: { site: string; siteName: string },
): string;
export function resetHead(html: string): string;
export function injectHead(template: string, tags: string): string;
export function sitemapXml(site: string, pages: Page[]): string;
export function rssXml(
  site: string,
  meta: { siteName: string; description: string },
  journal: Array<Record<string, unknown>>,
): string;
export function robotsTxt(site: string): string;
