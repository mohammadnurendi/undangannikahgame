// Sambutan pengantin sebelum tamu masuk ke game (Phase 6.1, revisi owner): dialog animasi TANPA suara
// rekaman / voice over. Teks diketik dengan suara ketik halus (ikut tombol Suara), wajah foto ekspresif,
// gestur ringan, jeda komedi, dan efek (ketukan pintu, hati, konfeti). Yang tidak bicara tetap bereaksi
// lewat wajahnya di pelaminan. Kontrol: ketuk/Enter = selesaikan teks lalu lanjut, Percepat, Lewati, Ulangi.
// Teks dari WEDDING_GREETING (dashboard); urutan pembicara & rencana adegan di bawah per nomor kalimat.
(function () {
  'use strict';

  const DATA = (window.WEDDING_GREETING && window.WEDDING_GREETING.lines) || [];
  const COUPLE = (window.WEDDING_CONFIG && window.WEDDING_CONFIG.couple) || {};
  const NAMES = { groom: (COUPLE.groom && COUPLE.groom.shortName) || 'Yadul', bride: (COUPLE.bride && COUPLE.bride.shortName) || 'Nazhifa' };
  NAMES.both = NAMES.bride + ' & ' + NAMES.groom;
  const PORTRAITS = { groom: 'img/portrait-groom.webp', bride: 'img/portrait-bride.webp' };
  const FACES = window.WeddingFaces || null;
  const REDUCED = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  // Rencana per kalimat: ekspresi [Yadul, Nazhifa] (pembicara & pendengar), gestur potret, efek, jeda sebelum (ms).
  const PLAN = [
    { face: ['laugh', 'laugh'], gesture: 'hop', fx: 'confetti' },
    { face: ['laugh', 'smile'], gesture: 'nod' },
    { face: ['serious', 'surprised'], gesture: 'shake', fx: 'knock' },
    { face: ['thinking', 'confused'], gesture: 'tilt', pause: 900 },          // jeda komedi sebelum "Who's there?"
    { face: ['laugh', 'happy'], gesture: 'hop', fx: 'hearts' },
    { face: ['serious', 'love'], gesture: 'nod' },
    { face: ['laugh', 'wink'], gesture: 'tilt' },
    { face: ['love', 'love'], gesture: 'hop', fx: 'finale' }
  ];

  const music = () => window.WeddingMusic || null;
  const sfx = name => { if (music()) music().sfx(name); };
  let state = null;
  let fast = false;
  const el = {};

  function $(id) { return document.getElementById(id); }
  function personalise(text, name) { return String(text || '').split('{nama}').join(name || 'kamu'); }
  function speakerOf(line) { return line.speaker === 'both' ? 'both' : line.speaker === 'bride' ? 'bride' : 'groom'; }
  // Tidak ada audio lagi; dipertahankan agar pemanggil lama (app.js) tetap aman.
  function prime() {}

  function bind() {
    if (el.root) return;
    el.root = $('intro-scene');
    el.box = $('talk-box');
    el.name = $('talk-name');
    el.text = $('talk-text');
    el.portrait = $('talk-portrait');
    el.portrait2 = $('talk-portrait-2');
    el.count = $('talk-count');
    el.next = $('talk-next');
    el.skip = $('intro-skip');
    el.fast = $('intro-fast');
    el.enter = $('intro-enter');
    el.replay = $('intro-replay');
    el.box.addEventListener('click', advance);
    el.skip.addEventListener('click', () => finish());
    el.enter.addEventListener('click', () => finish());
    el.replay.addEventListener('click', () => { if (state) restart(); });
    el.fast.addEventListener('click', () => {
      fast = !fast;
      el.fast.setAttribute('aria-pressed', String(fast));
      el.fast.classList.toggle('is-on', fast);
    });
    document.addEventListener('keydown', event => {
      if (!state || el.root.hidden) return;
      const key = event.key;
      if (key === 'Escape') { event.preventDefault(); finish(); }
      else if ((key === ' ' || key === 'Enter') && !event.repeat) {
        if (event.target && event.target.closest && event.target.closest('button')) return;
        event.preventDefault();
        if (!el.enter.hidden) finish(); else advance();
      }
    });
  }

  function clearTimers() {
    if (!state) return;
    window.clearInterval(state.typer);
    window.clearTimeout(state.wait);
    state.typer = null; state.wait = null;
  }

  function typeText(full) {
    const chars = Array.from(full);
    state.full = full;
    state.shown = 0;
    el.text.textContent = '';
    if (REDUCED) { el.text.textContent = full; typed(); return; }
    state.typed = false;
    state.typer = window.setInterval(() => {
      state.shown += fast ? 3 : 1;
      el.text.textContent = chars.slice(0, state.shown).join('');
      // suara ketik halus, tidak di setiap huruf dan tidak di spasi
      if (state.shown % 3 === 0 && chars[state.shown - 1] && chars[state.shown - 1].trim()) sfx('type');
      if (state.shown >= chars.length) { window.clearInterval(state.typer); state.typer = null; el.text.textContent = full; typed(); }
    }, 42);
  }

  function typed() {
    if (!state) return;
    state.typed = true;
    el.box.classList.add('is-ready');
    el.box.classList.remove('is-talking');
    // Lanjut otomatis setelah waktu baca (lebih singkat bila Percepat aktif).
    const read = Math.max(1200, Array.from(state.full).length * 40) / (fast ? 2.5 : 1);
    state.wait = window.setTimeout(advance, read);
  }

  function setFaces(plan) {
    if (!FACES) return;
    FACES.couple.yadul = plan.face[0];
    FACES.couple.rahma = plan.face[1];
  }

  function portrait(img, who, expr) {
    const person = who === 'groom' ? 'yadul' : 'rahma';
    if (FACES && FACES.has(person, expr) && !FACES.failed(person)) {
      img.onerror = () => { img.onerror = null; el.box.classList.remove('is-photo'); img.src = PORTRAITS[who]; };
      img.src = 'img/wajah/' + person + '/' + expr + '.webp';
      return true;
    }
    img.src = PORTRAITS[who];
    return false;
  }

  function effect(kind) {
    const game = window.WeddingGame;
    if (kind === 'knock') {
      sfx('knock');
      el.box.classList.remove('is-knock'); void el.box.offsetWidth; el.box.classList.add('is-knock');
    } else if (kind === 'hearts') { sfx('romance'); if (game && game.fx) game.fx('hearts'); }
    else if (kind === 'confetti') { sfx('graduate'); if (game && game.fx) game.fx('confetti'); }
    else if (kind === 'finale') { sfx('celebrate'); if (game && game.fx) { game.fx('hearts'); game.fx('confetti'); } }
  }

  function showLine(index) {
    clearTimers();
    const line = DATA[index];
    if (!line) { showEnd(); return; }
    const plan = PLAN[index] || PLAN[PLAN.length - 1];
    state.index = index;
    const token = state.token = (state.token || 0) + 1;
    const who = speakerOf(line);
    const begin = () => {
      if (!state || state.token !== token) return;
      el.box.classList.remove('is-ready', 'is-groom', 'is-bride', 'is-both', 'is-in', 'g-hop', 'g-nod', 'g-tilt', 'g-shake');
      void el.box.offsetWidth; // mulai ulang animasi masuk & gestur
      el.box.classList.add('is-' + who, 'is-in', 'is-talking', 'g-' + (plan.gesture || 'nod'));
      el.name.textContent = NAMES[who];
      setFaces(plan);
      if (FACES) FACES.preload(['yadul/' + plan.face[0], 'rahma/' + plan.face[1]].concat(PLAN[index + 1] ? ['yadul/' + PLAN[index + 1].face[0], 'rahma/' + PLAN[index + 1].face[1]] : []));
      const first = who === 'bride' ? 'bride' : 'groom';
      const photo = portrait(el.portrait, first, plan.face[first === 'groom' ? 0 : 1]);
      el.box.classList.toggle('is-photo', photo);
      if (who === 'both') portrait(el.portrait2, 'bride', plan.face[1]);
      el.portrait.alt = NAMES[who];
      el.count.textContent = (index + 1) + ' / ' + DATA.length;
      if (window.WeddingGame && window.WeddingGame.setSpeaker) window.WeddingGame.setSpeaker(who);
      if (plan.fx) effect(plan.fx);
      typeText(personalise(line.text, state.name));
    };
    if (plan.pause && !REDUCED && index > 0) {
      el.box.classList.add('is-ready');
      state.wait = window.setTimeout(begin, fast ? plan.pause / 2 : plan.pause);
    } else begin();
  }

  function advance() {
    if (!state || state.index < 0 || state.index >= DATA.length) return;
    if (!state.typed) {
      // Ketuk pertama: tampilkan seluruh kalimat.
      window.clearInterval(state.typer); state.typer = null;
      el.text.textContent = state.full;
      typed();
      return;
    }
    showLine(state.index + 1);
  }

  function showEnd() {
    clearTimers();
    if (window.WeddingGame && window.WeddingGame.setSpeaker) window.WeddingGame.setSpeaker(null);
    el.box.classList.add('is-hidden');
    el.skip.hidden = true;
    el.fast.hidden = true;
    el.enter.hidden = false;
    el.replay.hidden = false;
    el.enter.focus({ preventScroll: true });
    state.index = DATA.length;
  }

  function restart() {
    clearTimers();
    el.box.classList.remove('is-hidden', 'is-ready');
    el.skip.hidden = false;
    el.fast.hidden = false;
    el.enter.hidden = true;
    el.replay.hidden = true;
    el.text.textContent = '';
    state.index = -1;
    state.wait = window.setTimeout(() => { if (state) showLine(0); }, REDUCED ? 100 : 400);
    el.skip.focus({ preventScroll: true });
  }

  function finish() {
    if (!state) return;
    const done = state.onDone;
    clearTimers();
    state = null;
    if (FACES) { FACES.couple.yadul = 'laugh'; FACES.couple.rahma = 'happy'; }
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
    el.enter.textContent = options.enterLabel || 'Masuk ke taman';
    if (!DATA.length) { if (typeof options.onDone === 'function') options.onDone(); return; }
    state = { name: options.name, onDone: options.onDone, index: -1, token: 0, typed: true };
    el.root.hidden = false;
    window.requestAnimationFrame(() => el.root.classList.add('is-on'));
    restart();
    // Beri waktu kamera memudar ke pelaminan.
    window.clearTimeout(state.wait);
    state.wait = window.setTimeout(() => { if (state) showLine(0); }, REDUCED ? 100 : 1200);
  }

  window.WeddingIntro = { prime, play };
}());
