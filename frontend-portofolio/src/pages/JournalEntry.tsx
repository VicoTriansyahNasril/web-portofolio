import { useEffect, useRef } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import SEO from "@/components/ui/SEO";
import { cardFor } from "@/utils/previewCard";
import { relatedLogs } from "@/features/journal/related";
import ShareBar from "@/features/journal/components/ShareBar";
import CampScene from "@/features/ascend/journal/CampScene";
import LogSky from "@/features/ascend/journal/LogSky";
import NotFound from "./NotFound";
import {
  JOURNAL_KIND_COLOR,
  JOURNAL_KIND_LABEL,
  fmtDate,
  logNo,
  stardate,
} from "@/features/journal/format";
import type { JournalBlock } from "@/features/journal/types";
import {
  useJournalEntry,
  useJournalList,
  useJournalPreview,
} from "@/features/journal/usePublicJournal";
import { previewId } from "@/features/preview/preview";
import PreviewBanner from "@/features/preview/PreviewBanner";

const anchor = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

function Block({ b }: { b: JournalBlock }) {
  switch (b.t) {
    case "h":
      return <h2 id={anchor(b.text)}>{b.text}</h2>;
    case "quote":
      return <blockquote>{b.text}</blockquote>;
    case "list":
      return (
        <ul>
          {b.items.map((it, k) => (
            <li key={k}>{it}</li>
          ))}
        </ul>
      );
    case "code":
      return (
        <pre data-lang={b.lang}>
          <code>{b.text}</code>
        </pre>
      );
    default:
      return <p>{b.text}</p>;
  }
}

/** One journal entry, read like a page from the ship's log. */
export default function JournalEntry() {
  const { slug } = useParams<{ slug: string }>();
  const [params] = useSearchParams();
  const pid = previewId(params);
  const live = useJournalEntry(pid ? undefined : slug);
  const preview = useJournalPreview(pid);
  const { entry: e, isLoading, missing, error } = pid ? preview : live;
  // neighbours for the prev/next links come from the (cached) list
  const { list } = useJournalList();
  const i = list.findIndex((x) => x.slug === slug);
  const bar = useRef<HTMLDivElement>(null);

  useEffect(() => {
    scrollTo(0, 0);
  }, [slug]);

  // reading progress along the top edge
  useEffect(() => {
    const onScroll = () => {
      const max = document.documentElement.scrollHeight - innerHeight;
      bar.current?.style.setProperty(
        "--p",
        String(max > 0 ? Math.min(1, scrollY / max) : 0),
      );
    };
    onScroll();
    addEventListener("scroll", onScroll, { passive: true });
    return () => removeEventListener("scroll", onScroll);
  }, [slug]);

  if (missing) return <NotFound />;
  if (!e)
    return (
      <article className="lge">
        <CampScene compact className="lk-strip" />
        <p className="lge-state wrap" role="status">
          {pid && preview.denied
            ? "Pratinjau draft hanya bisa dibuka saat login sebagai admin."
            : isLoading || !error
              ? "Membuka log…"
              : "Log ini belum bisa dimuat. Coba muat ulang halaman."}
        </p>
      </article>
    );
  const newer = i > 0 ? list[i - 1] : undefined;
  const older = i >= 0 ? list[i + 1] : undefined;
  const toc = e.body.filter((b) => b.t === "h");
  const related = relatedLogs(e, list, {
    limit: 3,
    exclude: [newer?.slug, older?.slug].filter((s): s is string => !!s),
  });

  return (
    <article
      className="lge"
      style={{ ["--c" as string]: JOURNAL_KIND_COLOR[e.kind] }}
    >
      <SEO
        title={e.title}
        description={e.excerpt}
        type="article"
        image={cardFor(`/journal/${e.slug}`)}
      />
      {pid && <PreviewBanner draft={!e.published} adminPath="/admin/journal" />}
      <div className="lge-bar" ref={bar} aria-hidden="true" />

      <CampScene compact className="lk-strip" />
      <div className="lg-body">
        <LogSky aurora={0.45} />
        <header className="lge-head wrap">
          <Link to="/journal" className="lge-back">
            ← Semua log
          </Link>
          <div className="lge-stamp">
            <span>LOG #{logNo(e.id)}</span>
            <span>{stardate(e.date)}</span>
            <span className="k">{JOURNAL_KIND_LABEL[e.kind]}</span>
          </div>
          <h1>{e.title}</h1>
          <p className="lge-lead">{e.excerpt}</p>
          <div className="lge-meta">
            <span>{fmtDate(e.date)}</span>
            <span>{e.read_minutes} menit baca</span>
            {e.tags.map((t) => (
              <Link
                key={t}
                to={`/journal?tag=${encodeURIComponent(t)}`}
                className="lge-tag"
              >
                #{t}
              </Link>
            ))}
          </div>
        </header>

        <div className="lge-grid wrap">
          <div className="lge-body">
            {e.body.map((b, k) => (
              <Block b={b} key={k} />
            ))}
            <p className="lge-end mono">— akhir log #{logNo(e.id)} —</p>
            <ShareBar
              url={`${location.origin}/journal/${e.slug}`}
              title={e.title}
            />
          </div>
          {toc.length > 1 && (
            <aside className="lge-toc" aria-label="Isi log">
              <span className="mono">Di log ini</span>
              {toc.map((h) => (
                <a key={h.text} href={`#${anchor(h.text)}`}>
                  {h.text}
                </a>
              ))}
            </aside>
          )}
        </div>

        {related.length > 0 && (
          <section className="lge-related wrap" aria-label="Log terkait">
            <span className="mono">Log terkait</span>
            <ul>
              {related.map((r) => (
                <li
                  key={r.id}
                  style={{ ["--c" as string]: JOURNAL_KIND_COLOR[r.kind] }}
                >
                  <Link to={`/journal/${r.slug}`}>
                    <small>
                      {JOURNAL_KIND_LABEL[r.kind]} · {r.read_minutes} mnt
                    </small>
                    <b>{r.title}</b>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        <nav className="lge-nav wrap" aria-label="Log lain">
          {older ? (
            <Link to={`/journal/${older.slug}`}>
              <span className="mono">← Log sebelumnya</span>
              <b>{older.title}</b>
            </Link>
          ) : (
            <span />
          )}
          {newer ? (
            <Link to={`/journal/${newer.slug}`} className="r">
              <span className="mono">Log berikutnya →</span>
              <b>{newer.title}</b>
            </Link>
          ) : (
            <span />
          )}
        </nav>
      </div>
    </article>
  );
}
