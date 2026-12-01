import { useMemo, useState } from "react";
import useSWR from "swr";
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  FormControlLabel,
  Paper,
  Stack,
  Switch,
  TextField,
  Typography,
} from "@mui/material";
import RestartAltIcon from "@mui/icons-material/RestartAlt";
import SaveIcon from "@mui/icons-material/Save";
import {
  COPY_DEFAULTS,
  COPY_SECTIONS,
  skillGroupDefault,
  skillGroupKey,
} from "@/features/siteCopy/fields";
import { fetchSiteCopy } from "@/features/siteCopy/useSiteCopy";
import { siteCopyAPI } from "@/features/siteCopy/api";
import { shownTexts, textsToSave } from "@/features/siteCopy/edit";
import { skillAPI } from "@/features/skills/api/skillAPI";
import { alert } from "@/utils/confirm";
import { apiErrorMessage } from "@/utils/apiError";

type Field = {
  key: string;
  def: string;
  label: string;
  multiline?: boolean;
  toggle?: boolean;
  hint?: string;
};
type Section = { title: string; where: string; fields: Field[] };

/** Admin for the public site's wording (section titles, taglines, SEO …). */
export default function AdminSiteCopy() {
  const {
    data: stored,
    error,
    isLoading,
    mutate,
  } = useSWR("admin:site-copy", fetchSiteCopy, { revalidateOnFocus: false });
  const { data: skills } = useSWR("/api/admin/skills", skillAPI.getAllAdmin, {
    revalidateOnFocus: false,
  });
  const [edits, setEdits] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const sections = useMemo<Section[]>(() => {
    const fixed = COPY_SECTIONS.map((s) => ({
      ...s,
      fields: s.fields.map((f) => ({ ...f, def: COPY_DEFAULTS[f.key] })),
    }));
    const groups = [
      ...new Set((skills ?? []).map((s) => (s.group || "Lainnya").trim())),
    ].sort();
    if (!groups.length) return fixed;
    return [
      ...fixed,
      {
        title: "Grup keahlian",
        where:
          "Beranda, kartu di section Keahlian (nama grup dari menu Skills)",
        fields: groups.flatMap((g) => {
          const d = skillGroupDefault(g);
          return [
            {
              key: skillGroupKey(g, "title"),
              def: d.title,
              label: `${g}: judul`,
            },
            {
              key: skillGroupKey(g, "desc"),
              def: d.desc,
              label: `${g}: deskripsi`,
            },
          ];
        }),
      },
    ];
  }, [skills]);

  const fields = useMemo(() => sections.flatMap((s) => s.fields), [sections]);
  const values = useMemo(
    () => ({ ...shownTexts(stored ?? {}, fields), ...edits }),
    [stored, fields, edits],
  );
  const dirty = Object.keys(edits).length > 0;

  const set = (key: string, v: string) => setEdits((e) => ({ ...e, [key]: v }));

  const save = async () => {
    setSaving(true);
    try {
      const saved = await siteCopyAPI.save(
        textsToSave(stored ?? {}, values, fields),
      );
      await mutate(saved, { revalidate: false });
      setEdits({});
      void alert({ title: "Tersimpan", text: "Teks situs sudah diperbarui." });
    } catch (err) {
      void alert({
        title: "Gagal menyimpan",
        icon: "error",
        text: apiErrorMessage(err, "Teks tidak bisa disimpan."),
      });
    } finally {
      setSaving(false);
    }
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
        sx={{
          mb: 3,
          position: "sticky",
          top: 72,
          zIndex: 2,
          py: 1.5,
          backdropFilter: "blur(8px)",
        }}
      >
        <Box>
          <Typography variant="overline">Situs publik</Typography>
          <Typography variant="h5" fontWeight={800}>
            Site Text
          </Typography>
        </Box>
        <Stack direction="row" spacing={1}>
          {dirty && (
            <Button color="inherit" onClick={() => setEdits({})}>
              Batalkan
            </Button>
          )}
          <Button
            variant="contained"
            startIcon={<SaveIcon />}
            disabled={!dirty || saving || !!error}
            onClick={() => void save()}
          >
            {saving ? "Menyimpan…" : "Simpan"}
          </Button>
        </Stack>
      </Stack>

      {error ? (
        <Alert
          severity="error"
          action={
            <Button color="inherit" size="small" onClick={() => void mutate()}>
              Retry
            </Button>
          }
        >
          {apiErrorMessage(error, "Gagal memuat teks situs.")}
        </Alert>
      ) : (
        <>
          <Alert severity="info" sx={{ mb: 3 }}>
            Teks yang dikosongkan atau sama dengan bawaan memakai teks bawaan.
            Format: <code>*kata*</code> = aksen miring di judul,{" "}
            <code>**kata**</code> = tebal, baris baru = pindah baris.
          </Alert>
          <Stack spacing={3}>
            {sections.map((s) => (
              <Paper key={s.title} sx={{ p: 3 }}>
                <Typography variant="h6" fontWeight={700}>
                  {s.title}
                </Typography>
                <Typography variant="body2" color="text.secondary" mb={2}>
                  {s.where}
                </Typography>
                <Stack spacing={2.5}>
                  {s.fields.map((f) =>
                    f.toggle ? (
                      <FormControlLabel
                        key={f.key}
                        label={f.label}
                        control={
                          <Switch
                            checked={values[f.key] !== "off"}
                            onChange={(e) =>
                              set(f.key, e.target.checked ? "on" : "off")
                            }
                          />
                        }
                      />
                    ) : (
                      <FieldRow
                        key={f.key}
                        f={f}
                        value={values[f.key] ?? ""}
                        onChange={(v) => set(f.key, v)}
                      />
                    ),
                  )}
                </Stack>
              </Paper>
            ))}
          </Stack>
        </>
      )}
    </Box>
  );
}

function FieldRow({
  f,
  value,
  onChange,
}: {
  f: Field;
  value: string;
  onChange: (v: string) => void;
}) {
  const changed = f.def !== "" && value.trim() !== f.def.trim();
  return (
    <Box>
      <TextField
        fullWidth
        label={f.label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        multiline={f.multiline}
        minRows={f.multiline ? 2 : undefined}
        placeholder={f.def || undefined}
        helperText={f.hint}
        slotProps={{ htmlInput: { maxLength: 2000 } }}
      />
      {changed && (
        <Button
          size="small"
          startIcon={<RestartAltIcon />}
          onClick={() => onChange(f.def)}
          sx={{ mt: 0.5 }}
        >
          Kembalikan bawaan
        </Button>
      )}
    </Box>
  );
}
