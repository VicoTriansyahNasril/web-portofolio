import { ReactNode } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { Box, CircularProgress } from "@mui/material";
import { useAuth } from "../context/useAuth";

export default function PrivateRoute({ children }: { children: ReactNode }) {
  const { isAuthenticated, checking } = useAuth();
  const location = useLocation();

  if (checking)
    return (
      <Box sx={{ display: "grid", placeItems: "center", minHeight: "60vh" }}>
        <CircularProgress />
      </Box>
    );
  if (!isAuthenticated)
    return <Navigate to="/admin/login" state={{ from: location }} replace />;
  return <>{children}</>;
}
