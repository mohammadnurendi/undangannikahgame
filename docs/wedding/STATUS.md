# Development status

## 2026-12-04 · Phase 0 disetujui · stack direvisi ke Laravel · Phase 1 berjalan
- Product Owner menyetujui Phase 0 (Q1–Q4) dan mengganti backend ke Laravel 13 + PHP 8.5 + MariaDB 11.4 LTS (DECISIONS.md ADR-007…015). Dev kit, ARCHITECTURE, ROADMAP, PRODUCT, DESIGN dan 9 skill diperbarui.

## 2026-12-04 · Phase 0 selesai · menunggu persetujuan
- **Branch:** `RendiGantengBanget/jalan-berdua-project-setup` (worktree `orca/workspaces/forwedding/mullet`), HEAD `30aa4e6` (commit lokal terverifikasi). Belum ada commit baru.
- **File yang berubah (belum di-commit):** dev kit disalin dari `F:\forwedding` (untracked di `main`) ke branch ini: `CLAUDE.md`, `START_CLAUDE.md`, `README_DEVKIT.md`, `docs/wedding/*`, `.claude/skills/*`. File baru: `docs/wedding/PHASE0-AUDIT.md`. File ini sudah diperbarui. **Kode game tidak diubah.**
- **Perintah yang benar-benar dijalankan:** `python -m http.server 8765` (di `dist/`, sudah dihentikan); `node run.js` (Playwright-core 1.49.1 + Edge headless, di scratchpad, tidak ada di repo) pada viewport 360×640, 390×844, 844×390, dan 1366×768; grep untuk `localStorage`, `innerHTML`, nama hardcode, dan event.
- **Test:** baseline alur game LULUS di 4 viewport (film, judul, validasi nama, sambutan, game, guard pos terkunci, RSVP lokal, refresh), dengan 0 error JS dan 0 request gagal. Payload tanpa kompresi 1,34 MB. Belum dijalankan: perangkat nyata, transfer terkompresi, keamanan, dan beban (belum ada backend).
- **Screenshot:** scratchpad sesi `baseline/shots/` (sementara; dijadikan test permanen di `e2e/` pada Phase 1).
- **Detail audit, risiko R1–R13, ADR, skema, route, dan rencana:** `docs/wedding/PHASE0-AUDIT.md`.

### Keputusan diperlukan
1. **Q1** Setujui rencana Phase 0 dan mulai Phase 1?
2. **Q2** Pos Ucapan: dengan backend, tamu hanya melihat ucapan miliknya sendiri (default yang diusulkan, sesuai "tanpa daftar tamu publik"), atau tetap ada dinding ucapan publik yang dimoderasi?
3. **Q3** Tamu yang kembali: film tetap autoplay (perilaku sekarang). Usulan: sambutan pengantin hanya diputar otomatis saat sebuah profil pertama kali mulai, dan setelahnya tersedia tombol "Putar sambutan". Setuju?
4. **Q4** Boleh commit dev kit dan dokumen ini ke branch ini (bukan `main`)?

### Pemblokir & risiko utama
Konten belum ada (tanggal, lokasi, galeri, rekening, rekaman suara asli), kelayakan merchant Midtrans belum terkonfirmasi, dan belum ada uji perangkat nyata. Domain, VPS, dan akun pembayaran tidak memblokir development lokal.

### Langkah berikutnya
Setelah disetujui: Phase 1 Foundation (lihat PHASE0-AUDIT.md §6).

## Riwayat
- Planning kit: tree `30aa4e6…` diperiksa via GitHub saat sesi perencanaan; tidak ada test yang dijalankan.

## Update template
Date / phase / branch / commit or diff summary / files changed / commands actually executed / tests passed-failed-not run / screenshots paths / remaining blockers & risks / decisions needed / next step.
