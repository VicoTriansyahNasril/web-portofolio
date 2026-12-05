import { useEffect, useState } from "react";
import useSWR from "swr";
import {
  Box,
  Chip,
  Paper,
  Skeleton,
  Stack,
  Tooltip,
  Typography,
} from "@mui/material";
import { analyticsAPI, PRESENCE_KEY } from "../api/analyticsAPI";
import type { PresenceEntry } from "../types";
import { pathLabel } from "../pathLabel";

const GREEN = "#10B981",
  AMBER = "#e9b35a";

/** "45 dtk", "3 mnt", "1 j 5 mnt" */
function ago(iso: string, now: number) {
  const s = Math.max(0, Math.round((now - Date.parse(iso)) / 1000));
  if (s < 60) return `${s} dtk`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m} mnt`;
  return `${Math.floor(m / 60)} j ${m % 60} mnt`;
}

/**
 * Who is on the site right now: one row per visitor (tabs merged), where
 * they are, for how long, and whether they're looking (idle = all tabs in
 * the background). Refetched whenever the server broadcasts a presence
 * change; your own admin tabs are never listed.
 */
export default function LivePresence({
  onOpen,
}: {
  onOpen: (visitorHash: string) => void;
}) {
  const { data, isLoading, error } = useSWR<PresenceEntry[]>(
    PRESENCE_KEY,
    analyticsAPI.getPresence,
    // the websocket triggers refetches; polling is only a safety net
    { refreshInterval: 20_000, dedupingInterval: 0 },
  );
  // tick the "for how long" labels
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const list = data ?? [];
  const active = list.filter((p) => !p.idle).length;

  return (
    <Paper sx={{ p: 2.5, mb: 3 }}>
      <Stack direction="row" alignItems="center" spacing={1.25} mb={2}>
        <Box
          sx={{
            width: 9,
            height: 9,
            borderRadius: "50%",
            bgcolor: GREEN,
            boxShadow: `0 0 0 0 ${GREEN}`,
            animation: "livePulse 1.8s infinite",
            "@keyframes livePulse": {
              "0%": { boxShadow: `0 0 0 0 rgba(16,185,129,.55)` },
              "70%": { boxShadow: `0 0 0 9px rgba(16,185,129,0)` },
              "100%": { boxShadow: `0 0 0 0 rgba(16,185,129,0)` },
            },
          }}
        />
        <Typography variant="h6" fontWeight={700}>
          Live sekarang
        </Typography>
        <Typography variant="body2" color="text.secondary">
          {list.length} pengunjung · {active} aktif
        </Typography>
      </Stack>

      {isLoading && <Skeleton variant="rounded" height={56} />}
      {error && (
        <Typography variant="body2" color="error">
          Data live tidak bisa dimuat.
        </Typography>
      )}
      {!isLoading && !error && list.length === 0 && (
        <Typography variant="body2" color="text.secondary">
          Belum ada pengunjung di situs saat ini. Tab admin Anda sendiri tidak
          dihitung.
        </Typography>
      )}

      <Stack spacing={1}>
        {list.map((p, i) => {
          const canOpen = p.visitorNumber != null;
          return (
            <Box
              key={p.visitorHash || i}
              onClick={canOpen ? () => onOpen(p.visitorHash) : undefined}
              sx={{
                display: "grid",
                gridTemplateColumns: {
                  xs: "1fr",
                  md: "170px 1fr 170px 150px",
                },
                gap: { xs: 0.5, md: 2 },
                alignItems: "center",
                px: 1.5,
                py: 1.25,
                borderRadius: 2,
                border: "1px solid rgba(255,255,255,.06)",
                opacity: p.idle ? 0.6 : 1,
                cursor: canOpen ? "pointer" : "default",
                transition: "background .2s",
                "&:hover": canOpen ? { bgcolor: "rgba(255,255,255,.04)" } : {},
              }}
            >
              <Stack direction="row" spacing={1} alignItems="center">
                <Box
                  sx={{
                    width: 7,
                    height: 7,
                    borderRadius: "50%",
                    bgcolor: p.idle ? AMBER : GREEN,
                    flex: "none",
                  }}
                />
                <Typography fontWeight={600}>
                  {canOpen ? `Visitor #${p.visitorNumber}` : "Pengunjung baru"}
                </Typography>
              </Stack>
              <Stack
                direction="row"
                spacing={1}
                alignItems="center"
                minWidth={0}
              >
                <Chip
                  size="small"
                  label={pathLabel(p.path)}
                  sx={{ fontWeight: 600, maxWidth: "100%" }}
                />
                <Tooltip title="Lama di halaman ini">
                  <Typography variant="caption" color="text.secondary" noWrap>
                    {ago(p.onPathSince, now)}
                  </Typography>
                </Tooltip>
              </Stack>
              <Typography variant="body2" color="text.secondary" noWrap>
                {p.device}
                {p.tabs > 1 && ` · ${p.tabs} tab`}
              </Typography>
              <Typography variant="body2" color={p.idle ? AMBER : GREEN} noWrap>
                {p.idle ? "Idle (tab di belakang)" : "Aktif"} ·{" "}
                {ago(p.since, now)}
              </Typography>
            </Box>
          );
        })}
      </Stack>
    </Paper>
  );
}
