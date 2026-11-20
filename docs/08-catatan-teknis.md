# 8. Catatan Teknis & Temuan

Catatan ini berisi perilaku kode yang **perlu diketahui** saat mengembangkan project, termasuk inkonsistensi dan kandidat perbaikan. Semua poin diverifikasi dari kode per 4 November 2026. Dokumen ini hanya mencatat temuan; belum ada perubahan kode yang dilakukan.

## 8.1 Perilaku fungsional

| # | Temuan | Dampak | Lokasi |
|---|---|---|---|
| 1 | Service **Testimonial** tidak meng-invalidasi cache maupun mem-broadcast event WebSocket (fitur lain melakukannya). | Perubahan testimoni dari admin **tidak muncul live** di situs publik; baru terlihat setelah reload. Data tetap segar karena testimoni tidak di-cache Redis. | [`testimonial_service.go`](../backend-portofolio/internal/core/services/testimonial_service.go) |
| 2 | Logout di frontend hanya menghapus penanda `localStorage`, **tidak memanggil** `POST /api/auth/logout`. | Cookie `admin-token` tetap valid sampai kedaluwarsa (24 jam) di browser tersebut. | [`AuthProvider.tsx`](../frontend-portofolio/src/features/auth/context/AuthProvider.tsx), [`authAPI.ts`](../frontend-portofolio/src/features/auth/api/authAPI.ts) |
| 3 | Frontend mengirim `visitorId` (UUID di `localStorage`) ke `/api/track`, tetapi backend **mengabaikannya** dan memakai hash IP + User-Agent. | Pengunjung yang sama dengan jaringan/browser berbeda dihitung sebagai pengunjung berbeda, dan sebaliknya. | [`lib/axios.ts`](../frontend-portofolio/src/lib/axios.ts), [`analytics_handler.go`](../backend-portofolio/internal/adapters/handler/analytics_handler.go) |
| 4 | Middleware `CacheControl(duration)` mengabaikan parameter durasi dan selalu mengirim `no-store`. | Nama/parameter menyesatkan; perilaku saat ini memang mematikan cache browser. | [`middleware/cache.go`](../backend-portofolio/internal/middleware/cache.go) |
| 5 | `CreateExperience`/`UpdateExperience` hanya menerima tanggal format RFC3339, sedangkan Achievement & Project juga menerima `YYYY-MM-DD`. | Klien lain yang mengirim `YYYY-MM-DD` ke experience akan gagal. | [`experience_service.go`](../backend-portofolio/internal/core/services/experience_service.go) |
| 6 | `UpdateTestimonial` tidak bisa mengosongkan `name`/`content` (string kosong diabaikan), tetapi `role`/`company`/`avatar_url` selalu ditimpa. | Mengirim body parsial bisa menghapus role/company tanpa sengaja. | [`testimonial_service.go`](../backend-portofolio/internal/core/services/testimonial_service.go) |
| 7 | Kolom `view_count` pada `projects` ada tetapi tidak pernah diisi/ditambah. | Field mati. | [`domain/project.go`](../backend-portofolio/internal/core/domain/project.go) |

## 8.2 Keamanan

| # | Temuan | Rekomendasi |
|---|---|---|
| 1 | Cookie `admin-token` di-set dengan `Secure=false` dan tanpa `SameSite` eksplisit (sudah ada komentar TODO di kode). | Set `Secure=true` di produksi (mis. berdasarkan env) dan `SameSite=Lax/Strict`. |
| 2 | Password admin dibandingkan sebagai **plain text** dari env dengan `!=` biasa. | Simpan hash bcrypt di env dan bandingkan dengan `bcrypt.CompareHashAndPassword` (sekaligus constant-time). |
| 3 | Salt hash pengunjung di-hardcode di kode sumber. | Pindahkan ke variabel lingkungan. |
| 4 | WebSocket upgrader `CheckOrigin` selalu `true`. | Batasi sesuai `CORS_ORIGINS`. |
| 5 | Rate limiter menyimpan limiter per IP di map tanpa pembersihan. | Tambahkan eviksi berkala agar memori tidak terus bertambah. |
| 6 | `/api/contact` hanya terkena limit global (100/menit). Input nama/pesan disisipkan ke HTML email tanpa escape. | Tambahkan limit khusus kontak dan escape HTML (`html.EscapeString`). |
| 7 | Bila `CORS_ORIGINS` kosong, semua origin dipantulkan dengan `Allow-Credentials: true`. | Pastikan selalu diisi di produksi. |

## 8.3 Kebersihan kode

| # | Temuan | Lokasi |
|---|---|---|
| 1 | Ada **dua** implementasi auth: `src/auth/*` (dipakai di `main.tsx`) dan `src/features/auth/*` (dipakai di `App.tsx`). `AuthProvider` jadi terpasang dua kali; yang dipakai komponen adalah versi `features/auth`. | [`main.tsx`](../frontend-portofolio/src/main.tsx), [`src/auth/`](../frontend-portofolio/src/auth/) |
| 2 | `src/hooks/admin/useProjectForm.ts` tidak di-import di mana pun (versi aktif ada di `features/projects/hooks`). Hal yang sama untuk `pages/admin/Login.tsx` (route memakai `features/auth/routes/LoginPage`). | [`hooks/admin/`](../frontend-portofolio/src/hooks/admin/) |
| 3 | Middleware `RequireDB()` didefinisikan tetapi tidak dipakai (startup memang sudah memblokir sampai DB siap). | [`db_check.go`](../backend-portofolio/internal/middleware/db_check.go) |
| 4 | Dependensi yang terpasang tetapi **tidak di-import** di `src/`: `@hello-pangea/dnd`, `marked`, `react-markdown`, `gsap`, `@gsap/react`, `@studio-freight/lenis`. `react-easy-crop` hanya dipakai untuk tipe `Area` (crop sebenarnya memakai `react-image-crop`). `@dnd-kit/*` tercantum di `dependencies` sekaligus `devDependencies`. | [`package.json`](../frontend-portofolio/package.json) |
| 5 | Host backend produksi di-hardcode di `websocket.ts` dan `vercel.json`. | Pertimbangkan `VITE_WS_URL`. |
| 6 | TTL cache achievement ditulis sebagai angka mentah `300000000000` (= 5 menit dalam nanodetik). | Ganti dengan `5*time.Minute` agar konsisten. |
| 7 | File `backend-portofolio/tmp_build` (binary executable Windows) ter-commit ke repositori. | Artefak build; sebaiknya dihapus dari git dan di-ignore. |
| 8 | Folder `storage/uploads` dan CORS `/uploads/*` adalah sisa penyimpanan lokal lama; upload sekarang ke Cloudinary dan tidak ada route yang menyajikan `/uploads`. | [`main.go`](../backend-portofolio/cmd/server/main.go) |

## 8.4 Cakupan test

- Backend: hanya `internal/websocket/hub_test.go`. Service (slug, sorting skill, analitik) belum punya unit test.
- Frontend: belum ada test otomatis; kualitas dijaga lewat ESLint, Prettier, dan `tsc` di build.
