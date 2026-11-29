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
    // Contoh struktur saja: { src: 'assets/galeri/foto.jpg', alt: '', caption: '' }
    gallery: [],
    // Simpan nomor rekening sebagai teks agar angka nol di depan tetap terjaga.
    // Struktur: { bankName: '', accountNumber: '', accountHolder: '' }
    bankAccounts: []
  };
}());
