# Menjalankan secara lokal (Windows & Linux)

Semua PHP/MariaDB berjalan di Docker — tidak perlu memasang PHP atau MariaDB di komputer. Jalankan **semua perintah `docker compose` dari root repo** (agar `.env` root yang terbaca, bukan `backend/.env`).

## Prasyarat
- Docker Desktop (Windows, backend WSL2) atau Docker Engine + Compose v2 (Linux).
- Node.js 24 di host — hanya untuk Playwright (`e2e/`).
- Port lokal bebas: 8000 (app), 5173 (Vite, opsional). MariaDB **tidak** dibuka ke host.

## Setup pertama
```bash
cp .env.example .env                      # isi DB_ROOT_PASSWORD, DB_PASSWORD & DB_TEST_PASSWORD dengan nilai acak
cp backend/.env.example backend/.env
docker compose build app
docker compose up -d mariadb
docker compose run --rm --no-deps app composer install
docker compose run --rm app php artisan key:generate
docker compose run --rm app php artisan migrate
docker compose run --rm app npm ci
docker compose run --rm app npm run build
docker compose up -d                       # app (http://127.0.0.1:8000), queue, scheduler
```
Satu origin seperti production: **game tamu** di `http://127.0.0.1:8000/`, **dashboard** di `http://127.0.0.1:8000/admin`, API di `/api/v1` (router dev `docker/dev/game-router.php`; folder game di-mount read-only). Setelah mengubah `compose.yaml`, jalankan `docker compose up -d app` agar container dibuat ulang.
Database `wedding_testing` dan `wedding_restore_drill` serta user khusus test `wedding_test` (hanya berhak atas dua database itu; user app `wedding` tidak berhak atasnya) dibuat otomatis saat volume MariaDB pertama kali dibuat (`docker/dev/mariadb-init`). Volume lama: jalankan isi script itu sekali sebagai root MariaDB. Vite dev server (HMR) opsional: `docker compose --profile frontend up -d vite`.

## Akun admin
```bash
docker compose exec app php artisan admin:create <email-google> --name="Rifqi" --role=owner
```
Login utama: **Masuk dengan Google** di `http://localhost:8000/admin/login` setelah OAuth dikonfigurasi (`docs/wedding/GOOGLE_OAUTH.md`). Maksimal 3 akun. Login cadangan password + 2FA: tambahkan `--with-password`.

### Akun testing lokal tanpa TOTP (development saja)
Di `backend/.env` (lokal): `WEDDING_DEV_LOGIN=true` dan `WEDDING_DEV_LOGIN_EMAIL=dev@jalanberdua.test`, lalu `docker compose exec app php artisan config:clear` dan `admin:create dev@jalanberdua.test --name="Akun Testing Lokal" --role=developer`. Tombol "Masuk sebagai akun testing" muncul di halaman login. Hanya aktif bila `APP_ENV=local`; production menolak boot bila variabel ini diisi. Akun ini tidak memakai slot 3 admin.

Pemulihan (tidak ada reset lewat email) adalah tindakan sensitif: ikuti `docs/wedding/ADMIN_RUNBOOK.md` (`admin:reset-password`, `admin:reset-2fa`).

Review dashboard lokal: buka `http://127.0.0.1:8000/admin/login`, masuk dengan akun yang dibuat di atas.

## Turnstile (kunci uji resmi Cloudflare)
Development dan test otomatis memakai kunci uji resmi (tanpa akun Cloudflare): di `backend/.env` isi `TURNSTILE_SITE_KEY=1x00000000000000000000AA` dan `TURNSTILE_SECRET_KEY=1x0000000000000000000000000000000AA` (selalu lolos). Widget dimuat dari `challenges.cloudflare.com` hanya saat membuat profil. PHPUnit memaksa Turnstile mati kecuali test Turnstile; grup `network` (`php artisan test --group=network`) memanggil siteverify sungguhan dengan tiga secret uji dan otomatis SKIPPED bila offline. Production menolak boot dengan kunci kosong atau kunci uji.

## Kenangan (ucapan, voice note, video)
- Image dev berisi `ffmpeg`/`ffprobe` untuk validasi media dan media uji sintetis. Setelah menarik perubahan Dockerfile: `docker compose build app && docker compose up -d app queue scheduler`.
- Berkas tersimpan di `backend/storage/app/private/media` (di-gitignore, tidak pernah `storage:link`). ZIP ekspor di `storage/app/private/memory-exports`, kedaluwarsa 24 jam.
- Worker queue (`queue`) membangun ZIP; scheduler menjalankan `wedding:memories-cleanup` tiap 10 menit. Hapus kenangan atas permintaan tamu: `php artisan wedding:memories-delete <guest-id>` (lihat ADMIN_RUNBOOK.md).
- Kamera/mikrofon butuh *secure context*: `http://127.0.0.1:8000` dan `http://localhost:8000` dihitung aman oleh browser; alamat IP LAN (mis. menguji dari HP) **tidak**, jadi perekaman di HP sungguhan butuh HTTPS (mis. tunnel atau sertifikat lokal) — belum disiapkan.

## Hadiah / Amplop (Phase 5)
- `GIFT_PROVIDER=mock` di `backend/.env` (lokal): QRIS memakai checkout simulasi `/mock-checkout/…` berlabel MODE UJI; tidak ada uang atau panggilan Midtrans. Production menolak boot bila nilainya bukan `none`.
- Midtrans **sandbox** asli: isi sendiri di `backend/.env` (jangan di-commit, jangan dicetak) dari dashboard Midtrans **Sandbox** → Settings → Access Keys:
  - `MIDTRANS_SERVER_KEY` — Server Key (otorisasi Snap & cek status).
  - `MIDTRANS_SIGNATURE_SECRET_KEY` — Signature Secret Key (verifikasi `signature_key` notifikasi; sejak 28 Okt 2026 bukan Server Key).
  - `MIDTRANS_SIGNATURE_SECRET_KEY_PREVIOUS` — opsional, hanya saat merotasi Signature Secret Key.
  - Client Key **tidak dipakai** (checkout lewat redirect Snap, bukan Snap.js).
  - Lalu `GIFT_PROVIDER=midtrans_sandbox` dan `docker compose exec app php artisan config:clear`. Kembali ke `mock` untuk E2E.
  - Semua URL dikompilasi ke host sandbox; key berformat production (`Mid-server-…`) ditolak. Production menolak boot selain `GIFT_PROVIDER=none`.
  - Notifikasi Midtrans butuh URL publik HTTPS ke `/api/v1/webhooks/midtrans` (Settings → Payment → Notification URL). Tanpa itu, status tetap diperbarui saat tamu kembali ke pos Amplop dan oleh `wedding:gifts-sync` (tiap 5 menit).
- Transfer bank tampil setelah ada rekening yang disetujui (dashboard → Pencairan Dana: usulan oleh satu admin, persetujuan oleh pengantin lain). E2E membuat rekening uji sementara bila belum ada.
- Setelah menarik perubahan Phase 5: `docker compose exec app php artisan migrate`.
- E2E: `npx playwright test --project=game-gift-desktop --project=game-gift-360`.

## Konten Undangan (Phase 6)
- Dashboard → Konten Undangan: ubah, **Simpan draf**, **Pratinjau di game** (tab baru, banner PRATINJAU DRAF, cookie 30 menit), **Publikasikan**, **Pulihkan** versi lama. Bagian yang belum pernah dipublikasikan tetap memakai data bawaan di `config.js` / `js/data/`.
- Setelah menarik perubahan Phase 6: `docker compose exec app php artisan migrate`.
- Upload: foto ≤600 KB (200–2400 px), audio ≤2 MB (MP3/OGG/M4A). Batas upload PHP bawaan 2 MB sudah cukup.
- E2E: `npx playwright test --project=content-desktop` (memulihkan konten dev seperti semula setelah selesai).

## Data demo (development saja)
```bash
docker compose exec app php artisan wedding:demo-data --profiles=2000   # ditolak di production
docker compose exec app php artisan wedding:demo-data --clear           # hapus HANYA data bertanda demo
```
Data demo ditandai `is_demo` pada sesi browser dan badge **DEMO** di dashboard; nama simulasi, ±4% sengaja memakai nama yang sama untuk menguji petunjuk duplikat. Filter "Data nyata / Data demo" tersedia di Data Tamu dan RSVP.

## Test
```bash
# Backend (PHPUnit di MariaDB `wedding_testing` dengan user `wedding_test`; suite menolak jalan bila env/DB/user berbeda)
docker compose exec app php artisan test
docker compose exec app sh -c 'vendor/bin/pint --test && vendor/bin/phpstan analyse --memory-limit=1G'
# Frontend
docker compose exec app sh -c 'npm run types:check && npm run check && npm run build'
# Audit dependensi
docker compose exec app sh -c 'composer audit && npm audit'
# Setelah PHPUnit selesai, jalankan Playwright di host dengan Docker app dan queue aktif.
# Suite mencakup regresi game, integrasi API, rekaman, ZIP, ukuran awal dan review dashboard.
cd e2e && npm ci && npx playwright test
```
Test kenangan memakai kamera/mikrofon palsu bawaan Chromium/Edge (`--use-fake-device-for-media-stream`: pola uji + bunyi bip) — rekaman MediaRecorder sungguhan, tetapi **bukan** perangkat atau suara nyata. Test game membuat tamu bernama `Uji E2E …` di DB dev dan menghapusnya (beserta berkas kenangannya) di akhir (`e2e/support/teardown.ts`; data demo dan tamu lain tidak disentuh). Sebagian test mensimulasikan koneksi putus/lambat dan respons hilang dengan `page.route`, dan sementara menutup RSVP lewat tinker (dipulihkan di `finally`).
Test admin memakai akun testing lokal (review visual) dan membuat/mereset sendiri akun `e2e-first-login@example.test` (jalur cadangan password + 2FA) lewat Artisan (memakai 1 slot admin di DB dev; hapus bila slot dibutuhkan), tidak pernah mencetak password/secret, tidak merekam trace, dan tidak memotret QR 2FA. Review visual membangun ulang 2.000 profil demo, memotret dashboard di lima ukuran dengan tema terang/gelap dan gagal bila ada horizontal overflow. Screenshot di `e2e/artifacts/` (di-gitignore). Di Windows Playwright memakai Microsoft Edge yang terpasang. Di Linux jalankan `npx playwright install chromium` sekali.

Untuk demo Gate Phase 4 di DB dev, jalankan `npx playwright test --project=game-memories-desktop --project=admin-memories` dari `e2e/`. Proyek game merekam pola kamera dan bunyi uji lewat MediaRecorder, lalu mengirim file ke API. Proyek admin memutar sampel sintetis dari `wedding:demo-data`, memilih dua voice note dan mengunduh ZIP hasil worker. Bukti visual tersimpan sebagai `game-memories-desktop-*.png` dan `admin-memories-*.png`. Simpan tangkapan layar dan unduhan yang berisi data uji di luar Git.

## Backup lokal
`docker compose exec app php artisan wedding:backup-database` → `backend/storage/app/private/backups/*.sql.gz` (izin 0600, di-gitignore). Enkripsi + salinan off-site dikerjakan di Phase 7/8.

## Catatan
- Jangan menamai variabel shell `TEMP`/`TMP` di Windows (dipakai sistem untuk folder sementara).
- `php artisan serve` tidak dipakai: ia tidak meneruskan env container (DB_PASSWORD) ke worker. Compose menjalankan server bawaan PHP dengan router Laravel secara langsung.
- Game tanpa server (`node e2e/serve-game.mjs`, port 8765) hanya untuk mengukur baseline ukuran unduhan: tanpa API, layar judul menampilkan galat koneksi dengan tombol "Coba lagi".
