# Planet 3D yang bisa diputar — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Planet yang disorot (hero, fly-through, halaman detail) dirender 3D dengan three.js dan bisa diputar lewat "klik lalu seret", sambil merapikan engine orbit.

**Architecture:** Engine 2D (`OrbitScene`) tetap mengatur koreografi dan setiap frame menghasilkan satu `Focus`. `PlanetStage` (three.js, kamera ortografis, kanvas seukuran planet) merender focus itu tepat di x/y/r yang sama; engine 2D melewati planet itu. Elemen yang harus tampil di atas planet (rover, fajar di tepi, silau) pindah ke kanvas 2D depan. Mode inspeksi = `InspectController` + `scrollLock`.

**Tech Stack:** React 19 + Vite + TypeScript, three@0.180 (sudah ada), Vitest + jsdom (baru, dev).

**Spec:** `docs/superpowers/specs/2026-11-27-orbit-3d-planet-design.md`

## Global Constraints

- Semua path relatif ke `frontend-portofolio/`. Kode ascend: `src/features/ascend/`.
- Perilaku scroll sinematik (stops, HOLD_MS 1600, IDLE_MS 180, kecepatan) tidak berubah.
- Pencahayaan 3D = model 2D di `realPlanets.ts#shade` (lambert `sst(-0.07,0.14,λ)·(0.3+0.7·max(0,λ))`, limb, awan 0.92, lampu kota, rim atmosfer), arah cahaya `DEFAULT_LIGHT` / cahaya matahari yang sama.
- Pose normal 3D = pose 2D: roll layar `info.roll`, kutub condong ke penonton `info.incl`, putaran `t·info.spin` dengan `t` yang sama dengan engine 2D.
- DPR kanvas 3D: maks 2, layar < 700px maks 1.5. Fallback ke 2D bila WebGL tidak ada, tekstur gagal, context lost, atau rata-rata < 45 fps selama 3 detik.
- Teks UI dalam bahasa Indonesia: "Klik untuk memutar", "Seret untuk memutar · Esc untuk keluar", label ✕ "Tutup mode putar".
- `prefers-reduced-motion`: putaran otomatis tetap (sama seperti 2D), tanpa inersia.
- Backend & kolom `world` di database tidak disentuh.

## Review Focus

1. WebGL tidak tersedia / context lost di tengah jalan → planet tetap tergambar (2D), tidak ada area kosong. (Task 5 test `PlanetStage reports unavailable without WebGL`; Task 7 cek manual dengan `?no3d=1`.)
2. Resize / rotasi HP saat mode inspeksi → kanvas mengikuti planet, kunci scroll tetap, posisi scroll tidak bergeser. (Task 6 test `lock keeps scroll position across resize`.)
3. Tombol back browser / pindah halaman saat inspeksi → kunci dilepas; halaman berikutnya bisa di-scroll. (Task 6 test `unlockAll releases every lock`; Task 7 destroy memanggil `unlockAll`.)
4. Scroll cepat melewati serah-terima hero → tidak pernah ada dua planet atau planet hilang. (Task 7: aturan crossfade hanya di 3D di atas 2D penuh; screenshot di h = 0.12, 0.16, 0.2.)
5. Tekstur 404 → disk fallback 2D, bukan bola hitam. (Task 5: `PlanetStage.ready(key)` false sampai semua tekstur body termuat.)

---

### Task 1: Vitest + katalog benda langit terpisah

**Files:**
- Create: `src/features/ascend/engine/bodies.ts`, `src/features/ascend/engine/bodies.test.ts`, `vitest.config.ts`
- Modify: `src/features/ascend/engine/realPlanets.ts` (impor katalog dari `bodies.ts`), `package.json` (script `test`, devDeps `vitest`, `jsdom`)

**Interfaces — Produces** (`bodies.ts`):
- `BODY_KEYS`, `BodyKey`, `bodyForIndex(i)`, `SUN_ORDER`, `BODY_COLOR`, `BODY_NAME`, `bodySize(k)`, `DEFAULT_LIGHT: V3`, `type V3 = readonly [number, number, number]`
- `interface BodyInfo` (= `Info` sekarang) dan `bodyInfo(key: BodyKey | "sun"): BodyInfo`
- `RING_IN = 1.24`, `RING_OUT = 2.27`
- `fillGaps(d: Uint8ClampedArray): void` (dipindah dari realPlanets)
- `realPlanets.ts` tetap mengekspor ulang nama yang sama agar import lama tidak pecah.

- [ ] Step 1: `npm i -D vitest jsdom`; `vitest.config.ts` dengan alias `@` → `src`, environment `jsdom`; script `"test": "vitest run"`.
- [ ] Step 2: test `bodies.test.ts`: `bodyForIndex(0) === "earth"`, `bodyForIndex(10) === "earth"`, `bodyForIndex(-1) === "pluto"`, `bodyInfo("saturn").ring === true`, `bodyInfo("sun").tex === "sun"`.
- [ ] Step 3: `npm test` → FAIL (modul belum ada).
- [ ] Step 4: pindahkan katalog; realPlanets mengimpor dari `bodies.ts`.
- [ ] Step 5: `npm test` PASS, `npm run build` PASS.
- [ ] Step 6: commit `refactor(ascend): extract celestial body catalog`.

### Task 2: Buang kode planet lama + pemilih Atlas

**Files — Delete:** `engine/classicPlanets.ts`, `engine/planetArt.ts`, `engine/atlasPlanets.ts`, `three/worlds.ts`, `three/worldRenderer.ts`, `components/WorldPicker.tsx`, `worldKeys.ts`, `public/planets/<world>.png` bila ada.
**Modify:** `features/projects/components/ProjectForm/SettingsSection.tsx` (hapus WorldPicker + prop `onWorldChange`), pemanggilnya (form state `world`), `useAscendData.ts` (hapus `world` dari `ProjectView`), `pages/ProjectDetail.tsx` (hapus `assignWorlds`), `engine/planets.ts` (komentar Atlas).

- [ ] Step 1: hapus & sesuaikan; `grep -rn "world\b\|Atlas\|WorldPicker\|worldKeys" src` hanya menyisakan field `world` di tipe `Project` API (tetap, backend masih mengirimnya).
- [ ] Step 2: `npm run build && npm run lint && npm test` PASS.
- [ ] Step 3: commit `refactor(ascend): remove unused planet styles and admin world picker`.

### Task 3: Pecah `orbitScene.ts` (perilaku tidak berubah)

**Files — Create** di `engine/scene/`:
- `layout.ts`: `layoutFor(keys)`, `sunLight(a)`, `mixLight(a,b,k)`, tipe `Layout`, `Pos`.
- `cinematicScroll.ts`: `class CinematicScroll` — state `ctl`, `engage/push/go/goTo(target, boost)/snapTarget/step(dt)/inZone(dir)`, `holdUntil`, konstanta HOLD_MS/IDLE_MS. Konstruktor menerima `{ stops(): number[]; zoneEnd(): number; seg(): number }`.
- `starfield.ts`: `class Starfield { draw(cx, W, H, t, sy, mx, my, opts:{after,dsc,dawn,warp,drift}) }`.
- `landing.ts`: `drawLanding(cx, W, H, t, mx, after, post, eF)`, `class Ground { draw(cx, W, H, t, mx, d) }`.
- `system.ts`: `systemPositions(...)` (hero + overview `Pos[]`) dan `drawSystem(...)` (lapisan belakang/tengah/depan).
- `flyThrough.ts`: `workPlanet(W,H,mx,my,loc) → {x,y,r,alpha}` + gambar preview berikutnya.
- `dive.ts`: `runDive(canvas, W, H, origin, key, t0, onDone)`.
**Modify:** `engine/orbitScene.ts` jadi orkestrator (target < 450 baris).

- [ ] Step 1: sebelum mengubah apa pun, ambil screenshot baseline (`/tmp/orbit3d/shot.mjs`, Brave headless, `?y=` di 0, 0.3VH, overview, project 1, project 3, landing) ke `/tmp/orbit3d/before`.
- [ ] Step 2: test `layout.test.ts`: `layoutFor(["earth","moon"])[1].moonOf === 0`; orbit Merkurius < orbit Pluto bila keduanya ada; `sunLight(0)` ber-norma 1.
- [ ] Step 3: pindahkan kode per modul.
- [ ] Step 4: `npm run build && npm run lint && npm test` PASS; screenshot `after` dibandingkan visual dengan `before` (bintang acak boleh beda, lainnya sama).
- [ ] Step 5: commit `refactor(ascend): split orbit scene into modules`.

### Task 4: Logika murni panggung 3D

**Files — Create** di `features/ascend/stage3d/`: `trackball.ts`, `stageRect.ts`, `fpsGuard.ts` + `*.test.ts`.

**Interfaces — Produces:**
- `type Quat = [x,y,z,w]`; `IDENTITY: Quat`; `quatMul(a,b)`; `dragRotation(dx, dy, radiusPx): Quat` (sumbu ⟂ arah seret di bidang layar, sudut = jarak/radius; layar y ke bawah → three y ke atas); `class Spin { q: Quat; drag(dx,dy,r); release(vx,vy) ; step(dt, opts:{inertia:boolean, rest:boolean}): void; atRest(): boolean }` — inersia meluruh `exp(-4·dt)`; `rest` mengayunkan `q` ke IDENTITY (slerp, ~0.45 s).
- `stageRect(f:{x,y,r}, extent:number, vw:number, vh:number): {left,top,width,height} | null` — kotak `x±r·extent` dipotong viewport, dibulatkan ke piksel; null bila kosong.
- `class FpsGuard { constructor(minFps=45, windowS=3); frame(dt): boolean /* true = terlalu lambat */ }` — mengabaikan dt > 0.25 (tab tak aktif).

- [ ] Step 1: tests: `dragRotation(0,0,100)` = IDENTITY; seret 100px kanan dengan r=100 → rotasi +1 rad di sumbu three Y; `Spin` setelah `step(…,{rest:true})` 1 detik → `atRest()`; `stageRect({x:50,y:50,r:100},1.2,200,200)` = `{left:0,top:0,width:170,height:170}`; `stageRect` di luar layar → null; `FpsGuard` 3 detik dt=1/30 → true, dt=1/60 → false, satu dt=1 diabaikan.
- [ ] Step 2: FAIL → implement → PASS.
- [ ] Step 3: commit `feat(ascend): 3D stage math (trackball, stage rect, fps guard)`.

### Task 5: Renderer planet 3D (`PlanetStage`)

**Files — Create** di `stage3d/`: `textures.ts`, `shaders.ts`, `planetObject.ts`, `PlanetStage.ts`, `PlanetStage.test.ts`.

**Interfaces — Produces:**
- `interface Focus { body: BodyKey; x: number; y: number; r: number; alpha: number; light: V3; t: number }` (x/y/r piksel CSS viewport, `light` ruang layar 2D: y ke bawah).
- `class PlanetStage { static create(canvas: HTMLCanvasElement): PlanetStage | null /* null tanpa WebGL */; preload(keys): Promise<void>; ready(key): boolean; render(f: Focus | null, q: Quat): boolean /* false = tidak menggambar → pemanggil pakai 2D */; get failed(): boolean /* context lost atau FpsGuard */; extent(key): number /* jangkauan cincin/bulan/atmosfer dalam r */; dispose() }`.
- Layout objek: `pose(q)` → `roll` (rotasi Z = −roll) → `tilt` (rotasi X = incl) → `spin` (rotasi Y = t·spin − π/2) → mesh planet. Cincin & bulan di dalam `tilt` (tidak ikut spin). Halo atmosfer = quad di belakang, tidak ikut pose.
- Shader planet: port langsung dari `shade()`; tekstur `NoColorSpace`, output tanpa konversi warna (sama dengan aritmetika byte 2D). Awan: offset u `−(spin·t·0.18 + t·0.002)/TAU`. Pluto: tekstur lewat kanvas + `fillGaps`.
- Shader cincin: alpha dari strip `saturn_ring.png` menurut ρ ∈ [RING_IN, RING_OUT]; bayangan planet: titik P di cincin, `b=dot(P−C,L)`, `c=|P−C|²−R²`, gelap ×0.25 bila `b<0 && b²>c` (dihitung di ruang dunia sehingga benar saat diputar).
- Kamera ortografis 1 unit = 1 px CSS; kanvas diposisikan dengan `stageRect(f, extent, innerWidth, innerHeight)`; `canvas.style.opacity = f.alpha`.

- [ ] Step 1: test (jsdom, tanpa WebGL): `PlanetStage.create(canvas)` → null.
- [ ] Step 2: implement.
- [ ] Step 3: cek visual: halaman dev `?stage3d=compare` (hanya `import.meta.env.DEV`) menggambar tiap body 2D kiri, 3D kanan; screenshot `/tmp/orbit3d/compare.png`; selisih warna/arah/kemiringan harus tak kasatmata pada pose normal.
- [ ] Step 4: build/lint/test PASS; commit `feat(ascend): three.js planet stage matching the 2D shading`.

### Task 6: Kunci scroll + mode inspeksi

**Files — Create** di `stage3d/`: `scrollLock.ts` (+test), `inspect.ts`, `inspect.css` (atau tambahan di `ascend.css`).

**Interfaces — Produces:**
- `lockScroll(): () => void` (bisa bertumpuk), `isScrollLocked(): boolean`, `unlockAll()`. Saat terkunci: listener capture `wheel`/`touchmove` → `preventDefault`; `keydown` tombol scroll (Space, PageUp/Down, Home, End, panah atas/bawah) → `preventDefault`; `scroll` → kembalikan ke posisi saat dikunci; `resize` → posisi tetap.
- `class InspectController { constructor(opts: { stage canvas: HTMLCanvasElement; hint: HTMLElement; close: HTMLButtonElement; spin: Spin; getFocus(): {x,y,r}|null; reduce: boolean; onChange(active:boolean): void }); enter(); exit(); get active(): boolean; destroy() }` — pointer drag (setPointerCapture, `touch-action:none`), panah = putar 0.15 rad, Esc/✕/pointerdown di luar lingkaran = exit (klik yang dipakai keluar ditelan), `popstate` = exit.
- OrbitScene `blocked()` memakai `isScrollLocked()` (flag `ascLocked` dihapus).

- [ ] Step 1: test `scrollLock.test.ts`: `lockScroll()` → `isScrollLocked()`; wheel yang di-dispatch → `defaultPrevented`; dua lock, satu dilepas → masih terkunci; `unlockAll()` → bebas; lock keeps scroll position across resize (scrollTo dipanggil dengan posisi awal).
- [ ] Step 2: FAIL → implement → PASS; commit `feat(ascend): scroll lock and planet inspect controller`.

### Task 7: Integrasi di halaman awal

**Modify:** `pages/Home.tsx` (kanvas `data-stage3d`, `data-front`, tombol `data-inspect` bundar di atas planet dengan aria-label "Putar planet {nama}", petunjuk `data-inspect-hint`, tombol ✕ `data-inspect-close`), `engine/orbitScene.ts`, `engine/scene/system.ts`, `engine/scene/flyThrough.ts`, `ascend.css`.

Aturan:
- Urutan DOM/lapisan: `#scene` (z0) → kanvas 3D (z0, setelahnya di DOM) → kanvas depan (z0) → konten. `#warp` tetap z41.
- Focus hero: Bumi (planet index 0) selama `h < 0.2`; untuk `0.12 ≤ h < 0.2` 2D menggambar planet penuh di bawah DAN 3D di atas dengan opacity `1 − sm(0.12,0.2,h)` (crossfade tanpa tembus pandang). Pose dipaksa kembali normal bila `h > 0.02`.
- Pindah ke kanvas depan: `drawDawnLimb`, `drawRover`, silau hero (`fg`).
- Focus fly-through: planet project aktif (x/y/r/alpha dari `flyThrough.ts`), cahaya `DEFAULT_LIGHT`. Preview berikutnya tetap 2D.
- Inspeksi boleh dimulai bila: (hero) `scrollY < 4` dan scroll tidak bergerak; (work) panel aktif `0.3 < loc < 0.65` dan scroll tidak bergerak. Tombol `data-inspect` hanya terlihat/fokusable saat boleh.
- `goIndex`, `next`, `jumpTo`, `dive`: bila inspeksi aktif → `exit()` lalu jalankan; `dive` menunggu `spin.atRest()` (maks 500 ms) agar serah-terima ke 2D di kanvas warp sama posenya, lalu focus 3D disembunyikan.
- `destroy()` memanggil `unlockAll()` dan `stage.dispose()`.
- Dev-only `?no3d=1` memaksa fallback 2D.

- [ ] Step 1: implement.
- [ ] Step 2: screenshot desktop 1440×900 & HP 390×844: hero, h=0.12/0.16/0.2, overview, project 1/3, mode inspeksi (setelah seret), landing; bandingkan dengan `before`.
- [ ] Step 3: uji interaksi otomatis (puppeteer): klik tombol inspeksi → `isScrollLocked` (wheel tidak mengubah scrollY) → seret → Esc → wheel kembali menggeser.
- [ ] Step 4: build/lint/test PASS; commit `feat(ascend): rotatable 3D planets on the home page`.

### Task 8: Halaman detail

**Files — Create:** `stage3d/Planet3D.tsx`. **Modify:** `pages/ProjectDetail.tsx`, `ascend.css`.

**Interfaces:** `<Planet3D body={BodyKey} className? />` — wrapper `div.dplanet` (mengambil alih ukuran `.dhead canvas`: 320px, HP 200px), kanvas 2D fallback + kanvas 3D, r = 0.275 × lebar, `DEFAULT_LIGHT`, tombol inspeksi yang sama (klik lalu seret, Esc/✕/klik luar), kunci scroll saat inspeksi.

- [ ] Step 1: implement; animasi masuk `.dpage.in .dhead` tetap berlaku pada wrapper.
- [ ] Step 2: screenshot detail desktop & HP; inspeksi + seret.
- [ ] Step 3: build/lint/test PASS; commit `feat(ascend): rotatable 3D planet on the project page`.

### Task 9: Verifikasi akhir

- [ ] `npm run build`, `npm run lint`, `npm test` PASS.
- [ ] Performa: Chrome DevTools-protocol CPU throttling 4× via puppeteer, ukur fps fly-through 2D (`?no3d=1`) vs 3D; 3D tidak boleh lebih rendah > 10%.
- [ ] Reduced motion (`emulateMediaFeatures`): planet tetap berputar pelan, tanpa inersia.
- [ ] Update memory `ascend-redesign` dengan arah 3D.
