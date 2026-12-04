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
# Browser (host, Docker app harus jalan): regresi game 4 ukuran, integrasi game↔API↔dashboard (desktop + 360×640),
# ukuran unduhan awal game (≤1,5 MB), login pertama admin, review visual dashboard
cd e2e && npm ci && npx playwright test
```
Test game membuat tamu bernama `Uji E2E …` di DB dev dan menghapusnya di akhir (`e2e/support/teardown.ts`; data demo dan tamu lain tidak disentuh). Sebagian test mensimulasikan koneksi putus/lambat dan respons hilang dengan `page.route`, dan sementara menutup RSVP lewat tinker (dipulihkan di `finally`).
Test admin memakai akun testing lokal (review visual) dan membuat/mereset sendiri akun `e2e-first-login@example.test` (jalur cadangan password + 2FA) lewat Artisan (memakai 1 slot admin di DB dev; hapus bila slot dibutuhkan), tidak pernah mencetak password/secret, tidak merekam trace, dan tidak memotret QR 2FA. Review visual mengosongkan lalu membuat 2.000 profil demo, memotret 7 halaman × 5 ukuran × terang/gelap dan gagal bila ada horizontal overflow. Screenshot di `e2e/artifacts/` (di-gitignore). Di Windows Playwright memakai Microsoft Edge yang terpasang; di Linux jalankan `npx playwright install chromium` sekali.

## Backup lokal
`docker compose exec app php artisan wedding:backup-database` → `backend/storage/app/private/backups/*.sql.gz` (izin 0600, di-gitignore). Enkripsi + salinan off-site dikerjakan di Phase 7/8.

## Catatan
- Jangan menamai variabel shell `TEMP`/`TMP` di Windows (dipakai sistem untuk folder sementara).
- `php artisan serve` tidak dipakai: ia tidak meneruskan env container (DB_PASSWORD) ke worker. Compose menjalankan server bawaan PHP dengan router Laravel secara langsung.
- Game tanpa server (`node e2e/serve-game.mjs`, port 8765) hanya untuk mengukur baseline ukuran unduhan: tanpa API, layar judul menampilkan galat koneksi dengan tombol "Coba lagi".
