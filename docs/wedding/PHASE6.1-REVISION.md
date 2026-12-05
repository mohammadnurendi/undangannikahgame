# Phase 6.1 — Game & Animation Refinement

## Scope dan keputusan owner
Phase 6 CMS disetujui untuk development berdasarkan laporan agent. Jangan redesign game yang sudah disukai owner. Pertahankan badan, kostum, lingkungan, kontrol, NPC, urutan enam pos, backend dan semua fungsi Phase 1–6. Perubahan terfokus: wajah pengantin dari foto, film pembuka, interaksi salaman di pelaminan, SFX, dan finalisasi data yang tersedia. VN sambutan, foto galeri, dan backsound final ditunda sampai review berikutnya. Jangan menambahkan fitur lain. Tidak ada push, deployment, pembayaran live, atau Phase 7 sebelum gate.

## 1. Aset ekspresi wajah
Aset yang disiapkan langsung dari dua sheet foto yang diberikan owner ada di `assets/expressions/{yadul,rahma}/`. Ada 10 WebP transparan per karakter, canvas 320x320, anchor dagu/bawah hijab awal (160,260) di manifest.json. Lis putih asli dipertahankan; simbol emosi yang ada tetap dipakai sesuai konteks. Tidak menggambar ulang atau mengubah identitas wajah. Jangan menyertakan sheet mentah di unduhan game. Beberapa ekspresi Yadul pada baris terakhir sumber terpotong sehingga tidak dipakai. Ekspresi `yadul/smile` memiliki halo/sayap; gunakan hanya saat sesuai humor. `yadul/calm` adalah mata terpejam dengan ZZZ. Tidak ada foto netral polos Yadul di sumber; gunakan ekspresi yang paling sesuai, jangan mengarang foto baru.

Pasang kepala sebagai layer terpisah di atas badan karakter asli pada film, judul bila ada karakter, sambutan, cutscene, dan pelaminan; bukan mengganti seluruh tubuh. Audit pipeline sprite/Canvas terlebih dahulu. Bila sprite badan sudah menyatu dengan kepala lama, buat varian body-only secara non-destruktif dari aset asli atau gunakan mask yang sesuai; jangan tampilkan dua kepala, jangan menimpa aset sumber. Pertahankan pakaian dan gestur, pose anak SD tetap sesuai cerita (stiker wajah dewasa sebagai gaya komedi yang diminta). Sesuaikan scale/anchor per kostum/pose, orientasi tubuh, dan depth/layer; hindari wajah melayang atau menutup tangan. Hindari mirror teks/simbol jika tidak cocok. Pertahankan lis putih. Ganti ekspresi mengikuti beat adegan, bukan setiap frame; gerakan kepala/badan natural ringan. Jangan memalsukan lip-sync dari gambar diam; VN belum tersedia.

Simpan aset runtime pada lokasi yang benar-benar dilayani game. Preload hanya wajah yang diperlukan segera; load ekspresi lain per bab/adegan, tanpa memuat 20 aset sekaligus. Ukur initial transfer dengan metode baseline yang sama (target sekitar 1.5 MB); optimasi tanpa mengorbankan keterbacaan wajah. Gunakan fallback aman jika load gagal. Jangan membuat wajah pengantin lama muncul sebagai fallback saat aset baru tersedia. Pastikan semua jalur CMS draft/publish/fallback konsisten.

## 2. Opening Kisah Kami
Gaya lucu, hangat, romantis tanpa melebih-lebihkan kejadian nyata. Jangan sebut nama SD, pondok, atau kampus. Reuse latar, kostum, engine, dan kontrol skip/replay yang sudah ada. Urutan cerita:
1. Masa SD bersama; humor ringan dari tingkah karakter, ekspresi senyum/tertawa.
2. Kelulusan SD, berpisah untuk melanjutkan pendidikan.
3. Masing-masing mondok selama enam tahun; visual paralel, perjalanan waktu, aktivitas belajar, humor ringan tanpa mengejek kegiatan agama.
4. Setelah selesai mondok, awal kuliah mulai berkomunikasi lagi, berbagi pengalaman, memperluas relasi; efek notifikasi, ekspresi penasaran/bahagia.
5. Sekitar semester 4 atau 5 mulai komunikasi lebih intens; ekspresi gugup/malu dan humor visual.
6. Masuk tahap ta'aruf; tetap sopan dan hangat, mengenal satu sama lain untuk tujuan serius.
7. Setelah merasa cocok, memutuskan melangkah ke jenjang lebih serius.
8. Transisi ke Yadul & Rahma dan undangan pernikahan.

Teks narasi singkat, natural, lucu lewat visual, jangan menambah tanggal/kejadian/dialog faktual yang belum diberikan. Pertahankan skippable autoplay dan alur masuk game. Sesuaikan schema CMS/version/fallback jika jumlah bab berubah; jangan menghapus draf/versi lama. Durasi mengikuti pacing engine; jangan memaksakan panjang jika tidak diperlukan. Sambutan: gunakan sementara alur/teks/audio lama yang aman dengan nama benar; final VN dan timing menunggu owner. Jangan generate voice baru.

## 2a. Revisi owner — Sambutan pengantin (menggantikan catatan sambutan di bagian 2)
Sambutan sebelum masuk game **tidak memakai VN atau voice over** (juga tidak memakai suara sintetis browser). Gunakan dialog animasi: teks typewriter, suara ketik halus, gestur tubuh ringan, dan aset wajah ekspresif. Karakter yang tidak berbicara tetap bereaksi natural (wajahnya di pelaminan ikut berubah).

Urutan dialog:
1. Bersama: "Surprise! It's our special day!"
2. Rahma: "Terima kasih sudah membuka undangan ini."
3. Yadul: "Knock, knock!"
4. Rahma: "Who's there?"
5. Bersama: "Dua orang yang sedang berbahagia dan ingin berbagi kabar baik!"
6. Yadul: "Kami sedang mempersiapkan satu hari penuh makna, cerita, dan kebahagiaan."
7. Rahma: "Semoga kalian bisa merasakan antusiasmenya yaaa!"
8. Bersama: "Your presence means a lot to us!"

Sesuaikan ekspresi, gestur, jeda komedi (sebelum "Who's there?"), efek ketukan pintu, hati, dan confetti. Kontrol: lewati, percepat teks, lanjutkan dialog (ketuk/Enter), dan ulangi (di akhir sambutan dan "Putar ulang sambutan" di layar judul). Pertahankan pengaturan mute dan alur game. Teks tetap bisa diedit lewat CMS (8 kalimat, pembicara tetap). Dukungan upload audio per kalimat di CMS dipertahankan, tetapi audio sambutan **tidak diputar** di versi ini.

## 3. Pelaminan
Tambahkan tombol/tap `Salaman & Ucapkan Doa` yang dapat diulang. Player mendekati pasangan, lakukan gestur salam sopan (tangan mengatup/salam dari jarak wajar jika aset tidak mendukung kontak tangan), pasangan bereaksi bahagia, tampilkan doa, lalu respons terima kasih. Animasi ringan dan lokal saja; tidak membuat record RSVP, hadiah, ucapan, atau kuota baru. Jangan memaksa salaman untuk menyelesaikan perjalanan. Debounce tap selama animasi, boleh ulang setelah selesai, pastikan skip/tutup aman. Hormati tema pernikahan dan interaksi player perempuan/laki-laki; tidak perlu kontak fisik lintas gender.

Doa yang ditampilkan (versi ditujukan kepada kedua pengantin):
بَارَكَ اللَّهُ لَكُمَا وَبَارَكَ عَلَيْكُمَا وَجَمَعَ بَيْنَكُمَا فِي خَيْرٍ
Bārakallāhu lakumā wa bāraka ‘alaikumā wa jama‘a bainakumā fī khair.
Semoga Allah memberkahi kalian berdua, melimpahkan keberkahan kepada kalian, dan menyatukan kalian dalam kebaikan.

Pastikan rendering Arabic RTL, teks Latin, dan terjemahan terbaca di portrait/landscape. Jangan menyebut adaptasi bentuk ganda ini kutipan lafaz hadis secara verbatim.

## 4. Sound effect
Gunakan skill tambahan `.claude/skills/wedding-sound-design/SKILL.md`. Cari/buat SFX yang diperlukan saja, simpan lisensi/credits, pertahankan musik saat ini. Jangan memilih backsound final sekarang.

## 5. Data resmi — CMS sebagai sumber kebenaran
Branding final: **Jalan Berdua — Yadul & Rahma** (urutan ini adalah keputusan owner, meski undangan cetak menampilkan Rahma & Yadul). Nama formal:
- Muhammad Rifqi Iyadul Husni (Yadul), putra pertama dari tiga bersaudara, Bapak Samuri, M.Pd. dan Ibu Yayah Rockayah, S.Pd. (ejaan Rockayah dikonfirmasi owner), Instagram @rifqimuhammad522.
- Nazhifa Rahmani Syarifah (Rahma), putri ketiga dari tiga bersaudara, Bapak Drs. H. Syarif Abdullah, M.Ag. dan Ibu Oneng Roesmiati, S.Pd., Instagram @nazzzhhhhhhhhhh.

Acara Ahad, 27 Desember 2026, Asia/Jakarta. Akad 08.00 WIB di Masjid Agung Assalaam. Resepsi 11.00 WIB sampai selesai di Aula Masjid Agung Assalaam. Alamat Jl. Babakan No. 9, RT 01/RW 01, Ciburial, Dago Atas, Bandung. Gunakan Maps dari QR undangan cetak jika tersedia dan terverifikasi; jangan menebak URL. Countdown menuju akad. Jangan mengarang jam selesai.

Rekening: BNI; nomor rekening sesuai data yang diberikan owner (string; input melalui dashboard, jangan disimpan dalam dokumen git); atas nama Nazhifa Rahmani Syarifah. Simpan melalui alur pengaturan rekening yang ada, termasuk persetujuan owner berbeda dan re-auth. Jangan bypass approval atau mengklaim rekening telah diverifikasi. Jangan masukkan nomor rekening nyata ke source, seed, test fixture, log, atau git. Owner memasukkannya melalui dashboard lokal/produksi pada waktu yang sesuai; tampilkan hanya bila aktif dan disetujui. Pembayaran online production tetap nonaktif. Jangan memasukkan kontak pribadi/alamat rumah/vendor yang tidak diperlukan.

Sinkronkan CMS, fallback, judul, countdown, Pos Acara, profil, sambutan, dialog, dan metadata publik. Pertahankan identifier teknis, histori, role, dan email admin. Gunakan seed/update yang non-destruktif atau draft CMS; jangan overwrite draf admin. Metadata title/description dan Open Graph: tambahkan setting sederhana jika sesuai CMS yang ada, atau catat sebelum production; jangan mengarang foto OG final. Periksa preview: jangan membuat tamu/RSVP/hadiah/kenangan nyata ketika admin review; gunakan isolasi preview atau buat read-only mock yang jelas, tanpa melonggarkan auth. Draf foto/audio tetap privat. Jangan merusak draft/publish/rollback.

## 6. Gate dan hemat resource
Baca file relevan saja, gunakan existing skills wedding-game, wedding-cms, wedding-performance, wedding-qa, wedding-sound-design. Jangan audit ulang seluruh repo. Cek working tree, jangan menimpa perubahan lain. Targeted tests: CMS fallback/publish dan preview isolation, alur film skip/replay, wajah/anchor di setiap bab dan sambutan serta pelaminan, salaman berulang tanpa perubahan data, SFX mute/pause/recording, tanggal/timezone, regresi game dan ukuran unduhan. Jangan menjalankan suite berat bersamaan; full E2E, HP nyata, dependency audit dan security review tetap release blocker Phase 7 bila belum dilakukan. Catat keterbatasan. Ambil screenshot aktual per adegan penting dan pelaminan (mobile/desktop), tidak perlu puluhan screenshot duplikat. Owner review visual sebelum Phase 7. VN sambutan, galeri, backsound final tetap pending. Commit logis, laporan `PHASE6.1-REPORT.md`, ringkasan singkat di chat. Stop di gate.
