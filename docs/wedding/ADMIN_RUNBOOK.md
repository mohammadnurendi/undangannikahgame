# Runbook: tindakan administratif sensitif

Tindakan berikut mengubah akses akun admin. Lakukan hanya oleh developer yang berwenang, dari server/terminal yang dipercaya, **setelah identitas pemilik akun diverifikasi langsung** (tatap muka atau panggilan video, bukan chat/email saja). Setiap perintah tercatat di audit log (`admin.password_reset`, `admin.2fa_reset`, `admin.account_created`).

## Aturan umum
- Jangan menyalin password sementara, secret TOTP, recovery code, cookie atau token ke chat grup, tiket, screenshot, log, atau laporan. Serahkan password sementara lewat saluran privat yang aman dan minta pemilik segera menggantinya.
- Password sementara hanya tampil sekali di terminal; tutup/bersihkan terminal setelah diserahkan.
- Jangan menjalankan perintah ini untuk akun orang lain tanpa permintaan pemilik akun.
- Catat di luar sistem siapa yang meminta, siapa yang memverifikasi, dan kapan (audit log mencatat waktu dan aksi, bukan alasan).

## Mendaftarkan admin ke whitelist Google (maks. 3)
```bash
docker compose exec app php artisan admin:create <email-google> --name="<Nama>" --role=owner|developer
```
Admin masuk dengan **Masuk dengan Google** memakai akun Google dengan email itu (email harus terverifikasi). Login pertama menautkan akun ke ID Google (`sub`); akun Google lain tidak bisa masuk. Tidak ada password yang dibuat.

Opsional, login cadangan: tambahkan `--with-password` (password sementara tampil sekali; login password tetap wajib ganti password + 2FA).

## Akun Google admin hilang atau diganti
```bash
docker compose exec app php artisan admin:unlink-google <email>
```
Efek: tautan Google dihapus dan semua sesi diakhiri; login Google berikutnya dengan email terdaftar (terverifikasi) menautkan ulang. Bila email-nya juga berubah, hapus akun lama dan buat ulang dengan email baru (butuh akses database; catat alasannya).

## Lupa password (login cadangan)
Juga dipakai untuk **mengaktifkan** login cadangan pada akun yang hanya memakai Google.
```bash
docker compose exec app php artisan admin:reset-password <email>
```
Meminta konfirmasi (atau `--force` untuk otomatisasi). Efek: password sementara baru, wajib ganti saat login, **semua sesi akun itu diakhiri**. 2FA tetap berlaku.

## Kehilangan perangkat 2FA **dan** recovery code
Coba recovery code dulu (setiap kode sekali pakai). Bila semuanya hilang:
```bash
docker compose exec app php artisan admin:reset-2fa <email>
```
Efek: secret TOTP dan recovery code dihapus, semua sesi diakhiri; akun harus mendaftarkan 2FA lagi sebelum bisa membuka dashboard. Pertimbangkan juga `admin:reset-password` bila password ikut diragukan.

## Dugaan akun dibobol
1. Pemilik akun (atau developer) memilih **Keamanan → Keluar dari semua perangkat**.
2. Developer menjalankan `admin:unlink-google` (bila akun Google yang dibobol), `admin:reset-password` dan `admin:reset-2fa` untuk akun tersebut.
3. Pemilik mengamankan akun Google-nya (ganti password Google, aktifkan verifikasi 2 langkah Google, cek perangkat di myaccount.google.com).
4. Periksa **Audit Log** (filter admin + rentang tanggal) untuk login, export, blokir dan perubahan pengaturan yang mencurigakan.

## Permintaan tamu menghapus kenangannya
Verifikasi dulu bahwa peminta memang pemilik profil (mis. lewat mempelai yang mengenalnya); nama profil tidak membuktikan identitas. Cari Guest ID di **Data Tamu → Detail Tamu**, lalu:
```bash
docker compose exec app php artisan wedding:memories-delete <guest-id> --kind=all|text|audio|video
```
Berkas dan baris kenangan dihapus permanen. Perintah juga membatalkan ZIP yang masih di server untuk jenis yang dihapus serta ZIP lintas jenis, karena arsip itu berpotensi memuat salinannya. Admin bisa membuat ZIP baru setelah penghapusan. Salinan yang telah diunduh perlu ditangani di luar aplikasi. Profil, RSVP dan progres dipertahankan. Audit log mencatat tindakan dan jenis kenangan, tanpa isi pesan atau rekaman. Kebijakan retensi final disepakati sebelum produksi (PRODUCT.md).

## Pemulihan upload/ZIP yang terhenti
`wedding:memories-cleanup` berjalan otomatis tiap 10 menit lewat scheduler (melepas reservasi upload macet, menghapus berkas sementara/yatim/versi lama dan ZIP kedaluwarsa; berkas aktif tidak pernah disentuh). Bisa dijalankan manual dengan perintah yang sama.

ZIP membutuhkan dua ruang untuk periode singkat apabila berkas masuk ketika ZIP dibuat. Worker memeriksa ruang kosong dan margin disk sebelum menulis, serta membatasi antrean ke dua ekspor aktif. Tinjau status di bagian **Unduhan ZIP**. Jika ada entri `berkas hilang`, manifest menyebutkan berkas yang dilewati. Bila ZIP gagal, periksa kapasitas disk serta status container `queue` dan `scheduler`, lalu minta ekspor baru dari dashboard.

## Provisioning admin (staging/production)
- Database baru dimulai kosong; jalankan sekali per akun (email asli tidak disimpan di git):
  `php artisan admin:create <email-pengantin-1> --name="<nama>" --role=owner`
  `php artisan admin:create <email-developer> --name="<nama>" --role=developer`
- Slot pengantin kedua (`--role=owner`) dibuat nanti dengan perintah yang sama. Batas 3 akun; tanpa registrasi publik; tanpa `--with-password` = hanya "Masuk dengan Google" (email Google harus terverifikasi).

## Rekening penerima & hadiah
- **Selama baru ada satu owner:** developer mengusulkan rekening, pengantin (owner) memverifikasi lalu menyetujui dengan konfirmasi ulang Google. Owner tidak bisa menyetujui usulannya sendiri dan developer tidak bisa menyetujui sama sekali — aturan ini tidak dilonggarkan; setelah pengantin kedua aktif, keduanya bisa saling menyetujui.
- **Mengganti rekening penerima:** admin mana pun membuat usulan di Pencairan Dana (konfirmasi ulang). Pengantin **yang bukan pengusul** memeriksa nomor dan nama pemilik langsung dengan pemilik rekening, lalu menyetujui (konfirmasi ulang ≤5 menit). Rekening lama tercatat "Diganti". Jangan pernah menyetujui rekening atas nama developer.
- **Memverifikasi transfer:** buka mutasi rekening penerima (di aplikasi bank, bukan dari bukti foto tamu), cocokkan nominal dan waktu, centang pernyataan, lalu verifikasi. Bila tidak ada di mutasi, tolak dengan alasan.
- **Salah catat (tunai/transfer):** pakai Koreksi. Catatan lama dibatalkan dengan alasan dan pengganti dicatat; tidak ada yang dihapus. Nominal QRIS tidak bisa dikoreksi (milik penyedia).
- **Hadiah anonim:** identitas hanya dibuka bila perlu untuk rekonsiliasi (tombol "Tampilkan untuk rekonsiliasi", konfirmasi ulang, tercatat di audit log). Jangan menyalin identitasnya ke tempat lain.
- **Pencairan:** catat dari laporan settlement penyedia; bila salah, batalkan dengan alasan lalu catat ulang.
- **QRIS statis (ADR-057):** tampil di Pos Amplop bila hadiah aktif, `GIFT_QRIS_NAME` terisi di `production.env`, dan berkas ada di volume storage `app/private/gift/qris.jpg`. Tidak ada status otomatis: cek mutasi GoPay/GoBiz merchant, lalu **Catat hadiah** di dashboard dengan catatan "QRIS". **Mengganti QRIS** = mengganti tujuan pembayaran. Tanpa ubah kode/rebuild:
  1. Owner mengirim **gambar QRIS asli** (bukan poster yang diedit). Decode payload di laptop (mis. zxing): statis `POI 11`, tanpa tag nominal `54`, CRC valid; catat **nama merchant (tag 59)** persis.
  2. Owner menyetujui penerima itu + uji bayar nominal kecil. Payload/pola/nama merchant tidak pernah diubah; `GIFT_QRIS_NAME` = tag 59 apa adanya.
  3. Backup production (`backup.sh` + config, lihat DEPLOY_RUNBOOK §7).
  4. `scp` gambar ke VPS, lalu tulis sebagai www-data (container tanpa CAP_CHOWN):
     `docker exec -i jalan-berdua-production-app-1 sh -c 'umask 027; cat > /app/storage/app/private/gift/qris.jpg' < qris-baru.jpg`
  5. Ubah `GIFT_QRIS_NAME="…"` di `shared/env/production.env`, lalu `STAGE=production RELEASE=<sha-berjalan> WEB_PORT=18080 docker compose -f deployment/compose.yaml up -d app` (hanya app dibuat ulang; MariaDB tidak).
  6. Verifikasi: sha256 berkas di container = berkas owner; `GiftLedger::qrisOpen()` true; nama di Pos Amplop = tag 59. Gambar disajikan `no-cache`, langsung terlihat tamu.
  - **Mematikan QRIS sementara:** kosongkan `GIFT_QRIS_NAME`, lalu `up -d app` (Amplop menampilkan "sedang tidak tersedia"; data hadiah tetap).
- **Pembayaran production:** belum ada adapter live. Mengaktifkannya butuh persetujuan tertulis pemilik, kelayakan merchant untuk hadiah pernikahan pribadi, rekening penerima terverifikasi, dan perubahan kode yang di-review (ROADMAP Phase 5 gate).

## Konten undangan
- Selalu **Pratinjau di game** sebelum **Publikasikan**; publikasi langsung terlihat semua tamu.
- Salah publikasi: buka bagian itu → Riwayat publikasi → **Pulihkan** versi sebelumnya (tercatat di audit log; draf yang sedang dikerjakan tidak hilang).
- "Konten ini baru saja diubah admin lain": muat ulang halaman, periksa perubahan admin lain, lalu ulangi.
- Judul/deskripsi tautan saat dibagikan (WhatsApp/OG) belum ikut CMS; perubahan butuh rilis.

## Batas kemampuan audit log
Aplikasi hanya menambah catatan audit (tidak ada fitur ubah/hapus, dan model menolak update/delete). Namun siapa pun dengan akses langsung ke database atau VPS tetap mampu mengubah data secara teknis. Audit log **bukan** bukti tak terubah sampai ada mekanisme tambahan (mis. salinan append-only di luar server), yang direncanakan bersama backup off-site di Phase 7/8.
