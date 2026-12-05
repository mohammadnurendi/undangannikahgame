# Laporan Phase 5 — Wedding Gift

Tanggal: 2026-12-05 · Branch: `RendiGantengBanget/jalan-berdua-project-setup` · Status: **menunggu persetujuan pemilik (Phase 5 Gate)**. Tanpa push, merge, deploy, atau pembayaran production.

## 1. Ringkasan
Pos Amplop kini terhubung ke server: QRIS lewat penyedia pembayaran **mode uji** (simulasi lokal atau Midtrans sandbox), transfer bank dengan konfirmasi opsional, dan hadiah anonim. Dashboard punya tiga menu Keuangan: Wedding Gift, Riwayat Transaksi, Pencairan Dana. Hadiah tetap opsional; tamu bisa melewati pos.

**Pembayaran production tidak aktif.** Tidak ada adapter live; production menolak boot bila `GIFT_PROVIDER` bukan `none`; Midtrans hanya menerima kunci `SB-Mid-server-…` dan URL sandbox yang dikompilasi.

## 2. Yang dibangun
**Server** (`app/Gift/`, ADR-040…045)
- `GiftLedger`: satu-satunya penulis `gifts`; transisi status di-allowlist; setiap perubahan → `gift_events` (append-only, `dedupe_key` UNIQUE) dalam transaksi yang sama.
- Webhook `POST /api/v1/webhooks/{mock|midtrans}`: tanpa sesi/CSRF, tanda tangan diverifikasi, lalu status **diambil ulang dari provider**; order/nominal/mata uang dicocokkan. Tidak cocok → status tidak berubah, ditandai "perlu ditinjau".
- Redirect kembali dari checkout tidak pernah menandai lunas; `GET /me/gifts/{id}` memeriksa ke provider. `wedding:gifts-sync` (5 menit) sebagai jaring pengaman.
- Transfer bank: klaim tetap "menunggu" sampai admin mencentang "sudah dicocokkan dengan mutasi" (diwajibkan server). Bukti gambar opsional, dicek isinya, privat, ≤1,5 MB.
- Tunai: dicatat admin. Koreksi = pembatalan + pengganti; riwayat tidak pernah dihapus. Nominal QRIS tidak bisa dikoreksi admin.
- Rekening penerima: diusulkan admin mana pun, disetujui **pengantin lain yang bukan pengusul** dengan konfirmasi ulang ≤5 menit; satu usulan menunggu; rekening lama "Diganti". Audit hanya menyimpan 4 digit terakhir.
- Pencairan: dicatat manual dari laporan settlement, dibatalkan dengan alasan; rekonsiliasi per jenis uang.

**Anonimitas:** tanpa nama/pengirim/tautan tamu/referensi di daftar, pencarian nama, export CSV, detail tamu, dan riwayat transaksi. Membuka identitas: konfirmasi ulang + tercatat audit, berlaku 10 menit. Tamu diberi tahu anonim bukan jaminan mutlak.

**Game** (`js/amplop.js` 6,5 KB gzip + `css/amplop.css` 1,2 KB, dimuat hanya saat pos dibuka): chip nominal + nominal lain, opsi anonim, label **MODE UJI**, QRIS → checkout → kembali tanpa film, pos terbuka otomatis dengan status dari server (polling terbatas), transfer bank (salin rekening/nominal, konfirmasi + bukti), riwayat hadiah milik profil. Rekening dihapus dari `config.js` (kini dari dashboard). Animasi, karakter, dan aset tidak diubah.

**Dashboard:** ringkasan (uang nyata terpisah dari uang uji; biaya/bersih "Tidak diketahui"), filter, export CSV, dialog tunai/koreksi, review transfer, riwayat event, rekening & pencairan, panel Overview, bagian Hadiah di Detail Tamu, sakelar Hadiah/QRIS/Transfer di Pengaturan.

## 3. Perintah & hasil (dijalankan)
| Pemeriksaan | Hasil |
| --- | --- |
| Pint / Larastan level 7 | PASS (191 berkas) / PASS |
| PHPUnit (MariaDB) | PASS **285 test / 2413 assertion** |
| Konkurensi MariaDB (proses paralel) | PASS 3× berturut-turut: notifikasi sama ×6 → 1 perubahan; checkout kunci sama ×6 → 1 hadiah |
| TypeScript / lint+format / build dashboard | PASS |
| composer audit, npm audit (backend, e2e) | 0 kerentanan |
| Playwright Amplop desktop + 360×640 | PASS 3/3 + 3/3 |
| Playwright regresi game 4 ukuran + ukuran unduhan | PASS 5/5 |
| Playwright integrasi game desktop | PASS 12/12 |
| Review visual admin (14 halaman × 5 ukuran × terang/gelap, tanpa scroll horizontal) | PASS |
| Midtrans sandbox sungguhan | **SKIPPED** — belum ada server key sandbox |

Skenario wajib ROADMAP yang teruji: berhasil, gagal, kedaluwarsa (scheduler), refund, duplikat (berurutan, paralel, dan lewat HTTP nyata), urutan terbalik, settlement terlambat, webhook palsu (tanda tangan salah, order tidak dikenal, provider lain), manipulasi nominal/mata uang, key non-sandbox, host checkout asing, browser tidak bisa menandai lunas, bukti palsu/kebesaran, idempotensi, kebocoran anonim (daftar, cari, export, detail tamu), koreksi, persetujuan rekening (developer ditolak, pengusul ditolak, konfirmasi ulang kedaluwarsa ditolak).

**Unduhan awal game:** 1.331.739 B / 32 request (≤1,5 MB); Amplop tidak termasuk (dicek otomatis).

Screenshot (lokal, gitignore): `e2e/artifacts/game-gift-{desktop,360}-40…47-*.png`, `e2e/artifacts/review/*-{wedding-gift,riwayat-transaksi,pencairan-dana}.png`.

## 4. Temuan selama Phase 5 (sudah ditangani)
- Referensi yang diketik tamu bisa berisi nama → disembunyikan untuk hadiah anonim dan hanya dicari persis (ADR-043).
- Halaman checkout simulasi meminta `/favicon.ico` (404 di konsol) → ikon inline.
- Rekonsiliasi di ponsel menyembunyikan kolom "Belum tercatat" → tampilan bertumpuk.
- Seluruh suite PHPUnit kehabisan memori CLI 128 MB → `memory_limit` 512M khusus test runner (`phpunit.xml`).
- Empat test Pengaturan disesuaikan dengan tiga sakelar Hadiah; validasi tetap wajib + boolean, dengan test baru yang membuktikannya.

## 5. Risiko & keterbatasan
- Midtrans sandbox belum diuji dengan server key sungguhan; nilai `enabled_payments` QRIS (`other_qris`) belum terkonfirmasi. Notifikasi Midtrans butuh URL publik HTTPS.
- Anonimitas tidak absolut: data pembayaran tetap tersimpan untuk rekonsiliasi; admin bisa membukanya (teraudit).
- Konfirmasi ulang Google membuktikan akun Google yang sama, bukan password diketik ulang (ADR-025).
- Belum diuji di HP nyata, Safari/iOS, atau WebView WhatsApp/Instagram; halaman checkout Midtrans dibuka di tab yang sama.
- Data demo hadiah untuk uji skala dashboard belum dibuat.
- Append-only hanya di tingkat aplikasi; admin DB/VPS tetap bisa mengubah.

## 6. Keputusan diperlukan (Gate)
1. Setujui Phase 5.
2. Aktivasi production tetap ditunda sampai ada: konfirmasi tertulis kelayakan merchant untuk hadiah pernikahan pribadi, rekening penerima terverifikasi milik pengantin, dan adapter live yang di-review.
3. (Opsional) Server key Midtrans sandbox untuk smoke test sungguhan.
4. Masih terbuka dari Phase 4: kebijakan retensi kenangan (ADR-039).

## 7. Rollback
Commit Phase 5 terpisah (`git revert` per commit, urutan terbalik). Migrasi: `php artisan migrate:rollback --step=1` menghapus empat tabel hadiah (hanya data uji di dev). Hapus `GIFT_PROVIDER` dari `backend/.env` lokal.

## 8. Git
`abbc22d` feat(gifts) server & backend admin · `0ac4365` feat(dashboard) halaman Keuangan · `185797d` feat(game) Pos Amplop + E2E · `63f1225` test(gifts) konkurensi MariaDB · `20c07fe` fix(dashboard) rekonsiliasi ponsel · commit dokumen (laporan ini, ADR-040…045, ARCHITECTURE, LOCAL_DEV, ADMIN_RUNBOOK, STATUS).
