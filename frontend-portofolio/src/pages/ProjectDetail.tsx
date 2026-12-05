import { Suspense, lazy, useEffect, useMemo, useState } from "react";
import {
  Link as RouterLink,
  useLocation,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router-dom";
import useSWR from "swr";

// the gallery viewer (MUI + framer) loads on first open, not with the page
const Lightbox = lazy(() => import("@/components/ui/Lightbox"));
import SEO from "@/components/ui/SEO";
import { cardFor } from "@/utils/previewCard";
import { previewId, statusOf } from "@/features/preview/preview";
import PreviewBanner from "@/features/preview/PreviewBanner";
import ProjectBody from "@/features/projects/components/ProjectBody";
import { projectAPI } from "@/features/projects/api/projectAPI";
import type { Project } from "@/features/projects/types";
import { fileUrl, transformedFileUrl } from "@/utils/url";
import {
  useProjects,
  monthYear,
  type ProjectView,
} from "@/features/ascend/useAscendData";
import { BODY_COLOR, bodyForIndex } from "@/features/ascend/engine/bodies";
import Planet3D from "@/features/ascend/stage3d/Planet3D";

export default function ProjectDetail() {
  const { slug } = useParams<{ slug: string }>();
  const location = useLocation();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const pid = previewId(params);
  const initial = pid
    ? undefined
    : (location.state as { project?: Project } | null)?.project;
  // ?preview=<id>: the admin's view of the record, drafts included
  const {
    data: fetched,
    isLoading,
    error: fetchError,
  } = useSWR<Project | null>(
    pid ? `/api/admin/projects/${pid}` : slug ? `/api/projects/${slug}` : null,
    () => (pid ? projectAPI.getByIdAdmin(pid) : projectAPI.getBySlug(slug!)),
    { shouldRetryOnError: false },
  );
  const denied = !!pid && [401, 403].includes(statusOf(fetchError) ?? 0);
  const { projects } = useProjects();
  const data = fetched || initial;
  const [lightbox, setLightbox] = useState(false);
  /** mount the lazy viewer once it was opened (keeps its close animation) */
  const [lightboxUsed, setLightboxUsed] = useState(false);
  useEffect(() => {
    if (lightbox) setLightboxUsed(true);
  }, [lightbox]);
  const [photo, setPhoto] = useState(0);
  const [shown, setShown] = useState(false);

  // where this project sits in the orbit, and its body
  const index = useMemo(
    () => projects.findIndex((p) => p.slug === slug),
    [projects, slug],
  );
  const view: ProjectView | null = useMemo(() => {
    if (index >= 0) return projects[index];
    if (!data) return null;
    return {
      ...data,
      body: bodyForIndex(0),
      color: BODY_COLOR[bodyForIndex(0)],
      stack: (data.tech_stack || "")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
    };
  }, [index, projects, data]);
  const next =
    index >= 0 && projects.length > 1
      ? projects[(index + 1) % projects.length]
      : null;

  useEffect(() => {
    window.scrollTo(0, 0);
    setShown(false);
    const t = setTimeout(() => setShown(true), 40);
    return () => clearTimeout(t);
  }, [slug]);

  const gallery = useMemo(() => data?.gallery || [], [data]);
  const images = useMemo(
    () =>
      data?.cover_url
        ? [fileUrl(data.cover_url), ...gallery.map(fileUrl)]
        : gallery.map(fileUrl),
    [data, gallery],
  );
  const back = () =>
    navigate("/", {
      state: { scrollTo: "projects", index: Math.max(0, index) },
    });

  if (isLoading && !initial)
    return (
      <div className="page-loading">
        <span className="mono">Memuat…</span>
      </div>
    );
  if (!data || !view) {
    return (
      <div
        className="wrap page-loading"
        style={{ flexDirection: "column", gap: 18 }}
      >
        <h2 className="h2">
          {denied ? (
            <>
              Pratinjau hanya untuk <i>admin.</i>
            </>
          ) : (
            <>
              Project tidak <i>ditemukan.</i>
            </>
          )}
        </h2>
        <RouterLink className="btn" to="/" state={{ scrollTo: "projects" }}>
          ← Kembali ke project
        </RouterLink>
      </div>
    );
  }
  const period = data.start_date
    ? `${monthYear(data.start_date)} — ${data.end_date ? monthYear(data.end_date) : "kini"}`
    : monthYear(data.created_at);

  return (
    <div
      className={`dpage${shown ? " in" : ""}`}
      style={{ ["--sc" as string]: view.color }}
    >
      {pid && (
        <PreviewBanner
          draft={data.status === "draft"}
          adminPath={`/admin/projects/${pid}`}
        />
      )}
      <SEO
        title={data.title}
        description={data.summary}
        type="article"
        image={
          data.cover_url
            ? fileUrl(data.cover_url)
            : cardFor(`/projects/${data.slug}`)
        }
      />
      <div className="bar st" style={{ ["--d" as string]: 0 }}>
        <button type="button" className="x" onClick={back}>
          <i>←</i>Kembali ke orbit
        </button>
        {index >= 0 && (
          <span className="mono">
            {String(index + 1).padStart(2, "0")} /{" "}
            {String(projects.length).padStart(2, "0")}
          </span>
        )}
      </div>
      <div className="dhead">
        <div>
          <span
            className="mono st"
            style={{
              ["--d" as string]: 1,
              display: "inline-block",
              color: view.color,
            }}
          >
            {[view.is_featured ? "Featured" : "", view.stack[0]]
              .filter(Boolean)
              .join(" · ")}
          </span>
          <h1>
            <span>{data.title}</span>
          </h1>
          {data.summary && (
            <p className="lead st" style={{ ["--d" as string]: 4 }}>
              {data.summary}
            </p>
          )}
        </div>
        <Planet3D body={view.body} label={data.title} />
      </div>
      <div className="dmeta">
        <div>
          <small>Peran</small>
          <span>{data.role || "—"}</span>
        </div>
        <div>
          <small>Periode</small>
          <span>{period || "—"}</span>
        </div>
        <div>
          <small>Stack</small>
          <span>{view.stack.slice(0, 3).join(", ") || "—"}</span>
        </div>
        <div>
          <small>Tautan</small>
          {data.demo_url ? (
            <a
              href={data.demo_url}
              target="_blank"
              rel="noopener noreferrer"
              style={{ color: "var(--amber)", fontWeight: 500 }}
            >
              Demo ↗
            </a>
          ) : data.repo_url ? (
            <a
              href={data.repo_url}
              target="_blank"
              rel="noopener noreferrer"
              style={{ color: "var(--amber)", fontWeight: 500 }}
            >
              Kode ↗
            </a>
          ) : (
            <span>—</span>
          )}
        </div>
      </div>
      {data.cover_url && (
        <div className="dcover st" style={{ ["--d" as string]: 6 }}>
          <div
            className="frame"
            onClick={() => {
              setPhoto(0);
              setLightbox(true);
            }}
            style={{ cursor: "zoom-in" }}
          >
            <img
              src={transformedFileUrl(data.cover_url, { width: 1600 })}
              alt={data.title}
            />
          </div>
        </div>
      )}
      <div className="dbody st" style={{ ["--d" as string]: 8 }}>
        <div className="prose">
          <ProjectBody body={data.body} />
          {gallery.length > 0 && (
            <>
              <h2>Galeri</h2>
              <div className="gal">
                {gallery.map((src, i) => (
                  <img
                    key={i}
                    src={transformedFileUrl(src, { width: 800 })}
                    alt={`${data.title} ${i + 1}`}
                    loading="lazy"
                    style={{ cursor: "zoom-in" }}
                    onClick={() => {
                      setPhoto(data.cover_url ? i + 1 : i);
                      setLightbox(true);
                    }}
                  />
                ))}
              </div>
            </>
          )}
        </div>
        <div className="side">
          {view.stack.length > 0 && (
            <div className="box">
              <h5>Teknologi</h5>
              <div className="chips" style={{ marginTop: 0 }}>
                {view.stack.map((s) => (
                  <span key={s}>{s}</span>
                ))}
              </div>
            </div>
          )}
          {(data.demo_url || data.repo_url) && (
            <div className="box">
              <h5>Tautan</h5>
              <div style={{ display: "grid", gap: 8 }}>
                {data.demo_url && (
                  <a
                    className="btn fill"
                    style={{ justifyContent: "center" }}
                    href={data.demo_url}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Lihat demo ↗
                  </a>
                )}
                {data.repo_url && (
                  <a
                    className="btn"
                    style={{ justifyContent: "center" }}
                    href={data.repo_url}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Source code
                  </a>
                )}
              </div>
            </div>
          )}
          {next && (
            <RouterLink
              className="box next"
              to={`/projects/${next.slug}`}
              state={{ project: next }}
            >
              <h5>Project berikutnya</h5>
              <b>{next.title} →</b>
              <span style={{ color: "var(--fg3)", fontSize: 13 }}>
                {next.stack.slice(0, 3).join(" · ")}
              </span>
            </RouterLink>
          )}
        </div>
      </div>
      {lightboxUsed && (
        <Suspense fallback={null}>
          <Lightbox
            images={images}
            isOpen={lightbox}
            currentIndex={photo}
            onClose={() => setLightbox(false)}
            onNavigate={setPhoto}
          />
        </Suspense>
      )}
    </div>
  );
}
