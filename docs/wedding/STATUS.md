# Development status

## 2026-12-12 · Thumbnail preview WhatsApp = desain undangan dari owner
- Revisi owner: foto prewedding diganti gambar desain owner (dua tangan + "Nazhifa / Yadul", 1600×900). Gambar di-crop di tengah ke 1200×630; saat WhatsApp memotongnya jadi persegi, teks tetap utuh. Owner bilang preview sebelumnya buram → di-encode JPEG q95, chroma 4:4:4, unsharp ringan: `img/og-nazhifa-yadul-20261212b.jpg` 209.495 B. Alt "Undangan Nazhifa & Yadul". `og-nazhifa-yadul-20261212.jpg` dihapus.
- Production `b72c4c9`: backup `20261212T024103Z` (checksum OK, QRIS ikut), MariaDB tidak dibuat ulang. Publik (UA WhatsApp): meta baru, gambar 200 `image/jpeg`, sha256 = repo. Rollback: `ln -sfn releases/9e309ce app` + `RELEASE=9e309ce up -d`.

## 2026-12-12 · Thumbnail preview WhatsApp = foto prewedding asli (diganti, lihat di atas)
- `9e309ce`: `img/og-nazhifa-yadul-20261212.jpg` (1200×630, 146.582 B, JPEG progressive q86) dari `prewed-01` paket owner. Hanya di-crop dan diperkecil, wajah tidak diubah. Kedua pengantin ada di tengah, jadi tetap terlihat saat WhatsApp memotong gambar jadi persegi. Yang diubah: `og:image` + `og:image:alt`, dan `twitter:image` ditambahkan. Judul dan deskripsi tetap. `og-preview.jpg` lama dibiarkan agar share lama tidak rusak.
- Production: backup `20261212T023336Z` (+config, checksum OK, QRIS ikut), MariaDB tidak dibuat ulang, web healthy. Publik (UA WhatsApp): meta baru terbaca, gambar 200 `image/jpeg` 146.582 B, sha256 = berkas repo.
- Rollback: `ln -sfn releases/4b05f5a app` + `RELEASE=4b05f5a up -d`.

## 2026-12-11 · Revisi final klien (ADR-059): Buka Undangan, sambutan sebelum data diri, Nazhifa & Yadul, VN bersuara
- Musik: sampul **Buka Undangan** sebelum Kisah Kami = izin suara di semua HP; autoplay tetap dicoba saat halaman dibuka (Musik 1 722–883 ms bila diizinkan). Volume 42%/100%, loop, transisi, mute, AudioSession tidak berubah.
- Alur tamu baru (dikoreksi owner): Buka Undangan → Kisah Kami → nama → karakter → **Sambutan** → taman. Tamu lama (profil di browser) → daftar profil; sambutan sekali per profil seperti sebelumnya. Tidak ada perubahan data/progres server.
- Nama publik: **Nazhifa & Yadul** (judul, film, sambutan, Pelaminan, monogram, metadata/preview WhatsApp, default CMS). Konten CMS production yang dipublikasikan hanya Galeri & Audio (tanpa nama) → tidak ada perubahan database.
- VN: berkas production berisi suara (RMS −17,8 dB) tetapi WebM MediaRecorder tanpa durasi/indeks → diam/tidak terputar di Safari/iPhone & dashboard di iPhone. Kini VN WebM/Ogg disimpan sebagai M4A/AAC (durasi lengkap); iPhone merekam AAC/MP4. Bukti: rekaman browser (Chrome, mic palsu) tersimpan M4A AAC 9,84 dtk, mean −21 dB / puncak 0 dB.
- Test: PHPUnit memori+konten 49/49 dan memori lengkap 58/58 (termasuk konkurensi kuota MariaDB), Pint/Larastan PASS. Playwright: game61 360+844 8/8 (alur baru, refresh → lanjutkan), integrasi 360 + regresi desktop/360 + game-size 15/15, memories 390 + media desktop 16/18 (+AudioSession iOS PASS saat diulang; gagal pertama = asersi instan, kini `poll`). "Kualitas adaptif" tetap gagal (CPU laptop, bukan regresi).
- QRIS: tidak diganti (QRIS baru belum diberikan); prosedur penggantian tanpa ubah kode di ADMIN_RUNBOOK.
- Production `7e134c7`: backup `20261211T150524Z` (+config, QRIS ikut), MariaDB tidak dibuat ulang, data tetap (3 tamu, 2 RSVP, 3 kenangan, 0 hadiah), QRIS sha256 = asli, `GIFT_PROVIDER=none`, health OK. VN uji pengantin dikonversi sekali ke M4A (AAC 3,08 dtk, mean −18,3 dB; WebM lama ada di backup). Publik: og:title/`<title>` "A Special Chapter - Nazhifa & Yadul", thumbnail sama, aset `?v=20261211b` 200. Playwright ke production (390×844, autoplay ketat): diam sebelum ketukan → musik 87 ms setelah Buka Undangan → Kisah Kami → sambutan sebelum form → nama → karakter ("Mulai perjalanan"); profil tidak dibuat (Turnstile asli). Belum: HP asli (iPhone Safari, Android Chrome, WebView WA/IG) untuk musik & VN.
- Koreksi urutan `4b05f5a` (sambutan setelah pilih karakter): game61-360 4/4 PASS (nama → kembali → karakter → sambutan → taman, intro_seen tercatat, refresh → lanjutkan). Production: backup `20261211T160515Z`, MariaDB tidak dibuat ulang, data tetap (4 tamu, 2 RSVP, 3 kenangan), QRIS aktif, Midtrans mati; Playwright production: film → form langsung, karakter → "Mulai perjalanan", musik 325 ms setelah Buka Undangan.
- Rollback: `ln -sfn releases/7e134c7 app` + `RELEASE=7e134c7 up -d`; sebelumnya `ln -sfn releases/d4692d2 app` + `RELEASE=d4692d2 up -d` (VN yang sudah M4A tetap bisa diputar oleh rilis lama).

## 2026-12-11 · Musik 1 sejak detik pertama + teks preview WhatsApp (ADR-058)
- Penyebab musik terlambat: (1) `WeddingMusic.start()` baru dipanggil `app.js` setelah semua skrip defer (seni/film/game) dieksekusi; (2) berkas Musik 1 baru dibuat & diunduh setelah `AudioContext` berjalan/gestur; (3) bus musik naik dengan τ 0,8 dtk (±2,4 dtk ke volume penuh). Berkas: jeda sunyi hanya 0,13 dtk (encoder), tidak diubah.
- Perbaikan `d4692d2`: `musik.js` dipindah tepat setelah `konten.js` dan memulai dirinya sendiri; elemen audio dibuat + `play()` dicoba saat halaman dibuka (ditolak → sudah ter-buffer, gestur pertama memutar sinkron). Berkas musik tanpa fade-in panjang (gamelan tetap). Volume 42%/100%, loop, pergantian track, mute, AudioSession tidak berubah. Preview share: og:title/`<title>` "A Special Chapter - Yadul & Nazhifa" + deskripsi owner. Cache-bust `musik.js`/`konten.js` `?v=20261211`.
- Trade-off owner: Musik 1 (±0,8 MB) diunduh sejak awal → budget ≤1,5 MB kini untuk aset selain stream Musik 1 (test game-size menghitung media terpisah).
- Test lokal: game-media (autoplay diizinkan: Musik 1 berbunyi 763 ms tanpa ketukan; autoplay ketat iOS/WebView; dua musik/mute/video) PASS; game-size PASS (non-musik 1.440.655 B, musik 792.181 B); judul game61-360 PASS. "Kualitas adaptif" tetap gagal seperti sebelumnya (CPU laptop, bukan regresi).
- Production: backup `20261211T132258Z` (+config, checksum & dump OK, QRIS ikut di storage), rilis `d4692d2` (build di VPS), MariaDB tidak dibuat ulang, data tetap (2 tamu, 1 RSVP), QRIS sha256 tetap = asli, `GIFT_PROVIDER=none`, health OK. Meta share dibaca crawler (UA WhatsApp) dengan teks baru; HTML `no-cache`/`DYNAMIC` (tidak ada cache CDN). Playwright ke production (390×844): autoplay diizinkan → Musik 1 berbunyi 749 ms sejak navigasi; kebijakan ketat → diam sebelum ketukan, berbunyi 104 ms setelah ketukan pertama; unduhan musik mulai ±0,57 dtk. Belum: HP asli. Preview WhatsApp yang sudah pernah dibagikan bisa tetap lama di cache WhatsApp per perangkat/chat.
- Rollback: `ln -sfn releases/222f31b app` + `RELEASE=222f31b up -d`.

## 2026-12-11 · FINAL LAUNCH: QRIS statis di Pos Amplop (Midtrans masih Business Review)
- QRIS asli owner (statis, POI 11, tanpa nominal → nominal bebas, CRC valid; penerima "Kedai Beliau", GoPay/GoBiz). Owner menguji transaksi sungguhan: penerima benar, dana diterima, tujuan pembayaran disetujui. Keputusan: ADR-057.
- Implementasi `222f31b`: gambar hanya di disk privat (`storage/app/private/gift/qris.jpg`, ikut backup storage), disajikan ke sesi tamu lewat `GET /api/v1/me/gifts/qris`. Tidak masuk git/CMS. Kartu QRIS bertema game + tombol Perbesar/Simpan + state loading/error. Tidak ada status lunas otomatis; hadiah dicatat manual (Dashboard → Gift → Catat hadiah, catatan "QRIS"). Midtrans tidak dihapus; production `GIFT_PROVIDER=none`. Cache-bust `?v=20261211` (app.js, amplop.js/css).
- Test lokal: PHPUnit `GuestGiftApiTest` 9/9, Pint PASS. Smoke Playwright 6 ukuran (360–1366, landscape 844×390): byte yang disajikan & berkas "Simpan QRIS" sha256 = asli, tanpa overflow, Esc hanya menutup zoom. 24/24 screenshot render ter-decode ke payload yang sama.
- Production: backup `20261211T125622Z` (+config, checksum & dump OK). `GIFT_QRIS_NAME` ditambahkan ke `production.env`. Berkas ditulis sebagai www-data (sha256 `a5bd09bd…b43d` = asli). Rilis `222f31b` (build di VPS), tanpa migrasi, MariaDB tidak dibuat ulang. Data tetap: 2 tamu, 1 RSVP, 0 hadiah.
- Smoke production: byte respons controller QRIS = asli (image/jpeg, inline), qrisOpen=true, gateway=false, manual=false (rekening belum disetujui), APP_DEBUG=false. Publik: index/app.js/amplop.js/css versi baru 200; `/api/v1/me/gifts/qris` tanpa sesi 401; jalur storage 404; `/admin/login` 200. Health OK (dari dalam container; dari luar 403 = aturan Nginx). Belum: render Amplop di browser production (Turnstile menolak Playwright) dan HP asli.
- Rollback: `RELEASE=eb27c8d` + `ln -sfn releases/eb27c8d app` + `up -d`; mematikan QRIS saja: kosongkan `GIFT_QRIS_NAME`, lalu `up -d app`.

## 2026-12-07 · Revisi UAT HP: autoplay musik, tombol akhir sambutan, posisi teks Kisah Kami
- Penyebab: (1) berkas musik baru di-`play()` setelah `AudioContext.resume()` (di luar gestur) dan tiap track memakai elemen `Audio` baru → iOS/WebView menolak diam-diam; pilihan mati tersimpan permanen (`localStorage`). (2) "Masuk ke taman" & "Ulangi sambutan" sama-sama `absolute` di titik yang hampir sama (selisih 10 px) → bertumpuk di 8/8 ukuran. (3) Teks film dipaku di puncak layar (area status bar/poni/toolbar in-app) untuk semua adegan dan menimpa label "Tahun ke-…".
- Perbaikan (ADR-056): musik dimulai di dalam gestur pertama, satu elemen audio untuk kedua track, `play()` ditolak → gestur berikutnya mencoba lagi; mute per kunjungan (`sessionStorage`). Tombol akhir sambutan dalam satu kontainer flex (kolom di HP, baris di layar lebar/landscape). Teks film diposisikan per adegan (`data-cap`): langit kosong (11% tinggi layar, ≥ safe-area) dan langit panel bawah untuk Pondok/Kabar Baru; ukuran teks adaptif. Lagu, volume, durasi, loop, CMS tidak berubah.
- Bukti: screenshot sebelum/sesudah 320×568, 360×640, 375×667, 390×844, 412×915, 430×932, 844×390, desktop (tombol overlap 8/8 → 0/8). Test baru "kebijakan autoplay ketat" (tiruan WebKit) PASS; gagal pada kode lama (Musik 2 diam).
- Regresi lokal (Playwright, expect 30 dtk karena Turnstile uji lambat di jaringan ini): game-regression 4 ukuran, Phase 6.1 (film, sambutan, ulangi) 3 ukuran, game-media (dua musik, fallback gamelan, SFX, autoplay ketat), game-size, integrasi (progres, RSVP, tiga profil, banyak tab), voice note (musik ditahan & dipulihkan), ucapan tulis PASS. Tidak terkait perubahan & bukan regresi: "kualitas adaptif" (CPU laptop: kode lama 201 u/dtk juga < 228), admin "sembunyikan Doa-doa Baik" & CMS galeri (bundle dashboard/data lokal lama), QRIS mock (`.env` lokal = midtrans_sandbox, tidak diubah), beberapa timeout jaringan (Google Fonts/Turnstile). DB dev lokal dimigrasi `2026_12_12_000001` (sudah ada di production).
- Deploy `eb27c8d` (+ `?v=20261207` pada 4 JS/CSS yang berubah: Browser Cache TTL Cloudflare 4 jam). Staging: backup `20261207T101758Z`, Playwright publik 8 ukuran PASS (aset baru 200, Musik 1 pada ketukan pertama di bawah kebijakan autoplay ketat, teks film terlihat di semua adegan). Production: backup `20261207T103657Z` (+config), MariaDB tidak dibuat ulang, data tetap (2 tamu, 1 RSVP, Audio v2), `GIFT_PROVIDER=none`; Playwright publik 320/390/844/desktop PASS. Belum diuji manual di staging/production: tombol akhir sambutan & Musik 2 (butuh centang Turnstile; lolos E2E lokal) dan HP asli.

## 2026-12-07 · Production final: musik final dipublikasikan, QA langsung di finallynotjustfriends.site
- Audit: production & staging menjalankan image `fe0b461`; `fe0b461..5625d1e` hanya test E2E, docs, `set-secret.sh` → kode runtime production sudah final, tidak di-build ulang. Galeri production identik (sha256) dengan staging/lokal. Selisih satu-satunya: revisi Audio v1 production `music`/`musicGame` = null (gate lisensi) → gamelan.
- Backup terenkripsi + terverifikasi sebelum perubahan: `backups/production/20261207T070218Z` (DB, storage, + `config.tar.gz.enc` berisi 4 env production).
- Dipublikasikan lewat ContentStore (akun developer, audit + riwayat): Audio **v2** = Musik 1 Until I Found You 0:00–1:06 (66 dtk, 42%) + Musik 2 You Make My Dreams 0:10–1:49 (99 dtk, 100%). Rollback: Dashboard → Audio & Sambutan → riwayat → pulihkan v1. Lisensi lagu: keputusan owner (permintaan deploy 2026-12-07).
- Config production diverifikasi: `GIFT_PROVIDER=none`, tanpa kunci Midtrans, `APP_DEBUG=false`, `WEDDING_DEV_LOGIN=false`. Tidak ada perubahan DNS/tunnel/container lain.
- QA production: Playwright publik 4 ukuran (unduhan awal 820.534 B, 0 media sebelum ketukan, Musik 1 66 dtk loop) PASS kecuali console error beacon Cloudflare Web Analytics yang diblokir CSP (dari edge Cloudflare, bukan aplikasi). Turnstile asli menolak Playwright (benar); alur tamu diuji di browser Orca setelah owner mencentang Turnstile: Musik 1 → Musik 2 (dari awal, loop, satu BGM), tamu kembali 5/6, RSVP, galeri 16 foto + video 854×480 menahan musik, Acara + Maps, ucapan teks, voice note, pelaminan 6/6 PASS. Video kenangan: kamera laptop dipakai aplikasi lain (`NotReadableError`, pesan + Coba lagi tampil) → uji ulang di HP. Dashboard (login Google owner) Overview/RSVP/Tamu/Ucapan/Voice Note/Gift/Audio PASS. Keamanan (404 .env/storage/mock-checkout, 401 API, CSP/HSTS/cookie secure) & container sehat PASS. Data uji dihapus (1 profil, 1 RSVP, 2 kenangan, 1 berkas); hitungan kembali 2 tamu / 1 RSVP / 0 kenangan.
- Terbuka: rekening transfer manual production belum diusulkan/disetujui (Amplop: "sedang tidak tersedia"); uji HP asli (iPhone/Android/WebView); Midtrans Production menunggu persetujuan.

## 2026-12-06 · Final QA & UAT: release `f6ff260` di staging · production menunggu persetujuan
- Laporan lengkap: `FINAL-QA-REPORT.md`. P0: 0 · P1 aplikasi: 0. Prasyarat production: backup otomatis (crontab kosong), UAT HP asli, lisensi musik, secret production.
- PHPUnit 308/2.725 PASS (1 skipped), Pint/Larastan PASS (stack sekali pakai di VPS). Staging: backup terenkripsi → migrasi → deploy `f6ff260`, smoke publik PASS.
- Diperbaiki: fixture ukuran untuk batas baru, status pembayaran paralel, lint Doa-doa Baik, test route bar HP. Terbuka P2: Nginx perlu `restart web` bila hanya `app` dibuat ulang.
- Belum diuji: suite Playwright lengkap (memori laptop habis; harness kini bisa memakai stack QA VPS), perangkat nyata, Google Login owner, notifikasi Midtrans asli.

## 2026-12-05 · Volume Musik 2 anjlok saat masuk game → diseimbangkan, volume per track di CMS
- Ukur (ffmpeg ebur128, tanpa konversi): Musik 1 −9,2 LUFS / true peak −0,5 dBTP; Musik 2 −16,8 LUFS / −1,2 dBTP (selisih 7,6 LU). Ditambah bug engine: gain "mood" gamelan (film 0,9 → game 0,6) ikut diterapkan ke berkas musik → total ±11 dB lebih pelan saat masuk game.
- Perbaikan: berkas musik kini memakai bus tetap (1); volume mood hanya untuk gamelan sintetis. CMS Audio punya **Volume Musik 1 (%)** dan **Volume Musik 2 (%)** (0–100, default 100; tidak pernah dikuatkan → tanpa clipping), juga dipakai sebagai target fade. Lokal dipublikasikan 42% / 100% → efektif ±−16,7 vs −16,8 LUFS, puncak −8,0 / −1,2 dBTP.
- Test: ContentMediaTest + ContentTest 16/16, Larastan PASS, Playwright game-media 4/4 (gain per track, bus tetap, media asli). Phase 7 belum dimulai.

## 2026-12-05 · Review 6.1: game publik masih memakai musik lama → penyebab: Galeri & Audio belum dipublikasikan
- Temuan: dashboard menampilkan **draf** impor, sementara tamu hanya menerima konten yang sudah dipublikasikan, sehingga game tetap memakai gamelan bawaan (`config.js` `music.src` kosong). Tidak ada bug kode atau cache: `published.js` dikirim `no-cache` + ETag.
- Perbaikan (lokal saja, atas permintaan review owner): draf Galeri (rev 15) & Audio (rev 16) dipublikasikan lewat ContentStore atas nama akun developer (riwayat & audit tercatat; bisa dipulihkan dari riwayat versi). Tidak ada deploy.
- Bukti nyata (Playwright, media asli tanpa pencegatan): Musik 1 = 66 dtk & loop sejak film sampai sambutan; Musik 2 = 99 dtk, mulai dari awal saat masuk game, loop; satu BGM tanpa gamelan; 16 foto + poster + MP4 asli berputar di Pos Galeri; musik dijeda saat video diputar dan saat merekam kenangan (mikrofon palsu), lalu lanjut. game-media 4/4 PASS.
- Phase 7 belum dimulai.

## 2026-12-05 · Finalisasi media Phase 6.1: galeri (16 foto + video), dua backsound, SFX klik · menunggu review owner
- Paket media owner diimpor ke **draf** CMS lokal (`content:import-media`): Galeri 16 foto (urutan & alt dari manifest) + video prewedding + poster; Audio Musik 1 & Musik 2. **Belum dipublikasikan**: owner meninjau lewat "Pratinjau di game" lalu Publikasikan. Media tidak masuk git (`/media-final*/` di .gitignore). Detail, ukuran & cara pindah ke staging/production: `MEDIA-REPORT.md`.
- Unduhan awal sebelum suara diizinkan: 1.413.850 B / 41 request (PASS ≤1,5 MB). Musik, foto dan video dimuat sesuai kebutuhan.
- Kedua lagu rekaman komersial: hanya untuk review lokal; lisensi wajib diurus owner sebelum publikasi internet.
- Test: PHPUnit ContentMediaTest 4/4 + ContentTest PASS; Larastan PASS; Playwright game-media 3/3, game-size, content-desktop 2/2 PASS.
- Phase 7 belum dimulai.

## 2026-12-05 · Login Google lokal berhasil · branding dashboard "Yadul & Nazhifa"
- OAuth Google lokal dikonfigurasi owner di `.env` (Client ID/secret terisi; nilai tidak dicetak). Akun developer login dengan Google: `google_sub` tertaut (audit `admin.google_linked`), peran `developer`, sesi aktif tersimpan di database. Akun owner (pengantin) tetap di whitelist, tertaut otomatis saat login Google pertama. Slot pengantin kedua belum aktif.
- Nickname yang berlaku: **Nazhifa** di semua tempat (keputusan owner). Dashboard (logo sidebar, halaman login) dikoreksi dari "Rifqi & Nadzhifah" ke "Yadul & Nazhifa"; label pembicara sambutan sudah "Yadul", "Nazhifa", "Yadul & Nazhifa". TypeScript + build dashboard PASS.
- Phase 7 belum dimulai.

## 2026-12-05 · Review visual Phase 6.1 disetujui owner (dengan revisi terakhir) · Phase 7 belum dimulai
- Doa setelah salaman: transliterasi diganti sesuai owner ("Barakallahu lakuma wa baraka ‘alaikuma wa jama‘a bainakuma fi khair."), Arab & terjemahan tetap; salaman bisa diulang. Playwright salaman desktop + 360 PASS.
- Whitelist Google Login (lokal, `admin:create`, Google saja tanpa kata sandi): **owner (pengantin)** dan **developer**. Atas persetujuan owner, dua akun uji sintetis di DB lokal dihapus untuk membebaskan slot (audit log tetap). Sisa 1 slot untuk pengantin kedua (belum diaktifkan). Catatan: test E2E "login pertama" membuat akun ujinya sendiri dan akan memakai slot itu bila dijalankan — hapus akun ujinya lagi sesudahnya atau jalankan sebelum slot pengantin kedua diisi. Staging/production: ADMIN_RUNBOOK "Provisioning admin".
- Persetujuan rekening tidak dilonggarkan: dengan satu owner, developer mengusulkan dan owner menyetujui (reauth); owner tidak menyetujui usulannya sendiri.
- Foto galeri & backsound final menyusul.

## 2026-12-05 · Hasil Midtrans Sandbox disetujui owner · menunggu review visual Phase 6.1
- **Release blocker (sebelum pembayaran production):** webhook yang dikirim langsung oleh Midtrans ke endpoint HTTPS publik aplikasi (`/api/v1/webhooks/midtrans`), diverifikasi dengan Signature Secret Key + cek ulang status. Dijalankan setelah endpoint HTTPS tersedia (staging). Dicatat di ROADMAP Phase 7.
- Pemisahan Sandbox vs production tetap: kolom `environment` (mock/sandbox/live) dipisah di dashboard & rekonsiliasi, kredensial terpisah, adapter hanya ke host sandbox, production menolak boot selain `GIFT_PROVIDER=none`.
- Phase 7 **belum dimulai**: owner masih melakukan review visual Phase 6.1.

## 2026-12-05 · Midtrans Sandbox asli: diuji end-to-end (kecuali notifikasi dari internet)
- Konfigurasi (dicek tanpa mencetak nilai): provider `midtrans_sandbox`, Server Key format sandbox, Signature Secret Key terisi dan **berbeda** dari Server Key, semua host sandbox, environment local.
- Checkout Snap asli: 201 (±0,9 dtk), URL `app.sandbox.midtrans.com`; Idempotency-Key sama → hadiah sama, Snap dipanggil sekali. Status API sebelum bayar: `not_found` → pending.
- Halaman Snap asli langsung menampilkan **QRIS** (Rp25.000, order ID kita, batas ±60 menit) → `enabled_payments: other_qris` **terverifikasi**. Nama merchant di Snap = "Rahma" (pengaturan akun Midtrans owner).
- Dibayar lewat simulator QRIS Sandbox resmi → status API `settlement`/QRIS.
- Webhook lewat HTTP ke aplikasi (notifikasi bentuk Midtrans, ditandatangani dalam proses dengan key owner): palsu 401, tanda tangan Server Key 401, valid 200 → `paid` setelah cek ulang ke Midtrans, duplikat tanpa event ganda; biaya tetap "tidak diketahui"; rekonsiliasi sandbox Rp25.000 belum tercatat dicairkan. Log hanya berisi alasan (tanpa key/tanda tangan).
- Belum diuji: notifikasi yang benar-benar dikirim server Midtrans (butuh URL publik HTTPS; release blocker Phase 7/8). Data uji: tamu "Uji E2E Sandbox Midtrans" (dibersihkan teardown E2E).

## 2026-12-05 · Tautan Google Maps lokasi acara dari owner
- `https://maps.app.goo.gl/4jjPf27UDL9KAkFx6` dipasang sebagai nilai bawaan (config.js & CMS); tombol "Buka Google Maps" di Pos Acara aktif. Diuji: ContentTest 12/12, Playwright Pos Acara PASS.

## 2026-12-05 · Nama panggilan pengantin wanita: "Rahma" → "Nazhifa" (keputusan owner)
- Branding kini "Jalan Berdua — Yadul & Nazhifa"; monogram Y&N. Diubah di nilai bawaan game & CMS (nama tampilan saja; identifier teknis seperti folder wajah `rahma/` tetap). Konten CMS yang sudah dipublikasikan (bila ada) diubah lewat dashboard Profil Pengantin & Kisah Kami.
- Diuji: PHPUnit ContentTest 12/12, Playwright Phase 6.1 desktop 3/3 + judul 360px PASS.

## 2026-12-05 · Midtrans Sandbox asli: konfigurasi disiapkan (belum diuji dengan key asli)
- Verifikasi notifikasi kini memakai Signature Secret Key (ADR-055), rotasi didukung, key berformat production ditolak; test PHPUnit gift 24/24 PASS, Larastan PASS.
- Owner mengisi sendiri di `backend/.env` (tidak di-commit): `MIDTRANS_SERVER_KEY`, `MIDTRANS_SIGNATURE_SECRET_KEY` (opsional `MIDTRANS_SIGNATURE_SECRET_KEY_PREVIOUS`), lalu `GIFT_PROVIDER=midtrans_sandbox`. Client Key tidak dipakai. Production tetap nonaktif.
- Release blocker tetap: transaksi sandbox nyata end-to-end (checkout QRIS, notifikasi lewat URL publik HTTPS, cek ulang status) + verifikasi `other_qris`.

## 2026-12-05 · Phase 6.1 (Game & Animation Refinement) selesai · menunggu review visual owner
Phase 6 disetujui. Laporan lengkap: `PHASE6.1-REPORT.md`; brief: `PHASE6.1-REVISION.md` (termasuk revisi 2a: sambutan tanpa suara). Branch sama, tanpa push/deploy/pembayaran live/Phase 7.
- Wajah foto Yadul & Rahma (body-only non-destruktif + layer stiker, dimuat per adegan, fallback aman), film 8 bab, sambutan dialog animasi tanpa VN, salaman & doa (lokal, berulang), SFX sintetis, data resmi + countdown akad, pratinjau admin tanpa data tamu (ADR-051…054).
- Hasil: PHPUnit 297/2635 PASS; Pint/Larastan PASS; Playwright Phase 6.1 (desktop/360/844), regresi game, ukuran, integrasi, CMS, Amplop PASS. Unduhan awal 1.407.815 B / 41 request.
- Menunggu owner: review visual, URL Maps dari QR undangan, input rekening BNI lewat dashboard, backsound/galeri/foto OG.

## 2026-12-05 · Phase 6 (CMS) selesai · disetujui
Phase 5 disetujui. Laporan lengkap: `PHASE6-REPORT.md`. Branch sama, tanpa push/merge/deploy; pembayaran production nonaktif; kenangan tidak dihapus otomatis.
- Konten Undangan: Profil Pengantin, Jadwal Acara, Galeri, Kisah Kami, Audio & Sambutan, Pengaturan Game — draf, pratinjau di game sungguhan, publikasi, riwayat & rollback, validasi upload, audit (ADR-046…050).
- Game: `published.js` + `js/konten.js` menimpa hanya bagian terpublikasi; nama pengantin tidak lagi tertanam di kartu Pelaminan/galeri/sambutan; musik kustom dimuat setelah audio diizinkan. Animasi/karakter/alur tidak diubah (Phase 6.1).
- Hasil: PHPUnit 296/2625 PASS; Larastan/Pint/TS/lint/build PASS; Playwright CMS 2/2, regresi+ukuran+integrasi 17/17, review visual PASS. Unduhan awal 1.337.386 B / 34 request.
- Release blocker dicatat di ROADMAP: verifikasi QRIS + sandbox Midtrans asli sebelum pembayaran online; retensi kenangan (ADR-039) belum disetujui.
- Keputusan: setujui Phase 6; OG/SEO dinamis (opsional, Phase 8).

## 2026-12-05 · Phase 5 (Wedding Gift) selesai · disetujui
Checkpoint 1 disetujui. Laporan lengkap: `PHASE5-REPORT.md`. Branch sama, tanpa push/merge/deploy; pembayaran production tidak aktif (tidak ada adapter live, production menolak `GIFT_PROVIDER` selain `none`).
- Server: GiftLedger, provider mock + Midtrans sandbox, API tamu, webhook bertanda tangan + ambil ulang status, review transfer, tunai, koreksi, rekening penerima dengan persetujuan pengantin lain + konfirmasi ulang, pencairan & rekonsiliasi (ADR-040…045).
- Game: Pos Amplop lazy (`js/amplop.js`, `css/amplop.css`), QRIS mode uji, transfer bank, anonim. Dashboard: Wedding Gift, Riwayat Transaksi, Pencairan Dana.
- Hasil: PHPUnit 285/2413 PASS; konkurensi MariaDB PASS 3×; Pint/Larastan/TS/lint/build PASS; audit 0 kerentanan; Playwright Amplop 6/6, regresi game 5/5, integrasi 12/12, review visual admin PASS; Midtrans sandbox sungguhan SKIPPED (tanpa key).
- Dev: `GIFT_PROVIDER=mock` di `backend/.env` lokal; DB dev sudah dimigrasi.
- Keputusan: setujui Phase 5; aktivasi production tetap butuh konfirmasi merchant tertulis + rekening terverifikasi + adapter live yang di-review; retensi kenangan (ADR-039) masih terbuka.

## 2026-12-05 · Phase 4 (Wedding Memories) selesai · menunggu review gate
Phase 3 disetujui. Branch sama, tanpa push/merge/deploy. `assets/` dan `_arsip/` tidak diubah. Engine game: `game.js` tidak berubah di Phase 4; `musik.js` +`hold()` (menahan gamelan saat merekam tanpa mengubah pilihan suara tamu).

### Catatan Phase 3 yang diselesaikan
- Tombol Putar kisah/Suara di lanskap & indikator simpan yang tertutup peta: sudah diperbaiki di commit Phase 3 (`f29b204`), diverifikasi ulang dengan screenshot.
- **Antrean progres lama setelah "Main ulang":** kunjungan kini membawa nomor run; server menolak run lama (409 STALE_RUN), klien membuang antrean run lama (test PHPUnit + E2E).
- **Banyak tab:** E2E dua tab dengan profil berbeda membuktikan tulisan tab lama ditolak (PROFILE_CHANGED) dan data tidak tertukar.
- **Turnstile (kunci uji resmi Cloudflare)** di dev & E2E: berhasil (token dummy sampai server), sitekey selalu-gagal, script gagal dimuat → coba lagi, token sudah dipakai (`timeout-or-duplicate`), timeout/outage (fail closed 503), retry dengan token baru, token kebesaran. Production menolak boot dengan kunci kosong atau kunci uji, dan memeriksa `hostname`. **Temuan:** secret uji selalu-lolos ternyata menerima token apa pun (bukan hanya token dummy seperti di dokumentasi) — alasan tambahan kunci uji tidak boleh ke production (ADR-037).

### Implementasi Phase 4
- **Game (lazy-load `js/kenangan.js` 9,0 KB gzip + `css/kenangan.css` 1,5 KB, hanya saat Pos Ucapan dibuka):** tiga kartu (Tulis Ucapan, Rekam Suara, Rekam Video) dengan status, pratinjau kiriman aktif, sisa kesempatan, tombol buat/rekam, persetujuan, lewati pos. Ucapan: textarea, penghitung, draf otomatis (meneruskan draf Phase 3), pratinjau, kirim + 1 revisi. Suara: izin hanya saat ditekan, timer, meter level, berhenti otomatis 10 dtk, pratinjau, rekam ulang, unggah dengan progres. Video: kamera depan, ganti kamera bila ada, hitung mundur 3, berhenti otomatis 5 dtk, pratinjau, unggah. Negosiasi MIME (`isTypeSupported`), kualitas adaptif per perangkat, ukuran dicek sebelum kirim. Draf rekaman di IndexedDB per profil (24 jam), dihapus hanya setelah 2xx; kunci idempoten disimpan bersama draf (juga untuk ucapan) sehingga refresh setelah respons hilang tidak menggandakan. Musik & render game ditahan selama merekam/pratinjau; track, timer, dan object URL dilepas saat batal/tutup/ganti tampilan; izin yang baru diberikan setelah dialog ditutup langsung dilepas; rekaman dihentikan bila tab disembunyikan.
- **Server:** migrasi `2026_12_07_000001_create_memories_tables` (`memories`, `memory_versions`, `memory_exports`), `App\Memory\MemoryStore` (reservasi → validasi → pindah → commit, ADR-033), `MediaProbe` (magic bytes + ffprobe + decode penuh + deteksi terpotong, ADR-034), `MediaResponse` (Range, no-store), endpoint `GET /me/memories`, `PUT /me/memories/text`, `POST /me/memories/{audio|video}`, `GET /me/memories/{kind}/media`; rate limit unggah per sesi (bukan per IP); batas transport 600 000 B; kuota storage global aman terhadap unggahan paralel; cleanup terjadwal dan perintah hapus atas permintaan tamu.
- **Dashboard:** menu Ucapan / Voice Note / Video aktif (cari nama/Guest ID, filter baca, favorit, perlu ditinjau, status kiriman, sumber, tanggal, urutan, paginasi server, pilih banyak, tandai dibaca, putar lazy, unduh individual, ZIP pilihan/semua sesuai filter dengan status antrean, CSV ucapan); Overview panel Kenangan (jumlah per jenis, belum dibaca, storage); Detail Tamu bagian Kenangan; Pengaturan Kenangan (sakelar utama + per jenis, batas karakter 50–1000, kuota storage 100–20 480 MB). Data demo: 825 ucapan, 332 voice note, 198 video sintetis untuk 2.000 profil.
- **Dev:** image Docker dev kini berisi `ffmpeg`/`ffprobe` 7.1.5.

### Perubahan dari luar sesi ini
Selama Phase 4, beberapa berkas di worktree diubah di luar sesi Claude ini (pemiliknya tidak diketahui dari sesi ini; satu sesi lain di mesin berstatus idle). Isinya ditinjau baris per baris, konsisten, dan dipertahankan: penjaga sesi async di `kenangan.js`, kunci idempoten ucapan yang bertahan setelah refresh, draf yang dihapus hanya bila kuncinya cocok, header `X-Guest-Profile` eksplisit, `profileId` eksplisit di draf `tamu.js`, pemuat aset per berkas di `app.js`, cleanup ekspor yang aman terhadap race, dua test E2E baru (revisi ucapan respons hilang; izin mikrofon setelah dialog ditutup), pemeriksaan isi ZIP di E2E admin, ZIP "semua kenangan" (migrasi `2026_12_07_000002`, `kind = all`), `retry_after` queue 930 dtk (di atas timeout job ZIP 900 dtk — nilai lama 90 dtk akan menjalankan ulang job ZIP yang masih berjalan secara paralel), dan README game yang diperbarui.

### Perintah & hasil (dijalankan)
| Pemeriksaan | Hasil |
| --- | --- |
| Pint / Larastan level 7 | PASS (163 berkas) / PASS (0 error) |
| PHPUnit (MariaDB) | PASS **256 test / 1991 assertion**, 0 skipped (termasuk grup `network`: siteverify Cloudflare sungguhan) |
| TypeScript / lint+format / build dashboard | PASS / PASS / PASS |
| composer audit, npm audit (backend, e2e) | PASS (0 kerentanan) |
| Playwright run penuh terakhir yang selesai | 50 / 54 PASS; 4 gagal diperbaiki lalu diverifikasi ulang: tiga profil (desktop ✔), ZIP admin ✔, video 390 ✔ ×3, + 2 test baru ✔ |
| Playwright run konfirmasi final | **Dihentikan otomatis karena memori sistem hampir habis** setelah 5/5 PASS (regresi game 4 ukuran + integrasi). Tidak dijalankan ulang. |

**Belum diverifikasi ulang setelah perbaikan:** "tiga profil" pada proyek 360 (perbaikan test sama dengan desktop yang sudah PASS). Run penuh perlu diulang saat memori cukup.

### Ukuran & kualitas rekaman (perangkat palsu Edge — bukan HP nyata)
- Voice note: `audio/webm` (Opus) 38 112 B, 9 840 ms (berhenti otomatis), sama di desktop/390/844.
- Video: `video/mp4` (H.264) 171–175 KB, 4,8 dtk, 640×480 (desktop, 390, 844). Di bawah 500 KB dengan langkah kualitas pertama.
- Fixture sintetis ffmpeg (PHPUnit): Opus/WebM, Opus/Ogg, AAC/MP4, WebM tanpa header durasi, VP8+Opus/WebM, H.264+AAC/MP4 diterima; >10 dtk, >100 KB, >5 dtk, >500 KB, >1280 px, terpotong, PHP/PNG berganti nama, jenis tertukar ditolak.

### Pemakaian resource (PC dev, Docker Desktop Windows — bukan VPS)
- Validasi per berkas: 250–300 ms wall, 160–185 ms CPU proses anak, puncak RSS 57–113 MB (batas 512 MB virtual, 10 dtk).
- Unggah end-to-end lokal (HTTP, termasuk validasi): 0,49–0,58 dtk.
- ZIP massal: 332 voice note → 5,6 MB dalam 9,8 dtk; 198 video → 13,3 MB dalam 6,8 dtk; memori PHP ±28 MB konstan; CPU ±0,1–0,3 dtk (I/O bind-mount mendominasi).
- Dashboard 2.000 profil: halaman Kenangan 106–184 ms, 6 query; Overview 177 ms, 15 query.
- Storage demo: 530 berkas aktif, 18,8 MB.
- **Unduhan awal game:** 1 350 858 B / 32 request (Phase 3: 1 346 436 B; +4,4 KB), di bawah 1,5 MB; perekam tidak termasuk (dicek otomatis).

### Temuan selama Phase 4 (sudah ditangani)
- Berkas terpotong lolos pemeriksaan header → decode penuh + perbandingan durasi header vs paket.
- `prlimit` 256 MB menggagalkan thread ffmpeg; decode acak gagal karena arena malloc → 512 MB + `MALLOC_ARENA_MAX=2` (stabil 40/40).
- Peringatan stderr ffmpeg pada MP4 yang sah sempat menolak rekaman valid → hanya kegagalan decode (exit) yang menolak; peringatan dicatat ringkas.
- Tandai dibaca otomatis saat diputar membuat item hilang dari daftar "belum dibaca" → ditandai manual.
- Pemutar audio inline lebar 0 → lebar tetap.
- Halaman POST di balik konfirmasi kata sandi berakhir 405 → route GET pendamping.
- Iterator direktori PHP di mount 9p hanya melihat 90/601 berkas → cleanup memakai `readdir()` (ADR-038); 340 berkas yatim dev terhapus.
- Test lama yang menjalankan data demo sempat menulis berkas sintetis ke storage dev → `Storage::fake`.

### Risiko & keterbatasan
- **Belum diuji di perangkat nyata:** Android Chrome, iOS Safari, Firefox, WebView WhatsApp/Instagram. Semua rekaman E2E memakai kamera/mikrofon palsu Edge. Perekaman di HP lewat IP LAN butuh HTTPS (belum disiapkan).
- Kualitas suara/wajah nyata, perilaku `interactive-widget`, dan FPS di HP belum diukur.
- Temuan terbuka (kecil): pratinjau rekaman di lanskap 844×390 terbuka dalam keadaan tergulir ke bawah sehingga pemutar perlu digulir ke atas.
- Kebijakan retensi & penghapusan final belum disepakati (dibutuhkan sebelum production).
- Moderasi hanya penanda internal; tidak ada penyaringan otomatis isi rekaman (sengaja, tidak ada AI/pihak ketiga).
- Angka performa dari PC dev; uji beban di Phase 7.

### Keputusan diperlukan
1. Setujui Phase 4 dan lanjut Phase 5 (Wedding Gift: transfer manual + review, tunai, koreksi append-only, adapter mock + Midtrans sandbox).
2. Kebijakan retensi kenangan setelah acara (simpan sampai dihapus pemilik, atau batas waktu tertentu).

### Rollback
Commit Phase 4 terpisah (`git revert` per commit). Migrasi: `php artisan migrate:rollback --step=1` (menghapus tabel kenangan; jalankan `wedding:memories-delete`/hapus folder `storage/app/private/media` bila perlu). Data demo: `wedding:demo-data --clear` (termasuk berkas).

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
