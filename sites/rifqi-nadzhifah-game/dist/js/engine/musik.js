// Musik latar gamelan degung Sunda, dibangkitkan langsung di browser (Web Audio).
// Tidak ada berkas musik yang diunduh, jadi undangan tetap ringan. Komposisi asli:
// balungan 16 ketukan (saron), bonang, suling, kenong, jengglong, kendang, dan gong.
//
// Ingin memakai rekaman gamelan sendiri? Isi WEDDING_CONFIG.music.src di config.js
// (mp3/m4a, diputar berulang); mesin di bawah lalu otomatis tidak dipakai.
(function () {
  'use strict';

  const AC = window.AudioContext || window.webkitAudioContext;
  const STORE_KEY = 'rifqi-nadzhifah-sound';
  const CONFIG = (window.WEDDING_CONFIG && window.WEDDING_CONFIG.music) || {};

  /* ---------- Nada ---------- */
  // Pendekatan laras degung (5 nada): E F A B C, dengan sedikit "salah stem" khas gamelan.
  const BASE = [164.81, 174.61, 220.0, 246.94, 261.63];
  const CENTS = [0, -14, 7, -9, 12];
  function pitch(i) {
    const o = Math.floor(i / 5), d = ((i % 5) + 5) % 5;
    return BASE[d] * Math.pow(2, o) * Math.pow(2, CENTS[d] / 1200);
  }
  // indeks: 5 = E4, 7 = A4 (nada pokok), 10 = E5, 12 = A5, 14 = C6

  /* ---------- Balungan (16 ketukan per gongan) ---------- */
  const SECTIONS = {
    A: [7, 9, 8, 7, 9, 10, 9, 8, 7, 8, 9, 10, 11, 10, 8, 7],
    B: [10, 11, 12, 10, 9, 8, 7, 8, 9, 7, 6, 5, 6, 8, 9, 7],
    C: [5, 7, 6, 5, 7, 8, 7, 6, 5, 6, 8, 9, 8, 9, 8, 7]
  };

  /* ---------- Suasana ---------- */
  const MOODS = {
    // cerita: pelan, suling memimpin, tanpa kendang
    story: { bpm: 50, order: ['A', 'B', 'A', 'C'], vol: 0.9, saron: 0.42, bonang: 0.2, peking: 0, kendang: 0, suling: 0.55, sulingEvery: 1, kenong: 0.3, jengglong: 0.55, gong: 0.9, dense: false },
    // layar judul: lengkap, hangat
    menu: { bpm: 62, order: ['A', 'A', 'B', 'C'], vol: 0.8, saron: 0.5, bonang: 0.28, peking: 0.12, kendang: 0.32, suling: 0.42, sulingEvery: 1, kenong: 0.32, jengglong: 0.55, gong: 0.85, dense: true },
    // sambutan pengantin: lembut di belakang suara
    sambutan: { bpm: 50, order: ['A', 'C'], vol: 0.55, saron: 0.36, bonang: 0.16, peking: 0, kendang: 0, suling: 0, sulingEvery: 2, kenong: 0.26, jengglong: 0.45, gong: 0.7, dense: false },
    // permainan: latar santai, tidak mengganggu
    game: { bpm: 66, order: ['A', 'B', 'A', 'C'], vol: 0.6, saron: 0.46, bonang: 0.26, peking: 0.1, kendang: 0.3, suling: 0.34, sulingEvery: 2, kenong: 0.3, jengglong: 0.5, gong: 0.8, dense: true }
  };

  /* ---------- Keadaan ---------- */
  const S = {
    ctx: null, started: false, muted: false, mood: 'menu', ducked: false,
    next: 0, beat: 0, sub: 0, section: 0, cycle: 0, timer: null,
    bus: {}, noise: null, file: null
  };
  // Musik nyala setiap kali undangan dibuka; pilihan "mati" hanya berlaku selama kunjungan ini (tab yang sama).
  try { S.muted = window.sessionStorage.getItem(STORE_KEY) === 'off'; } catch (error) { /* abaikan */ }

  /* ---------- Rangkaian audio ---------- */
  function impulse(ctx, seconds, decay) {
    const len = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buf.getChannelData(ch);
      for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
    }
    return buf;
  }
  function noiseBuffer(ctx) {
    const len = ctx.sampleRate;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    return buf;
  }
  function pan(ctx, value, dest) {
    if (!ctx.createStereoPanner) return dest;
    const p = ctx.createStereoPanner(); p.pan.value = value; p.connect(dest); return p;
  }
  function build(ctx) {
    const bus = {};
    bus.master = ctx.createGain(); bus.master.gain.value = S.muted ? 0 : 1;
    bus.master.connect(ctx.destination);
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16; comp.knee.value = 12; comp.ratio.value = 3; comp.attack.value = 0.01; comp.release.value = 0.3;
    comp.connect(bus.master);
    bus.duck = ctx.createGain(); bus.duck.connect(comp);
    bus.mood = ctx.createGain(); bus.mood.gain.value = 0; bus.mood.connect(bus.duck);
    // gema ruang pendopo
    const verb = ctx.createConvolver(); verb.buffer = impulse(ctx, 2.6, 2.4);
    const wet = ctx.createGain(); wet.gain.value = 0.32;
    verb.connect(wet); wet.connect(bus.mood);
    bus.music = ctx.createGain(); bus.music.connect(bus.mood); bus.music.connect(verb);
    bus.sfx = ctx.createGain(); bus.sfx.gain.value = 0.9; bus.sfx.connect(comp); bus.sfx.connect(verb);
    bus.saron = pan(ctx, -0.28, bus.music);
    bus.bonang = pan(ctx, 0.3, bus.music);
    bus.peking = pan(ctx, -0.45, bus.music);
    bus.suling = pan(ctx, 0.08, bus.music);
    bus.kendang = pan(ctx, -0.12, bus.music);
    bus.low = bus.music;
    return bus;
  }

  /* ---------- Instrumen ---------- */
  function tone(ctx, dest, t, freq, type, peak, attack, decay, detune) {
    const o = ctx.createOscillator();
    o.type = type; o.frequency.value = freq;
    if (detune) o.detune.value = detune;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
    o.connect(g); g.connect(dest);
    o.start(t); o.stop(t + attack + decay + 0.05);
  }
  function hit(ctx, dest, t, filterType, freq, q, peak, decay) {
    const src = ctx.createBufferSource(); src.buffer = S.noise;
    const f = ctx.createBiquadFilter(); f.type = filterType; f.frequency.value = freq; f.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(peak, t); g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
    src.connect(f); f.connect(g); g.connect(dest);
    src.start(t, Math.random() * 0.8, decay + 0.05);
  }

  const INST = {
    // saron: bilah logam, dua bilah sedikit berbeda nada (ombak)
    saron(ctx, dest, t, i, v) {
      const f = pitch(i);
      tone(ctx, dest, t, f, 'sine', 0.3 * v, 0.004, 1.5);
      tone(ctx, dest, t, f * 1.0045, 'sine', 0.2 * v, 0.004, 1.7);
      tone(ctx, dest, t, f * 2.76, 'sine', 0.05 * v, 0.002, 0.4);
      tone(ctx, dest, t, f * 5.4, 'sine', 0.018 * v, 0.001, 0.12);
    },
    peking(ctx, dest, t, i, v) {
      const f = pitch(i);
      tone(ctx, dest, t, f, 'sine', 0.2 * v, 0.003, 0.8);
      tone(ctx, dest, t, f * 2.76, 'sine', 0.04 * v, 0.002, 0.25);
    },
    // bonang: pencon (gong kecil) yang lembut
    bonang(ctx, dest, t, i, v) {
      const f = pitch(i);
      tone(ctx, dest, t, f, 'sine', 0.26 * v, 0.006, 1.1);
      tone(ctx, dest, t, f * 1.003, 'triangle', 0.06 * v, 0.006, 0.9);
      tone(ctx, dest, t, f * 2.02, 'sine', 0.06 * v, 0.004, 0.45);
      tone(ctx, dest, t, f * 3.01, 'sine', 0.02 * v, 0.003, 0.2);
    },
    kenong(ctx, dest, t, i, v) {
      const f = pitch(i);
      tone(ctx, dest, t, f, 'sine', 0.26 * v, 0.008, 2.6);
      tone(ctx, dest, t, f * 1.0035, 'sine', 0.18 * v, 0.008, 2.9);
      tone(ctx, dest, t, f * 2.01, 'sine', 0.04 * v, 0.005, 0.9);
    },
    jengglong(ctx, dest, t, i, v) {
      const f = pitch(i);
      tone(ctx, dest, t, f, 'sine', 0.36 * v, 0.012, 2.3);
      tone(ctx, dest, t, f * 1.004, 'sine', 0.2 * v, 0.012, 2.5);
      tone(ctx, dest, t, f * 2, 'sine', 0.08 * v, 0.01, 0.9);
      tone(ctx, dest, t, f * 3, 'sine', 0.03 * v, 0.008, 0.5);
    },
    gong(ctx, dest, t, v) {
      tone(ctx, dest, t, 65.4, 'sine', 0.5 * v, 0.03, 6.5);
      tone(ctx, dest, t, 66.5, 'sine', 0.34 * v, 0.04, 6.8);
      tone(ctx, dest, t, 130.8, 'sine', 0.16 * v, 0.03, 3.6);
      tone(ctx, dest, t, 196.5, 'sine', 0.06 * v, 0.02, 2.2);
      tone(ctx, dest, t, 262, 'sine', 0.03 * v, 0.02, 1.4);
    },
    kendang(ctx, dest, t, kind, v) {
      if (kind === 'dong') {
        const o = ctx.createOscillator(); o.type = 'sine';
        o.frequency.setValueAtTime(155, t); o.frequency.exponentialRampToValueAtTime(82, t + 0.2);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.5 * v, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.42);
        o.connect(g); g.connect(dest); o.start(t); o.stop(t + 0.48);
        hit(ctx, dest, t, 'lowpass', 900, 0.7, 0.08 * v, 0.05);
      } else if (kind === 'tak') {
        hit(ctx, dest, t, 'bandpass', 1900, 1.2, 0.42 * v, 0.07);
        tone(ctx, dest, t, 410, 'triangle', 0.12 * v, 0.002, 0.06);
      } else {
        hit(ctx, dest, t, 'highpass', 3200, 0.8, 0.16 * v, 0.035);
      }
    },
    // suling bambu: satu frasa dengan luncuran nada, vibrato, dan napas
    suling(ctx, dest, t, notes, end, v) {
      const o = ctx.createOscillator(); o.type = 'sine';
      const o2 = ctx.createOscillator(); o2.type = 'triangle';
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2600;
      const g = ctx.createGain(); const g2 = ctx.createGain(); g2.gain.value = 0.16;
      const f0 = pitch(notes[0].i);
      o.frequency.setValueAtTime(f0 * 0.94, t); o.frequency.exponentialRampToValueAtTime(f0, t + 0.09);
      o2.frequency.setValueAtTime(f0 * 0.94, t); o2.frequency.exponentialRampToValueAtTime(f0, t + 0.09);
      let prev = f0;
      notes.slice(1).forEach(n => {
        const f = pitch(n.i);
        [o, o2].forEach(x => {
          x.frequency.setValueAtTime(prev, n.t);
          x.frequency.exponentialRampToValueAtTime(f, n.t + 0.06);
        });
        prev = f;
      });
      // vibrato yang masuk perlahan
      const lfo = ctx.createOscillator(); lfo.frequency.value = 5.3;
      const depth = ctx.createGain();
      depth.gain.setValueAtTime(0, t); depth.gain.linearRampToValueAtTime(f0 * 0.007, t + 0.6);
      lfo.connect(depth); depth.connect(o.frequency); depth.connect(o2.frequency);
      const peak = 0.17 * v;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(peak, t + 0.1);
      g.gain.exponentialRampToValueAtTime(peak * 0.7, end - 0.25);
      g.gain.exponentialRampToValueAtTime(0.0001, end);
      o.connect(g); o2.connect(g2); g2.connect(g); g.connect(lp); lp.connect(dest);
      // napas
      const src = ctx.createBufferSource(); src.buffer = S.noise; src.loop = true;
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f0 * 1.6; bp.Q.value = 1.4;
      const bg = ctx.createGain();
      bg.gain.setValueAtTime(0.0001, t); bg.gain.exponentialRampToValueAtTime(0.035 * v, t + 0.06); bg.gain.exponentialRampToValueAtTime(0.008 * v, t + 0.4); bg.gain.exponentialRampToValueAtTime(0.0001, end);
      src.connect(bp); bp.connect(bg); bg.connect(dest);
      [o, o2, lfo].forEach(n => { n.start(t); n.stop(end + 0.05); });
      src.start(t); src.stop(end + 0.05);
    }
  };

  /* ---------- Penyusun ketukan ---------- */
  function mood() { return MOODS[S.mood] || MOODS.menu; }
  function currentSection(m, offset) {
    const order = m.order;
    return SECTIONS[order[(S.section + (offset || 0)) % order.length]];
  }
  function noteAt(m, beat) {
    if (beat < 16) return currentSection(m)[beat];
    return currentSection(m, 1)[beat - 16];
  }

  function scheduleSub(ctx, bus, t, m) {
    const beatDur = 60 / m.bpm;
    const b = S.beat, sub = S.sub;
    const cur = noteAt(m, b), nxt = noteAt(m, b + 1);
    const gatra = Math.floor(b / 4), pos = b % 4;

    if (sub === 0) {
      INST.saron(ctx, bus.saron, t, cur, m.saron);
      if (pos === 3) INST.kenong(ctx, bus.bonang, t, cur, m.kenong);
      if (pos === 1) INST.jengglong(ctx, bus.low, t, noteAt(m, gatra * 4 + 3) - 5, m.jengglong);
      if (b === 7) INST.jengglong(ctx, bus.low, t + beatDur * 0.5, cur - 10 < 0 ? cur - 5 : cur - 10, m.jengglong * 0.8);
      if (b === 15) INST.gong(ctx, bus.low, t, m.gong);
    }
    // bonang: menganyam nada sekarang & nada berikutnya
    if (m.bonang) {
      const up = v => (v + 5 <= 14 ? v + 5 : v);
      if (m.dense) {
        const line = [up(cur), up(nxt), up(cur), up(nxt)];
        INST.bonang(ctx, bus.bonang, t, line[sub], m.bonang * (sub === 0 ? 1 : 0.75));
      } else if (sub === 2) {
        INST.bonang(ctx, bus.bonang, t, up(nxt), m.bonang);
      }
    }
    if (m.peking && (sub === 0 || sub === 2)) INST.peking(ctx, bus.peking, t, Math.min(cur + 5, 14), m.peking * (sub === 0 ? 1 : 0.7));

    // kendang
    if (m.kendang) {
      const k = m.kendang;
      let pat;
      if (b === 14) pat = ['tak', 'tak', 'dong', 'ket'];
      else if (b === 15) pat = ['dong', null, null, 'ket'];
      else pat = [['dong', null, 'ket', null], [null, 'ket', 'tak', null], ['dong', null, null, 'ket'], ['tak', null, 'dong', null]][pos];
      if (pat[sub]) INST.kendang(ctx, bus.kendang, t, pat[sub], k * (pat[sub] === 'dong' ? 0.9 : 0.7));
    }

    // suling: satu frasa per gatra
    if (m.suling && sub === 0 && pos === 0) {
      const playCycle = S.cycle % m.sulingEvery === 0;
      const rest = (gatra === 3 && S.cycle % 2 === 1) || (m.sulingEvery > 1 && gatra % 2 === 1);
      if (playCycle && !rest) {
        let target = noteAt(m, gatra * 4 + 3) + 5;
        if (target > 15) target -= 5;
        const lead = Math.min(target + 1, 15);
        const notes = [
          { t, i: target },
          { t: t + beatDur * 2.4, i: lead },
          { t: t + beatDur * 2.7, i: target }
        ];
        if (gatra === 1) notes.splice(1, 0, { t: t + beatDur * 1.5, i: Math.max(target - 1, 7) }, { t: t + beatDur * 1.9, i: target });
        INST.suling(ctx, bus.suling, t, notes, t + beatDur * 3.55, m.suling);
      }
    }
  }
  function advance(m) {
    S.sub += 1;
    if (S.sub > 3) {
      S.sub = 0; S.beat += 1;
      if (S.beat > 15) { S.beat = 0; S.section = (S.section + 1) % m.order.length; S.cycle += 1; }
    }
  }
  function tick() {
    const ctx = S.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const m = mood();
    if (S.next < ctx.currentTime) S.next = ctx.currentTime + 0.05;
    while (S.next < ctx.currentTime + 0.3) {
      scheduleSub(ctx, S.bus, S.next, m);
      S.next += 60 / m.bpm / 4;
      advance(m);
    }
  }

  /* ---------- Efek suara ---------- */
  function sfx(kind) {
    const ctx = S.ctx;
    if (!ctx || S.muted || ctx.state !== 'running') return;
    const t = ctx.currentTime + 0.02, d = S.bus.sfx;
    S.lastSfx = performance.now();
    if (kind === 'click') {
      // "bip-bup" naik yang ceria untuk tombol; nada sedikit diacak agar tidak monoton.
      const f = 660 * (1 + (Math.random() - 0.5) * 0.12);
      tone(ctx, d, t, f, 'sine', 0.07, 0.003, 0.07);
      tone(ctx, d, t + 0.055, f * 1.5, 'sine', 0.06, 0.003, 0.11);
    }
    else if (kind === 'open') { [7, 9, 10].forEach((i, n) => INST.bonang(ctx, d, t + n * 0.09, i + 5, 0.55)); }
    else if (kind === 'visit') { [7, 8, 9, 10, 12].forEach((i, n) => INST.saron(ctx, d, t + n * 0.08, i, 0.6)); INST.kenong(ctx, d, t + 0.42, 12, 0.5); }
    else if (kind === 'celebrate') { INST.gong(ctx, d, t, 1); [5, 7, 8, 9, 10, 12, 13, 14].forEach((i, n) => INST.bonang(ctx, d, t + 0.1 + n * 0.07, i, 0.5)); }
    else if (kind === 'jump') { INST.kendang(ctx, d, t, 'ket', 0.8); tone(ctx, d, t, 620, 'sine', 0.05, 0.004, 0.12); }
    else if (kind === 'tap') { INST.kendang(ctx, d, t, 'tak', 0.45); }
    else if (kind === 'start') { INST.gong(ctx, d, t, 0.9); [7, 9, 10, 12].forEach((i, n) => INST.saron(ctx, d, t + 0.05 + n * 0.11, i, 0.6)); }
    else if (kind === 'page') { INST.kenong(ctx, d, t, 10, 0.35); }
    // Phase 6.1 (docs/wedding/SFX-CREDITS.md): bel sekolah, kelulusan, notifikasi, gugup, romantis, salaman.
    else if (kind === 'bell') { for (let n = 0; n < 6; n++) INST.peking(ctx, d, t + n * 0.1, n % 2 ? 14 : 15, 0.45); }
    else if (kind === 'graduate') { [7, 8, 9, 10, 12, 14].forEach((i, n) => INST.saron(ctx, d, t + n * 0.09, i, 0.55)); INST.kenong(ctx, d, t + 0.6, 14, 0.45); }
    else if (kind === 'notif') { tone(ctx, d, t, 1046.5, 'sine', 0.11, 0.003, 0.18); tone(ctx, d, t + 0.12, 1568, 'sine', 0.09, 0.003, 0.26); }
    else if (kind === 'nervous') { [0, 0.17, 0.3].forEach((dt, n) => INST.kendang(ctx, d, t + dt, 'dong', 0.42 + n * 0.06)); INST.peking(ctx, d, t + 0.46, 15, 0.25); }
    else if (kind === 'romance') { [12, 10, 9].forEach((i, n) => INST.bonang(ctx, d, t + n * 0.18, i, 0.35)); INST.peking(ctx, d, t + 0.6, 14, 0.3); }
    else if (kind === 'type') { tone(ctx, d, t, 1500 + Math.random() * 400, 'triangle', 0.012, 0.001, 0.035); }
    else if (kind === 'knock') { [0, 0.2, 0.55, 0.75].forEach(dt => INST.kendang(ctx, d, t + dt, 'tak', 0.6)); }
    else if (kind === 'salam') { INST.kenong(ctx, d, t, 9, 0.38); INST.saron(ctx, d, t + 0.22, 10, 0.4); INST.saron(ctx, d, t + 0.44, 12, 0.4); }
  }

  /* ---------- Musik latar berkas (Konten Undangan → Audio) ----------
     Dua track: Musik 1 (CONFIG.src) untuk film, judul & sambutan; Musik 2 (CONFIG.gameSrc) sejak masuk game.
     Satu BGM aktif; ganti track = fade-out singkat lalu track baru dari awal (tanpa tumpang tindih). Ganti panel
     dengan track yang sama tidak me-restart. Musik 1 diunduh sejak halaman dibuka (prioritas owner); Musik 2
     baru saat masuk game. Bila berkas gagal, kembali ke gamelan bawaan (tidak ditumpuk). */
  const fileFor = () => (S.mood === 'game' && CONFIG.gameSrc ? CONFIG.gameSrc : CONFIG.src) || '';
  // Volume per track dari CMS (0–1, default 1). Tidak pernah > 1: rekaman tidak dikuatkan, jadi tidak pecah.
  const level = value => (typeof value === 'number' && value >= 0 ? Math.min(value, 1) : 1);
  const volumeFor = src => level(src === CONFIG.gameSrc && src !== CONFIG.src ? CONFIG.gameVolume : CONFIG.volume);
  const usesFile = () => Boolean(CONFIG.src || CONFIG.gameSrc) && !S.fileFailed;
  // Berkas musik belum benar-benar berbunyi (belum dimulai, atau play() ditolak browser).
  const fileWaiting = () => usesFile() && Boolean(fileFor()) && !(S.file && S.fileOn);
  // play() di dalam gestur tamu bila dipanggil dari unlock/toggle. Ditolak (iOS, WebView WhatsApp/Instagram):
  // gestur berikutnya mencoba lagi dan tombol menampilkan "ketuk".
  function playFile() {
    const a = S.file;
    if (!a || S.muted || S.held || document.hidden) return;
    const p = a.play();
    if (p && p.catch) p.catch(() => { if (S.file === a && !a.paused) return; armUnlock(); syncButtons(); });
  }
  // Satu elemen <audio> untuk kedua track: iOS/WebView hanya mengizinkan play() di luar gestur pada elemen yang
  // pernah diputar lewat gestur, jadi Musik 2 memakai elemen yang sama (ganti src setelah fade, tidak tumpang tindih).
  function startFile() {
    const src = fileFor();
    if (!src || S.fileFailed || (S.file && S.fileSrc === src)) return;
    const vol = volumeFor(src), a = S.file || makeFile(), swap = Boolean(S.fileSrc);
    S.fileSrc = src;
    const load = () => {
      if (S.file !== a || S.fileSrc !== src) return;
      a.src = src;
      if (!S.fileGain) a.volume = vol;
      else if (swap) S.fileGain.gain.setTargetAtTime(vol, S.ctx.currentTime + 0.05, 0.15);
      else S.fileGain.gain.value = vol;
      playFile();
    };
    if (swap && S.fileGain && S.ctx) { S.fileGain.gain.setTargetAtTime(0, S.ctx.currentTime, 0.08); window.setTimeout(load, 300); } else load();
  }
  function makeFile() {
    const a = new Audio();
    a.loop = true; a.preload = 'auto';
    S.file = a; S.fileOn = false; S.fileGain = null;
    a.addEventListener('playing', () => { if (S.file !== a) return; S.fileOn = true; if (S.armed && !locked()) disarm(); syncButtons(); });
    a.addEventListener('pause', () => { if (S.file === a) S.fileOn = false; });
    a.addEventListener('emptied', () => { if (S.file === a) S.fileOn = false; });
    a.addEventListener('error', () => {
      if (S.file !== a || !a.getAttribute('src')) return;
      // Berkas gagal dimuat: gamelan bawaan menggantikannya, permainan tidak terhambat.
      S.fileFailed = true; S.file = null; S.fileSrc = ''; S.fileOn = false;
      if (!S.timer && S.ctx) { S.next = S.ctx.currentTime + 0.1; S.timer = window.setInterval(tick, 50); }
      applyMood(true);
      syncButtons();
    });
    if (S.ctx && S.ctx.createMediaElementSource) {
      try {
        const g = S.ctx.createGain();
        g.gain.value = 0;
        S.ctx.createMediaElementSource(a).connect(g); g.connect(S.bus.mood);
        S.fileGain = g;
      } catch (error) { /* tetap putar tanpa rantai */ }
    }
    return a;
  }

  /* ---------- API ---------- */
  function applyMood(fast) {
    if (!S.ctx) return;
    const m = mood(), now = S.ctx.currentTime;
    S.bus.mood.gain.cancelScheduledValues(now);
    // Volume mood hanya untuk gamelan sintetis; berkas musik memakai bus tetap + volume per track dari CMS.
    // Berkas musik: bus langsung 1 (tanpa fade-in 0,8 dtk di awal halaman); gamelan sintetis tetap masuk perlahan.
    S.bus.mood.gain.setTargetAtTime(usesFile() ? 1 : m.vol, now, fast || usesFile() ? 0.05 : 0.8);
  }
  function start() {
    if (S.started) { resume(); return true; }
    if (!AC) return false;
    try {
      // iOS: tetap berbunyi walau sakelar senyap aktif (kecuali sedang merekam: lihat capture()).
      if (navigator.audioSession && !S.capture) navigator.audioSession.type = 'playback';
    } catch (error) { /* abaikan */ }
    try { S.ctx = new AC({ latencyHint: 'playback' }); } catch (error) { try { S.ctx = new AC(); } catch (e) { return false; } }
    const ctx = S.ctx;
    S.bus = build(ctx);
    S.noise = noiseBuffer(ctx);
    // buka kunci audio (harus di dalam ketukan pengguna)
    const silent = ctx.createBufferSource(); silent.buffer = ctx.createBuffer(1, 1, 22050); silent.connect(ctx.destination); silent.start(0);
    if (ctx.resume) ctx.resume().catch(() => {});
    S.started = true;
    S.next = ctx.currentTime + 0.12; S.beat = 0; S.sub = 0; S.section = 0; S.cycle = 0;
    // Musik 1 langsung dibuat & dicoba diputar (owner 2026-12-11): berbunyi seketika bila browser mengizinkan
    // autoplay; bila ditolak, berkas sudah ter-buffer sehingga gestur pertama (unlock) memutarnya tanpa menunggu unduhan.
    if (CONFIG.src) startFile();
    else S.timer = window.setInterval(tick, 50);
    applyMood(false);
    if (S.muted) suspendSoon();
    document.addEventListener('visibilitychange', onVisibility);
    ctx.onstatechange = onState;
    // Dibuka tanpa ketukan (film intro): browser menahan suara sampai layar disentuh.
    if (ctx.state !== 'running') armUnlock();
    syncButtons();
    return true;
  }

  /* ---------- Izin suara dari browser ---------- */
  const GESTURES = ['pointerdown', 'pointerup', 'touchend', 'mousedown', 'keydown', 'click'];
  // Tombol "ketuk": suara belum diizinkan browser, atau berkas musik tidak diputar (play() ditolak).
  function locked() {
    return !!S.ctx && !S.muted && !S.held && !document.hidden &&
      (S.ctx.state !== 'running' || (usesFile() && Boolean(fileFor()) && (!S.file || S.file.paused)));
  }
  function armUnlock() {
    if (S.armed) return;
    S.armed = true;
    GESTURES.forEach(type => document.addEventListener(type, unlock, true));
  }
  function disarm() {
    S.armed = false;
    GESTURES.forEach(type => document.removeEventListener(type, unlock, true));
  }
  // Dipanggil dari sentuhan/klik/tombol apa pun: membuka kunci suara (sekali saja).
  function unlock() {
    if (!S.ctx || S.muted || S.held || (S.ctx.state === 'running' && !fileWaiting())) return;
    S.unlockAt = performance.now();
    if (S.ctx.state !== 'running') {
      try {
        const b = S.ctx.createBufferSource();
        b.buffer = S.ctx.createBuffer(1, 1, 22050); b.connect(S.ctx.destination); b.start(0);
      } catch (error) { /* abaikan */ }
      const p = S.ctx.resume();
      if (p && p.then) p.then(onState).catch(() => {});
    }
    // Berkas musik dimulai di dalam gestur ini juga (bukan setelah resume selesai): iOS Safari dan WebView
    // WhatsApp/Instagram menolak play() yang dipanggil di luar gestur.
    if (S.file) playFile(); else startFile();
  }
  function onState() {
    if (!S.ctx) return;
    if (S.ctx.state === 'running') {
      if (S.armed && !fileWaiting()) disarm();
      if (CONFIG.src && !S.file) startFile();
      S.next = Math.max(S.next, S.ctx.currentTime + 0.08);
    }
    syncButtons();
  }
  function suspendSoon() {
    window.clearTimeout(S.suspendTimer);
    S.suspendTimer = window.setTimeout(() => {
      if (S.muted && S.ctx && S.ctx.state === 'running') S.ctx.suspend().catch(() => {});
      if (S.muted && S.file) S.file.pause();
    }, 400);
  }
  function resume() {
    if (!S.ctx || S.muted || S.held || document.hidden) return;
    window.clearTimeout(S.suspendTimer);
    if (S.ctx.state !== 'running') {
      S.ctx.resume().then(() => { S.next = S.ctx.currentTime + 0.08; }).catch(() => {});
      armUnlock();
    }
    if (S.file && S.file.paused) playFile();
  }
  function onVisibility() {
    if (!S.ctx) return;
    if (document.hidden) { S.ctx.suspend().catch(() => {}); if (S.file) S.file.pause(); }
    else resume();
    syncButtons();
  }
  function setMood(name) {
    if (!MOODS[name] || S.mood === name) return;
    const prevOrder = mood().order.length;
    S.mood = name;
    // mulai dari awal gongan agar peralihan terasa wajar
    if (S.beat > 12 || S.section >= mood().order.length) { S.section = S.section % mood().order.length; }
    if (prevOrder !== mood().order.length) S.section = 0;
    applyMood(false);
    // Berkas musik: ganti track hanya bila tahap berganti (mis. masuk game). Bila suara masih terkunci, track tetap
    // disiapkan sesuai tahap dan baru berbunyi pada gestur berikutnya (tidak pernah track yang salah).
    if ((CONFIG.src || CONFIG.gameSrc) && !S.fileFailed && S.ctx && S.file) startFile();
  }
  function duck(on) {
    S.ducked = !!on;
    if (!S.ctx) return;
    const now = S.ctx.currentTime;
    S.bus.duck.gain.cancelScheduledValues(now);
    S.bus.duck.gain.setTargetAtTime(on ? 0.28 : 1, now, on ? 0.15 : 0.6);
  }
  function setMuted(value) {
    S.muted = !!value;
    try { window.sessionStorage.setItem(STORE_KEY, S.muted ? 'off' : 'on'); } catch (error) { /* abaikan */ }
    if (S.ctx) {
      const now = S.ctx.currentTime;
      S.bus.master.gain.cancelScheduledValues(now);
      if (S.muted) { S.bus.master.gain.setTargetAtTime(0, now, 0.08); suspendSoon(); }
      else { resume(); S.bus.master.gain.setTargetAtTime(1, now + 0.05, 0.15); }
    }
    syncButtons();
    document.dispatchEvent(new CustomEvent('sound-change', { detail: { muted: S.muted } }));
  }
  // Tahan musik sementara (mis. saat merekam suara/video) tanpa mengubah pilihan suara tamu.
  function hold(on) {
    S.held = !!on;
    if (!S.ctx) return;
    if (S.held) { S.ctx.suspend().catch(() => {}); if (S.file) S.file.pause(); }
    else resume();
    syncButtons();
  }
  // iOS WebKit menolak getUserMedia selama kategori AudioSession 'playback' ("AudioSession category is not
  // compatible with audio capture"). Selama kamera/mikrofon dipakai: musik ditahan, kategori 'play-and-record';
  // sesudahnya (track sudah dihentikan) kategori & keadaan musik sebelumnya dipulihkan.
  function capture(on) {
    const session = navigator.audioSession;
    if (on) {
      if (!S.capture) { S.capture = { type: session ? session.type : null, held: S.held }; hold(true); }
      try { if (session && session.type !== 'play-and-record') session.type = 'play-and-record'; } catch (error) { /* tidak didukung */ }
      return;
    }
    if (!S.capture) return;
    const prev = S.capture;
    S.capture = null;
    try { if (session && prev.type && session.type !== prev.type) session.type = prev.type; } catch (error) { /* tidak didukung */ }
    hold(prev.held);
  }
  function toggle() {
    // Ketukan yang baru saja membuka izin suara tidak ikut mematikan musik.
    if (locked() || performance.now() - (S.unlockAt || 0) < 600) { unlock(); return; }
    setMuted(!S.muted);
    if (!S.muted) { start(); sfx('tap'); }
  }
  function syncButtons() {
    const lock = locked();
    document.documentElement.classList.toggle('sound-locked', lock);
    document.querySelectorAll('.js-sound-toggle').forEach(btn => {
      btn.setAttribute('aria-pressed', String(!S.muted && !lock));
      btn.classList.toggle('is-muted', S.muted);
      btn.classList.toggle('is-locked', lock);
      const state = btn.querySelector('.sound-state');
      if (state) state.textContent = S.muted ? 'mati' : lock ? 'ketuk' : 'nyala';
      btn.setAttribute('aria-label', S.muted ? 'Suara mati. Ketuk untuk menyalakan.' : lock ? 'Suara belum aktif. Ketuk untuk menyalakan.' : 'Suara nyala. Ketuk untuk mematikan.');
    });
  }
  function bindButtons() {
    document.querySelectorAll('.js-sound-toggle').forEach(btn => {
      if (btn.dataset.bound) return;
      btn.dataset.bound = '1';
      btn.addEventListener('click', toggle);
    });
    syncButtons();
  }

  // Hanya untuk pengujian: merender beberapa detik musik ke buffer (OfflineAudioContext).
  function renderPreview(seconds, moodName) {
    const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    const ctx = new OAC(2, Math.floor(44100 * seconds), 44100);
    const saved = { ctx: S.ctx, bus: S.bus, noise: S.noise, mood: S.mood, beat: S.beat, sub: S.sub, section: S.section, cycle: S.cycle, muted: S.muted };
    S.muted = false; S.mood = moodName || 'menu'; S.beat = 0; S.sub = 0; S.section = 0; S.cycle = 0;
    const bus = build(ctx); S.noise = noiseBuffer(ctx);
    bus.mood.gain.value = mood().vol;
    let t = 0.05;
    while (t < seconds - 0.5) { scheduleSub(ctx, bus, t, mood()); t += 60 / mood().bpm / 4; advance(mood()); }
    return ctx.startRendering().then(buf => { Object.assign(S, saved); return buf; });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bindButtons, { once: true });
  else bindButtons();
  // Musik 1 dimulai saat skrip ini dieksekusi (tepat setelah konten CMS), tidak menunggu mesin game/app.js.
  if (CONFIG.src) start();

  // Efek suara lucu setiap tombol/tautan/pilihan diklik (juga lewat Enter/Spasi). Dijalankan setelah handler
  // tombol: bila tombol itu sudah membunyikan efeknya sendiri (mis. gong Mulai), klik tidak ditumpuk.
  const CLICKABLE = 'button, a[href], summary, [role="button"], input[type="checkbox"], input[type="radio"], select';
  document.addEventListener('click', event => {
    const target = event.target && event.target.closest ? event.target.closest(CLICKABLE) : null;
    if (!target || target.disabled || target.getAttribute('aria-disabled') === 'true') return;
    if (performance.now() - (S.lastSfx || 0) < 120) return;
    sfx('click');
  });

  // Baca-saja (diagnostik & test): track berkas yang aktif dan apakah sedang berbunyi.
  function state() {
    const f = S.file;
    return { track: !f ? null : S.fileSrc === CONFIG.gameSrc ? 'game' : 'intro', src: S.fileSrc || null, playing: Boolean(f && !f.paused), muted: S.muted, held: Boolean(S.held), capture: Boolean(S.capture), synth: Boolean(S.timer), failed: Boolean(S.fileFailed), lastSfx: S.lastSfx || 0,
      gain: S.fileGain ? S.fileGain.gain.value : f ? f.volume : null, bus: S.bus.mood ? S.bus.mood.gain.value : null };
  }

  window.WeddingMusic = {
    start, setMood, duck, toggle, hold, capture, sfx, renderPreview, bindButtons, state,
    isMuted: () => S.muted,
    isStarted: () => S.started,
    isLocked: locked
  };
}());
