import { useMemo } from "react";
import { usePublicData } from "@/hooks/usePublicData";
import type { Profile, SocialLink } from "@/features/profile/types";
import type { Project } from "@/features/projects/types";
import type { Skill } from "@/features/skills/types";
import type { Experience } from "@/features/experiences/types";
import type { Achievement } from "@/features/achievements/types";
import type { Testimonial } from "@/features/testimonials/types";
import { assignWorlds, type WorldKey } from "./worldKeys";
import { BODY_COLOR, bodyForIndex, type BodyKey } from "./engine/realPlanets";

export interface ProjectView extends Project {
  world: WorldKey;
  /** the real solar-system body that represents this project (by list order; the first is Earth) */
  body: BodyKey;
  color: string;
  stack: string[];
}

const arr = <T>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : []);

/** profile + socials (shared by nav, footer, hero, contact). Same SWR keys as before so websocket live updates still apply. */
export function useProfile() {
  const { data: profile, isLoading } = usePublicData<Profile>("/api/profile");
  const socials = useMemo(
    () =>
      arr<SocialLink>(profile?.socials).filter(
        (s) => s.active !== false && s.url,
      ),
    [profile],
  );
  const social = (name: string) =>
    socials.find((s) => s.name.toLowerCase() === name.toLowerCase());
  return { profile, socials, social, isLoading };
}

export function useProjects() {
  const { data, isLoading } = usePublicData<Project[]>("/api/projects");
  const projects = useMemo<ProjectView[]>(() => {
    const list = arr<Project>(data).filter((p) => p.status !== "draft");
    const worlds = assignWorlds(list);
    return list.map((p, i) => ({
      ...p,
      world: worlds[i],
      body: bodyForIndex(i),
      color: BODY_COLOR[bodyForIndex(i)],
      stack: (p.tech_stack || "")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
    }));
  }, [data]);
  return { projects, isLoading };
}

export function useHomeData() {
  const profile = useProfile();
  const { projects, isLoading: pl } = useProjects();
  const skills = usePublicData<Skill[]>("/api/skills");
  const experiences = usePublicData<Experience[]>("/api/experiences");
  const achievements = usePublicData<Achievement[]>("/api/achievements");
  const testimonials = usePublicData<{ data: Testimonial[] } | Testimonial[]>(
    "/api/testimonials",
  );
  const t = testimonials.data;
  return {
    ...profile,
    projects,
    skills: arr<Skill>(skills.data),
    experiences: arr<Experience>(experiences.data),
    achievements: arr<Achievement>(achievements.data),
    testimonials: arr<Testimonial>(Array.isArray(t) ? t : t?.data).filter(
      (x) => x.is_visible !== false,
    ),
    ready:
      !profile.isLoading &&
      !pl &&
      !skills.isLoading &&
      !experiences.isLoading &&
      !achievements.isLoading &&
      !testimonials.isLoading,
  };
}

/* ---------- formatting helpers ---------- */

const MONTHS = [
  "JAN",
  "FEB",
  "MAR",
  "APR",
  "MEI",
  "JUN",
  "JUL",
  "AGU",
  "SEP",
  "OKT",
  "NOV",
  "DES",
];
export function monthYear(iso?: string | null) {
  if (!iso) return "";
  const d = new Date(iso);
  return isNaN(d.getTime()) ? "" : `${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}
export function yearOf(iso?: string | null) {
  if (!iso) return "";
  const d = new Date(iso);
  return isNaN(d.getTime()) ? "" : String(d.getFullYear());
}
/** "2024" or "Feb 2024 — Nov 2024" style period of a project */
export function projectPeriod(p: Project) {
  const a = yearOf(p.start_date),
    b = yearOf(p.end_date);
  if (!a) return yearOf(p.created_at);
  if (!p.end_date) return `${a} — kini`;
  return a === b ? a : `${a} — ${b}`;
}
export function hostOf(url?: string) {
  if (!url) return "";
  try {
    return new URL(url).host.replace(/^www\./, "");
  } catch {
    return "";
  }
}
const WORDS = [
  "Satu",
  "Dua",
  "Tiga",
  "Empat",
  "Lima",
  "Enam",
  "Tujuh",
  "Delapan",
  "Sembilan",
  "Sepuluh",
];
export const countWord = (n: number) => WORDS[n - 1] ?? String(n);
export const firstName = (full?: string) =>
  (full || "").trim().split(/\s+/)[0] || "";

/** bio paragraphs, skipping label-like lines such as "Tentang saya:" */
export function bioParagraphs(bio?: string) {
  return (bio || "")
    .split(/\n\s*\n|\n/)
    .map((x) => x.trim())
    .filter((x) => x && !/[:：]$/.test(x));
}
/** first substantial paragraph of the bio for the hero / quote */
export function leadParagraph(bio?: string) {
  const ps = bioParagraphs(bio);
  return ps.find((x) => x.length >= 40) ?? ps[0] ?? "";
}
/** "Kota, Kabupaten" without trailing postal codes */
export const shortLocation = (loc?: string) =>
  (loc || "")
    .replace(/\s*\d{4,}\s*$/, "")
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean)
    .slice(0, 2)
    .join(", ");
