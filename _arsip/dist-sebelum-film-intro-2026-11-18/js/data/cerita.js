// Naskah animasi kisah Rifqi & Nadzhifah (diputar sebelum layar judul).
// Ubah teks di sini; urutan dan "id" bagian sebaiknya tetap, karena tiap id punya adegan sendiri.
(function () {
  'use strict';
  window.WEDDING_STORY = {
    intro: { kicker: 'Sebuah kisah', title: 'Rifqi & Nadzhifah' },
    pondok: {
      groom: { line1: 'Pondok Pesantren', line2: 'Baitul Hidayah' },
      bride: { line1: 'Pondok Pesantren', line2: 'Daarul Huda' }
    },
    chapters: [
      { id: 'sd', seconds: 8.5, title: 'Teman sejak SD',
        text: 'Kami sudah saling kenal sejak SD. Masih anak-anak biasa, belum ada rasa apa-apa.' },
      { id: 'pondok', seconds: 9.5, title: 'Dua pondok',
        text: 'Selepas SD, kami mondok di tempat berbeda: Rifqi di Pondok Pesantren Baitul Hidayah, Nadzhifah di Pondok Pesantren Daarul Huda.' },
      { id: 'sahabat', seconds: 8.5, title: 'Sahabat',
        text: 'Jarak tak membuat kami asing. Kami tetap berteman, bahkan menjadi sahabat.' },
      { id: 'rasa', seconds: 7.5, title: 'Tumbuh rasa',
        text: 'Beranjak dewasa, perlahan tumbuh rasa yang berbeda.' },
      { id: 'bersama', seconds: 9, title: 'Melangkah bersama',
        text: 'Kami memutuskan melangkah bersama: saling menjaga, saling mendoakan, melewati hujan dan cerah.' },
      { id: 'nikah', seconds: 8, title: 'Menuju halal',
        text: 'Dan kini, dengan izin Allah, kami akan menikah.' }
    ],
    ending: { title: 'Bismillah', text: 'Kami ingin kamu hadir di hari bahagia kami.' }
  };
}());
