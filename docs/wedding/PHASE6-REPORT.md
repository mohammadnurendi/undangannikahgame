# Laporan Phase 6 — CMS (Konten Undangan)

Tanggal: 2026-12-05 · Branch: `RendiGantengBanget/jalan-berdua-project-setup` · Status: **menunggu persetujuan pemilik (Phase 6 Gate)**. Tanpa push, merge, atau deploy. Pembayaran production tetap nonaktif. Kenangan tidak dihapus otomatis.

## 1. Ringkasan
Konten undangan kini bisa dikelola dari dashboard dengan alur **draf → pratinjau di game sungguhan → publikasi**, ditambah riwayat versi dan rollback. Game membaca konten terpublikasi tanpa perombakan engine. Animasi, karakter, adegan, dan alur cerita tidak diubah (dijadwalkan untuk Phase 6.1).

## 2. Yang bisa diedit (inventaris)
| Menu | Isi yang bisa diedit | Tetap milik engine |
| --- | --- | --- |
| Profil Pengantin | nama lengkap, nama panggilan (dipakai film/sambutan/papan), keterangan orang tua, foto opsional, pesan penutup Pelaminan | potret & sprite pengantin |
| Jadwal Acara | nama, mulai/selesai Akad & Resepsi (WIB, disimpan UTC), nama tempat, alamat, tautan Google Maps (allowlist, https) | jumlah acara (Akad, Resepsi) |
| Galeri | ≤24 foto, deskripsi alt (wajib), keterangan, urutan | tata letak galeri |
| Kisah Kami | kartu pembuka, papan pondok, judul/narasi/durasi 6 bab (4–20 dtk), penutup, warna kostum (#rrggbb) | adegan, ID bab, bagian kostum |
| Audio & Sambutan | teks 6 kalimat sambutan (`{nama}`), rekaman per kalimat (opsional), musik latar (opsional) | pembicara tiap kalimat, gamelan bawaan |
| Pengaturan Game | nama pos, keterangan papan, judul dialog, ajakan penjaga pos (dialog NPC), 1–12 sapaan tamu lain | posisi pos, gambar, urutan, mekanik |

Rekening bank **bukan** konten CMS (tetap di Pencairan Dana dengan persetujuan pengantin). Bagian yang belum pernah dipublikasikan memakai data bawaan game; nilai bawaan editor diuji sama persis dengan berkas data game.

## 3. Implementasi
- **Server:** `content_sections` (kunci baris + `lock_version` optimistik), `content_revisions`, `content_assets`; `ContentSchema` (satu daftar field → validasi, form, nilai bawaan, bentuk data game); `ContentStore` (simpan/buang draf, publikasi, rollback dalam transaksi terkunci, cache payload dibuang setelah commit, token pratinjau); `ContentAssets` (cek isi berkas, ffprobe tersandbox untuk audio). ADR-046…050.
- **Ke game:** `index.html` memuat `/api/v1/content/published.js` (ETag/304, JSON di-escape, tanpa data rahasia) lalu `js/konten.js` menimpa hanya bagian terpublikasi. Gagal dimuat = konten bawaan. Aset publik hanya bila dipakai konten terpublikasi.
- **Pratinjau:** token acak 30 menit (hanya hash yang disimpan) di cookie HttpOnly `Path=/api/v1/content`; game sungguhan menampilkan draf dan banner "PRATINJAU DRAF" dengan tautan keluar.
- **Game (perubahan kecil):** nama pengantin di kartu Pelaminan, alt galeri, dan nama pembicara sambutan dibaca dari data (PHASE0 R6); kalimat NPC dari data. Musik kustom baru diunduh setelah audio diizinkan, jadi tidak membebani unduhan awal.
- **Dashboard:** editor berbasis skema untuk 6 bagian. Ada indikator perubahan belum disimpan + peringatan saat meninggalkan halaman, upload dengan pratinjau dan petunjuk ukuran, validasi per field, publikasi dengan konfirmasi, serta riwayat dan pemulihan. Menu P6 di sidebar kini aktif.

## 4. Perintah & hasil (dijalankan)
| Pemeriksaan | Hasil |
| --- | --- |
| Pint / Larastan level 7 | PASS / PASS |
| PHPUnit (MariaDB) | PASS **296 test / 2625 assertion** (+11 CMS) |
| TypeScript / lint+format / build dashboard | PASS |
| Playwright CMS (draf → pratinjau → publikasi → rollback; jadwal WIB + upload galeri di pos game) | PASS 2/2 |
| Playwright regresi game 4 ukuran + ukuran unduhan + integrasi desktop | PASS 17/17 |
| Review visual admin (16 halaman × 5 ukuran × terang/gelap, tanpa scroll horizontal) | PASS (sekali) |
| composer/npm audit | tidak dijalankan ulang (tidak ada dependensi baru) |

Test CMS mencakup nilai salah (warna, durasi, panjang teks, URL bukan Maps/`javascript:`, aset tak dikenal, terlalu banyak foto, jam selesai sebelum mulai), kunci tak dikenal dibuang, isolasi draf (tamu, token salah), cache tidak dipakai ulang setelah publikasi (ETag berubah), editor basi ditolak, perlombaan publikasi (satu pemenang), rollback, aset (palsu, terlalu kecil, terlalu besar, jenis tertukar, privat sebelum publikasi, `no-store` saat pratinjau, `immutable` setelah publikasi), escape `</script>`, tanpa data rahasia, akses admin saja, dan nilai bawaan = berkas game.

**Unduhan awal game:** 1.337.386 B / 34 request (Phase 5: 1.331.739 B / 32) → +5,6 KB, +2 request; tetap ≤1,5 MB.

Screenshot (lokal, gitignore): `e2e/artifacts/content-desktop-50…54-*.png`, `e2e/artifacts/review/*-konten-{game,galeri}.png`.

## 5. Temuan (sudah ditangani)
- `BinaryFileResponse` menandai respons `public` di constructor sehingga header `private` tertimpa. Aset draf bisa tersimpan di cache bersama → header kini diset setelah constructor (diuji). Media kenangan Phase 4 sudah aman (`public=false`).
- Cookie `Path=/api/v1/content` tidak terkirim ke `/api/v1/content.js` → skrip dipindah ke `/api/v1/content/published.js`.
- `pickLine` di engine bisa berputar tanpa akhir bila kalimat NPC sedikit atau semuanya cocok filter → dipilih dari kandidat.
- Musik kustom diunduh penuh saat halaman dibuka (`preload=auto`) → kini setelah audio diizinkan.
- Kunci config audio salah (500 saat upload audio) → diperbaiki, tertangkap test.

## 6. Risiko & keterbatasan
- Judul/deskripsi saat tautan dibagikan (OG di `index.html`) belum ikut CMS (crawler tidak menjalankan JS); perubahan butuh rilis.
- Sesi pratinjau tetap sesi tamu biasa: profil yang dibuat saat pratinjau adalah data tamu nyata.
- Belum ada pembersihan otomatis aset yang tidak dipakai (sengaja: dibutuhkan untuk rollback).
- Foto tidak dikompres server (tidak ada transcoding); batas 600 KB dan petunjuk WebP ±1600 px.
- Uji perangkat nyata (Android/iOS/WebView) masih release blocker Phase 7.
- Release blocker Phase 5 tetap: verifikasi parameter QRIS + transaksi Midtrans sandbox asli sebelum pembayaran online diaktifkan (dicatat di ROADMAP). Kebijakan retensi kenangan (ADR-039) belum disetujui; tidak ada penghapusan otomatis.

## 7. Keputusan diperlukan (Gate)
1. Setujui Phase 6.
2. Konten asli (jadwal, alamat, foto, rekaman sambutan) diisi pengantin lewat dashboard kapan saja; tidak memblokir Phase 6.1/7.
3. Perlu tidaknya OG/SEO dinamis (butuh templating `index.html` saat build atau di Nginx, Phase 8).

## 8. Rollback
`git revert` per commit (urutan terbalik). Migrasi: `php artisan migrate:rollback --step=1` (menghapus tabel konten; game kembali ke data bawaan karena `published.js` hanya berisi bagian terpublikasi). Tanpa tabel pun game tetap jalan dengan konten bawaan bila skrip gagal dimuat.

## 9. Git
`97e9961` feat(cms) server & editor dashboard · `92c41c1` feat(game) konten terpublikasi + E2E · commit dokumen & review visual (laporan ini, ADR-046…050, ARCHITECTURE, ROADMAP, LOCAL_DEV, ADMIN_RUNBOOK, STATUS).
