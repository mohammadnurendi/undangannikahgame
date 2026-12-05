---
name: wedding-sound-design
description: Pilih, verifikasi lisensi, optimalkan, dan integrasikan sound effect ringan untuk film dan game Jalan Berdua tanpa mengganti backsound yang belum disetujui.
---

# Sound design — Jalan Berdua

Baca hanya scene dan audio engine yang terkait. Reuse Web Audio dan mixer existing; jangan tambahkan framework audio baru. Fokus SFX pendek, bukan musik latar. Gunakan suara sintetis sederhana buatan sendiri jika cukup; bila mencari aset eksternal, cari dari pustaka berlisensi jelas (misalnya CC0 atau lisensi yang secara eksplisit mengizinkan penggunaan web publik dan distribusi aset). Jangan anggap hasil pencarian bebas digunakan. Periksa halaman aset, pembuat, lisensi aktual, dan syarat atribusi sebelum menyalin. Jangan memakai musik komersial, suara dari video sosial media, atau konten tanpa izin. Jangan mengunduh banyak alternatif; pilih satu efek per kebutuhan, reuse jika cocok.

Cue: bel sekolah, wisuda/peralihan waktu, notifikasi pesan, efek gugup/lucu, romantis ringan, salaman, dan perayaan. Pertahankan SFX game yang sudah cocok. Jangan menggunakan efek mengejek ibadah, ta'aruf, atau doa. Gunakan transisi natural, tidak berlebihan.

Simpan daftar aset `docs/wedding/SFX-CREDITS.md`: cue, nama berkas, pembuat, URL sumber asli, lisensi, kewajiban atribusi, ukuran. Aset sintetis sendiri ditandai demikian. Jika lisensi atau akses tidak jelas, skip dan gunakan alternatif sintetis atau catat pending; jangan mengklaim sudah mengunduh.

Optimasi audio pendek (mono bila sesuai), volume konservatif, lazy-load menurut adegan. Hormati izin audio, tombol mute dan volume, ducking saat sambutan, hentikan audio saat rekam kenangan, dan bersihkan node ketika skip/ulang/pindah scene. Tidak ada suara mengejutkan atau repetisi berlebihan. Jangan mengubah backsound final atau VN; tunggu persetujuan pengguna.

Verifikasi manual/targeted: trigger tepat waktu, tidak bertumpuk, tidak bocor saat dialog ditutup, mute berlaku, playback setelah user gesture, initial transfer budget. Dokumentasikan hasil aktual dan yang belum diuji; jangan mengulang test berat tanpa alasan.
