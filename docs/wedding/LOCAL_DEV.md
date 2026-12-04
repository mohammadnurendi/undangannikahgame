# Menjalankan secara lokal (Windows & Linux)

Semua PHP/MariaDB berjalan di Docker — tidak perlu memasang PHP atau MariaDB di komputer. Jalankan **semua perintah `docker compose` dari root repo** (agar `.env` root yang terbaca, bukan `backend/.env`).

## Prasyarat
- Docker Desktop (Windows, backend WSL2) atau Docker Engine + Compose v2 (Linux).
- Node.js 24 di host — hanya untuk Playwright (`e2e/`).
- Port lokal bebas: 8000 (app), 5173 (Vite, opsional). MariaDB **tidak** dibuka ke host.

## Setup pertama
```bash
cp .env.example .env                      # isi DB_ROOT_PASSWORD & DB_PASSWORD dengan nilai acak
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
Database `wedding_testing` dan `wedding_restore_drill` dibuat otomatis saat volume MariaDB pertama kali dibuat (`docker/dev/mariadb-init`). Vite dev server (HMR) opsional: `docker compose --profile frontend up -d vite`.

## Akun admin (tanpa password default)
```bash
docker compose exec app php artisan admin:create rifqi@example.test --name="Rifqi" --role=owner
```
Password sementara acak (24 karakter) **hanya tampil sekali**. Serahkan lewat saluran aman. Saat login pertama di `http://127.0.0.1:8000/admin/login` admin wajib: (1) mengganti password, (2) mendaftarkan TOTP (Google Authenticator/Aegis/2FAS) dan menyimpan recovery code. Sebelum itu tidak ada halaman dashboard yang bisa dibuka. Maksimal 3 akun.

Pemulihan (tidak ada reset lewat email):
- Lupa password: `php artisan admin:reset-password <email>` (password sementara baru, semua sesi diakhiri).
- Kehilangan perangkat 2FA **dan** recovery code: `php artisan admin:reset-2fa <email>` (verifikasi identitas langsung dulu).

## Test
```bash
# Backend (PHPUnit di MariaDB, database wedding_testing; suite menolak jalan di DB lain)
docker compose exec app php artisan test
docker compose exec app sh -c 'vendor/bin/pint --test && vendor/bin/phpstan analyse --memory-limit=1G'
# Frontend
docker compose exec app sh -c 'npm run types:check && npm run check && npm run build'
# Audit dependensi
docker compose exec app sh -c 'composer audit && npm audit'
# Browser (host): regresi game 4 ukuran layar; alur admin dilewati (SKIPPED) tanpa kredensial
cd e2e && npm ci && npx playwright test
```
Alur admin E2E butuh akun uji sekali pakai: buat dengan `admin:create`, lalu jalankan dengan `E2E_ADMIN_EMAIL`, `E2E_ADMIN_PASSWORD` (password sementara) dan `E2E_ADMIN_NEW_PASSWORD`. Untuk mengulang: `admin:reset-2fa` + `admin:reset-password`. Screenshot tersimpan di `e2e/artifacts/` (di-gitignore). Di Windows Playwright memakai Microsoft Edge yang terpasang; di Linux jalankan `npx playwright install chromium` sekali.

## Backup lokal
`docker compose exec app php artisan wedding:backup-database` → `backend/storage/app/private/backups/*.sql.gz` (izin 0600, di-gitignore). Enkripsi + salinan off-site dikerjakan di Phase 7/8.

## Catatan
- Jangan menamai variabel shell `TEMP`/`TMP` di Windows (dipakai sistem untuk folder sementara).
- `php artisan serve` tidak dipakai: ia tidak meneruskan env container (DB_PASSWORD) ke worker. Compose menjalankan server bawaan PHP dengan router Laravel secara langsung.
- Game statis tetap bisa dibuka seperti sebelumnya; untuk test dipakai `node e2e/serve-game.mjs` (port 8765). Integrasi game ↔ API same-origin dikerjakan di Phase 3.
