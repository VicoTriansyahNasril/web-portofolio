import { useEffect, Suspense, lazy } from "react";
import { Routes, Route, useLocation, Navigate } from "react-router-dom";
import { SWRConfig, useSWRConfig } from "swr";
import { ErrorBoundary } from "react-error-boundary";

import { api, trackPageVisit } from "@/lib/axios";
import { initWebSocket, setPresence } from "./websocket";
import ErrorFallback from "./components/ui/ErrorFallback";
import { reportError } from "./errorReporter";
import AscendLayout from "./features/ascend/components/AscendLayout";

const Home = lazy(() => import("./pages/Home"));
const ProjectDetail = lazy(() => import("./pages/ProjectDetail"));
const NotFound = lazy(() => import("./pages/NotFound"));
const Journal = lazy(() => import("./pages/Journal"));
const JournalEntry = lazy(() => import("./pages/JournalEntry"));
// the admin panel (MUI, forms, data grid…) is its own lazy bundle
const AdminApp = lazy(() => import("./admin/AdminApp"));

/** tiny CSS spinner (no UI library on the public critical path) */
const LoadingScreen = () => (
  <div className="boot-loader" role="status" aria-label="Memuat" />
);

function WebSocketInitializer() {
  const { mutate } = useSWRConfig();
  useEffect(() => {
    initWebSocket((key) => mutate(key));
  }, [mutate]);
  return null;
}

const fetcher = (url: string) => api.get(url).then((res) => res.data);

function App() {
  const location = useLocation();
  const isAdminPage = location.pathname.startsWith("/admin");

  useEffect(() => {
    document.body.setAttribute("data-color-mode", "dark");
  }, []);

  useEffect(() => {
    // live presence follows every route (home sections refine it)
    setPresence(location.pathname);
    if (!isAdminPage && location.pathname !== "/") {
      void trackPageVisit(location.pathname);
    }
  }, [location.pathname, isAdminPage]);

  const pub = (el: React.ReactNode) => <AscendLayout>{el}</AscendLayout>;

  return (
    <ErrorBoundary FallbackComponent={ErrorFallback} onError={reportError}>
      <SWRConfig value={{ fetcher, revalidateOnFocus: false }}>
        <WebSocketInitializer />
        <Suspense fallback={<LoadingScreen />}>
          <Routes location={location}>
            <Route path="/" element={pub(<Home />)} />
            <Route path="/projects/:slug" element={pub(<ProjectDetail />)} />
            <Route path="/journal" element={pub(<Journal />)} />
            <Route path="/journal/:slug" element={pub(<JournalEntry />)} />
            <Route
              path="/projects"
              element={
                <Navigate to="/" state={{ scrollTo: "projects" }} replace />
              }
            />
            <Route
              path="/about"
              element={
                <Navigate to="/" state={{ scrollTo: "about" }} replace />
              }
            />
            <Route path="/admin/*" element={<AdminApp />} />
            <Route path="*" element={pub(<NotFound />)} />
          </Routes>
        </Suspense>
      </SWRConfig>
    </ErrorBoundary>
  );
}

export default App;
