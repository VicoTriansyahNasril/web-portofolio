import type { JournalKind } from "@/features/journal/types";

/** stop markers: tent (note), signpost (lesson), wrench (behind the build), flag (release) */
const ICON: Record<JournalKind, string> = {
  catatan: "M2.5 13.5 8 3l5.5 10.5zM8 3v10.5M6.2 13.5 8 9.6l1.8 3.9",
  pelajaran:
    "M8 1.8v12.4M8 3.6h4.6l1.6 1.7-1.6 1.7H8M8 8.2H3.4L1.8 9.9l1.6 1.7H8M5.6 14.2h4.8",
  "behind-the-build":
    "M10.6 2.4a3.1 3.1 0 0 0-3.9 3.9L2.4 10.6a1.5 1.5 0 0 0 2.1 2.1l4.3-4.3a3.1 3.1 0 0 0 3.9-3.9l-1.9 1.9-1.7-.4-.4-1.7z",
  rilis: "M3.4 14.4V1.8M3.4 2.4h8.4l-1.9 2.7 1.9 2.7H3.4",
};

export default function StopIcon({ kind }: { kind: JournalKind }) {
  return (
    <span className="lg-stop">
      <svg viewBox="0 0 16 16" aria-hidden="true">
        <path d={ICON[kind]} />
      </svg>
    </span>
  );
}
