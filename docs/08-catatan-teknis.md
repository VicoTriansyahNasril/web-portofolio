# 8. Catatan Teknis & Temuan

Status temuan dari audit 4 November 2026, diverifikasi ulang ke kode pada **1 Desember 2026**. Bagian "Masih terbuka" berisi hal yang perlu diketahui saat mengembangkan project.

## 8.1 Masih terbuka

| # | Temuan | Dampak / alasan belum diubah | Lokasi |
|---|---|---|---|
| 1 | WebSocket upgrader `CheckOrigin` selalu `true`. | Endpoint `/ws` tidak membawa data rahasia (hanya sinyal "data berubah" dan presence), jadi risikonya rendah. Membatasinya ke `CORS_ORIGINS` bisa memutus WebSocket di produksi kalau domain Vercel belum ada di variabel itu. **Lakukan setelah memastikan `CORS_ORIGINS` di Render berisi domain frontend.** | [`router.go`](../backend-portofolio/internal/server/router.go) |
| 2 | Bila `CORS_ORIGINS` kosong, semua origin dipantulkan dengan `Allow-Credentials: true`. | Pastikan selalu diisi di produksi. | [`cors.go`](../backend-portofolio/internal/middleware/cors.go) |
| 3 | Password admin disimpan sebagai teks di env (perbandingannya sudah constant-time). | Pertimbangkan hash bcrypt di env. | [`auth_service.go`](../backend-portofolio/internal/core/services/auth_service.go) |
| 4 | `CacheControl(duration)` mengabaikan durasi dan selalu mengirim `no-store`. | Disengaja agar data publik selalu segar (perubahan admin langsung terlihat). Hanya nama parameternya yang menyesatkan. | [`cache.go`](../backend-portofolio/internal/middleware/cache.go) |
| 5 | `UpdateTestimonial` tidak bisa mengosongkan `name`/`content`, tetapi `role`/`company`/`avatar_url` selalu ditimpa. | Form admin selalu mengirim semua field, jadi aman. Klien lain yang mengirim body parsial bisa menghapus role/company. Perilaku ini dikunci oleh test. | [`testimonial_service.go`](../backend-portofolio/internal/core/services/testimonial_service.go) |
| 6 | Kolom `projects.view_count` tidak pernah diisi. | Field mati. | [`domain/project.go`](../backend-portofolio/internal/core/domain/project.go) |
| 7 | Middleware `RequireDB()` tidak dipakai; `storage/uploads` dan pengecualian CORS `/uploads/*` adalah sisa penyimpanan lokal lama (upload sekarang ke Cloudinary). | Kode mati, tidak berbahaya. | [`db_check.go`](../backend-portofolio/internal/middleware/db_check.go), [`main.go`](../backend-portofolio/cmd/server/main.go) |
| 8 | CSP di Vercel masih **Report-Only**. | Disengaja: belum bisa diuji langsung di produksi. Lihat [06](06-keamanan.md). | [`vercel.json`](../frontend-portofolio/vercel.json) |
| 9 | 5 temuan `npm audit` tingkat *moderate* di tooling build (Tailwind dan turunannya). | Hanya dipakai saat build, tidak ikut ke browser. Perbaikannya butuh major upgrade. CI hanya memblokir high/critical di dependency produksi. | [`package.json`](../frontend-portofolio/package.json) |
| 10 | Binary `tmp_build` (39 MB) sudah dihapus dari repo, tetapi masih ada di **riwayat git**. | Membuat clone lebih besar. Menghapusnya dari riwayat berarti menulis ulang history (force push), jadi tidak dilakukan otomatis. | – |

## 8.2 Sudah diperbaiki

| Temuan lama | Perbaikan |
|---|---|
| Testimoni tidak di-broadcast | Service mem-broadcast dan meng-invalidasi cache |
| Logout tidak memanggil server | `POST /api/auth/logout`, sesi dicek lewat `/api/auth/me` |
| `visitorId` diabaikan backend | Dipakai sebagai identitas utama, dengan fallback hash IP + UA |
| Experience hanya menerima RFC3339 | Menerima RFC3339 dan `YYYY-MM-DD`, tanggal akhir tidak boleh sebelum mulai |
| Cookie tanpa `Secure`/`SameSite` | `SameSite=Lax`, `Secure` lewat `COOKIE_SECURE` |
| Salt pengunjung di-hardcode | Dibaca dari `ANALYTICS_SALT` |
| Rate limiter tanpa pembersihan | IP yang tidak aktif 30 menit dibuang |
| `/api/contact` tanpa limit khusus dan tanpa escape | Limit per IP + batas per jam, escape HTML, anti header injection, honeypot, disimpan ke Inbox |
| Email kontak gagal total di Render free (SMTP diblokir) | Resend lewat HTTPS; pesan selalu tersimpan |
| Potong teks project per byte (UTF-8 rusak → 500) | Dipotong per karakter |
| Slug/judul kosong, status tak dikenal, tanggal terbalik, rating di luar 1–5 tersimpan begitu saja | Ditolak dengan `ValidationError` (400) |
| Response create skill berisi `id: 0` | Mengembalikan ID dan urutan yang tersimpan |
| Dua implementasi auth, file dan dependency mati | Dihapus |
| Host backend di-hardcode di `websocket.ts` | `VITE_WS_ORIGIN` di `.env.production` (dijaga test agar sama dengan `vercel.json`) |
| TTL cache achievement berupa angka mentah | `5*time.Minute` |
| Binary Windows `tmp_build` ter-commit, tanpa `.dockerignore` | Dihapus, di-ignore, dan ada `.dockerignore` |
| `og-image.jpg` dirujuk tapi tidak ada; preview link hanya "Portofolio Website Vic" | Prerender per halaman + kartu preview saat build |

## 8.3 Cakupan test

- **Backend**: unit test untuk semua service (project, profile, skill, experience, achievement, testimonial, journal, site copy, contact, mailer, error log), handler, middleware (JWT, rate limit, body limit), deploy hook, websocket, visitor. Ada juga tes integrasi PostgreSQL untuk repository journal, contact, dan error report. Dijalankan dengan race detector di CI.
- **Frontend**: Vitest untuk logika engine/stage 3D, journal (geometri perjalanan, log terkait, gerbang keberangkatan), site copy, form kontak, error reporter, pratinjau, dan modul SEO prerender (termasuk sinkronisasi dengan kode aplikasi).
- Belum ada test end-to-end di browser (Playwright). Alur penting sudah diverifikasi manual dengan browser headless.
