# Dokumentasi Project Web Portofolio

Dokumentasi ini menjelaskan seluruh fitur pada project **Web Portofolio + CMS**. Project ini terdiri dari dua aplikasi dalam satu repositori (monorepo):

| Bagian | Folder | Teknologi utama |
|---|---|---|
| Frontend (situs publik + panel admin) | [`frontend-portofolio/`](../frontend-portofolio/) | React 19, Vite, TypeScript, MUI, Tailwind, Three.js |
| Backend (REST API + WebSocket) | [`backend-portofolio/`](../backend-portofolio/) | Go, Gin, GORM, PostgreSQL, Redis |

## Daftar isi

1. [Gambaran Umum & Arsitektur](01-gambaran-umum.md): tech stack, struktur folder, alur data dari ujung ke ujung.
2. [Fitur Situs Publik](02-fitur-situs-publik.md): semua yang dilihat pengunjung (hero 3D, proyek, about, testimoni, kontak, tema, dll).
3. [Fitur Panel Admin (CMS)](03-fitur-panel-admin.md): login, dashboard, CRUD konten, drag-and-drop, upload gambar, analitik.
4. [Referensi Backend & API](04-backend-api.md): daftar endpoint, model data, middleware, arsitektur hexagonal.
5. [Fitur Lintas Sistem](05-fitur-lintas-sistem.md): real-time WebSocket, cache Redis, analitik pengunjung, upload Cloudinary, email kontak.
6. [Keamanan](06-keamanan.md): autentikasi JWT, CSRF, CORS, rate limit, security headers, sanitasi.
7. [Setup, Build & Deployment](07-setup-deployment.md): menjalankan lokal, variabel lingkungan, Docker, Vercel, Render, pre-commit hook.
8. [Catatan Teknis & Temuan](08-catatan-teknis.md): perilaku yang perlu diketahui, inkonsistensi, dan kandidat perbaikan.

## Ringkasan fitur

### Situs publik
- Hero 3D interaktif (model `.glb` dengan React Three Fiber) sebagai halaman utama
- Single-page scroll: **Home → Projects → About → Testimonials → Contact**
- Daftar proyek, halaman detail proyek (Markdown, galeri, lightbox zoom/pan)
- Profil, pengalaman (timeline), keahlian per grup, pencapaian/sertifikasi
- Carousel testimoni otomatis dengan rating bintang
- Form kontak yang mengirim email via SMTP
- Mode terang/gelap, background animasi & partikel, custom cursor
- Jumlah **pengunjung aktif live** di footer
- Konten otomatis ter-update tanpa refresh saat admin mengubah data (WebSocket)
- SEO meta tag (Open Graph & Twitter Card)

### Panel admin (`/admin`)
- Login dengan JWT di cookie HttpOnly
- Dashboard statistik
- CRUD: Proyek, Profil + tautan sosial, Keahlian, Pengalaman, Pencapaian, Testimoni
- Pengurutan drag-and-drop (proyek, keahlian, grup keahlian, pencapaian, testimoni, galeri)
- Upload gambar langsung ke Cloudinary (signed upload) + image cropper
- Status proyek Draft/Published dan penanda Featured
- Analitik pengunjung (daftar pengunjung unik + detail riwayat halaman)

### Backend
- REST API publik & admin, WebSocket `/ws`, endpoint `/health`
- Cache Redis untuk data publik, invalidasi otomatis saat ada perubahan
- Auto-migrasi database (GORM) dan retry koneksi DB saat startup
- Rate limiting per IP, CSRF header check, CORS whitelist, security headers, gzip
