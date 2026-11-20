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
| Recovery & Logger | Gin bawaan | Tangkap panic, log request |
| `SecurityHeaders` | [`security.go`](../backend-portofolio/internal/middleware/security.go) | HSTS, CSP, X-Frame-Options DENY, nosniff, dll |
| `CORSMiddleware` | [`cors.go`](../backend-portofolio/internal/middleware/cors.go) | Whitelist origin dari `CORS_ORIGINS`, kredensial diizinkan |
| `GlobalLimit` | [`ratelimit.go`](../backend-portofolio/internal/middleware/ratelimit.go) | 100 request/menit per IP |
| Gzip | gin-contrib | Kompresi respons |

Middleware khusus: `CacheControl` (grup publik), `LoginLimit` (5/menit, login), `JWTAuth` + `CSRFProtection` (grup admin). Lihat [06-keamanan.md](06-keamanan.md).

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
| GET | `/api/analytics/stats` | `{ total_visitors, total_page_views }` | tidak di-cache |
| POST | `/api/track` | Catat kunjungan `{ "path": "/..." }` | – |
| POST | `/api/contact` | Kirim email `{ name, email, message }` | – |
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

Lainnya:
| Method | Path | Keterangan |
|---|---|---|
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
| `CreateProjectReq` | slug\*, title\*, summary\*, body, cover_url, repo_url, demo_url, role, status, is_featured, gallery `[]string`, tech_stack, start_date, end_date |
| `UpdateProjectReq` | Semua field opsional (partial update; hanya field yang dikirim yang diubah), plus `sort_order` |
| `SkillReq` | group\*, name\* |
| `ExperienceReq` | type\*, title\*, entity_name\*, location, description, start_date\* (RFC3339), end_date (nullable), sort_order |
| `AchievementReq` | title\*, issuer\*, date\* (RFC3339 atau `YYYY-MM-DD`), description, credential_url, link_text |
| `ProfileReq` | full_name, headline, bio, photo_url, location, resume_url, skill_group_order (JSON string), socials `[{name,url,icon,active}]` |
| `TestimonialReq` | name\*, content\*, role, company, avatar_url, rating (default 5), is_visible (default true), sort_order |
| `ContactReq` | name\*, email\* (format email), message\* |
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

Pola yang sama dipakai untuk Profile, Skill, Experience, Achievement, Testimonial, dan Analytics. Auth, Upload, dan Contact hanya punya handler + service (tanpa repository).
