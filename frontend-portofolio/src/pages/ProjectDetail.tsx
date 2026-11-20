import { useEffect, useMemo, useRef, useState } from "react";
import {
  Link as RouterLink,
  useLocation,
  useNavigate,
  useParams,
} from "react-router-dom";
import useSWR from "swr";
import Lightbox from "@/components/ui/Lightbox";
import SEO from "@/components/ui/SEO";
import ProjectBody from "@/features/projects/components/ProjectBody";
import { projectAPI } from "@/features/projects/api/projectAPI";
import type { Project } from "@/features/projects/types";
import { fileUrl, transformedFileUrl } from "@/utils/url";
import {
  useProjects,
  monthYear,
  type ProjectView,
} from "@/features/ascend/useAscendData";
import { assignWorlds } from "@/features/ascend/worldKeys";
import { BODY_COLOR, bodyForIndex } from "@/features/ascend/engine/realPlanets";
import {
  acquireWorlds,
  drawPlanet,
  releaseWorlds,
} from "@/features/ascend/engine/planets";

export default function ProjectDetail() {
  const { slug } = useParams<{ slug: string }>();
  const location = useLocation();
  const navigate = useNavigate();
  const initial = (location.state as { project?: Project } | null)?.project;
  const { data: fetched, isLoading } = useSWR<Project | null>(
    slug ? `/api/projects/${slug}` : null,
    () => projectAPI.getBySlug(slug!),
  );
  const { projects } = useProjects();
  const data = fetched || initial;
  const [lightbox, setLightbox] = useState(false);
  const [photo, setPhoto] = useState(0);
  const [shown, setShown] = useState(false);
  const planetRef = useRef<HTMLCanvasElement>(null);

  // where this project sits in the orbit, and its world
  const index = useMemo(
    () => projects.findIndex((p) => p.slug === slug),
    [projects, slug],
  );
  const view: ProjectView | null = useMemo(() => {
    if (index >= 0) return projects[index];
    if (!data) return null;
    const w = assignWorlds([data])[0];
    return {
      ...data,
      world: w,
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
  useEffect(() => {
    void acquireWorlds();
    const cv = planetRef.current;
    if (!cv || !view) return () => releaseWorlds();
    const x = cv.getContext("2d")!;
    x.setTransform(2, 0, 0, 2, 0, 0);
    let raf = 0;
    const t0 = performance.now();
    const f = (now: number) => {
      x.clearRect(0, 0, 320, 320);
      drawPlanet(x, view.body, 160, 160, 88, (now - t0) / 1000);
      raf = requestAnimationFrame(f);
    };
    raf = requestAnimationFrame(f);
    return () => {
      cancelAnimationFrame(raf);
      releaseWorlds();
    };
    // isLoading/data: the canvas only mounts once loading ends, which may be after `view` settles
  }, [view, isLoading, data]);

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
          Project tidak <i>ditemukan.</i>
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
      <SEO
        title={data.title}
        description={data.summary}
        image={data.cover_url ? fileUrl(data.cover_url) : undefined}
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
        <canvas ref={planetRef} width={640} height={640} aria-hidden="true" />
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
      <Lightbox
        images={images}
        isOpen={lightbox}
        currentIndex={photo}
        onClose={() => setLightbox(false)}
        onNavigate={setPhoto}
      />
    </div>
  );
}
