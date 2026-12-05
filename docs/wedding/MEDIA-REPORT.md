# Laporan finalisasi media Phase 6.1

Tanggal: 2026-12-05. Status: **dipublikasikan di server lokal** (Galeri rev 15, Audio rev 16) atas permintaan review owner; belum ada staging/production. Phase 7 belum dimulai.

## Yang masuk
| Bagian CMS | Isi | Sumber |
| --- | --- | --- |
| Galeri → Foto | 16 foto WebP, urutan & alt text dari `manifest.json` | paket owner (tidak dikonversi ulang) |
| Galeri → Video | `prewed.mp4` (480p H.264/AAC, faststart) + poster WebP, judul "Video Prewedding" | paket owner |
| Audio → Musik 1 | "Until I Found You" 0:00–1:06 (66 dtk, MP3 96 kbps) | paket owner |
| Audio → Musik 2 | "You Make My Dreams" 0:10–1:49 (99 dtk, MP3 96 kbps) | paket owner |

Teks sambutan, SFX, animasi dan visual tidak berubah. Ada satu tambahan: efek klik "bip-bup" pada setiap tombol (lihat SFX-CREDITS.md).

## Perilaku
- **Musik 1** berputar berulang sejak film "Kisah Kami", lalu berlanjut lewat layar judul dan sambutan sampai "Lanjutkan perjalanan". Track ini tidak diulang dari awal saat panel berganti.
- **Musik 2** mulai dari detik 0 saat tamu masuk game, lalu berputar berulang sampai pelaminan dan ending.
- Hanya satu musik latar yang aktif. Perpindahan track memakai fade singkat (±0,3 dtk) tanpa tumpang tindih.
- Gamelan bawaan tidak berbunyi bersamaan dengan berkas musik. Jika berkas gagal dimuat, gamelan bawaan menggantikannya dan game tetap berjalan.
- Pengunjung kembali yang memilih "Lanjutkan" mendengar Musik 1 di layar judul dan Musik 2 saat masuk game. "Putar ulang sambutan" memakai Musik 1, lalu kembali ke Musik 2.
- Tombol Suara (mute) tetap berlaku di semua tahap. Saat suara diaktifkan lagi, musik melanjutkan posisinya.
- Musik latar dijeda saat video prewed diputar atau rekaman kenangan dimulai. Setelah selesai, dijeda, atau dialog ditutup, musik lanjut dari posisi semula.
- Video tampil sebagai poster lebih dulu dan hanya diputar setelah Play (`controls`, `playsinline`, `preload="none"`). Foto di grid dimuat lazy. Tampilan penuh memakai rasio asli foto tanpa pemotongan.

## Ukuran unduhan
| Kapan | Isi | Byte |
| --- | --- | --- |
| Awal (sebelum suara diizinkan) | halaman + game, terukur Playwright | **1.413.850** (41 request) ≤ 1,5 MB PASS |
| Setelah suara diizinkan | Musik 1 | 792.181 |
| Masuk game | Musik 2 | 1.188.719 |
| Buka Pos Galeri | poster + foto yang terlihat (lazy) | poster 15.630; 16 foto total 1.250.096 (22–216 KB per foto) |
| Tekan Play | video (streaming Range) | sampai 5.382.429 |

Angka on-demand berasal dari ukuran berkas. Test membuktikan musik tidak diunduh sebelum izin suara, Musik 2 tidak diunduh sebelum tamu masuk game, dan video tidak diunduh sebelum Play.

## Impor dan publikasi (lokal, staging, production)
Media tidak pernah masuk git (`/media-final*/` ada di .gitignore). Media disimpan di disk CMS privat, dan baru dapat diakses publik setelah dipublikasikan.
1. Salin folder paket ke server di luar repo, misalnya lewat `scp` ke direktori sementara, lalu `docker compose cp <paket>/. app:/tmp/media-pack`.
2. `docker compose exec app php artisan content:import-media /tmp/media-pack --admin=<email admin>`
   - Berkas divalidasi seperti unggahan dashboard. Ada batas: video MP4 H.264 ≤12 MB / 180 dtk, foto ≤600 KB, audio ≤2 MB.
   - Perintah ini idempoten: berkas yang sama dipakai ulang, dan draf yang tidak berubah tidak disimpan ulang.
   - Hanya **draf** yang dibuat, tanpa publikasi, dan konten lain tidak dihapus.
3. `docker compose exec app rm -rf /tmp/media-pack`
4. Owner membuka Dashboard → Konten Undangan → Galeri dan Audio & Sambutan → **Pratinjau di game**, lalu **Publikasikan**.

Catatan Phase 7: video 5,4 MB lebih besar dari `upload_max_filesize` PHP bawaan (2M). Server dev sudah memakai 16M. Agar video bisa diganti lewat dashboard di production, Nginx `client_max_body_size` dan batas PHP perlu ≥12 MB. Impor lewat perintah di atas tidak terkena batas ini.

## Lisensi
Kedua lagu adalah rekaman komersial dan hanya dipakai untuk review lokal. Sebelum undangan dipublikasikan ke internet, owner harus memastikan izin penggunaan rekaman (master) dan komposisinya. Undangan nonkomersial tidak otomatis bebas lisensi. Jika izin belum ada, kosongkan Musik 1/2 di CMS; gamelan bawaan (0 KB) akan dipakai.

## Test yang dijalankan
- PHPUnit `ContentMediaTest` 4/4 PASS:
  - validasi video berdasarkan isi berkas (WebM/PNG ditolak, batas byte);
  - draf privat (404) dan setelah publikasi dapat diakses (Range 206);
  - impor idempoten, urutan manifest, tidak pernah mempublikasikan;
  - path di luar paket dan admin tak dikenal ditolak;
  - dua track sampai ke game.
- `ContentTest` PASS. Larastan PASS. Lint + build dashboard PASS.
- Playwright `game-media` 3/3 PASS, memakai media WAV sintetis yang dicegat:
  - musik tidak diunduh sebelum izin;
  - Musik 1 → Musik 2;
  - satu BGM;
  - mute/unmute melanjutkan posisi;
  - pengunjung kembali;
  - video `preload=none` dan tidak diunduh sebelum Play;
  - Play menahan musik, lalu Pause atau tutup dialog melanjutkannya;
  - fallback gamelan saat berkas gagal;
  - SFX klik (kolom teks tidak berbunyi).
- Playwright `game-size` PASS. `content-desktop` 2/2 PASS.
  - Helper publish sekarang membaca nomor versi dari dialog, karena DB lokal sudah memuat revisi impor.
  - Test rollback sempat gagal sekali karena timing (pemulihan 3,5 dtk). Test ini lolos di run lain.

## Belum diuji / risiko
- Autoplay dan audio di HP asli belum diuji, karena butuh perangkat nyata.
- Pemutaran MP4 asli di browser belum diotomasi: test memakai WAV sintetis, sementara codec H.264/AAC divalidasi ffprobe di server. Owner sebaiknya memutar video lewat Pratinjau.
- Jeda saat merekam kenangan memakai fungsi `hold()` yang sama dengan video (sudah teruji lewat video). Suite `game-memories` tidak dijalankan ulang.

## Rollback
Revert commit media/CMS/game, lalu `php artisan migrate:rollback --step=1`. Rollback menolak berjalan selama masih ada aset video, jadi hapus video Galeri terlebih dahulu. Draf impor dapat diabaikan atau dipulihkan ke versi sebelumnya lewat riwayat CMS.

## Volume (revisi review)
| | Loudness | True peak | Volume CMS | Efektif |
| --- | --- | --- | --- | --- |
| Musik 1 | −9,2 LUFS | −0,5 dBTP | 42% (−7,5 dB) | ≈ −16,7 LUFS, puncak −8,0 dBTP |
| Musik 2 | −16,8 LUFS | −1,2 dBTP | 100% | −16,8 LUFS, puncak −1,2 dBTP |

Volume diatur di Dashboard → Konten Undangan → Audio & Sambutan → Musik (0–100%). Nilai di atas 100% sengaja tidak tersedia supaya rekaman tidak pernah dikuatkan sampai pecah. Untuk mengganti lagu, ukur dengan `ffmpeg -i lagu.mp3 -af ebur128=peak=true -f null -`, lalu turunkan volume lagu yang lebih keras sebesar selisih LUFS-nya.
