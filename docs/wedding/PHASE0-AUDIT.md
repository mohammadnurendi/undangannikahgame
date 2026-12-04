# Phase 0 — Audit repository & rencana implementasi

Tanggal: 2026-12-04 · Branch: `RendiGantengBanget/jalan-berdua-project-setup` (worktree) · HEAD `30aa4e6` · Status: **menunggu persetujuan Product Owner**

## 1. Kondisi repository

- Satu commit (`30aa4e6 Initial commit`). Tidak ada `package.json`, lockfile, `.gitignore`, test, atau CI.
- Dev kit (`CLAUDE.md`, `docs/wedding/`, `.claude/skills/`) hanya ada sebagai file **untracked** di `F:\forwedding` (checkout `main`). Dev kit ini sudah disalin (identik, diverifikasi dengan `diff -r`) ke worktree ini, tetapi belum di-commit.
- Frontend aktif ada di `sites/rifqi-nadzhifah-game/dist/`: statis, tanpa build, berukuran 1,66 MB dengan 33 file. `.openai/hosting.json` menunjuk hosting statis untuk `dist`.
- `_arsip/` dan `assets/` tidak disentuh.

## 2. Arsitektur game (yang dipertahankan)

Urutan script di `index.html`, semuanya `defer` dan berupa IIFE global tanpa modul:

| Lapis | File | Ekspor global |
| --- | --- | --- |
| Data | `config.js`, `js/data/{stations,animation-data,cerita,sambutan}.js` | `WEDDING_CONFIG`, `WEDDING_STATIONS`, `WEDDING_ANIMATION_DATA`, `WEDDING_STORY`, `WEDDING_GREETING` |
| Mesin | `musik.js` (gamelan Web Audio), `seni.js`, `film.js`, `game.js`, `pemutar-sambutan.js` | `WeddingMusic`, `WeddingArt`, `WeddingFilm`, `WeddingGame {init, attract, cutscene, setSpeaker, focusStation, pause}`, `WeddingIntro` |
| Alur | `app.js` | — (film → judul → sambutan → game, dialog 6 pos) |

**Kontrak event antara `game.js` dan `app.js`.** Ini adalah titik integrasi Phase 3:
- `game.js` → `open-station {id}` → `app.js` membuka dialog lewat `RENDERERS[id]`.
- `app.js` → `station-visited {id}` → `game.js` memanggil `flagVisited` (membuka penjaga dan stempel "Selesai").
- `location-change`, `sound-change` bersifat informatif.

**Guard berurutan** (`game.js:160 wall()`, `:1241 goToStation`): pos terkunci bila ada pos ber-`guard` sebelumnya yang belum dikunjungi. Klik pos terkunci akan mengarahkan tamu ke pos yang belum selesai. Pos 1–5 memiliki `guard`, sedangkan Pelaminan tidak. RSVP baru dianggap selesai setelah formulirnya di-submit (`app.js:206,253`); pos lain selesai begitu dibuka. **Server Phase 3 harus memakai aturan yang sama persis.**

**State lokal** (seluruhnya `localStorage`, `app.js:16`): `rifqi-nadzhifah:{profile,progress,rsvp,wishes}:v1`, ditambah preferensi mute di `musik.js`. Belum ada `fetch`, IndexedDB, maupun backend.

**Keamanan frontend:** semua teks dinamis diisi lewat `textContent` / `element()`. Satu-satunya `innerHTML` (`game.js:1298`) berisi template statis, sehingga konten dari CMS nanti aman dari XSS selama pola ini dipertahankan. URL galeri dan Maps sudah divalidasi dengan allowlist (`app.js:259,347`).

## 3. Baseline runtime (dijalankan, bukan dari membaca kode)

Perintah: `python -m http.server 8765` di `dist/`, lalu skrip Playwright (`playwright-core` 1.49.1 di scratchpad, **tidak** ditambahkan ke repo) yang memakai Microsoft Edge headless. Viewport yang diuji: 360×640, 390×844, 844×390 (touch, DPR 2) dan 1366×768.

| Pemeriksaan | Hasil (keempat viewport) |
| --- | --- |
| Film autoplay → Lewati → layar judul | ✅ |
| Nama kosong ditolak ("Isi namamu…") | ✅ |
| Mulai → sambutan → game | ✅ |
| Klik pos 03 (terkunci) di peta | ✅ dialihkan ke Buku Tamu, toast "Selesaikan Pos 01 · Buku Tamu dulu, ya." |
| RSVP disimpan | ✅ "Tersimpan di perangkat ini. Belum dikirim ke mempelai." Progres 1/6 |
| Refresh | Film diputar ulang, progres 1/6 dipulihkan, nama terisi otomatis |
| Error JS / request gagal | 0 / 0. Ada 4 peringatan `AudioContext` (wajar karena kebijakan autoplay) |
| Byte terunduh (tanpa kompresi, karena server Python tidak memakai gzip) | lokal 1.294.700 B + eksternal (Google Fonts) 41.519 B = **1,34 MB** dari 63 request |
| FPS | 93–140 fps headless tanpa batas vsync di PC. **Tidak mewakili ponsel**, belum ada uji perangkat nyata |

Screenshot tersimpan di scratchpad sesi (`…/scratchpad/baseline/shots/`). Karena bersifat sementara, skrip ini akan dijadikan test regresi permanen di `e2e/` pada Phase 1.

## 4. Temuan & risiko

| # | Tingkat | Temuan | Rencana |
| --- | --- | --- | --- |
| R1 | Tinggi | Semua RSVP, ucapan, dan progres hanya tersimpan di perangkat tamu; tidak ada yang sampai ke mempelai (`appMode: 'prototype'`) | Phase 1–4 |
| R2 | Tinggi | Dev kit tidak ter-*version* di `main` | Sudah disalin ke branch ini; **commit butuh persetujuanmu** |
| R3 | Tinggi | Sisa anggaran payload kecil: 1,34 MB (belum dikompresi) dari target 1,5 MB. Gambar mendominasi (973 KB; `couple-idle.webp` 259 KB) | Kode baru (API client, perekam) wajib di-*lazy-load*; ukur ulang dengan gzip/brotli di Phase 7 |
| R4 | Tinggi | Kelayakan merchant Midtrans untuk hadiah pernikahan belum terkonfirmasi | Phase 5: hanya mock/sandbox |
| R5 | Tinggi (konten) | Suara sambutan masih TTS sementara. Tanggal, lokasi, galeri, dan rekening kosong ("menyusul") | Bukan tugas engineering; menjadi pemblokir peluncuran, diisi lewat CMS |
| R6 | Sedang | Nama pengantin di-*hardcode* di 7 file: `index.html` (title/OG/logo), `app.js` (kartu pelaminan, alt), `pemutar-sambutan.js:9`, `film.js:71` (teks bab duplikat sebagai *fallback*), `cerita.js`, `sambutan.js`, `stations.js` | Phase 6 |
| R7 | Sedang | Batas RSVP 5 orang di-*hardcode* di `app.js:218,247` | Phase 3: ambil dari konfigurasi/server |
| R8 | Sedang | UI: di 360×640 tombol "Tutup" menutupi isi form; di 844×390 pesan status setelah simpan berada di luar layar (tamu tidak melihat konfirmasi, padahal nanti pesan itu berarti "terkirim ke server"); di lanskap, hint papan pos terpotong di bawah HUD; "Laki-laki" terpecah dua baris di 360 | Phase 3 (menyentuh dialog yang sama) |
| R9 | Sedang | Pos Ucapan menampilkan daftar ucapan di perangkat ini. Dengan backend, ucapan tamu lain tidak boleh tampil (tidak ada daftar tamu publik) | Keputusan Q2 |
| R10 | Sedang | Hosting statis (`.openai/hosting.json`) tidak bisa melayani API same-origin | Phase 8: proxy di VPS |
| R11 | Sedang | Google Fonts eksternal: masalah CSP, privasi, dan mode offline | Phase 7: *self-host* woff2 (±41 KB) |
| R12 | Sedang | Tidak ada `.gitignore`. DB, media, dan `.env` bisa ikut ter-commit | Phase 1 langkah pertama |
| R13 | Rendah | Pengukuran FPS di headless tidak mewakili perangkat nyata | Phase 7: Android/iOS nyata bila ada |

## 5. Keputusan arsitektur (ADR ringkas)

> **Superseded 2026-12-04:** ADR-1…6 di bawah (Node/Fastify/SQLite) digantikan oleh Laravel + MariaDB atas keputusan Product Owner. Lihat `DECISIONS.md` ADR-007 dst. ADR-5 (aturan progresi server) tetap berlaku isinya. Temuan audit, risiko dan baseline tetap berlaku.

- **ADR-1 Runtime:** Node.js 24 LTS (v24.22.0 terpasang). Dipin lewat `.nvmrc` dan `engines`. Status LTS dan EOL diverifikasi ulang di nodejs.org saat Phase 1.
- **ADR-2 Struktur:** npm workspaces dengan satu lockfile.
  ```
  backend/      Fastify + TS strict (src/routes, src/db/schema.ts, migrations/, test/)
  dashboard/    React + Vite + TS + Tailwind/shadcn (origin & cookie terpisah)
  e2e/          Playwright: regresi game + integrasi
  sites/rifqi-nadzhifah-game/dist/   game yang ada (+ js/api.js di Phase 3, tanpa build)
  deployment/   hanya Phase 8
  ```
  Saat dev, backend menyajikan `dist/` secara same-origin di `/` dan API di `/api/v1`, sedangkan dashboard berjalan di port Vite sendiri dengan proxy ke `/api/v1/admin`.
- **ADR-3 Data:** Drizzle + `better-sqlite3` (WAL, `foreign_keys=ON`, `busy_timeout`). Migrasi berversi dengan skrip *down* manual. Media disimpan di disk, bukan sebagai BLOB. DB uji terisolasi per test.
- **ADR-4 Dependensi (versi stabil dicek dengan `npm view` saat dipasang, lalu dikunci di lockfile):** `fastify`, `@fastify/{cookie,rate-limit,helmet,csrf-protection,static,swagger}`, `@sinclair/typebox` (satu sumber untuk JSON Schema dan tipe TS), `drizzle-orm`, `better-sqlite3`, `@node-rs/argon2` (prebuilt, tanpa node-gyp di Windows). **TOTP ditulis sendiri dengan `node:crypto`** (RFC 6238, ±40 baris, diuji dengan vektor RFC) sehingga tidak butuh library. Test backend memakai `node:test` + `fastify.inject` (tanpa Vitest). Dev: `typescript`, `tsx`, `drizzle-kit`, `@playwright/test`. `@fastify/multipart` baru masuk Phase 4. `ffprobe` 7.1.1 dan Docker 28 sudah tersedia di mesin ini.
- **ADR-5 Progresi server:** pos *i* boleh dikunjungi bila setiap pos ber-`guard` dengan indeks < *i* sudah selesai. RSVP baru selesai jika baris `rsvps` ada. Aturan ini sama dengan `wall()` di `game.js`, dan ID pos tetap enam: `rsvp, gallery, event, gift, wishes, couple`.
- **ADR-6 Integrasi game:** tambah `js/api.js` kecil sebelum `app.js`. `app.js` mengganti `writeStorage` dengan panggilan API, dan `localStorage` hanya dipakai sebagai cache tampilan. Pesan sukses baru muncul setelah respons 2xx. Engine (`game.js`, `film.js`, dan lainnya) tidak diubah kecuali hal yang benar-benar perlu, misalnya `pause` saat merekam.

### Skema Phase 1 (tabel lain menyusul per phase, mengikuti ARCHITECTURE.md)
`browser_sessions`, `guest_profiles` (kuota 3 profil per sesi dicek atomik dalam satu transaksi `BEGIN IMMEDIATE`), `admin_users`, `admin_sessions`, `recovery_codes`, `audit_events`, `idempotency_keys`. Phase 3: `rsvps`, `rsvp_history`, `game_runs`, `station_progress`. Phase 4: `memories`, `memory_versions`, `storage_reservations`. Phase 5: `gifts`, `gift_events`, `gift_corrections`. Phase 6: `content_versions`, `assets`.

### Route Phase 1
`GET /api/v1/health` · `POST /session` · `GET/POST /profiles` · `POST /profiles/:id/select` · `GET/PATCH /me` · `POST /admin/auth/login`, `/admin/auth/totp`, `/admin/auth/recovery`, `/admin/auth/logout` · `GET /admin/me` · OpenAPI di `/api/v1/docs` (dev saja). Bentuk error: `{code, message, requestId, fieldErrors?}`.

## 6. Rencana per phase (setiap phase berhenti di gate)

| Phase | Isi | Test utama | Gate |
| --- | --- | --- | --- |
| 1 Foundation | `.gitignore`, `.nvmrc`, workspaces, `.env.example`; backend, migrasi, sesi tamu dan kuota 3 profil; admin Argon2id + TOTP wajib + recovery code ber-hash; CSRF, Origin check, rate limit, audit, seed dev terisolasi, OpenAPI, health; `e2e/` baseline game (skrip di atas) | cross-session ditolak; 4 request profil paralel → tepat 1 gagal 409; replay TOTP dan recovery code ditolak; login di-*throttle*; flag cookie produksi; regresi game tetap hijau | hasil test, tanpa bypass |
| 2 Dashboard inti | shell React light/dark responsif, overview dengan data nyata, Tamu, RSVP, filter, export CSV (anti formula injection), UI audit | navigasi, keyboard, mobile, export | screenshot + review |
| 3 Integrasi game | `api.js`, pemilih/pembuat profil (maks. 3) di layar judul, RSVP dan progres ke server, replay, perbaikan R7 dan R8 | refresh, respons hilang, urutan pos dari server, batas, perbandingan alur lama vs baru | demo alur |
| 4 Kenangan | teks/suara/video, draft IndexedDB, idempotency, validasi ffprobe, streaming Range privat, ZIP STORE | oversize/korup/MIME palsu, retry, upload bersamaan, disk penuh, izin ditolak | demo rekam + ZIP |
| 5 Hadiah | transfer manual + review, tunai, koreksi append-only, adapter mock + sandbox berlabel jelas | webhook palsu/duplikat/tidak berurutan, manipulasi nominal, kebocoran data anonim | tanpa live |
| 6 CMS | draft/preview/publish/rollback, refactor nama hardcode (R6) | config rusak, publish race, rollback | demo preview nyata |
| 7 Hardening | review keamanan independen, *self-host* font, ukuran transfer terkompresi, load test 10/50/100 lokal, 2.000 profil sintetis | target p95 <500 ms | tanpa risiko kritis/tinggi |
| 8 Deploy | hanya setelah persetujuan eksplisit | — | — |

## 7. Yang belum diverifikasi
Perangkat nyata (Android/iOS, WebView WhatsApp/Instagram), byte transfer terkompresi, versi terbaru dependensi, prebuilt `better-sqlite3` dan `@node-rs/argon2` untuk Node 24 di Windows (dicek saat dipasang), kelayakan merchant Midtrans, dan spesifikasi VPS.

## 8. Keputusan yang dibutuhkan dari Product Owner
Lihat bagian "Keputusan diperlukan" di `STATUS.md`.
