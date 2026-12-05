import { useMemo, useState } from "react";
import useSWR from "swr";
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  IconButton,
  Paper,
  Stack,
  Tooltip,
  Typography,
} from "@mui/material";
import AddIcon from "@mui/icons-material/Add";
import EditIcon from "@mui/icons-material/Edit";
import DeleteIcon from "@mui/icons-material/Delete";
import OpenInNewIcon from "@mui/icons-material/OpenInNew";
import VisibilityIcon from "@mui/icons-material/Visibility";
import { previewHref } from "@/features/preview/preview";
import { journalAPI } from "@/features/journal/api";
import { JOURNAL_KIND_LABEL, fmtDate, logNo } from "@/features/journal/format";
import type { JournalEntry, JournalInput } from "@/features/journal/types";
import JournalFormDialog from "@/features/journal/components/JournalFormDialog";
import { alert, confirm } from "@/utils/confirm";
import { apiErrorMessage } from "@/utils/apiError";

const KIND_COLOR: Record<string, string> = {
  catatan: "#93abe6",
  pelajaran: "#93c4a2",
  "behind-the-build": "#e9b35a",
  rilis: "#e39aa8",
};

/** Admin for the public journal ("Captain's Log") at /journal. */
export default function AdminJournal() {
  const { data, error, isLoading, mutate } = useSWR(
    "/api/admin/journal",
    journalAPI.getAdmin,
  );
  const items = useMemo(() => data ?? [], [data]);
  const [editing, setEditing] = useState<JournalEntry | null>(null);
  const [open, setOpen] = useState(false);
  const knownTags = useMemo(
    () => [...new Set(items.flatMap((e) => e.tags))].sort(),
    [items],
  );

  const openEditor = (e: JournalEntry | null) => {
    setEditing(e);
    setOpen(true);
  };

  const save = async (v: JournalInput) => {
    try {
      if (editing) await journalAPI.update(editing.id, v);
      else await journalAPI.create(v);
      setOpen(false);
      await mutate();
    } catch (err) {
      await alert({
        title: "Gagal menyimpan",
        icon: "error",
        text: apiErrorMessage(err, "Log tidak bisa disimpan."),
      });
    }
  };

  const remove = async (e: JournalEntry) => {
    const res = await confirm({
      title: `Hapus "${e.title}"?`,
      text: "Log ini akan hilang dari situs.",
    });
    if (!res.isConfirmed) return;
    try {
      await journalAPI.delete(e.id);
      await mutate();
    } catch (err) {
      await alert({
        title: "Gagal menghapus",
        icon: "error",
        text: apiErrorMessage(err, "Log tidak bisa dihapus."),
      });
    }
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
        sx={{ mb: 3 }}
      >
        <Box>
          <Typography variant="overline">Captain&apos;s Log</Typography>
          <Typography variant="h5" fontWeight={800}>
            Manage Journal
          </Typography>
        </Box>
        <Button
          startIcon={<AddIcon />}
          variant="contained"
          onClick={() => openEditor(null)}
        >
          Log baru
        </Button>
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
          {apiErrorMessage(error, "Gagal memuat journal.")}
        </Alert>
      )}

      {!error && items.length === 0 && (
        <Paper sx={{ p: 4, textAlign: "center" }}>
          <Typography color="text.secondary">
            Belum ada log. Tulis yang pertama.
          </Typography>
        </Paper>
      )}

      <Stack spacing={1.5}>
        {items.map((e) => (
          <Paper
            key={e.id}
            sx={{
              p: 2,
              display: "flex",
              gap: 2,
              alignItems: "center",
              borderLeft: `3px solid ${KIND_COLOR[e.kind] ?? "#888"}`,
            }}
          >
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <Stack direction="row" spacing={1} alignItems="center" mb={0.5}>
                <Typography variant="caption" color="text.secondary">
                  LOG #{logNo(e.id)}
                </Typography>
                <Chip
                  size="small"
                  label={JOURNAL_KIND_LABEL[e.kind]}
                  variant="outlined"
                  sx={{
                    borderColor: KIND_COLOR[e.kind],
                    color: KIND_COLOR[e.kind],
                  }}
                />
                {!e.published && (
                  <Chip size="small" label="Draft" color="warning" />
                )}
              </Stack>
              <Typography variant="h6" fontWeight={600} noWrap>
                {e.title}
              </Typography>
              <Typography variant="body2" color="text.secondary" noWrap>
                {fmtDate(e.date)} · {e.read_minutes} mnt baca
                {e.tags.length > 0 &&
                  ` · ${e.tags.map((t) => `#${t}`).join(" ")}`}
              </Typography>
            </Box>
            <Stack direction="row" spacing={0.5}>
              <Tooltip
                title={e.published ? "Lihat di situs" : "Pratinjau draft"}
              >
                <IconButton
                  component="a"
                  href={
                    e.published
                      ? `/journal/${e.slug}`
                      : previewHref(`/journal/${e.slug}`, e.id)
                  }
                  target="_blank"
                  rel="noreferrer"
                >
                  {e.published ? <OpenInNewIcon /> : <VisibilityIcon />}
                </IconButton>
              </Tooltip>
              <Tooltip title="Edit">
                <IconButton color="primary" onClick={() => openEditor(e)}>
                  <EditIcon />
                </IconButton>
              </Tooltip>
              <Tooltip title="Hapus">
                <IconButton color="error" onClick={() => void remove(e)}>
                  <DeleteIcon />
                </IconButton>
              </Tooltip>
            </Stack>
          </Paper>
        ))}
      </Stack>

      <JournalFormDialog
        open={open}
        initial={editing}
        knownTags={knownTags}
        onClose={() => setOpen(false)}
        onSubmit={save}
      />
    </Box>
  );
}
