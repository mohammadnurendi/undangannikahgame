# Jalan Berdua — Rifqi & Nadzhifah

Undangan pernikahan digital berupa game 2D, dibuka dengan film intro kisah kedua mempelai dan diiringi musik gamelan degung.

Pengantin: **Rifqi Iyadul Husni** dan **Nadzhifah Syarifah Rahmani**. Gaya chibi Sunda; pengantin perempuan selalu berkerudung.

## Menjalankan

Jalankan game dari `http://127.0.0.1:8000/` dengan Docker sesuai [panduan pengembangan lokal](../../docs/wedding/LOCAL_DEV.md). Folder `dist` disajikan sebagai file statis pada origin yang sama dengan API Laravel. Game tidak memerlukan proses build. Fon (Lilita One & Fredoka) dimuat dari Google Fonts, dengan fon sistem sebagai cadangan.

## Alur tamu

1. **Film intro "Kisah Kami"** (sekitar 56 detik) langsung diputar begitu halaman dibuka, tanpa tombol. Film mengalir sendiri dan berakhir di layar judul. Ada tombol **Lewati** di pojok kanan bawah.
   - Pembuka: "Bismillahirrahmanirrahim", judul *Kisah Kami*.
   - **Sejak SD**: Rifqi dan Nadzhifah kecil berseragam merah putih di halaman sekolah.
   - **Dua Pondok**: layar terbelah. Rifqi (berpeci, baju koko) di Pondok Pesantren Baitul Hidayah, Nadzhifah (kerudung putih, gamis) di Pondok Pesantren Daarul Huda.
   - **Sahabat**: malam di kedua pondok, surat terbang bolak-balik melewati garis tengah.
   - **Tumbuh Rasa**: senja di bukit dengan saung dan pohon kamboja, hati muncul di antara mereka.
   - **Melangkah Bersama**: hujan di kampung, berdua di bawah payung geulis, lalu pelangi.
   - **Menuju Halal**: pengantin berjalan ke pelaminan lalu duduk, kembang api, dan penutup "Bismillah".
2. **Layar judul**: tamu menulis nama dan memilih karakter, lalu menekan **Mulai**. Tombol **Putar kisah** memutar ulang film.
3. **Sambutan pengantin**: kamera menuju pelaminan, Rifqi dan Nadzhifah bergantian menyapa (suara, teks berjalan, potret). Musik otomatis mengecil saat mereka berbicara.
4. **Game**: berjalan dari gerbang ke pelaminan dan mengunjungi enam pos **secara berurutan**. Di sisi kanan pos 1–5 berdiri penjaga (*pager ayu / pager bagus*) yang menyapa tamu dan menahannya sampai pos itu selesai. Pos selesai bila sudah dibuka. Khusus Buku Tamu, formulirnya harus disimpan. Setelah itu penjaga berterima kasih dan mempersilakan tamu lanjut. Memilih pos yang masih terkunci di peta perjalanan akan mengarahkan tamu ke pos yang belum selesai. Papan pos yang harus dibuka berikutnya selalu ditunjuk panah emas. Bila papan itu belum terlihat (misalnya di ponsel tegak), muncul tombol **Lanjut ke … →** di tepi layar yang sekali ketuk langsung membawa tamu ke sana.

### Tentang suara

Browser (Chrome, Safari, WhatsApp, dan lainnya) tidak mengizinkan suara sebelum pengunjung menyentuh layar. Karena film diputar tanpa tombol, musik disiapkan sejak awal lalu **menyala pada sentuhan pertama di mana saja**. Sentuhan itu tidak menghentikan atau melompati film. Selama suara belum aktif, tombol suara bertuliskan **Suara · ketuk** dan muncul ajakan "Ketuk layar untuk menyalakan musik". Bila browser sudah mengizinkan sejak awal (misalnya pengunjung pernah berinteraksi dengan situs), musik langsung berbunyi. Berkas musik diputar di dalam sentuhan itu sendiri (syarat iOS Safari dan WebView WhatsApp/Instagram), dan Musik 1 serta Musik 2 memakai **satu** elemen audio yang sama sehingga perpindahan track tidak butuh sentuhan baru. Bila browser tetap menolak, sentuhan berikutnya mencoba lagi. Musik nyala setiap kali undangan dibuka; pilihan "Suara mati" hanya berlaku selama kunjungan itu (tab yang sama) dan tidak dinyalakan paksa saat berpindah pos.

Tombol **Suara** ada di setiap layar (film, judul, sambutan, game). Pilihan mati/nyala diingat di perangkat. Musik berhenti sendiri saat tab tidak dilihat.

### Kontrol game

- **Berjalan**: panah kiri/kanan atau A/D, tombol panah di layar sentuh, atau klik/ketuk tanah (tahan & geser untuk mengikuti jari).
- **Melompat**: Spasi / W / panah atas, tombol Lompat, atau klik karakter sendiri.
- **Membuka pos**: E/Enter saat dekat, klik papan atau bangunannya, atau pilih nomor di peta perjalanan.
- Klik pohon dan semak untuk menggoyangnya, klik tamu lain untuk disapa. Klik penjaga pos untuk langsung dibawa ke posnya. Setelah keenam pos dikunjungi, muncul kembang api.
- **F**: layar penuh (desktop). **Esc**: melewati film intro.

## Struktur

```
dist/                          ← folder yang di-hosting
├── index.html
├── config.js                  ← DATA UNDANGAN: tanggal, lokasi, galeri, rekening, musik
├── css/
│   ├── styles.css             ← token warna, panel & tombol game, tombol suara, layar judul, formulir, jendela pos
│   ├── film.css               ← film intro: bilah sinema, kartu pembuka, teks bagian, tombol bawah
│   ├── sambutan.css           ← sambutan pengantin: kotak bicara & potret
│   └── game.css               ← HUD, papan pos, peta perjalanan, kontrol sentuh
├── js/
│   ├── data/                  ← BOLEH DIEDIT: teks & daftar
│   │   ├── cerita.js          ← naskah film intro: teks & lama tiap bagian, nama pondok, warna kostum
│   │   ├── sambutan.js        ← naskah sambutan + berkas suaranya
│   │   ├── stations.js        ← daftar pos (nama, posisi)
│   │   └── animation-data.js  ← metadata frame sprite
│   ├── engine/                ← mesin (tidak perlu diubah untuk mengganti isi)
│   │   ├── musik.js           ← musik gamelan degung (Web Audio), efek suara, izin suara browser
│   │   ├── seni.js            ← gambar bersama game & film: pohon, atap Sunda, lampion, pelaminan, bukit, jalan
│   │   ├── film.js            ← film intro: adegan, kamera, peralihan, kostum tokoh
│   │   ├── game.js            ← dunia game: pos, partikel, input, kamera sambutan
│   │   └── pemutar-sambutan.js← pemutar sambutan pengantin
│   └── app.js                 ← alur: film → judul → sambutan → game; isi dialog pos
├── audio/sambutan/            ← suara sambutan (ganti dengan rekaman asli)
└── img/                       ← sprite, potret (WebP) & masker kostum (PNG)
```

## Mengganti isi

- **Data undangan**: `dist/config.js`. Tanggal, waktu, lokasi, Google Maps, foto galeri, dan rekening masih kosong dan tampil sebagai "menyusul". Foto pasangan taruh di `dist/img/galeri/`.
- **Film intro**: `dist/js/data/cerita.js`.
  - `intro`: teks kartu pembuka.
  - `chapters`: judul, kalimat, dan lama tiap bagian (`seconds`, 4–20 detik). Gerak tokoh ikut menyesuaikan. `id` bagian sebaiknya tetap, karena tiap `id` punya adegannya sendiri.
  - `pondok`: tulisan di papan gerbang pondok.
  - `ending`: kalimat penutup.
  - `costumes`: warna pakaian tokoh (kode `#rrggbb`) untuk versi SD, santri, dan dewasa. Bagian yang bisa diwarnai: laki-laki `baju`, `celana`, `sepatu`; perempuan `kerudung`, `baju`, `rok`, `sepatu`.
- **Sambutan**: teks di `dist/js/data/sambutan.js` (`{nama}` diganti nama tamu). Suaranya ada di `dist/audio/sambutan/01-rifqi.mp3` sampai `06-nadzhifah.mp3`. Saat ini isinya suara sementara dari TTS Windows ("Andika"; suara Nadzhifah dinaikkan nadanya). **Ganti dengan rekaman asli** memakai nama berkas yang sama. Jika berkas gagal diputar, dipakai suara bawaan browser.
- **Musik**: gamelan degung digubah khusus dan dibangkitkan langsung di browser, jadi tidak ada berkas musik yang diunduh. Suasananya berganti otomatis: *story* (film, pelan dengan suling), *menu*, *sambutan* (lembut), dan *game*. Tiap bagian film diberi denting kenong, dan saat pengantin duduk di pelaminan terdengar gong. Untuk memakai rekaman gamelan sendiri, isi `music: { src: 'audio/musik/gamelan.mp3' }` di `config.js`; berkas akan diputar berulang menggantikan musik bawaan.
- **Pos**: nama, urutan, dan ajakan penjaga (`guard`) di `dist/js/data/stations.js`. Hapus `guard` dari sebuah pos bila pos itu boleh dilewati.

RSVP, progres dan kenangan yang berhasil dikirim tersimpan melalui API Laravel. Di Pos Ucapan, tamu bisa menulis ucapan, merekam voice note hingga 10 detik, atau merekam video hingga 5 detik. Semuanya opsional. Tamu dapat meninjau hasilnya sebelum memberikan persetujuan dan mengirim. Draf rekaman tersimpan per profil di IndexedDB hingga 24 jam. Kamera dan mikrofon memerlukan origin aman seperti `localhost` atau HTTPS. Pemain bisa berpindah ke Pelaminan tanpa mengirim kenangan. Transaksi hadiah direncanakan pada Phase 5.

## Tokoh di film intro

Semua tokoh di film memakai sprite chibi yang sama dengan game, jadi gayanya satu dengan pengantin:

| Tokoh | Dibuat dari |
| --- | --- |
| Rifqi & Nadzhifah SD, santri, dewasa | sprite tamu (`guest-*-walk.webp`) yang pakaiannya **diwarnai ulang di browser** memakai masker `masker-tamu-*.png`. Peci santri digambar dengan kode. |
| Pengantin berjalan | `groom-walk.webp`, `bride-walk.webp` |
| Pengantin duduk di pelaminan | `couple-idle.webp` |

Masker berisi empat lapis bertumpuk (rambut/kerudung, baju, celana/rok, sepatu) seukuran sheet sprite. Masker dibuat oleh skrip `../../assets/game-v1/buat-masker-kostum.py` dengan segmentasi watershed dari warna sprite, dan bagian wajah serta mata dilindungi. Pewarnaan ulang hanya memakai operasi komposit kanvas (multiply / color-dodge / "color"), jadi tetap jalan walau `index.html` dibuka langsung dari berkas. Jika sprite tamu diganti, jalankan ulang skrip itu lalu salin angka `BASE_LUM` dan `PECI` yang dicetaknya ke `js/engine/film.js`.

Latar film (sekolah, pondok dengan masjid dan menara, saung, rumah panggung, payung geulis, pelaminan) digambar dengan kode memakai `seni.js`, gambar yang sama dengan dunia game.

## Bobot unduhan

| Bagian | Ukuran |
| --- | --- |
| Kode (HTML + CSS + JS, gzip) | ± 92 KB |
| Gambar (`img/`, termasuk masker kostum 18 KB) | ± 950 KB |
| Fon Google | ± 60 KB |
| Musik gamelan | 0 KB (dibangkitkan di browser) |
| Film intro: latar & kostum tokoh | 0 KB tambahan (digambar dengan kode, kostum dari sprite yang sama) |
| Suara sambutan (`audio/`) | ± 350 KB, diunduh saat diputar |

Total folder `dist` sekitar 1,6 MB, dan unduhan awal sekitar 1,1 MB. Film dimulai dengan kartu pembuka sekitar 4 detik sambil sprite dimuat. Pada koneksi sangat lambat, film menunggu di kartu pembuka (paling lama 12 detik). Supaya ringan di ponsel, pohon latar belakang digambar sekali lalu dipakai ulang sebagai gambar, dan kanvas membatasi jumlah piksel (DPR maks. 2).

## Aset

| Berkas | Sumber | Dipakai untuk |
| --- | --- | --- |
| `guest-male-walk.webp`, `guest-female-walk.webp` | `../../assets/game-v1/` | avatar tamu, tamu lain (diwarnai ulang), dan tokoh film versi SD/santri/dewasa |
| `masker-tamu-laki.png`, `masker-tamu-perempuan.png` | dibuat dari sprite tamu | pewarnaan ulang kostum di film |
| `groom-walk.webp`, `bride-walk.webp` | `../../assets/sprites/walk-v1/` | pengantin berjalan (layar judul & film) |
| `couple-idle.webp` | `../../assets/game-v1/` | pengantin duduk di pelaminan (grid 2 × 2) |
| `portrait-*.webp` | potongan kepala dari sprite jalan | potret di sambutan & HUD |

Sprite jalan: 8 frame dalam grid 4 × 2. `js/data/animation-data.js` menyimpan `offsetX`/`offsetY` per frame dalam satuan frame asli 384 × 512 (dihitung dari kanal alfa PNG). Raster dibuat dengan built-in image_gen; prompt ada di `../../assets/game-v1/`.

## Arsip

- `../../_arsip/dist-sebelum-film-intro-2026-11-18/`: versi dengan animasi kisah bergaya kertas & layar "Ketuk untuk memulai"
- `../../_arsip/dist-sebelum-cerita-dan-gamelan-2026-11-18/`: versi sebelum animasi kisah & musik
- `../../_arsip/dist-sebelum-rombak-layar-penuh-2026-11-17/`: versi sebelum layar penuh
- `../../_arsip/aset-tidak-terpakai/pelaminan.webp`: gambar lama yang tidak dipakai lagi
