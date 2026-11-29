// Daftar pos di sepanjang jalan. Satu-satunya sumber nama pos:
// dipakai peta perjalanan, papan di dunia game, label lokasi, dan judul dialog.
//   x           posisi pos di dunia game (unit dunia, panjang dunia 5800)
//   title       nama pendek pos (peta, papan, tombol "Buka …")
//   subtitle    keterangan kecil di papan
//   dialogTitle judul besar saat pos dibuka
//   guard       ajakan penjaga pos (pager ayu/bagus). Pos yang punya penjaga menahan tamu:
//               tamu baru bisa lewat setelah pos itu dibuka (Buku Tamu: setelah formulirnya disimpan).
// Gambar tiap pos dibuat di js/game.js (fungsi art…), dipasangkan lewat id.
window.WEDDING_STATIONS = [
  { id: 'rsvp', x: 900, title: 'Buku Tamu', subtitle: 'Konfirmasi kehadiran', dialogTitle: 'Konfirmasi kehadiran', guard: 'Wilujeng sumping! Isi buku tamu dulu, ya.' },
  { id: 'gallery', x: 1720, title: 'Galeri', subtitle: 'Cerita dalam gambar', dialogTitle: 'Galeri kenangan', guard: 'Lihat dulu galeri kenangannya, yuk!' },
  { id: 'event', x: 2540, title: 'Acara', subtitle: 'Waktu & lokasi', dialogTitle: 'Hari bahagia kami', guard: 'Catat dulu waktu & tempat acaranya, ya.' },
  { id: 'gift', x: 3360, title: 'Amplop', subtitle: 'Tanda kasih', dialogTitle: 'Hadiah pernikahan', guard: 'Mampir dulu ke pos Amplop, ya.' },
  { id: 'wishes', x: 4180, title: 'Ucapan', subtitle: 'Doa untuk berdua', dialogTitle: 'Doa & ucapan', guard: 'Titip doa untuk pengantin dulu, yuk!' },
  { id: 'couple', x: 5060, title: 'Pelaminan', subtitle: 'Rifqi & Nadzhifah', dialogTitle: 'Rifqi & Nadzhifah' }
];
