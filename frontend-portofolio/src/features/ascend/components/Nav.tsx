import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { requestSection, type SectionId } from "../sectionNav";
import { crossTo } from "../worldVeil";
import { fileUrl } from "@/utils/url";

const LINKS: Array<[SectionId, string]> = [
  ["home", "Home"],
  ["projects", "Work"],
  ["about", "About"],
  ["skills", "Skills"],
  ["contact", "Contact"],
];

export function BrandMark() {
  return (
    <svg
      className="mark"
      viewBox="0 0 32 32"
      width="30"
      height="30"
      fill="none"
      stroke="currentColor"
      aria-hidden="true"
    >
      <circle cx="16" cy="16" r="4.2" fill="currentColor" stroke="none" />
      <ellipse
        cx="16"
        cy="16"
        rx="13"
        ry="5.2"
        transform="rotate(-24 16 16)"
        strokeWidth="1.2"
      />
      <circle cx="27.4" cy="11" r="1.9" fill="currentColor" stroke="none" />
    </svg>
  );
}

export default function Nav({ resumeUrl }: { resumeUrl?: string }) {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const isHome = pathname === "/";
  const [active, setActive] = useState<SectionId>("home");

  useEffect(() => {
    if (!isHome) return;
    const ids: SectionId[] = ["home", "projects", "about", "skills", "contact"];
    const onScroll = () => {
      const y = scrollY + innerHeight * 0.4;
      let cur: SectionId = "home";
      for (const id of ids) {
        const el = document.getElementById(id);
        if (el && el.getBoundingClientRect().top + scrollY <= y) cur = id;
      }
      setActive(cur);
    };
    onScroll();
    addEventListener("scroll", onScroll, { passive: true });
    return () => removeEventListener("scroll", onScroll);
  }, [isHome]);

  const go = (id: SectionId) => (e: React.MouseEvent) => {
    e.preventDefault();
    if (isHome) requestSection(id);
    else
      crossTo(
        "space",
        () => void navigate("/", { state: { scrollTo: id } }),
        () => import("@/pages/Home"),
      );
  };

  return (
    <nav className="nav" aria-label="Navigasi utama">
      <a
        className="brand"
        href="/"
        onClick={go("home")}
        aria-label="Kembali ke atas"
      >
        <BrandMark />
      </a>
      <div className="links">
        {LINKS.map(([id, label]) => (
          <a
            key={id}
            href={`/#${id}`}
            className={isHome && active === id ? "on" : ""}
            onClick={go(id)}
          >
            {label}
          </a>
        ))}
        <Link
          to="/journal"
          className={pathname.startsWith("/journal") ? "on" : ""}
          onClick={(e) => {
            e.preventDefault();
            crossTo(
              "log",
              () => void navigate("/journal"),
              // page chunk + the camp's 3D stage (made now, while the GPU
              // is idle, instead of while the home planets are torn down)
              () =>
                Promise.all([
                  import("@/pages/Journal"),
                  import("@/features/ascend/journal/campStage3d").then((m) =>
                    m.prewarmCampStage(),
                  ),
                ]),
            );
          }}
        >
          Log
        </Link>
      </div>
      {resumeUrl ? (
        <a
          className="btn cv"
          href={fileUrl(resumeUrl)}
          target="_blank"
          rel="noopener noreferrer"
        >
          CV ↓
        </a>
      ) : (
        <span />
      )}
    </nav>
  );
}
