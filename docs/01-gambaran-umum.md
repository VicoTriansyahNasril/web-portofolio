# 1. Gambaran Umum & Arsitektur

## Apa project ini?

Situs portofolio pribadi sekaligus **Content Management System (CMS)**. Semua konten yang tampil di situs publik (profil, proyek, keahlian, pengalaman, pencapaian, testimoni) disimpan di database dan dikelola melalui panel admin. Tidak ada konten yang di-hardcode di frontend, kecuali teks judul section dan model 3D.

## Diagram arsitektur

```
                         ┌──────────────────────────────┐
  Browser pengunjung ───▶│  Frontend (Vercel)           │
  Browser admin      ───▶│  React SPA, Vite build       │
                         └──────┬───────────────┬───────┘
                   /api/* (rewrite Vercel)      │ wss://.../ws (langsung)
                                ▼               ▼
                         ┌──────────────────────────────┐
                         │  Backend Go/Gin (Render)     │
                         │  REST API + WebSocket Hub    │
                         └──┬──────────┬──────────┬─────┘
                            │          │          │
                     PostgreSQL     Redis     SMTP server
                     (data)        (cache)    (email kontak)

  Upload gambar: Browser admin ──(signature dari backend)──▶ Cloudinary (langsung)
```

## Tech stack

### Frontend ([`frontend-portofolio/package.json`](../frontend-portofolio/package.json))
| Kebutuhan | Library |
|---|---|
| Framework & build | React 19, Vite 7, TypeScript 5 |
| Routing | React Router 7 |
| UI | Material UI 7 (+ MUI X DataGrid, MUI Lab), Tailwind CSS 3 |
| Data fetching | SWR + Axios |
| Animasi | Framer Motion |
| 3D | Three.js, React Three Fiber, Drei |
| Partikel | react-tsparticles + tsparticles-slim |
| Drag & drop | dnd-kit |
| Upload & crop | react-dropzone, react-image-crop |
| Markdown | markdown-it + DOMPurify |
| Form & validasi | Formik + Yup (form profil) |
| Dialog | SweetAlert2 |
| SEO | react-helmet-async |
| Error handling | react-error-boundary |
| Kualitas kode | ESLint, Prettier, Husky + lint-staged |

### Backend ([`backend-portofolio/go.mod`](../backend-portofolio/go.mod))
| Kebutuhan | Library |
|---|---|
| HTTP framework | Gin (+ gin-contrib/gzip) |
| ORM & DB | GORM + driver PostgreSQL |
| Cache | go-redis v8 |
| Real-time | gorilla/websocket |
| Auth | golang-jwt v5 |
| Rate limit | golang.org/x/time/rate |
| Upload | cloudinary-go v2 (hanya untuk membuat signature) |
| Email | `net/smtp` (standard library) |

## Struktur folder

```
web-portofolio/
├── docker-compose.yml        # db, redis, backend, adminer
├── backend-portofolio/
│   ├── Dockerfile            # multi-stage → image distroless
│   ├── cmd/server/main.go    # entrypoint
│   └── internal/
│       ├── config/           # baca variabel lingkungan
│       ├── db/               # koneksi Postgres, retry, auto-migrate
│       ├── cache/            # klien Redis (opsional)
│       ├── server/router.go  # wiring dependency + daftar route
│       ├── middleware/       # CORS, CSRF, JWT, rate limit, security headers
│       ├── websocket/hub.go  # hub broadcast real-time
│       ├── dto/              # struktur request body
│       ├── core/
│       │   ├── domain/       # model/entitas (tabel DB)
│       │   ├── ports/        # interface repository & service
│       │   └── services/     # logika bisnis
│       └── adapters/
│           ├── handler/      # HTTP handler (Gin)
│           └── repository/   # akses DB (GORM)
└── frontend-portofolio/
    ├── vercel.json           # rewrite /api → backend, SPA fallback
    ├── vite.config.ts        # proxy dev, manual chunks, alias @
    ├── public/models/        # model 3D .glb
    └── src/
        ├── App.tsx           # routing, layout, tema, SWR, WebSocket init
        ├── lib/              # axios instance, tema MUI
        ├── websocket.ts      # klien WebSocket
        ├── hooks/            # usePublicData, useActiveVisitors, useScrollSectionTracker
        ├── pages/            # halaman publik + pages/admin/*
        ├── features/<fitur>/ # api, components, types, routes, hooks per fitur
        ├── components/       # layout (Header/Footer/AdminHeader) & ui reusable
        └── utils/            # slugify, url Cloudinary, dialog konfirmasi
```

Backend memakai pola **Hexagonal / Ports & Adapters**: `handler` → `service` (melalui interface di `ports`) → `repository` → database. Setiap fitur (project, profile, skill, dll) punya trio handler/service/repo sendiri yang dirangkai di [`router.go`](../backend-portofolio/internal/server/router.go).

Frontend memakai pola **feature folder**: setiap domain (`projects`, `skills`, `testimonials`, dll) di `src/features/` punya `api/`, `components/`, dan `types/` sendiri.

## Alur data utama

### Membaca konten (pengunjung)
1. Komponen memanggil `usePublicData('/api/xxx')` (SWR).
2. Request `GET /api/xxx` → backend cek **Redis**; jika ada, langsung dikembalikan.
3. Jika tidak ada di cache → query PostgreSQL → simpan ke Redis (TTL 5 menit) → kirim ke klien.

### Mengubah konten (admin)
1. Admin menyimpan perubahan → `POST/PUT/DELETE /api/admin/xxx` (cookie JWT + header CSRF).
2. Service menyimpan ke DB, lalu **menghapus cache** terkait di Redis.
3. Service mem-**broadcast** event WebSocket `{"event":"change","key":"/api/xxx"}`.
4. Semua browser yang terbuka menerima event, lalu SWR me-`mutate(key)` → data di-fetch ulang → tampilan berubah tanpa refresh.

Detail lengkap ada di [05-fitur-lintas-sistem.md](05-fitur-lintas-sistem.md).
