package db

import (
	"log"
	"time"

	"backend-portofolio/internal/core/domain"

	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

// SeedJournal inserts the initial Captain's Log entries when journal_entries
// is empty. It is idempotent (count check + ON CONFLICT (slug) DO NOTHING) and
// never fails startup: errors are only logged.
func SeedJournal(db *gorm.DB) {
	var count int64
	if err := db.Model(&domain.JournalEntry{}).Count(&count).Error; err != nil {
		log.Printf("⚠️ Journal seed skipped: count failed: %v", err)
		return
	}
	if count > 0 {
		return
	}

	entries := journalSeedEntries()
	if err := db.Clauses(clause.OnConflict{
		Columns:   []clause.Column{{Name: "slug"}},
		DoNothing: true,
	}).Create(&entries).Error; err != nil {
		log.Printf("⚠️ Journal seed failed: %v", err)
		return
	}
	log.Printf("✅ Seeded %d journal entries", len(entries))
}

func seedDate(s string) time.Time {
	t, err := time.Parse("2006-01-02", s)
	if err != nil {
		panic("invalid seed date " + s) // programmer error in static data
	}
	return t
}

// journalSeedEntries is ported from
// frontend-portofolio/src/features/ascend/journal/dummyJournal.ts.
// Ordered oldest first so generated ids match the dummy ids (1..6).
func journalSeedEntries() []domain.JournalEntry {
	now := time.Now()
	entries := []domain.JournalEntry{
		{
			Slug:        "menulis-lagi",
			Title:       "Kenapa saya mulai menulis lagi",
			Excerpt:     "Kode menjelaskan apa. Jurnal ini untuk menjelaskan kenapa — keputusan, jalan buntu, dan hal kecil yang membuat sebuah aplikasi terasa hidup.",
			Kind:        domain.JournalKindCatatan,
			Date:        seedDate("2026-09-28"),
			ReadMinutes: 2,
			Tags:        []string{"meta"},
			Body: []domain.JournalBlock{
				{T: "p", Text: "Setiap planet di situs ini adalah aplikasi yang saya bangun. Tapi planet hanya menunjukkan hasil akhir — bukan perjalanan untuk sampai ke sana."},
				{T: "p", Text: "Log ini tempat untuk perjalanan itu: keputusan yang sulit, ide yang gagal, dan pelajaran yang ingin saya ingat."},
			},
		},
		{
			Slug:        "go-websocket-tanpa-drama",
			Title:       "WebSocket di Go tanpa drama",
			Excerpt:     "Pola hub sederhana, ping/pong yang benar, dan kenapa reconnect di sisi klien harus punya jitter.",
			Kind:        domain.JournalKindPelajaran,
			Date:        seedDate("2026-10-14"),
			ReadMinutes: 7,
			Tags:        []string{"go", "websocket", "backend"},
			Body: []domain.JournalBlock{
				{T: "p", Text: "Penghitung pengunjung live di footer terlihat sepele, tapi di baliknya ada satu hub WebSocket yang harus tahan banting."},
				{T: "h", Text: "Satu hub, satu goroutine"},
				{T: "code", Lang: "go", Text: "for {\n  select {\n  case c := <-h.register:\n    h.clients[c] = true\n  case c := <-h.unregister:\n    delete(h.clients, c)\n  }\n}"},
				{T: "h", Text: "Reconnect dengan jitter"},
				{T: "p", Text: "Saat server restart, semua klien mencoba tersambung di detik yang sama. Backoff eksponensial plus sedikit acak membuat beban tersebar."},
			},
		},
		{
			Slug:        "rilis-panel-admin-v2",
			Title:       "Panel admin v2: drag-and-drop urutan project",
			Excerpt:     "Urutan project kini menentukan planet mana yang muncul lebih dulu. Ditambah pratinjau langsung sebelum menyimpan.",
			Kind:        domain.JournalKindRilis,
			Date:        seedDate("2026-10-30"),
			ReadMinutes: 3,
			Tags:        []string{"admin", "react"},
			Body: []domain.JournalBlock{
				{T: "h", Text: "Yang baru"},
				{T: "list", Items: []string{
					"Urutkan project dengan drag-and-drop",
					"Project pertama selalu menjadi bumi di hero",
					"Pratinjau langsung sebelum menyimpan",
				}},
				{T: "p", Text: "Urutan disimpan sebagai sort_order di database, jadi situs publik langsung mengikuti tanpa deploy ulang."},
			},
		},
		{
			Slug:        "rover-di-tepi-bumi",
			Title:       "Rover kecil di tepi bumi",
			Excerpt:     "Bagaimana satu panel dari video referensi berubah menjadi adegan hero: rover, penjelajah di atap, dan siklus malam ke fajar 34 detik.",
			Kind:        domain.JournalKindCatatan,
			Date:        seedDate("2026-11-12"),
			ReadMinutes: 4,
			Tags:        []string{"animasi", "hero"},
			Body: []domain.JournalBlock{
				{T: "p", Text: "Satu adegan dari video referensi terus teringat: sebuah van kecil di bawah langit penuh bintang, seseorang duduk di atapnya. Tenang, sedikit sepi, tapi hangat."},
				{T: "p", Text: "Di situs ini adegan itu menjadi rover yang parkir di tepi bumi. Lampu jendelanya menyala, dan setiap 34 detik malam perlahan berganti fajar."},
				{T: "quote", Text: "Detail kecil yang tidak diminta siapa pun sering jadi hal yang paling diingat."},
			},
		},
		{
			Slug:        "tata-surya-yang-realistis",
			Title:       "Dari planet ilustrasi ke tata surya yang realistis",
			Excerpt:     "Lima gaya planet ditolak sebelum akhirnya memilih tekstur nyata. Yang saya pelajari: tunjukkan perbandingan visual, jangan deskripsi.",
			Kind:        domain.JournalKindPelajaran,
			Date:        seedDate("2026-11-18"),
			ReadMinutes: 6,
			Tags:        []string{"desain", "proses"},
			Body: []domain.JournalBlock{
				{T: "p", Text: "Neon, ilustrasi datar, gaya engraving, sampai realistis setengah hati — semuanya dicoba. Setiap gaya terdengar bagus saat dideskripsikan, dan hampir semuanya terasa salah saat dilihat."},
				{T: "h", Text: "Lembar perbandingan"},
				{T: "p", Text: "Yang akhirnya berhasil adalah satu gambar berisi tiga arah yang berbeda jauh, dirender berdampingan. Keputusan yang tadinya berhari-hari selesai dalam satu menit."},
				{T: "list", Items: []string{
					"Tunjukkan, jangan jelaskan",
					"Buat pilihan yang benar-benar berbeda, bukan variasi kecil",
					"Render di konteks aslinya, bukan di kanvas kosong",
				}},
			},
		},
		{
			Slug:        "planet-3d-yang-bisa-diputar",
			Title:       "Membuat planet 3D yang bisa diputar tanpa merusak scroll",
			Excerpt:     "Kanvas 2D tetap mengatur koreografi, three.js hanya merender satu planet yang disorot. Catatan tentang trackball, inersia, dan kenapa scroll-lock itu lebih sulit dari kelihatannya.",
			Kind:        domain.JournalKindBehindTheBuild,
			Date:        seedDate("2026-11-27"),
			ReadMinutes: 8,
			Tags:        []string{"three.js", "canvas", "ux"},
			Body: []domain.JournalBlock{
				{T: "p", Text: "Permintaannya sederhana: planet yang sedang disorot harus bisa diklik lalu digeser. Masalahnya, seluruh situs ini digambar di kanvas 2D, dan koreografi scroll-nya sudah rumit."},
				{T: "h", Text: "Dua teknologi, satu panggung"},
				{T: "p", Text: "Daripada memindahkan semuanya ke 3D, saya membiarkan kanvas 2D tetap menghitung posisi dan ukuran. Panggung three.js hanya membaca angka itu dan merender satu bola di titik yang sama."},
				{T: "code", Lang: "ts", Text: "stage.focus({ x, y, r, key: \"earth\" });\n// 2D tetap pemilik koreografi, 3D hanya menumpang"},
				{T: "h", Text: "Scroll-lock"},
				{T: "p", Text: "Saat pengguna menyeret planet, halaman tidak boleh ikut ter-scroll — terutama di layar sentuh. Ternyata yang penting bukan mengunci scroll, tapi memutuskan kapan sebuah gestur adalah 'putar' dan kapan 'scroll'."},
				{T: "list", Items: []string{
					"Gerak horizontal dominan → putar planet",
					"Gerak vertikal dominan di awal → biarkan scroll",
					"Lepas jari → inersia pelan, lalu kembali ke rotasi alami",
				}},
				{T: "quote", Text: "Interaksi yang terasa alami biasanya adalah keputusan kecil yang dibuat dalam 80 milidetik pertama."},
			},
		},
	}
	for i := range entries {
		entries[i].Published = true
		entries[i].CreatedAt = now
		entries[i].UpdatedAt = now
	}
	return entries
}
