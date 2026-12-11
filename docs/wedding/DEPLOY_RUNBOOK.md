# Runbook deployment (Phase 8) — staging & production

Status: **disiapkan di Phase 7, belum dijalankan.** Setiap langkah yang menyentuh VPS, DNS, Cloudflare, atau data production butuh persetujuan owner. Jangan menempelkan secret ke chat, tiket, atau log.

| | Staging | Production |
| --- | --- | --- |
| URL | https://staging.finallynotjustfriends.site | https://finallynotjustfriends.site |
| `STAGE` / port lokal | `staging` / `127.0.0.1:18081` | `production` / `127.0.0.1:18080` |
| `WEDDING_DEPLOYMENT` | `staging` (boleh Midtrans **sandbox**) | `production` (`GIFT_PROVIDER=none`) |
| `ROBOTS_TAG` | `noindex, nofollow` | `noindex` (ubah hanya bila pasangan ingin tampil di mesin pencari) |

## 0. Persetujuan owner sebelum mulai
- [ ] Izin SSH read-only untuk audit VPS (langkah 1).
- [ ] Izin memasang stack di VPS (Docker sudah ada atau boleh dipasang).
- [ ] Izin membuat Cloudflare Tunnel + DNS (proxy host existing **tidak** diubah).
- [ ] Lisensi kedua lagu (atau Musik 1/2 dikosongkan → gamelan bawaan).
- [ ] Persetujuan publikasi konten final (Galeri, Audio, dll.).

## 1. Audit VPS (read-only) — **selesai oleh owner 2026-12-05, jangan diulang**
Hasilnya: Ubuntu 24.04.5, 4 vCPU, 14 GiB RAM, 182 GiB disk, load rendah, 8 container lain, 80/443 dipakai `baitulhidayah_nginx` (Certbot), SSH lewat user admin + sudo (root SSH mati). Perintah di bawah hanya untuk audit ulang bila kondisi VPS berubah.
```sh
uname -a; cat /etc/os-release; nproc; free -h; df -h /var /; docker version; docker compose version
docker ps --format '{{.Names}} {{.Ports}}'; ss -ltnp | grep -E ':(80|443|18080|18081)\b'
systemctl status nginx caddy apache2 traefik 2>/dev/null | grep -E 'Loaded|Active'
ls /etc/nginx/sites-enabled /etc/caddy 2>/dev/null; ufw status 2>/dev/null
```
- Catat situs lain, port yang dipakai, sisa RAM dan disk.
- Batas per stage ≈ **2 vCPU / 2,3 GB RAM** (web 128 MB, app 640 MB, queue 384 MB, scheduler 192 MB, MariaDB 768 MB, cloudflared 96 MB), sesuai anggaran owner 2 vCPU / 3 GB. Staging dijalankan hanya saat uji.
- Disk per stage: kenangan tamu ≤ ±1,5 GB (2.000 tamu × maks. 600 KB aktif), DB < 100 MB, backup lokal 7 hari. Anggaran 15 GB cukup bila backup media juga disalin ke luar VPS dan dirotasi.
- Bila RAM tidak cukup, staging dimatikan setelah uji (`down`, volume tetap).

## 2. Siapkan server (sekali per stage)
1. Salin kode release tanpa riwayat git dan tanpa media:
   ```sh
   git archive --format=tar.gz -o jb-<sha>.tar.gz <sha>
   ```
   Kirim lewat `scp`, lalu ekstrak ke `/opt/jalan-berdua` (milik user deploy, bukan root).
2. Build image **di laptop** agar CPU situs lain tidak terbebani:
   ```sh
   docker build -f deployment/Dockerfile --target app -t jalan-berdua-app:<sha> .
   docker build -f deployment/Dockerfile --target web -t jalan-berdua-web:<sha> .
   docker save jalan-berdua-app:<sha> jalan-berdua-web:<sha> | gzip | ssh <vps> 'gunzip | docker load'
   ```
3. Buat env dari contoh, lalu `chmod 600`:
   ```sh
   cp deployment/env/<stage>.env.example deployment/env/<stage>.env
   cp deployment/env/<stage>.db.env.example deployment/env/<stage>.db.env
   ```
   - Isi semua `<isi>`. Password DB dibuat dengan `openssl rand -base64 32`.
   - `APP_KEY` dibuat dengan:
     ```sh
     docker run --rm --entrypoint php jalan-berdua-app:<sha> artisan key:generate --show
     ```
4. **Google OAuth** (GOOGLE_OAUTH.md): di Google Cloud, tambahkan Authorized redirect URI persis:
   - `https://staging.finallynotjustfriends.site/admin/auth/google/callback`
   - `https://finallynotjustfriends.site/admin/auth/google/callback`
5. **Turnstile**:
   - Buat satu widget Managed per hostname (atau satu widget dengan kedua hostname).
   - Isi `TURNSTILE_SITE_KEY` dan `TURNSTILE_SECRET_KEY` (kunci uji ditolak saat boot).
6. **Passphrase backup**:
   ```sh
   openssl rand -base64 48 > /root/.jb-backup-pass
   chmod 600 /root/.jb-backup-pass
   ```
   Simpan salinannya di password manager owner. Tanpa passphrase ini backup tidak bisa dibuka.

## 3. Jalankan stack
```sh
export STAGE=staging WEB_PORT=18081 RELEASE=<sha>
docker compose -f deployment/compose.yaml up -d mariadb
docker compose -f deployment/compose.yaml run --rm app php artisan migrate --force
docker compose -f deployment/compose.yaml --profile tunnel up -d
docker compose -f deployment/compose.yaml run --rm app php artisan admin:create   # ikuti ADMIN_RUNBOOK (owner + developer)
```
- Container app berhenti sendiri bila konfigurasi tidak aman. Lihat `docker compose logs app` untuk daftar masalahnya; nilai secret tidak ikut tercetak.
- Migrasi konten dari laptop, tanpa data tamu:
  1. Di laptop: `php artisan content:bundle export /tmp/jb-content`.
  2. Salin bundel lewat `scp`, lalu `docker compose cp` ke `app:/tmp/jb-content`.
  3. Di server:
     ```sh
     docker compose -f deployment/compose.yaml exec app php artisan content:bundle import /tmp/jb-content --admin=<email admin>
     ```
  4. Hapus bundel di laptop dan server.
  5. Owner membuka Pratinjau di game lalu **Publikasikan** per bagian.

## 4. Cloudflare Tunnel (dipilih; proxy existing tidak disentuh)
VPS (audit owner): Ubuntu 24.04, 4 vCPU, 14 GiB RAM bebas, 182 GiB disk. Port 80/443 dipakai `baitulhidayah_nginx` dengan Certbot. Ada 8 container lain (Baitul Hidayah, Mutabaah).

Stack undangan **tidak** memakai 80/443, tidak mengubah Nginx/Certbot/container/network/database yang sudah ada, dan tidak butuh port masuk:
1. Di Cloudflare Zero Trust → Networks → Tunnels, buat **dua tunnel**: `jalan-berdua-staging` dan `jalan-berdua-production`.
2. Public hostname tiap tunnel diarahkan ke service `http://web:8080`:
   - `staging.finallynotjustfriends.site` → tunnel staging;
   - `finallynotjustfriends.site` → tunnel production.

   Cloudflare membuat CNAME DNS-nya sendiri.
3. Salin token tunnel ke `deployment/env/<stage>.tunnel.env` (`TUNNEL_TOKEN=…`, chmod 600).
4. Jalankan stack dengan `--profile tunnel`. Container `cloudflared` hanya membuat koneksi **keluar**, dan hanya berada di network `front` bersama `web`, sehingga tidak bisa menjangkau database.
5. **IP asli:** Cloudflare mengisi `CF-Connecting-IP`, dan Nginx hanya mempercayai header itu dari alamat privat. Hanya `cloudflared` (dan VPS sendiri lewat 127.0.0.1) yang bisa menjangkau `web`, jadi header tidak bisa dipalsukan dari internet. Laravel menerima IP itu sebagai `REMOTE_ADDR`, sehingga rate limit per IP berjalan normal.
6. **HTTPS:** TLS berakhir di edge Cloudflare, dan dari edge ke VPS terenkripsi di dalam tunnel. Nginx memberi tahu Laravel bahwa request adalah HTTPS (`FASTCGI_HTTPS=on`), sehingga cookie secure, HSTS dan URL https tetap benar.
7. Pastikan pinned image `cloudflare/cloudflared:2026.11.2` masih tersedia (`docker pull`). Kalau tidak, pin versi stabil terbaru dan catat di STATUS.

Alternatif tanpa tunnel (tidak dipakai): menambah server block di Nginx existing ke `127.0.0.1:<WEB_PORT>`. Alternatif ini mengubah konfigurasi situs lain, jadi butuh persetujuan terpisah.

## 5. Cloudflare (zona finallynotjustfriends.site)
- **SSL/TLS:** Always Use HTTPS aktif. Minimum TLS 1.2. HSTS di dashboard boleh diaktifkan setelah staging stabil (aplikasi sudah mengirim HSTS).
- **Cache Rules:**
  - **Bypass cache** untuk `/api/*` dan `/admin*`.
  - Game statis mengikuti `Cache-Control` dari server (HTML `no-cache`, aset 5 menit).
- **Webhook Midtrans** (staging saja sampai pembayaran production disetujui):
  - Buat WAF custom rule **Skip** (managed rules / Super Bot Fight) untuk `http.request.uri.path eq "/api/v1/webhooks/midtrans"`. Keamanannya tetap dijaga aplikasi: tanda tangan Signature Secret Key, cek ulang status ke Midtrans, dedupe, dan rate limit 300/menit.
  - **Bot Fight Mode** (paket Free) tidak bisa di-skip per path. Biarkan mati, atau uji webhook sandbox dulu sebelum mengaktifkannya.
- **Opsional:** satu rate limiting rule (paket Free) untuk `POST /api/v1/profiles`, misalnya 30 request/10 detik per IP. Aplikasi sudah membatasi per IP dan per sesi, dan Turnstile menjaga pembuatan profil.

## 6. Smoke test setelah deploy
- `curl -fsS https://<host>/api/v1/health`.
- Halaman game terbuka; film, judul, Musik 1, lalu Musik 2 berbunyi di game.
- Buat profil tamu (widget Turnstile tampil), RSVP, galeri (16 foto + video), Pos Ucapan (rekam di HP asli), Amplop (staging: QRIS sandbox; production: QRIS statis ADR-057, sha256 berkas yang disajikan = berkas asli, + transfer bila rekening disetujui).
- Login dashboard dengan Google: developer dan owner.
- Pratinjau WhatsApp: kirim link ke diri sendiri dan pastikan gambar, judul dan deskripsi muncul.
- **Staging saja:** di dashboard Midtrans sandbox, isi Notification URL `https://staging.finallynotjustfriends.site/api/v1/webhooks/midtrans`. Bayar lewat simulator QRIS. Status harus menjadi paid lewat webhook asli. Ini release blocker pembayaran (ROADMAP).

## 7. Backup, restore, rollback
- **Backup harian (terpasang 2026-12-06)**: crontab user `insafiadmin` saja (cron proyek lain & root tidak disentuh). Jam VPS = WIB:
  ```cron
  15 3 * * * sh $HOME/jalan-berdua/app/deployment/scripts/cron-backup.sh
  ```
  `cron-backup.sh` mem-backup setiap stage yang **sedang berjalan** (production, staging) dengan passphrase `~/.jb-backup-pass-<stage>`. Isinya: AES-256 + PBKDF2, sha256, lalu uji kesiapan restore (dekripsi dump DB hingga baris `Dump completed`, dekripsi + baca arsip storage). Hasilnya dicatat di `~/jalan-berdua/backups/backup.log` (`verified=yes`). Ada `flock` dan penjaga disk (< 3 GB bebas → tidak jalan). Retensi lokal 7 hari (`BACKUP_KEEP_DAYS`).
- **Offsite**: berkas sudah terenkripsi, jadi aman disalin ke mana saja. Passphrase disimpan terpisah, di password manager owner. Dari laptop owner (Git Bash), minimal seminggu sekali dan sebelum/sesudah hari H:
  ```sh
  scp "insafiadmin@76.13.192.117:jalan-berdua/backups/production/*" ~/JalanBerdua-backups/production/
  cd ~/JalanBerdua-backups/production && for f in *.sha256; do sha256sum -c "$f"; done
  ```
  Otomatisasi offsite (Google Drive/R2) butuh penyimpanan + kredensial pilihan owner. Belum dipasang.
- **Restore** (menimpa data stage itu, butuh konfirmasi eksplisit):
  ```sh
  cd ~/jalan-berdua/app && STAGE=<stage> RELEASE=<sha-berjalan> WEB_PORT=<port> BACKUP_PASSPHRASE_FILE=$HOME/.jb-backup-pass-<stage> \
    sh deployment/scripts/restore.sh ~/jalan-berdua/backups/<stage>/<stamp> --yes-replace-<stage>
  ```
  Dari salinan offsite: `scp` kembali ketiga berkas `<stamp>.*` ke `~/jalan-berdua/backups/<stage>/`, lalu jalankan perintah di atas. Restore drill terenkripsi PASS di Phase 7 (RESTORE MATCH).
- **Latihan restore** di stack `loadtest`/`qa` sebulan sekali atau sebelum hari H (`deployment/loadtest/release-check.sh`).
- **Rilis baru:**
  0. Bila JS/CSS game berubah, naikkan `?v=` berkas itu di `index.html`. Browser Cache TTL Cloudflare menaikkan `max-age=300` dari origin menjadi 4 jam, jadi tanpa versi baru tamu bisa memakai JS/CSS lama bersama HTML baru.
  1. Jalankan `backup.sh`. Jalankan compose dari `~/jalan-berdua/app` (symlink ke rilis), bukan dari `releases/<sha>`: path bind-mount yang berubah membuat MariaDB ikut dibuat ulang.
  2. `RELEASE=<sha-baru>`.
  3. `run --rm app php artisan migrate --force`.
  4. `up -d`. Nginx me-resolve `app` per request (resolver Docker), jadi `restart web` tidak diperlukan. Saat `app` dibuat ulang, 502 hanya ±1 detik selama PHP-FPM start (diuji 2026-12-06).
  5. Smoke test.
- **Rollback:**
  - Set `RELEASE=<sha-lama>` lalu `up -d`.
  - Bila migrasi baru tidak kompatibel ke belakang, pulihkan backup sebelum rilis dengan `restore.sh`.

## 8. Uji perangkat nyata (wajib sebelum launch, di staging HTTPS)
| Perangkat/browser | Yang diuji |
| --- | --- |
| Android Chrome | Mulai, audio, rekam suara/video **dengan mikrofon & kamera asli**, galeri video |
| iPhone Safari | Sama, plus mode senyap, layar terkunci, dan pindah aplikasi |
| WebView WhatsApp & Instagram | Buka link, audio, dan izin mikrofon (bisa ditolak WebView: pesan jelas) |
| Firefox desktop | Alur lengkap |

Catat hasil, perangkat, dan versi OS di STATUS.md.
