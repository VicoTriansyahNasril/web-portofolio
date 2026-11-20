import { createTheme } from "@mui/material/styles";

/**
 * Admin-panel theme, matched to the public "Ascend" design:
 * deep space background, warm amber accent, Fraunces display + Geist text.
 */
const C = {
  bg: "#07080f",
  paper: "rgba(14, 16, 25, 0.78)",
  fg: "#ece8df",
  fg2: "#a8a59c",
  fg3: "#66655f",
  line: "rgba(236,232,223,.1)",
  amber: "#e0a458",
  sage: "#86b59c",
  slate: "#7c93d6",
  rose: "#c98a95",
};

export const getTheme = (mode: "light" | "dark" = "dark") =>
  createTheme({
    palette: {
      mode,
      primary: { main: C.amber, contrastText: "#1a1206" },
      secondary: { main: C.sage, contrastText: "#0b1a12" },
      background: { default: C.bg, paper: C.paper },
      text: { primary: C.fg, secondary: C.fg2, disabled: C.fg3 },
      divider: C.line,
      success: { main: C.sage },
      error: { main: "#e06c5f" },
      warning: { main: C.amber },
      info: { main: C.slate },
    },
    shape: { borderRadius: 14 },
    typography: {
      fontFamily: [
        "Geist",
        "Inter",
        "system-ui",
        "Segoe UI",
        "Roboto",
        "Arial",
      ].join(","),
      h1: {
        fontFamily: "Fraunces, Georgia, serif",
        fontWeight: 300,
        letterSpacing: "-0.03em",
        fontSize: "3rem",
      },
      h2: {
        fontFamily: "Fraunces, Georgia, serif",
        fontWeight: 300,
        letterSpacing: "-0.03em",
        fontSize: "2.4rem",
      },
      h3: {
        fontFamily: "Fraunces, Georgia, serif",
        fontWeight: 300,
        letterSpacing: "-0.02em",
        fontSize: "2rem",
      },
      h4: {
        fontFamily: "Fraunces, Georgia, serif",
        fontWeight: 300,
        letterSpacing: "-0.02em",
        fontSize: "1.9rem",
      },
      h5: {
        fontFamily: "Fraunces, Georgia, serif",
        fontWeight: 300,
        letterSpacing: "-0.02em",
        fontSize: "1.6rem",
      },
      h6: { fontWeight: 500, fontSize: "1.05rem" },
      overline: {
        fontFamily: '"Geist Mono", ui-monospace, monospace',
        letterSpacing: ".14em",
        fontSize: ".68rem",
        color: C.fg3,
      },
      button: {
        fontWeight: 500,
        letterSpacing: ".01em",
        textTransform: "none",
      },
    },
    components: {
      MuiCssBaseline: {
        styleOverrides: {
          body: { backgroundColor: C.bg, color: C.fg },
          "*::-webkit-scrollbar": { width: 10, height: 10 },
          "*::-webkit-scrollbar-thumb": {
            background: "rgba(236,232,223,.18)",
            borderRadius: 999,
            border: "2px solid transparent",
            backgroundClip: "padding-box",
          },
        },
      },
      MuiAppBar: {
        styleOverrides: {
          root: {
            backdropFilter: "blur(14px)",
            WebkitBackdropFilter: "blur(14px)",
            background: "rgba(7,8,15,.72)",
            borderBottom: `1px solid ${C.line}`,
            boxShadow: "none",
          },
        },
      },
      MuiPaper: {
        defaultProps: { elevation: 0 },
        styleOverrides: {
          root: {
            backgroundImage: "none",
            backdropFilter: "blur(10px)",
            WebkitBackdropFilter: "blur(10px)",
            backgroundColor: C.paper,
            border: `1px solid ${C.line}`,
          },
        },
      },
      MuiCard: { styleOverrides: { root: { backgroundColor: "transparent" } } },
      MuiButton: {
        defaultProps: { disableElevation: true },
        styleOverrides: {
          root: {
            borderRadius: 999,
            paddingInline: 18,
            transition:
              "transform .25s cubic-bezier(.2,.8,.2,1), border-color .2s, background .2s",
            "&:active": { transform: "translateY(1px)" },
          },
          containedPrimary: {
            background: C.fg,
            color: C.bg,
            "&:hover": { background: "#fff" },
          },
          outlined: {
            borderColor: "rgba(236,232,223,.3)",
            color: C.fg,
            "&:hover": {
              borderColor: C.fg,
              background: "rgba(236,232,223,.05)",
            },
          },
          text: {
            color: C.fg2,
            "&:hover": { color: C.fg, background: "rgba(236,232,223,.06)" },
          },
        },
      },
      MuiChip: {
        styleOverrides: {
          root: { borderRadius: 999, fontWeight: 500 },
          outlined: { borderColor: C.line },
        },
      },
      MuiTextField: { defaultProps: { variant: "outlined", size: "small" } },
      MuiOutlinedInput: {
        styleOverrides: {
          root: {
            borderRadius: 10,
            background: "rgba(236,232,223,.04)",
            "& fieldset": { borderColor: C.line },
            "&:hover fieldset": { borderColor: "rgba(236,232,223,.3)" },
            "&.Mui-focused fieldset": { borderColor: C.amber, borderWidth: 1 },
          },
        },
      },
      MuiInputLabel: { styleOverrides: { root: { color: C.fg3 } } },
      MuiTableCell: { styleOverrides: { root: { borderBottomColor: C.line } } },
      MuiDialog: {
        styleOverrides: {
          paper: { backgroundColor: "#0e1019", backgroundImage: "none" },
        },
      },
      MuiTooltip: {
        styleOverrides: {
          tooltip: { background: C.fg, color: C.bg, fontWeight: 500 },
        },
      },
      MuiContainer: {
        styleOverrides: {
          root: { "@media (max-width:600px)": { paddingInline: 12 } },
        },
      },
    },
  });
