# 5. Fitur Lintas Sistem

Fitur-fitur ini melibatkan frontend dan backend sekaligus.

## 5.1 Real-time update (WebSocket)

**Tujuan:** perubahan yang dibuat admin langsung terlihat oleh semua pengunjung tanpa refresh, dan footer menampilkan jumlah pengunjung yang sedang online.

### Backend: [`internal/websocket/hub.go`](../backend-portofolio/internal/websocket/hub.go)
- Satu **Hub** global yang menyimpan semua koneksi aktif, dijalankan oleh satu goroutine `run()` (satu-satunya penulis ke koneksi, sehingga aman dari race).
- Endpoint `GET /ws` meng-upgrade koneksi, mendaftarkannya, dan melepasnya saat klien menutup koneksi.
- Dua jenis pesan:

| Event | Contoh | Kapan dikirim |
|---|---|---|
| `change` | `{"event":"change","key":"/api/projects"}` | Setelah create/update/delete/reorder pada konten, atau setelah ada kunjungan baru (`/api/admin/analytics/visitors`) |
| `visitor_count` | `{"event":"visitor_count","payload":"12"}` | Setiap ada klien yang connect/disconnect |

- Setiap tulis ke klien diberi batas waktu 5 detik; klien yang gagal ditulisi langsung diputus.

Key yang di-broadcast per fitur:

| Perubahan | Key |
|---|---|
| Project | `/api/projects` dan `/api/projects/<slug>` |
| Profile | `/api/profile` |
| Skill | `/api/skills` dan `/api/profile` |
| Experience | `/api/experiences` |
| Achievement | `/api/achievements` |
| Kunjungan baru | `/api/admin/analytics/visitors` |

### Frontend: [`src/websocket.ts`](../frontend-portofolio/src/websocket.ts)
- Diinisialisasi sekali di `App.tsx` (`WebSocketInitializer`).
- URL: `ws://localhost:8080/ws` saat dev, `wss://<host-render>/ws` saat produksi.
- Event `change` → memanggil `mutate(key)` milik SWR → data dengan key tersebut di-fetch ulang.
- Event `visitor_count` → diteruskan ke subscriber, dipakai hook [`useActiveVisitors`](../frontend-portofolio/src/hooks/useActiveVisitors.ts) di Footer.
- **Auto-reconnect** setiap 3 detik bila koneksi terputus tidak normal.

> Agar sinkronisasi live bekerja, key SWR di komponen harus sama persis dengan key yang di-broadcast backend (misal `usePublicData('/api/projects')`).

## 5.2 Caching (Redis + SWR)

### Sisi server (Redis), [`internal/cache/cache.go`](../backend-portofolio/internal/cache/cache.go)
- Pola **cache-aside**: baca dari Redis → jika miss, ambil dari DB lalu simpan (TTL 5 menit).
- **Invalidasi** memakai `SCAN` + `DEL` berdasarkan pola key (misal `public_projects*`, `project*`) setiap ada perubahan dari admin.
- **Opsional**: jika Redis tidak tersedia, semua fungsi cache menjadi no-op dan aplikasi tetap berjalan dengan DB.

### Sisi klien (SWR), [`hooks/usePublicData.ts`](../frontend-portofolio/src/hooks/usePublicData.ts)
- Menambahkan parameter `_t=<timestamp>` untuk melewati cache browser/CDN.
- `keepPreviousData` agar UI tidak berkedip saat revalidasi; tidak revalidate saat fokus jendela (update datang lewat WebSocket).

### Header HTTP
- Grup `/api` publik mengirim `Cache-Control: no-store`, sehingga browser/CDN tidak menyimpan respons dan kesegaran data diatur Redis + WebSocket.

## 5.3 Analitik pengunjung

**Tujuan:** mengetahui berapa banyak pengunjung unik dan halaman/section mana yang dilihat, tanpa menyimpan data pribadi mentah.

### Pengumpulan (frontend)
- **Halaman non-Home & non-admin**: dicatat setiap pindah route (`App.tsx` → `trackPageVisit(pathname)`).
- **Home**: [`useScrollSectionTracker`](../frontend-portofolio/src/hooks/useScrollSectionTracker.ts) memakai `IntersectionObserver` untuk mendeteksi section yang dominan di layar (`home`, `projects`, `about`). Section dicatat sebagai path `/`, `/projects`, `/about` setelah terlihat **0,8 detik** (debounce) dan hanya saat berpindah section. `MutationObserver` dipakai karena section dimuat lazy.
- Halaman admin tidak dilacak.

### Penyimpanan (backend), [`analytics_service.go`](../backend-portofolio/internal/core/services/analytics_service.go)
- `visitor_hash = base64url(SHA-256(IP + "-" + User-Agent + "-" + salt))`, sehingga IP tidak disimpan.
- Setiap kunjungan disimpan sebagai baris di `page_visits` (path, hash, timestamp), lalu broadcast `change` ke halaman analitik admin.

### Pelaporan
- **Admin – ringkasan**: per pengunjung unik → nomor urut (berdasarkan kunjungan pertama), first/last visit, total page view.
- **Admin – detail**: frekuensi per path (terbanyak di atas) + log kunjungan lengkap.
- **Publik**: `GET /api/analytics/stats` → total pengunjung unik & total page view.

## 5.4 Upload gambar & file (Cloudinary)

**Tujuan:** file diunggah langsung dari browser ke Cloudinary tanpa melewati server, tetapi tetap aman karena butuh tanda tangan dari backend.

```
Admin pilih file → (crop, opsional)
   │
   ├─1─▶ GET /api/admin/upload/signature   (butuh login)
   │        ◀─ { signature, timestamp, api_key, folder: "portfolio" }
   │
   └─2─▶ POST https://api.cloudinary.com/v1_1/<cloud_name>/image/upload
            ◀─ { secure_url }  → disimpan ke field (cover_url, gallery, photo_url, resume_url, ...)
```

- Backend ([`upload_service.go`](../backend-portofolio/internal/core/services/upload_service.go)) menandatangani parameter `folder` + `timestamp` memakai API secret dari `CLOUDINARY_URL`. Secret tidak pernah dikirim ke browser.
- Frontend ([`api/upload.ts`](../frontend-portofolio/src/api/upload.ts)) memakai `VITE_CLOUDINARY_CLOUD_NAME`.
- Saat menampilkan gambar, [`utils/url.ts`](../frontend-portofolio/src/utils/url.ts) menyisipkan transformasi Cloudinary (`f_auto,q_auto`, dan opsional lebar/tinggi) agar gambar lebih ringan.

## 5.5 Form kontak → email

- `POST /api/contact` divalidasi (nama, email valid, pesan wajib).
- [`contact_service.go`](../backend-portofolio/internal/core/services/contact_service.go) mengirim email HTML berjudul *"New Portfolio Contact from &lt;nama&gt;"* ke `CONTACT_EMAIL` (default = `ADMIN_EMAIL`) memakai SMTP `PLAIN` auth.
- Bila konfigurasi SMTP tidak lengkap, endpoint mengembalikan error 500 dan frontend menampilkan status gagal.

## 5.6 Health check & monitoring

- `GET/HEAD /health` mengecek koneksi DB (ping) dan Redis (tulis key `ping`), lalu mengembalikan:
  ```json
  { "status": "active", "database": "up", "redis": "up", "time": 1730700000 }
  ```
- Dipakai oleh monitor uptime (misal UptimeRobot) untuk memantau backend, DB, dan Redis. Sesuai commit `feat: uptime robot for redis, db, and backend`.
