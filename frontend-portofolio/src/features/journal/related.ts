import type { JournalListItem } from "./types";

type Item = Pick<JournalListItem, "slug" | "kind" | "date" | "tags">;

/**
 * Logs worth reading after `current`: each shared tag counts 2, the same
 * kind 1; ties go to the newer log. Logs with nothing in common are left
 * out, and so are the ones already linked as previous/next.
 */
export function relatedLogs<T extends Item>(
  current: Item,
  list: T[],
  { limit = 3, exclude = [] as string[] } = {},
): T[] {
  const tags = new Set(current.tags.map((t) => t.toLowerCase()));
  return list
    .filter((e) => e.slug !== current.slug && !exclude.includes(e.slug))
    .map((e) => ({
      e,
      score:
        2 * e.tags.filter((t) => tags.has(t.toLowerCase())).length +
        (e.kind === current.kind ? 1 : 0),
    }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score || b.e.date.localeCompare(a.e.date))
    .slice(0, limit)
    .map((x) => x.e);
}

/** share targets for a page (opened in a new tab) */
export function shareLinks(url: string, title: string) {
  const u = encodeURIComponent(url);
  const t = encodeURIComponent(title);
  return [
    {
      name: "LinkedIn",
      href: `https://www.linkedin.com/sharing/share-offsite/?url=${u}`,
    },
    { name: "X", href: `https://x.com/intent/post?url=${u}&text=${t}` },
    {
      name: "WhatsApp",
      href: `https://wa.me/?text=${encodeURIComponent(`${title} ${url}`)}`,
    },
  ];
}

/** logs carrying a tag (case-insensitive) */
export const withTag = <T extends Pick<Item, "tags">>(list: T[], tag: string) =>
  list.filter((e) => e.tags.some((t) => t.toLowerCase() === tag.toLowerCase()));
