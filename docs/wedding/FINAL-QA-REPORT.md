# Final QA & User Acceptance Test — Jalan Berdua (Yadul & Nazhifa)

Tanggal: 2026-12-06 · Release diuji: **`f6ff260`** (fitur Doa-doa Baik `053255f` + perbaikan QA) · Staging: `https://staging.finallynotjustfriends.site` (sudah `f6ff260`) · Production: **belum di-deploy** (menunggu persetujuan owner).

Status hanya ditulis dari pengujian yang benar-benar dijalankan. **PASS** = dijalankan dan lolos · **FAIL** = dijalankan dan gagal · **NOT TESTED** = belum dijalankan (alasan dicatat). Hasil Phase 7 yang masih berlaku dipakai ulang dan ditandai *(Phase 7)*.

## 1. Ringkasan

| | |
| --- | --- |
| P0 (kritis) | **0** |
| P1 (menghalangi pengalaman utama) | **0 di aplikasi**. Ada 2 prasyarat launching production (backup otomatis, UAT perangkat nyata); lihat §4 |
| P2 / P3 | 1 P2 terbuka (Nginx cache IP container) · 4 temuan sudah diperbaiki di `f6ff260` |
| Rekomendasi | Staging siap UAT owner di HP asli. Production **belum** boleh dinyalakan sebelum blocker §5 beres |

## 2. Lingkungan uji

- **Stack QA terisolasi di VPS** (`jalan-berdua-qa`): project, network, DB dan volume sendiri; port `127.0.0.1:18090` saja; tanpa tunnel; Turnstile testing key; `GIFT_PROVIDER=mock`; login uji lokal. Tidak menyentuh staging, situs lain, Nginx existing, firewall maupun SSH.
- **PHPUnit sekali pakai di VPS**: image dev + MariaDB 11.4 di network `jbtest`, dibatasi 2 CPU / 1,5 GB, dihapus setelah selesai.
- **Laptop**: hanya browser Edge (perangkat kamera/mikrofon palsu) lewat tunnel SSH. RAM laptop sangat terbatas (lihat §3.3).

## 3. Hasil pengujian

### 3.1 Backend & kualitas kode (release `f6ff260`)
| Pengujian | Hasil |
| --- | --- |
| PHPUnit lengkap (MariaDB 11.4) | **PASS**: 308 test / 2.725 assertion, 1 skipped (cek file game, karena hanya `backend/` disalin ke stack sekali pakai) |
| Pint | **PASS** |
| Larastan | **PASS** (0 error) |
| Doa-doa Baik: hanya teks yang disetujui publik, field aman (`name, avatar, text, at`), XSS dikembalikan sebagai data, tamu diblokir tidak tampil, sembunyikan oleh admin + audit, revisi tanpa persetujuan jadi privat, 10 per halaman + `nextPage`, terbaru dulu, tanpa voice/video | **PASS** (`PublicWishesTest`) |
| Batas kenangan baru (voice 10 dtk / 500 KB, video 5 dtk / 2 MB) termasuk penolakan berkas di atas batas | **PASS** (fixture diperbarui; lihat F-2) |
| Webhook paralel / duplikat / urutan acak, idempotensi checkout | **PASS** (`ConcurrentGiftTest`, proses PHP paralel sungguhan) |
| Guard lingkungan: production menolak boot dengan Sandbox/dev login; staging hanya `midtrans_sandbox` di host `staging.*` | **PASS** (`EnvironmentGuardTest`, `GiftProviderEnvironmentTest`) |

### 3.2 Staging `f6ff260` lewat internet (Cloudflare)
| Pengujian | Hasil |
| --- | --- |
| Backup terenkripsi sebelum deploy + verifikasi sha256 | **PASS** (`20261205T185539Z`, DB & storage OK) |
| Migrasi `public_wedding_wishes` | **PASS** |
| Game `/` tanpa password | **PASS** (200) |
| `GET /api/v1/wishes` | **PASS** (200, `Cache-Control: no-store, private`, data kosong) |
| `/admin` → login Google; aset dashboard `/build/a/*` | **PASS** (302 / 200) |
| Webhook Midtrans palsu | **PASS** (401) |
| `/.env`, `/storage/*` (tidak ada URL media publik), health dari luar | **PASS** (404 / 404 / 403) |
| Header keamanan: HSTS, CSP `frame-ancestors 'none'`, X-Frame-Options DENY, nosniff, Permissions-Policy (kamera/mikrofon hanya self), `X-Robots-Tag: noindex` | **PASS** |

### 3.3 Browser (stack QA, Edge, viewport HP 390×844, kamera/mikrofon palsu)
Skrip QA dijalankan sekali penuh. Tunnel SSH laptop kemudian dihentikan sistem karena memori laptop hampir habis. Langkah sebelum tunnel putus:

| Pengujian | Hasil |
| --- | --- |
| Unduhan awal sebelum suara diizinkan ≤ 1,5 MB | **PASS**: 1.126.583 B |
| Buat profil (Turnstile uji) & masuk game | **PASS** |
| Indikator rute disembunyikan di HP potret (progres di HUD) | **PASS** |
| Kontrol: jari dilepas di luar tombol → karakter berhenti | **PASS** |
| Rekaman tidak pernah muncul di API publik | **PASS** |
| Refresh di tengah permainan → "Lanjutkan" | **PASS** |
| Tanpa error JavaScript selama sesi HP | **PASS** |
| RSVP, Amplop (checkbox anonim), ucapan publik, rekam audio/video, offline→online, izin ditolak, dashboard, moderasi | **NOT TESTED**: selector skrip ad-hoc tidak cocok dengan alur berurutan (pos terkunci), lalu tunnel putus (`ERR_CONNECTION_REFUSED`). Bukan bukti bug aplikasi; alur yang sama dicakup suite E2E di bawah |
| **Suite Playwright lengkap** (93 test: regresi 4 ukuran, integrasi, kenangan, amplop, Phase 6.1, musik, CMS, admin) | **NOT TESTED**: run dihentikan sistem. 17 worker Edge crash `0xC0000142` (memori laptop habis), 73 tidak sempat jalan. Dua kegagalan yang sempat muncul berasal dari test usang (klik route bar yang memang disembunyikan di HP), sudah diperbaiki di `d3db759` |

Suite E2E kini bisa diarahkan ke stack QA VPS (`e2e/support/container.ts`, hanya `STAGE=qa|loadtest`). Run penuh perlu dijalankan ulang saat RAM laptop cukup (lihat §6).

### 3.4 Dipakai ulang dari Phase 7 (kode server/infra yang diuji tidak berubah sejak itu)
| Pengujian | Hasil *(Phase 7)* |
| --- | --- |
| Beban 50 VU / 2.000 tamu | PASS: 0 % error, p95 API 342 ms |
| Beban 100 VU | p95 1,57 dtk (dibatasi CPU 2 vCPU); error 0 % |
| Backup → hapus DB → restore | PASS (RESTORE MATCH, terenkripsi) |
| PHP-FPM ±41 MB/worker, slow query 0, body 2 MB → 413, `.env` → 404 | PASS |
| FPS: adaptive DPR | ±5 → ±31 FPS (CPU di-throttle) |

### 3.5 Kompatibilitas & perangkat nyata
| Pengujian | Hasil |
| --- | --- |
| Rekaman dari HP asli (staging, sebelum `f6ff260`) | Video MP4 H.264/AAC 913 KB 4,8 dtk dan audio WebM Opus 26 KB 6,7 dtk tersimpan dan ter-decode. Perangkat/OS persisnya tidak tercatat |
| Android Chrome, iPhone Safari, WhatsApp in-app browser pada `f6ff260` | **NOT TESTED**: wajib UAT owner (§6) |
| Google Login di staging oleh akun owner | **NOT TESTED** (perlu akun Google owner) |
| Pembayaran: Sandbox Midtrans via notifikasi asli ke staging | **NOT TESTED** (perlu aksi owner di dashboard Midtrans) |
| Transfer manual + review admin, tunai, anonim tidak bocor | PASS di PHPUnit; E2E **NOT TESTED** (lihat §3.3) |

## 4. Temuan

| ID | Prioritas | Temuan | Status |
| --- | --- | --- | --- |
| F-1 | P1 (prasyarat production) | **Backup otomatis belum terjadwal**: crontab user deploy kosong. Backup manual berfungsi | Terbuka: dipasang saat setup production (perubahan VPS, butuh persetujuan) |
| F-2 | P2 → diperbaiki | Fixture "terlalu besar" masih memakai batas lama (100/500 KB), sehingga test penolakan tidak lagi menguji batas baru | Diperbaiki `f6ff260` (fixture > 500 KB & > 2 MB, nama baru agar cache lama tidak terpakai) |
| F-3 | P3 → diperbaiki | Notifikasi pembayaran paralel: satu proses melaporkan status lama `pending` (data DB tetap benar) | Diperbaiki `f6ff260` (`GiftLedger::sync` me-refresh pada jalur dedupe) |
| F-4 | P2 | Nginx menyimpan IP container `app` saat start. Bila hanya `app` dibuat ulang, web membalas **502** sampai `web` di-restart (terjadi di stack QA) | Terbuka. Mitigasi: setiap deploy menjalankan `restart web` (sudah dilakukan di staging). Perbaikan permanen opsional: `resolver 127.0.0.11` + upstream variabel |
| F-5 | P3 → diperbaiki | Pint (urutan import) dan Larastan (tipe `public_at`, nullsafe) pada fitur Doa-doa Baik | Diperbaiki `f6ff260` |
| F-6 | P3 → diperbaiki | Test regresi HP mengklik route bar yang sengaja disembunyikan | Diperbaiki `d3db759` |

Tidak ada temuan keamanan baru. Tidak ada secret yang dicetak; `.env` tidak di-commit; tidak ada media atau nomor rekening di git.

## 5. Release blockers (sebelum production)

1. **UAT perangkat nyata** oleh owner di staging: Android Chrome, iPhone Safari, WhatsApp in-app browser (checklist §6).
2. **Suite Playwright lengkap** pada `f6ff260` (§3.3), dengan RAM cukup.
3. **Lisensi musik** Musik 1 & Musik 2. Tanpa lisensi, production memakai gamelan bawaan.
4. **Secret production**: tunnel token production (rotasi), Turnstile production, Google OAuth production (redirect URI production), `APP_KEY` baru, DB baru, `admin:create` untuk akun owner.
5. **Backup otomatis + salinan passphrase** di password manager owner (F-1).
6. **Pembayaran**: production tetap `GIFT_PROVIDER=none` (transfer manual + tunai). Midtrans production menunggu kelayakan merchant tertulis, QRIS aktif, rekening terverifikasi, dan uji notifikasi asli Sandbox ke staging.
7. Kebijakan retensi kenangan (ADR-039) disetujui tertulis.

## 6. Checklist UAT owner (staging, HP asli)
1. Buka tautan dari WhatsApp → film → judul → buat profil → sambutan → game (cek suara Musik 1 → Musik 2).
2. Kontrol: tekan-tahan, lepas di luar tombol; tidak ada pilihan teks/menu salin.
3. Pos 1–6 berurutan; RSVP tersimpan; galeri, video prewedding; acara + Google Maps; amplop (checkbox anonim ketuk kotak/teks).
4. Pos Ucapan: tulis ucapan dengan "tampilkan di Doa-doa Baik" → muncul; tanpa centang → tidak muncul; rekam voice note & video → "Terkirim".
5. Tolak izin mikrofon sekali → muncul petunjuk + "Coba lagi".
6. Matikan data sebentar saat kirim RSVP → pesan koneksi, nyalakan → berhasil.
7. Dashboard: login Google owner; Tamu, RSVP, Ucapan (sembunyikan/tampilkan Doa-doa Baik), Voice Note/Video bisa diputar, Laporan, Audit log.

## 7. Rollback
- Staging ke release sebelumnya: `ln -sfn releases/7003fa7 ~/jalan-berdua/app` lalu `up -d` dengan `RELEASE=7003fa7` dan `restart web`. Kolom `public_at`/`hidden_at` bersifat tambahan, sehingga kode lama tetap berjalan.
- Data: restore `20261205T185539Z` dengan `restore.sh … --yes-replace-staging`.
- Kode: `git revert f6ff260 d3db759`.

## 8. Perintah yang dijalankan (ringkas)
- VPS: `qa-phpunit.sh` (PHPUnit + Pint + Larastan, sekali pakai), `docker buildx build --builder jb-builder` (app/web `f6ff260`), `docker compose` stage `qa` (uji) & `staging` (backup → migrate → up → restart web), smoke `curl` publik.
- Laptop: `qa.cjs` (Edge, tunnel SSH), `npx playwright test` (dihentikan sistem, memori laptop).
