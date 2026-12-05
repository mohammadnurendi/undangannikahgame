// Naskah sambutan pengantin sebelum tamu masuk ke game (Phase 6.1, revisi owner): tanpa VN/voice over.
// Dialog animasi: teks diketik, suara ketik halus, wajah ekspresif & gestur (lihat pemutar-sambutan.js).
// speaker: 'groom' (Yadul), 'bride' (Nazhifa) atau 'both' (bersama). {nama} diganti nama tamu.
// Teks boleh diubah di dashboard (Konten Undangan → Audio & Sambutan); urutan 8 kalimat tetap.
(function () {
  'use strict';
  window.WEDDING_GREETING = {
    lines: [
      { speaker: 'both', text: 'Surprise! It’s our special day!' },
      { speaker: 'bride', text: 'Terima kasih sudah membuka undangan ini.' },
      { speaker: 'groom', text: 'Knock, knock!' },
      { speaker: 'bride', text: 'Who’s there?' },
      { speaker: 'both', text: 'Dua orang yang sedang berbahagia dan ingin berbagi kabar baik!' },
      { speaker: 'groom', text: 'Kami sedang mempersiapkan satu hari penuh makna, cerita, dan kebahagiaan.' },
      { speaker: 'bride', text: 'Semoga kalian bisa merasakan antusiasmenya yaaa!' },
      { speaker: 'both', text: 'Your presence means a lot to us!' }
    ]
  };
}());
