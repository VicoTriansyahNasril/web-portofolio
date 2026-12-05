import { useEffect, useState, FormEvent } from "react";
import {
  Alert,
  Autocomplete,
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  FormControlLabel,
  MenuItem,
  Stack,
  Switch,
  TextField,
  Typography,
} from "@mui/material";
import BlockEditor from "./BlockEditor";
import { slugify } from "../slugify";
import { JOURNAL_KIND_LABEL } from "../format";
import {
  JOURNAL_KINDS,
  type JournalBlock,
  type JournalEntry,
  type JournalInput,
} from "../types";

const today = () => new Date().toISOString().slice(0, 10);
const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

const empty = (): JournalInput => ({
  slug: "",
  title: "",
  excerpt: "",
  kind: "catatan",
  date: today(),
  read_minutes: 0,
  tags: [],
  body: [{ t: "p", text: "" }],
  published: false,
});

/** drop empty blocks/list items before saving */
const cleanBody = (body: JournalBlock[]): JournalBlock[] =>
  body
    .map((b) =>
      b.t === "list"
        ? { ...b, items: b.items.map((x) => x.trim()).filter(Boolean) }
        : b,
    )
    .filter((b) => (b.t === "list" ? b.items.length > 0 : b.text.trim()));

export default function JournalFormDialog({
  open,
  initial,
  knownTags,
  onClose,
  onSubmit,
}: {
  open: boolean;
  initial: JournalEntry | null;
  knownTags: string[];
  onClose: () => void;
  onSubmit: (v: JournalInput) => Promise<void>;
}) {
  const [form, setForm] = useState<JournalInput>(empty);
  /** keep the slug in sync with the title until it's edited by hand */
  const [slugTouched, setSlugTouched] = useState(false);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const set = <K extends keyof JournalInput>(k: K, v: JournalInput[K]) =>
    setForm((f) => ({ ...f, [k]: v }));

  useEffect(() => {
    if (!open) return;
    setError("");
    if (initial) {
      const {
        slug,
        title,
        excerpt,
        kind,
        date,
        read_minutes,
        tags,
        body,
        published,
      } = initial;
      setForm({
        slug,
        title,
        excerpt,
        kind,
        date,
        read_minutes,
        tags,
        body,
        published,
      });
      setSlugTouched(true);
    } else {
      setForm(empty());
      setSlugTouched(false);
    }
  }, [open, initial]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const body = cleanBody(form.body);
    if (!form.title.trim()) return setError("Judul wajib diisi.");
    if (!SLUG_RE.test(form.slug))
      return setError(
        "Slug hanya huruf kecil, angka, dan tanda hubung (mis. log-pertama).",
      );
    if (body.length === 0) return setError("Isi artikel tidak boleh kosong.");
    setError("");
    setSaving(true);
    try {
      await onSubmit({ ...form, title: form.title.trim(), body });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog
      open={open}
      onClose={saving ? undefined : onClose}
      fullWidth
      maxWidth="md"
    >
      <form onSubmit={(e) => void submit(e)}>
        <DialogTitle fontWeight={700}>
          {initial ? "Edit log" : "Log baru"}
        </DialogTitle>
        <DialogContent dividers>
          <Stack spacing={2.25}>
            {error && <Alert severity="error">{error}</Alert>}
            <TextField
              label="Judul"
              required
              fullWidth
              value={form.title}
              onChange={(e) => {
                set("title", e.target.value);
                if (!slugTouched) set("slug", slugify(e.target.value));
              }}
            />
            <Stack direction={{ xs: "column", sm: "row" }} spacing={2}>
              <TextField
                label="Slug (URL)"
                required
                fullWidth
                value={form.slug}
                onChange={(e) => {
                  setSlugTouched(true);
                  set("slug", e.target.value.toLowerCase());
                }}
                helperText={`/journal/${form.slug || "…"}`}
              />
              <TextField
                select
                label="Jenis"
                value={form.kind}
                onChange={(e) =>
                  set("kind", e.target.value as JournalInput["kind"])
                }
                sx={{ minWidth: 190 }}
              >
                {JOURNAL_KINDS.map((k) => (
                  <MenuItem key={k} value={k}>
                    {JOURNAL_KIND_LABEL[k]}
                  </MenuItem>
                ))}
              </TextField>
              <TextField
                label="Tanggal"
                type="date"
                required
                value={form.date}
                onChange={(e) => set("date", e.target.value)}
                slotProps={{ inputLabel: { shrink: true } }}
                sx={{ minWidth: 170 }}
              />
            </Stack>
            <TextField
              label="Ringkasan"
              multiline
              minRows={2}
              fullWidth
              value={form.excerpt}
              onChange={(e) => set("excerpt", e.target.value)}
              helperText="Tampil di daftar log dan di bawah judul."
            />
            <Stack
              direction={{ xs: "column", sm: "row" }}
              spacing={2}
              alignItems="center"
            >
              <Autocomplete
                multiple
                freeSolo
                fullWidth
                options={knownTags}
                value={form.tags}
                onChange={(_, v) =>
                  set("tags", [
                    ...new Set(
                      v.map((t) => t.trim().replace(/^#/, "")).filter(Boolean),
                    ),
                  ])
                }
                renderValue={(value, getItemProps) =>
                  value.map((option, index) => {
                    const { key, ...rest } = getItemProps({ index });
                    return (
                      <Chip
                        key={key}
                        label={`#${option}`}
                        size="small"
                        {...rest}
                      />
                    );
                  })
                }
                renderInput={(params) => (
                  <TextField
                    {...params}
                    label="Tag"
                    placeholder="Ketik lalu Enter"
                  />
                )}
              />
              <TextField
                label="Menit baca"
                type="number"
                value={form.read_minutes || ""}
                onChange={(e) =>
                  set("read_minutes", Math.max(0, Number(e.target.value) || 0))
                }
                helperText="Kosong = dihitung otomatis"
                sx={{ width: 180 }}
              />
            </Stack>
            <Divider />
            <Box>
              <Typography variant="subtitle2" mb={1}>
                Isi artikel
              </Typography>
              <BlockEditor value={form.body} onChange={(v) => set("body", v)} />
            </Box>
          </Stack>
        </DialogContent>
        <DialogActions sx={{ px: 3, py: 2 }}>
          <FormControlLabel
            control={
              <Switch
                checked={form.published}
                onChange={(e) => set("published", e.target.checked)}
              />
            }
            label={form.published ? "Terbit" : "Draft"}
            sx={{ mr: "auto" }}
          />
          <Button onClick={onClose} disabled={saving} color="inherit">
            Batal
          </Button>
          <Button type="submit" variant="contained" disabled={saving}>
            {saving ? "Menyimpan…" : "Simpan"}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
