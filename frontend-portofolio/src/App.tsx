import { useEffect, useMemo, Suspense, lazy } from "react";
import {
  Container,
  Box,
  CircularProgress,
  CssBaseline,
  ThemeProvider,
} from "@mui/material";
import { Routes, Route, useLocation, Navigate } from "react-router-dom";
import { SWRConfig, useSWRConfig } from "swr";
import { AnimatePresence } from "framer-motion";
import { ErrorBoundary } from "react-error-boundary";

import { getTheme } from "@/lib/theme";
import { api, trackPageVisit } from "@/lib/axios";
import { initWebSocket } from "./websocket";

import Footer from "./components/layout/Footer";
import AdminHeader from "./components/layout/admin/AdminHeader";
import ErrorFallback from "./components/ui/ErrorFallback";
import AscendLayout from "./features/ascend/components/AscendLayout";
import Starfield from "./features/ascend/components/Starfield";

import AuthProvider from "./features/auth/context/AuthProvider";
import PrivateRoute from "./features/auth/components/PrivateRoute";
import LoginPage from "./features/auth/routes/LoginPage";

const Home = lazy(() => import("./pages/Home"));
const ProjectDetail = lazy(() => import("./pages/ProjectDetail"));
const NotFound = lazy(() => import("./pages/NotFound"));

const DashboardPage = lazy(
  () => import("./features/dashboard/routes/DashboardPage"),
);
const AdminProjects = lazy(() => import("./pages/admin/AdminProjects"));
const ProjectEdit = lazy(() => import("./pages/admin/ProjectEdit"));
const AdminProfile = lazy(() => import("./pages/admin/AdminProfile"));
const AdminSkills = lazy(() => import("./pages/admin/AdminSkills"));
const AdminExperiences = lazy(() => import("./pages/admin/AdminExperiences"));
const AdminAchievements = lazy(() => import("./pages/admin/AdminAchievements"));
const AdminTestimonials = lazy(() => import("./pages/admin/AdminTestimonials"));
const AnalyticsPage = lazy(
  () => import("./features/analytics/routes/AnalyticsPage"),
);

const LoadingScreen = () => (
  <Box
    sx={{
      display: "flex",
      justifyContent: "center",
      alignItems: "center",
      height: "100vh",
    }}
  >
    <CircularProgress />
  </Box>
);

function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <Box sx={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      <Starfield />
      <AdminHeader />
      <Container component="main" sx={{ py: 4, flex: 1 }}>
        {children}
      </Container>
      <Footer />
    </Box>
  );
}

function WebSocketInitializer() {
  const { mutate } = useSWRConfig();

  useEffect(() => {
    initWebSocket((key) => {
      return mutate(key);
    });
  }, [mutate]);

  return null;
}

const adminRoute = (element: React.ReactNode) => (
  <PrivateRoute>
    <AdminLayout>{element}</AdminLayout>
  </PrivateRoute>
);

function App() {
  const location = useLocation();
  const isHomePage = location.pathname === "/";
  const isAdminPage = location.pathname.startsWith("/admin");

  // The public site has its own dark design; the MUI theme only drives the admin panel.
  const theme = useMemo(() => getTheme("dark"), []);

  useEffect(() => {
    document.body.setAttribute("data-color-mode", "dark");
    document.body.classList.toggle("bg-noise", isAdminPage);
    document.body.classList.toggle("admin-background", isAdminPage);
  }, [isAdminPage]);

  useEffect(() => {
    if (!isAdminPage && !isHomePage) {
      void trackPageVisit(location.pathname);
    }
  }, [location.pathname, isAdminPage, isHomePage]);

  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <ErrorBoundary FallbackComponent={ErrorFallback}>
        <SWRConfig
          value={{
            fetcher: (url) => api.get(url).then((res) => res.data),
            revalidateOnFocus: false,
          }}
        >
          <WebSocketInitializer />

          <AuthProvider>
            <AnimatePresence mode="wait">
              <Suspense fallback={<LoadingScreen />}>
                <Routes location={location} key={location.pathname}>
                  <Route
                    path="/"
                    element={
                      <AscendLayout>
                        <Home />
                      </AscendLayout>
                    }
                  />
                  <Route
                    path="/projects/:slug"
                    element={
                      <AscendLayout>
                        <ProjectDetail />
                      </AscendLayout>
                    }
                  />

                  <Route
                    path="/projects"
                    element={
                      <Navigate
                        to="/"
                        state={{ scrollTo: "projects" }}
                        replace
                      />
                    }
                  />
                  <Route
                    path="/about"
                    element={
                      <Navigate to="/" state={{ scrollTo: "about" }} replace />
                    }
                  />

                  <Route path="/admin/login" element={<LoginPage />} />
                  <Route
                    path="/admin"
                    element={adminRoute(<DashboardPage />)}
                  />
                  <Route
                    path="/admin/projects"
                    element={adminRoute(<AdminProjects />)}
                  />
                  <Route
                    path="/admin/projects/new"
                    element={adminRoute(<ProjectEdit mode="create" />)}
                  />
                  <Route
                    path="/admin/projects/:id"
                    element={adminRoute(<ProjectEdit mode="edit" />)}
                  />
                  <Route
                    path="/admin/profile"
                    element={adminRoute(<AdminProfile />)}
                  />
                  <Route
                    path="/admin/skills"
                    element={adminRoute(<AdminSkills />)}
                  />
                  <Route
                    path="/admin/experiences"
                    element={adminRoute(<AdminExperiences />)}
                  />
                  <Route
                    path="/admin/achievements"
                    element={adminRoute(<AdminAchievements />)}
                  />
                  <Route
                    path="/admin/testimonials"
                    element={adminRoute(<AdminTestimonials />)}
                  />
                  <Route
                    path="/admin/analytics"
                    element={adminRoute(<AnalyticsPage />)}
                  />

                  <Route
                    path="*"
                    element={
                      <AscendLayout>
                        <NotFound />
                      </AscendLayout>
                    }
                  />
                </Routes>
              </Suspense>
            </AnimatePresence>
          </AuthProvider>
        </SWRConfig>
      </ErrorBoundary>
    </ThemeProvider>
  );
}

export default App;
