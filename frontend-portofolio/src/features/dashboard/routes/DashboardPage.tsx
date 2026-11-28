import { useMemo } from "react";
import useSWR from "swr";
import { Link as RouterLink } from "react-router-dom";
import {
  Box,
  Button,
  Chip,
  CircularProgress,
  Paper,
  Stack,
  Typography,
} from "@mui/material";
import ArticleIcon from "@mui/icons-material/Article";
import CodeIcon from "@mui/icons-material/Code";
import EmojiEventsIcon from "@mui/icons-material/EmojiEvents";
import WorkIcon from "@mui/icons-material/WorkOutline";
import FormatQuoteIcon from "@mui/icons-material/FormatQuote";
import VisibilityIcon from "@mui/icons-material/Visibility";
import ArrowForwardIcon from "@mui/icons-material/ArrowForward";
import AddIcon from "@mui/icons-material/Add";
import OpenInNewIcon from "@mui/icons-material/OpenInNew";
import CheckCircleIcon from "@mui/icons-material/CheckCircleOutline";
import ErrorOutlineIcon from "@mui/icons-material/ErrorOutline";
import StatCard from "../components/StatCard";
import { projectAPI } from "@/features/projects/api/projectAPI";
import { skillAPI } from "@/features/skills/api/skillAPI";
import { experienceAPI } from "@/features/experiences/api/experienceAPI";
import { achievementAPI } from "@/features/achievements/api/achievementAPI";
import { testimonialApi } from "@/features/testimonials/api/testimonialApi";
import { journalAPI } from "@/features/journal/api";
import MenuBookIcon from "@mui/icons-material/MenuBook";
import { analyticsAPI } from "@/features/analytics/api/analyticsAPI";
import { api } from "@/lib/axios";
import { useActiveVisitors } from "@/hooks/useActiveVisitors";
import type { Profile } from "@/features/profile/types";
import type { Project } from "@/features/projects/types";

const AMBER = "#e0a458",
  SAGE = "#86b59c",
  SLATE = "#7c93d6",
  ROSE = "#c98a95",
  LILAC = "#a394cf",
  CYAN = "#3fd6ff";
const fmt = (iso?: string) =>
  iso
    ? new Date(iso).toLocaleDateString("id-ID", {
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    : "—";
const greeting = () => {
  const h = new Date().getHours();
  return h < 11
    ? "Selamat pagi"
    : h < 15
      ? "Selamat siang"
      : h < 19
        ? "Selamat sore"
        : "Selamat malam";
};

interface PublicStats {
  total_page_views: number;
  total_visitors: number;
}

export default function DashboardPage() {
  const projects = useSWR("/api/admin/projects", projectAPI.getAllAdmin);
  const skills = useSWR("/api/admin/skills", skillAPI.getAllAdmin);
  const experiences = useSWR(
    "/api/admin/experiences",
    experienceAPI.getAllAdmin,
  );
  const achievements = useSWR(
    "/api/admin/achievements",
    achievementAPI.getAllAdmin,
  );
  const testimonials = useSWR(
    "/api/admin/testimonials",
    testimonialApi.getAdmin,
  );
  const journal = useSWR("/api/admin/journal", journalAPI.getAdmin);
  const visitors = useSWR(
    "/api/admin/analytics/visitors",
    analyticsAPI.getSummaries,
  );
  const stats = useSWR<PublicStats>("/api/analytics/stats", (u: string) =>
    api.get<PublicStats>(u).then((r) => r.data),
  );
  const profile = useSWR<Profile>("/api/profile", (u: string) =>
    api.get<Profile>(u).then((r) => r.data),
  );
  const online = useActiveVisitors();

  const P = useMemo(
    () => (Array.isArray(projects.data) ? projects.data : []),
    [projects.data],
  );
  const published = P.filter((p) => p.status === "published"),
    drafts = P.filter((p) => p.status !== "published");
  const recent = useMemo(
    () =>
      [...P]
        .sort(
          (a, b) =>
            new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime(),
        )
        .slice(0, 5),
    [P],
  );
  const T = Array.isArray(testimonials.data) ? testimonials.data : [];
  const V = Array.isArray(visitors.data) ? visitors.data : [];
  const lastVisit = V.reduce<string>(
    (m, v) => (v.lastVisit > m ? v.lastVisit : m),
    "",
  );

  // content health: things a visitor would notice are missing
  const checks: Array<{ ok: boolean; label: string; to: string }> = [
    {
      ok: !!profile.data?.photo_url,
      label: "Foto profil terpasang",
      to: "/admin/profile",
    },
    {
      ok: !!profile.data?.resume_url,
      label: "CV / resume diunggah (tombol CV di nav)",
      to: "/admin/profile",
    },
    {
      ok: (profile.data?.bio || "").length > 80,
      label: "Bio terisi (dipakai di hero dan About)",
      to: "/admin/profile",
    },
    {
      ok:
        (profile.data?.socials || []).some(
          (s) => s.active && /github/i.test(s.name),
        ) &&
        (profile.data?.socials || []).some(
          (s) => s.active && /email|mailto/i.test(s.name + s.url),
        ),
      label: "Tautan GitHub dan Email aktif (section Kontak)",
      to: "/admin/profile",
    },
    {
      ok: published.length > 0 && published.every((p) => p.cover_url),
      label: "Semua project published punya cover (mockup planet)",
      to: "/admin/projects",
    },
    {
      ok: published.every((p) => (p.summary || "").length > 30),
      label: "Semua project published punya ringkasan",
      to: "/admin/projects",
    },
    {
      ok: drafts.length === 0,
      label: drafts.length
        ? `${drafts.length} project masih draft`
        : "Tidak ada draft tertinggal",
      to: "/admin/projects",
    },
  ];
  const healthy = checks.filter((c) => c.ok).length;

  const loading =
    projects.isLoading || skills.isLoading || achievements.isLoading;
  if (loading)
    return (
      <Box sx={{ display: "grid", placeItems: "center", minHeight: 400 }}>
        <CircularProgress />
      </Box>
    );

  return (
    <Stack spacing={4}>
      <Stack
        direction={{ xs: "column", md: "row" }}
        justifyContent="space-between"
        alignItems={{ md: "flex-end" }}
        gap={2}
      >
        <Box>
          <Typography variant="overline">Dashboard</Typography>
          <Typography variant="h3" sx={{ mt: 0.5 }}>
            {greeting()},{" "}
            <Box component="i" sx={{ color: "primary.main" }}>
              {(profile.data?.full_name || "Admin").split(" ")[0]}.
            </Box>
          </Typography>
          <Typography color="text.secondary" sx={{ mt: 1 }}>
            {published.length} project tampil sebagai planet di situs publik ·{" "}
            {online} pengunjung sedang online
          </Typography>
        </Box>
        <Stack direction="row" spacing={1.5} flexWrap="wrap" useFlexGap>
          <Button
            component={RouterLink}
            to="/admin/projects/new"
            variant="contained"
            startIcon={<AddIcon />}
          >
            Project baru
          </Button>
          <Button
            component="a"
            href="/"
            target="_blank"
            rel="noopener"
            variant="outlined"
            endIcon={<OpenInNewIcon />}
          >
            Lihat situs
          </Button>
        </Stack>
      </Stack>

      <Box
        sx={{
          display: "grid",
          gap: 2,
          gridTemplateColumns: {
            xs: "1fr 1fr",
            md: "repeat(4, 1fr)",
          },
        }}
      >
        <StatCard
          icon={<ArticleIcon fontSize="small" />}
          title="Project"
          value={P.length}
          hint={`${published.length} published · ${drafts.length} draft`}
          color={AMBER}
          to="/admin/projects"
        />
        <StatCard
          icon={<CodeIcon fontSize="small" />}
          title="Skill"
          value={skills.data?.length ?? 0}
          hint={`${new Set((skills.data ?? []).map((s) => s.group)).size} kelompok`}
          color={SLATE}
          to="/admin/skills"
        />
        <StatCard
          icon={<WorkIcon fontSize="small" />}
          title="Pengalaman"
          value={experiences.data?.length ?? 0}
          hint={
            (experiences.data ?? []).some((e) => !e.end_date)
              ? "ada yang masih berjalan"
              : "semua selesai"
          }
          color={SAGE}
          to="/admin/experiences"
        />
        <StatCard
          icon={<EmojiEventsIcon fontSize="small" />}
          title="Pencapaian"
          value={achievements.data?.length ?? 0}
          hint={`${(achievements.data ?? []).filter((a) => a.credential_url).length} dengan kredensial`}
          color={LILAC}
          to="/admin/achievements"
        />
        <StatCard
          icon={<FormatQuoteIcon fontSize="small" />}
          title="Testimoni"
          value={T.length}
          hint={`${T.filter((t) => t.is_visible).length} tampil di situs`}
          color={ROSE}
          to="/admin/testimonials"
        />
        <StatCard
          icon={<MenuBookIcon fontSize="small" />}
          title="Journal"
          value={journal.data?.length ?? 0}
          hint={`${(journal.data ?? []).filter((j) => !j.published).length} draft`}
          color={SAGE}
          to="/admin/journal"
        />
        {/* 7 cards on a 4-column grid: visitors spans two to close the row */}
        <Box sx={{ gridColumn: { md: "span 2" } }}>
          <StatCard
            icon={<VisibilityIcon fontSize="small" />}
            title="Pengunjung"
            value={stats.data?.total_visitors ?? V.length}
            hint={`${stats.data?.total_page_views ?? "—"} tayangan · terakhir ${fmt(lastVisit)}`}
            color={CYAN}
            to="/admin/analytics"
          />
        </Box>
      </Box>

      <Box
        sx={{
          display: "grid",
          gap: 2,
          gridTemplateColumns: { xs: "1fr", lg: "3fr 2fr" },
        }}
      >
        <Paper sx={{ p: 3 }}>
          <Stack
            direction="row"
            justifyContent="space-between"
            alignItems="center"
            mb={2}
          >
            <Box>
              <Typography variant="overline">Terakhir diubah</Typography>
              <Typography variant="h5">Project</Typography>
            </Box>
            <Button
              component={RouterLink}
              to="/admin/projects"
              endIcon={<ArrowForwardIcon />}
            >
              Kelola semua
            </Button>
          </Stack>
          {recent.length === 0 ? (
            <Typography color="text.secondary">
              Belum ada project. Buat yang pertama agar tata surya punya planet.
            </Typography>
          ) : (
            <Stack
              divider={
                <Box sx={{ borderTop: "1px solid", borderColor: "divider" }} />
              }
            >
              {recent.map((p: Project) => (
                <Stack
                  key={p.id}
                  direction="row"
                  alignItems="center"
                  spacing={2}
                  sx={{ py: 1.5 }}
                >
                  <Box
                    sx={{
                      width: 64,
                      height: 40,
                      borderRadius: 1.5,
                      overflow: "hidden",
                      bgcolor: "rgba(236,232,223,.06)",
                      flex: "none",
                      border: "1px solid",
                      borderColor: "divider",
                    }}
                  >
                    {p.cover_url && (
                      <img
                        src={p.cover_url}
                        alt=""
                        style={{
                          width: "100%",
                          height: "100%",
                          objectFit: "cover",
                        }}
                      />
                    )}
                  </Box>
                  <Box sx={{ flex: 1, minWidth: 0 }}>
                    <Typography fontWeight={500} noWrap>
                      {p.title}
                    </Typography>
                    <Typography variant="body2" color="text.secondary" noWrap>
                      {p.tech_stack || "—"} · diubah {fmt(p.updated_at)}
                    </Typography>
                  </Box>
                  <Chip
                    size="small"
                    label={p.status}
                    variant="outlined"
                    sx={{
                      color: p.status === "published" ? SAGE : AMBER,
                      borderColor: "currentColor",
                    }}
                  />
                  {p.is_featured && (
                    <Chip
                      size="small"
                      label="Featured"
                      sx={{ bgcolor: "rgba(224,164,88,.15)", color: AMBER }}
                    />
                  )}
                  <Button
                    component={RouterLink}
                    to={`/admin/projects/${p.id}`}
                    size="small"
                  >
                    Edit
                  </Button>
                </Stack>
              ))}
            </Stack>
          )}
        </Paper>

        <Paper sx={{ p: 3 }}>
          <Stack
            direction="row"
            justifyContent="space-between"
            alignItems="baseline"
            mb={2}
          >
            <Box>
              <Typography variant="overline">Kelengkapan konten</Typography>
              <Typography variant="h5">
                {healthy}/{checks.length} siap
              </Typography>
            </Box>
            <Typography variant="body2" color="text.secondary">
              dilihat dari sisi pengunjung
            </Typography>
          </Stack>
          <Box
            sx={{
              height: 4,
              borderRadius: 2,
              bgcolor: "rgba(236,232,223,.08)",
              mb: 2,
              overflow: "hidden",
            }}
          >
            <Box
              sx={{
                width: `${(healthy / checks.length) * 100}%`,
                height: "100%",
                bgcolor: healthy === checks.length ? SAGE : AMBER,
                transition: "width .8s cubic-bezier(.2,.8,.2,1)",
              }}
            />
          </Box>
          <Stack spacing={1}>
            {checks.map((c) => (
              <Stack
                key={c.label}
                component={RouterLink}
                to={c.to}
                direction="row"
                spacing={1.5}
                alignItems="center"
                sx={{
                  textDecoration: "none",
                  color: "text.primary",
                  py: 0.75,
                  px: 1,
                  mx: -1,
                  borderRadius: 2,
                  "&:hover": { bgcolor: "rgba(236,232,223,.05)" },
                }}
              >
                {c.ok ? (
                  <CheckCircleIcon fontSize="small" sx={{ color: SAGE }} />
                ) : (
                  <ErrorOutlineIcon fontSize="small" sx={{ color: AMBER }} />
                )}
                <Typography
                  variant="body2"
                  sx={{
                    flex: 1,
                    color: c.ok ? "text.secondary" : "text.primary",
                  }}
                >
                  {c.label}
                </Typography>
                {!c.ok && (
                  <ArrowForwardIcon
                    sx={{ fontSize: 16, color: "text.disabled" }}
                  />
                )}
              </Stack>
            ))}
          </Stack>
        </Paper>
      </Box>
    </Stack>
  );
}
