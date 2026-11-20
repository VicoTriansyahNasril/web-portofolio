# 3. Fitur Panel Admin (CMS)

Panel admin ada di bawah `/admin`. Semua route kecuali `/admin/login` dibungkus [`PrivateRoute`](../frontend-portofolio/src/features/auth/components/PrivateRoute.tsx) dan memakai `AdminLayout` (header admin + konten + footer).

## Peta route admin

| Route | Halaman | Fungsi |
|---|---|---|
| `/admin/login` | [`LoginPage`](../frontend-portofolio/src/features/auth/routes/LoginPage.tsx) | Masuk ke panel admin |
| `/admin` | [`DashboardPage`](../frontend-portofolio/src/features/dashboard/routes/DashboardPage.tsx) | Ringkasan statistik |
| `/admin/projects` | [`AdminProjects`](../frontend-portofolio/src/pages/admin/AdminProjects.tsx) | Daftar & urutan proyek |
| `/admin/projects/new` | [`ProjectEdit mode="create"`](../frontend-portofolio/src/pages/admin/ProjectEdit.tsx) | Buat proyek baru |
| `/admin/projects/:id` | `ProjectEdit mode="edit"` | Edit proyek |
| `/admin/profile` | [`AdminProfile`](../frontend-portofolio/src/pages/admin/AdminProfile.tsx) | Profil, tautan sosial, urutan grup skill |
| `/admin/skills` | [`AdminSkills`](../frontend-portofolio/src/pages/admin/AdminSkills.tsx) | CRUD & urutan keahlian |
| `/admin/experiences` | [`AdminExperiences`](../frontend-portofolio/src/pages/admin/AdminExperiences.tsx) | CRUD pengalaman |
| `/admin/achievements` | [`AdminAchievements`](../frontend-portofolio/src/pages/admin/AdminAchievements.tsx) | CRUD & urutan pencapaian |
| `/admin/testimonials` | [`AdminTestimonials`](../frontend-portofolio/src/pages/admin/AdminTestimonials.tsx) | CRUD, visibilitas & urutan testimoni |
| `/admin/analytics` | [`AnalyticsPage`](../frontend-portofolio/src/features/analytics/routes/AnalyticsPage.tsx) | Analitik pengunjung |

Navigasi antar halaman ada di [`AdminHeader`](../frontend-portofolio/src/components/layout/admin/AdminHeader.tsx) (tombol menu aktif ditandai, plus tombol **Logout** dengan dialog konfirmasi).

---

## 3.1 Autentikasi

- **Satu akun admin** yang kredensialnya diambil dari variabel lingkungan `ADMIN_EMAIL` dan `ADMIN_PASSWORD` (tidak ada tabel user).
- Form login ([`LoginForm.tsx`](../frontend-portofolio/src/features/auth/components/LoginForm.tsx)) → `POST /api/auth/login`.
- Jika benar, backend membuat **JWT HS256 berlaku 24 jam** dan menyimpannya di cookie **HttpOnly** `admin-token`.
- Frontend menandai status login di `localStorage` (`admin-token = "active"`) hanya untuk keperluan `PrivateRoute`. Token asli tidak bisa dibaca JavaScript.
- Jika request API mendapat **401/403**, interceptor Axios ([`lib/axios.ts`](../frontend-portofolio/src/lib/axios.ts)) otomatis mengarahkan ke `/admin/login`.
- Endpoint login dibatasi **5 request/menit per IP**.

## 3.2 Dashboard

- Kartu statistik ([`StatCard`](../frontend-portofolio/src/features/dashboard/components/StatCard.tsx)): **Total Projects**, **Total Skills**, **Achievements**.
- Pesan sambutan "Welcome back to your admin panel."

## 3.3 Manajemen Proyek

### Daftar proyek
- Menampilkan semua proyek (termasuk **draft**) dari `GET /api/admin/projects`.
- **Drag-and-drop** untuk mengubah urutan tampil ([`SortableList`](../frontend-portofolio/src/components/ui/SortableList.tsx), dnd-kit) → `POST /api/admin/projects/reorder`.
- Badge **Featured**, tombol edit, dan hapus (dengan dialog konfirmasi SweetAlert2).

### Form proyek ([`ProjectForm`](../frontend-portofolio/src/features/projects/components/ProjectForm/index.tsx), hook [`useProjectForm`](../frontend-portofolio/src/features/projects/hooks/useProjectForm.ts))
Dibagi menjadi 3 bagian:

| Bagian | Field |
|---|---|
| **Basic Info** ([`BasicInfoSection`](../frontend-portofolio/src/features/projects/components/ProjectForm/BasicInfoSection.tsx)) | Title\*, Slug\*, Role, Start Date, End Date, Summary\*, Tech Stack (dipisah koma), Demo URL, Repo URL |
| **Media** ([`MediaSection`](../frontend-portofolio/src/features/projects/components/ProjectForm/MediaSection.tsx)) | Cover image (crop rasio 16:9) dan Gallery (multi-upload, bisa diurutkan & dihapus via [`GalleryManager`](../frontend-portofolio/src/components/ui/GalleryManager.tsx)) |
| **Settings** ([`SettingsSection`](../frontend-portofolio/src/features/projects/components/ProjectForm/SettingsSection.tsx)) | Toggle **Featured Project**, status **Draft / Published** |

Perilaku penting:
- **Slug otomatis** dibuat dari judul ([`utils/slugify.ts`](../frontend-portofolio/src/utils/slugify.ts)) dan divalidasi. Backend juga menormalisasi slug (huruf kecil, karakter non-alfanumerik → `-`) dan membatasi panjang field.
- Proyek baru default berstatus **draft** di form; hanya **published** yang tampil di situs publik.
- Proyek baru otomatis ditaruh di urutan paling akhir (`max(sort_order) + 1`).
- Body/deskripsi panjang ditulis dalam **Markdown**.

## 3.4 Manajemen Profil

File: [`ProfileForm`](../frontend-portofolio/src/features/profile/components/ProfileForm/index.tsx) → `PUT /api/admin/profile` (upsert, hanya ada **satu** profil).

- **Data diri**: Full Name, Headline, Location, Bio.
- **Media**: upload **foto profil** dan **Resume/CV** ([`UploadButton`](../frontend-portofolio/src/components/ui/UploadButton.tsx)) ke Cloudinary.
- **Tautan sosial** ([`SocialLinksManager`](../frontend-portofolio/src/features/profile/components/SocialLinksManager.tsx)): tambah/hapus link dengan nama, URL, ikon, dan toggle **active**. Saat disimpan, seluruh link lama diganti dengan daftar baru. GitHub & LinkedIn yang aktif juga muncul di hero dan footer.
- **Urutan grup keahlian** ([`SkillGroupOrderManager`](../frontend-portofolio/src/features/profile/components/SkillGroupOrderManager.tsx)): drag-and-drop urutan kategori skill (misal Frontend, Backend, Tools). Disimpan sebagai JSON di `skill_group_order` dan dipakai backend & frontend untuk mengurutkan skill.

## 3.5 Manajemen Keahlian (Skills)

- Field: **Group** (kategori) dan **Name** ([`SkillFormModal`](../frontend-portofolio/src/features/skills/components/SkillFormModal.tsx)).
- Tambah, edit, hapus (dengan konfirmasi).
- **Drag-and-drop** urutan skill → `POST /api/admin/skills/reorder`.
- Perubahan skill juga meng-invalidasi cache profil, karena urutan grup ada di profil.

## 3.6 Manajemen Pengalaman (Experiences)

Form: [`ExperienceFormModal`](../frontend-portofolio/src/features/experiences/components/ExperienceFormModal.tsx)

- **Type**: Pekerjaan Penuh Waktu, Magang, Organisasi, Pendidikan (menentukan ikon & warna di timeline).
- **Title**, **Company/Org**, **Location**, **Description**.
- **Start Date** (bulan + tahun) dan **End Date** (bulan + tahun; kosongkan bila masih berlangsung → tampil "Present").
- Tambah, edit, hapus. Urutan publik: `sort_order`, lalu tanggal mulai terbaru.

## 3.7 Manajemen Pencapaian (Achievements)

Form: [`AchievementFormModal`](../frontend-portofolio/src/features/achievements/components/AchievementFormModal.tsx)

- Field: **Title\***, **Issuer\***, **Date\***, Description, **Credential URL**, **Link Text** (teks tombol, misal "View Certificate").
- Tambah (otomatis di urutan terakhir), edit, hapus, **drag-and-drop** urutan.

## 3.8 Manajemen Testimoni

Form: [`TestimonialFormModal`](../frontend-portofolio/src/features/testimonials/components/TestimonialFormModal.tsx)

- Field: **Name\***, Role, Company, Avatar URL, **Content / Review\***, **Rating** (bintang 1–5, default 5), toggle **Visible to Public**.
- Tambah, edit, hapus, **drag-and-drop** urutan.
- Testimoni yang disembunyikan tetap tersimpan, hanya tidak tampil di situs publik.

## 3.9 Analitik Pengunjung

- **Daftar pengunjung** (`GET /api/admin/analytics/visitors`) ditampilkan dalam **MUI DataGrid**: nomor pengunjung (urutan kedatangan pertama), kunjungan pertama, kunjungan terakhir, total page view. Diurutkan dari aktivitas terbaru.
- Klik baris → [`VisitorDetailModal`](../frontend-portofolio/src/features/analytics/components/VisitorDetailModal.tsx) (`GET /api/admin/analytics/visitors/:hash`): **Total Visits**, **Most Visited** page, First/Last Visit, dan **Visit Log** (path + waktu).
- Data analitik di halaman admin ikut **ter-update live** setiap ada kunjungan baru (event WebSocket).
- Pengunjung diidentifikasi dengan hash anonim, bukan IP mentah. Lihat [05 – Analitik](05-fitur-lintas-sistem.md#53-analitik-pengunjung).

## 3.10 Komponen pendukung admin

| Komponen | Fungsi |
|---|---|
| [`DropzoneUpload`](../frontend-portofolio/src/components/ui/DropzoneUpload.tsx) | Area drag-and-drop file; default hanya gambar (png/jpg/jpeg/webp/gif), maks **5 MB** |
| [`ImageCropper`](../frontend-portofolio/src/components/ui/ImageCropper.tsx) | Crop gambar sebelum upload dengan preset rasio **Free, 16:9, 4:3, 1:1** |
| [`GalleryManager`](../frontend-portofolio/src/components/ui/GalleryManager.tsx) | Grid galeri yang dapat diurutkan (dnd-kit, termasuk keyboard) |
| [`SortableList`](../frontend-portofolio/src/components/ui/SortableList.tsx) | List generik drag-and-drop untuk reorder |
| [`utils/confirm.ts`](../frontend-portofolio/src/utils/confirm.ts) | Dialog konfirmasi/alert SweetAlert2 yang mengikuti tema gelap/terang |


## Planet di situs publik (pemilih dunia)

Di form project (bagian **Settings**) ada pemilih **Planet di situs publik**: tujuh kartu dengan preview 3D hidup — *Otomatis* (ditebak dari judul/ringkasan/stack, saran ditampilkan) atau salah satu dari enam dunia: Pohon emas, Galaksi suara, Kota neon, Giroskop waktu, Pabrik perunggu, Kristal data. Pilihan disimpan di kolom `projects.world` (string, kosong = otomatis) lewat `POST/PUT /api/admin/projects`, dan dipakai situs publik untuk menggambar planet project tersebut ([`worldKeys.ts`](../frontend-portofolio/src/features/ascend/worldKeys.ts), [`WorldPicker.tsx`](../frontend-portofolio/src/features/ascend/components/WorldPicker.tsx)).
