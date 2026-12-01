# 2. Fitur Situs Publik

Situs publik adalah **single-page** bertema luar angkasa ("Ascend"): pengunjung mulai dari planet raksasa, menarik mundur ke tata surya tempat **setiap planet adalah satu proyek**, terbang dari planet ke planet, lalu "mendarat" ke bumi untuk membaca profil, keahlian, pencapaian, testimoni, dan kontak. Semua section dirender di route `/`; detail proyek punya halaman sendiri.

Seluruh kode tampilan publik ada di [`features/ascend/`](../frontend-portofolio/src/features/ascend/). Panel admin tidak tersentuh dan tetap memakai MUI.

## Peta route publik

| Route | Isi | Catatan |
|---|---|---|
| `/` | Intro → Hero → Tata surya → Fly-through proyek → Pendaratan → About → Skills → Achievements → Testimonials → Contact | [`pages/Home.tsx`](../frontend-portofolio/src/pages/Home.tsx) |
| `/projects/:slug` | Detail satu proyek | [`pages/ProjectDetail.tsx`](../frontend-portofolio/src/pages/ProjectDetail.tsx) |
| `/projects` | Redirect ke `/` lalu terbang ke proyek pertama | via `Navigate state={{scrollTo}}` |
| `/about` | Redirect ke `/` lalu scroll ke section About | |
| `*` | Halaman 404 | [`pages/NotFound.tsx`](../frontend-portofolio/src/pages/NotFound.tsx) |

Semua halaman di-*lazy load* (`React.lazy` + `Suspense`) dan dibungkus `ErrorBoundary`. Layout publik ([`AscendLayout.tsx`](../frontend-portofolio/src/features/ascend/components/AscendLayout.tsx)) memasang nav tetap, grain/vignette, dan footer; semua CSS-nya di-scope di bawah `.asc` ([`ascend.css`](../frontend-portofolio/src/features/ascend/ascend.css)).

---

## 2.1 Intro (preload)

File: [`components/Intro.tsx`](../frontend-portofolio/src/features/ascend/components/Intro.tsx)

- Preload nyata: data API, font, dan semua cover proyek. Setiap cover yang selesai dimuat menyalakan planetnya di orbit; persentase mengikuti progres asli (minimal 2,3 detik, maksimal 7 detik).
- Setelah semua siap: planet berputar masuk ke matahari, matahari menyala, bintang melesat (warp), lalu hero muncul.
- Tampil sekali per sesi tab (`sessionStorage` `asc-seen` mempersingkat kunjungan berikutnya) dan dilewati untuk pengguna `prefers-reduced-motion`.

## 2.2 Hero, tata surya, dan fly-through proyek (`#home`, `#projects`)

Mesin animasi: [`engine/orbitScene.ts`](../frontend-portofolio/src/features/ascend/engine/orbitScene.ts) menggambar ke satu canvas tetap; React hanya merender DOM dan mesin membaca layout serta menyalakan/mematikan class.

| Tahap | Yang terjadi |
|---|---|
| Hero | Nama/headline dari profil (baris naik satu per satu), lokasi, paragraf pertama bio, tombol **Lihat karya**, GitHub, LinkedIn (dari social links aktif). Planet proyek pertama tampil close-up. |
| Tata surya | Planet mundur ke orbit mengelilingi matahari. Judul "*N* aplikasi, *N* dunia" mengikuti jumlah proyek. Hover planet → label nama; klik → menyelam (hyperspace) ke halaman detail. |
| Fly-through | Satu planet per proyek, dipin di layar. Panel kanan ([`ProjectPanel.tsx`](../frontend-portofolio/src/features/ascend/components/ProjectPanel.tsx)): nomor proyek, **mockup browser berisi cover**, judul, ringkasan, chip peran + tech stack, tombol **Buka studi kasus**, **Lihat kode**, **Demo**, periode. Daftar proyek di kiri bisa diklik untuk lompat. |
| Pendaratan | Cakrawala bumi dengan matahari terbit, teks "Dari orbit, kembali ke bumi", lalu turun menembus atmosfer: langit senja, pegunungan, dan lampu kota muncul sebagai latar section berikutnya. |

**Scroll sinematik**: roda mouse/sentuh/keyboard dibatasi kecepatannya dan meluncur ke pemberhentian terdekat (hero, tata surya, tiap proyek, pendaratan). Scroll cepat **berhenti 1,6 detik** di tata surya agar tidak terlewat; indikator di bawah layar menampilkan tujuan berikutnya dan progres. Di luar zona (About ke bawah) scroll berjalan normal. `prefers-reduced-motion` mematikan warp dan rotasi orbit.

**Artwork planet** ([`engine/planetArt.ts`](../frontend-portofolio/src/features/ascend/engine/planetArt.ts)): secara default planet digambar dari ilustrasi di `frontend-portofolio/public/planets/` — satu file per dunia (`school.png`, `voice.png`, `kos.png`, `clock.png`, `bread.png`, `core.png`, latar transparan, disarankan ≥1024px) atau `sheet.png` (lembar 3×2 berlatar hitam yang dikunci transparan saat dimuat). Gambar diberi halo warna, bloom, dan gerak melayang. Bila tidak ada artwork, dipakai **planet 3D** berikut.

**Planet 3D** ([`three/worlds.ts`](../frontend-portofolio/src/features/ascend/three/worlds.ts), [`three/worldRenderer.ts`](../frontend-portofolio/src/features/ascend/three/worldRenderer.ts)): enam diorama three.js (sekolah & rumah, planet bersuara, kota kos, stasiun absensi, pabrik roti, inti server) dirender off-screen lalu digambar ke canvas 2D. Dunia dipilih otomatis per proyek dari kata kunci judul/ringkasan/stack ([`worldKeys.ts`](../frontend-portofolio/src/features/ascend/worldKeys.ts)), tiap dunia dipakai sekali selama masih tersedia, lalu berulang. three.js dimuat terpisah (chunk `three-vendor`); sebelum siap, atau tanpa WebGL, planet digambar sebagai bola 2D berwarna.

## 2.3 Halaman Detail Proyek (`/projects/:slug`)

- Data dari `GET /api/projects/:slug`; data panel dikirim lewat `location.state` sehingga langsung tampil sebelum fetch selesai.
- Menampilkan: judul (masuk bertahap), ringkasan, **planet 3D proyek** yang berputar, meta (peran, periode, stack, tautan), cover, **isi Markdown**, galeri, sidebar teknologi + tautan, dan **proyek berikutnya**.
- **Body Markdown** ([`ProjectBody.tsx`](../frontend-portofolio/src/features/projects/components/ProjectBody.tsx)): `markdown-it` (HTML mentah dimatikan) + `DOMPurify`.
- **Lightbox** ([`Lightbox.tsx`](../frontend-portofolio/src/components/ui/Lightbox.tsx)): klik cover/galeri → layar penuh dengan prev/next, zoom, pan, reset.
- Tombol **Kembali ke orbit** mengembalikan pengunjung tepat ke planet proyek tersebut.
- Slug tidak ditemukan → pesan + tombol kembali.

## 2.4 Section About (`#about`)

File: [`components/AboutSection.tsx`](../frontend-portofolio/src/features/ascend/components/AboutSection.tsx). Data: `/api/profile`, `/api/experiences`.

- Kartu nama (foto, nama, headline, lokasi).
- Paragraf pertama bio **menyala kata demi kata** saat di-scroll; paragraf lain tampil biasa.
- Statistik yang menghitung naik: tahun pengalaman (dihitung dari pengalaman kerja/magang paling awal), jumlah proyek, jumlah pencapaian.
- Timeline pengalaman: pengalaman yang masih berjalan di atas dengan penanda "KINI", lalu urut tanggal mulai terbaru. Deskripsi multi-baris menjadi poin. Rel timeline dan "satelit" mengikuti posisi baca.

## 2.5 Skills dan Achievements (`#skills`, `#achievements`)

- [`SkillsSection.tsx`](../frontend-portofolio/src/features/ascend/components/SkillsSection.tsx): kartu per `group` (urutan mengikuti `skill_group_order` profil) dengan **judul bahasa awam** dan penjelasan satu kalimat untuk grup Frontend/Backend/Mobile/Database/DevOps; grup lain memakai namanya sendiri.
- [`AchievementsSection.tsx`](../frontend-portofolio/src/features/ascend/components/AchievementsSection.tsx): kartu tahun, judul, penerbit, deskripsi, tautan kredensial dengan `link_text`.

## 2.6 Section Testimonials (`#testimonials`)

File: [`TestimonialsSection.tsx`](../frontend-portofolio/src/features/ascend/components/TestimonialsSection.tsx)

- Data `GET /api/testimonials` (hanya `is_visible`), urut `sort_order`.
- ≤ 3 testimoni: grid statis; lebih dari itu: marquee pelan yang berhenti saat hover.
- Rating bintang, avatar (inisial bila kosong), nama, role · perusahaan. Section disembunyikan bila kosong.

## 2.7 Section Contact (`#contact`)

File: [`ContactSection.tsx`](../frontend-portofolio/src/features/ascend/components/ContactSection.tsx)

- Form **Nama, Email, Pesan** → `POST /api/contact` (tidak berubah); status loading/sukses/gagal.
- Daftar kontak diambil dari **social links aktif** di profil: Email (`mailto:` dengan subjek terisi + tombol **salin**), lalu tautan lain (GitHub, LinkedIn, dst.) dibuka di tab baru.

## 2.8 Layout, navigasi, dan tampilan

| Fitur | Lokasi | Penjelasan |
|---|---|---|
| Nav tetap | [`Nav.tsx`](../frontend-portofolio/src/features/ascend/components/Nav.tsx) | Home / Work / About / Skills / Contact dengan indikator section aktif; dari halaman lain kembali ke `/` lalu menuju section. Tombol **CV ↓** tampil bila `resume_url` ada. |
| Footer | [`Footer.tsx`](../frontend-portofolio/src/features/ascend/components/Footer.tsx) | © tahun + nama, badge jumlah pengunjung **online** (WebSocket). |
| Latar | `Starfield.tsx`, canvas scene | Bintang berkedip di halaman non-home; grain + vignette di semua halaman publik. |
| Tema | — | Situs publik selalu gelap (bagian dari desain). Tema MUI hanya dipakai panel admin. |
| SEO | [`SEO.tsx`](../frontend-portofolio/src/components/ui/SEO.tsx) | `<title>`, meta description, Open Graph, Twitter Card; halaman proyek memakai cover sebagai gambar. |
| Responsif | CSS `.asc` + media query | Panel proyek menumpuk di bawah planet di layar sempit; grid About/Skills/Kontak jadi satu kolom. |
| Debug (dev) | `/?y=<px>` | Melewati intro dan membuka langsung di posisi scroll tertentu — hanya aktif di `vite dev`. |

## 2.9 Fitur "tak terlihat" untuk pengunjung

- **Pembaruan konten live**: SWR key tetap sama (`/api/profile`, `/api/projects`, …) sehingga pesan WebSocket dari admin tetap memicu refresh (lihat [05](05-fitur-lintas-sistem.md#51-real-time-update-websocket)). Perubahan daftar proyek membangun ulang tata surya.
- **Pelacakan kunjungan anonim**: section `home` / `projects` / `about` yang dilihat ≥ 0,8 detik dan setiap halaman non-admin dicatat ke `POST /api/track` (lihat [05](05-fitur-lintas-sistem.md#53-analitik-pengunjung)).
- **Optimasi gambar**: cover/galeri/avatar memakai transformasi Cloudinary (`f_auto,q_auto` + lebar) lewat [`utils/url.ts`](../frontend-portofolio/src/utils/url.ts).
- **Laporan error otomatis**: error JavaScript di browser pengunjung (produksi) dikirim ke `POST /api/client-errors` dan muncul di admin **Errors**. Laporan dideduplikasi, maksimal 8 per halaman, dan noise (API gagal, kode ekstensi browser) diabaikan ([`errorReporter.ts`](../frontend-portofolio/src/errorReporter.ts)).
- **Pulih dari deploy baru**: kalau tab yang masih terbuka meminta chunk lama yang sudah hilang setelah deploy (`vite:preloadError`), halaman dimuat ulang sekali secara otomatis.
- **Preview link & SEO**: setiap project dan log punya HTML statis dengan metadata dan gambar preview sendiri, plus `sitemap.xml`, `robots.txt`, dan `rss.xml` (lihat [07](07-setup-deployment.md#prerender-preview-link--seo)).

## 2.10 Captain's Log: tag, log terkait, dan bagikan

- Tag di halaman log bisa diklik dan membuka `/journal?tag=<tag>`. Daftar log terfilter, dan halaman langsung bergulir ke daftar. Filter tampil sebagai chip `#tag ✕` di samping filter jenis.
- **Log terkait** di akhir log: maksimal 3 log, diurutkan menurut jumlah tag yang sama (×2), lalu jenis yang sama, lalu yang terbaru. Log sebelumnya/berikutnya tidak diulang ([`related.ts`](../frontend-portofolio/src/features/journal/related.ts)).
- **Bagikan**: memakai lembar bagikan bawaan perangkat bila ada, selain itu salin tautan, plus LinkedIn, X, dan WhatsApp.
- Feed RSS di `/rss.xml` (50 log terbaru), ditautkan dari `<head>`.

## 2.11 Form kontak

Validasi di browser (panjang nama/pesan) dan di server. Pesan dari server (mis. "Alamat email tidak valid.", "Terlalu banyak pesan…") ditampilkan apa adanya. Field tersembunyi `website` adalah honeypot anti-bot. Setiap pesan masuk ke **Inbox** admin, meskipun email notifikasi gagal.
