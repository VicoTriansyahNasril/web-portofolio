# Planet 3D yang bisa diputar (tema orbit "Ascend")

Tanggal: 2026-11-27 · Branch: `feat/orbit-3d` (dari `wip/ascend-redesign`) · Worktree: `web-portofolio-ascend`

## Maksud dan alasan

Planet di halaman publik sekarang digambar di kanvas 2D: tekstur asli diproyeksikan per piksel ke bola
(`engine/realPlanets.ts`). Hasilnya terlihat 3D, tapi pengunjung tidak bisa berinteraksi dengannya. Pemilik
ingin **planet satuan yang sedang disorot** menjadi 3D sungguhan yang bisa **diklik lalu digeser untuk
diputar**, supaya pengunjung bisa melihat bentuk aslinya dari segala sisi. Pemilik juga ingin kode engine
orbit **lebih rapi**.

## Tujuan

1. Planet yang disorot dirender 3D (three.js / WebGL) dan bisa diputar bebas oleh pengunjung di:
   - **Hero** halaman awal (Bumi + rover),
   - **Fly-through project** (planet besar di samping panel project),
   - **Halaman detail project** (`pages/ProjectDetail.tsx`).
2. Di hero, **rover dan traveller selalu tetap di atas** (posisi layar sama) sementara Bumi berputar di
   bawahnya. Pemandangan fajar (`drawDawn` / `drawDawnLimb`) juga tetap.
3. Kualitas tampilan tidak boleh turun dari versi 2D: tekstur asli, awan Bumi bergerak terpisah, lampu kota
   di sisi malam, atmosfer di tepi, cincin Saturnus bertekstur dengan bayangan planet, cahaya dari arah yang
   sama dengan versi 2D.
4. Engine orbit dirapikan: `engine/orbitScene.ts` (~1.190 baris) dipecah menjadi modul dengan tanggung jawab
   jelas, dan kode planet lama yang tidak dipakai dihapus.

## Bukan tujuan

- Overview tata surya **tidak** bisa diputar; tetap 2D seperti sekarang (klik planet → terbang ke planet itu).
- Intro overlay (`components/Intro.tsx`), animasi pendaratan, dan preview kecil planet berikutnya di
  fly-through tetap 2D.
- Rover sebagai model `.glb` — tetap gambar 2D yang sekarang (bisa jadi pekerjaan lanjutan).
- Fitur jurnal — project terpisah, dikerjakan setelah ini.

## Anti-tujuan (gagal walau "jalan")

- Scroll di HP jadi macet / tidak bisa lanjut ke project berikutnya karena geser tertangkap sebagai putar.
- Terlihat "loncatan" (pop) saat pergantian planet 2D ↔ 3D.
- Planet 3D terlihat lebih murahan dari versi 2D (tanpa atmosfer / lampu kota / bayangan cincin), atau
  bergaya "AI slop" (glow neon, gradien berlebihan).
- Halaman jadi berat di HP (FPS turun jelas dibanding sekarang).

## Batasan

- Frontend: React + Vite + TypeScript, `three@^0.180.0` sudah terpasang. Tidak ada test runner saat ini.
- Tekstur sudah ada di `public/planets/real/` (Solar System Scope CC BY 4.0 + NASA, lihat `CREDITS.txt`).
- Koreografi scroll yang sudah disetujui (hero → overview → fly-through → pendaratan, kecepatan scroll
  dibatasi, jeda di overview) tidak boleh berubah perilakunya.
- `prefers-reduced-motion` harus dihormati, dan harus ada fallback ke gambar 2D bila WebGL tidak tersedia.

## Pendekatan yang dipertimbangkan

| | Pendekatan | Trade-off | Keputusan |
|---|---|---|---|
| A | Tulis ulang seluruh halaman awal jadi satu scene three.js, rover jadi `.glb` | Paling konsisten, tapi terbesar dan paling berisiko; semua koreografi harus disetel ulang padahal tata surya tidak perlu diputar | Tidak |
| **B** | **Hybrid: 2D tetap untuk koreografi; satu "panggung planet 3D" yang bisa dipakai ulang merender planet yang disorot tepat di posisi/ukuran yang dihitung engine 2D** | Persis sesuai kebutuhan, risiko kecil, tekstur dipakai ulang; konsekuensinya dua teknologi gambar hidup berdampingan → butuh batas modul yang jelas | **Dipilih pemilik** |
| C | Popup viewer 3D terpisah saat planet diklik | Paling cepat, tapi terasa terpisah dan rover di hero tidak bisa ikut | Tidak |

## Desain (yang sudah diputuskan)

### Lapisan gambar di halaman awal

Dari bawah ke atas:

1. **Kanvas 2D belakang** (yang ada sekarang): bintang, fajar (`drawDawn`), matahari, orbit, planet lain,
   preview planet berikutnya.
2. **Kanvas 3D** (baru, transparan, `position: fixed`, seukuran area planet dan mengikuti focus — lihat
   Performa, `pointer-events: none` kecuali saat mode inspeksi): hanya planet yang sedang disorot.
3. **Kanvas 2D depan** (baru, seukuran area planet + rover): yang harus tampil di atas planet — `drawDawnLimb`, rover + traveller, cahaya
   silau hero, sisi depan probe.
4. DOM (teks hero, panel project, navigasi) seperti sekarang.

### Kontrak engine 2D → panggung 3D

Setiap frame, engine 2D menghasilkan satu nilai **focus** (atau `null`):
`{ body: BodyKey, x, y, r, alpha, light, context: "hero" | "work" }` — posisi/ukuran yang sekarang dipakai
untuk `drawPlanet`. Bila focus ada dan panggung 3D siap (tekstur termuat, WebGL ada), engine 2D **tidak**
menggambar planet itu dan panggung 3D merendernya di x/y/r yang sama. Bila tidak siap, 2D menggambar seperti
biasa (fallback).

- **Hero:** focus = Bumi selama hero masih besar. Saat menarik mundur ke overview, terjadi serah-terima ke 2D
  dengan crossfade singkat setelah rover sudah pudar (rover pudar di sekitar h 0.02–0.25), supaya urutan
  kedalaman overview (matahari/planet di depan Bumi) tetap benar. Rotasi Bumi 3D harus kembali sejajar
  dengan rotasi 2D sebelum serah-terima, supaya tidak ada loncatan.
- **Fly-through:** focus = planet project aktif, termasuk saat masuk/keluar (alpha mengikuti engine).

### Rendering planet 3D

- Bola bertekstur peta permukaan asli; arah cahaya sama dengan versi 2D (`DEFAULT_LIGHT` / cahaya dari
  matahari).
- Bumi: lapisan awan terpisah yang bergerak sendiri, lampu kota (`earth_night.jpg`) hanya di sisi malam,
  atmosfer tipis di tepi.
- Saturnus: cincin bertekstur (`saturn_ring.png`) dengan bayangan planet di cincin.
- Planet berputar sendiri pelan (seperti sekarang) bila tidak sedang dipegang.
- Satu renderer WebGL per halaman; pixel ratio dibatasi (maks 2); render berhenti saat tidak ada focus;
  semua resource di-dispose saat unmount.
- Performa *(keputusan pembuat desain)*: kanvas 3D dan kanvas 2D depan **seukuran area planet** (bukan
  layar penuh), dipindah mengikuti focus, agar biaya piksel kecil di HP. Di layar kecil pixel ratio
  dibatasi 1.5 dan tekstur resolusi lebih rendah. Bila rata-rata frame di bawah ~45 fps selama beberapa
  detik, otomatis kembali ke gambar 2D. Acuan: tidak lebih patah dibanding versi 2D sekarang di HP yang
  sama (dicek dengan profil CPU 4× lebih lambat di DevTools + HP pemilik).

### Mode inspeksi ("klik lalu geser")

- Klik/tap pada planet yang disorot (hit-test lingkaran x/y/r) **hanya** saat: hero dalam keadaan diam di
  atas, atau panel project sedang tampil penuh di fly-through.
- Masuk mode inspeksi: scroll **dikunci sungguhan** — wheel, touch, tombol scroll keyboard, dan scrollbar
  tidak menggeser halaman, posisi scroll dipertahankan. *Catatan:* flag `document.body.dataset.ascLocked`
  yang ada sekarang tidak pernah di-set dan justru membuat kontrol scroll melepas ke scroll native, jadi
  perlu modul kunci baru. Kursor jadi tangan, tampil petunjuk kecil "Seret untuk memutar · Esc untuk
  keluar" + tombol ✕.
- Seret = putar ke segala arah (trackball), dengan inersia yang melambat setelah dilepas.
- Keluar: tombol ✕, Esc, atau klik/tap di luar planet. *(Keputusan pembuat desain)* Setelah keluar, planet
  **kembali halus ke pose normalnya** (utara di atas, kemiringan dan sudut putar yang sama dengan versi
  2D), lalu lanjut berputar otomatis. Satu jalur kembali ini dipakai di semua tempat, sehingga serah-terima
  ke 2D (hero → overview, dive) tidak pernah loncat.
- Navigasi saat inspeksi *(keputusan pembuat desain)*: link nav/section (`goIndex`), tombol "go" panel
  project (`scene.dive`), dan tombol back browser **keluar dari inspeksi dulu** (pose kembali normal,
  kunci dilepas), **lalu** menjalankan aksinya.
- Hero: Bumi berputar di bawah; rover, traveller, dan fajar tetap di tempat.
- Aksesibilitas: planet bisa difokus dengan keyboard (Enter = masuk inspeksi), tombol panah memutar.
- Reduced motion *(keputusan pembuat desain)*: tanpa inersia; putaran otomatis **sama seperti versi 2D**
  sekarang (2D tetap berputar di reduced motion), supaya serah-terima tidak berbeda.
- Sebelum mode inspeksi, petunjuk kecil saat hover/fokus: "Klik untuk memutar".

### Dive (membuka project) *(keputusan pembuat desain)*

Animasi dive tetap 2D (kanvas warp yang ada). Saat dive dimulai dari planet yang sedang dirender 3D, pose 3D
sudah normal (lihat aturan keluar inspeksi), lalu planet diserahkan ke 2D di frame pertama dive dengan
posisi/rotasi yang sama.

### Bulan kecil Jupiter & Saturnus *(keputusan pembuat desain)*

Tetap ada di 3D (bola kecil mengorbit). Saat planet diputar, bulan ikut berputar bersama sistemnya.

### Halaman detail project

Komponen React yang sama (`<Planet3D body interactive />`) menggantikan kanvas 2D 640×640 yang sekarang,
dengan mode inspeksi yang sama (klik dulu, lalu seret) agar perilakunya konsisten dan tidak menghalangi
scroll di HP.

### Kerapian kode

- Modul baru `features/ascend/stage3d/` berisi: pembuatan planet 3D (material, awan, atmosfer, cincin),
  panggung (renderer, kamera, render loop, posisi dari focus), kontrol putar (trackball + inersia, logika
  murni yang bisa diuji), dan komponen React `Planet3D`.
- `engine/orbitScene.ts` dipecah per tanggung jawab: kontrol scroll sinematik, scene hero, overview,
  fly-through, pendaratan, dan perakitan lapisan. Perilaku tidak berubah.
- Hapus kode planet yang tidak diimpor di mana pun: `engine/classicPlanets.ts`, `engine/planetArt.ts`,
  `three/worlds.ts`, `three/worldRenderer.ts`.
- **Hapus pemilih planet Atlas di admin** (diputuskan pemilik): `components/WorldPicker.tsx`,
  `engine/atlasPlanets.ts`, `worldKeys.ts`, pemakaian `WorldPicker` di
  `features/projects/components/ProjectForm/SettingsSection.tsx` beserta state/handler `world` di form
  project, field `world` di `ProjectView` (`useAscendData.ts`, `ProjectDetail.tsx`), dan gambar
  `public/planets/<world>.png` bila ada. Kolom `world` di database/backend **dibiarkan** (tidak dihapus,
  data tetap aman), hanya tidak dipakai frontend lagi.

## Diserahkan ke pembangun

- Teknik shader persisnya (atmosfer, lampu kota, bayangan cincin), selama hasilnya setara versi 2D.
- Pembagian file persis untuk pemecahan `orbitScene.ts`.
- Kurva crossfade dan inersia, selama tidak ada loncatan yang terlihat.

## Verifikasi

- `npm run build` (tsc + vite) dan `npm run lint` bersih.
- Logika murni (trackball, hit-test, perhitungan focus) diuji unit — perlu menambah Vitest.
- Cek visual dengan screenshot otomatis (puppeteer-core + Brave, seperti cek visual sebelumnya) untuk hero,
  overview, tiap project di fly-through, mode inspeksi, dan halaman detail, di ukuran desktop dan HP;
  dibandingkan dengan versi 2D.
- Cek manual di HP: scroll fly-through tetap lancar, tap planet → putar → keluar.
