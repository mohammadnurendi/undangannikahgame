// Daftar pos di sepanjang jalan. Satu-satunya sumber nama pos:
// dipakai peta perjalanan, papan di dunia game, label lokasi, dan judul dialog.
//   x           posisi pos di dunia game (unit dunia, panjang dunia 5800)
//   title       nama pendek pos (peta, papan, tombol "Buka …")
//   subtitle    keterangan kecil di papan
//   dialogTitle judul besar saat pos dibuka
// Gambar tiap pos dibuat di js/game.js (fungsi art…), dipasangkan lewat id.
window.WEDDING_STATIONS = [
  { id: 'rsvp', x: 900, title: 'Buku Tamu', subtitle: 'Konfirmasi kehadiran', dialogTitle: 'Konfirmasi kehadiran' },
  { id: 'gallery', x: 1720, title: 'Galeri', subtitle: 'Cerita dalam gambar', dialogTitle: 'Galeri kenangan' },
  { id: 'event', x: 2540, title: 'Acara', subtitle: 'Waktu & lokasi', dialogTitle: 'Hari bahagia kami' },
  { id: 'gift', x: 3360, title: 'Amplop', subtitle: 'Tanda kasih', dialogTitle: 'Hadiah pernikahan' },
  { id: 'wishes', x: 4180, title: 'Ucapan', subtitle: 'Doa untuk berdua', dialogTitle: 'Doa & ucapan' },
  { id: 'couple', x: 5060, title: 'Pelaminan', subtitle: 'Rifqi & Nadzhifah', dialogTitle: 'Rifqi & Nadzhifah' }
];
