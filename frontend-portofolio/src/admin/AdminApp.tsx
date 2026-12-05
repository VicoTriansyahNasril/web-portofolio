/**
 * The whole admin panel, loaded lazily at /admin/* so the public site never
 * downloads MUI, sweetalert2, the data grid or the admin pages.
 */
import { Suspense, lazy, useEffect, useMemo, ReactNode } from "react";
import { Routes, Route } from "react-router-dom";
import {
  Box,
  CircularProgress,
  Container,
  CssBaseline,
  ThemeProvider,
} from "@mui/material";
import { getTheme } from "@/lib/theme";
import Footer from "@/components/layout/Footer";
import AdminHeader from "@/components/layout/admin/AdminHeader";
import Starfield from "@/features/ascend/components/Starfield";
import AuthProvider from "@/features/auth/context/AuthProvider";
import PrivateRoute from "@/features/auth/components/PrivateRoute";
import LoginPage from "@/features/auth/routes/LoginPage";

const DashboardPage = lazy(
  () => import("@/features/dashboard/routes/DashboardPage"),
);
const AdminProjects = lazy(() => import("@/pages/admin/AdminProjects"));
const ProjectEdit = lazy(() => import("@/pages/admin/ProjectEdit"));
const AdminProfile = lazy(() => import("@/pages/admin/AdminProfile"));
const AdminSkills = lazy(() => import("@/pages/admin/AdminSkills"));
const AdminExperiences = lazy(() => import("@/pages/admin/AdminExperiences"));
const AdminAchievements = lazy(() => import("@/pages/admin/AdminAchievements"));
const AdminTestimonials = lazy(() => import("@/pages/admin/AdminTestimonials"));
const AdminJournal = lazy(() => import("@/pages/admin/AdminJournal"));
const AdminSiteCopy = lazy(() => import("@/pages/admin/AdminSiteCopy"));
const AdminInbox = lazy(() => import("@/pages/admin/AdminInbox"));
const AdminErrors = lazy(() => import("@/pages/admin/AdminErrors"));
const AnalyticsPage = lazy(
  () => import("@/features/analytics/routes/AnalyticsPage"),
);

const Loading = () => (
  <Box sx={{ display: "grid", placeItems: "center", minHeight: "60vh" }}>
    <CircularProgress />
  </Box>
);

function Shell({ children }: { children: ReactNode }) {
  return (
    <PrivateRoute>
      <Box
        sx={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}
      >
        <Starfield />
        <AdminHeader />
        <Container component="main" sx={{ py: 4, flex: 1 }}>
          <Suspense fallback={<Loading />}>{children}</Suspense>
        </Container>
        <Footer />
      </Box>
    </PrivateRoute>
  );
}

export default function AdminApp() {
  const theme = useMemo(() => getTheme("dark"), []);

  useEffect(() => {
    document.body.classList.add("bg-noise", "admin-background");
    return () => {
      document.body.classList.remove("bg-noise", "admin-background");
    };
  }, []);

  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <AuthProvider>
        <Routes>
          <Route path="login" element={<LoginPage />} />
          <Route
            index
            element={
              <Shell>
                <DashboardPage />
              </Shell>
            }
          />
          <Route
            path="projects"
            element={
              <Shell>
                <AdminProjects />
              </Shell>
            }
          />
          <Route
            path="projects/new"
            element={
              <Shell>
                <ProjectEdit mode="create" />
              </Shell>
            }
          />
          <Route
            path="projects/:id"
            element={
              <Shell>
                <ProjectEdit mode="edit" />
              </Shell>
            }
          />
          <Route
            path="profile"
            element={
              <Shell>
                <AdminProfile />
              </Shell>
            }
          />
          <Route
            path="skills"
            element={
              <Shell>
                <AdminSkills />
              </Shell>
            }
          />
          <Route
            path="experiences"
            element={
              <Shell>
                <AdminExperiences />
              </Shell>
            }
          />
          <Route
            path="achievements"
            element={
              <Shell>
                <AdminAchievements />
              </Shell>
            }
          />
          <Route
            path="testimonials"
            element={
              <Shell>
                <AdminTestimonials />
              </Shell>
            }
          />
          <Route
            path="journal"
            element={
              <Shell>
                <AdminJournal />
              </Shell>
            }
          />
          <Route
            path="inbox"
            element={
              <Shell>
                <AdminInbox />
              </Shell>
            }
          />
          <Route
            path="errors"
            element={
              <Shell>
                <AdminErrors />
              </Shell>
            }
          />
          <Route
            path="site-text"
            element={
              <Shell>
                <AdminSiteCopy />
              </Shell>
            }
          />
          <Route
            path="analytics"
            element={
              <Shell>
                <AnalyticsPage />
              </Shell>
            }
          />
          <Route
            path="*"
            element={
              <Shell>
                <DashboardPage />
              </Shell>
            }
          />
        </Routes>
      </AuthProvider>
    </ThemeProvider>
  );
}
