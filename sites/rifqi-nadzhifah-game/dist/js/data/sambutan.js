// Naskah sambutan pengantin yang diputar sebelum tamu masuk ke game.
// Rekaman final Yadul & Rahma menyusul (Phase 6.1: VN ditunda). Kalimat 3 tanpa audio karena rekaman lama
// menyebut nama lama. Ganti berkas suara di audio/sambutan/ dengan rekaman asli
// (nama berkas sama, format mp3). Teks di sini tampil sebagai subtitle.
// {nama} diganti otomatis dengan nama tamu.
(function () {
  'use strict';
  window.WEDDING_GREETING = {
    lines: [
      { speaker: 'groom', audio: 'audio/sambutan/01-rifqi.mp3',
        text: 'Assalamu’alaikum warahmatullahi wabarakatuh.' },
      { speaker: 'bride', audio: 'audio/sambutan/02-nadzhifah.mp3',
        text: 'Halo, {nama}! Terima kasih sudah mampir ke undangan kecil kami.' },
      { speaker: 'groom', audio: '',
        text: 'Dengan memohon rahmat dan ridha Allah, kami, Yadul dan Rahma, akan melangsungkan pernikahan.' },
      { speaker: 'bride', audio: 'audio/sambutan/04-nadzhifah.mp3',
        text: 'Kehadiran dan doa restumu adalah hadiah paling indah untuk kami berdua.' },
      { speaker: 'groom', audio: 'audio/sambutan/05-rifqi.mp3',
        text: 'Sebelum bertemu kami, jalan-jalan dulu di taman ini, ya. Ada enam pos yang menunggumu.' },
      { speaker: 'bride', audio: 'audio/sambutan/06-nadzhifah.mp3',
        text: 'Kami tunggu di pelaminan, di ujung jalan. Sampai jumpa di sana!' }
    ]
  };
}());
