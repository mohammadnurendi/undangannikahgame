# Laporan Phase 4 Gate — Wedding Memories

Tanggal: 2026-12-05 · Branch: `RendiGantengBanget/jalan-berdua-project-setup` · Status: **menunggu persetujuan pemilik**. Phase 5 belum dimulai.
Semua angka berasal dari perintah yang benar-benar dijalankan di PC dev (Docker Desktop, Windows), bukan VPS dan bukan perangkat HP nyata.

## 1. Fitur yang sudah berfungsi

**Game (Pos 05 · Ucapan)** — modul `js/kenangan.js` + `css/kenangan.css` dimuat hanya saat pos dibuka.
- Tiga kartu: Tulis Ucapan, Rekam Suara, Rekam Video. Tiap kartu menampilkan status (belum/terkirim/revisi), pratinjau kiriman aktif, sisa kesempatan, tombol buat/rekam, dan tombol **Lewati, lanjut ke Pelaminan**.
- Ucapan tulisan: penghitung karakter (batas dari pengaturan, default 500), draf otomatis (meneruskan draf Phase 3), pratinjau, kirim + 1 revisi.
- Voice note: izin mikrofon hanya saat ditekan, timer, meter level, berhenti otomatis 10 detik, pratinjau, rekam ulang, unggah dengan progres.
- Video: kamera depan (ganti kamera bila tersedia), hitung mundur 3, berhenti otomatis 5 detik, pratinjau, rekam ulang, unggah dengan progres.
- Persetujuan penyimpanan wajib (dicek server). Pesan ramah untuk izin ditolak, perangkat tidak ada, browser tanpa perekam (saran buka lewat Chrome/Safari).
- Musik gamelan dan render game ditahan selama merekam/pratinjau; kamera/mikrofon, timer dan object URL dilepas saat batal, tutup, atau pindah tampilan.
- Draf rekaman di IndexedDB per profil (24 jam), dihapus hanya setelah server mengonfirmasi.

**Dashboard**
- Menu **Ucapan, Voice Note, Video**: cari nama/Guest ID, filter belum/sudah dibaca, favorit, perlu ditinjau, kiriman pertama/revisi, data nyata/demo, rentang tanggal, urutan, paginasi server.
- Pilih banyak, tandai dibaca, putar on-demand (tidak ada media dimuat sebelum "Putar"), unduh individual, ZIP pilihan atau semua sesuai filter dengan status antrean, CSV ucapan.
- Overview: jumlah ucapan/voice note/video, belum dibaca, pemakaian storage. Detail Tamu: kenangan aktif, sisa revisi, status. Pengaturan: sakelar utama dan per jenis, batas karakter (50–1000), kuota storage (100–20 480 MB).

**Catatan Phase 3 yang diselesaikan**
- Antrean progres terikat nomor perjalanan: kunjungan dari sebelum "Main ulang" ditolak server (409 STALE_RUN).
- Dua tab dengan profil berbeda: tulisan tab lama ditolak, data tidak tertukar (E2E).
- Turnstile memakai kunci uji resmi Cloudflare di dev/E2E; production menolak boot dengan kunci kosong atau kunci uji.
- Tombol lanskap dan indikator simpan: sudah diperbaiki di Phase 3, diverifikasi ulang.

## 2. Hasil pengujian

### PHPUnit (MariaDB, database test terpisah)
| Hasil | Jumlah |
| --- | --- |
| PASS | **256 test / 1 991 assertion** |
| FAIL | 0 |
| SKIPPED | 0 (grup `network` ikut berjalan: siteverify Cloudflare sungguhan dengan tiga secret uji) |

Pemeriksaan lain: Pint PASS (163 berkas), Larastan level 7 PASS (0 error), TypeScript PASS, lint/format PASS, build PASS, `composer audit` dan `npm audit` (backend, e2e) 0 kerentanan.

### Playwright E2E — run penuh terakhir yang selesai (54 test, 24,5 menit)
| Proyek | PASS | FAIL | SKIPPED |
| --- | --- | --- | --- |
| Regresi game 360×640, 390×844, 844×390, desktop | 4 | 0 | 0 |
| Integrasi game ↔ API ↔ dashboard, desktop | 11 | 1 | 0 |
| Integrasi game ↔ API ↔ dashboard, 360×640 | 11 | 1 | 0 |
| Kenangan, desktop | 7 | 0 | 0 |
| Kenangan, 390×844 | 6 | 1 | 0 |
| Kenangan, 844×390 | 7 | 0 | 0 |
| Dashboard kenangan (admin-memories) | 0 | 1 | 0 |
| Admin login pertama + review visual (5 ukuran × terang/gelap) | 3 | 0 | 0 |
| Ukuran unduhan awal | 1 | 0 | 0 |
| **Total** | **50** | **4** | **0** |

Keempat FAIL sudah diperbaiki dan **diverifikasi ulang satu per satu (PASS)**:
- Integrasi "tiga profil" (desktop): profil ke-4 lewat API kini mengirim token Turnstile dummy agar yang ditolak benar-benar kuota (409). PASS di desktop.
- Kenangan video 390×844: rekaman MP4 yang sah sempat ditolak karena peringatan stderr ffmpeg → server kini hanya menolak decode yang gagal. PASS 3× berturut-turut.
- Admin ZIP: selektor mengambil tautan ZIP terbaru. PASS.
- Dua test baru dari luar sesi (revisi ucapan respons hilang; izin mikrofon selesai setelah dialog ditutup): PASS di desktop.

## 3. Pengujian yang belum selesai karena keterbatasan RAM
Run E2E konfirmasi final **dihentikan otomatis oleh Claude Code karena memori sistem hampir habis**, setelah 5 test pertama PASS (regresi game 4 ukuran + 1 integrasi desktop). Tidak dijalankan ulang sesuai instruksi. Belum diverifikasi pada kode final:
- Integrasi "tiga profil" di 360×640 (perbaikan test identik dengan versi desktop yang sudah PASS).
- Dua test kenangan baru di 390×844 dan 844×390 (baru dijalankan di desktop).
- Satu run penuh 56 test di atas kode final.
- Perubahan cleanup (`readdir`) hanya diverifikasi oleh PHPUnit (termasuk test 200 berkas), tidak lewat E2E.

## 4. Durasi dan ukuran rekaman
**Dari browser** (Edge dengan kamera/mikrofon **palsu** — pola uji + bunyi bip; bukan HP atau suara nyata):
| Jenis | Format | Ukuran | Durasi | Resolusi | Proyek |
| --- | --- | --- | --- | --- | --- |
| Voice note | `audio/webm` (Opus) | 38 112 B | 9 840 ms (berhenti otomatis) | – | desktop, 390, 844 |
| Video | `video/mp4` (H.264) | 171 985 – 175 319 B | 4 797 – 4 848 ms | 640×480 | desktop, 390, 844 |

Batas server: voice note ≤ 10 detik dan ≤ 100 000 B; video ≤ 5 detik, ≤ 500 000 B, sisi ≤ 1280 px (toleransi durasi 0,5 detik). Kualitas diturunkan otomatis per perangkat bila hasil melebihi batas (video 560/380/250 kbps, suara 32/24/16 kbps); langkah pertama sudah cukup pada pengujian ini.

**Dari berkas sintetis ffmpeg (PHPUnit)**
- Diterima: Opus/WebM, Opus/Ogg, AAC/MP4 (gaya Safari), WebM tanpa header durasi (gaya MediaRecorder), VP8+Opus/WebM, H.264+AAC/MP4.
- Ditolak: suara 12 detik, suara 230 KB, video 7 detik, video 1,18 MB, video 1920×1080, berkas terpotong, teks PHP berganti nama `.webm`, PNG berganti nama, suara dikirim sebagai video, video dikirim sebagai suara, berkas kosong.

## 5. Keamanan penyimpanan, kuota, dan ZIP export
**Penyimpanan**
- Disk privat `storage/app/private/media`, nama berkas acak 32 heksa, ekstensi dari kontainer sebenarnya; nama dan MIME dari browser diabaikan. Tidak ada `storage:link`, tidak ada URL publik permanen.
- Validasi: magic bytes → ffprobe (format, stream, codec, durasi dari paket, resolusi) → decode penuh; perintah berupa array argumen pada path acak milik server, tanpa shell, `-protocol_whitelist file`, `prlimit` (512 MB, CPU dibatasi), timeout 10 detik, maksimal 3 validasi bersamaan.
- Pemutaran hanya lewat endpoint berizin: tamu hanya berkas aktif miliknya, admin lewat policy. Mendukung HTTP Range, `Cache-Control: private, no-store`, `nosniff`.
- Batas transport request 600 000 B sebelum berkas diproses. Rate limit unggah per sesi tamu, bukan per IP.

**Kuota dan konsistensi**
- Per profil dan jenis: satu kenangan aktif, maksimal 2 kiriman berhasil. Gagal, retry, atau pratinjau tidak memakai kuota.
- Reservasi dalam transaksi terkunci → validasi → pindah → commit kedua; berkas lama baru dihapus setelah pengganti tersimpan. Gagal di tengah: reservasi dilepas, berkas baru dihapus, berkas lama tetap.
- Idempotency-Key per kiriman: respons hilang diulang tanpa duplikat; kunci sama dengan isi berbeda ditolak (409).
- Kuota storage global (default 5 GB) dihitung dari berkas aktif + unggahan yang sedang diproses di bawah satu kunci global. Disk hampir penuh ditolak (507).
- Dibuktikan dengan proses PHP paralel sungguhan: 6 unggahan bersamaan untuk satu profil tidak pernah melebihi 2 versi; 8 tamu bersamaan tidak melampaui kuota.
- Sesi/profil yang diblokir saat unggahan diproses ditolak di commit.
- Pemulihan otomatis tiap 10 menit (`wedding:memories-cleanup`); penghapusan atas permintaan tamu: `wedding:memories-delete` (lihat ADMIN_RUNBOOK.md).

**ZIP export**
- Dibuat oleh job antrean database (maksimal 2 aktif), mode STORE dari disk (memori PHP konstan ±28 MB), ditulis ke `.part` lalu di-rename sehingga ZIP setengah jadi tidak pernah bisa diunduh.
- Isi: nama ramah dan unik (`VN_Nama_Tamu_0001.webm`, `VIDEO_…_0002.mp4`), `manifest.csv`/`ucapan.csv` dengan sel aman dari formula injection.
- Wajib konfirmasi ulang (Google/kata sandi/akun testing), privat, kedaluwarsa 24 jam, dibersihkan otomatis, tercatat di audit log (diminta, selesai, diunduh). `retry_after` antrean 930 detik agar job panjang tidak dijalankan ganda.

## 6. Perubahan dari agent lain
Selama Phase 4, berkas di worktree ini diubah di luar sesi Claude ini (asalnya tidak bisa dipastikan dari sesi ini; satu sesi lain di mesin berstatus idle). Semua dibaca, diuji bersama suite di atas, dan **dipertahankan**:
- `js/kenangan.js`: penjaga sesi untuk hasil async yang terlambat; kunci idempoten ucapan disimpan sebelum request (refresh setelah respons hilang aman); draf dihapus hanya bila kuncinya cocok dan ditandai "pernah dikirim"; izin kamera yang datang setelah dialog ditutup langsung dilepas; rekaman berhenti bila tab disembunyikan; header `X-Guest-Profile` eksplisit.
- `js/tamu.js`, `js/api.js`, `js/app.js`: draf dengan `profileId` eksplisit, header tambahan pada unggahan, pemuat aset Pos Ucapan per berkas.
- Backend: cleanup ekspor yang aman terhadap race; ZIP "semua kenangan" (migrasi `2026_12_07_000002`, `kind = all`); `config/queue.php` `retry_after` 930 detik.
- Test: dua E2E kenangan baru, pemeriksaan isi ZIP di E2E admin, tambahan test admin kenangan.
- `sites/rifqi-nadzhifah-game/README.md` diperbarui sesuai kondisi saat ini.

## 7. Ukuran unduhan awal game
| | Byte (tanpa gzip, sampai layar judul) | Request |
| --- | --- | --- |
| Sebelum Phase 3 | 1 311 882 | 29 |
| Akhir Phase 3 | 1 346 436 | 32 |
| **Akhir Phase 4** | **1 350 858** (+4,4 KB) | 32 |

Target ≤ 1,5 MB tercapai. Perekam (`kenangan.js` 9,0 KB gzip + CSS 1,5 KB) tidak termasuk unduhan awal (diperiksa otomatis oleh test ukuran).

Resource lain (PC dev): validasi per berkas 250–300 ms, CPU 160–185 ms, puncak RSS 57–113 MB; unggah end-to-end 0,49–0,58 detik; ZIP 332 voice note (5,6 MB) 9,8 detik dan 198 video (13,3 MB) 6,8 detik; halaman Kenangan dengan 2 000 profil 106–184 ms dan 6 query.

## 8. Risiko dan keterbatasan
- **Belum diuji di perangkat nyata:** Android Chrome, iOS Safari, Firefox, WebView WhatsApp/Instagram. Semua rekaman E2E memakai perangkat palsu Edge. Merekam dari HP lewat IP LAN butuh HTTPS yang belum disiapkan.
- Kualitas suara/wajah nyata dan performa di HP belum diukur.
- **Diperbaiki setelah review gate:** di lanskap 844×390 pratinjau rekaman terbuka tergulir ke bawah (`scrollTop` 120). Penyebab: fokus tombol Berhenti menggulir `.dialog-body`, tampilan berikutnya mewarisi posisi gulir. `show()` kini mengembalikan gulir ke atas; assertion E2E di helper `record()` (gagal tanpa perbaikan, PASS dengan perbaikan, proyek 844).
- Pengujian yang tertunda karena RAM (bagian 3).
- Kebijakan retensi: usulan ADR-039 (12 bulan setelah pernikahan, dapat diatur), menunggu persetujuan pengantin; tidak ada penghapusan otomatis.
- Moderasi hanya penanda internal, tanpa penyaringan otomatis (sengaja, tidak ada AI atau pihak ketiga).
- Kunci uji Turnstile tidak memberi perlindungan (secret uji menerima token apa pun); hanya untuk dev, production menolaknya.
- Angka performa dari PC dev; uji beban di Phase 7. Google Fonts masih eksternal (Phase 7).

## 9. URL lokal untuk review
- Game: http://127.0.0.1:8000/
- Dashboard: http://127.0.0.1:8000/admin (tombol "Masuk sebagai akun testing")
- Halaman kenangan: `/admin/memories/text`, `/admin/memories/audio`, `/admin/memories/video`
- Screenshot (lokal, data demo/sintetis): `e2e/artifacts/game-memories-*`, `e2e/artifacts/admin-memories-*`, `e2e/artifacts/review/*`

## 10. Git
- Branch: `RendiGantengBanget/jalan-berdua-project-setup`; tidak ada push atau merge ke `main`.
- Commit Phase 4:
  - `67672dd` fix(api): Phase 3 follow-ups — run-bound progress and Turnstile hardening
  - `3e49b06` feat(memories): private wishes, voice notes and videos with server-enforced quotas
  - `1224caa` feat(dashboard): Ucapan, Voice Note and Video pages, overview and guest detail
  - `00e3353` feat(game): Pos Ucapan with recording, drafts and resilient upload
  - `2c3f032` test(e2e): memories with fake media devices, admin memories, multi-tab and Turnstile
  - `db5e64b` docs: Phase 4 status, ADR-032..038, architecture, runbook, local dev, skills
- Status kerja: bersih kecuali berkas laporan ini (`docs/wedding/PHASE4-REPORT.md`, belum di-commit).

## Keputusan yang diperlukan
1. Setujui Phase 4.
2. Kebijakan retensi kenangan setelah acara.
3. Kapan run E2E penuh diulang (butuh RAM cukup longgar, sekitar 25 menit).
