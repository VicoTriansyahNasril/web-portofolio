import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import SEO from "@/components/ui/SEO";
import CampScene from "@/features/ascend/journal/CampScene";
import LogSky from "@/features/ascend/journal/LogSky";
import {
  JOURNAL_KIND_COLOR,
  JOURNAL_KIND_LABEL,
  fmtDate,
  logNo,
  stardate,
} from "@/features/journal/format";
import { JOURNAL_KINDS, type JournalKind } from "@/features/journal/types";
import { useJournalList } from "@/features/journal/usePublicJournal";

const KINDS = JOURNAL_KINDS;

const monthKey = (iso: string) =>
  new Date(iso + "T00:00:00").toLocaleDateString("id-ID", {
    month: "long",
    year: "numeric",
  });

/** Public journal index ("Captain's Log"): its own page, outside the orbit scroll. */
export default function Journal() {
  const { list: all, isLoading, error, retry } = useJournalList();
  const [kind, setKind] = useState<JournalKind | "all">("all");

  useEffect(() => {
    scrollTo(0, 0);
  }, []);

  const shown = kind === "all" ? all : all.filter((e) => e.kind === kind);
  const groups = useMemo(() => {
    const m = new Map<string, typeof shown>();
    for (const e of shown) {
      const k = monthKey(e.date);
      m.set(k, [...(m.get(k) || []), e]);
    }
    return [...m.entries()];
  }, [shown]);

  return (
    <div className="lg">
      <SEO
        title="Captain's Log"
        description="Catatan dari perjalanan membangun."
      />
      <section className="lk-hero">
        <CampScene className="lk-canvas" />
        <div className="lk-shade" aria-hidden="true" />

        <div className="lk-card">
          <div className="lk-thumbs">
            {all.slice(0, 2).map((e) => (
              <Link
                key={e.id}
                to={`/journal/${e.slug}`}
                style={{ ["--c" as string]: JOURNAL_KIND_COLOR[e.kind] }}
              >
                <span className="lk-thumb">
                  <b>#{logNo(e.id)}</b>
                  <i>{JOURNAL_KIND_LABEL[e.kind]}</i>
                </span>
                <small>{e.title}</small>
              </Link>
            ))}
          </div>
          <p>
            Log terbaru dari perjalanan — catatan pendek tentang keputusan,
            jalan buntu, dan hal kecil yang membuat aplikasi terasa hidup.
          </p>
        </div>

        <h1 className="lk-title">
          Catat —
          <br />
          Pelajari — Ulangi
        </h1>
        <div className="lk-cta">
          <p>
            Keputusan, jalan buntu, dan pelajaran di balik setiap planet.
            Ditulis di malam yang tenang, dibaca kapan saja.
          </p>
          <button
            type="button"
            onClick={() =>
              document
                .getElementById("log-list")
                ?.scrollIntoView({ behavior: "smooth" })
            }
          >
            Mulai membaca ↓
          </button>
        </div>
        <span className="lk-stat l mono">
          ◎ {all.length} log tercatat
          {all[0] && <> · {stardate(all[0].date)}</>}
        </span>
        <span className="lk-stat r mono">
          {all.reduce((s, e) => s + e.read_minutes, 0)} menit bacaan
        </span>
      </section>

      <div className="lg-body">
        <LogSky />
        <div className="wrap" id="log-list">
          <span className="mono">Captain's Log</span>
          <h2 className="lg-h2">
            Semua catatan, <i>terbaru dulu.</i>
          </h2>
        </div>

        <div className="wrap">
          <div className="lg-tabs" role="tablist" aria-label="Jenis catatan">
            <button
              role="tab"
              aria-selected={kind === "all"}
              className={kind === "all" ? "on" : ""}
              onClick={() => setKind("all")}
            >
              Semua <small>{all.length}</small>
            </button>
            {KINDS.map((k) => (
              <button
                key={k}
                role="tab"
                aria-selected={kind === k}
                className={kind === k ? "on" : ""}
                style={{ ["--c" as string]: JOURNAL_KIND_COLOR[k] }}
                onClick={() => setKind(k)}
              >
                <i />
                {JOURNAL_KIND_LABEL[k]}{" "}
                <small>{all.filter((e) => e.kind === k).length}</small>
              </button>
            ))}
          </div>

          {isLoading && (
            <p className="lg-state mono" role="status">
              Memuat catatan…
            </p>
          )}
          {error && (
            <p className="lg-state">
              Catatan belum bisa dimuat.{" "}
              <button type="button" onClick={() => void retry()}>
                Coba lagi
              </button>
            </p>
          )}
          {!isLoading && !error && shown.length === 0 && (
            <p className="lg-state">Belum ada catatan di sini.</p>
          )}
          {groups.map(([month, entries]) => (
            <section className="lg-month" key={month}>
              <h2 className="mono">{month}</h2>
              <ol>
                {entries.map((e, n) => (
                  <li
                    key={e.id}
                    style={{
                      ["--c" as string]: JOURNAL_KIND_COLOR[e.kind],
                      ["--i" as string]: n,
                    }}
                  >
                    <Link to={`/journal/${e.slug}`} className="lg-row">
                      <span className="lg-sd">
                        <b>LOG #{logNo(e.id)}</b>
                        {stardate(e.date)}
                      </span>
                      <span className="lg-dot" aria-hidden="true" />
                      <span className="lg-main">
                        <span className="lg-kind">
                          {JOURNAL_KIND_LABEL[e.kind]}
                        </span>
                        <h3>{e.title}</h3>
                        <p>{e.excerpt}</p>
                        <span className="lg-meta">
                          {fmtDate(e.date)} · {e.read_minutes} mnt baca
                          {e.tags.map((t) => (
                            <em key={t}>#{t}</em>
                          ))}
                        </span>
                      </span>
                      <span className="lg-go" aria-hidden="true">
                        →
                      </span>
                    </Link>
                  </li>
                ))}
              </ol>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}
