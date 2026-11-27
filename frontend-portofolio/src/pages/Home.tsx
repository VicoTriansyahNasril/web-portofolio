import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import SEO from "@/components/ui/SEO";
import { useScrollSectionTracker } from "@/hooks/useScrollSectionTracker";
import { transformedFileUrl } from "@/utils/url";
import {
  useHomeData,
  countWord,
  firstName,
  leadParagraph,
  shortLocation,
} from "@/features/ascend/useAscendData";
import { OrbitScene } from "@/features/ascend/engine/orbitScene";
import { acquireWorlds, releaseWorlds } from "@/features/ascend/engine/planets";
import {
  onSectionRequest,
  scrollToElement,
  type SectionId,
} from "@/features/ascend/sectionNav";
import Intro from "@/features/ascend/components/Intro";
import { introAlreadyShown } from "@/features/ascend/engine/introState";
import ProjectPanel from "@/features/ascend/components/ProjectPanel";
import AboutSection from "@/features/ascend/components/AboutSection";
import SkillsSection from "@/features/ascend/components/SkillsSection";
import AchievementsSection from "@/features/ascend/components/AchievementsSection";
import TestimonialsSection from "@/features/ascend/components/TestimonialsSection";
import ContactSection from "@/features/ascend/components/ContactSection";
import Footer from "@/features/ascend/components/Footer";
import { useReveal } from "@/features/ascend/useReveal";

/** split a headline into up to 3 balanced lines for the rising-line animation */
function headlineLines(text: string) {
  const words = text.trim().split(/\s+/).filter(Boolean);
  const n = Math.min(3, Math.max(1, Math.ceil(words.length / 3)));
  const per = Math.ceil(words.length / n);
  return Array.from({ length: n }, (_, i) =>
    words.slice(i * per, (i + 1) * per),
  ).filter((l) => l.length);
}

export default function Home() {
  const data = useHomeData();
  const { profile, projects, ready } = data;
  const navigate = useNavigate();
  const location = useLocation();
  const rootRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<OrbitScene | null>(null);
  const debugY = import.meta.env.DEV
    ? new URLSearchParams(location.search).get("y")
    : null; // dev only: ?y=<px> skips the intro and opens at a scroll position
  const no3d =
    import.meta.env.DEV && new URLSearchParams(location.search).has("no3d"); // dev only: 2D planets
  const [introDone, setIntroDone] = useState(
    () => introAlreadyShown() || !!debugY,
  );
  const [introMounted, setIntroMounted] = useState(
    () => !introAlreadyShown() && !debugY,
  );
  const N = projects.length;

  useScrollSectionTracker();
  useReveal(rootRef, ready);

  // 3D worlds load in the background; the scene draws simple orbs until they are ready
  useEffect(() => {
    void acquireWorlds();
    return () => releaseWorlds();
  }, []);

  const openProject = useCallback(
    (i: number) => {
      const p = projects[i];
      if (p)
        void navigate(`/projects/${p.slug}`, {
          state: { project: p, index: i },
        });
    },
    [projects, navigate],
  );

  // the canvas scene is (re)built whenever the set of projects changes
  const projectKey = projects.map((p) => `${p.id}:${p.body}`).join("|");
  useEffect(() => {
    if (!ready || !rootRef.current) return;
    const scene = new OrbitScene(
      rootRef.current,
      projects.map((p) => ({ key: p.body, color: p.color, title: p.title })),
      { onOpen: openProject, no3d },
    );
    sceneRef.current = scene;
    return () => {
      scene.destroy();
      sceneRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, projectKey]);

  // keep the latest navigate callback without rebuilding the scene
  useEffect(() => {
    sceneRef.current?.setOnOpen(openProject);
  }, [openProject]);

  const goSection = useCallback(
    (id: SectionId, instant = false) => {
      const scene = sceneRef.current;
      if (id === "home") return instant ? scene?.jumpTo(0) : scene?.goIndex(0);
      if (id === "projects")
        return instant ? scene?.jumpTo(N ? 2 : 1) : scene?.goIndex(N ? 2 : 1);
      if (instant) document.getElementById(id)?.scrollIntoView();
      else scrollToElement(id);
    },
    [N],
  );
  useEffect(() => onSectionRequest((id) => goSection(id)), [goSection]);

  // arriving with a target (nav from another page, or back from a project page)
  useEffect(() => {
    if (!ready || !sceneRef.current) return;
    const st = location.state as {
      scrollTo?: SectionId;
      index?: number;
    } | null;
    if (debugY) {
      sceneRef.current.setScroll(+debugY);
      return;
    }
    if (!st?.scrollTo) return;
    requestAnimationFrame(() => {
      if (st.scrollTo === "projects" && typeof st.index === "number")
        sceneRef.current?.jumpTo(2 + st.index);
      else goSection(st.scrollTo!, true);
    });
    window.history.replaceState({}, document.title);
  }, [ready, location.state, goSection, debugY]);

  // hero headline rises once the intro has handed over
  useEffect(() => {
    const asc = rootRef.current?.closest(".asc");
    asc?.classList.toggle("ready", introDone && ready);
    return () => asc?.classList.remove("ready");
  }, [introDone, ready]);

  const covers = useMemo(
    () =>
      projects
        .filter((p) => p.cover_url)
        .map((p) => transformedFileUrl(p.cover_url, { width: 900 })),
    [projects],
  );
  const lines = headlineLines(profile?.headline || profile?.full_name || "");
  const lead = leadParagraph(profile?.bio);
  const roles = projects.map((p) => p.role).filter(Boolean);
  const mainRole = roles.sort(
    (a, b) =>
      roles.filter((r) => r === b).length - roles.filter((r) => r === a).length,
  )[0];
  const github = data.social("github"),
    linkedin = data.social("linkedin");
  const word = countWord(N);

  return (
    <div ref={rootRef}>
      <SEO title="Portfolio" description={profile?.headline || undefined} />
      {introMounted && !debugY && (
        <Intro
          name={profile?.full_name || ""}
          projects={projects}
          covers={covers}
          dataReady={ready}
          onDone={() => {
            setIntroDone(true);
            setTimeout(() => setIntroMounted(false), 1000);
          }}
        />
      )}
      {!ready && !introMounted && (
        <div className="page-loading">
          <span className="mono">Memuat…</span>
        </div>
      )}
      {ready && (
        <>
          <canvas id="scene" data-scene aria-hidden="true" />
          <canvas id="stage3d" data-stage3d aria-hidden="true" />
          <canvas id="front" data-front aria-hidden="true" />
          <canvas id="warp" data-warp aria-hidden="true" />
          <button
            type="button"
            className="inspect-btn"
            data-inspect
            aria-label="Putar planet"
          />
          <div className="inspect-tip" data-inspect-tip aria-hidden="true">
            Klik untuk memutar
          </div>
          <div className="inspect-bar" data-inspect-bar role="status">
            <span className="k-mouse">
              Seret untuk memutar · Esc untuk keluar
            </span>
            <span className="k-touch">
              Geser untuk memutar · ketuk ✕ untuk keluar
            </span>
            <button
              type="button"
              data-inspect-close
              aria-label="Tutup mode putar"
            >
              ✕
            </button>
          </div>
          <div className="syslbl" data-syslbl />
          <button
            type="button"
            className="nexthint"
            data-nh
            onClick={() => sceneRef.current?.next()}
          >
            <span className="arr">↓</span>
            <span data-nh-text>SCROLL UNTUK LANJUT</span>
            <span className="pb">
              <i data-nh-bar />
            </span>
            <span data-nh-num>01</span>
          </button>

          <div className="pin hero-c" id="home" data-hero>
            <div className="stick">
              <div className="hero hero-fade" data-hero-text>
                {profile?.location && (
                  <span className="tag">
                    <i />
                    Terbuka untuk peluang · {shortLocation(profile.location)}
                  </span>
                )}
                <h1>
                  {lines.map((l, i) => (
                    <span className="l" key={i}>
                      <span>
                        {i === lines.length - 1 ? (
                          <>
                            {l.slice(0, -1).join(" ")} <i>{l[l.length - 1]}</i>
                          </>
                        ) : (
                          l.join(" ")
                        )}
                      </span>
                    </span>
                  ))}
                </h1>
                {lead && <p className="sub">{lead}</p>}
                <div className="cta">
                  <button
                    type="button"
                    className="btn fill"
                    onClick={() => goSection("projects")}
                  >
                    Lihat karya →
                  </button>
                  {github && (
                    <a
                      className="btn"
                      href={github.url}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      GitHub ↗
                    </a>
                  )}
                  {linkedin && (
                    <a
                      className="btn"
                      href={linkedin.url}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      LinkedIn ↗
                    </a>
                  )}
                </div>
              </div>
              <div className="scroll hero-fade" data-scroll-hint>
                SCROLL SEKALI
                <i />
              </div>
              <div className="sysline" data-sysline>
                <h2>
                  {word} aplikasi, <i>{word.toLowerCase()} dunia.</i>
                </h2>
                <p>
                  Setiap planet adalah <b>aplikasi yang saya bangun</b>. Klik
                  planet untuk membuka, atau scroll untuk menjelajah.
                </p>
              </div>
            </div>
          </div>

          <div
            className="pin work-c"
            id="projects"
            data-work
            style={{ ["--n" as string]: N }}
          >
            <div className="stick">
              <div className="workhead" data-workhead>
                <span className="mono">01 — Project</span>
                <h2>
                  Aplikasi yang saya <i>bangun.</i>
                </h2>
                <span className="whsub">
                  {N} project · tiap planet = satu aplikasi
                </span>
                <span className="who">
                  <b>●</b>{" "}
                  {[firstName(profile?.full_name), mainRole]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              </div>
              <div className="prog" data-prog>
                {projects.map((p, i) => (
                  <b
                    key={p.id}
                    data-prog-i
                    role="button"
                    tabIndex={0}
                    style={{ ["--c" as string]: p.color }}
                    onClick={() => sceneRef.current?.goIndex(2 + i)}
                  >
                    {p.title.toUpperCase()}
                  </b>
                ))}
              </div>
              {projects.map((p, i) => (
                <ProjectPanel
                  key={p.id}
                  p={p}
                  index={i}
                  total={N}
                  onOpen={(idx) => sceneRef.current?.dive(idx)}
                />
              ))}
              <div className="outro" data-outro>
                <span className="mono">Pendaratan</span>
                <h2>
                  Dari orbit,
                  <br />
                  kembali ke <i>bumi.</i>
                </h2>
                <p>
                  Di balik setiap planet, ada orang yang membangunnya. Mari
                  turun dan berkenalan.
                </p>
              </div>
            </div>
          </div>

          <AboutSection
            profile={profile}
            experiences={data.experiences}
            projectCount={N}
            achievementCount={data.achievements.length}
          />
          <section className="sec">
            <SkillsSection
              skills={data.skills}
              groupOrder={profile?.skill_group_order}
            />
            <AchievementsSection achievements={data.achievements} />
          </section>
          <TestimonialsSection testimonials={data.testimonials} />
          <ContactSection socials={data.socials} />
          <Footer name={profile?.full_name} />
        </>
      )}
    </div>
  );
}
