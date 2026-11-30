import { useMemo } from "react";
import { monthParts } from "@/utils/monthDate";
import { usePublicData } from "@/hooks/usePublicData";
import type { Profile, SocialLink } from "@/features/profile/types";
import type { Project } from "@/features/projects/types";
import type { Skill } from "@/features/skills/types";
import type { Experience } from "@/features/experiences/types";
import type { Achievement } from "@/features/achievements/types";
import type { Testimonial } from "@/features/testimonials/types";
import { BODY_COLOR, bodyForIndex, type BodyKey } from "./engine/bodies";

export interface ProjectView extends Project {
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
    return list.map((p, i) => ({
      ...p,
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
  const m = monthParts(iso);
  return m ? `${MONTHS[m.month]} ${m.year}` : "";
}
export function yearOf(iso?: string | null) {
  const m = monthParts(iso);
  return m ? String(m.year) : "";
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
const ONES = [
  "",
  "satu",
  "dua",
  "tiga",
  "empat",
  "lima",
  "enam",
  "tujuh",
  "delapan",
  "sembilan",
];
/** Indonesian number words, 0–999 ("dua belas", "seratus dua puluh tiga") */
function terbilang(n: number): string {
  if (n === 0) return "nol";
  if (n < 10) return ONES[n];
  if (n === 10) return "sepuluh";
  if (n === 11) return "sebelas";
  if (n < 20) return `${ONES[n - 10]} belas`;
  if (n < 100) {
    const r = n % 10;
    return `${ONES[Math.floor(n / 10)]} puluh${r ? " " + ONES[r] : ""}`;
  }
  if (n < 1000) {
    const h = Math.floor(n / 100),
      r = n % 100;
    return `${h === 1 ? "seratus" : ONES[h] + " ratus"}${r ? " " + terbilang(r) : ""}`;
  }
  return String(n);
}
/** the project count as a capitalised word for the hero ("Tiga", "Dua belas") */
export const countWord = (n: number) => {
  const w = terbilang(Math.max(0, Math.floor(n)));
  return w.charAt(0).toUpperCase() + w.slice(1);
};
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
/**
 * The role part of the profile headline. The hero puts the full name in
 * front of it, so a headline that already starts with the name (e.g.
 * "Vico … Software Engineer") has the name and any separator dropped.
 */
export function roleOf(headline?: string, name?: string) {
  const h = (headline || "").trim();
  const n = (name || "").trim();
  if (!n || !h.toLowerCase().startsWith(n.toLowerCase())) return h;
  return h
    .slice(n.length)
    .replace(/^[\s,·|:–—-]+/, "")
    .trim();
}
/** hero headline: full name, then the role (never the name twice) */
export const heroTitle = (name?: string, headline?: string) =>
  [(name || "").trim(), roleOf(headline, name)].filter(Boolean).join(" ");
/** "Kota, Kabupaten" without trailing postal codes */
export const shortLocation = (loc?: string) =>
  (loc || "")
    .replace(/\s*\d{4,}\s*$/, "")
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean)
    .slice(0, 2)
    .join(", ");
