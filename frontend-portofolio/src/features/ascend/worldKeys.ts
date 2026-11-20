import type { Project } from "@/features/projects/types";

export const WORLD_KEYS = [
  "school",
  "voice",
  "kos",
  "clock",
  "bread",
  "core",
] as const;
export type WorldKey = (typeof WORLD_KEYS)[number];

/** accent colour used for the panel label, chips, glow and progress dot of each world */
export const WORLD_COLOR: Record<WorldKey, string> = {
  school: "#e0a458",
  voice: "#7c93d6",
  kos: "#86b59c",
  clock: "#a394cf",
  bread: "#c98a95",
  core: "#c9774f",
};

/** admin-facing names for the planet picker */
export const WORLD_INFO: Record<WorldKey, { title: string; desc: string }> = {
  school: {
    title: "Planet buku tulis",
    desc: "Garis-garis halaman, margin merah & cincin garis halus — pendidikan, keluarga, pelacakan",
  },
  voice: {
    title: "Planet gelombang suara",
    desc: "Sabuk waveform biru dengan garis gema — bahasa, suara, AI",
  },
  kos: {
    title: "Planet petak",
    desc: "Grid lintang-bujur dengan rumah-rumah mungil — properti, lokasi, marketplace",
  },
  clock: {
    title: "Planet jam",
    desc: "Berkawah, dikelilingi cincin muka jam berangka romawi — absensi, jadwal, sistem internal",
  },
  bread: {
    title: "Planet roti",
    desc: "Sayatan roti & taburan tepung di utara — produksi, distribusi, B2B",
  },
  core: {
    title: "Planet inti",
    desc: "Potongan seperempat memperlihatkan mantel & inti — platform, CMS, infrastruktur",
  },
};

/** keywords (title, summary, tech stack) that suggest which world fits a project */
const HINTS: Array<[WorldKey, RegExp]> = [
  [
    "school",
    /sekolah|siswa|guru|school|student|edu|orang ?tua|parent|kelas|nilai|presensi siswa/,
  ],
  [
    "voice",
    /bahasa|english|speak|speech|pronun|ucap|voice|suara|wav2vec|llm|ollama|\bai\b|chatbot/,
  ],
  [
    "kos",
    /\bkos\b|kost|sewa|rent|properti|property|kamar|room|hunian|leaflet|peta|\bmap\b/,
  ],
  [
    "clock",
    /presensi|absen|attendance|karyawan|employee|pegawai|shift|\bhr\b|cuti/,
  ],
  [
    "bread",
    /roti|bread|bakery|pabrik|factory|distribusi|distribution|supply|b2b|stok|inventory|gudang/,
  ],
  [
    "core",
    /portfolio|portofolio|\bcms\b|websocket|real-?time|server|dashboard|docker|monitor/,
  ],
];

/** best keyword match for a free-text description, or null */
export function suggestWorld(text: string): WorldKey | null {
  const t = text.toLowerCase();
  return HINTS.find(([, re]) => re.test(t))?.[0] ?? null;
}
const isWorldKey = (v: unknown): v is WorldKey =>
  typeof v === "string" && (WORLD_KEYS as readonly string[]).includes(v);

/**
 * Assign a world to every project: an explicit `world` chosen in the admin wins; otherwise the
 * best keyword match (each world used once while possible),
 * then fill the rest with whatever worlds are still free, cycling when there are more projects than worlds.
 */
export function assignWorlds(projects: Project[]): WorldKey[] {
  const out: (WorldKey | null)[] = projects.map((p) =>
    isWorldKey(p.world) ? p.world : null,
  );
  const used = new Set<WorldKey>(out.filter(isWorldKey));
  const text = projects.map((p) =>
    `${p.title} ${p.summary} ${p.tech_stack}`.toLowerCase(),
  );
  for (const [key, re] of HINTS) {
    if (used.has(key)) continue;
    const i = text.findIndex((t, k) => out[k] === null && re.test(t));
    if (i >= 0) {
      out[i] = key;
      used.add(key);
    }
  }
  const free = WORLD_KEYS.filter((k) => !used.has(k));
  let f = 0;
  return out.map(
    (k, i) =>
      k ??
      (free.length
        ? free[f++ % free.length]
        : WORLD_KEYS[i % WORLD_KEYS.length]),
  );
}
