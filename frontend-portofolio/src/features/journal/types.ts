/** Journal ("Captain's Log") as served by /api/journal (snake_case JSON). */
export type JournalKind =
  "catatan" | "pelajaran" | "behind-the-build" | "rilis";

/** article body as simple blocks */
export type JournalBlock =
  | { t: "p"; text: string }
  | { t: "h"; text: string }
  | { t: "quote"; text: string }
  | { t: "list"; items: string[] }
  | { t: "code"; lang?: string; text: string };

export interface JournalListItem {
  id: number;
  slug: string;
  title: string;
  excerpt: string;
  kind: JournalKind;
  /** "YYYY-MM-DD" */
  date: string;
  read_minutes: number;
  tags: string[];
  published: boolean;
  created_at: string;
  updated_at: string;
}

export interface JournalEntry extends JournalListItem {
  body: JournalBlock[];
}

/** POST/PUT body for the admin API (read_minutes 0 = computed by the server) */
export type JournalInput = Pick<
  JournalEntry,
  | "slug"
  | "title"
  | "excerpt"
  | "kind"
  | "date"
  | "read_minutes"
  | "tags"
  | "body"
  | "published"
>;

export const JOURNAL_KINDS: JournalKind[] = [
  "catatan",
  "pelajaran",
  "behind-the-build",
  "rilis",
];
