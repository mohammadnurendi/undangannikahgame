# Login admin dengan Google: konfigurasi Google Cloud OAuth

Dashboard memakai **Login with Google** (Laravel Socialite, OpenID Connect) untuk tiga admin: Rifqi, Nadzhifah, dan developer. Scope hanya `openid email profile`: tidak ada akses Gmail, Drive, kontak, atau data Google lain. Token Google hanya dipakai sesaat di memori dan **tidak pernah disimpan**.

## Siapa yang bisa masuk
- Hanya email yang sudah didaftarkan developer dengan `php artisan admin:create <email> --name=... --role=owner|developer` (maks. 3).
- Login Google pertama dengan email itu (harus **terverifikasi** di Google) menautkan akun ke `sub` Google (ID tetap milik Google). Setelah itu hanya `sub` itu yang diterima, walaupun email Google berubah.
- Akun Google lain selalu ditolak dan tidak pernah otomatis menjadi admin. Penolakan tercatat di audit log (email disamarkan).
- Penting: status **Testing** di Google Cloud **tidak** membatasi login untuk scope dasar (`openid/email/profile`). Gerbang yang sebenarnya adalah whitelist di server ini.

## 1. Buat OAuth client (sekali, oleh pemilik proyek)
1. Buka https://console.cloud.google.com/ → buat project, misalnya `jalan-berdua-admin`.
2. **Google Auth Platform / OAuth consent screen**:
   - User type: **External**.
   - App name: `Jalan Berdua Admin`; email dukungan dan email developer: milik pemilik.
   - Scopes: tambahkan hanya `openid`, `.../auth/userinfo.email`, `.../auth/userinfo.profile`. Jangan menambah scope lain.
   - Publishing status boleh tetap **Testing** (tambahkan ketiga email admin sebagai test users agar rapi), atau **In production**. Untuk scope dasar, verifikasi aplikasi oleh Google umumnya tidak diperlukan; cek ulang syarat terbaru di konsol saat itu.
3. **Credentials → Create credentials → OAuth client ID → Web application**:
   - Authorized JavaScript origins: `http://localhost:8000` (dev); nanti `https://<domain>`.
   - Authorized redirect URIs (harus **persis sama**, termasuk skema dan tanpa garis miring di akhir):
     - Dev: `http://localhost:8000/admin/auth/google/callback`
     - Produksi: `https://<domain>/admin/auth/google/callback`
4. Salin **Client ID** dan **Client secret**. Jangan kirim lewat chat atau repository.

## 2. Development lokal
Isi `backend/.env` (file lokal, di-gitignore; jangan commit):
```
APP_URL=http://localhost:8000
GOOGLE_CLIENT_ID=<client id>
GOOGLE_CLIENT_SECRET=<client secret>
GOOGLE_REDIRECT_URI=http://localhost:8000/admin/auth/google/callback
```
Lalu `docker compose exec app php artisan config:clear`. Buka **http://localhost:8000/admin/login** (pakai `localhost`, bukan `127.0.0.1`, karena cookie sesi yang menyimpan `state` OAuth terikat ke host). Google hanya mengizinkan `http` untuk localhost.

Tanpa kredensial Google, halaman login menampilkan keterangan "belum dikonfigurasi" (tidak ada tombol mati). Untuk development tanpa Google ada **akun testing lokal** (lihat LOCAL_DEV.md).

## 3. Produksi (setelah domain tersedia, Phase 8)
- `APP_URL=https://<domain>`, `GOOGLE_REDIRECT_URI=https://<domain>/admin/auth/google/callback` (aplikasi menolak boot di production bila redirect tidak https).
- Simpan `GOOGLE_CLIENT_SECRET` hanya di env server (bukan di Git, bukan di image Docker). Rotasi: buat secret baru di konsol, ganti env, hapus secret lama.
- Tambahkan origin dan redirect URI produksi ke OAuth client yang sama, atau buat client terpisah untuk produksi (disarankan).
- `WEDDING_DEV_LOGIN` harus kosong/false (aplikasi menolak boot bila true).
- Pastikan reverse proxy meneruskan `X-Forwarded-Proto` dan `TRUSTED_PROXIES` diisi agar URL callback dibangun dengan https.

## 4. Konfirmasi ulang (tindakan sensitif)
Export data, mengakhiri semua sesi, dan nanti perubahan rekening meminta konfirmasi ulang. Admin Google mengonfirmasi dengan kembali ke Google dan harus memakai **akun Google yang sama** (`sub` sama). Keterbatasan: Google tidak menyediakan parameter resmi untuk memaksa mengetik ulang password (nilai `prompt` yang didukung hanya `none`, `consent`, `select_account`). Bila browser masih login Google, konfirmasi bisa langsung berhasil. Untuk perubahan rekening (Phase 5) aturan tambahan tetap berlaku: persetujuan pengantin + konfirmasi ulang.

## 5. Masalah umum
| Gejala | Penyebab | Solusi |
| --- | --- | --- |
| `redirect_uri_mismatch` | URI di konsol tidak persis sama | Samakan skema, host, port, path |
| "Sesi login kedaluwarsa atau tidak valid" | Membuka 127.0.0.1 tetapi callback ke localhost (atau sebaliknya), atau cookie diblokir | Pakai host yang sama dengan `GOOGLE_REDIRECT_URI` |
| "tidak terdaftar sebagai admin" | Email belum di-whitelist, atau akun admin sudah tertaut ke akun Google lain | `admin:create`, atau `admin:unlink-google` lalu login ulang |
| "Email akun Google belum terverifikasi" | Akun Google belum memverifikasi email | Verifikasi email di akun Google |
