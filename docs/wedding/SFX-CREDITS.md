# SFX credits — Jalan Berdua

Semua efek suara Phase 6.1 **disintesis sendiri** di browser dengan Web Audio, memakai instrumen gamelan yang sudah ada di `js/engine/musik.js` (saron, peking, bonang, kenong, kendang, nada sinus). Tidak ada berkas audio, tidak ada aset pihak ketiga, tidak ada atribusi yang diwajibkan. Ukuran tambahan: 0 KB berkas audio (±1 KB kode).

| Cue | Kapan | Isi (sintetis) | Pembuat | Sumber | Lisensi | Atribusi | Ukuran |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `bell` | Film bab SD dimulai | 6 ketukan peking tinggi bergantian (bel sekolah) | Proyek ini | `musik.js` | Bagian dari proyek | Tidak perlu | 0 KB |
| `graduate` | Film: kelulusan SD | Arpeggio saron naik + kenong | Proyek ini | `musik.js` | Bagian dari proyek | Tidak perlu | 0 KB |
| `notif` | Film: kabar/notifikasi saat kuliah | Dua nada sinus "ting-ting" | Proyek ini | `musik.js` | Bagian dari proyek | Tidak perlu | 0 KB |
| `nervous` | Film: salah tingkah | Tiga kendang "dong" makin cepat + peking kecil | Proyek ini | `musik.js` | Bagian dari proyek | Tidak perlu | 0 KB |
| `romance` | Film: hati muncul | Bonang lembut turun + peking | Proyek ini | `musik.js` | Bagian dari proyek | Tidak perlu | 0 KB |
| `salam` | Game: salaman di pelaminan | Kenong + dua saron lembut | Proyek ini | `musik.js` | Bagian dari proyek | Tidak perlu | 0 KB |
| `type` | Sambutan: teks diketik (tiap ±3 huruf) | Klik segitiga sangat pelan 1,5–1,9 kHz | Proyek ini | `musik.js` | Bagian dari proyek | Tidak perlu | 0 KB |
| `knock` | Sambutan: "Knock, knock!" | Empat kendang "tak" (tok-tok … tok-tok) | Proyek ini | `musik.js` | Bagian dari proyek | Tidak perlu | 0 KB |
| `click` | Setiap tombol/tautan/pilihan diklik (juga Enter/Spasi); dilewati bila tombol itu sudah membunyikan cue sendiri | Dua nada sinus "bip-bup" naik, nada sedikit diacak | Proyek ini | `musik.js` | Bagian dari proyek | Tidak perlu | 0 KB |
| `celebrate` (sudah ada) | Pasangan bereaksi saat salaman; pengantin duduk di film | Gong + bonang | Proyek ini | `musik.js` | Bagian dari proyek | Tidak perlu | 0 KB |

Perilaku: lewat bus `sfx` mixer yang sama dengan musik, jadi ikut tombol Suara (mute), volume, dan izin audio browser (tidak berbunyi sebelum sentuhan pertama). Diam saat AudioContext ditahan (perekaman kenangan memanggil `hold()`). Tidak ada efek mengejek ibadah, ta'aruf, atau doa: cue doa memakai nada lembut. Backsound final: dua track dari paket media owner, dikelola lewat CMS Audio (lihat MEDIA-REPORT.md); bukan bagian dari daftar SFX ini. Sambutan versi ini sengaja **tanpa** VN/voice over (keputusan owner).
