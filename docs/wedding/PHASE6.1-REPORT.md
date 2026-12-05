# Laporan Phase 6.1 — Game & Animation Refinement

Tanggal: 2026-12-05 · Branch: `RendiGantengBanget/jalan-berdua-project-setup` · Status: **menunggu review visual owner (gate sebelum Phase 7)**. Tanpa push, deploy, pembayaran live, atau Phase 7. Mengikuti `PHASE6.1-REVISION.md` (termasuk revisi owner 2a: sambutan tanpa suara).

## 1. Ringkasan
Game utama dipertahankan: badan, kostum, lingkungan, kontrol, NPC, urutan enam pos, backend, dan semua fungsi Phase 1–6. Perubahan terfokus:
1. **Wajah foto Yadul & Rahma** di film, layar judul, sambutan, pelaminan (film & game), dan salaman.
2. **Film pembuka 8 bab** dengan ekspresi per beat.
3. **Sambutan dialog animasi tanpa VN/voice over** (revisi owner).
4. **Salaman & Ucapkan Doa** di pelaminan.
5. **SFX sintetis**.
6. **Data resmi pengantin & acara**, plus countdown ke akad.
7. **Pratinjau admin tanpa data tamu**.

VN sambutan, foto galeri, dan backsound final tetap ditunda.

## 2. Wajah (ADR-051)
- Sumber `assets/expressions/{yadul,rahma}` (20 stiker milik owner) disalin ke repo tanpa diubah. Untuk game diperkecil ke 224 px (`img/wajah`, ±10 KB per berkas); sheet mentah tidak ikut diunduh tamu.
- `tools/wajah.py` (di luar `dist`) membuat salinan **body-only** sprite jalan (`img/badan/*`; berkas asli tidak disentuh) dan menghitung anchor dagu + lebar kepala lama per frame (`js/data/wajah.js`).
- Pelaminan duduk: stiker menutup kepala lama sepenuhnya, sehingga sofa dan lengkung bunga tetap utuh. Tidak pernah ada dua kepala.
- Stiker tidak dicerminkan (ada simbol/tulisan) dan bergoyang ringan saat berjalan. Ekspresi berganti per beat adegan, tidak per frame, dan tidak ada lip-sync palsu.
- `yadul/smile` (halo + sayap) hanya dipakai untuk humor "jaga sikap" saat ta'aruf. `yadul/calm` (ZZZ) tidak dipakai, supaya tidak terkesan mengejek kegiatan mondok.
- **Pemuatan:** wajah dimuat per adegan, satu adegan lebih awal. Adegan menunggu wajah wajibnya, jadi tokoh tidak pernah tampil tanpa kepala. Bila semua wajah seseorang gagal, dipakai sprite asli (diuji).
- Warna `kerudung` bawaan di film disamakan dengan hijab di foto (#8f7d7f), supaya selendang di bawah wajah menyatu. Warna ini bisa diubah di CMS.
- Tamu pemain dan NPC tetap memakai kepala chibi mereka.

## 3. Film pembuka 8 bab (ADR-052)
Urutan bab: Sejak SD → Lulus SD (konfeti, berpisah) → Enam Tahun Mondok (layar terbelah, "Tahun ke-1…6", siang-malam berganti, ikon belajar) → Kabar Baru (awal kuliah, gelembung notifikasi) → Salah Tingkah (gugup/malu, hati) → Ta'aruf (berjarak sopan, ngobrol) → Mantap Melangkah (payung → pelangi) → Menuju Halal (pelaminan, kembang api, penutup "Yadul & Rahma" + undangan).
- Durasi total ±63 detik.
- Tetap autoplay, bisa dilewati, dan bisa diputar ulang.
- Papan nama tidak lagi menyebut nama SD, pondok, atau kampus. Tidak ada tanggal, kejadian, atau dialog faktual baru.
- Monogram pelaminan kini "Y&R" dan mengikuti nama panggilan dari CMS.
- CMS: bab bertambah dari 6 ke 8. Versi lama dilengkapi nilai bawaan saat dibaca dan tidak pernah ditulis ulang (diuji: versi lama tetap bisa dipulihkan).

## 4. Sambutan — dialog animasi tanpa suara (ADR-053, revisi owner)
- Delapan kalimat sesuai urutan owner (Bersama/Rahma/Yadul).
- Teks diketik (typewriter) dengan suara ketik halus yang ikut tombol Suara.
- Ekspresi pembicara **dan** pendengar: wajah keduanya di pelaminan ikut bereaksi. Gestur potret: lompat, angguk, miring, getar.
- Efek: jeda komedi sebelum "Who's there?", ketukan pintu (suara tok-tok + kotak bergetar), hati, dan konfeti/kembang api.
- Untuk "Bersama", dua wajah tampil berdampingan.
- Kontrol: **Percepat** (×3), ketuk/Enter untuk menyelesaikan teks lalu lanjut, **Lewati**, **Ulangi sambutan** di akhir, dan "Putar ulang sambutan" di layar judul.
- Tidak ada request audio sambutan maupun TTS (diuji).
- CMS: teks 8 kalimat tetap bisa diedit; upload audio per kalimat tetap ada dengan label "belum diputar".

## 5. Salaman & doa (ADR-054)
- Tombol **Salaman & Ucapkan Doa** di kartu Pelaminan. Pemain berjalan ke depan pelaminan, memberi salam dengan tangan mengatup dari jarak wajar (🙏, membungkuk ringan, tanpa kontak fisik), lalu pasangan bereaksi (wajah *love* + hati + SFX).
- Doa ditampilkan dalam Arab (RTL), Latin, dan terjemahan, disajikan sebagai doa untuk kedua pengantin (bukan kutipan hadis verbatim). Setelah itu muncul ucapan terima kasih pasangan.
- Bisa diulang ("Salaman lagi") dan dibatalkan aman bila pemain bergerak. Tidak mengirim apa pun ke server (diuji: tidak ada request tulis, dan jumlah RSVP/kenangan/hadiah/audit tidak berubah). Tidak wajib untuk menyelesaikan perjalanan.

## 6. SFX
Sintetis memakai instrumen gamelan yang sudah ada: bel sekolah, kelulusan, notifikasi, gugup, romantis, salaman, ketik, dan ketukan pintu. Tidak ada aset luar maupun lisensi pihak ketiga (`SFX-CREDITS.md`). Semuanya ikut mute, volume, dan izin audio, dan diam saat perekaman kenangan. Backsound tidak diubah.

## 7. Data resmi (CMS sumber kebenaran)
- **Branding:** "Jalan Berdua — Yadul & Rahma" (judul, logo, meta description/OG title statis).
- **Pengantin:** Muhammad Rifqi Iyadul Husni (Yadul) dan Nazhifa Rahmani Syarifah (Rahma), dengan keterangan orang tua dan Instagram sesuai brief, tampil di kartu Pelaminan.
- **Acara:** Ahad, 27 Desember 2026 (WIB, disimpan UTC).
  - Akad 08.00 WIB di Masjid Agung Assalaam.
  - Resepsi 11.00 WIB "sampai selesai" di Aula Masjid Agung Assalaam (tanpa jam selesai karangan).
  - Alamat: Jl. Babakan No. 9, RT 01/RW 01, Ciburial, Dago Atas, Bandung.
  - Countdown menuju akad.
  - Field baru di CMS: `place`, `timeNote`, `instagram`.
- **Maps:** dikosongkan ("Peta belum tersedia") karena URL dari QR undangan cetak belum diberikan dan tidak boleh ditebak.
- **Rekening BNI:** tidak dimasukkan ke source, seed, test, log, maupun git. Owner memasukkannya lewat Pencairan Dana (usulan + persetujuan pengantin lain + reauth). Pembayaran online production tetap nonaktif.
- **Sambutan lama:** kalimat yang menyebut nama lama dihapus (audio lama tidak dipakai lagi).

## 8. Pratinjau admin tanpa data tamu (ADR-054)
Di mode pratinjau, `api.js` menjawab panggilan API tamu dari mock di memori halaman:
- sesi, profil, progres, sambutan, dan RSVP bisa dicoba;
- kenangan dan hadiah baca-saja dengan pesan jelas;
- pesan RSVP pratinjau jujur ("tidak dikirim").

Diuji: tidak ada request ke API tamu dan tidak ada profil tamu yang terbentuk. Ini pencegah data review, bukan batas keamanan (server tetap memeriksa semuanya).

## 9. Perintah & hasil (dijalankan)
| Pemeriksaan | Hasil |
| --- | --- |
| Pint / Larastan level 7 | PASS (202 berkas) / PASS |
| PHPUnit (MariaDB) | PASS **297 test / 2635 assertion** (CMS: 8 bab, data resmi, kompatibilitas versi lama, nilai bawaan = berkas game) |
| Playwright Phase 6.1: wajah & pemuatan bertahap, putar ulang film, sambutan tanpa suara (urutan 8 kalimat, Percepat, ketukan, Ulangi), salaman ×2 tanpa data, Pos Acara, pratinjau tanpa tamu, fallback wajah gagal | PASS desktop 6/6; 360 & 844: sambutan/salaman/acara/wajah PASS (pratinjau & fallback cukup sekali di desktop) |
| Playwright regresi game 4 ukuran + ukuran unduhan | PASS 5/5 |
| Playwright integrasi desktop, CMS, Amplop | PASS 12/12, 2/2, 3/3 |
| composer/npm audit | tidak dijalankan ulang (tidak ada dependensi baru) |

**Unduhan awal** (metode baseline sama): **1.407.815 B / 41 request**. Phase 6: 1.337.386 B / 34. Rinciannya: +2–3 wajah, +sheet badan tamu khusus film, dikurangi sheet pengantin body-only yang lebih kecil. Masih di bawah target 1,5 MB. Wajah lain dimuat per adegan.

**Screenshot untuk review owner** (lokal, gitignore):
- Film desktop: `e2e/artifacts/phase61/desk-01-sd … desk-10-judul.png`.
- Film ponsel potret: `e2e/artifacts/phase61/mob-01 … mob-10.png`.
- Sambutan: `e2e/artifacts/game61-*-63-sambutan-bersama.png`.
- Salaman: `game61-*-61-salaman-animasi.png`, `game61-*-61-doa.png`.
- Acara: `game61-*-62-acara.png`.
- Judul: `game61-*-60-judul.png`.

## 10. Temuan selama Phase 6.1 (sudah ditangani)
- Monogram pelaminan masih "R&N" → kini mengikuti inisial nama panggilan.
- Audio sambutan lama menyebut nama lama → tidak diputar lagi (revisi owner: tanpa suara).
- Dialog doa terbuka dalam keadaan tergulir ke bawah di ponsel (fokus otomatis `showModal`) → digulir ke atas, diuji `toBeInViewport`.
- Unduhan awal sempat 1,48 MB karena wajah dua adegan dimuat sekaligus → wajah wajib/belakangan dipisah.
- Test lama yang lemah diperbaiki:
  - Publikasi CMS kini menunggu "Versi N · tampil", bukan toast lama yang masih tampil.
  - Salaman ronde 2 kini menunggu dialog tertutup lalu terbuka lagi.
  - Sambutan direkam lewat observer, tidak lagi berlomba dengan lanjut-otomatis.
- Pesan RSVP di pratinjau semula mengaku "terkirim" → kini jujur.

## 11. Risiko & keterbatasan
- **Belum diuji di HP nyata** (Android/iOS/WebView). Font Arab mengandalkan font sistem (Noto Naskh/Geeza Pro/Traditional Arabic). Semua visual dari Edge.
- Wajah foto pada tubuh chibi sengaja bergaya stiker komedi. Skala/anchor ditentukan otomatis dan diperiksa visual; penyesuaian halus per pose menunggu masukan owner.
- Peci santri tidak digambar di atas wajah foto.
- Jeda dan ekspresi sambutan terikat nomor kalimat. Bila teks di CMS diubah drastis, ekspresinya tetap mengikuti urutan.
- Meta OG/description di `index.html` statis (crawler tidak menjalankan JS). Foto OG final belum ada dan tidak dikarang.
- Tautan Maps menunggu QR undangan cetak yang terverifikasi. Rekening BNI menunggu input owner lewat dashboard.
- Release blocker Phase 7 tetap berlaku:
  - full E2E pada kode final, HP nyata, audit dependensi, dan review keamanan;
  - verifikasi QRIS + Midtrans sandbox asli sebelum pembayaran online;
  - kebijakan retensi kenangan (ADR-039).
- Backsound final dan foto galeri masih menunggu owner.

## 12. Keputusan diperlukan (gate)
1. Review visual: wajah (skala/anchor), alur & humor film 8 bab, sambutan animasi, salaman & doa.
2. URL Maps dari QR undangan cetak, dan input rekening BNI lewat dashboard (owner).
3. Backsound final, foto galeri, dan foto OG (menyusul).

## 13. Rollback
- **Kode:** `git revert` per commit (urutan terbalik: `588d85a`, `2f3f35d`, `9824529`, `c93f56d`, `558c526`).
- **Aset:** tidak ada berkas sumber yang ditimpa (`assets/` hanya bertambah `expressions/`; sprite asli utuh).
- **CMS:** tidak ada migrasi baru; versi konten lama tetap terbaca.

## 14. Git
- `558c526` chore: brief, skill, aset ekspresi owner.
- `c93f56d` feat(game): wajah, film 8 bab, data resmi.
- `9824529` feat(cms): skema Phase 6.1.
- `2f3f35d` feat(game): salaman & doa, SFX, pratinjau baca-saja.
- `588d85a` feat(game): sambutan animasi tanpa suara.
- Commit dokumen: laporan ini, ADR-051…054, STATUS.
