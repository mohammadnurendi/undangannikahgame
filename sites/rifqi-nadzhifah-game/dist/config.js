(function () {
  'use strict';

  // Isi data yang sudah dipastikan. Nilai kosong tampil sebagai informasi menyusul.
  window.WEDDING_CONFIG = {
    appMode: 'prototype',
    // Data resmi (Phase 6.1). Dashboard → Konten Undangan menimpa nilai ini setelah dipublikasikan.
    couple: {
      groom: {
        name: 'Muhammad Rifqi Iyadul Husni', shortName: 'Yadul', instagram: 'rifqimuhammad522',
        parents: 'Putra pertama dari tiga bersaudara, dari Bapak Samuri, M.Pd. dan Ibu Yayah Rockayah, S.Pd.'
      },
      bride: {
        name: 'Nazhifa Rahmani Syarifah', shortName: 'Nazhifa', instagram: 'nazzzhhhhhhhhhh',
        parents: 'Putri ketiga dari tiga bersaudara, dari Bapak Drs. H. Syarif Abdullah, M.Ag. dan Ibu Oneng Roesmiati, S.Pd.'
      },
      closing: 'Terima kasih sudah menemani Yadul dan Nazhifa. Semoga doa dan kebahagiaan baik selalu menyertai kita.'
    },
    // Tanggal YYYY-MM-DD dan jam HH:MM dalam WIB. Jam selesai dikosongkan bila belum pasti.
    events: [
      { id: 'akad', title: 'Akad nikah', date: '2026-12-27', time: '08:00', endTime: '', place: 'Masjid Agung Assalaam', timeNote: '' },
      { id: 'resepsi', title: 'Resepsi', date: '2026-12-27', time: '11:00', endTime: '', place: 'Aula Masjid Agung Assalaam', timeNote: 'sampai selesai' }
    ],
    // Tautan Maps diisi dari QR undangan cetak setelah diverifikasi (jangan menebak URL).
    venue: { name: 'Masjid Agung Assalaam', address: 'Jl. Babakan No. 9, RT 01/RW 01, Ciburial, Dago Atas, Bandung', mapsUrl: '' },
    // Contoh struktur saja: { src: 'img/galeri/foto.jpg', alt: '', caption: '' }
    gallery: [],
    // Rekening penerima tidak lagi diisi di sini: diatur di dashboard (Pencairan Dana) dan berlaku setelah
    // disetujui pengantin, lalu dibaca pos Amplop dari server.
    // Musik latar. Kosong = gamelan degung bawaan (dibangkitkan di browser, 0 KB).
    // Isi dengan berkas sendiri, misalnya 'audio/musik/gamelan.mp3', untuk memakai rekaman asli.
    music: { src: '' }
  };
}());
