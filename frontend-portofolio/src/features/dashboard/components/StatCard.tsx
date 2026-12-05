import { ReactNode } from "react";
import { Paper, Box, Typography } from "@mui/material";
import { Link as RouterLink } from "react-router-dom";

interface StatCardProps {
  icon: ReactNode;
  title: string;
  value: number | string;
  /** small line under the number, e.g. "8 published · 2 draft" */
  hint?: string;
  /** accent colour (CSS colour) */
  color: string;
  to?: string;
}

export default function StatCard({
  icon,
  title,
  value,
  hint,
  color,
  to,
}: StatCardProps) {
  const inner = (
    <Paper
      sx={{
        p: 2.5,
        height: "100%",
        display: "flex",
        flexDirection: "column",
        gap: 1.5,
        position: "relative",
        overflow: "hidden",
        transition:
          "transform .25s cubic-bezier(.2,.8,.2,1), border-color .25s",
        "&::before": {
          content: '""',
          position: "absolute",
          left: 0,
          top: 0,
          right: 0,
          height: 2,
          background: color,
          opacity: 0.8,
        },
        "&:hover": to
          ? { transform: "translateY(-3px)", borderColor: color }
          : undefined,
      }}
    >
      <Box sx={{ display: "flex", alignItems: "center", gap: 1.5 }}>
        <Box
          sx={{
            width: 36,
            height: 36,
            borderRadius: "50%",
            display: "grid",
            placeItems: "center",
            color,
            bgcolor: `color-mix(in srgb, ${color} 14%, transparent)`,
            boxShadow: `0 0 0 4px color-mix(in srgb, ${color} 10%, transparent)`,
          }}
        >
          {icon}
        </Box>
        <Typography variant="overline" sx={{ flex: 1 }}>
          {title}
        </Typography>
      </Box>
      <Typography
        sx={{
          fontFamily: "Fraunces, Georgia, serif",
          fontWeight: 300,
          fontSize: 40,
          lineHeight: 1,
          color,
          fontVariantNumeric: "tabular-nums",
        }}
      >
        {value}
      </Typography>
      {hint && (
        <Typography variant="body2" color="text.secondary">
          {hint}
        </Typography>
      )}
    </Paper>
  );
  return to ? (
    <RouterLink
      to={to}
      style={{ textDecoration: "none", display: "block", height: "100%" }}
    >
      {inner}
    </RouterLink>
  ) : (
    inner
  );
}
