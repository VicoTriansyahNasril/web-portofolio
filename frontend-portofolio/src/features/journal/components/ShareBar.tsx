import { useState } from "react";
import { shareLinks } from "../related";

/** Share a page: the system share sheet where there is one, else copy, plus the usual networks. */
export default function ShareBar({
  url,
  title,
}: {
  url: string;
  title: string;
}) {
  const [copied, setCopied] = useState(false);
  const canShare = typeof navigator !== "undefined" && !!navigator.share;

  const share = async () => {
    if (canShare) {
      try {
        await navigator.share({ title, url });
      } catch {
        /* closed the sheet */
      }
      return;
    }
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      /* clipboard blocked: the network links still work */
    }
  };

  return (
    <div className="lge-share" aria-label="Bagikan log ini">
      <span className="mono">Bagikan</span>
      <button type="button" onClick={() => void share()}>
        {canShare ? "Bagikan…" : copied ? "Tautan tersalin ✓" : "Salin tautan"}
      </button>
      {shareLinks(url, title).map((l) => (
        <a key={l.name} href={l.href} target="_blank" rel="noopener noreferrer">
          {l.name} ↗
        </a>
      ))}
    </div>
  );
}
