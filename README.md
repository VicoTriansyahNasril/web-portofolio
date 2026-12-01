# Personal Portfolio & CMS (Go + React)

Portofolio pribadi bertema tata surya: setiap project adalah planet yang bisa diputar, dan catatan perjalanan membangunnya ditulis di **Captain's Log**. Semua konten (profil, project, pengalaman, keahlian, testimoni, journal, sampai teks halaman) dikelola lewat panel admin sendiri.

**[Lihat situsnya »](https://web-portofolio-vico.vercel.app/)**

[![CI](https://github.com/VicoTriansyahNasril/web-portofolio/actions/workflows/ci.yml/badge.svg)](https://github.com/VicoTriansyahNasril/web-portofolio/actions/workflows/ci.yml)

---

## Fitur

### Situs publik
- **Tata surya interaktif**: canvas 2D untuk koreografi orbit dan scroll, three.js untuk planet 3D yang bisa diputar. Animasi menghormati `prefers-reduced-motion`.
- **Halaman project** dengan isi Markdown (disanitasi DOMPurify), galeri, dan planet sendiri.
- **Captain's Log (journal)**: daftar log sebagai perjalanan van di jalan malam, filter per jenis dan per tag, log terkait, tombol bagikan, dan feed RSS (`/rss.xml`).
- **Form kontak** yang aman: pesan selalu tersimpan di database dulu, lalu dikirim notifikasi email. Dilindungi validasi, honeypot anti-bot, rate limit per IP, dan batas per jam.
- **Siap dibagikan**: setiap project dan log punya judul, deskripsi, dan gambar preview sendiri (1200×630) yang dibuat saat build, plus `sitemap.xml`, `robots.txt`, dan JSON-LD.
- **Update langsung** lewat WebSocket: perubahan di admin langsung terlihat tanpa refresh.

### Panel admin (`/admin`)
- CRUD project (draft/published, urutan drag-and-drop), profil dan tautan sosial, pengalaman, keahlian, pencapaian, testimoni, dan journal dengan editor blok.
- **Site Text**: ubah teks halaman (judul section, tagline, teks journal, SEO) tanpa menyentuh kode.
- **Inbox**: semua pesan dari form kontak, dengan status baca dan balas lewat email.
- **Pratinjau draft**: buka project atau log yang belum tayang di halaman aslinya.
- **Errors**: error dari browser pengunjung dan error server, dikelompokkan dan dihitung.
- **Analytics**: pengunjung, halaman populer, dan siapa yang sedang online.

## Arsitektur

```
frontend-portofolio/   React 19 + Vite + TypeScript (Vercel)
backend-portofolio/    Go 1.23 + Gin + GORM, hexagonal: domain / ports / services / adapters (Render)
.github/workflows/     CI dan backup database harian
docs/                  Dokumentasi lengkap (Bahasa Indonesia)
```

| Bagian | Teknologi |
|---|---|
| Frontend publik | React, React Router, SWR, three.js, CSS sendiri (tanpa UI library, ~100 kB gzip) |
| Panel admin | MUI, dnd-kit, Formik + Yup (bundle terpisah, tidak dimuat pengunjung) |
| Backend | Go, Gin, GORM, Gorilla WebSocket, JWT (cookie HttpOnly), Redis (opsional) |
| Data & aset | PostgreSQL (Neon), Cloudinary |
| Build-time SEO | satori + resvg untuk gambar preview, sitemap, dan RSS |

Hosting memakai paket gratis: **Vercel** (frontend), **Render** (backend), dan **Neon** (database). Keputusan desain yang menyesuaikan batasannya:
- Render free tidur setelah tidak aktif dan memblokir SMTP. Akibatnya, metadata halaman dibuat saat build, dan email dikirim lewat API HTTPS (Resend) dengan pesan tersimpan di DB sebagai sumber utama.
- Neon free hanya menyimpan riwayat beberapa jam, jadi ada backup harian terenkripsi lewat GitHub Actions.

## Menjalankan secara lokal

Prasyarat: Docker + Docker Compose, Node.js 22+, Go 1.23 (opsional).

```bash
git clone https://github.com/VicoTriansyahNasril/web-portofolio.git
cd web-portofolio
cp .env.example .env            # isi DB_PASSWORD, JWT_SECRET, ADMIN_*, CLOUDINARY_URL
docker compose up --build       # PostgreSQL, Redis, backend, Adminer

cd frontend-portofolio          # terminal lain
npm install
npm run dev
```

| Layanan | URL |
|---|---|
| Situs & admin | http://localhost:5173 |
| API | http://localhost:8080 (`/health`) |
| Adminer | http://localhost:8081 |

## Testing

```bash
cd backend-portofolio && go test -race ./...     # + TEST_DATABASE_DSN untuk tes integrasi PostgreSQL
cd frontend-portofolio && npm test && npm run lint && npm run build
```

CI ([`ci.yml`](.github/workflows/ci.yml)) menjalankan semuanya di setiap push dan pull request: gofmt, go vet, test dengan race detector dan PostgreSQL, govulncheck, build image Docker, ESLint tanpa warning, Prettier, Vitest, build produksi lengkap, dan `npm audit` untuk dependency produksi.

## Dokumentasi

Lihat [`docs/`](docs/README.md): gambaran umum, fitur, API, keamanan, serta setup, deployment, dan backup/restore ([`docs/07-setup-deployment.md`](docs/07-setup-deployment.md)).
