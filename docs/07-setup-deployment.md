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
| `JWT_SECRET` | – | Kunci tanda tangan JWT (wajib, gunakan string acak panjang) |
| `ADMIN_EMAIL` / `ADMIN_PASSWORD` | – | Kredensial login admin |
| `CORS_ORIGINS` | – | Origin frontend yang diizinkan, dipisah koma |
| `CLOUDINARY_URL` | – | `cloudinary://<key>:<secret>@<cloud_name>` |
| `REDIS_URL` | – | `redis://...`; kosong/salah = cache nonaktif |
| `SMTP_HOST` / `SMTP_PORT` / `SMTP_USER` / `SMTP_PASS` | – | Server email untuk form kontak |
| `CONTACT_EMAIL` | = `ADMIN_EMAIL` | Penerima pesan kontak |

### Frontend
| Variabel | Fungsi |
|---|---|
| `VITE_CLOUDINARY_CLOUD_NAME` | Nama cloud Cloudinary untuk upload langsung |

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
| Health check | http://localhost:8080/health |
| Adminer (GUI database) | http://localhost:8081 |
| PostgreSQL / Redis | `localhost:5432` / `localhost:6379` |

Saat dev, Vite mem-proxy `/api` dan `/uploads` ke `http://localhost:8080` ([`vite.config.ts`](../frontend-portofolio/vite.config.ts)), dan WebSocket langsung ke `localhost:8080`.

Docker Compose menunggu DB & Redis **healthy** sebelum menyalakan backend, dan backend sendiri juga me-retry koneksi DB.

## 7.4 Script frontend

| Perintah | Fungsi |
|---|---|
| `npm run dev` | Server pengembangan Vite |
| `npm run build` | Type-check (`tsc`) + build produksi |
| `npm run preview` | Menjalankan hasil build |
| `npm run lint` | ESLint |
| `npm run analyze` | Build + membuka visualisasi ukuran bundle (`dist/stats.html`) |

Optimasi build: `console`/`debugger` dihapus, dan vendor dipecah menjadi chunk `react-vendor`, `mui-vendor`, `framer-vendor`, `three-vendor` agar caching browser lebih efektif.

## 7.5 Testing backend

```bash
cd backend-portofolio
go test ./...
```
Saat ini sudah ada unit test untuk WebSocket hub (`internal/websocket/hub_test.go`).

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
| Database | PostgreSQL (dikelola Render) | Tabel dibuat otomatis oleh AutoMigrate |
| Cache | Redis (dikelola Render) | Opsional |
| Aset | **Cloudinary** | Gambar, foto profil, CV |
| Monitoring | UptimeRobot → `/health` | Memantau backend, DB, Redis |

Push ke branch `main` memicu deploy otomatis di Vercel dan Render.

> Karena `/api` di produksi diproksikan Vercel, cookie admin berada di domain frontend. WebSocket tidak melewati proxy dan langsung terhubung ke host Render (di-hardcode di [`websocket.ts`](../frontend-portofolio/src/websocket.ts)).
