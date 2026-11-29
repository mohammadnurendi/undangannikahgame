// Naskah film intro "Kisah Kami" (diputar otomatis saat undangan dibuka, lalu ke layar judul).
// Teks, lama tiap bagian (detik), nama pondok, dan warna kostum boleh diubah di sini.
// "id" tiap bagian sebaiknya tetap, karena tiap id punya adegannya sendiri.
(function () {
  'use strict';
  window.WEDDING_STORY = {
    // Kartu pembuka sebelum adegan pertama.
    intro: { kicker: 'Bismillahirrahmanirrahim', title: 'Kisah Kami', names: 'Rifqi & Nadzhifah' },

    // Papan nama di gerbang pondok.
    pondok: {
      groom: { line1: 'Pondok Pesantren', line2: 'Baitul Hidayah' },
      bride: { line1: 'Pondok Pesantren', line2: 'Daarul Huda' }
    },

    chapters: [
      { id: 'sd', seconds: 8.4, title: 'Sejak SD',
        text: 'Kami sudah saling kenal sejak SD. Belum ada rasa apa-apa, hanya dua anak yang berteman seperti biasa.' },
      { id: 'pondok', seconds: 7.8, title: 'Dua Pondok',
        text: 'Lulus SD, kami mondok di tempat berbeda: Rifqi di Pondok Pesantren Baitul Hidayah, Nadzhifah di Pondok Pesantren Daarul Huda.' },
      { id: 'sahabat', seconds: 8, title: 'Sahabat',
        text: 'Jarak tidak membuat kami asing. Kami tetap berteman, bahkan menjadi sahabat.' },
      { id: 'rasa', seconds: 7.4, title: 'Tumbuh Rasa',
        text: 'Beranjak dewasa, perlahan tumbuh rasa yang berbeda.' },
      { id: 'bersama', seconds: 7.8, title: 'Melangkah Bersama',
        text: 'Kami memutuskan untuk menjalani hubungan dan melangkah bersama.' },
      { id: 'nikah', seconds: 8.6, title: 'Menuju Halal',
        text: 'Dan kini, dengan izin Allah, kami akan menikah.' }
    ],

    // Penutup (kembang api di atas pelaminan), lalu layar judul.
    ending: { seconds: 3.6, title: 'Bismillah', text: 'Kami ingin kamu hadir di hari bahagia kami.' },

    // Warna kostum tokoh di film (kode warna #rrggbb). Bagian yang bisa diwarnai:
    // laki-laki: baju, celana, sepatu · perempuan: kerudung, baju, rok, sepatu.
    costumes: {
      'rifqi-sd': { baju: '#f7f5f0', celana: '#c62f2b', sepatu: '#3a3433' },
      'nadzhifah-sd': { kerudung: '#fbfaf7', baju: '#f7f5f0', rok: '#c62f2b', sepatu: '#3a3433' },
      'rifqi-santri': { baju: '#f3eee2', celana: '#35624f' },
      'nadzhifah-santri': { kerudung: '#f6f3ea', baju: '#7d4a5c', rok: '#7d4a5c' },
      'rifqi-dewasa': { baju: '#3d5b88', celana: '#56463b' },
      'nadzhifah-dewasa': { kerudung: '#d8a1a5', baju: '#f2e7d4', rok: '#8d6677' }
    }
  };
}());
