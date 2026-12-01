import type { JournalKind } from "./types";

export const JOURNAL_KIND_LABEL: Record<JournalKind, string> = {
  catatan: "Catatan",
  pelajaran: "Pelajaran",
  "behind-the-build": "Di balik layar",
  rilis: "Rilis",
};

export const JOURNAL_KIND_COLOR: Record<JournalKind, string> = {
  catatan: "var(--slate)",
  pelajaran: "var(--sage)",
  "behind-the-build": "var(--amber)",
  rilis: "var(--rose)",
};

/** "SD 2026.331": year + day-of-year, the log's stardate */
export function stardate(iso: string) {
  const d = new Date(iso + "T00:00:00");
  const start = new Date(d.getFullYear(), 0, 0);
  const day = Math.round((+d - +start) / 86400000);
  return `SD ${d.getFullYear()}.${String(day).padStart(3, "0")}`;
}

export const fmtDate = (iso: string) =>
  new Date(iso + "T00:00:00").toLocaleDateString("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });

export const logNo = (id: number) => String(id).padStart(3, "0");

/** "Desember 2026": the month a log falls in */
export const monthKey = (iso: string) =>
  new Date(iso + "T00:00:00").toLocaleDateString("id-ID", {
    month: "long",
    year: "numeric",
  });
