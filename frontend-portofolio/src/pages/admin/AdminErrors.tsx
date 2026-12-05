import { useMemo, useState } from "react";
import useSWR, { useSWRConfig } from "swr";
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  IconButton,
  Paper,
  Stack,
  ToggleButton,
  ToggleButtonGroup,
  Tooltip,
  Typography,
} from "@mui/material";
import CheckCircleIcon from "@mui/icons-material/CheckCircle";
import ReplayIcon from "@mui/icons-material/Replay";
import DeleteIcon from "@mui/icons-material/Delete";
import {
  ERRORS_KEY,
  UNRESOLVED_KEY,
  errorsAPI,
  type ErrorReport,
} from "@/features/errors/errorsAPI";
import { alert, confirm } from "@/utils/confirm";
import { apiErrorMessage } from "@/utils/apiError";

const when = (iso: string) =>
  new Date(iso).toLocaleString("id-ID", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });

/** Errors from visitors' browsers and from the API, grouped by kind. */
export default function AdminErrors() {
  const { data, error, isLoading, mutate } = useSWR(ERRORS_KEY, errorsAPI.list);
  const { mutate: mutateKey } = useSWRConfig();
  const [show, setShow] = useState<"open" | "all">("open");
  const [open, setOpen] = useState<number | null>(null);
  const all = useMemo(() => data ?? [], [data]);
  const items = show === "open" ? all.filter((e) => !e.resolved) : all;
  const resolvedCount = all.filter((e) => e.resolved).length;

  const act = async (fn: () => Promise<unknown>, failText: string) => {
    try {
      await fn();
      await mutate();
      await mutateKey(UNRESOLVED_KEY);
    } catch (err) {
      void alert({
        title: "Gagal",
        icon: "error",
        text: apiErrorMessage(err, failText),
      });
    }
  };
  const clearResolved = async () => {
    const res = await confirm({
      title: `Hapus ${resolvedCount} error yang sudah selesai?`,
      text: "Error yang muncul lagi akan tercatat ulang.",
    });
    if (res.isConfirmed)
      await act(errorsAPI.clearResolved, "Error tidak bisa dihapus.");
  };

  if (isLoading)
    return (
      <Box sx={{ display: "grid", placeItems: "center", minHeight: 400 }}>
        <CircularProgress />
      </Box>
    );

  return (
    <Box sx={{ maxWidth: 1000, mx: "auto" }}>
      <Stack
        direction="row"
        justifyContent="space-between"
        alignItems="center"
        flexWrap="wrap"
        gap={2}
        sx={{ mb: 3 }}
      >
        <Box>
          <Typography variant="overline">Pemantauan</Typography>
          <Typography variant="h5" fontWeight={800}>
            Errors
          </Typography>
        </Box>
        <Stack direction="row" spacing={1} alignItems="center">
          {resolvedCount > 0 && (
            <Button
              size="small"
              color="inherit"
              onClick={() => void clearResolved()}
            >
              Hapus yang selesai ({resolvedCount})
            </Button>
          )}
          <ToggleButtonGroup
            size="small"
            exclusive
            value={show}
            onChange={(_, v: "open" | "all" | null) => v && setShow(v)}
          >
            <ToggleButton value="open">Terbuka</ToggleButton>
            <ToggleButton value="all">Semua</ToggleButton>
          </ToggleButtonGroup>
        </Stack>
      </Stack>

      {error && (
        <Alert
          severity="error"
          sx={{ mb: 2 }}
          action={
            <Button color="inherit" size="small" onClick={() => void mutate()}>
              Retry
            </Button>
          }
        >
          {apiErrorMessage(error, "Gagal memuat daftar error.")}
        </Alert>
      )}

      {!error && items.length === 0 && (
        <Paper sx={{ p: 4, textAlign: "center" }}>
          <Typography color="text.secondary">
            {show === "open"
              ? "Tidak ada error terbuka. Semua berjalan normal."
              : "Belum ada error tercatat."}
          </Typography>
        </Paper>
      )}

      <Stack spacing={1.5}>
        {items.map((e: ErrorReport) => {
          const expanded = open === e.id;
          return (
            <Paper
              key={e.id}
              sx={{ p: 2, opacity: e.resolved ? 0.6 : 1 }}
              variant={e.resolved ? "outlined" : "elevation"}
            >
              <Stack direction="row" spacing={2} alignItems="flex-start">
                <Box
                  role="button"
                  tabIndex={0}
                  aria-expanded={expanded}
                  onClick={() => setOpen(expanded ? null : e.id)}
                  onKeyDown={(ev) => {
                    if (ev.key === "Enter" || ev.key === " ") {
                      ev.preventDefault();
                      setOpen(expanded ? null : e.id);
                    }
                  }}
                  sx={{ flex: 1, minWidth: 0, cursor: "pointer" }}
                >
                  <Stack
                    direction="row"
                    spacing={1}
                    alignItems="center"
                    flexWrap="wrap"
                    mb={0.5}
                  >
                    <Chip
                      size="small"
                      label={e.source === "server" ? "Server" : "Browser"}
                      color={e.source === "server" ? "error" : "warning"}
                      variant="outlined"
                    />
                    <Chip size="small" label={`${e.count}×`} />
                    {e.path && (
                      <Typography variant="caption" color="text.secondary">
                        {e.path}
                      </Typography>
                    )}
                    <Typography variant="caption" color="text.secondary">
                      terakhir {when(e.last_seen)} · pertama{" "}
                      {when(e.first_seen)}
                    </Typography>
                  </Stack>
                  <Typography
                    fontWeight={600}
                    sx={{ overflowWrap: "anywhere" }}
                  >
                    {e.message}
                  </Typography>
                  {expanded && (
                    <Box sx={{ mt: 1.5 }}>
                      {e.stack && (
                        <Box
                          component="pre"
                          sx={{
                            m: 0,
                            p: 1.5,
                            fontSize: 12,
                            overflowX: "auto",
                            bgcolor: "rgba(255,255,255,0.04)",
                            borderRadius: 1,
                          }}
                        >
                          {e.stack}
                        </Box>
                      )}
                      {e.user_agent && (
                        <Typography
                          variant="caption"
                          color="text.secondary"
                          component="p"
                          sx={{ mt: 1 }}
                        >
                          {e.user_agent}
                        </Typography>
                      )}
                    </Box>
                  )}
                </Box>
                <Stack direction="row" spacing={0.5}>
                  <Tooltip title={e.resolved ? "Buka lagi" : "Tandai selesai"}>
                    <IconButton
                      color={e.resolved ? "default" : "success"}
                      onClick={() =>
                        void act(
                          () => errorsAPI.setResolved(e.id, !e.resolved),
                          "Status tidak bisa diubah.",
                        )
                      }
                    >
                      {e.resolved ? <ReplayIcon /> : <CheckCircleIcon />}
                    </IconButton>
                  </Tooltip>
                  <Tooltip title="Hapus">
                    <IconButton
                      color="error"
                      onClick={() =>
                        void act(
                          () => errorsAPI.remove(e.id),
                          "Error tidak bisa dihapus.",
                        )
                      }
                    >
                      <DeleteIcon />
                    </IconButton>
                  </Tooltip>
                </Stack>
              </Stack>
            </Paper>
          );
        })}
      </Stack>
    </Box>
  );
}
