import { Box, Paper, Typography } from "@mui/material";
import LoginForm from "../components/LoginForm";
import Starfield from "@/features/ascend/components/Starfield";
import { BrandMark } from "@/features/ascend/components/Nav";

export default function LoginPage() {
  return (
    <Box
      className="admin-background"
      sx={{
        minHeight: "100vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        p: 2,
        position: "relative",
      }}
    >
      <Starfield />
      <Paper sx={{ p: 4, width: "100%", maxWidth: 420, borderRadius: 4 }}>
        <Box
          sx={{
            display: "flex",
            alignItems: "center",
            gap: 1.5,
            mb: 3,
            color: "text.primary",
          }}
        >
          <BrandMark />
          <Typography variant="overline">Panel admin</Typography>
        </Box>
        <Typography variant="h3" mb={1}>
          Kembali ke{" "}
          <Box component="i" sx={{ color: "primary.main" }}>
            orbit.
          </Box>
        </Typography>
        <Typography variant="body2" color="text.secondary" mb={4}>
          Masuk untuk mengelola isi portofolio.
        </Typography>
        <LoginForm />
      </Paper>
    </Box>
  );
}
