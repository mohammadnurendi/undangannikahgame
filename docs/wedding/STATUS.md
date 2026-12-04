# Development status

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
