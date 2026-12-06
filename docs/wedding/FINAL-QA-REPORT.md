# Final QA & User Acceptance Test — Jalan Berdua (Yadul & Nazhifa)

Diperbarui: 2026-12-06 · Release di staging: **`fe0b461`** (AudioSession iOS `f881649` + optimasi performa + perbaikan QA) · Production: **belum di-deploy** (menunggu persetujuan owner).

Semua status di bawah berasal dari pengujian yang benar-benar dijalankan; yang tidak dijalankan ditulis NOT TESTED beserta alasannya.

## 1. Ringkasan
| | |
| --- | --- |
| P0 | **0** |
| P1 | **0 terbuka**. Rekaman iPhone (AudioSession) sudah diperbaiki dan dikonfirmasi owner di iPhone asli |
| E2E (`fe0b461`, stack QA VPS) | Run penuh: 82 PASS · 4 FAIL · 10 SKIP dari 96. Keempat yang gagal diperbaiki (test) lalu **dijalankan ulang: 4/4 PASS** → **86 PASS · 0 FAIL · 10 SKIP**. 4 test QRIS-mock tidak dijalankan (§3.3) |
| PHPUnit (`f6ff260`, tidak ada perubahan backend sesudahnya) | **308 PASS**, 1 skip |

## 2. Lingkungan uji
- **Stack QA terisolasi** di VPS (`jalan-berdua-qa`): DB/volume/network sendiri, hanya `127.0.0.1:18090`, Turnstile testing key, `GIFT_PROVIDER=mock`, login uji lokal. Image-nya **sama dengan production** (Nginx production).
- **Playwright di VPS**: container `jb-playwright:1.65.1` (Chromium headless, render perangkat lunak tanpa GPU), 1 worker, dibatasi 1,5 CPU / 2 GB. Situs lain di VPS tidak disentuh.
- **Dibersihkan setelah selesai**: stack QA + volume + network, env QA, skrip runner, image Playwright. Tidak ada container yang masih memegang socket Docker.
- PHPUnit dijalankan di stack sekali pakai (MariaDB 11.4).

## 3. Hasil

### 3.1 PASS
| Area | Bukti |
| --- | --- |
| Backend lengkap | PHPUnit 308/2.725; Pint & Larastan PASS |
| Doa-doa Baik: hanya yang diizinkan tampil, field aman, XSS sebagai data, moderasi admin + audit, 10/halaman | PHPUnit `PublicWishesTest` + E2E lintas peran (tamu A publik, tamu B tidak bisa mengambil rekaman A, admin sembunyikan/tampilkan) |
| Privasi voice note & video | E2E: `/api/v1/wishes` hanya `name, avatar, text, at`; tamu lain mendapat 404; dashboard menolak non-admin (302) |
| **AudioSession iOS** | E2E khusus: `getUserMedia` hanya saat `play-and-record`; SFX/musik tidak mengubahnya; dipulihkan ke `playback` setelah track berhenti; izin ditolak → diagnostik → "Coba lagi"; pindah ke latar; video; dialog ditutup → musik tidak tertahan. **Owner: voice note & kamera berhasil dibuka di HP asli** |
| Izin kamera/mikrofon ditolak → "Coba lagi" merekam | E2E desktop & 390 |
| Upload gagal & retry (draf IndexedDB, kunci idempotensi sama, tanpa duplikat) | E2E kenangan |
| Kontrol sentuh (lepas di luar tombol, tanpa menu tekan-lama) | E2E |
| Kecepatan berjalan tidak bergantung FPS | E2E di 390 (bagian kecepatan pada test adaptif) |
| Checkbox anonim (ketuk kotak & teks) | E2E Amplop 360 |
| RSVP, pos berurutan, refresh → lanjut | E2E regresi 4 ukuran + integrasi |
| Pembayaran: webhook palsu/duplikat/urutan acak, idempotensi | PHPUnit (`ConcurrentGiftTest`, gift 24 test); webhook palsu di staging → 401 |
| Seluruh menu dashboard (light/dark, semua ukuran), kenangan diputar lazy, ZIP | E2E `admin-review`, `admin-memories`, `admin-foundation` |
| CMS draf → pratinjau → publikasi → rollback; jadwal WIB & galeri | E2E `content-desktop` |
| Unduhan awal ≤ 1,5 MB | E2E `game-size` di stack QA |
| Nginx 502 saat `app` dibuat ulang | Diperbaiki (resolver Docker). Diuji tanpa restart `web`: container `web` sama, 502 hanya ±1 dtk lalu 200 |
| Backup otomatis | Cron 03:15 WIB (crontab user deploy saja), terenkripsi, sha256 + uji dekripsi DB/arsip → `verified=yes`; salinan offsite di laptop terverifikasi |
| Staging `fe0b461` | Backup terenkripsi `20261206T021211Z` OK → migrasi → deploy; `/`, `/api/v1/wishes`, `/admin/login` 200; JS baru tersaji |

### 3.2 FAIL
Tidak ada yang tersisa. Empat kegagalan pada run penuh sudah diperbaiki dan dijalankan ulang satu per satu (`2975107`):
| Test | Penyebab | Perbaikan | Ulang |
| --- | --- | --- | --- |
| Sambutan (desktop, 844) | Dengan "Percepat", naskah 8 kalimat butuh ±10,5 dtk pada timer normal, sedangkan test hanya menunggu 10 dtk. Di perangkat lambat, timer tertunda. **Tamu tidak bisa terjebak**: "Lewati" selalu tampil selama sambutan, Escape menutupnya, kalimat lanjut otomatis; jalur "Lewati" dipakai di hampir semua test lain | Tunggu 30 dtk + assert "Lewati" tampil & aktif | PASS 2/2 |
| Izin ditolak (844) | Reload di tengah pemuatan Doa-doa Baik membatalkan request (`ERR_ABORTED`), bukan error yang dilihat tamu | Diizinkan khusus pola itu | PASS |
| Kualitas adaptif (desktop) | Test mengasumsikan skala awal 2× | Asumsi dihapus. Kecepatan jalan: normal 240 vs CPU 20× 264 u/dtk (skala 0,65) | PASS |

### 3.3 NOT TESTED
| Area | Alasan |
| --- | --- |
| QRIS mode uji (4 test) | `/mock-checkout` sengaja **tidak diteruskan** Nginx production, agar checkout tiruan mustahil dijangkau di production. Lulus di Phase 5 (stack dev). Alur nyata: Midtrans Sandbox di staging |
| Notifikasi Midtrans Sandbox asli ke staging | Butuh aksi owner di dashboard Midtrans |
| Google Login akun owner di staging | Butuh akun Google owner |
| Android & iPhone asli: FPS/kelancaran setelah optimasi | Menunggu UAT owner di staging |
| Penyalinan offsite otomatis | Butuh penyimpanan & kredensial pilihan owner (prosedur manual terdokumentasi) |

## 4. Performa game (`fe0b461`)

### Yang diubah (desain, karakter, dunia, musik & fitur tetap)
- Lapisan statis (badan bukit, deret pohon, tanah) di-cache sebagai **tile 512 px**. Hanya tile baru yang digambar; tetangga disiapkan lebih awal; tile jauh dibuang.
- Pohon tanpa animasi internal menjadi **sprite per pohon**; goyangannya tetap.
- Haze hanya di pita yang terdampak (piksel identik); vignette pindah ke CSS; teks nama & balon ucapan di kanvas UI resolusi penuh (tetap tajam saat dunia < 1×).
- **Timestep tetap** (≤ 1/30 dtk): sebelumnya karakter melambat di bawah 20 FPS.
- **Kualitas adaptif** dari p90 frame time nyata, dengan histeresis:
  - High: target 60;
  - Balanced 1,25×: target 30–60;
  - Performance 0,85× / 0,65×: dikunci 30 FPS, partikel lebih sedikit, rumput depan diam, daun pisang/bambu diam.
- DOM per frame hanya ditulis bila berubah; `dialogOpen` sekali per frame; dunia ±20 FPS di balik dialog.
- Kanvas film pembuka (±38 MB) dilepas setelah selesai.
- Diagnostik developer: `?perf=1` menampilkan FPS, p95, waktu kerja, long frame, draw call per bagian, render scale & tingkat.

### Pengukuran (skenario sama: masuk game, tahan kanan 10 dtk, diam 4 dtk; HP 390×844 DPR 2; 1 CPU; render perangkat lunak)
| CPU | Versi | FPS game | p95 | p99 | Frame > 50 ms |
| --- | --- | --- | --- | --- | --- |
| 2× (kelas menengah) | sebelum | 23,4 | 66,8 ms | 133 ms | 79 / 331 |
| 2× | sesudah (3 run) | **27,5–30,7** (stabil 30) | 50–67 ms | 50–117 ms | turun tajam |
| 4× (lemah) | sebelum | 11,5 | 100 ms | 183 ms | 96 % |
| 4× | sesudah | **19,9–23** | 67–83 ms | 83–117 ms | 34–41 % |
| 6× (sangat lemah) | sebelum → sesudah | 7,7 → **12,9–14,4** | 167 → 100 ms | 167 → 100–133 ms | 100 % → 76–80 % |
| 4× lanskap 844×390 | sebelum → sesudah | 7,0 → **14,3–15** | 183 → 83–100 ms | 300 → 100–133 ms | 100 % → ±70 % |

Draw call per frame (High, 390×844): ±1.770 → ±1.200. Pohon turun 513 → 9; sisa terbesar adalah seni pos (±330–510). Seni pos tidak di-cache karena bergantung pada banyak state dan memancarkan cahaya malam.

**Catatan jujur:** lingkungan uji ini memakai render perangkat lunak tanpa GPU, sehingga lebih berat daripada HP nyata. Angkanya hanya berguna sebagai perbandingan sebelum/sesudah. Kelancaran di Android dan iPhone asli **belum diukur** dan menunggu UAT owner (`?perf=1` bisa dipakai untuk melihat angkanya di HP). Di CPU ≥ 4×, 30 FPS stabil belum tercapai.

## 5. Temuan
| ID | Prioritas | Temuan | Status |
| --- | --- | --- | --- |
| F-1 | P1 | Backup otomatis belum terjadwal | **Selesai**: cron + verifikasi + offsite manual |
| F-4 | P2 | Nginx 502 saat hanya `app` dibuat ulang | **Selesai** |
| F-7 | P1 | iPhone: `InvalidStateError: AudioSession category…` | **Selesai** (`f881649`), dikonfirmasi owner |
| F-8 | P1 | Game berat di Android/iPhone; karakter melambat di FPS rendah | **Diperbaiki sebagian**: ±2× di lingkungan uji. Verifikasi HP asli tertunda |
| F-9 | P2 | E2E sambutan gagal di desktop/844 (container lambat) | **Selesai**: timing test; tamu tidak terjebak (Lewati selalu ada) |
| F-10 | P3 | Dua test perlu penyesuaian (abort `/wishes` saat reload; asumsi skala awal) | **Selesai** |
| F-2, F-3, F-5, F-6 | P2/P3 | Fixture batas baru, status pembayaran paralel, lint, test route bar | Selesai (`f6ff260`, `d3db759`) |

## 6. Release blockers (sebelum production)
1. UAT owner di staging `fe0b461`: kelancaran di Android & iPhone, sambutan, rekaman.
2. Lisensi musik (tanpa lisensi → gamelan bawaan).
3. Secret production: tunnel token (rotasi), Turnstile & Google OAuth production, `APP_KEY` baru, DB baru, `admin:create` owner.
4. Passphrase backup production di password manager owner; offsite otomatis bila diinginkan.
5. Pembayaran: production tetap `GIFT_PROVIDER=none` (transfer manual + tunai) sampai kelayakan merchant, QRIS, rekening terverifikasi dan notifikasi Sandbox asli diuji.
6. Kebijakan retensi kenangan (ADR-039).

## 7. Checklist UAT owner (staging `fe0b461`)
1. Buka dari WhatsApp → film → profil → sambutan (pastikan tombol "Masuk ke taman" muncul) → game.
2. Berjalan lama ke kanan; rasakan kelancaran. Opsional: tambahkan `?perf=1` di URL dan foto panel angkanya.
3. Rekam voice note & video. Tolak izin sekali → "Coba lagi".
4. Ucapan publik muncul di Doa-doa Baik; sembunyikan dari dashboard.
5. Dashboard: login Google owner, semua menu.

## 8. Rollback
- Staging: `ln -sfn releases/f881649 ~/jalan-berdua/app` lalu `up -d` dengan `RELEASE=f881649` (tanpa migrasi baru sejak `053255f`).
- Data: restore `20261206T021211Z` (`--yes-replace-staging`).
- Kode: revert `fe0b461 a2c7f66 a8d0a68` untuk optimasi performa saja.
