import { AppBar, Toolbar, Button, Box, Typography } from "@mui/material";
import { Link, useNavigate, useLocation } from "react-router-dom";
import { useAuth } from "@/features/auth/context/useAuth";
import { confirm } from "@/utils/confirm";
import { BrandMark } from "@/features/ascend/components/Nav";

const navItems = [
  { to: "/admin", label: "Dashboard" },
  { to: "/admin/projects", label: "Projects" },
  { to: "/admin/profile", label: "Profile" },
  { to: "/admin/skills", label: "Skills" },
  { to: "/admin/experiences", label: "Experiences" },
  { to: "/admin/achievements", label: "Achievements" },
  { to: "/admin/testimonials", label: "Testimonials" },
  { to: "/admin/journal", label: "Journal" },
  { to: "/admin/analytics", label: "Analytics" },
];

export default function AdminHeader() {
  const { logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const handleLogout = async () => {
    const ok = await confirm({
      title: "Logout?",
      text: "Are you sure you want to logout?",
      icon: "warning",
      confirmText: "Logout",
    });
    if (ok.isConfirmed) {
      await logout();
      void navigate("/admin/login", { replace: true });
    }
  };

  const isActive = (to: string) =>
    to === "/admin"
      ? location.pathname === "/admin"
      : location.pathname.startsWith(to);

  return (
    <AppBar position="sticky" color="inherit" elevation={0}>
      <Toolbar sx={{ minHeight: 64, gap: 2 }}>
        <Box
          component={Link}
          to="/"
          title="Lihat situs publik"
          sx={{
            display: "flex",
            alignItems: "center",
            gap: 1.25,
            color: "text.primary",
            textDecoration: "none",
            mr: 1,
            "& .mark": {
              transition: "transform 1.2s cubic-bezier(.2,.8,.2,1)",
            },
            "&:hover .mark": { transform: "rotate(180deg)" },
          }}
        >
          <BrandMark />
          <Typography
            variant="overline"
            sx={{ lineHeight: 1, display: { xs: "none", md: "block" } }}
          >
            Panel admin
          </Typography>
        </Box>

        <Box
          sx={{
            flex: 1,
            display: "flex",
            gap: 0.5,
            overflowX: "auto",
            alignItems: "center",
            "&::-webkit-scrollbar": { display: "none" },
          }}
        >
          {navItems.map((item) => {
            const on = isActive(item.to);
            return (
              <Button
                key={item.to}
                component={Link}
                to={item.to}
                size="small"
                sx={{
                  whiteSpace: "nowrap",
                  minWidth: "auto",
                  px: 1.5,
                  color: on ? "text.primary" : "text.secondary",
                  position: "relative",
                  "&::after": on
                    ? {
                        content: '""',
                        position: "absolute",
                        left: "50%",
                        bottom: 2,
                        width: 18,
                        height: 2,
                        borderRadius: 2,
                        transform: "translateX(-50%)",
                        background: "primary.main",
                        backgroundColor: (t) => t.palette.primary.main,
                      }
                    : {},
                }}
              >
                {item.label}
              </Button>
            );
          })}
        </Box>

        <Button
          variant="outlined"
          size="small"
          onClick={() => void handleLogout()}
        >
          Logout
        </Button>
      </Toolbar>
    </AppBar>
  );
}
