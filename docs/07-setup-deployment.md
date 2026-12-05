# 7. Setup, Build & Deployment

## 7.1 Prasyarat
- Docker + Docker Compose
- Node.js (untuk frontend) dan npm
- Go 1.23 (opsional, jika ingin menjalankan backend tanpa Docker)

## 7.2 Variabel lingkungan

Salin `.env.example` → `.env` di root (untuk backend/Docker), dan `frontend-portofolio/.env.example` → `frontend-portofolio/.env` (untuk frontend). Jangan commit file `.env`.

### Backend (dibaca [`config.go`](../backend-portofolio/internal/config/config.go))
| Variabel | Default | Fungsi |
|---|---|---|
| `APP_PORT` | `8080` | Port HTTP |
| `DB_HOST` / `DB_PORT` | `db` / `5432` | Host & port PostgreSQL |
| `DB_USER` / `DB_PASSWORD` / `DB_NAME` | – | Kredensial & nama database |
| `DB_SSL_MODE` | `disable` | SSL mode koneksi DB (`require` untuk cloud) |
| `JWT_SECRET` | – | Kunci tanda tangan JWT. **Wajib ≥ 32 karakter**, server menolak start bila kurang (`openssl rand -base64 48`) |
| `ADMIN_EMAIL` / `ADMIN_PASSWORD` | – | Kredensial login admin (wajib; password ≥ 12 karakter disarankan, acak lebih baik) |
| `CORS_ORIGINS` | – | Origin frontend yang diizinkan, dipisah koma. Kosong = tidak ada origin lain yang diizinkan. Daftar yang sama dipakai untuk origin WebSocket, jadi **wajib berisi domain Vercel** (dan domain sendiri bila ada), atau fitur live mati |
| `CLOUDINARY_URL` | – | `cloudinary://<key>:<secret>@<cloud_name>` |
| `REDIS_URL` | – | `redis://...`; kosong/salah = cache in-memory (cukup untuk satu instance) |
| `RESEND_API_KEY` | – | Notifikasi email form kontak lewat HTTPS ([resend.com](https://resend.com), gratis 3.000/bulan). **Wajib di Render free**, karena Render free memblokir port SMTP |
| `MAIL_FROM` | `Portfolio <onboarding@resend.dev>` | Pengirim email. Alamat bawaan Resend hanya bisa mengirim ke email pemilik akun Resend; verifikasi domain sendiri untuk alamat lain |
| `SMTP_HOST` / `SMTP_PORT` / `SMTP_USER` / `SMTP_PASS` | – | Alternatif SMTP (lokal atau hosting berbayar). Dipakai bila `RESEND_API_KEY` kosong |
| `CONTACT_EMAIL` | = `ADMIN_EMAIL` | Penerima notifikasi pesan kontak |
| `DEPLOY_HOOK_URL` | – | Deploy hook Vercel. Setelah project, journal, profil, atau Site Text diubah, frontend di-build ulang (jeda 2 menit) agar preview link, sitemap, dan RSS ikut ter-update |
| `COOKIE_SECURE` | `false` | `true` di produksi (HTTPS). Bila `true` (atau `APP_ENV=production`), konfigurasi lemah membuat server menolak start |
| `PROXY_HOPS` | `1` | Jumlah proxy publik di depan backend yang menambah `X-Forwarded-For`. Produksi: browser → Vercel → Render = `1`. Lokal/docker tanpa proxy: `0` |
| `ANALYTICS_SALT` | salt bawaan | Salt hash pengunjung. Isi dengan string acak; **mengganti nilainya memecah identitas pengunjung lama** |
| `ANALYTICS_RETENTION_DAYS` | `180` | Kunjungan halaman lebih lama dari ini dihapus otomatis (tiap jam) agar tetap dalam kuota DB gratis. `0` = simpan selamanya |

Tanpa penyedia email, pesan kontak tetap masuk ke **Inbox** admin. Statusnya `off`, dan admin menampilkan pengingat.

### Frontend
| Variabel | Fungsi |
|---|---|
| `VITE_CLOUDINARY_CLOUD_NAME` | Nama cloud Cloudinary untuk upload langsung |
| `VITE_WS_ORIGIN` | Origin WebSocket backend, sudah diisi di [`.env.production`](../frontend-portofolio/.env.production) (bukan rahasia). Harus sama dengan host di rewrite `/api` pada `vercel.json`, dan dijaga oleh sebuah test |

Hanya saat build (`scripts/prerender.mjs`):

| Variabel | Default | Fungsi |
|---|---|---|
| `PRERENDER_API_URL` | host rewrite `/api` di `vercel.json` (di Vercel), `http://localhost:8080` (lokal) | API yang dibaca saat build; `off` = tanpa data |
| `SITE_URL` | domain produksi Vercel (`VERCEL_PROJECT_PRODUCTION_URL`) | Origin untuk canonical, `og:url`, sitemap, dan RSS. Isi bila memakai domain sendiri |
| `PRERENDER_STRICT` | – | `1` = build gagal bila API tidak terjangkau (default: tetap build dengan metadata umum dan peringatan) |

## 7.3 Menjalankan secara lokal

```bash
# 1. Backend + PostgreSQL + Redis + Adminer
docker-compose up --build

# 2. Frontend (terminal lain)
cd frontend-portofolio
npm install
npm run dev
```

| Layanan | URL |
|---|---|
| Frontend | http://localhost:5173 |
| Backend API | http://localhost:8080 |
| Health check | http://localhost:8080/health (DB + cache), http://localhost:8080/health/live (tanpa DB) |
| Adminer (GUI database) | http://localhost:8081 |
| PostgreSQL / Redis | `localhost:5432` / `localhost:6379` |

Saat dev, Vite mem-proxy `/api` dan `/uploads` ke `http://localhost:8080` ([`vite.config.ts`](../frontend-portofolio/vite.config.ts)), dan WebSocket langsung ke `localhost:8080`.

Docker Compose menunggu DB & Redis **healthy** sebelum menyalakan backend, dan backend sendiri juga me-retry koneksi DB.

## 7.4 Script frontend

| Perintah | Fungsi |
|---|---|
| `npm run dev` | Server pengembangan Vite |
| `npm run build` | Type-check (`tsc`) + build produksi + prerender (HTML per halaman, gambar preview, `sitemap.xml`, `rss.xml`, `robots.txt`) |
| `npm run prerender` | Hanya langkah prerender (aman dijalankan berulang) |
| `npm test` | Vitest |
| `npm run preview` | Menjalankan hasil build |
| `npm run lint` | ESLint |
| `npm run analyze` | Build + membuka visualisasi ukuran bundle (`dist/stats.html`) |

Optimasi build: `console`/`debugger` dihapus, dan vendor dipecah menjadi chunk `react-vendor` dan `three-vendor`. Panel admin (MUI dan lainnya) adalah bundle lazy tersendiri.

### Prerender (preview link & SEO)

Crawler WhatsApp, LinkedIn, X, dan Slack tidak menjalankan JavaScript, dan menyerah jauh sebelum instance Render free bangun. Karena itu [`scripts/prerender.mjs`](../frontend-portofolio/scripts/prerender.mjs) membaca API **saat build** lalu menulis:
- `dist/projects/<slug>/index.html`, `dist/journal/<slug>/index.html`, `dist/journal/index.html`, dan `dist/index.html`: masing-masing dengan judul, deskripsi, canonical, Open Graph/Twitter, dan JSON-LD sendiri. Vercel menyajikan file ini sebelum fallback SPA.
- `dist/og/**.png`: kartu preview 1200×630 (satori + resvg). Project dengan cover memakai cover Cloudinary yang di-crop.
- `dist/app.html`: fallback SPA untuk route lain (admin, halaman yang dibuat setelah build terakhir), dengan metadata umum tanpa canonical.
- `sitemap.xml`, `rss.xml`, `robots.txt`.

Saat aplikasi berjalan, tag hasil prerender dibuang dan `<SEO>` (react-helmet) mengambil alih.

## 7.5 Testing

```bash
# backend: unit + race detector
cd backend-portofolio
go test -race ./...

# tes integrasi PostgreSQL (repository); butuh database KOSONG yang boleh dihapus isinya
TEST_DATABASE_DSN="host=localhost port=5432 user=tester password=tester dbname=portfolio_test sslmode=disable" go test ./internal/adapters/repository/

# frontend
cd frontend-portofolio
npm test && npm run lint -- --max-warnings=0 && npm run build
```

## 7.6 Pre-commit hook (Husky)

[`frontend-portofolio/.husky/pre-commit`](../frontend-portofolio/.husky/pre-commit) berjalan setiap `git commit`:
1. File Go yang di-stage diformat dengan `gofmt` lalu di-`git add` ulang.
2. File frontend yang di-stage dijalankan `lint-staged`: `eslint --fix` + `prettier --write` untuk JS/TS, dan `prettier` untuk CSS/JSON/HTML/MD.
3. Commit dibatalkan bila masih ada error lint.

Hook dipasang otomatis lewat script `prepare` saat `npm install`.

## 7.7 Deployment produksi

| Komponen | Platform | Catatan |
|---|---|---|
| Frontend | **Vercel** | Build Vite otomatis. [`vercel.json`](../frontend-portofolio/vercel.json) me-rewrite `/api/*` ke backend Render dan semua path lain ke `index.html` (SPA) |
| Backend | **Render** (Web Service, Docker) | Image multi-stage → distroless |
| Database | PostgreSQL **Neon** (free) | Tabel dibuat otomatis oleh AutoMigrate. `DB_SSL_MODE=require`. Pakai endpoint **direct** (tanpa `-pooler`); bila memakai pooler, backend otomatis beralih ke simple protocol. Koneksi idle ditutup setelah 2 menit agar Neon bisa scale-to-zero. Riwayat Neon free hanya beberapa jam, jadi ada backup harian (7.9) |
| Cache | Redis | Opsional; tanpa Redis backend memakai cache in-memory |
| Email | **Resend** (free) | Notifikasi form kontak lewat HTTPS |
| Aset | **Cloudinary** | Gambar, foto profil, CV |
| Monitoring | UptimeRobot → **`/health/live`** | Menjaga Render tetap bangun **tanpa membangunkan Neon**. Jangan arahkan pinger ke `/health`: endpoint itu melakukan ping ke DB setiap kali, sehingga Neon tidak pernah tidur dan kuota compute habis |

Push ke branch `main` memicu deploy otomatis di Vercel dan Render. Perubahan konten di admin memicu build Vercel lewat `DEPLOY_HOOK_URL`.

> Karena `/api` di produksi diproksikan Vercel, cookie admin berada di domain frontend. WebSocket tidak bisa lewat proxy Vercel, jadi langsung terhubung ke host Render (`VITE_WS_ORIGIN`). Bila backend pindah host, ubah **dua** tempat: rewrite `/api` di `vercel.json` dan `.env.production`. Test akan gagal kalau keduanya tidak sama.

### Checklist pengaturan produksi (sekali saja)

1. **Render** → service backend → Environment: isi `RESEND_API_KEY`, `CONTACT_EMAIL` (email akun Resend), `COOKIE_SECURE=true`, `JWT_SECRET` (≥ 32 karakter acak), `CORS_ORIGINS=https://<domain-vercel>`, `ANALYTICS_SALT`, `DB_SSL_MODE=require`, dan `DEPLOY_HOOK_URL` (langkah 2). Di Settings → Health Check Path isi `/health/live`.
   Setelah deploy, cek log Render: kolom IP di log request harus menunjukkan IP Anda sendiri saat membuka situs. Bila semua request tampil dengan IP yang sama, sesuaikan `PROXY_HOPS`.
2. **Vercel** → Project → Settings → Git → Deploy Hooks: buat hook untuk branch `main`, lalu salin URL-nya ke `DEPLOY_HOOK_URL` di Render. Isi juga `SITE_URL` di Vercel bila memakai domain sendiri.
3. **GitHub** → Settings → Secrets and variables → Actions: isi `NEON_DATABASE_URL` (connection string Neon) dan `BACKUP_PASSPHRASE` (≥ 20 karakter acak; **simpan juga di password manager**, karena backup tidak bisa dibuka tanpanya).
4. Jalankan workflow **Database backup** sekali dari tab Actions (*Run workflow*) untuk memastikan konfigurasinya benar.

## 7.8 CI

[`.github/workflows/ci.yml`](../.github/workflows/ci.yml) berjalan di setiap push ke `main` dan setiap pull request:

| Job | Langkah |
|---|---|
| Backend | gofmt, go vet, `go test -race` termasuk tes integrasi dengan PostgreSQL service, govulncheck, build binary, build image Docker |
| Frontend | `npm ci`, ESLint `--max-warnings=0`, Prettier check, Vitest, build produksi lengkap (prerender tanpa API), cek kelengkapan output, `npm audit --omit=dev --audit-level=high` |

## 7.9 Backup & restore database

[`.github/workflows/db-backup.yml`](../.github/workflows/db-backup.yml) berjalan setiap hari pukul 02.00 WIB (bisa juga dijalankan manual):
1. `pg_dump` (PostgreSQL 17, format custom) dari `NEON_DATABASE_URL`.
2. Arsip diverifikasi bisa dibaca (`pg_restore --list`).
3. Dienkripsi AES-256 dengan `BACKUP_PASSPHRASE`. Repo ini publik, dan artifact repo publik bisa diunduh siapa pun yang login GitHub, jadi file tanpa passphrase tidak berguna.
4. Disimpan sebagai artifact selama 30 hari.

Bila secret belum diisi, workflow hanya memberi peringatan dan tidak gagal.

**Restore** (contoh ke database Neon baru atau branch kosong):

```bash
# 1. unduh artifact "portfolio-db-YYYYMMDD-HHMM" dari tab Actions, lalu ekstrak zip-nya
# 2. dekripsi (akan diminta passphrase)
gpg --decrypt --output db.dump portfolio-db-YYYYMMDD-HHMM.dump.gpg
# 3. lihat isinya (opsional)
pg_restore --list db.dump | head
# 4. pulihkan; --clean --if-exists menimpa tabel yang sudah ada
pg_restore --no-owner --no-privileges --clean --if-exists -d "postgresql://USER:PASS@HOST/DB?sslmode=require" db.dump
# 5. hapus file dump setelah selesai
rm db.dump
```

Catatan: bila `pg_restore` lebih baru dari servernya (misalnya 17 ke 16), akan muncul satu peringatan `unrecognized configuration parameter "transaction_timeout"`. Peringatan itu aman diabaikan; data tetap pulih.

Alur ini sudah diuji: dump → enkripsi → dekripsi (identik) → restore ke database kosong, dengan jumlah baris sama dengan sumbernya. Passphrase yang salah ditolak.
