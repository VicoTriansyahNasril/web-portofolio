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
import DeleteIcon from "@mui/icons-material/Delete";
import ReplyIcon from "@mui/icons-material/Reply";
import MarkEmailReadIcon from "@mui/icons-material/MarkEmailRead";
import MarkEmailUnreadIcon from "@mui/icons-material/MarkEmailUnread";
import {
  INBOX_KEY,
  UNREAD_KEY,
  inboxAPI,
  replyLink,
  type ContactMessage,
  type EmailStatus,
} from "@/features/contact/inboxAPI";
import { alert, confirm } from "@/utils/confirm";
import { apiErrorMessage } from "@/utils/apiError";

const MAIL_LABEL: Record<
  EmailStatus,
  [string, "success" | "warning" | "error" | "default"]
> = {
  sent: ["Email terkirim", "success"],
  pending: ["Email diproses", "default"],
  failed: ["Email gagal", "error"],
  off: ["Email nonaktif", "warning"],
};

const when = (iso: string) =>
  new Date(iso).toLocaleString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

/** Messages left through the public contact form (stored even when email fails). */
export default function AdminInbox() {
  const { data, error, isLoading, mutate } = useSWR(INBOX_KEY, inboxAPI.list);
  const { mutate: mutateKey } = useSWRConfig();
  const [filter, setFilter] = useState<"all" | "unread">("all");
  const [open, setOpen] = useState<number | null>(null);
  const items = useMemo(
    () => (data ?? []).filter((m) => filter === "all" || !m.read),
    [data, filter],
  );
  const unread = (data ?? []).filter((m) => !m.read).length;
  const mailOff = (data ?? []).some((m) => m.email_status === "off");

  const refresh = async () => {
    await mutate();
    await mutateKey(UNREAD_KEY);
  };
  const act = async (fn: () => Promise<void>, failText: string) => {
    try {
      await fn();
      await refresh();
    } catch (err) {
      void alert({
        title: "Gagal",
        icon: "error",
        text: apiErrorMessage(err, failText),
      });
    }
  };

  const toggle = (m: ContactMessage) => {
    const next = open === m.id ? null : m.id;
    setOpen(next);
    if (next !== null && !m.read)
      void act(
        () => inboxAPI.setRead(m.id, true),
        "Pesan tidak bisa ditandai.",
      );
  };
  const remove = async (m: ContactMessage) => {
    const res = await confirm({
      title: `Hapus pesan dari ${m.name}?`,
      text: "Pesan ini akan hilang permanen.",
    });
    if (res.isConfirmed)
      await act(() => inboxAPI.remove(m.id), "Pesan tidak bisa dihapus.");
  };

  if (isLoading)
    return (
      <Box sx={{ display: "grid", placeItems: "center", minHeight: 400 }}>
        <CircularProgress />
      </Box>
    );

  return (
    <Box sx={{ maxWidth: 900, mx: "auto" }}>
      <Stack
        direction="row"
        justifyContent="space-between"
        alignItems="center"
        sx={{ mb: 3 }}
      >
        <Box>
          <Typography variant="overline">Form kontak</Typography>
          <Typography variant="h5" fontWeight={800}>
            Inbox{" "}
            {unread > 0 && (
              <Chip size="small" color="primary" label={`${unread} baru`} />
            )}
          </Typography>
        </Box>
        <ToggleButtonGroup
          size="small"
          exclusive
          value={filter}
          onChange={(_, v: "all" | "unread" | null) => v && setFilter(v)}
        >
          <ToggleButton value="all">Semua</ToggleButton>
          <ToggleButton value="unread">Belum dibaca</ToggleButton>
        </ToggleButtonGroup>
      </Stack>

      {error && (
        <Alert
          severity="error"
          sx={{ mb: 2 }}
          action={
            <Button color="inherit" size="small" onClick={() => void refresh()}>
              Retry
            </Button>
          }
        >
          {apiErrorMessage(error, "Gagal memuat inbox.")}
        </Alert>
      )}
      {mailOff && (
        <Alert severity="info" sx={{ mb: 2 }}>
          Notifikasi email belum aktif, jadi pesan hanya tersimpan di sini. Isi{" "}
          <code>RESEND_API_KEY</code> di server (Render) untuk menerima email
          setiap ada pesan baru.
        </Alert>
      )}

      {!error && items.length === 0 && (
        <Paper sx={{ p: 4, textAlign: "center" }}>
          <Typography color="text.secondary">
            {filter === "unread"
              ? "Semua pesan sudah dibaca."
              : "Belum ada pesan masuk."}
          </Typography>
        </Paper>
      )}

      <Stack spacing={1.5}>
        {items.map((m) => {
          const [mailText, mailColor] =
            MAIL_LABEL[m.email_status] ?? MAIL_LABEL.off;
          const isOpen = open === m.id;
          return (
            <Paper
              key={m.id}
              sx={{
                p: 2,
                borderLeft: (t) =>
                  `3px solid ${m.read ? "transparent" : t.palette.primary.main}`,
              }}
            >
              <Stack direction="row" spacing={2} alignItems="flex-start">
                <Box
                  role="button"
                  tabIndex={0}
                  aria-expanded={isOpen}
                  onClick={() => toggle(m)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      toggle(m);
                    }
                  }}
                  sx={{ flex: 1, minWidth: 0, cursor: "pointer" }}
                >
                  <Stack
                    direction="row"
                    spacing={1}
                    alignItems="center"
                    mb={0.5}
                    flexWrap="wrap"
                  >
                    <Typography fontWeight={m.read ? 500 : 800}>
                      {m.name}
                    </Typography>
                    <Typography variant="body2" color="text.secondary">
                      {m.email}
                    </Typography>
                    <Chip
                      size="small"
                      variant="outlined"
                      color={mailColor}
                      label={mailText}
                    />
                  </Stack>
                  <Typography variant="caption" color="text.secondary">
                    {when(m.created_at)}
                  </Typography>
                  <Typography
                    variant="body2"
                    sx={{
                      mt: 1,
                      whiteSpace: isOpen ? "pre-wrap" : "nowrap",
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      overflowWrap: "anywhere",
                    }}
                  >
                    {m.message}
                  </Typography>
                </Box>
                <Stack direction="row" spacing={0.5}>
                  <Tooltip title="Balas lewat email">
                    <IconButton component="a" href={replyLink(m)}>
                      <ReplyIcon />
                    </IconButton>
                  </Tooltip>
                  <Tooltip
                    title={
                      m.read ? "Tandai belum dibaca" : "Tandai sudah dibaca"
                    }
                  >
                    <IconButton
                      onClick={() =>
                        void act(
                          () => inboxAPI.setRead(m.id, !m.read),
                          "Pesan tidak bisa ditandai.",
                        )
                      }
                    >
                      {m.read ? <MarkEmailUnreadIcon /> : <MarkEmailReadIcon />}
                    </IconButton>
                  </Tooltip>
                  <Tooltip title="Hapus">
                    <IconButton color="error" onClick={() => void remove(m)}>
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
