# Pratinjau aset undangan Rifqi dan Nadzhifah

**Tamu menjadi karakter pemain.** Pemain memilih avatar laki-laki atau perempuan. **Rifqi Iyadul Husni dan Nadzhifah Syarifah Rahmani tetap duduk di pelaminan.** Pengantin perempuan memakai kerudung.

Folder ini berisi pratinjau aset, belum permainan lengkap atau formulir RSVP.

## Membuka pratinjau

Buka `preview.html` langsung di browser. Tidak perlu server, koneksi internet, atau instalasi paket. Pilih avatar, gunakan **Putar/Jeda**, lalu atur kecepatan 4–12 fps. **Frame berikut** aktif saat animasi dijeda. **Cek transparansi** menampilkan pola kotak di belakang avatar.

Jika pengaturan aksesibilitas perangkat meminta pengurangan gerak, animasi dimulai dalam keadaan jeda.

## Berkas aset

- `pelaminan.png`: adegan pengantin duduk di pelaminan, PNG transparan 1536 × 1024 px.
- `guest-male-walk.png`: sprite sheet jalan avatar tamu laki-laki.
- `guest-female-walk.png`: sprite sheet jalan avatar tamu perempuan.
- `animation-data.js`: metadata frame dan koreksi posisi untuk kedua avatar.
- `preview.html`: pratinjau lokal yang membaca berkas tersebut secara langsung.
- `couple-idle.png`: sprite idle pengantin di pelaminan, grid 2 × 2 (frame 768 × 512).
- `prompts.md` dan `prompts-couple-idle.md`: prompt pembuatan gambar.

PNG di folder ini adalah **sumber asli**. Situs (`sites/rifqi-nadzhifah-game/dist/img/`) memakai salinan WebP hasil kompresi.

Kedua sprite sheet berukuran 1536 × 1024 px, dengan **4 kolom × 2 baris**, berisi **8 frame** berukuran **384 × 512 px**. Urutan frame dibaca dari kiri ke kanan, lalu baris kedua. Putar indeks 0–7 berulang pada **8 fps** (125 ms per frame).

## Menggunakan di game

Animasi berjalan di tempat dan menghadap kanan. Gerakkan posisi avatar secara terpisah untuk membuatnya berpindah di dunia game. Untuk arah kiri, balik tampilan secara horizontal (`scaleX(-1)` di CSS atau pengaturan flip horizontal di engine). Cara ini turut mencerminkan detail busana.

Koordinat sumber untuk frame indeks `i`:

```js
const x = (i % 4) * 384;
const y = Math.floor(i / 4) * 512;
```

`animation-data.js` menyediakan objek berikut tanpa memerlukan `fetch`, sehingga berfungsi saat `preview.html` dibuka dengan `file://`:

```js
window.WEDDING_ANIMATION_DATA = {
  male: {
    image: 'guest-male-walk.png',
    frameWidth: 384,
    frameHeight: 512,
    columns: 4,
    frameCount: 8,
    fps: 8,
    frames: [/* delapan objek { offsetX, offsetY, ... } */]
  },
  female: {
    // Struktur sama; image: 'guest-female-walk.png'.
  }
};
```

Setelah mengambil area sumber 384 × 512 px dari sheet, gambar frame ke canvas tetap 384 × 512 px pada posisi tujuan `(offsetX, offsetY)`. Koreksi ini membantu menjaga posisi tengah dan pijakan kaki. Nilai positif menggeser gambar ke kanan/bawah. Jika metadata belum tersedia, pratinjau menggunakan offset nol.

Jangan memotong frame berdasarkan batas tiap karakter atau mengubah titik acuannya per frame. Pertahankan ukuran frame dan gunakan koreksi posisi dari metadata. PNG sumber dibaca untuk tampilan tanpa ditulis ulang oleh pratinjau.
