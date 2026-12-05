// Pemutar sambutan pengantin: diputar setelah tamu menekan "Mulai", sebelum masuk ke taman.
// Naskah ada di js/data/sambutan.js, suara di audio/sambutan/*.mp3. Jika berkas tidak bisa
// diputar, dipakai suara bawaan browser (speechSynthesis); jika itu pun tidak ada, teks
// berjalan sendiri. Tombol "Suara" global (js/engine/musik.js) ikut mematikan sambutan.
(function () {
  'use strict';

  const DATA = (window.WEDDING_GREETING && window.WEDDING_GREETING.lines) || [];
  const COUPLE = (window.WEDDING_CONFIG && window.WEDDING_CONFIG.couple) || {};
  const NAMES = { groom: (COUPLE.groom && COUPLE.groom.shortName) || 'Yadul', bride: (COUPLE.bride && COUPLE.bride.shortName) || 'Rahma' };
  const PORTRAITS = { groom: 'img/portrait-groom.webp', bride: 'img/portrait-bride.webp' };
  // Wajah foto per kalimat (js/engine/wajah.js); potret lama hanya bila wajah tidak tersedia.
  const FACES = window.WeddingFaces || null;
  const WHO = { groom: 'yadul', bride: 'rahma' };
  const LINE_FACE = [['serious', 'happy'], ['serious', 'love'], ['laugh', 'wink']]; // [groom, bride] per pasangan kalimat
  function faceFor(who, index) {
    const expr = LINE_FACE[Math.min(LINE_FACE.length - 1, Math.floor(index / 2))][who === 'groom' ? 0 : 1];
    return FACES && FACES.has(WHO[who], expr) && !FACES.failed(WHO[who]) ? { who: WHO[who], expr } : null;
  }
  const REDUCED = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  let audio = null;
  let primed = false;
  const music = () => window.WeddingMusic || null;
  const isMuted = () => !!(music() && music().isMuted());
  let state = null;
  const el = {};

  function $(id) { return document.getElementById(id); }

  // Harus dipanggil langsung di dalam klik/ketuk tombol Mulai: membuka izin putar suara di ponsel.
  function prime() {
    if (primed || !DATA.length) return;
    primed = true;
    try {
      audio = new Audio();
      audio.preload = 'auto';
      audio.src = DATA[0].audio;
      audio.muted = true;
      const p = audio.play();
      if (p && typeof p.then === 'function') p.then(() => { audio.pause(); audio.currentTime = 0; audio.muted = false; }).catch(() => { audio.muted = false; });
      else { audio.pause(); audio.muted = false; }
    } catch (error) { audio = null; }
    try { if (window.speechSynthesis) window.speechSynthesis.getVoices(); } catch (error) { /* abaikan */ }
  }

  function personalise(text, name) { return String(text || '').split('{nama}').join(name || 'kamu'); }

  function pickVoice() {
    try {
      const voices = window.speechSynthesis.getVoices() || [];
      return voices.find(v => /^id[-_]/i.test(v.lang)) || voices.find(v => /indones/i.test(v.name)) || null;
    } catch (error) { return null; }
  }

  function bind() {
    if (el.root) return;
    el.root = $('intro-scene');
    el.box = $('talk-box');
    el.name = $('talk-name');
    el.text = $('talk-text');
    el.portrait = $('talk-portrait');
    el.count = $('talk-count');
    el.next = $('talk-next');
    el.skip = $('intro-skip');
    el.enter = $('intro-enter');
    el.box.addEventListener('click', advance);
    el.skip.addEventListener('click', () => finish(true));
    el.enter.addEventListener('click', () => finish(false));
    document.addEventListener('sound-change', event => {
      if (!state || !event.detail || !event.detail.muted) return;
      // suara dimatikan di tengah kalimat: hentikan suara, teks tetap berjalan
      stopVoice();
      if (!state.voiceDone) { const token = state.token; state.wait = window.setTimeout(() => { if (state && state.token === token) voiceDone(); }, 1500); }
    });
    document.addEventListener('keydown', event => {
      if (!state || el.root.hidden) return;
      const key = event.key;
      if (key === 'Escape') { event.preventDefault(); finish(true); }
      else if ((key === ' ' || key === 'Enter') && !event.repeat) {
        if (event.target && event.target.closest && event.target.closest('button')) return;
        event.preventDefault();
        if (!el.enter.hidden) finish(false); else advance();
      }
    });
  }

  function stopVoice() {
    if (music()) music().duck(false);
    if (audio) { audio.onended = null; audio.onerror = null; audio.onloadedmetadata = null; try { audio.pause(); } catch (error) { /* abaikan */ } }
    if (window.speechSynthesis) { try { window.speechSynthesis.cancel(); } catch (error) { /* abaikan */ } }
  }

  function clearTimers() {
    if (!state) return;
    window.clearInterval(state.typer);
    window.clearTimeout(state.wait);
    state.typer = null; state.wait = null;
  }

  function typeText(full, seconds) {
    const chars = Array.from(full);
    state.full = full;
    state.shown = 0;
    el.text.textContent = '';
    if (REDUCED) { el.text.textContent = full; state.typed = true; return; }
    state.typed = false;
    const step = Math.max(18, Math.min(70, (seconds * 1000 * 0.9) / Math.max(1, chars.length)));
    state.typer = window.setInterval(() => {
      state.shown += 1;
      el.text.textContent = chars.slice(0, state.shown).join('');
      if (state.shown >= chars.length) { window.clearInterval(state.typer); state.typer = null; state.typed = true; maybeReady(); }
    }, step);
  }

  function maybeReady() {
    if (!state || !state.typed || !state.voiceDone) return;
    el.box.classList.add('is-ready');
    el.box.classList.remove('is-talking');
    // Lanjut otomatis setelah jeda singkat.
    state.wait = window.setTimeout(advance, 1100);
  }

  function voiceDone() {
    if (music()) music().duck(false);
    if (!state) return;
    state.voiceDone = true;
    el.box.classList.remove('is-talking');
    maybeReady();
  }

  function speakFallback(line, text) {
    const synth = window.speechSynthesis;
    if (!synth || isMuted() || typeof window.SpeechSynthesisUtterance !== 'function') return false;
    try {
      const u = new window.SpeechSynthesisUtterance(text);
      u.lang = 'id-ID';
      const voice = pickVoice();
      if (voice) u.voice = voice;
      u.pitch = line.speaker === 'bride' ? 1.35 : 0.85;
      u.rate = 0.95;
      const token = state.token;
      u.onend = () => { if (state && state.token === token) voiceDone(); };
      u.onerror = () => { if (state && state.token === token) voiceDone(); };
      synth.cancel();
      if (music()) music().duck(true);
      synth.speak(u);
      return true;
    } catch (error) { return false; }
  }

  function showLine(index) {
    clearTimers();
    stopVoice();
    const line = DATA[index];
    if (!line) { showEnd(); return; }
    state.index = index;
    state.token = (state.token || 0) + 1;
    state.voiceDone = false;
    const token = state.token;
    const who = line.speaker === 'bride' ? 'bride' : 'groom';
    const text = personalise(line.text, state.name);

    el.box.classList.remove('is-ready', 'is-groom', 'is-bride', 'is-in');
    void el.box.offsetWidth; // mulai ulang animasi masuk
    el.box.classList.add('is-' + who, 'is-in', 'is-talking');
    el.name.textContent = NAMES[who];
    const face = faceFor(who, index);
    el.box.classList.toggle('is-photo', Boolean(face));
    if (face) {
      FACES.couple[face.who] = face.expr;
      FACES.preload([face.who + '/' + face.expr]);
      const next = DATA[index + 1] ? faceFor(DATA[index + 1].speaker === 'bride' ? 'bride' : 'groom', index + 1) : null;
      if (next) FACES.preload([next.who + '/' + next.expr]);
      el.portrait.onerror = () => { el.portrait.onerror = null; el.box.classList.remove('is-photo'); el.portrait.src = PORTRAITS[who]; };
    }
    el.portrait.src = face ? 'img/wajah/' + face.who + '/' + face.expr + '.webp' : PORTRAITS[who];
    el.portrait.alt = NAMES[who];
    el.count.textContent = (index + 1) + ' / ' + DATA.length;
    if (window.WeddingGame && window.WeddingGame.setSpeaker) window.WeddingGame.setSpeaker(who);

    let estimate = Math.max(2.4, Array.from(text).length / 15);
    const fallback = () => {
      if (!state || state.token !== token) return;
      if (!speakFallback(line, text.replace(/’/g, ''))) {
        // Tanpa suara: beri waktu membaca.
        state.wait = window.setTimeout(() => { if (state && state.token === token) voiceDone(); }, estimate * 1000 + 600);
      }
    };

    if (audio && line.audio && !isMuted()) {
      if (music()) music().duck(true);
      audio.onended = () => { if (music()) music().duck(false); if (state && state.token === token) voiceDone(); };
      audio.onerror = () => { audio.onerror = null; fallback(); };
      audio.muted = false;
      audio.src = line.audio;
      audio.currentTime = 0;
      const p = audio.play();
      if (p && typeof p.catch === 'function') p.catch(() => { if (state && state.token === token) { audio.onerror = null; fallback(); } });
      audio.onloadedmetadata = () => {
        if (!state || state.token !== token || !isFinite(audio.duration)) return;
        // Samakan kecepatan ketik dengan panjang rekaman (hanya bila belum jauh berjalan).
        if (state.shown < 3) { window.clearInterval(state.typer); typeText(text, audio.duration); }
      };
    } else if (isMuted()) {
      state.wait = window.setTimeout(() => { if (state && state.token === token) voiceDone(); }, estimate * 1000 + 600);
    } else {
      fallback();
    }
    typeText(text, estimate);
  }

  function advance() {
    if (!state) return;
    if (!state.typed) {
      // Ketuk pertama: tampilkan seluruh kalimat.
      window.clearInterval(state.typer); state.typer = null;
      el.text.textContent = state.full; state.typed = true;
      maybeReady();
      return;
    }
    showLine(state.index + 1);
  }

  function showEnd() {
    clearTimers();
    stopVoice();
    if (window.WeddingGame && window.WeddingGame.setSpeaker) window.WeddingGame.setSpeaker(null);
    el.box.classList.add('is-hidden');
    el.skip.hidden = true;
    el.enter.hidden = false;
    el.enter.focus({ preventScroll: true });
    state.index = DATA.length;
  }

  function finish() {
    if (!state) return;
    const done = state.onDone;
    clearTimers();
    stopVoice();
    state = null;
    if (window.WeddingGame && window.WeddingGame.setSpeaker) window.WeddingGame.setSpeaker(null);
    el.root.classList.add('is-leaving');
    window.setTimeout(() => {
      el.root.hidden = true;
      el.root.classList.remove('is-leaving', 'is-on');
    }, 650);
    if (typeof done === 'function') done();
  }

  function play(options) {
    options = options || {};
    bind();
    if (!DATA.length) { if (typeof options.onDone === 'function') options.onDone(); return; }
    state = { name: options.name, onDone: options.onDone, index: -1, token: 0, typed: true };
    el.root.hidden = false;
    el.box.classList.remove('is-hidden', 'is-ready');
    el.skip.hidden = false;
    el.enter.hidden = true;
    el.text.textContent = '';
    window.requestAnimationFrame(() => el.root.classList.add('is-on'));
    // Beri waktu kamera memudar ke pelaminan.
    state.wait = window.setTimeout(() => { if (state) showLine(0); }, REDUCED ? 100 : 1200);
    el.skip.focus({ preventScroll: true });
  }

  window.WeddingIntro = { prime, play };
}());
