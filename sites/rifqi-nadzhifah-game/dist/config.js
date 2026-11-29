(function () {
  'use strict';

  // Isi data yang sudah dipastikan. Nilai kosong tampil sebagai informasi menyusul.
  window.WEDDING_CONFIG = {
    appMode: 'prototype',
    couple: {
      groom: { name: 'Rifqi Iyadul Husni', shortName: 'Rifqi' },
      bride: { name: 'Nadzhifah Syarifah Rahmani', shortName: 'Nadzhifah' }
    },
    events: [
      { id: 'akad', title: 'Akad nikah', date: '', time: '', endTime: '' },
      { id: 'resepsi', title: 'Resepsi', date: '', time: '', endTime: '' }
    ],
    venue: { name: '', address: '', mapsUrl: '' },
    // Contoh struktur saja: { src: 'img/galeri/foto.jpg', alt: '', caption: '' }
    gallery: [],
    // Simpan nomor rekening sebagai teks agar angka nol di depan tetap terjaga.
    // Struktur: { bankName: '', accountNumber: '', accountHolder: '' }
    bankAccounts: [],
    // Musik latar. Kosong = gamelan degung bawaan (dibangkitkan di browser, 0 KB).
    // Isi dengan berkas sendiri, misalnya 'audio/musik/gamelan.mp3', untuk memakai rekaman asli.
    music: { src: '' }
  };
}());
