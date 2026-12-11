// Naskah film intro "Kisah Kami" (diputar otomatis saat undangan dibuka, lalu ke layar judul).
// Teks, lama tiap bagian (detik), papan pondok, dan warna kostum boleh diubah di sini atau di dashboard.
// "id" tiap bagian sebaiknya tetap, karena tiap id punya adegannya sendiri.
(function () {
  'use strict';
  window.WEDDING_STORY = {
    // Kartu pembuka sebelum adegan pertama.
    intro: { kicker: 'Bismillahirrahmanirrahim', title: 'Kisah Kami', names: 'Nazhifa & Yadul' },

    // Papan nama di gerbang pondok (tanpa nama lembaga).
    pondok: {
      groom: { line1: 'Pondok', line2: 'Pesantren Putra' },
      bride: { line1: 'Pondok', line2: 'Pesantren Putri' }
    },

    chapters: [
      { id: 'sd', seconds: 7, title: 'Sejak SD',
        text: 'Sejak SD kami sudah berteman. Belum ada rasa apa-apa, cuma dua bocah yang seru bermain bersama.' },
      { id: 'lulus', seconds: 5.6, title: 'Lulus SD',
        text: 'Lulus SD, kami berpisah untuk melanjutkan pendidikan masing-masing.' },
      { id: 'pondok', seconds: 7, title: 'Enam Tahun Mondok',
        text: 'Enam tahun kami mondok di tempat yang berbeda, sibuk belajar dan mengaji.' },
      { id: 'sahabat', seconds: 7, title: 'Kabar Baru',
        text: 'Selesai mondok, di awal kuliah kami mulai berkabar lagi, berbagi cerita dan pengalaman.' },
      { id: 'rasa', seconds: 6.6, title: 'Salah Tingkah',
        text: 'Sekitar semester empat, obrolan kami makin sering… dan entah kenapa jadi sering salah tingkah.' },
      { id: 'taaruf', seconds: 6.4, title: 'Ta’aruf',
        text: 'Kami memutuskan untuk ta’aruf, saling mengenal dengan niat yang serius.' },
      { id: 'bersama', seconds: 6.8, title: 'Mantap Melangkah',
        text: 'Setelah merasa cocok, kami mantap melangkah ke jenjang yang lebih serius.' },
      { id: 'nikah', seconds: 8.6, title: 'Menuju Halal',
        text: 'Dan kini, dengan izin Allah, kami akan menikah.' }
    ],

    // Penutup (kembang api di atas pelaminan), lalu layar judul.
    ending: { seconds: 3.6, title: 'Nazhifa & Yadul', text: 'Dengan penuh syukur, kami mengundangmu hadir di hari bahagia kami.' },

    // Warna kostum tokoh di film (kode warna #rrggbb). Bagian yang bisa diwarnai:
    // laki-laki: baju, celana, sepatu · perempuan: kerudung, baju, rok, sepatu.
    costumes: {
      'rifqi-sd': { baju: '#f7f5f0', celana: '#c62f2b', sepatu: '#3a3433' },
      'nadzhifah-sd': { kerudung: '#8f7d7f', baju: '#f7f5f0', rok: '#c62f2b', sepatu: '#3a3433' },
      'rifqi-santri': { baju: '#f3eee2', celana: '#35624f' },
      'nadzhifah-santri': { kerudung: '#8f7d7f', baju: '#7d4a5c', rok: '#7d4a5c' },
      'rifqi-dewasa': { baju: '#3d5b88', celana: '#56463b' },
      'nadzhifah-dewasa': { kerudung: '#8f7d7f', baju: '#f2e7d4', rok: '#8d6677' }
    }
  };
}());
