# Development status

## 2026-12-05 · Phase 3 (Game Integration) selesai · menunggu review gate
Phase 2.1 disetujui (Google OAuth sungguhan tetap wajib diuji sebelum production). Branch sama, tanpa push/merge/deploy. `assets/`, `_arsip/`, `film.js`, `musik.js`, `seni.js`, `pemutar-sambutan.js` tidak diubah; `game.js` hanya +19 baris (dua hook).

### Implementasi
- **Game (vanilla, tanpa library):** `js/api.js` (fetch, timeout 12 s, CSRF di memori, retry ≤3 dengan backoff hanya untuk GET/idempoten/Idempotency-Key, `X-Guest-Profile`), `js/tamu.js` (sesi, profil, antrean kunjungan pos per profil, draf per profil TTL 24 jam, Turnstile lazy-load), `js/app.js` (layar judul 3 keadaan: memuat/galat → daftar profil → formulir; Buku Tamu ke API; Ucapan = draf lokal berlabel belum terkirim; indikator simpan di HUD; tombol "Ganti profil" di HUD), `game.js` (`setProgress`, `init({resumeAt})`), CSS untuk pemilih profil & indikator.
- **Alur tamu:** film tetap autoplay & bisa dilewati → tamu baru: nama + karakter → profil server (Idempotency-Key, tombol terkunci saat proses) → sambutan otomatis (pertama kali saja) → taman. Tamu kembali: daftar profil sesi ini (maks. sesuai pengaturan) dengan progres, **Lanjutkan perjalanan** (langsung ke pos berikutnya), **Main ulang dari awal** (konfirmasi; hanya progres), **Putar ulang sambutan**, **Putar kisah**, **+ Buat profil tamu baru** / pesan ramah bila batas tercapai. Tidak pernah membuat profil otomatis.
- **Server:** migrasi `2026_12_06_000001_create_station_visits_table` (kolom perjalanan di `guest_profiles` + tabel `station_visits`), `App\Guest\GameProgress` (aturan prefix sama dengan `wall()`, kunci baris profil, Buku Tamu butuh RSVP kecuali RSVP ditutup), endpoint `GET /me/progress`, `POST /me/progress/visit`, `POST /me/progress/intro`, `POST /me/replay`; profil membawa `progress`; `POST /session` membawa `turnstileSiteKey`; `X-Guest-Profile` → 409 PROFILE_CHANGED; Idempotency sebelum Turnstile pada `POST /profiles` (ADR-026..031).
- **Dashboard:** Overview panel "Perjalanan game" (mulai, sampai Pelaminan, jumlah profil per pos; data asli), aktivitas terbaru + "Tamu menyelesaikan perjalanan"; Data Tamu kolom & filter Perjalanan (belum mulai/sedang berjalan/sampai Pelaminan), export CSV +2 kolom; Detail Tamu bagian "Perjalanan game" (6 pos + waktu, main ke-n, mulai, selesai pertama, sambutan). "Progres game · Phase 3" dihapus dari "Segera hadir". Data demo kini berisi perjalanan sesuai aturan.
- **Dev:** `docker/dev/game-router.php` menyajikan game di `/` (satu origin dengan `/api/v1` dan `/admin`, CSP rencana Nginx); worker queue `restart: unless-stopped`.
- **Perbaikan mobile (R7/R8 Phase 0):** batas jumlah orang dari server; tombol Tutup tidak lagi menutupi formulir di 360×640; pesan hasil kirim di-scroll ke dalam layar (diuji `toBeInViewport` di 844×390); "Laki-laki" tidak terpotong; tombol judul tidak menimpa kartu di lanskap; indikator simpan tidak tertutup peta di layar sempit; `interactive-widget=resizes-content` agar keyboard virtual Android mengecilkan layout, bukan menutupi dialog.

### Perintah & hasil (putaran final, dijalankan)
| Pemeriksaan | Hasil |
| --- | --- |
| Pint / Larastan level 7 | PASS / PASS (0 error) |
| PHPUnit (MariaDB, user `wedding_test`) | PASS **192 test / 1437 assertion** (170 lama + 22 baru: progres 14, paralel 2, dashboard 5, Turnstile-replay 1) |
| TypeScript / lint+format / build dashboard | PASS / PASS / PASS |
| composer audit, npm audit (backend, e2e) | PASS (0 kerentanan) |
| Playwright regresi game 360×640, 390×844, 844×390, desktop | PASS 4/4 (film, judul, profil server, sambutan, kontrol keyboard, tombol suara, guard berurutan, RSVP, refresh → tamu kembali; tanpa error konsol/CSP) |
| Playwright integrasi game↔API↔dashboard, desktop + 360×640 | PASS 20/20 (10 skenario × 2) |
| Playwright ukuran unduhan awal | PASS (≤1,5 MB) |
| Playwright admin (login pertama + review visual 8 halaman × 5 ukuran × 2 tema) | PASS 3/3 |

Skenario integrasi: perjalanan lengkap tanpa hadiah/kenangan → tampil di Data Tamu/Detail/RSVP dashboard; tiga profil + ganti profil + batas (UI & API langsung 409) + draf tidak bocor; main ulang tanpa kehilangan RSVP; RSVP gagal → input & draf bertahan setelah refresh → berhasil; respons hilang setelah server menyimpan → retry otomatis tanpa duplikat; koneksi lambat + klik ganda (profil & RSVP) tanpa duplikat; offline saat berjalan → status jelas → terkirim saat online; sesi diblokir → ditolak di dialog & layar judul; cookie hilang → sesi baru jujur; manipulasi progres (lompat pos, tanpa RSVP, tanpa CSRF, profil lain) ditolak; RSVP ditutup → tetap bisa lanjut.

**Ukuran unduhan awal** (sampai layar judul, tanpa gzip, server statis yang sama): sebelum 1.311.882 B / 29 request → sesudah 1.346.436 B / 32 request (+34,5 KB mentah ≈ +10 KB gzip: `api.js` 2,3 KB, `tamu.js` 2,8 KB, `app.js` +3,3 KB gzip). Disajikan same-origin lewat Docker: 1.325.608 B. Tidak ada bundle dashboard, polling, atau request per frame; sinkronisasi hanya saat pos pertama kali dibuka.

Screenshot (lokal, gitignore, data demo/uji): `e2e/artifacts/game-{360x640,390x844,844x390,desktop}-{01-film,02-title,03-game,04-rsvp-saved,05-returning}.png`, `game-integration-{desktop,360}-{10-buku-tamu,11-rsvp-berhasil,12-progres,13-pelaminan,14-pilih-profil-batas,15-rsvp-gagal,16-rsvp-mengirim,17-koneksi-terputus,18-sesi-diblokir,19-rsvp-ditutup,20-dashboard-data-tamu,21-dashboard-detail-tamu,22-dashboard-rsvp-dari-game}.png`, `review/*` (dashboard).

### Temuan selama Phase 3 (sudah ditangani)
- Python di Windows menulis CRLF → semua file dinormalkan ke LF (index git LF).
- Bundle dashboard basi saat E2E pertama → `npm run build` termasuk di checklist.
- Klik peta saat layar masih memudar hanya mengantar tanpa membuka pos (perilaku game asli) → test menunggu toast "Wilujeng sumping"; engine tidak diubah.
- Review visual admin mengharapkan DB kosong → kini membersihkan tamu "Uji E2E" lebih dulu.

### Risiko & keterbatasan
- Profil/sesi tetap bukan identitas orang/HP; hapus cookie = sesi baru. Turnstile sudah didukung di game & server tetapi **belum diuji dengan kunci Cloudflare** (hanya PHPUnit dengan HTTP palsu).
- Progres pos ditampilkan terbuka di layar sebelum server mengonfirmasi agar tamu tidak terkunci saat offline; statusnya jujur di HUD dan antrean dikirim ulang. Bila tamu menutup tab saat offline, antrean dikirim saat profil itu dibuka lagi di browser yang sama.
- Pos Ucapan & Amplop belum mengirim apa pun (Phase 4/5); Ucapan hanya draf lokal berlabel.
- Ganti profil di tengah permainan memuat ulang halaman (film dilewati otomatis).
- FPS/perangkat nyata, Safari/iOS, WebView WhatsApp/Instagram belum diuji (hanya emulasi Edge). `interactive-widget` belum diverifikasi di Android sungguhan.
- Google Fonts masih eksternal (R11, Phase 7).

### Keputusan diperlukan
1. Setujui Phase 3 dan lanjut Phase 4 (Ucapan: teks, voice note 10 s/100 KB, video 5 s/500 KB, draf IndexedDB, kuota & ganti versi, ZIP).
2. Kunci Turnstile (boleh kunci uji Cloudflare dulu) bila ingin diuji sebelum production.

### Rollback
Commit Phase 3 terpisah (`git revert` per commit). Migrasi: `php artisan migrate:rollback --step=1` (menghapus `station_visits` & kolom perjalanan; RSVP/profil tetap). Compose: kembalikan perintah `app` ke router Laravel bawaan.

## 2026-12-05 · Phase 2.1 (Login with Google) selesai · menunggu review gate
- Login admin utama: Google (Socialite 5.33, scope openid/email/profile, whitelist `admin:create`, tautan `sub` sekali via email terverifikasi, token tidak disimpan, tanpa TOTP). Cadangan password + TOTP dan semua command pemulihan tetap ada; baru: `admin:unlink-google`, `admin:create --with-password`.
- Akun testing lokal tanpa TOTP (`WEDDING_DEV_LOGIN`, hanya APP_ENV=local; production menolak boot). Autentikasi ulang: Google `sub` sama / password / akun testing lokal.
- Hasil: Pint PASS, Larastan PASS, PHPUnit **170 passed** (19 test Google baru), TypeScript/lint/build PASS, composer & npm audit 0 kerentanan, Playwright 7/7 PASS (game 4 ukuran, cadangan password+2FA, review visual 8 halaman × 5 ukuran × 2 tema).
- **Belum diuji:** login Google sungguhan end-to-end (belum ada OAuth client; diuji dengan `Socialite::fake` + validasi state asli). Screenshot login dengan tombol Google diambil memakai client ID dummy sementara, lalu dikembalikan kosong.
- Keterbatasan: Google tidak bisa dipaksa meminta password ulang saat konfirmasi (ADR-025).
- Panduan: `GOOGLE_OAUTH.md`. Keputusan: ADR-023..025.
- Keputusan diperlukan: setujui Phase 2.1; buat OAuth client Google (lihat panduan) agar login Google bisa diuji langsung.

## 2026-12-05 · Phase 2 (Wedding Management Dashboard) selesai · menunggu review gate
- **Branch:** `RendiGantengBanget/jalan-berdua-project-setup` (worktree). Tidak ada push/merge/deploy. Game, `assets/`, `_arsip/` tidak diubah.
- **Catatan Phase 1 diselesaikan:** user MariaDB khusus test `wedding_test` (ADR-019; dibuktikan ERROR 1044 dua arah), pengaman TestCase env+DB+user, artefak sensitif lokal dihapus (screenshot QR/secret TOTP, trace, akun uji lama, dump backup sisa), trace Playwright admin dimatikan, runbook tindakan sensitif (`ADMIN_RUNBOOK.md`), `admin:reset-password` kini meminta konfirmasi.

### Menu yang berfungsi
Overview, Data Tamu (+ Detail Tamu), RSVP, Laporan & Export, Pengaturan, Keamanan, Audit Log. Menu lain tampil nonaktif berlabel P4/P5/P6/P7/Opsi (Check-in).

### Implementasi
- Migrasi `2026_12_05_000001_create_guest_management_tables`: `rsvps`, `rsvp_history` (append-only), kolom blokir profil/sesi, `name_key`, `last_seen_at`, `is_demo`, default setting baru. Rollback teruji (`migrate:reset`).
- API tamu: `GET/PUT /api/v1/me/rsvp` (upsert idempoten, batas dari pengaturan, 409 RSVP_CLOSED, blokir ditegakkan server). Game belum memakainya (Phase 3).
- Admin (Policy per route): overview metrik nyata + periode 7/30/90 hari, tren harian WIB, distribusi status; Data Tamu (cari nama/Guest ID, filter status/RSVP/sumber/nama sama/tanggal, sort, paginasi ≤100, kartu di HP/tablet); Detail Tamu (profil, RSVP + riwayat, sesi + dampak blokir, aktivitas, bagian phase berikutnya berlabel); blokir/buka profil & sesi dengan konfirmasi + alasan + audit; RSVP (ringkasan, filter, edit admin teraudit); Pengaturan (4 nilai bertipe, plafon aman, tampilan dampak, tidak mengubah data lama); Audit Log (cari, aksi, aktor, admin, tanggal, detail metadata, export, tanpa ubah/hapus); Laporan & Export (CSV UTF-8 BOM, pemisah koma/titik koma, anti formula injection, streaming, konfirmasi password, audit).
- Data demo: `php artisan wedding:demo-data [--profiles=N] [--clear]`, ditolak di production, hanya menghapus data bertanda demo.
- Keamanan tambahan: `Cache-Control: no-store, private` untuk `/admin` & `/api`, validasi allowlist filter/sort/per_page, mass-assignment `$guarded`, query tanpa N+1 (jumlah query konstan diuji).

### Perintah & hasil (putaran final)
| Pemeriksaan | Hasil |
| --- | --- |
| Pint | PASS (129 file) |
| Larastan level 7 | PASS (0 error) |
| PHPUnit (MariaDB, user `wedding_test`) | PASS 151 test / 1063 assertion (97 Phase 1 + 54 Phase 2) |
| TypeScript / lint+format / build | PASS / PASS / PASS |
| composer audit, npm audit (backend, e2e) | PASS (0 kerentanan) |
| Playwright regresi game 4 ukuran | PASS 4/4 |
| Playwright login pertama admin | PASS 1/1 |
| Playwright review visual (7 halaman × 1440, 1366, 768, 390, 360 × terang/gelap, + login) | PASS 2/2, tanpa horizontal overflow |

Skala 2.000 profil (PHPUnit, MariaDB lokal Docker di PC dev — bukan VPS, bukan uji beban): Overview 116 ms/9 query, Data Tamu 96 ms/2 query, filter duplikat 97 ms/2 query, RSVP 104 ms/5 query, Audit 76 ms/3 query, export 2.000 baris 266 ms. Pembuatan 2.000 profil demo ±2 detik.

Bundle (gzip): vendor React+Inertia (`wayfinder-*.js`) 121,8 KB, app shell 49,7 KB, CSS 14,5 KB, Overview + Recharts 120,7 KB (hanya di Overview), Data Tamu 3,6 KB, RSVP 3,7 KB, Detail 7,0 KB, Audit 3,2 KB, Pengaturan 2,5 KB, Laporan 2,4 KB. Game tidak memuat apa pun dari dashboard.

Screenshot review (lokal, gitignore, hanya data demo): `e2e/artifacts/review/{1440x900,1366x768,768x1024,390x844,360x640}-{light,dark}-{overview,data-tamu,detail-tamu,rsvp,pengaturan,audit-log,laporan,login}.png`, `empty-1366-*.png`, `390x844-light-drawer.png`.

### Temuan selama Phase 2 (sudah ditangani)
- Filter tanggal meluap dari toolbar di 390px → komponen `DateRange`.
- Tablet 768px: tabel terlalu sempit dengan sidebar → tampilan kartu sampai 1024px.
- Data demo membuat hampir semua baris "Nama sama" → kumpulan nama diperluas, ±4% duplikat disengaja.
- Panel aktivitas Overview kosong untuk data yang tidak lewat audit → sumber dari profil & riwayat RSVP.
- Catatan Phase 1 "bundle Wayfinder 390 KB" keliru: chunk itu vendor React/Inertia (ADR-022).
- Test E2E 2FA memakai teks yang juga ada di banner → menunggu respons server + teks spesifik.

### Risiko & keterbatasan
- Batas profil per sesi browser bukan identifikasi HP/orang; blokir sesi bisa dihindari dengan menghapus cookie (Turnstile belum dikonfigurasi).
- Kata pencarian (bisa berisi nama) ada di URL admin (ADR-020); access log Nginx Phase 8 harus tanpa query string.
- Audit log append-only di tingkat aplikasi saja; admin DB/VPS tetap bisa mengubah (ADMIN_RUNBOOK.md).
- "Terakhir terlihat" dicatat paling sering tiap 10 menit (hemat tulis DB).
- Angka performa dari PC dev; uji beban & perangkat nyata belum (Phase 7). Review visual memakai Edge headless; belum diuji Safari/iOS.
- Check-in belum dijadwalkan di roadmap (ditandai "Opsi").

### Keputusan diperlukan
1. Setujui Phase 2 dan lanjut Phase 3 (integrasi game: profil ≤3, RSVP & progres ke API, guard berurutan di server, sambutan pertama kali + putar ulang, perbaikan dialog layar kecil)?
2. Apakah Check-in perlu dijadwalkan (mis. bersama Phase 5/7) atau tetap opsional?

### Rollback
Commit Phase 2 terpisah di branch ini (`git revert` per commit). Migrasi Phase 2 bisa di-rollback (`php artisan migrate:rollback --step=1`). Data demo dihapus dengan `wedding:demo-data --clear`.

## 2026-12-04 · Phase 1 (Foundation, Laravel) selesai · menunggu review gate
- **Branch:** `RendiGantengBanget/jalan-berdua-project-setup` (worktree). Tidak ada push/merge ke `main`.
- **Stack terverifikasi:** PHP 8.5.13 (Docker), Laravel 13.45.0, Fortify 1.37, Inertia 3, React 19, Tailwind 4, MariaDB 11.4 LTS, PHPUnit 12, Playwright 1.65.1 (Edge terpasang), Node 24. Lockfile: `backend/composer.lock`, `backend/package-lock.json`, `e2e/package-lock.json`. Alasan versi: DECISIONS.md ADR-008.
- **Game:** tidak diubah (`git diff -- sites assets _arsip` kosong).

### Yang berjalan
- Docker dev env (`compose.yaml`, `docker/dev/`): app, MariaDB (tidak dibuka ke host), queue worker database, scheduler; DB terpisah `wedding_testing` & `wedding_restore_drill`.
- API `/api/v1`: `GET health`, `POST session`, `GET/POST profiles`, `POST profiles/{id}/select`, `GET/PATCH me`. Error envelope `{code,message,requestId,fieldErrors?}`, header `X-Request-Id`.
- Sesi tamu: cookie opaque `jb_guest` (`__Host-` + Secure di produksi), HttpOnly, SameSite=Lax; DB hanya menyimpan SHA-256. Guard `guest_session` terpisah dari sesi admin. CSRF tamu: Fetch-Metadata/Origin + token HMAC. Kuota 3 profil dengan `SELECT … FOR UPDATE`. Idempotency-Key. Turnstile server-side (nonaktif bila secret kosong; fail-closed bila aktif).
- Admin: Fortify login di `/admin/login`; registrasi, reset email, verifikasi email, passkeys **tidak ada**. Argon2id, TOTP wajib + recovery code sekali pakai (terenkripsi), replay TOTP ditolak, remember-me diabaikan, 2FA tidak bisa dimatikan dari UI, ganti password paksa untuk akun baru/reset, sesi idle 60 menit + absolut 12 jam, konfirmasi password 15 menit, "keluar dari semua perangkat", throttling login/2FA ter-audit. CLI: `admin:create`, `admin:reset-password`, `admin:reset-2fa`, `wedding:backup-database`.
- Dashboard: shell Inertia (light/dark, responsif, Bahasa Indonesia), Overview dan Audit Log dengan data nyata, Keamanan/Profil/Tampilan. 18 menu fase berikutnya tampil nonaktif berlabel P2–P7 (bukan link).
- Keamanan platform: security headers + CSP nonce (HTML) / deny-all (JSON), trusted proxies dari env, batas body JSON 16 KB, rate limit per sesi & per IP (toleran NAT venue), log JSON dengan redaksi secret, audit log append-only, validasi env produksi (boot gagal bila tidak aman).

### Perintah yang dijalankan & hasil (putaran final)
| Pemeriksaan | Perintah | Hasil |
| --- | --- | --- |
| PHP format | `vendor/bin/pint --test` | PASS (94 file) |
| Static analysis | `vendor/bin/phpstan analyse` (Larastan level 7) | PASS (0 error) |
| Backend test | `php artisan test` (MariaDB `wedding_testing`) | PASS 97 test / 579 assertion (stabil 3× berturut-turut) |
| TypeScript | `npm run types:check` | PASS |
| Lint + format FE | `npm run check` (vite-plus/oxlint) | PASS |
| Build FE | `npm run build` | PASS |
| Audit dependensi | `composer audit`, `npm audit` (backend & e2e) | PASS (0 kerentanan) |
| Regresi game | `npx playwright test` — 360×640, 390×844, 844×390, 1366×768 | PASS 4/4 |
| Alur admin E2E | login → ganti password → enrol 2FA → overview → audit → dark → logout → login+TOTP → 390px | PASS 1/1 (dengan akun uji dev); SKIPPED otomatis tanpa kredensial |

Cakupan test PHPUnit: migrasi fresh + rollback/reapply, InnoDB/utf8mb4/UTC, constraint (unique, FK, enum strict, restrict), rollback transaksi, sesi tamu (buat/lanjut/kedaluwarsa/diblokir/cookie flags), 3 profil + 8 proses paralel → tepat 3, IDOR lintas sesi, validasi input, CSRF/Origin, idempotency, Turnstile, registrasi tidak ada, login benar/salah, enrol 2FA, TOTP benar/salah/kedaluwarsa/replay, recovery sekali pakai, fixation, regenerasi sesi, idle/absolut, revoke, logout, CSRF admin (diaktifkan paksa), rate limit, otorisasi, redaksi log & audit, error envelope, header keamanan, queue database, backup → restore → checksum identik, env guard.

Screenshot (lokal, di-gitignore): `e2e/artifacts/admin-desktop-01-login.png` … `09-sidebar-drawer-390.png`, `e2e/artifacts/game-*.png`.

### Temuan selama Phase 1 (sudah ditangani)
- Tag stabil starter kit di Packagist usang → dipasang cara installer resmi (ADR-016).
- Test sempat berjalan di DB dev karena env Docker → `<server force>` + pengaman `createApplication()` (ADR-017). DB dev (hanya data sintetis) di-reset.
- Fortify: event `Lockout` tidak terpicu bila limiter route dipakai → audit via callback limiter (ADR-018).
- `php artisan serve` tidak meneruskan env container → compose menjalankan `php -S` + router Laravel.

### Risiko & keterbatasan terbuka
- Batas 3 profil berlaku per sesi browser, **bukan** per HP/orang (hapus cookie = sesi baru). Lapisan anti-spam: rate limit + Turnstile (belum dikonfigurasi, butuh akun Cloudflare).
- Backup belum terenkripsi & belum off-site (Phase 7/8). Restore drill hanya di DB test.
- Chunk `wayfinder` dashboard 390 KB (121 KB gzip) — hanya admin, tidak dimuat game; dirampingkan di Phase 2/7.
- `style-src 'unsafe-inline'` di CSP admin (Radix memakai atribut style); script tetap nonce-only.
- Belum ada uji perangkat nyata, uji beban, atau review keamanan independen (Phase 7). TOTP window ±30 detik (default Fortify).
- Tidak ada CI; semua perintah dijalankan lokal.

### Keputusan diperlukan
1. Setujui Phase 1 dan lanjut Phase 2 (dashboard inti: Data Tamu, RSVP, filter/search/pagination, export CSV, pengaturan batas RSVP, UI audit lanjutan)?
2. Email tiga admin asli belum diperlukan untuk dev; dibutuhkan saat staging/produksi.

### Rollback
Semua perubahan ada di commit terpisah di branch ini; `git revert` per commit, atau kembali ke `4e297bf` (dev kit + audit). Data dev ada di volume Docker `jalan-berdua-dev_mariadb` (sintetis).

## 2026-12-04 · Phase 0 selesai & disetujui
- Audit repo, baseline game 4 viewport, risiko R1–R13: `PHASE0-AUDIT.md`. Q1–Q4 dijawab; stack direvisi ke Laravel (DECISIONS.md ADR-007…015).

## Update template
Date / phase / branch / commit or diff summary / files changed / commands actually executed / tests passed-failed-not run / screenshots paths / remaining blockers & risks / decisions needed / next step.
