# 6. Keamanan

Ringkasan mekanisme keamanan yang sudah diterapkan. Kelemahan yang ditemukan dicatat di [08-catatan-teknis.md](08-catatan-teknis.md).

## 6.1 Autentikasi & otorisasi

| Aspek | Implementasi |
|---|---|
| Model akun | Satu admin, kredensial dari env `ADMIN_EMAIL` / `ADMIN_PASSWORD` |
| Token | JWT HS256, klaim `sub` (email) & `exp` (24 jam), ditandatangani `JWT_SECRET` |
| Penyimpanan token | Cookie `admin-token`, **HttpOnly** (tidak bisa dibaca JavaScript → mengurangi risiko pencurian via XSS) |
| Verifikasi | Middleware [`JWTAuth`](../backend-portofolio/internal/middleware/jwt.go) membaca cookie, memvalidasi tanda tangan & masa berlaku |
| Cakupan | Semua route `/api/admin/*` |
| Brute force | Login dibatasi 5 request/menit per IP |
| Frontend | `PrivateRoute` menahan akses UI admin; interceptor Axios mengalihkan ke login saat 401/403 |

## 6.2 Proteksi CSRF

[`CSRFProtection`](../backend-portofolio/internal/middleware/csrf.go) mewajibkan header `X-Requested-With: XMLHttpRequest` untuk metode POST/PUT/PATCH/DELETE di grup admin. Situs lain tidak bisa menambahkan header kustom lintas origin tanpa lolos preflight CORS, jadi request palsu dari situs lain akan ditolak (403). Axios instance di frontend menambahkan header ini secara otomatis.

## 6.3 CORS

[`CORSMiddleware`](../backend-portofolio/internal/middleware/cors.go):
- Origin diizinkan hanya jika ada di `CORS_ORIGINS` (dipisah koma). Jika variabel kosong, semua origin dipantulkan (mode longgar untuk dev).
- `Access-Control-Allow-Credentials: true` agar cookie ikut terkirim.
- Path `/uploads/*` diizinkan untuk semua origin (hanya GET).

## 6.4 Rate limiting

[`ratelimit.go`](../backend-portofolio/internal/middleware/ratelimit.go), token bucket per IP (in-memory):
- **Global**: 100 request/menit.
- **Login**: 5 request/menit.
- Melebihi batas → `429 Too Many Requests`.

## 6.5 Security headers

[`SecurityHeaders`](../backend-portofolio/internal/middleware/security.go) menambahkan pada semua respons:

| Header | Nilai / tujuan |
|---|---|
| `X-Frame-Options` | `DENY`, mencegah clickjacking |
| `X-Content-Type-Options` | `nosniff` |
| `X-XSS-Protection` | `1; mode=block` |
| `Strict-Transport-Security` | 1 tahun + subdomain |
| `Content-Security-Policy` | Batasi sumber ke `self` + `res.cloudinary.com` |
| `Referrer-Policy` | `strict-origin-when-cross-origin` |
| `Permissions-Policy` | Matikan geolocation, mikrofon, kamera |

## 6.6 Validasi & sanitasi input

- Backend: binding Gin dengan tag `binding:"required"` / `email` di DTO; slug dinormalisasi; panjang string dipotong sesuai batas kolom; query memakai GORM (parameterized, aman dari SQL injection).
- Frontend: Markdown proyek dirender dengan `html: false` lalu disanitasi **DOMPurify** sebelum `dangerouslySetInnerHTML`.
- Upload: tipe file dibatasi gambar dan ukuran maks 5 MB di Dropzone; upload ke Cloudinary wajib signature dari backend yang terautentikasi.

## 6.7 Privasi

- IP pengunjung tidak disimpan; hanya hash SHA-256 dari IP + User-Agent + salt.
- Halaman admin tidak dilacak.

## 6.8 Container

Image backend dibangun multi-stage dan dijalankan di **distroless** (`gcr.io/distroless/base-debian12`): tanpa shell & package manager, sehingga permukaan serangannya kecil.
