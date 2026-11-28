import { useState, useEffect, FormEvent } from "react";
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  TextField,
  Stack,
  MenuItem,
  Typography,
  Alert,
} from "@mui/material";
import { Experience, ExperienceDTO } from "../types";
import { monthParts } from "@/utils/monthDate";

interface ExperienceFormModalProps {
  open: boolean;
  onClose: () => void;
  onSubmit: (data: Partial<ExperienceDTO>) => Promise<void>;
  initialData?: Experience | null;
}

const TYPES = ["Pekerjaan Penuh Waktu", "Magang", "Organisasi", "Pendidikan"];
const MONTHS = Array.from({ length: 12 }, (_, i) => ({
  value: i,
  label: new Date(Date.UTC(2000, i, 1)).toLocaleString("id-ID", {
    month: "long",
    timeZone: "UTC",
  }),
}));

type Form = {
  type: string;
  title: string;
  entity_name: string;
  location: string;
  description: string;
  start_month: number;
  start_year: string;
  end_month: number;
  /** empty = still ongoing */
  end_year: string;
};

const empty = (): Form => ({
  type: "Magang",
  title: "",
  entity_name: "",
  location: "",
  description: "",
  start_month: 0,
  start_year: String(new Date().getFullYear()),
  end_month: 0,
  end_year: "",
});

/** months are stored as the 1st of the month at 00:00 UTC, so they read the
 *  same in every time zone (local midnight used to shift to the previous month) */
const monthISO = (year: string, month: number) =>
  new Date(Date.UTC(Number(year), month, 1)).toISOString();

export default function ExperienceFormModal({
  open,
  onClose,
  onSubmit,
  initialData,
}: ExperienceFormModalProps) {
  const [form, setForm] = useState<Form>(empty);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const set = <K extends keyof Form>(k: K, v: Form[K]) =>
    setForm((f) => ({ ...f, [k]: v }));

  useEffect(() => {
    if (!open) return;
    setError("");
    if (!initialData) return setForm(empty());
    const start = monthParts(initialData.start_date) ?? {
      year: new Date().getFullYear(),
      month: 0,
    };
    const end = monthParts(initialData.end_date);
    setForm({
      type: initialData.type,
      title: initialData.title,
      entity_name: initialData.entity_name,
      location: initialData.location ?? "",
      description: initialData.description ?? "",
      start_month: start.month,
      start_year: String(start.year),
      end_month: end ? end.month : 0,
      end_year: end ? String(end.year) : "",
    });
  }, [initialData, open]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const sy = Number(form.start_year),
      ey = Number(form.end_year);
    if (!Number.isInteger(sy) || sy < 1950 || sy > 2100)
      return setError("Tahun mulai tidak valid.");
    if (form.end_year) {
      if (!Number.isInteger(ey) || ey < 1950 || ey > 2100)
        return setError("Tahun selesai tidak valid.");
      if (ey * 12 + form.end_month < sy * 12 + form.start_month)
        return setError("Tanggal selesai tidak boleh sebelum tanggal mulai.");
    }
    setError("");
    setSaving(true);
    try {
      await onSubmit({
        type: form.type,
        title: form.title.trim(),
        entity_name: form.entity_name.trim(),
        location: form.location.trim(),
        description: form.description,
        start_date: monthISO(form.start_year, form.start_month),
        end_date: form.end_year
          ? monthISO(form.end_year, form.end_month)
          : null,
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog
      open={open}
      onClose={saving ? undefined : onClose}
      fullWidth
      maxWidth="sm"
    >
      <form onSubmit={(e) => void handleSubmit(e)}>
        <DialogTitle fontWeight={700}>
          {initialData ? "Edit Experience" : "Add Experience"}
        </DialogTitle>
        <DialogContent>
          <Stack spacing={2} pt={1}>
            {error && <Alert severity="error">{error}</Alert>}
            <TextField
              select
              label="Type"
              value={form.type}
              onChange={(e) => set("type", e.target.value)}
              fullWidth
            >
              {TYPES.map((opt) => (
                <MenuItem key={opt} value={opt}>
                  {opt}
                </MenuItem>
              ))}
            </TextField>
            <TextField
              label="Title"
              value={form.title}
              onChange={(e) => set("title", e.target.value)}
              required
              fullWidth
            />
            <TextField
              label="Company / Org"
              value={form.entity_name}
              onChange={(e) => set("entity_name", e.target.value)}
              required
              fullWidth
            />
            <TextField
              label="Location"
              value={form.location}
              onChange={(e) => set("location", e.target.value)}
              fullWidth
            />
            <TextField
              label="Description"
              value={form.description}
              onChange={(e) => set("description", e.target.value)}
              multiline
              rows={4}
              fullWidth
            />

            <Typography variant="subtitle2">Start date</Typography>
            <Stack direction="row" spacing={2}>
              <TextField
                select
                label="Month"
                value={form.start_month}
                onChange={(e) => set("start_month", Number(e.target.value))}
                fullWidth
              >
                {MONTHS.map((m) => (
                  <MenuItem key={m.value} value={m.value}>
                    {m.label}
                  </MenuItem>
                ))}
              </TextField>
              <TextField
                label="Year"
                type="number"
                value={form.start_year}
                onChange={(e) => set("start_year", e.target.value)}
                required
                fullWidth
              />
            </Stack>

            <Typography variant="subtitle2">
              End date (leave the year empty if ongoing)
            </Typography>
            <Stack direction="row" spacing={2}>
              <TextField
                select
                label="Month"
                value={form.end_month}
                onChange={(e) => set("end_month", Number(e.target.value))}
                disabled={!form.end_year}
                fullWidth
              >
                {MONTHS.map((m) => (
                  <MenuItem key={m.value} value={m.value}>
                    {m.label}
                  </MenuItem>
                ))}
              </TextField>
              <TextField
                label="Year"
                type="number"
                value={form.end_year}
                onChange={(e) => set("end_year", e.target.value)}
                fullWidth
              />
            </Stack>
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" variant="contained" disabled={saving}>
            {saving ? "Saving..." : "Save"}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
