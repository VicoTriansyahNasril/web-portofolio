/**
 * The public site's editable wording. Every text has its default here: the
 * site reads exactly like this until a text is changed in the admin
 * (/admin/site-text), and a text set back to its default stops being stored.
 *
 * Formatting in a text: `*accent*` (the italic highlight in titles),
 * `**bold**`, and a new line where the title breaks.
 *
 * UI labels (menus, buttons, form fields, loading states) stay in the code on
 * purpose: they are interface, not content.
 */
import { slugify } from "@/utils/slugify";

export const COPY_DEFAULTS = {
  // home
  "home.available": "on",
  "home.available_text": "Terbuka untuk peluang",
  "home.worlds_text":
    "Setiap planet adalah **aplikasi yang saya bangun**. Klik planet untuk membuka, atau scroll untuk menjelajah.",
  "home.projects_label": "Project",
  "home.projects_title": "Aplikasi yang saya *bangun.*",
  "home.outro_label": "Pendaratan",
  "home.outro_title": "Dari orbit,\nkembali ke *bumi.*",
  "home.outro_text":
    "Di balik setiap planet, ada orang yang membangunnya. Mari turun dan berkenalan.",
  // about
  "about.label": "Tentang",
  "about.title": "Kenalan dengan\nyang *membangun.*",
  "about.stat_years": "tahun pengalaman",
  "about.stat_projects": "proyek",
  "about.stat_awards": "sertifikasi & penghargaan",
  // skills
  "skills.label": "Keahlian",
  "skills.title": "Yang saya *kuasai.*",
  "skills.intro":
    "Dikelompokkan berdasarkan bagian aplikasi yang dikerjakan, dari tampilan sampai server.",
  // achievements, testimonials, contact, footer
  "achievements.label": "Pengakuan",
  "achievements.title": "Jejak yang *tercatat.*",
  "testimonials.label": "Kata mereka",
  "testimonials.title": "Dari yang pernah *bekerja bersama.*",
  "contact.label": "Kontak",
  "contact.title": "Punya ide?\n*Mari bicara.*",
  "footer.note": "Dibangun dengan Go & React",
  // journal
  "journal.title": "Catat —\nPelajari — Ulangi",
  "journal.card_text":
    "Log terbaru dari perjalanan — catatan pendek tentang keputusan, jalan buntu, dan hal kecil yang membuat aplikasi terasa hidup.",
  "journal.intro":
    "Keputusan, jalan buntu, dan pelajaran di balik setiap planet. Ditulis di malam yang tenang, dibaca kapan saja.",
  "journal.list_title": "Semua catatan, *terbaru dulu.*",
  "journal.end_title": "Sampai di sini dulu.",
  "journal.end_text": "Log berikutnya sedang ditulis di perjalanan.",
  "journal.seo_description": "Catatan dari perjalanan membangun.",
  // seo: empty = derived from the profile
  "seo.title": "",
  "seo.description": "",
} as const;

export type CopyKey = keyof typeof COPY_DEFAULTS;

export type CopyField = {
  key: CopyKey;
  label: string;
  multiline?: boolean;
  /** on/off switch stored as "on" / "off" */
  toggle?: boolean;
  hint?: string;
};

export type CopySection = { title: string; where: string; fields: CopyField[] };

const RICH = "*kata* = aksen miring, baris baru = pindah baris judul";

/** how the admin page lays the texts out (every key appears exactly once) */
export const COPY_SECTIONS: CopySection[] = [
  {
    title: "Hero & Project",
    where: "Beranda, bagian atas",
    fields: [
      {
        key: "home.available",
        label: "Tampilkan status di atas judul",
        toggle: true,
      },
      {
        key: "home.available_text",
        label: "Status",
        hint: "Lokasi dari profil ditambahkan otomatis di belakangnya.",
      },
      {
        key: "home.worlds_text",
        label: "Penjelasan tata surya",
        multiline: true,
        hint: "**kata** = tebal",
      },
      { key: "home.projects_label", label: "Label section Project" },
      {
        key: "home.projects_title",
        label: "Judul section Project",
        hint: RICH,
      },
      { key: "home.outro_label", label: "Label penutup project (Pendaratan)" },
      {
        key: "home.outro_title",
        label: "Judul penutup project",
        multiline: true,
        hint: RICH,
      },
      {
        key: "home.outro_text",
        label: "Teks penutup project",
        multiline: true,
      },
    ],
  },
  {
    title: "Tentang",
    where: "Beranda, section 02",
    fields: [
      { key: "about.label", label: "Label section" },
      {
        key: "about.title",
        label: "Judul",
        multiline: true,
        hint: RICH,
      },
      { key: "about.stat_years", label: "Label statistik tahun pengalaman" },
      { key: "about.stat_projects", label: "Label statistik proyek" },
      { key: "about.stat_awards", label: "Label statistik sertifikasi" },
    ],
  },
  {
    title: "Keahlian",
    where: "Beranda, section 03",
    fields: [
      { key: "skills.label", label: "Label section" },
      { key: "skills.title", label: "Judul", hint: RICH },
      { key: "skills.intro", label: "Pengantar", multiline: true },
    ],
  },
  {
    title: "Pengakuan, Testimoni & Kontak",
    where: "Beranda, section 04–06 dan footer",
    fields: [
      { key: "achievements.label", label: "Label section Pengakuan" },
      { key: "achievements.title", label: "Judul Pengakuan", hint: RICH },
      { key: "testimonials.label", label: "Label section Testimoni" },
      { key: "testimonials.title", label: "Judul Testimoni", hint: RICH },
      { key: "contact.label", label: "Label section Kontak" },
      {
        key: "contact.title",
        label: "Judul Kontak",
        multiline: true,
        hint: RICH,
      },
      {
        key: "footer.note",
        label: "Catatan footer",
        hint: "Tampil setelah © tahun dan nama.",
      },
    ],
  },
  {
    title: "Journal",
    where: "Halaman /journal",
    fields: [
      {
        key: "journal.title",
        label: "Judul besar",
        multiline: true,
        hint: "Baris baru = pindah baris",
      },
      {
        key: "journal.card_text",
        label: "Teks kartu log terbaru",
        multiline: true,
      },
      {
        key: "journal.intro",
        label: "Pengantar di samping tombol",
        multiline: true,
      },
      { key: "journal.list_title", label: "Judul daftar log", hint: RICH },
      { key: "journal.end_title", label: "Judul di ujung jalan" },
      { key: "journal.end_text", label: "Teks di ujung jalan" },
      {
        key: "journal.seo_description",
        label: "Deskripsi SEO halaman journal",
        multiline: true,
      },
    ],
  },
  {
    title: "SEO",
    where: "Judul tab browser dan hasil pencarian",
    fields: [
      {
        key: "seo.title",
        label: "Judul situs",
        hint: "Kosongkan untuk otomatis: Nama | Peran (dari profil).",
      },
      {
        key: "seo.description",
        label: "Deskripsi situs",
        multiline: true,
        hint: "Kosongkan untuk otomatis memakai peran dari profil.",
      },
    ],
  },
];

/** plain-language titles for the usual skill groups (by their CMS name) */
const PLAIN_GROUPS: Array<[RegExp, string, string]> = [
  [/front/i, "Tampilan website", "Bagian website yang Anda lihat dan klik."],
  [
    /back|server|api/i,
    "Server & logika",
    "Mesin di balik layar: memproses data, login, dan API.",
  ],
  [/mobile|android|ios|flutter/i, "Aplikasi HP", "Aplikasi Android & iOS."],
  [
    /data|db|sql/i,
    "Penyimpanan data",
    "Tempat data pengguna disimpan dengan aman dan rapi.",
  ],
  [
    /devops|cloud|deploy|tool|infra|ci/i,
    "Rilis & kolaborasi",
    "Membawa aplikasi online dan menjaga kode tim tetap tertata.",
  ],
];

/** default title + description shown for a skill group */
export function skillGroupDefault(name: string) {
  const p = PLAIN_GROUPS.find(([re]) => re.test(name));
  return { title: p?.[1] ?? name, desc: p?.[2] ?? "" };
}

/** storage key of a skill group's title / description */
export const skillGroupKey = (name: string, part: "title" | "desc") =>
  `skills.group.${slugify(name).slice(0, 60) || "group"}.${part}`;
