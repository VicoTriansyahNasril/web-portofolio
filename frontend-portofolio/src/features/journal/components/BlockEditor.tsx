import {
  Box,
  Button,
  IconButton,
  MenuItem,
  Paper,
  Stack,
  TextField,
  Tooltip,
  Typography,
} from "@mui/material";
import AddIcon from "@mui/icons-material/Add";
import DeleteIcon from "@mui/icons-material/DeleteOutline";
import ArrowUpwardIcon from "@mui/icons-material/ArrowUpward";
import ArrowDownwardIcon from "@mui/icons-material/ArrowDownward";
import type { JournalBlock } from "../types";

type T = JournalBlock["t"];
const TYPES: { t: T; label: string }[] = [
  { t: "p", label: "Paragraf" },
  { t: "h", label: "Subjudul" },
  { t: "quote", label: "Kutipan" },
  { t: "list", label: "Daftar" },
  { t: "code", label: "Kode" },
];

/** switch a block's type, keeping its text where it makes sense */
function retype(b: JournalBlock, t: T): JournalBlock {
  const text = b.t === "list" ? b.items.join("\n") : b.text;
  if (t === "list")
    return { t, items: text.split("\n").filter((s) => s.trim()) };
  if (t === "code") return { t, lang: b.t === "code" ? b.lang : "", text };
  return { t, text };
}

/**
 * Article body as an ordered list of blocks (paragraph, subheading, quote,
 * list, code), the same shape the public page renders.
 */
export default function BlockEditor({
  value,
  onChange,
}: {
  value: JournalBlock[];
  onChange: (v: JournalBlock[]) => void;
}) {
  const set = (i: number, b: JournalBlock) =>
    onChange(value.map((x, k) => (k === i ? b : x)));
  const move = (i: number, d: -1 | 1) => {
    const j = i + d;
    if (j < 0 || j >= value.length) return;
    const next = [...value];
    [next[i], next[j]] = [next[j], next[i]];
    onChange(next);
  };
  const add = (t: T) => onChange([...value, retype({ t: "p", text: "" }, t)]);

  return (
    <Stack spacing={1.5}>
      {value.length === 0 && (
        <Typography variant="body2" color="text.secondary">
          Isi artikel masih kosong. Tambahkan blok di bawah.
        </Typography>
      )}
      {value.map((b, i) => (
        <Paper key={i} variant="outlined" sx={{ p: 1.5 }}>
          <Stack direction="row" spacing={1} alignItems="center" mb={1}>
            <TextField
              select
              size="small"
              value={b.t}
              onChange={(e) => set(i, retype(b, e.target.value as T))}
              sx={{ width: 150 }}
            >
              {TYPES.map((o) => (
                <MenuItem key={o.t} value={o.t}>
                  {o.label}
                </MenuItem>
              ))}
            </TextField>
            {b.t === "code" && (
              <TextField
                size="small"
                label="Bahasa"
                value={b.lang ?? ""}
                onChange={(e) => set(i, { ...b, lang: e.target.value })}
                sx={{ width: 140 }}
              />
            )}
            <Box flex={1} />
            <Tooltip title="Naik">
              <span>
                <IconButton
                  size="small"
                  onClick={() => move(i, -1)}
                  disabled={i === 0}
                >
                  <ArrowUpwardIcon fontSize="small" />
                </IconButton>
              </span>
            </Tooltip>
            <Tooltip title="Turun">
              <span>
                <IconButton
                  size="small"
                  onClick={() => move(i, 1)}
                  disabled={i === value.length - 1}
                >
                  <ArrowDownwardIcon fontSize="small" />
                </IconButton>
              </span>
            </Tooltip>
            <Tooltip title="Hapus blok">
              <IconButton
                size="small"
                color="error"
                onClick={() => onChange(value.filter((_, k) => k !== i))}
              >
                <DeleteIcon fontSize="small" />
              </IconButton>
            </Tooltip>
          </Stack>
          {b.t === "list" ? (
            <TextField
              multiline
              minRows={3}
              fullWidth
              placeholder="Satu butir per baris"
              value={b.items.join("\n")}
              onChange={(e) =>
                set(i, { t: "list", items: e.target.value.split("\n") })
              }
            />
          ) : (
            <TextField
              multiline={b.t !== "h"}
              minRows={b.t === "code" ? 4 : b.t === "h" ? undefined : 2}
              fullWidth
              placeholder={
                b.t === "h"
                  ? "Subjudul"
                  : b.t === "quote"
                    ? "Kutipan"
                    : "Tulis di sini…"
              }
              value={b.text}
              onChange={(e) => set(i, { ...b, text: e.target.value })}
              slotProps={
                b.t === "code"
                  ? {
                      htmlInput: {
                        style: { fontFamily: "Geist Mono, monospace" },
                      },
                    }
                  : undefined
              }
            />
          )}
        </Paper>
      ))}
      <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
        {TYPES.map((o) => (
          <Button
            key={o.t}
            size="small"
            startIcon={<AddIcon />}
            onClick={() => add(o.t)}
          >
            {o.label}
          </Button>
        ))}
      </Stack>
    </Stack>
  );
}
