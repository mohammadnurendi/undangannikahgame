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
- [ ] Izin mengubah DNS/Cloudflare dan proxy host.
- [ ] Lisensi kedua lagu (atau Musik 1/2 dikosongkan → gamelan bawaan).
- [ ] Persetujuan publikasi konten final (Galeri, Audio, dll.).

## 1. Audit VPS (read-only)
```sh
uname -a; cat /etc/os-release; nproc; free -h; df -h /var /; docker version; docker compose version
docker ps --format '{{.Names}} {{.Ports}}'; ss -ltnp | grep -E ':(80|443|18080|18081)\b'
systemctl status nginx caddy apache2 traefik 2>/dev/null | grep -E 'Loaded|Active'
ls /etc/nginx/sites-enabled /etc/caddy 2>/dev/null; ufw status 2>/dev/null
```
- Catat situs lain, port yang dipakai, sisa RAM dan disk.
- Stack ini butuh sekitar **2,1 GB RAM batas atas** (web 128 MB + app 640 MB + queue 384 MB + scheduler 192 MB + MariaDB 768 MB) dan 5–10 GB disk. Pemakaian aktual saat load test ada di PHASE7-REPORT.md.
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
export STAGE=staging WEB_PORT=18081 RELEASE=<sha> REAL_IP_FROM=<gateway network front, mis. 172.16.0.0/12>
docker compose -f deployment/compose.yaml up -d mariadb
docker compose -f deployment/compose.yaml run --rm app php artisan migrate --force
docker compose -f deployment/compose.yaml up -d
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

## 4. Proxy host (contoh Nginx; sesuaikan dengan proxy yang sudah ada, backup konfigurasinya dulu)
```nginx
server {
    listen 443 ssl http2;
    server_name staging.finallynotjustfriends.site;
    ssl_certificate     /etc/ssl/cloudflare/origin.pem;   # Cloudflare Origin Certificate
    ssl_certificate_key /etc/ssl/cloudflare/origin.key;
    client_max_body_size 17m;                             # stack membatasi per route (1 MB umum, 16 MB upload CMS)
    location / {
        proxy_pass http://127.0.0.1:18081;
        proxy_set_header Host $host;
        proxy_set_header CF-Connecting-IP $http_cf_connecting_ip;
        proxy_set_header X-Forwarded-Proto https;
        proxy_read_timeout 90s;
    }
}
```
Validasi dengan `nginx -t`, lalu `systemctl reload nginx`. Jangan mengganti proxy situs lain.

## 5. Cloudflare
- SSL/TLS **Full (strict)** dengan Origin Certificate. Aktifkan Always Use HTTPS dan HSTS bila sudah stabil.
- Cache Rules:
  - **Bypass** untuk `/api/*` dan `/admin*`.
  - Game statis mengikuti `Cache-Control` dari server (HTML `no-cache`, aset 5 menit).
- Firewall VPS: port 80/443 hanya dari IP Cloudflare (https://www.cloudflare.com/ips/), supaya header `CF-Connecting-IP` tidak bisa dipalsukan. SSH dari IP admin saja.
- DNS: `staging` dan `@` diarahkan ke VPS dengan mode proxied (awan oranye).

## 6. Smoke test setelah deploy
- `curl -fsS https://<host>/api/v1/health`.
- Halaman game terbuka; film, judul, Musik 1, lalu Musik 2 berbunyi di game.
- Buat profil tamu (widget Turnstile tampil), RSVP, galeri (16 foto + video), Pos Ucapan (rekam di HP asli), Amplop (staging: QRIS sandbox; production: hanya transfer manual/tunai).
- Login dashboard dengan Google: developer dan owner.
- Pratinjau WhatsApp: kirim link ke diri sendiri dan pastikan gambar, judul dan deskripsi muncul.
- **Staging saja:** di dashboard Midtrans sandbox, isi Notification URL `https://staging.finallynotjustfriends.site/api/v1/webhooks/midtrans`. Bayar lewat simulator QRIS. Status harus menjadi paid lewat webhook asli. Ini release blocker pembayaran (ROADMAP).

## 7. Backup, restore, rollback
- **Backup harian** dengan cron root, 02.00 WIB:
  ```cron
  0 19 * * * cd /opt/jalan-berdua && STAGE=production BACKUP_PASSPHRASE_FILE=/root/.jb-backup-pass deployment/scripts/backup.sh >> /var/log/jb-backup.log 2>&1
  ```
  Salin `/var/backups/jalan-berdua` ke luar VPS setiap hari (rclone/rsync ke penyimpanan owner).
- **Latihan restore** di staging sebulan sekali, atau sebelum hari H:
  ```sh
  STAGE=staging deployment/scripts/restore.sh <prefix> --yes-replace-staging
  ```
- **Rilis baru:**
  1. Jalankan `backup.sh`.
  2. `RELEASE=<sha-baru>`.
  3. `run --rm app php artisan migrate --force`.
  4. `up -d`.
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
