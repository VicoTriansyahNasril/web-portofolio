# 4. Referensi Backend & API

Backend ditulis dengan Go + Gin. Semua route didefinisikan di [`internal/server/router.go`](../backend-portofolio/internal/server/router.go).

## 4.1 Proses startup ([`cmd/server/main.go`](../backend-portofolio/cmd/server/main.go))

1. `config.Load()` membaca variabel lingkungan.
2. `db.Init()` mencoba konek ke PostgreSQL **berulang setiap 2 detik sampai berhasil**, mengatur connection pool (maks 10 open / 5 idle / lifetime 5 menit), lalu menjalankan **AutoMigrate** untuk semua model.
3. `cache.Init()` konek ke Redis. Jika gagal, **cache dinonaktifkan** dan aplikasi tetap berjalan (fallback ke DB).
4. Membuat folder `storage/uploads`.
5. Membangun router & menjalankan server di `APP_PORT` (default `8080`).

## 4.2 Middleware global (urutan eksekusi)

| Middleware | File | Fungsi |
|---|---|---|
| `Recovery` & Logger | [`error_report_handler.go`](../backend-portofolio/internal/adapters/handler/error_report_handler.go) / Gin | Tangkap panic → 500 generik, panic + stack dicatat ke admin **Errors**; log request |
| `SecurityHeaders` | [`security.go`](../backend-portofolio/internal/middleware/security.go) | HSTS, CSP, X-Frame-Options DENY, nosniff, dll |
| `CORSMiddleware` | [`cors.go`](../backend-portofolio/internal/middleware/cors.go) | Whitelist origin dari `CORS_ORIGINS`, kredensial diizinkan |
| `GlobalLimit` | [`ratelimit.go`](../backend-portofolio/internal/middleware/ratelimit.go) | 100 request/menit per IP |
| `BodyLimit(2 MB)` | [`ratelimit.go`](../backend-portofolio/internal/middleware/ratelimit.go) | Body lebih besar gagal dibaca (400), tidak dimuat ke memori |
| Gzip | gin-contrib | Kompresi respons |

Middleware khusus: `CacheControl` (grup publik), `LoginLimit` (5/menit, login), `ContactLimit` (3 pesan lalu 1 per 10 menit per IP, body ≤ 16 KB), `ClientErrorLimit` (10 lalu 1 per 6 detik per IP), `JWTAuth` + `CSRFProtection` (grup admin), dan `deployhook.Middleware` (grup admin, memicu rebuild frontend). Lihat [06-keamanan.md](06-keamanan.md).

Rate limiter per IP membuang IP yang tidak aktif selama 30 menit, sehingga memorinya tidak terus bertambah.

## 4.3 Daftar endpoint

### Sistem
| Method | Path | Keterangan |
|---|---|---|
| GET, HEAD | `/health` | Status server, DB (`up/down`), Redis (`up/down`), timestamp. Dipakai untuk monitoring (UptimeRobot) |
| GET | `/ws` | Upgrade ke WebSocket (real-time update & jumlah pengunjung) |

### Publik (tanpa login)
| Method | Path | Respons | Cache Redis |
|---|---|---|---|
| GET | `/api/projects` | Array proyek **published** (tanpa `body`) | `public_projects` |
| GET | `/api/projects/:slug` | Detail proyek published (dengan `body`) | `project_<slug>` |
| GET | `/api/profile` | Profil + `socials` | `public_profile` |
| GET | `/api/skills` | Array skill, diurutkan per urutan grup | `public_skills_sorted` |
| GET | `/api/experiences` | Array pengalaman | `public_experiences` |
| GET | `/api/achievements` | Array pencapaian | `public_achievements` |
| GET | `/api/testimonials` | `{ "data": [...] }`, hanya yang visible | tidak di-cache |
| GET | `/api/journal` | `{ "data": [...] }` log published, terbaru dulu (tanpa body) | ya |
| GET | `/api/journal/:slug` | `{ "data": {...} }` satu log published dengan body | ya |
| GET | `/api/site-copy` | `{ "texts": { key: teks } }` teks halaman yang diubah di admin (key yang tidak ada = teks bawaan frontend) | `public_site_copy` |
| GET | `/api/analytics/stats` | `{ total_visitors, total_page_views }` | tidak di-cache |
| POST | `/api/track` | Catat kunjungan `{ "path": "/..." }` | – |
| POST | `/api/contact` | Simpan pesan `{ name, email, message, website }` ke Inbox lalu kirim notifikasi email di background. `website` = honeypot. 400 dengan pesan yang bisa dibaca pengunjung, 429 bila terlalu sering | – |
| POST | `/api/client-errors` | Laporan error dari browser `{ message, stack, path }` → 204. Noise diabaikan, maks 600 laporan/jam | – |
| POST | `/api/auth/login` | `{ email, password }` → set cookie `admin-token` | – |
| POST | `/api/auth/logout` | Hapus cookie `admin-token` | – |

Semua cache Redis berlaku **5 menit** dan dihapus otomatis saat data terkait diubah admin.

### Admin (`/api/admin/*`, butuh cookie JWT + header `X-Requested-With: XMLHttpRequest`)

| Resource | List | Detail | Create | Update | Delete | Reorder |
|---|---|---|---|---|---|---|
| Projects | `GET /projects` | `GET /projects/:id` | `POST /projects` | `PUT /projects/:id` | `DELETE /projects/:id` | `POST /projects/reorder` |
| Profile | – | – | – | `PUT /profile` (upsert) | – | – |
| Skills | `GET /skills` | – | `POST /skills` | `PUT /skills/:id` | `DELETE /skills/:id` | `POST /skills/reorder` |
| Experiences | `GET /experiences` | – | `POST /experiences` | `PUT /experiences/:id` | `DELETE /experiences/:id` | – |
| Achievements | `GET /achievements` | – | `POST /achievements` | `PUT /achievements/:id` | `DELETE /achievements/:id` | `POST /achievements/reorder` |
| Testimonials | `GET /testimonials` | – | `POST /testimonials` | `PUT /testimonials/:id` | `DELETE /testimonials/:id` | `POST /testimonials/reorder` |
| Journal | `GET /journal` | `GET /journal/:id` (termasuk draft, untuk pratinjau) | `POST /journal` | `PUT /journal/:id` | `DELETE /journal/:id` | – |

Lainnya:
| Method | Path | Keterangan |
|---|---|---|
| PUT | `/api/admin/site-copy` | Ganti semua teks halaman `{ "texts": {...} }`; key yang tidak dikirim kembali ke bawaan |
| GET | `/api/admin/messages` | Inbox form kontak, terbaru dulu (maks 500) |
| GET | `/api/admin/messages/unread` | `{ "unread": n }` |
| PUT | `/api/admin/messages/:id/read` | `{ "read": true\|false }` |
| DELETE | `/api/admin/messages/:id` | Hapus pesan |
| GET | `/api/admin/errors` | Error browser & server, dikelompokkan per fingerprint |
| GET | `/api/admin/errors/unresolved` | `{ "unresolved": n }` |
| PUT | `/api/admin/errors/:id/resolved` | `{ "resolved": true\|false }` |
| DELETE | `/api/admin/errors/:id` | Hapus satu error |
| DELETE | `/api/admin/errors` | Hapus semua error yang sudah selesai |
| GET | `/api/admin/analytics/presence` | Siapa sedang di halaman mana |
| GET | `/api/admin/analytics/visitors` | Ringkasan semua pengunjung unik |
| GET | `/api/admin/analytics/visitors/:visitorHash` | Detail satu pengunjung (frekuensi halaman + log) |
| GET | `/api/admin/upload/signature` | Signature untuk upload langsung ke Cloudinary |

Format body reorder (sama untuk semua resource):
```json
{ "orders": [ { "id": 3, "sort_order": 1 }, { "id": 1, "sort_order": 2 } ] }
```

## 4.4 Request body (DTO)

Didefinisikan di [`internal/dto/requests.go`](../backend-portofolio/internal/dto/requests.go). `*` = wajib.

| DTO | Field |
|---|---|
| `CreateProjectReq` | slug\* (harus mengandung huruf/angka), title\* (tidak boleh kosong), summary\*, body, cover_url, repo_url, demo_url, role, status (`published`/`draft`, default `published`), is_featured, gallery `[]string`, tech_stack, start_date, end_date (RFC3339 atau `YYYY-MM-DD`; tanggal tak valid ditolak; akhir tidak boleh sebelum mulai). Teks dipotong per karakter (bukan byte) sesuai ukuran kolom |
| `UpdateProjectReq` | Semua field opsional (partial update; hanya field yang dikirim yang diubah), plus `sort_order` |
| `SkillReq` | group\*, name\* |
| `ExperienceReq` | type\*, title\*, entity_name\*, location, description, start_date\* (RFC3339), end_date (nullable, tidak boleh sebelum start_date), sort_order |
| `AchievementReq` | title\*, issuer\*, date\* (RFC3339 atau `YYYY-MM-DD`), description, credential_url, link_text |
| `ProfileReq` | full_name, headline, bio, photo_url, location, resume_url, skill_group_order (JSON string), socials `[{name,url,icon,active}]` |
| `TestimonialReq` | name\*, content\*, role, company, avatar_url, rating (1–5, default 5), is_visible (default true), sort_order |
| `ContactReq` | name\* (≤ 100 karakter, karakter kontrol & baris baru dibuang), email\* (alamat polos, tanpa nama tampilan), message\* (10–5000 karakter), website (honeypot, harus kosong) |
| `ClientErrorReq` | message, stack, path (dipotong ke 500 / 4000 / 300 karakter) |
| `LoginReq` | email\* (format email), password\* |

## 4.5 Model data (tabel)

Didefinisikan di [`internal/core/domain/`](../backend-portofolio/internal/core/domain/) dan dibuat otomatis oleh GORM AutoMigrate.

| Tabel | Field penting |
|---|---|
| `projects` | id, **slug (unique)**, title, summary, body (Markdown), cover_url, repo_url, demo_url, tech_stack (CSV), gallery_json (array JSON sebagai teks), role, **status** (`draft`/`published`), is_featured, view_count, sort_order, start_date, end_date, timestamps |
| `profiles` | id, full_name, headline, bio, photo_url, location, resume_url, skill_group_order (JSON array nama grup) |
| `social_links` | id, name, url, icon, active, profile_id |
| `skills` | id, group, name, sort_order, timestamps |
| `experiences` | id, type, title, entity_name, location, description, start_date, end_date (null = masih berlangsung), sort_order, timestamps |
| `achievements` | id, title, issuer, date, description, credential_url, link_text, sort_order, timestamps |
| `testimonials` | id, name, role, company, avatar_url, content, rating (default 5), is_visible (default true), sort_order, timestamps |
| `page_visits` | id, path, **visitor_hash (index)**, timestamp |
| `journal_entries` | id, **slug (unique)**, title, excerpt, kind, date, read_minutes, tags (JSON), body (blok JSON), published, timestamps |
| `site_copies` | satu baris: texts (JSON `key → teks`), updated_at |
| `contact_messages` | id, name, email, message, is_read, email_status (`pending`/`sent`/`failed`/`off`), created_at. Pesan lama yang sudah dibaca dipangkas di atas 2000 |
| `error_reports` | id, source (`client`/`server`), **fingerprint (unique)**, message, stack, path, user_agent, count, resolved, first_seen, last_seen. Disimpan maks 500 terbaru |

Urutan default list:
- Projects & Testimonials: `sort_order` (NULL di belakang) → `created_at DESC`
- Experiences: `sort_order` → `start_date DESC`
- Achievements: `sort_order` → `date DESC`
- Skills (publik): urutan grup dari profil → `sort_order`

## 4.6 Lapisan kode per fitur

Contoh alur untuk Project:

```
router.go
  └─ handler.ProjectHandler        (parse request, bentuk respons, cache baca)
       └─ ports.ProjectService     (interface)
            └─ services.projectService   (validasi, normalisasi slug, invalidasi cache, broadcast WS)
                 └─ ports.ProjectRepository (interface)
                      └─ repository.projectRepo  (query GORM)
```

Pola yang sama dipakai untuk Profile, Skill, Experience, Achievement, Testimonial, Journal, Site Copy, Contact (Inbox), Error Log, dan Analytics. Auth dan Upload hanya punya handler + service (tanpa repository). Notifikasi email lewat `ports.Mailer` ([`mailer.go`](../backend-portofolio/internal/core/services/mailer.go)): Resend (HTTPS) bila `RESEND_API_KEY` diisi, SMTP bila lengkap, selain itu nonaktif.
