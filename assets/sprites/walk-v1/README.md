# Sprite jalan pengantin Sunda

Pasangan karakter chibi 2D dengan busana Sunda. Pengantin perempuan tetap memakai kerudung.

## Berkas

- `groom-walk.png`: sprite sheet pengantin laki-laki.
- `bride-hijab-walk.png`: sprite sheet pengantin perempuan berkerudung.
- `preview.html`: pratinjau animasi yang dapat dibuka langsung di browser, tanpa server atau koneksi internet.

## Pengaturan animasi

Kedua sheet memakai **4 kolom × 2 baris**, berisi **8 frame**. Baca dari kiri ke kanan, lalu lanjut ke baris kedua. Putar frame 0–7 berulang, mulai dari **8 fps** (125 ms per frame).

Ukuran frame dihitung dari ukuran PNG: `frameWidth = imageWidth / 4` dan `frameHeight = imageHeight / 2`. Untuk sheet 1536 × 1024 px, setiap frame berukuran 384 × 512 px. Pratinjau menghitung ukuran tersebut dari berkas aslinya.

Koordinat area frame ke-`i` (indeks mulai 0):

```js
const x = (i % 4) * frameWidth;
const y = Math.floor(i / 4) * frameHeight;
```

Animasi dasar menghadap kanan dan berjalan di tempat. Untuk menghadap kiri, balik tampilan secara horizontal (`scaleX(-1)` di CSS atau pengaturan flip horizontal di engine). Membalik tampilan juga mencerminkan detail busana. Atur perpindahan posisi karakter secara terpisah di game.

Gunakan titik acuan yang sama untuk seluruh frame, misalnya tengah bawah (`0.5, 1`). Pertahankan ukuran canvas/frame; jangan memotong tiap frame berdasarkan batas karakter karena posisi karakter dapat bergeser saat diputar.

## Memeriksa hasil

Buka `preview.html`, lalu gunakan **Jeda** dan **Frame berikut** untuk memeriksa urutan langkah. Slider mengatur 4–12 fps; **Cek transparansi** menampilkan pola kotak di belakang karakter. Gambar yang ditampilkan di halaman dibaca langsung dari PNG tanpa menulis ulang aset.

Jika perangkat meminta pengurangan gerak melalui pengaturan aksesibilitas, pratinjau dimulai dalam keadaan jeda. Tekan **Putar** untuk menjalankannya.
