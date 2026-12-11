// Dunia game layar penuh — Yadul & Nazhifa.
// Seluruh pemandangan digambar langsung di <canvas> (parallax berlapis, langit yang
// berganti pagi → senja → malam, partikel, cahaya). Papan pos tetap berupa <button>
// agar bisa dipakai lewat keyboard dan pembaca layar.
(function () {
  'use strict';
  // Primitif gambar, tanaman, ornamen & atap Sunda dipakai bersama film intro: js/engine/seni.js
  const A = window.WeddingArt;
  const { TAU, OUT, SERIF, SANS, clamp, lerp, smooth, hash, seeded, hexRgb, ramp, nramp, qpt,
    rr, fs, ell, circle, line, shadow, diamond, heartPath, flower5,
    bamboo, lantern, garland, janurTassel, flowerClump, pot, drawTree, roofSunda,
    moonSprite, volcano, glowSprite, fitText, nameTag } = A;

  /* =========================================================
     Konstanta & utilitas
     ========================================================= */
  const H = 720;           // tinggi desain (unit dunia)
  const GY = 600;          // garis pijak karakter
  const BASE = GY - 40;    // garis dasar bangunan pos (di belakang jalan)
  const W = 5800;          // panjang dunia
  const SPEED = 285;
  const NEAR = 175;
  const STATIONS = (window.WEDDING_STATIONS || []).map(item => Object.assign({ wind: 0, pulse: 0, hover: 0 }, item));
  const ANIM = window.WEDDING_ANIMATION_DATA || {};
  const REDUCED = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const COARSE = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);

  const pick = list => list[Math.floor(Math.random() * list.length)];


  /* Warna langit & suasana menurut waktu (0 = pagi di gerbang, 1 = malam di pelaminan) */
  const SKY_TOP = ramp([[0, '#8ec3e6'], [0.4, '#7db4de'], [0.66, '#8d8fc6'], [0.86, '#3f4479'], [1, '#1b2250']]);
  const SKY_MID = ramp([[0, '#cfe7f1'], [0.4, '#d6ecf1'], [0.66, '#f4b99c'], [0.86, '#b06d95'], [1, '#4a3b78']]);
  const SKY_LOW = ramp([[0, '#fdf0d8'], [0.4, '#fff5de'], [0.66, '#ffd79c'], [0.86, '#f3a67e'], [1, '#c27a88']]);
  const MTN_FAR = ramp([[0, '#bccfd8'], [0.4, '#b8ccd4'], [0.66, '#d1abb2'], [0.86, '#866897'], [1, '#433c6e']]);
  const MTN_NEAR = ramp([[0, '#98b4bb'], [0.4, '#93b0b6'], [0.66, '#ae8f9d'], [0.86, '#664f7d'], [1, '#302e5a']]);
  const CLOUD = ramp([[0, '#ffffff'], [0.4, '#ffffff'], [0.66, '#ffe0cc'], [0.86, '#e2a7b6'], [1, '#6e6299']]);
  const TINT = ramp([[0, '#ffd9a8'], [0.4, '#ffffff'], [0.66, '#ff9c6b'], [0.86, '#7d4f8f'], [1, '#262a66']]);
  const SUN = ramp([[0, '#fff6dc'], [1, '#ff9f62']]);
  const TINT_A = nramp([[0, 0.06], [0.4, 0], [0.66, 0.13], [0.86, 0.3], [1, 0.44]]);

  /* =========================================================
     Keadaan
     ========================================================= */
  const S = {
    tier: 0, fx: 1, uiDpr: 1, frame: 0, inFrame: false, fadeOp: '',
    mounted: false, mode: 'idle', w: 1, h: 1, dpr: 1, s: 1, k: 1, offY: 0, viewW: 1280,
    cam: 0, t: 0, last: null, tod: 0, night: 0, wind: 0,
    name: 'Tamu', avatar: 'male',
    p: { x: 470, y: 0, vy: 0, facing: 1, moving: false, walk: 0, target: null, lastStep: -1, idle: 0 },
    att: { x: 520 },
    nearId: undefined, hoverId: null, pendingStation: null,
    fade: 0, fadeDir: 0, fadeCb: null,
    celebrated: false, armed: false, coupleTalk: null,
    pointer: null, glows: [],
    s0: 1, off0: 0, speaker: null, cutT: 0, fadeCol: '#fbf5e8'
  };
  const D = {};
  const C = {};
  const sheets = {};
  const visited = new Set();
  const heldKeys = new Set();
  const heldPointers = new Map();
  const particles = [];
  let coupleImage = null;

  /* =========================================================
     Isi dunia (dibuat sekali)
     ========================================================= */
  const GATE_X = 300;
  const CHAR_SC = 0.31;   // skala tamu & pengantin saat berjalan
  const COUPLE_SC = 0.42; // skala pengantin duduk di pelaminan
  const rand = seeded(20261117);

  const POLES = [];
  [GATE_X - 175, GATE_X + 175].forEach(x => POLES.push(x));
  for (let x = 700; x < W - 120; x += 400) {
    const close = STATIONS.some(st => Math.abs(st.x - x) < (st.id === 'couple' ? 420 : 250));
    if (!close) POLES.push(x + (rand() - 0.5) * 60);
  }
  POLES.sort((a, b) => a - b);

  const GAPS = [];
  {
    const marks = [GATE_X + 210].concat(STATIONS.map(st => st.x)).concat([W + 200]);
    for (let i = 0; i < marks.length - 1; i++) {
      const a = marks[i] + (i === 0 ? 0 : (STATIONS[i - 1] && STATIONS[i - 1].id === 'couple' ? 400 : 230));
      const b = marks[i + 1] - (STATIONS[i] && STATIONS[i].id === 'couple' ? 420 : 230);
      if (b - a > 80) GAPS.push([a, Math.min(b, W - 40)]);
    }
  }

  const TREES = [];
  {
    const types = ['kamboja', 'banana', 'round', 'bamboo', 'kamboja', 'round'];
    let n = 0;
    GAPS.forEach(([a, b]) => {
      const span = b - a;
      const count = span > 520 ? 3 : span > 260 ? 2 : 1;
      for (let i = 0; i < count; i++) {
        const u = (i + 0.5) / count;
        TREES.push({ type: types[n++ % types.length], x: a + span * u + (rand() - 0.5) * 50, s: 0.9 + rand() * 0.18, seed: rand() * 10, shake: 0 });
      }
      const bushes = Math.max(1, Math.floor(span / 260));
      for (let i = 0; i < bushes; i++) {
        TREES.push({ type: 'bush', variant: i % 2, x: a + span * ((i + 0.25) / bushes) + rand() * 40, s: 0.85 + rand() * 0.3, seed: rand() * 10, shake: 0 });
      }
    });
    TREES.push({ type: 'kamboja', x: 40, s: 1, seed: 3, shake: 0 });
  }

  const FENCES = GAPS.map(([a, b]) => [a + 30, b - 30]).filter(([a, b]) => b - a > 120);
  const POTS = [];
  for (let x = 160; x < W - 80; x += 290) POTS.push({ x: x + rand() * 80, v: Math.floor(rand() * 3), s: 0.8 + rand() * 0.25 });
  const LAMPS = [];
  for (let x = 620; x < W - 60; x += 520) {
    if (!STATIONS.some(st => Math.abs(st.x - x) < 130)) LAMPS.push(x + rand() * 60);
  }
  const STARS = Array.from({ length: 110 }, () => ({ x: rand(), y: rand() * 0.62, r: 0.5 + rand() * 1.3, sp: 1 + rand() * 3, ph: rand() * TAU }));
  const CLOUDS = Array.from({ length: 9 }, (_, i) => ({
    x: i * 330 + rand() * 160, y: 60 + rand() * 170, s: 0.6 + rand() * 0.7,
    puffs: Array.from({ length: 5 }, (_, j) => [(j - 2) * 34 + rand() * 14, -rand() * 26 - (j % 2) * 10, 26 + rand() * 20])
  }));
  const BUTTERFLIES = Array.from({ length: 9 }, (_, i) => {
    const home = 500 + i * 610 + rand() * 120;
    return { home, x: home, y: GY - 120 - rand() * 90, a: rand() * TAU, ph: rand() * TAU, col: ['#f2a0b5', '#f6d36b', '#a8c8f0', '#f7b483'][i % 4], flee: 0 };
  });
  const FIREFLIES = Array.from({ length: 34 }, () => ({ x: rand(), y: rand(), ph: rand() * TAU, sp: 0.5 + rand() }));
  const BIRDS = { t: 6, list: [] };
  const NPCS = [
    { sheet: 'female', tint: 'hue-rotate(-24deg) saturate(1.08)', x: 1300, min: 1150, max: 1480, scale: 0.9 },
    { sheet: 'male', tint: 'hue-rotate(28deg) saturate(.85) brightness(1.04)', x: 2950, min: 2780, max: 3120, scale: 0.92 },
    { sheet: 'female', tint: 'hue-rotate(32deg) saturate(.9)', x: 4560, min: 4420, max: 4740, scale: 0.9 },
    { sheet: 'male', tint: 'hue-rotate(-30deg) saturate(1.1)', x: 5520, min: 5440, max: 5700, scale: 0.92 }
  ].map((n, i) => Object.assign(n, { dir: i % 2 ? -1 : 1, facing: i % 2 ? -1 : 1, pause: 1 + i, walk: 0, moving: false, say: '', sayUntil: 0, cool: 0 }));
  // Kalimat dari Konten Undangan bisa sedikit atau semuanya cocok dengan filter: pilih dari kandidat, tanpa perulangan tak berujung.
  function pickLine(n) {
    const atEnd = n.x > 4700;
    const pool = NPC_LINES.filter(line => line !== n.say && !(atEnd && /ujung jalan|buku tamu/i.test(line)));
    return pick(pool.length ? pool : NPC_LINES);
  }
  const NPC_LINES = Array.isArray(window.WEDDING_NPC_LINES) && window.WEDDING_NPC_LINES.length ? window.WEDDING_NPC_LINES : [
    'Wilujeng sumping!', 'Sudah isi buku tamu?', 'Galerinya manis sekali.',
    'Pelaminan ada di ujung jalan, lho.', 'Jangan lupa titip doa, ya.', 'Dekorasinya cantik, masya Allah.',
    'Coba ketuk pohon kambojanya!', 'Sampai jumpa di resepsi!', 'Lampunya nyala kalau sudah senja.'
  ];
  // Penjaga pos (pager ayu/bagus): berdiri di sisi kanan pos dan menahan tamu sampai pos itu selesai.
  STATIONS.slice(0, -1).forEach((st, i) => {
    if (!st.guard) return;
    const female = i % 2 === 0;
    NPCS.push({
      guard: st.id, label: female ? 'Pager ayu' : 'Pager bagus', sheet: female ? 'female' : 'male',
      tint: female ? 'hue-rotate(18deg) saturate(1.15) brightness(.97)' : 'hue-rotate(-18deg) saturate(1.1)',
      x: st.x + 210, min: st.x + 210, max: st.x + 210, scale: 0.92,
      dir: -1, facing: -1, pause: 0, walk: 0, moving: false, say: '', sayUntil: 0, cool: 0, thanked: false
    });
  });
  const GUARDS = NPCS.filter(n => n.guard);
  // Penjaga pertama yang posnya belum selesai: tamu tidak bisa berjalan melewatinya.
  function wall() { return GUARDS.find(n => !visited.has(n.guard)); }
  // Pos yang harus dibuka berikutnya: ditunjuk panah di papannya (atau tombol di tepi layar).
  function nextStation() { return S.mode === 'play' ? STATIONS.find(st => !visited.has(st.id)) : null; }
  function posLabel(st) { return 'Pos ' + String(STATIONS.indexOf(st) + 1).padStart(2, '0') + ' · ' + st.title; }
  function guardTalk(n) {
    const i = STATIONS.findIndex(st => st.id === n.guard);
    const next = STATIONS[i + 1];
    n.say = visited.has(n.guard) ? 'Hatur nuhun! Silakan lanjut ke ' + next.title + '.' : STATIONS[i].guard;
    n.sayUntil = S.t + 3.6; n.cool = 7; n.facing = S.p.x >= n.x ? 1 : -1;
  }

  /* =========================================================
     Primitif gambar
     ========================================================= */
  // Mencatat titik cahaya (dalam koordinat dunia) untuk digambar setelah warna senja.
  const G = { ox: 0, oy: 0 };
  function glow(x, y, r, kind, a) { S.glows.push({ x: G.ox + x, y: G.oy + y, r, kind: kind || 'warm', a: a == null ? 1 : a }); }


  const treeBase = o => (o.type === 'bush' ? GY - 54 : GY - 64);
  const TREE_BOX = { kamboja: [110, 230], banana: [130, 270], round: [120, 285], bamboo: [70, 380], bush: [50, 75] };


  /* ---------- Penjor & lampu tali ---------- */
  function poleGeom(x) {
    const base = GY - 60;
    return { x0: x, y0: base, cx: x - 8, cy: base - 250, x1: x + 56, y1: base - 332 };
  }
  function drawPenjor(c, x, t, seed) {
    const g = poleGeom(x);
    const sw = REDUCED ? 0 : Math.sin(t * 0.9 + seed) * 5;
    for (let pass = 0; pass < 2; pass++) {
      c.strokeStyle = pass ? '#c69d5f' : OUT; c.lineWidth = pass ? 7.5 : 11;
      c.beginPath(); c.moveTo(g.x0, g.y0); c.quadraticCurveTo(g.cx, g.cy, g.x1 + sw, g.y1); c.stroke();
    }
    [0.38, 0.55, 0.7].forEach((u, i) => {
      const [px, py] = qpt(g.x0, g.y0, g.cx, g.cy, g.x1 + sw, g.y1, u);
      janurTassel(c, px + 3, py, t, seed + i, 30);
    });
    janurTassel(c, g.x1 + sw, g.y1, t, seed, 78);
  }
  function lightAnchor(x) { const g = poleGeom(x); return qpt(g.x0, g.y0, g.cx, g.cy, g.x1, g.y1, 0.82); }
  function drawLights(c, xa, xb, t) {
    const [ax, ay] = lightAnchor(xa), [bx, by] = lightAnchor(xb);
    const cx = (ax + bx) / 2, cy = Math.max(ay, by) + 80;
    c.strokeStyle = '#4b3a2c'; c.lineWidth = 1.6; c.beginPath(); c.moveTo(ax, ay); c.quadraticCurveTo(cx, cy, bx, by); c.stroke();
    const n = Math.floor(Math.abs(bx - ax) / 30);
    const on = S.night;
    for (let i = 1; i < n; i++) {
      const [px, py] = qpt(ax, ay, cx, cy, bx, by, i / n);
      rr(c, px - 2.5, py - 1, 5, 5, 1); fs(c, '#3e3026');
      ell(c, px, py + 9, 4.6, 6.2); fs(c, on > 0.15 ? (i % 3 === 0 ? '#ffd8a6' : '#fff2c4') : '#f4ead2', 'rgba(80,60,40,.6)', 1);
      if (on > 0.02) glow(px, py + 9, 34, i % 3 === 0 ? 'pink' : 'warm', 0.9 * (0.82 + 0.18 * Math.sin(t * 3 + i * 1.7)));
    }
  }
  function drawLamp(c, x, t) {
    const y = GY - 50;
    rr(c, x - 3.5, y - 104, 7, 104, 3); fs(c, '#4a3a2c');
    rr(c, x - 13, y - 6, 26, 7, 3); fs(c, '#4a3a2c');
    rr(c, x - 12, y - 140, 24, 34, 4); fs(c, S.night > 0.15 ? '#ffe9b0' : '#f6eedc', '#3d2f24', 2.2);
    line(c, x, y - 140, x, y - 106, 'rgba(61,47,36,.6)', 1.4);
    c.beginPath(); c.moveTo(x - 16, y - 140); c.lineTo(x, y - 154); c.lineTo(x + 16, y - 140); c.closePath(); fs(c, '#4a3a2c');
    glow(x, y - 123, 110, 'warm', 1);
  }

  /* =========================================================
     Gambar pos
     ========================================================= */

  function artRsvp(c, t) {
    shadow(c, 0, 2, 182);
    bamboo(c, -104, -30, -186, 10, '#b89257');
    bamboo(c, 104, -30, -186, 10, '#b89257');
    rr(c, -158, -30, 316, 30, 5); fs(c, '#b78a5b', OUT, 2.5);
    c.strokeStyle = '#94693f'; c.lineWidth = 1.5; c.beginPath();
    for (let x = -132; x <= 132; x += 26) { c.moveTo(x, -22); c.lineTo(x, -4); }
    c.stroke();
    rr(c, -158, -30, 316, 8, 3); fs(c, '#d2aa77');
    // meja berkain
    rr(c, -94, -128, 188, 11, 3); fs(c, '#8f6440', OUT, 2);
    c.beginPath(); c.moveTo(-90, -118); c.lineTo(90, -118); c.lineTo(97, -46);
    for (let x = 97; x > -96; x -= 16.2) c.quadraticCurveTo(x - 8, -34, x - 16.2, -46);
    c.closePath(); fs(c, '#fbf3e2', OUT, 2);
    line(c, -92, -104, 92, -104, '#d6ae5c', 3);
    for (let x = -72; x <= 72; x += 24) diamond(c, x, -80, 6, '#e0bd73');
    // buku tamu
    c.save(); c.translate(-24, -128);
    rr(c, -48, -4, 96, 5, 2); fs(c, '#7b3f36', OUT, 1.6);
    c.beginPath(); c.moveTo(0, -3); c.quadraticCurveTo(-22, -15, -45, -7); c.lineTo(-45, -3); c.closePath(); fs(c, '#fffdf5', OUT, 1.6);
    c.beginPath(); c.moveTo(0, -3); c.quadraticCurveTo(22, -15, 45, -7); c.lineTo(45, -3); c.closePath(); fs(c, '#fffdf5', OUT, 1.6);
    line(c, -36, -8, -10, -10, '#cdbb9a', 1); line(c, 10, -10, 36, -8, '#cdbb9a', 1);
    line(c, 4, 0, 6, 14, '#b8564a', 2.4);
    c.restore();
    // pena bulu
    c.save(); c.translate(34, -128);
    rr(c, -7, -18, 14, 18, 3); fs(c, '#d6ae5c', OUT, 1.6);
    c.beginPath(); c.moveTo(0, -16); c.quadraticCurveTo(18, -36, 14, -58); c.quadraticCurveTo(2, -40, 0, -16); fs(c, '#fffaf0', OUT, 1.4);
    c.restore();
    // vas melati
    c.save(); c.translate(70, -128);
    line(c, 0, -22, -6, -42, '#6f9a59', 1.6); line(c, 0, -22, 6, -40, '#6f9a59', 1.6); line(c, 0, -22, 0, -48, '#6f9a59', 1.6);
    [[-7, -42], [0, -50], [7, -40], [-2, -36], [4, -46]].forEach(([fx, fy], i) => flower5(c, fx, fy, 5.5, '#fffaf0', '#f2c94c', i));
    c.beginPath(); c.moveTo(-9, 0); c.bezierCurveTo(-15, -10, -6, -18, -4, -24); c.lineTo(4, -24); c.bezierCurveTo(6, -18, 15, -10, 9, 0); c.closePath(); fs(c, '#a6b98d', OUT, 1.6);
    c.restore();
    bamboo(c, -140, -30, -196, 12, '#cfa86a');
    bamboo(c, 140, -30, -196, 12, '#cfa86a');
    roofSunda(c, 0, -196, 1);
    garland(c, -150, -184, 150, -184, 14, t, 6);
    lantern(c, -158, -182, t, 1);
    lantern(c, 158, -182, t, 2);
  }

  function photo(c, kind) {
    const x = -20, y = 9, w = 40, h = 40;
    let g;
    switch (kind) {
      case 0:
        g = c.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, '#bfe0ee'); g.addColorStop(1, '#fbe4c4');
        c.fillStyle = g; c.fillRect(x, y, w, h);
        circle(c, 8, 22, 5); c.fillStyle = '#ffcf6b'; c.fill();
        c.beginPath(); c.moveTo(x, y + 34); c.lineTo(-8, 24); c.lineTo(2, 32); c.lineTo(12, 22); c.lineTo(20, 30); c.lineTo(20, 49); c.lineTo(x, 49); c.closePath(); c.fillStyle = '#8aa6a0'; c.fill();
        c.fillStyle = '#9ab77c'; c.fillRect(x, 42, w, 7);
        break;
      case 1:
        c.fillStyle = '#f3d6cf'; c.fillRect(x, y, w, h);
        ell(c, -7, 49, 9, 11); c.fillStyle = '#f2ead6'; c.fill();
        ell(c, 8, 49, 9, 11); c.fillStyle = '#fffaf0'; c.fill();
        circle(c, -7, 32, 7); c.fillStyle = '#efc4a2'; c.fill();
        c.beginPath(); c.arc(-7, 30, 7.4, Math.PI, 0); c.fillStyle = '#7a5640'; c.fill();
        circle(c, 8, 32, 8); c.fillStyle = '#fffaf0'; c.fill();
        circle(c, 8, 33, 5.2); c.fillStyle = '#efc4a2'; c.fill();
        heartPath(c, 0, 19, 5); c.fillStyle = '#c2665a'; c.fill();
        break;
      case 2:
        c.fillStyle = '#e7efe0'; c.fillRect(x, y, w, h);
        c.strokeStyle = '#d6ae5c'; c.lineWidth = 3; circle(c, -5, 31, 8); c.stroke(); circle(c, 6, 31, 8); c.stroke();
        diamond(c, -5, 21, 3, '#bfe5f2');
        break;
      case 3:
        c.fillStyle = '#fdf0d8'; c.fillRect(x, y, w, h);
        flower5(c, 0, 29, 15, '#fffaf0', '#f2c94c', 0.3);
        ell(c, -12, 42, 8, 3, -0.5); c.fillStyle = '#87b06c'; c.fill();
        break;
      case 4:
        g = c.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, '#f7c59f'); g.addColorStop(1, '#f3a58b');
        c.fillStyle = g; c.fillRect(x, y, w, h);
        c.fillStyle = '#7a5368';
        c.beginPath(); c.arc(0, 38, 10, Math.PI, 0); c.fill();
        c.fillRect(-14, 38, 28, 11); c.fillRect(13, 22, 3, 27); c.fillRect(-16, 22, 3, 27);
        c.beginPath(); c.moveTo(0, 23); c.lineTo(2, 28); c.lineTo(-2, 28); c.fill();
        break;
      default:
        c.fillStyle = '#f6dcd6'; c.fillRect(x, y, w, h);
        heartPath(c, 0, 32, 12); c.fillStyle = '#c2665a'; c.fill();
        circle(c, -5, 24, 2.5); c.fillStyle = 'rgba(255,255,255,.6)'; c.fill();
    }
  }
  function photoRow(c, x1, y1, x2, y2, sag, n, offset, t, wind) {
    const cx = (x1 + x2) / 2, cy = Math.max(y1, y2) + sag * 2;
    c.strokeStyle = '#8b6a48'; c.lineWidth = 1.8; c.beginPath(); c.moveTo(x1, y1); c.quadraticCurveTo(cx, cy, x2, y2); c.stroke();
    for (let i = 0; i < n; i++) {
      const [px, py] = qpt(x1, y1, cx, cy, x2, y2, (i + 1) / (n + 1));
      const ang = (REDUCED ? 0 : Math.sin(t * 1.7 + (i + offset) * 1.3) * 0.06) + wind * Math.sin(t * 10 + i) * 0.25;
      c.save(); c.translate(px, py); c.rotate(ang);
      rr(c, -25, 4, 50, 60, 2); fs(c, '#fffdf8', OUT, 1.8);
      c.save(); rr(c, -20, 9, 40, 40, 1); c.clip(); photo(c, (i + offset) % 6); c.restore();
      rr(c, -20, 9, 40, 40, 1); c.strokeStyle = 'rgba(90,61,41,.35)'; c.lineWidth = 1; c.stroke();
      rr(c, -4, -6, 8, 15, 2); fs(c, '#c99a5e', OUT, 1.4);
      c.restore();
    }
  }
  function artGallery(c, t, st) {
    shadow(c, 0, 0, 175);
    bamboo(c, -156, 0, -268, 12, '#cfa86a');
    bamboo(c, 156, 0, -268, 12, '#cfa86a');
    janurTassel(c, -156, -268, t, 1, 40);
    janurTassel(c, 156, -268, t, 2, 40);
    photoRow(c, -156, -246, 156, -246, 22, 5, 0, t, st.wind);
    photoRow(c, -156, -150, 156, -150, 18, 4, 5, t, st.wind);
    // kamera antik di atas tripod
    c.save(); c.translate(0, 0);
    line(c, 0, -60, -26, 0, OUT, 4); line(c, 0, -60, 26, 0, OUT, 4); line(c, 0, -60, 0, 0, OUT, 4);
    line(c, 0, -60, -26, 0, '#9c7656', 2); line(c, 0, -60, 26, 0, '#9c7656', 2); line(c, 0, -60, 0, 0, '#9c7656', 2);
    rr(c, -24, -92, 48, 32, 5); fs(c, '#6b4a33', OUT, 2);
    rr(c, -24, -86, 48, 8, 2); fs(c, '#b48a52');
    circle(c, 4, -76, 11); fs(c, '#3d2f24', '#d6ae5c', 2.4);
    circle(c, 1, -79, 3.5); c.fillStyle = 'rgba(255,255,255,.6)'; c.fill();
    rr(c, -18, -100, 12, 8, 2); fs(c, '#d6ae5c', OUT, 1.4);
    c.restore();
    if (st.flash > 0) glow(4, -76, 140 * st.flash, 'white', st.flash);
    flowerClump(c, -116, 0, 0.8, ['#fffaf0', '#f3a6b8'], 4);
    flowerClump(c, 118, 0, 0.8, ['#f6d36b', '#fffaf0'], 9);
  }

  function artEvent(c, t) {
    shadow(c, 0, 0, 168);
    rr(c, -120, -250, 18, 250, 4); fs(c, '#8e623d', OUT, 2.2);
    rr(c, 102, -250, 18, 250, 4); fs(c, '#8e623d', OUT, 2.2);
    rr(c, -140, -264, 280, 162, 12); fs(c, '#a8733f', OUT, 3);
    rr(c, -128, -252, 256, 138, 8); fs(c, '#f7ecd6', '#7b5434', 1.6);
    // mahkota ukir + jam
    c.beginPath(); c.moveTo(-120, -264); c.bezierCurveTo(-98, -300, -54, -300, -40, -318); c.quadraticCurveTo(0, -356, 40, -318); c.bezierCurveTo(54, -300, 98, -300, 120, -264); c.closePath(); fs(c, '#c18c52', OUT, 2.6);
    c.strokeStyle = '#e7c37a'; c.lineWidth = 2.4;
    [-1, 1].forEach(side => {
      c.beginPath(); c.moveTo(side * 98, -272); c.quadraticCurveTo(side * 76, -294, side * 56, -282); c.quadraticCurveTo(side * 48, -270, side * 62, -272); c.stroke();
    });
    const cy = -312;
    circle(c, 0, cy, 29); fs(c, '#fffaf0', OUT, 2.6);
    c.strokeStyle = '#d6ae5c'; c.lineWidth = 2.4; circle(c, 0, cy, 24); c.stroke();
    for (let i = 0; i < 12; i++) { const a = i * TAU / 12; line(c, Math.cos(a) * 18, cy + Math.sin(a) * 18, Math.cos(a) * 21, cy + Math.sin(a) * 21, '#8a6a4a', i % 3 ? 1.2 : 2.2); }
    const d = new Date();
    const sec = d.getSeconds() + d.getMilliseconds() / 1000, min = d.getMinutes() + sec / 60, hr = (d.getHours() % 12) + min / 60;
    const hand = (v, len, w, col) => { const a = v * TAU - Math.PI / 2; line(c, 0, cy, Math.cos(a) * len, cy + Math.sin(a) * len, col, w); };
    hand(hr / 12, 11, 3.2, OUT); hand(min / 60, 16, 2.2, OUT); hand(sec / 60, 18, 1, '#b8564a');
    circle(c, 0, cy, 2.6); c.fillStyle = OUT; c.fill();
    // kalender
    c.save(); rr(c, -114, -240, 94, 114, 6); fs(c, '#fffdf8', OUT, 1.8); c.clip();
    c.fillStyle = '#b8564a'; c.fillRect(-114, -240, 94, 24); c.restore();
    rr(c, -114, -240, 94, 114, 6); c.strokeStyle = OUT; c.lineWidth = 1.8; c.stroke();
    [-92, -42].forEach(rx => { rr(c, rx - 3, -246, 6, 12, 3); fs(c, '#d6ae5c', OUT, 1.2); });
    c.fillStyle = '#fff8ec'; c.font = '800 11px ' + SANS; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText('HARI BAHAGIA', -67, -227);
    for (let r = 0; r < 4; r++) for (let j = 0; j < 5; j++) {
      const gx = -106 + j * 16.5, gy = -206 + r * 19;
      if (r === 1 && j === 3) { heartPath(c, gx + 6, gy + 6, 7); c.fillStyle = '#c2665a'; c.fill(); }
      else { rr(c, gx, gy, 12, 11, 2); c.fillStyle = '#f0e4cd'; c.fill(); }
    }
    c.fillStyle = '#6b4a33'; c.font = 'italic 600 31px ' + SERIF;
    c.fillText('Save', 54, -206); c.fillText('the Date', 54, -176);
    line(c, 16, -152, 92, -152, '#d6ae5c', 1.6); diamond(c, 54, -152, 5, '#d6ae5c');
    c.fillStyle = '#9a7b55'; c.font = '800 10.5px ' + SANS; c.fillText('AKAD · RESEPSI', 54, -134);
    garland(c, -140, -102, 140, -102, 12, t, 7);
    pot(c, -170, 0, 1, 0, t); pot(c, 170, 0, 1, 2, t);
  }

  function giftBox(c, x, y, w, h, col, rib) {
    rr(c, x - w / 2, y - h, w, h, 3); fs(c, col, OUT, 2);
    c.fillStyle = rib; c.fillRect(x - 4, y - h, 8, h);
    rr(c, x - w / 2 - 3, y - h - 2, w + 6, 11, 3); fs(c, col, OUT, 1.8);
    c.fillStyle = rib; c.fillRect(x - 4, y - h - 1, 8, 9);
    ell(c, x - 9, y - h - 7, 10, 6, 0.4); fs(c, rib, OUT, 1.5);
    ell(c, x + 9, y - h - 7, 10, 6, -0.4); fs(c, rib, OUT, 1.5);
    circle(c, x, y - h - 4, 4); fs(c, rib, OUT, 1.4);
  }
  function artGift(c, t, st) {
    shadow(c, 0, 0, 165);
    rr(c, -140, -122, 280, 12, 4); fs(c, '#8f6440', OUT, 2);
    c.beginPath(); c.moveTo(-134, -112); c.lineTo(134, -112); c.lineTo(141, -14);
    for (let x = 141; x > -140; x -= 17.6) c.quadraticCurveTo(x - 8.8, -2, x - 17.6, -14);
    c.closePath(); fs(c, '#b5c69a', OUT, 2);
    line(c, -136, -96, 136, -96, '#d6ae5c', 3);
    for (let x = -112; x <= 112; x += 28) flower5(c, x, -64, 6, '#f6ead0', '#d6ae5c', x);
    // kotak amplop berbentuk rumah kecil
    const lift = Math.max(0, st.pulse) * 14;
    c.save(); c.translate(4, -122);
    rr(c, -50, -94, 100, 94, 5); fs(c, '#c4925a', OUT, 2.4);
    rr(c, -40, -82, 80, 72, 3); fs(c, '#e4c07b', '#9b6c3e', 1.6);
    c.strokeStyle = 'rgba(155,108,62,.45)'; c.lineWidth = 1.2; c.beginPath();
    for (let i = -32; i <= 32; i += 16) { c.moveTo(i, -82); c.lineTo(i + 8, -10); c.moveTo(i + 8, -82); c.lineTo(i, -10); }
    c.stroke();
    heartPath(c, 0, -38, 14); fs(c, '#c2665a', OUT, 1.6);
    rr(c, -24, -76, 48, 7, 3); fs(c, '#4f3420');
    c.save(); c.translate(0, -lift);
    c.beginPath(); c.moveTo(-66, -90); c.lineTo(0, -144); c.lineTo(66, -90); c.lineTo(58, -84); c.lineTo(-58, -84); c.closePath(); fs(c, '#7d4c33', OUT, 2.4);
    line(c, -40, -98, 0, -130, 'rgba(255,220,170,.35)', 2);
    diamond(c, 0, -148, 8, '#e4c07b');
    c.restore();
    c.restore();
    if (st.pulse > 0) glow(4, -200, 120 * st.pulse, 'warm', st.pulse);
    giftBox(c, -96, -122, 58, 46, '#f0d6cc', '#c26a5e');
    giftBox(c, -93, -170, 42, 38, '#d8e3c9', '#d6ae5c');
    for (let i = 0; i < 3; i++) {
      c.save(); c.translate(92 + i * 9, -122); c.rotate(-0.28 + i * 0.24);
      rr(c, -23, -32, 46, 32, 2); fs(c, i === 1 ? '#fbeed6' : '#fffaf0', OUT, 1.6);
      c.beginPath(); c.moveTo(-23, -32); c.lineTo(0, -14); c.lineTo(23, -32); c.strokeStyle = OUT; c.lineWidth = 1.2; c.stroke();
      circle(c, 0, -14, 4.5); c.fillStyle = '#b8564a'; c.fill();
      c.restore();
    }
  }

  const WISH_CARDS = [[-128, -214], [-92, -236], [-54, -206], [-14, -246], [26, -214], [62, -238], [100, -210], [136, -226], [-30, -190], [86, -190]];
  const WISH_COLORS = ['#fff6dc', '#f6d5d0', '#e6efd8', '#fde7b5'];
  function artWishes(c, t, st, o) {
    shadow(c, 0, 0, 170);
    const sh = o.shake || 0;
    c.save(); c.rotate(REDUCED ? 0 : Math.sin(t * 0.7) * 0.008 + sh * Math.sin(t * 26) * 0.03);
    c.beginPath(); c.moveTo(-30, 0); c.bezierCurveTo(-18, -60, -32, -120, -12, -172); c.lineTo(12, -172); c.bezierCurveTo(28, -120, 18, -60, 30, 0); c.closePath(); fs(c, '#8a6448', OUT, 2.4);
    line(c, -8, -20, -4, -150, 'rgba(255,230,200,.25)', 3);
    [[-30, 0, -52, 6], [30, 0, 54, 7]].forEach(([a, b, x2, y2]) => { c.beginPath(); c.moveTo(a, b - 6); c.quadraticCurveTo((a + x2) / 2, b - 4, x2, y2); c.lineTo(a, b); c.closePath(); fs(c, '#8a6448', OUT, 2); });
    for (let pass = 0; pass < 2; pass++) {
      c.strokeStyle = pass ? '#8a6448' : OUT;
      [[0, -160, -112, -232, 12], [0, -160, 100, -240, 12], [0, -168, -36, -276, 9], [0, -168, 44, -282, 9]].forEach(([x1, y1, x2, y2, w]) => {
        c.lineWidth = w + (pass ? 0 : 4); c.beginPath(); c.moveTo(x1, y1); c.quadraticCurveTo((x1 + x2) / 2, y1 - 30, x2, y2); c.stroke();
      });
    }
    const blobs = [[-128, -258, 52], [-66, -298, 62], [8, -318, 66], [80, -292, 60], [134, -250, 50], [-22, -258, 56], [60, -250, 52]];
    blobs.forEach(([x, y, r]) => { circle(c, x, y, r + 3); c.fillStyle = OUT; c.fill(); });
    blobs.forEach(([x, y, r]) => { circle(c, x, y, r); c.fillStyle = '#76a160'; c.fill(); });
    blobs.forEach(([x, y, r]) => { circle(c, x - r * 0.22, y - r * 0.3, r * 0.6); c.fillStyle = '#8fbb75'; c.fill(); });
    for (let i = 0; i < 26; i++) {
      const fx = (hash(i * 1.3) - 0.5) * 290, fy = -224 - hash(i * 2.7) * 120;
      flower5(c, fx, fy, 6, i % 3 ? '#f6c3cc' : '#fffaf0', '#e9b44c', i);
    }
    for (let i = 0; i < 12; i++) {
      const bx = (hash(i * 4.1) - 0.5) * 270, by = -232 - hash(i * 5.3) * 100;
      circle(c, bx, by, 3.2); c.fillStyle = S.night > 0.15 ? '#fff4c8' : '#f6efd8'; c.fill();
      glow(bx, by, 30, 'warm', 0.85);
    }
    WISH_CARDS.forEach(([x, y], i) => {
      const len = 20 + (i % 3) * 8;
      const a = (REDUCED ? 0 : Math.sin(t * 1.8 + i * 1.1) * 0.12) + (st.wind + sh) * Math.sin(t * 11 + i) * 0.35;
      c.save(); c.translate(x, y); c.rotate(a);
      line(c, 0, 0, 0, len, '#8b6a48', 1.2);
      rr(c, -10, len, 20, 27, 3); fs(c, WISH_COLORS[i % 4], OUT, 1.5);
      circle(c, 0, len + 4, 1.8); c.fillStyle = OUT; c.fill();
      line(c, -5, len + 12, 5, len + 12, 'rgba(90,61,41,.45)', 1);
      line(c, -5, len + 17, 3, len + 17, 'rgba(90,61,41,.45)', 1);
      if (i % 3 === 0) { heartPath(c, 0, len + 22, 3); c.fillStyle = '#c2665a'; c.fill(); }
      c.restore();
    });
    c.restore();
    // kotak doa & bangku kecil
    rr(c, 52, -44, 64, 44, 4); fs(c, '#c4925a', OUT, 2);
    rr(c, 60, -36, 48, 28, 3); fs(c, '#e4c07b', '#9b6c3e', 1.2);
    rr(c, 70, -50, 28, 7, 3); fs(c, '#7d4c33', OUT, 1.4);
    c.fillStyle = '#6b4a33'; c.font = 'italic 700 13px ' + SERIF; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('doa', 84, -22);
    flowerClump(c, -80, 0, 0.75, ['#f3a6b8', '#fffaf0'], 21);
  }

  function artCouple(c, t, st) {
    A.pelaminanBack(c);
    // pengantin duduk (sprite idle)
    if (coupleImage && (!FACES || FACES.coupleReady())) {
      const sc = COUPLE_SC, fw = 768, fh = 512;
      let frame = 0;
      const cycle = (S.t * 1000) % 4540;
      if (st.blink > 0) frame = 2;
      else frame = cycle < 2200 ? 0 : cycle < 2320 ? 1 : cycle < 2440 ? 2 : 3;
      const bob = REDUCED ? 0 : Math.sin(S.t * 1.6) * 1.2;
      const k = coupleImage.naturalWidth / (fw * 2);
      c.drawImage(coupleImage, (frame % 2) * fw * k, Math.floor(frame / 2) * fh * k, fw * k, fh * k, -fw * sc / 2, -46 - 465 * sc + bob, fw * sc, fh * sc);
      if (FACES) FACES.onCouple(c, -fw * sc / 2, -46 - 465 * sc + bob, fw * sc, fh * sc);
      if (S.mode === 'cutscene' && S.speaker) {
        const sx = (S.speaker === 'both' ? 0 : S.speaker === 'groom' ? -0.17 : 0.17) * fw * sc;
        const hy = -46 - 465 * sc + fh * sc * 0.32;
        const pulse = 0.75 + Math.sin(S.t * 5) * 0.12;
        glow(sx, hy + 30, 150, 'warm', 0.32 * pulse);
      }
    }
    A.pelaminanFront(c, t);
  }
  function artCarpet(c) {
    c.beginPath(); c.moveTo(-82, 0); c.lineTo(82, 0); c.lineTo(112, 74); c.lineTo(-112, 74); c.closePath(); fs(c, '#a8453f', OUT, 2);
    c.beginPath(); c.moveTo(-70, 0); c.lineTo(-96, 74); c.moveTo(70, 0); c.lineTo(96, 74); c.strokeStyle = '#e0bd73'; c.lineWidth = 3; c.stroke();
    for (let i = 0; i < 6; i++) { const y = 8 + i * 12; flower5(c, (i % 2 ? -1 : 1) * 14, y, 4.5, 'rgba(255,240,220,.85)', '#e0bd73', i); }
  }

  function artGate(c, t) {
    shadow(c, 0, 0, 200);
    [-1, 1].forEach(side => {
      const x = side * 150;
      rr(c, x - 28, -270, 56, 270, 4); fs(c, '#d9b48c', OUT, 2.4);
      c.save(); rr(c, x - 28, -270, 56, 270, 4); c.clip();
      c.strokeStyle = 'rgba(160,112,80,.5)'; c.lineWidth = 1.4; c.beginPath();
      for (let y = -262, r = 0; y < 0; y += 16, r++) { c.moveTo(x - 28, y); c.lineTo(x + 28, y); for (let bx = x - 28 + (r % 2) * 14; bx < x + 28; bx += 28) { c.moveTo(bx, y); c.lineTo(bx, y + 16); } }
      c.stroke(); c.restore();
      rr(c, x - 36, -24, 72, 24, 4); fs(c, '#efe0c4', OUT, 2);
      rr(c, x - 36, -288, 72, 20, 4); fs(c, '#efe0c4', OUT, 2);
      c.beginPath(); c.moveTo(x - 22, -288); c.quadraticCurveTo(x, -340, x + 22, -288); c.closePath(); fs(c, '#e2c27c', OUT, 2);
      flower5(c, x, -306, 7, '#fffaf0', '#f2c94c', 0);
    });
    rr(c, -184, -300, 368, 24, 5); fs(c, '#8c5a36', OUT, 2.6);
    roofSunda(c, 0, -306, 0.92);
    line(c, -84, -276, -84, -258, OUT, 2); line(c, 84, -276, 84, -258, OUT, 2);
    rr(c, -118, -260, 236, 54, 10); fs(c, '#f8eedb', OUT, 2.4);
    rr(c, -110, -252, 220, 38, 7); c.strokeStyle = '#d6ae5c'; c.lineWidth = 1.6; c.stroke();
    c.fillStyle = '#6b4a33'; c.font = 'italic 700 26px ' + SERIF; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText('Wilujeng Sumping', 0, -232);
    garland(c, -178, -276, -92, -276, 6, t, 3);
    garland(c, 92, -276, 178, -276, 6, t, 3);
  }

  const ART = {
    rsvp: { draw: artRsvp, top: -386, half: 200, sign: -398 },
    gallery: { draw: artGallery, top: -300, half: 180, sign: -312 },
    event: { draw: artEvent, top: -350, half: 190, sign: -362 },
    gift: { draw: artGift, top: -290, half: 170, sign: -300 },
    wishes: { draw: artWishes, top: -380, half: 190, sign: -392 },
    couple: { draw: artCouple, top: -470, half: 360, sign: -446 }
  };

  /* =========================================================
     Lapisan latar
     ========================================================= */
  function setT(c, par) { c.setTransform(S.k, 0, 0, S.k, -S.cam * par * S.k, S.offY * S.dpr); }
  function topY() { return -S.offY / S.s; }

  function drawSky(c) {
    const tod = S.tod, w = C.main.width, h = C.main.height, dpr = S.dpr;
    const horizon = (S.offY + 470 * S.s) * dpr;
    const g = c.createLinearGradient(0, 0, 0, horizon);
    g.addColorStop(0, SKY_TOP(tod)); g.addColorStop(0.62, SKY_MID(tod)); g.addColorStop(1, SKY_LOW(tod));
    c.fillStyle = g; c.fillRect(0, 0, w, h);
    const night = S.night;
    if (night > 0.01) {
      c.fillStyle = '#fffbe8';
      STARS.forEach(st => {
        const a = night * (0.45 + 0.55 * Math.sin(S.t * st.sp + st.ph));
        if (a <= 0.02) return;
        c.globalAlpha = a; circle(c, st.x * w, st.y * horizon, st.r * dpr); c.fill();
      });
      c.globalAlpha = 1;
      const mx = w * 0.2, my = S.offY * dpr + 110 * S.k;
      const mg = c.createRadialGradient(mx, my, 0, mx, my, 120 * S.k);
      mg.addColorStop(0, 'rgba(255,245,215,' + 0.35 * night + ')'); mg.addColorStop(1, 'rgba(255,245,215,0)');
      c.fillStyle = mg; c.fillRect(mx - 120 * S.k, my - 120 * S.k, 240 * S.k, 240 * S.k);
      const moon = moonSprite(), mr = 30 * S.k;
      c.globalAlpha = night; c.drawImage(moon, mx - mr, my - mr, mr * 2, mr * 2);
      c.globalAlpha = 1;
    }
    const sunT = smooth(tod / 0.92);
    if (sunT < 1) {
      const sx = w * 0.74, sy = lerp(S.offY * dpr + 130 * S.k, horizon + 60 * S.k, sunT);
      const sr = 44 * S.k;
      const sg = c.createRadialGradient(sx, sy, sr * 0.5, sx, sy, sr * 5);
      sg.addColorStop(0, 'rgba(255,236,190,.55)'); sg.addColorStop(1, 'rgba(255,236,190,0)');
      c.fillStyle = sg; c.fillRect(sx - sr * 5, sy - sr * 5, sr * 10, sr * 10);
      circle(c, sx, sy, sr); c.fillStyle = SUN((sunT - 0.5) * 2); c.fill();
    }
  }
  function drawClouds(c) {
    c.setTransform(S.k, 0, 0, S.k, 0, S.offY * S.dpr);
    const span = Math.max(3000, S.viewW + 800);
    c.fillStyle = CLOUD(S.tod);
    c.globalAlpha = 0.85;
    CLOUDS.forEach(cl => {
      let x = ((cl.x - S.cam * 0.06 + S.t * 7) % span + span) % span - 300;
      if (x > S.viewW + 300) return;
      const y = cl.y;
      c.beginPath();
      cl.puffs.forEach(([dx, dy, r]) => { c.moveTo(x + dx * cl.s + r * cl.s, y + dy * cl.s); c.arc(x + dx * cl.s, y + dy * cl.s, r * cl.s, 0, TAU); });
      c.rect(x - 80 * cl.s, y - 6 * cl.s, 160 * cl.s, 22 * cl.s);
      c.fill();
    });
    c.globalAlpha = 1;
  }
  function drawBirds(c) {
    if (S.night > 0.6 || !BIRDS.list.length) return;
    c.setTransform(S.k, 0, 0, S.k, 0, S.offY * S.dpr);
    c.strokeStyle = 'rgba(70,60,70,.55)'; c.lineWidth = 2; c.lineCap = 'round';
    BIRDS.list.forEach(b => {
      const f = Math.sin(S.t * 9 + b.ph) * 6;
      c.beginPath(); c.moveTo(b.x - 10, b.y - f); c.quadraticCurveTo(b.x - 4, b.y - 4, b.x, b.y); c.quadraticCurveTo(b.x + 4, b.y - 4, b.x + 10, b.y - f); c.stroke();
    });
  }
  function drawMountains(c) {
    [{ par: 0.06, base: 500, col: MTN_FAR, seed: 11, gap: 520, h0: 150, h1: 250 }, { par: 0.13, base: 515, col: MTN_NEAR, seed: 29, gap: 420, h0: 80, h1: 170 }].forEach(r => {
      setT(c, r.par);
      const x0 = S.cam * r.par - 500, x1 = x0 + S.viewW + 1000;
      c.beginPath();
      c.rect(x0, r.base - 1, x1 - x0, 400);
      for (let i = Math.floor(x0 / r.gap); i <= Math.ceil(x1 / r.gap); i++) {
        const x = i * r.gap + hash(i + r.seed) * r.gap * 0.5;
        const h = lerp(r.h0, r.h1, hash(i * 3 + r.seed));
        volcano(c, x, r.base, h * 3.3, h);
      }
      c.fillStyle = r.col(S.tod); c.fill();
    });
    c.setTransform(1, 0, 0, 1, 0, 0);
    const y0 = (S.offY + 440 * S.s) * S.dpr, y1 = (S.offY + 540 * S.s) * S.dpr;
    const mg = c.createLinearGradient(0, y0, 0, y1);
    const low = SKY_LOW(S.tod).replace('rgb', 'rgba').replace(')', ',');
    mg.addColorStop(0, low + '0)'); mg.addColorStop(1, low + '.75)');
    c.fillStyle = mg; c.fillRect(0, y0, C.main.width, y1 - y0);
  }

  // Lapisan statis (badan bukit, deret pohon, tanah) di-cache sebagai tile 512 px perangkat: per frame cukup
  // drawImage 2–3 tile. Hanya tile baru yang digambar (satu tile di depan disiapkan lebih awal) dan tile jauh
  // dibuang, jadi berjalan tidak memicu frame berat. Bagian yang bergerak (palem, pohon belakang, rumput depan)
  // tetap digambar langsung. Saat cutscene (zoom berubah tiap frame) tanpa cache.
  const TILE_PX = 512;
  const STRIPS = {};
  function bandPx(y0, y1) {
    const top = Math.max(0, Math.floor((S.offY + y0 * S.s) * S.dpr));
    return [top, Math.max(0, Math.min(C.land.height, Math.ceil((S.offY + y1 * S.s) * S.dpr)) - top)];
  }
  function tileCanvas(st, i, draw) {
    const cv = document.createElement('canvas'), tw = TILE_PX / S.k;
    cv.width = TILE_PX; cv.height = st.h;
    const x = cv.getContext('2d');
    x.setTransform(S.k, 0, 0, S.k, -i * tw * S.k, S.offY * S.dpr - st.top);
    x.lineJoin = 'round'; x.lineCap = 'round';
    draw(x, i * tw - 120, (i + 1) * tw + 120); // sedikit melebar: bentuk di tepi tile terpotong oleh kanvasnya sendiri
    P.strips++;
    return cv;
  }
  function strip(c, key, par, y0, y1, draw) {
    if (S.mode === 'cutscene') return false;
    const st = STRIPS[key] || (STRIPS[key] = { tiles: new Map(), k: 0, top: -1, h: 0 });
    const [top, h] = bandPx(y0, y1);
    if (!h) return true;
    if (st.k !== S.k || st.top !== top || st.h !== h) { st.tiles.clear(); st.k = S.k; st.top = top; st.h = h; }
    const tw = TILE_PX / S.k, v0 = S.cam * par, i0 = Math.floor(v0 / tw), i1 = Math.floor((v0 + S.viewW) / tw);
    c.setTransform(1, 0, 0, 1, 0, 0);
    for (let i = i0; i <= i1; i++) {
      let cv = st.tiles.get(i);
      if (!cv) { cv = tileCanvas(st, i, draw); st.tiles.set(i, cv); }
      c.drawImage(cv, Math.round((i * tw - v0) * S.k), top);
    }
    // Siapkan satu tile tetangga per frame (bergantian kanan/kiri), buang yang jauh.
    const next = S.frame % 2 ? i1 + 1 : i0 - 1;
    if (next >= 0 && !st.tiles.has(next)) st.tiles.set(next, tileCanvas(st, next, draw));
    if (st.tiles.size > i1 - i0 + 5) st.tiles.forEach((_, i) => { if (i < i0 - 2 || i > i1 + 2) st.tiles.delete(i); });
    setT(c, par);
    return true;
  }
  function drawHills(c) {
    setT(c, 0.28);
    const x0 = S.cam * 0.28 - 60, x1 = x0 + S.viewW + 120;
    if (!strip(c, 'hills', 0.28, 410, HAZE_Y1 + 8, (x, a, b) => A.hills(x, a, b, 0, 'body'))) A.hills(c, x0, x1, S.t, 'body');
    A.hills(c, x0, x1, S.t, 'deco');
  }
  function drawTreeline(c) {
    setT(c, 0.45);
    const x0 = S.cam * 0.45 - 80, x1 = x0 + S.viewW + 160;
    if (!strip(c, 'treeline', 0.45, 440, HAZE_Y1 + 8, (x, a, b) => A.treeline(x, a, b))) A.treeline(c, x0, x1);
  }
  function drawBackTrees(c) {
    setT(c, 0.7);
    const x0 = S.cam * 0.7 - 250, x1 = x0 + S.viewW + 500;
    const types = ['bamboo', 'round', 'kamboja', 'banana'];
    for (let i = Math.floor(x0 / 210); i <= Math.ceil(x1 / 210); i++) {
      if (hash(i * 2.1) < 0.22) continue;
      const o = BACK_CACHE[i] || (BACK_CACHE[i] = { type: types[Math.floor(hash(i * 1.3) * 4)], seed: hash(i) * 10, shake: 0, back: true, x: i * 210 + hash(i * 4.4) * 100, s: 0.6 + hash(i * 5.1) * 0.14 });
      drawTreeCached(c, o, o.x, 560, o.s);
    }
  }
  const BACK_CACHE = {};
  // Pohon tanpa animasi internal (kamboja, bulat, semak) disimpan sebagai sprite per pohon pada skala saat ini;
  // goyangan seluruh pohon tetap diterapkan sebagai rotasi di pangkal, persis seperti drawTree. Pisang & bambu
  // (daun/batang bergerak sendiri) tetap digambar langsung. Sprite yang lama tak terlihat dibuang (hemat RAM).
  const SPRITE_BOX = { kamboja: [150, 250, 20], round: [135, 295, 20], bush: [75, 80, 15] };
  // Pisang & bambu: sprite hanya di tingkat Balanced/Performance (gerak daun dibekukan, goyangan pohon tetap).
  const LIVE_BOX = { banana: [160, 300, 20], bamboo: [160, 440, 20] };
  const treeSprites = new Map();
  function drawTreeCached(c, o, x, y, s) {
    const box = SPRITE_BOX[o.type] || (S.tier > 0 && LIVE_BOX[o.type]);
    if (!box || S.mode === 'cutscene') { drawTree(c, o, x, y, s, S.t); return; }
    const k = s * S.k;
    let sp = treeSprites.get(o);
    if (!sp || sp.k !== k) {
      const cv = sp ? sp.cv : document.createElement('canvas');
      cv.width = Math.ceil(box[0] * 2 * k); cv.height = Math.ceil((box[1] + box[2]) * k);
      const g = cv.getContext('2d');
      g.setTransform(k, 0, 0, k, box[0] * k, box[1] * k);
      g.lineJoin = 'round'; g.lineCap = 'round';
      drawTree(g, Object.assign({}, o, { shake: 0 }), 0, 0, 1, -o.seed / 0.8); // t dipilih agar goyangan = 0 (bentuknya tak bergantung t)
      sp = { cv, k, used: 0 };
      treeSprites.set(o, sp);
      P.strips++;
    }
    sp.used = S.frame;
    const sway = REDUCED ? 0 : Math.sin(S.t * 0.8 + o.seed) * 0.012 + o.shake * Math.sin(S.t * 28) * 0.05;
    c.save(); c.translate(x, y); c.rotate(sway);
    c.drawImage(sp.cv, -box[0] * s, -box[1] * s, sp.cv.width * s / k, sp.cv.height * s / k);
    c.restore();
    if (S.frame % 240 === 0) treeSprites.forEach((v, key) => { if (S.frame - v.used > 240) treeSprites.delete(key); });
  }
  // Kabut hanya mengenai lapisan jauh (pohon tertinggi ±y 250, tanah buram mulai y 532 menutup sisanya):
  // isi pita itu saja, bukan seluruh kanvas. Hasil pikselnya sama.
  const HAZE_Y0 = 200, HAZE_Y1 = GY - 66;
  function haze(c, a) {
    const [top, h] = bandPx(HAZE_Y0, HAZE_Y1);
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.globalCompositeOperation = 'source-atop';
    c.globalAlpha = a; c.fillStyle = SKY_LOW(S.tod); c.fillRect(0, top, C.land.width, h);
    c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
  }

  function drawGround(c) {
    setT(c, 1);
    const x0 = S.cam - 30, x1 = S.cam + S.viewW + 30;
    if (!strip(c, 'ground', 1, GY - 90, H + 520, (x, a, b) => A.ground(x, a, b))) A.ground(c, x0, x1);
  }
  function drawFences(c) {
    const x0 = S.cam - 40, x1 = S.cam + S.viewW + 40;
    const y = GY - 62;
    FENCES.forEach(([a, b]) => {
      if (b < x0 || a > x1) return;
      const s = Math.max(a, x0 - 40), e = Math.min(b, x1 + 40);
      rr(c, s, y - 40, e - s, 6, 3); fs(c, '#c8a76c', OUT, 1.6);
      rr(c, s, y - 22, e - s, 6, 3); fs(c, '#c8a76c', OUT, 1.6);
      for (let x = Math.ceil(s / 34) * 34; x < e; x += 34) {
        rr(c, x - 3.5, y - 50, 7, 50, 3); fs(c, '#d5b47a', OUT, 1.6);
      }
    });
  }
  function drawPoles(c) {
    const x0 = S.cam - 500, x1 = S.cam + S.viewW + 500;
    for (let i = 0; i < POLES.length - 1; i++) {
      const a = POLES[i], b = POLES[i + 1];
      if (b - a < 620 && b > x0 && a < x1 && !(a < GATE_X && b > GATE_X)) drawLights(c, a, b, S.t);
    }
    POLES.forEach((x, i) => { if (x > x0 && x < x1) drawPenjor(c, x, S.t, i * 1.7); });
  }
  function drawMainTrees(c) {
    const x0 = S.cam - 300, x1 = S.cam + S.viewW + 300;
    TREES.forEach(o => { if (o.x > x0 && o.x < x1 && o.type !== 'bush') drawTreeCached(c, o, o.x, treeBase(o), o.s); });
    TREES.forEach(o => { if (o.x > x0 && o.x < x1 && o.type === 'bush') drawTreeCached(c, o, o.x, treeBase(o), o.s); });
    LAMPS.forEach(x => { if (x > x0 && x < x1) drawLamp(c, x, S.t); });
  }
  function drawStations(c) {
    const x0 = S.cam - 450, x1 = S.cam + S.viewW + 450;
    STATIONS.forEach(st => {
      if (st.x < x0 || st.x > x1) return;
      const art = ART[st.id];
      if (!art) return;
      if (st.hover > 0.01 || st.id === S.nearId) {
        const a = Math.max(st.hover, st.id === S.nearId ? 0.75 : 0);
        c.save(); c.translate(st.x, BASE - 140);
        const g = c.createRadialGradient(0, 0, 10, 0, 0, art.half * 1.1);
        g.addColorStop(0, 'rgba(255,246,206,' + 0.55 * a + ')'); g.addColorStop(1, 'rgba(255,246,206,0)');
        c.fillStyle = g; c.fillRect(-art.half * 1.2, -art.half * 1.2, art.half * 2.4, art.half * 2.4);
        c.restore();
      }
      G.ox = st.x; G.oy = BASE;
      c.save(); c.translate(st.x, BASE);
      art.draw(c, S.t, st, st);
      c.restore();
      if (st.id === 'couple') { c.save(); c.translate(st.x, BASE); artCarpet(c); c.restore(); }
    });
    G.ox = 0; G.oy = 0;
    if (GATE_X > x0 && GATE_X < x1) { G.ox = GATE_X; G.oy = BASE + 6; c.save(); c.translate(GATE_X, BASE + 6); artGate(c, S.t); c.restore(); G.ox = 0; G.oy = 0; }
  }

  /* ---------- Karakter ---------- */
  // Pengantin berjalan (layar judul): badan asli + wajah foto (js/engine/wajah.js). Selama wajah dimuat tokoh
  // belum digambar (tidak pernah tanpa kepala); bila semua wajahnya gagal, sprite asli dipakai.
  const FACES = window.WeddingFaces || null;
  const COUPLE_WHO = { groom: 'yadul', bride: 'rahma' };
  function drawSprite(c, key, img, frame, x, footY, sc, facing, squash) {
    const who = COUPLE_WHO[key];
    if (who && FACES) {
      if (FACES.failed(who)) key = loadSheet(key + 'Orig') ? key + 'Orig' : key;
      else if (!FACES.image(who, FACES.couple[who])) return;
    }
    const sheet = sheets[key];
    if (!sheet || !sheet.ready) return;
    const m = sheet.meta, fw = m.frameWidth, fh = m.frameHeight;
    const f = m.frames[frame] || {};
    c.save(); c.translate(x, footY);
    if (facing < 0) c.scale(-1, 1);
    c.scale(sc / (squash || 1), sc * (squash || 1));
    // Gambar boleh diperkecil (hemat unduhan); potong frame menurut ukuran aslinya.
    const src = img || sheet.img, k = (src.naturalWidth || src.width) / (m.columns * fw);
    c.drawImage(src, (frame % m.columns) * fw * k, Math.floor(frame / m.columns) * fh * k, fw * k, fh * k, -fw / 2 + (f.offsetX || 0), -(m.footY || 500) + (f.offsetY || 0), fw, fh);
    if (who && FACES && !key.endsWith('Orig')) FACES.onSprite(c, key, frame, m, facing, who, FACES.couple[who], REDUCED ? 0 : Math.sin(S.t * 3 + frame) * 0.025);
    c.restore();
  }
  function walkFrame(key, moving, time) {
    const sheet = sheets[key];
    if (!sheet) return 0;
    return moving ? Math.floor(time * (sheet.meta.fps || 8)) % sheet.meta.frameCount : (sheet.meta.idleFrame || 0);
  }
  function drawCharacters(c) {
    const list = [];
    const x0 = S.cam - 200, x1 = S.cam + S.viewW + 200;
    NPCS.forEach(n => {
      if (n.x < x0 || n.x > x1) return;
      list.push({ y: GY - 18, x: n.x, draw: () => {
        shadow(c, n.x, GY - 16, 29);
        drawSprite(c, n.sheet, n.img, walkFrame(n.sheet, n.moving, n.walk), n.x, GY - 18, CHAR_SC * 0.93 * n.scale, n.facing, 1);
      } });
    });
    if (S.mode === 'attract' || (S.mode === 'idle')) {
      const x = S.att.x, moving = !REDUCED;
      list.push({ y: GY - 8, x: x + 52, draw: () => { shadow(c, x + 52, GY - 6, 30); drawSprite(c, 'bride', null, walkFrame('bride', moving, S.t), x + 52, GY - 8, CHAR_SC, 1, 1); } });
      list.push({ y: GY, x, draw: () => { shadow(c, x, GY + 2, 32); drawSprite(c, 'groom', null, walkFrame('groom', moving, S.t + 0.06), x, GY, CHAR_SC, 1, 1); } });
    } else if (S.mode === 'play') {
      const p = S.p;
      list.push({ y: GY, x: p.x, draw: () => {
        const air = clamp(-p.y / 100, 0, 1);
        shadow(c, p.x, GY + 2, 32 * (1 - air * 0.4));
        const breathe = p.moving || p.y < 0 ? 1 : 1 + Math.sin(S.t * 2.4) * 0.008;
        const squash = p.land > 0 ? 1 - p.land * 0.08 : breathe * (1 - 0.06 * salamBow());
        drawSprite(c, S.avatar, null, walkFrame(S.avatar, p.moving, p.walk), p.x, GY + p.y, CHAR_SC, p.facing, squash);
      } });
    }
    list.sort((a, b) => a.y - b.y).forEach(item => item.draw());
  }
  function drawFront(c) {
    const x0 = S.cam - 120, x1 = S.cam + S.viewW + 120;
    POTS.forEach(o => { if (o.x > x0 && o.x < x1) pot(c, o.x, GY + 96, o.s * 0.78, o.v, S.t); });
  }
  function drawForeground(c) {
    const par = 1.3;
    setT(c, par);
    const x0 = S.cam * par - 80, x1 = x0 + S.viewW + 160;
    // Tingkat Performance: rumput depan sebagai strip diam (tanpa goyangan), bentuk & warna sama.
    if (S.tier >= 2 && strip(c, 'grass', par, H - 100, H + 60, (x, a, b) => A.grassFront(x, a, b, 0))) return;
    A.grassFront(c, x0, x1, S.t);
  }

  /* ---------- Partikel & cahaya ---------- */
  function emit(o) { if (particles.length < 460) particles.push(Object.assign({ life: 0, rot: 0, vr: 0, ph: Math.random() * TAU, vx: 0, vy: 0 }, o)); }
  function burstPetals(x, y, n, colors) {
    for (let i = 0; i < n; i++) emit({ kind: 'petal', x: x + (Math.random() - 0.5) * 120, y: y + (Math.random() - 0.5) * 80, vx: (Math.random() - 0.5) * 120, vy: -30 - Math.random() * 60, max: 6 + Math.random() * 3, size: 4 + Math.random() * 3, col: pick(colors), vr: (Math.random() - 0.5) * 6, floor: GY - 30 + Math.random() * 70 });
  }
  function hearts(x, y, n) {
    for (let i = 0; i < n; i++) emit({ kind: 'heart', x: x + (Math.random() - 0.5) * 60, y: y + (Math.random() - 0.5) * 20, vy: -40 - Math.random() * 40, max: 1.8 + Math.random(), size: 7 + Math.random() * 6, col: pick(['#e47a8a', '#f2a0b0', '#d9566b']) });
  }
  function firework(x) {
    emit({ kind: 'rocket', x, y: GY - 120, vy: -520 - Math.random() * 120, max: 0.75 + Math.random() * 0.3, col: pick(['#ffd77a', '#ffb3c1', '#fff4d6', '#c9f0ff']) });
  }
  function updateParticles(dt) {
    if (!REDUCED || Math.random() < 0.2) {
      const rate = (REDUCED ? 1 : 5) * dt * S.fx; // S.fx: kepadatan partikel per tingkat kualitas (1 = High)
      if (Math.random() < rate) {
        const y = topY() - 20;
        emit({ kind: 'petal', x: S.cam + Math.random() * (S.viewW + 300) - 100, y, vx: -10 - Math.random() * 20, vy: 26 + Math.random() * 30, max: 30, size: 3.5 + Math.random() * 3, col: pick(['#fffaf0', '#fff1d0', '#f6c3cc']), vr: (Math.random() - 0.5) * 4, floor: GY - 40 + Math.random() * 90 });
      }
    }
    for (let i = particles.length - 1; i >= 0; i--) {
      const q = particles[i];
      q.life += dt;
      if (q.life > q.max || q.x < S.cam - 600 || q.x > S.cam + S.viewW + 600) { particles.splice(i, 1); continue; }
      switch (q.kind) {
        case 'petal':
          if (q.landed) break;
          q.vy = Math.min(q.vy + 40 * dt, 60);
          q.vx += Math.sin(S.t * 1.4 + q.ph) * 24 * dt;
          q.x += (q.vx + S.wind * 30) * dt; q.y += q.vy * dt; q.rot += q.vr * dt;
          if (q.y >= q.floor) { q.y = q.floor; q.landed = true; q.max = q.life + 3; }
          break;
        case 'dust':
          q.x += q.vx * dt; q.y += q.vy * dt; q.vx *= 0.92; q.vy *= 0.9; q.size += 14 * dt;
          break;
        case 'heart':
          q.y += q.vy * dt; q.x += Math.sin(q.life * 4 + q.ph) * 26 * dt;
          break;
        case 'leaf':
          q.vy += 160 * dt; q.vx *= 0.99; q.x += q.vx * dt; q.y += q.vy * dt; q.rot += q.vr * dt;
          if (q.y > q.floor) particles.splice(i, 1);
          break;
        case 'spark':
          q.vx *= 1 - 1.5 * dt; q.vy = q.vy * (1 - 1.5 * dt) + 70 * dt; q.x += q.vx * dt; q.y += q.vy * dt;
          break;
        case 'rocket':
          q.y += q.vy * dt; q.vy *= 1 - 0.8 * dt;
          if (q.life + dt > q.max) {
            const n = Math.round((REDUCED ? 16 : 46) * Math.max(0.5, S.fx));
            for (let j = 0; j < n; j++) {
              const a = j / n * TAU, sp = 150 + Math.random() * 90;
              emit({ kind: 'spark', x: q.x, y: q.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, max: 1.3 + Math.random() * 0.6, col: q.col, size: 2.6 });
            }
          }
          break;
        case 'ripple':
          break;
        default:
      }
    }
  }
  function drawParticles(c, lighter) {
    setT(c, 1);
    particles.forEach(q => {
      const fadeOut = clamp((q.max - q.life) / 0.8, 0, 1);
      if (lighter !== (q.kind === 'spark' || q.kind === 'rocket')) return;
      switch (q.kind) {
        case 'petal':
          c.globalAlpha = fadeOut * (1 - S.night * 0.35);
          ell(c, q.x, q.y, q.size, q.size * (0.25 + 0.4 * Math.abs(Math.cos(q.rot))), q.rot); c.fillStyle = q.col; c.fill();
          break;
        case 'leaf':
          c.globalAlpha = 1;
          ell(c, q.x, q.y, q.size, q.size * 0.4, q.rot); c.fillStyle = q.col; c.fill();
          break;
        case 'dust':
          c.globalAlpha = 0.45 * fadeOut; circle(c, q.x, q.y, q.size); c.fillStyle = '#e8d6b4'; c.fill();
          break;
        case 'heart':
          c.globalAlpha = fadeOut; heartPath(c, q.x, q.y, q.size); c.fillStyle = q.col; c.fill();
          break;
        case 'ripple': {
          const u = q.life / q.max;
          c.globalAlpha = 1 - u; ell(c, q.x, GY + 4, 14 + u * 40, (14 + u * 40) * 0.32); c.strokeStyle = '#fff8e2'; c.lineWidth = 3; c.stroke();
          break;
        }
        case 'spark':
          c.globalAlpha = fadeOut; circle(c, q.x, q.y, q.size); c.fillStyle = q.col; c.fill();
          circle(c, q.x, q.y, q.size * 3); c.globalAlpha = fadeOut * 0.18; c.fill();
          break;
        case 'rocket':
          c.globalAlpha = 1; circle(c, q.x, q.y, 3); c.fillStyle = q.col; c.fill();
          c.globalAlpha = 0.35; circle(c, q.x, q.y + 10, 2); c.fill();
          break;
        default:
      }
    });
    c.globalAlpha = 1;
  }
  function drawGlows(c) {
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.globalCompositeOperation = 'lighter';
    const night = S.night;
    S.glows.forEach(g => {
      const a = g.a * (g.kind === 'white' ? 1 : lerp(0.0, 1, night));
      if (a < 0.02) return;
      const sx = (g.x - S.cam) * S.s * S.dpr, sy = (S.offY + g.y * S.s) * S.dpr, r = g.r * S.k;
      if (sx < -r || sx > C.main.width + r) return;
      c.globalAlpha = Math.min(1, a);
      c.drawImage(glowSprite(g.kind), sx - r, sy - r, r * 2, r * 2);
    });
    if (night > 0.05) {
      const spr = glowSprite('firefly');
      FIREFLIES.forEach((f, i) => {
        const wx = S.cam + ((f.x * (S.viewW + 200) + S.t * 8 * f.sp) % (S.viewW + 200)) - 100;
        const wy = GY - 30 - f.y * 260 + Math.sin(S.t * f.sp + f.ph) * 18;
        const a = night * (0.5 + 0.5 * Math.sin(S.t * 2.2 * f.sp + i));
        if (a < 0.05) return;
        const sx = (wx - S.cam) * S.s * S.dpr, sy = (S.offY + wy * S.s) * S.dpr, r = 11 * S.k;
        c.globalAlpha = a; c.drawImage(spr, sx - r, sy - r, r * 2, r * 2);
      });
    }
    c.globalAlpha = 1;
    drawParticles(c, true);
    c.globalCompositeOperation = 'source-over';
  }
  function drawButterflies(c) {
    const day = 1 - S.night;
    if (day < 0.1) return;
    setT(c, 1);
    BUTTERFLIES.forEach(b => {
      if (b.x < S.cam - 60 || b.x > S.cam + S.viewW + 60) return;
      const flap = Math.abs(Math.sin(S.t * (b.flee > 0 ? 22 : 13) + b.ph));
      c.save(); c.translate(b.x, b.y); c.rotate(Math.cos(b.a) * 0.3);
      c.globalAlpha = day;
      ell(c, -5 * flap, -3, 7 * flap + 1, 6, -0.4); fs(c, b.col, OUT, 1);
      ell(c, 5 * flap, -3, 7 * flap + 1, 6, 0.4); fs(c, b.col, OUT, 1);
      ell(c, -4 * flap, 4, 5 * flap + 1, 4, 0.4); fs(c, b.col, OUT, 1);
      ell(c, 4 * flap, 4, 5 * flap + 1, 4, -0.4); fs(c, b.col, OUT, 1);
      ell(c, 0, 0, 1.6, 6); c.fillStyle = OUT; c.fill();
      c.restore();
    });
    c.globalAlpha = 1;
  }
  function updateButterflies(dt) {
    const px = S.mode === 'play' ? S.p.x : S.att.x;
    BUTTERFLIES.forEach(b => {
      b.a += (Math.sin(S.t * 0.7 + b.ph) * 1.6) * dt;
      let sp = 46;
      const dx = b.x - px, dy = b.y - (GY - 90);
      let threat = Math.hypot(dx, dy) < 120;
      if (S.pointer && Math.hypot(b.x - S.pointer.x, b.y - S.pointer.y) < 90) threat = true;
      if (threat) { b.flee = 1.2; b.a = Math.atan2(dy - 40, dx); }
      if (b.flee > 0) { b.flee -= dt; sp = 170; }
      b.x += Math.cos(b.a) * sp * dt; b.y += Math.sin(b.a) * sp * 0.6 * dt;
      if (b.x < b.home - 260) b.a = 0; if (b.x > b.home + 260) b.a = Math.PI;
      if (b.y < GY - 300) b.a = Math.PI / 2; if (b.y > GY - 60) b.a = -Math.PI / 2;
    });
    BIRDS.t -= dt;
    if (BIRDS.t <= 0 && !REDUCED) {
      BIRDS.t = 14 + Math.random() * 12;
      const y = 120 + Math.random() * 120;
      for (let i = 0; i < 5; i++) BIRDS.list.push({ x: -40 - i * 26, y: y + Math.abs(i - 2) * 14, ph: i, life: 0 });
    }
    for (let i = BIRDS.list.length - 1; i >= 0; i--) {
      const b = BIRDS.list[i];
      b.x += 70 * dt; b.y -= 4 * dt;
      if (b.x > S.viewW + 100) BIRDS.list.splice(i, 1);
    }
  }

  /* ---------- Teks di atas kepala ---------- */
  function bubble(c, x, y, text, alpha) { A.speech(c, x, y, text, alpha, S.cam + 8, S.cam + S.viewW - 8); }
  // Nama & balon ucapan: kanvas sendiri dengan resolusi layar penuh, jadi tetap tajam walau dunia digambar
  // dengan resolusi lebih rendah. Hanya pita tempat teks bisa muncul yang dibersihkan & digambar.
  const UI_Y0 = 110, UI_Y1 = 530;
  function drawUi(c) {
    const ud = S.uiDpr, k = S.s * ud;
    const top = Math.max(0, Math.floor((S.offY + UI_Y0 * S.s) * ud)), bottom = Math.min(C.ui.height, Math.ceil((S.offY + UI_Y1 * S.s) * ud));
    c.setTransform(1, 0, 0, 1, 0, 0);
    if (S.uiTop !== top || S.uiBottom !== bottom) { S.uiTop = top; S.uiBottom = bottom; c.clearRect(0, 0, C.ui.width, C.ui.height); }
    else c.clearRect(0, top, C.ui.width, bottom - top);
    c.save();
    c.beginPath(); c.rect(0, top, C.ui.width, bottom - top); c.clip();
    c.setTransform(k, 0, 0, k, -S.cam * k, S.offY * ud);
    drawUiText(c);
    c.restore();
  }
  function drawUiText(c) {
    const p = S.p, playing = S.mode === 'play';
    // Label nama pemain lebih dulu, supaya balon ucapan penjaga di dekatnya tidak tertutup.
    if (playing) nameTag(c, p.x, GY + p.y - 160, S.name);
    NPCS.forEach(n => {
      if (n.sayUntil > S.t) bubble(c, n.x, GY - 18 - 146 * n.scale, n.say, clamp((n.sayUntil - S.t) * 3, 0, 1));
      else if (n.guard && playing && !visited.has(n.guard)) nameTag(c, n.x, GY - 18 - 136 * n.scale, n.label);
    });
    if (playing && p.say && p.sayUntil > S.t) bubble(c, p.x, GY + p.y - 192, p.say, clamp((p.sayUntil - S.t) * 3, 0, 1));
    if (S.coupleTalk && S.coupleTalk.until > S.t) {
      const st = STATIONS.find(item => item.id === 'couple');
      if (st) bubble(c, st.x, BASE - 236, S.coupleTalk.text, clamp((S.coupleTalk.until - S.t) * 3, 0, 1));
    }
  }

  /* =========================================================
     Render utama
     ========================================================= */
  function render() {
    A.glowSink = glow;
    const m = C.m, l = C.l;
    S.glows.length = 0;
    m.setTransform(1, 0, 0, 1, 0, 0);
    m.globalAlpha = 1; m.globalCompositeOperation = 'source-over';
    drawSky(m); drawClouds(m); drawBirds(m); drawMountains(m); mark('langit');

    l.setTransform(1, 0, 0, 1, 0, 0);
    l.globalAlpha = 1; l.globalCompositeOperation = 'source-over';
    l.clearRect(0, 0, C.land.width, C.land.height);
    l.lineJoin = 'round'; l.lineCap = 'round';
    drawHills(l); haze(l, 0.24);
    drawTreeline(l); haze(l, 0.12);
    drawBackTrees(l); haze(l, 0.1); mark('jauh');
    drawGround(l);
    drawFences(l);
    drawPoles(l); mark('tanah+tiang');
    drawMainTrees(l); mark('pohon');
    drawStations(l); mark('pos');
    drawParticles(l, false);
    drawCharacters(l);
    drawButterflies(l);
    drawFront(l);
    drawForeground(l); mark('tokoh+depan');
    const ta = TINT_A(S.tod);
    if (ta > 0.004) {
      l.setTransform(1, 0, 0, 1, 0, 0);
      l.globalCompositeOperation = 'source-atop'; l.globalAlpha = ta; l.fillStyle = TINT(S.tod);
      l.fillRect(0, 0, C.land.width, C.land.height); // seluruh kanvas: kelopak bunga jatuh dari atas layar
      l.globalAlpha = 1; l.globalCompositeOperation = 'source-over';
    }
    m.setTransform(1, 0, 0, 1, 0, 0);
    m.drawImage(C.land, 0, 0);
    drawGlows(m);
    if (S.fade > 0) { m.globalAlpha = smooth(S.fade); m.fillStyle = S.fadeCol; m.fillRect(0, 0, C.main.width, C.main.height); m.globalAlpha = 1; }
    drawUi(C.u); mark('cahaya+teks');
    // Vignette & teks berada di lapisan DOM terpisah (lihat mount): ikut memudar bersama layar.
    const fadeOp = S.fade > 0 ? String(+(1 - smooth(S.fade)).toFixed(2)) : '';
    if (fadeOp !== S.fadeOp) { S.fadeOp = fadeOp; C.ui.style.opacity = fadeOp; D.vignette.style.opacity = fadeOp; }
    positionSigns();
  }

  /* =========================================================
     Logika
     ========================================================= */
  function isInput(target) { return target && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)); }
  // Dipanggil berkali-kali per frame (pemain, tiap NPC): satu kali query DOM per frame cukup.
  const dialogMemo = { frame: -1, open: false };
  function dialogOpen() {
    if (S.inFrame && dialogMemo.frame === S.frame) return dialogMemo.open;
    dialogMemo.frame = S.inFrame ? S.frame : -1;
    dialogMemo.open = Array.from(document.querySelectorAll('dialog[open]')).some(d => d.getClientRects().length > 0);
    return dialogMemo.open;
  }
  function clearMovement() {
    heldKeys.clear(); heldPointers.clear();
    if (D.left) D.left.classList.remove('is-held');
    if (D.right) D.right.classList.remove('is-held');
  }
  function movementAxis() {
    if (dialogOpen() || isInput(document.activeElement)) { clearMovement(); return 0; }
    let axis = 0;
    if (heldKeys.has('arrowleft') || heldKeys.has('a')) axis -= 1;
    if (heldKeys.has('arrowright') || heldKeys.has('d')) axis += 1;
    heldPointers.forEach(d => { axis += d; });
    return Math.sign(axis);
  }
  function nearestStation() {
    let best = null, dist = NEAR;
    STATIONS.forEach(st => {
      const d = Math.abs(st.x - S.p.x) - (st.id === 'couple' ? 120 : 0);
      if (d <= dist) { dist = d; best = st; }
    });
    return best;
  }
  function standX(st) {
    const off = st.id === 'couple' ? 150 : 115;
    return S.p.x <= st.x ? st.x - off : st.x + off;
  }
  function snapCam(x) {
    S.cam = clamp(x - S.viewW * 0.42, 0, Math.max(0, W - S.viewW));
  }
  function fadeTo(cb, col) {
    S.fadeCol = col || '#fbf5e8';
    if (REDUCED) { cb(); return; }
    S.fadeDir = 1; S.fadeCb = cb;
  }
  // Skala & posisi vertikal kamera. Saat adegan sambutan, kamera sedikit mendekat ke pelaminan.
  function applyView() {
    let s = S.s0, off = S.off0;
    if (S.mode === 'cutscene') {
      const portrait = S.h > S.w * 1.05, short = S.h < 520;
      const z = (portrait ? 1.22 : short ? 1.3 : 1.1) + (REDUCED ? 0 : Math.min(S.cutT / 40, 1) * 0.07);
      s = S.s0 * z;
      off = S.h * (portrait ? 0.6 : short ? 0.7 : 0.64) - BASE * s;
    }
    S.s = s; S.offY = off; S.viewW = S.w / s; S.k = s * S.dpr;
  }
  function coupleStation() { return STATIONS.find(item => item.id === 'couple'); }
  function jump() {
    const p = S.p;
    if (p.y < 0 || S.mode !== 'play') return;
    p.vy = -660;
    if (window.WeddingMusic) window.WeddingMusic.sfx('jump');
    for (let i = 0; i < 5; i++) emit({ kind: 'dust', x: p.x + (Math.random() - 0.5) * 30, y: GY, vx: (Math.random() - 0.5) * 60, vy: -10, max: 0.5, size: 4 });
  }
  function say(text, secs) { S.p.say = text; S.p.sayUntil = S.t + (secs || 2.6); }

  function update(dt) {
    if (S.fadeDir) {
      S.fade += S.fadeDir * dt * 2.4;
      if (S.fadeDir > 0 && S.fade >= 1) { S.fade = 1; const cb = S.fadeCb; S.fadeCb = null; S.fadeDir = -1; if (cb) cb(); }
      else if (S.fadeDir < 0 && S.fade <= 0) { S.fade = 0; S.fadeDir = 0; }
    }
    S.wind = Math.sin(S.t * 0.23) * 0.6 + Math.sin(S.t * 0.07) * 0.4;
    STATIONS.forEach(st => {
      st.wind = Math.max(0, (st.wind || 0) - dt * 0.8);
      st.pulse = Math.max(0, (st.pulse || 0) - dt * 1.6);
      st.flash = Math.max(0, (st.flash || 0) - dt * 2.2);
      st.blink = Math.max(0, (st.blink || 0) - dt);
      st.shake = Math.max(0, (st.shake || 0) - dt * 1.2);
      st.hover = lerp(st.hover || 0, st.id === S.hoverId ? 1 : 0, 1 - Math.exp(-dt * 10));
    });
    TREES.forEach(o => { if (o.shake > 0) o.shake = Math.max(0, o.shake - dt * 1.1); });
    Object.keys(BACK_CACHE).forEach(k => { const o = BACK_CACHE[k]; if (o.shake > 0) o.shake = Math.max(0, o.shake - dt * 1.1); });

    let focus;
    applyView();
    if (S.mode === 'cutscene') {
      S.cutT += dt;
      const st = coupleStation();
      focus = (st ? st.x : W - 700) - S.viewW / 2;
      S.hearts = (S.hearts || 0) - dt;
      if (S.speaker && S.hearts <= 0 && st && !REDUCED) {
        S.hearts = 1.6;
        hearts(st.x + (S.speaker === 'both' ? 0 : S.speaker === 'groom' ? -55 : 55), BASE - 210, S.speaker === 'both' ? 3 : 2);
      }
    } else if (S.mode === 'play') {
      updatePlayer(dt);
      updateSalam();
      focus = S.p.x - S.viewW * 0.42 + S.p.facing * (S.p.moving ? 70 : 30);
    } else {
      if (!REDUCED) S.att.x += 80 * dt;
      const frac = S.w < 760 ? 0.45 : 0.66;
      if (S.att.x > 3900 && !S.fadeDir) fadeTo(() => { S.att.x = 520; S.cam = clamp(S.att.x - S.viewW * frac, 0, W - S.viewW); });
      focus = S.att.x - S.viewW * frac;
    }
    const target = clamp(focus, 0, Math.max(0, W - S.viewW));
    S.cam += (target - S.cam) * (1 - Math.exp(-dt * 4.5));
    const center = S.cam + S.viewW / 2;
    S.tod = clamp((center - 700) / (5000 - 700), 0, 1);
    S.night = smooth((S.tod - 0.6) / 0.32);

    updateNpcs(dt);
    updateButterflies(dt);
    updateParticles(dt);
    if (S.mode === 'play') updateLocation();
    updateMinimap();
  }
  /* ---------- Salaman & doa di pelaminan (Phase 6.1) ----------
     Animasi lokal saja: tidak menyimpan RSVP, hadiah, ucapan atau kuota apa pun. Pemain berjalan ke depan
     pelaminan, memberi salam dengan tangan mengatup dari jarak wajar (tanpa kontak), pasangan bereaksi, lalu
     app.js menampilkan doa. Bergerak sendiri membatalkannya dengan aman; bisa diulang setelah selesai. */
  function salam(onGreeted) {
    const st = coupleStation();
    if (S.mode !== 'play' || S.salam || !st) return false;
    const target = { x: st.x - 190 };
    S.salam = { phase: 'walk', target, done: onGreeted, t0: 0 };
    target.then = () => {
      if (!S.salam || S.salam.target !== target) return;
      S.salam.phase = 'greet'; S.salam.t0 = S.t; S.p.facing = 1;
      say('🙏', 1.8);
      if (window.WeddingMusic) window.WeddingMusic.sfx('salam');
    };
    S.p.target = target;
    return true;
  }
  function salamReact(on) {
    if (!FACES) return;
    FACES.couple.yadul = on ? 'love' : 'laugh';
    FACES.couple.rahma = on ? 'love' : 'happy';
  }
  function salamEnd() { if (S.salam) { S.salam = null; salamReact(false); } }
  function updateSalam() {
    const sl = S.salam;
    if (!sl) return;
    if (sl.phase === 'walk' && S.p.target !== sl.target) { salamEnd(); return; } // pemain memilih jalan sendiri
    if (sl.phase !== 'greet') return;
    const u = S.t - sl.t0, st = coupleStation();
    if (u > 1.0 && !sl.reacted) {
      sl.reacted = true; salamReact(true);
      if (st && !REDUCED) hearts(st.x, BASE - 210, 5);
      if (window.WeddingMusic) window.WeddingMusic.sfx('celebrate');
    }
    if (u > 2.3) { sl.phase = 'doa'; if (sl.done) sl.done(); }
  }
  // Membungkuk ringan saat memberi salam.
  const salamBow = () => (S.salam && S.salam.phase === 'greet' && !REDUCED) ? Math.sin(Math.PI * clamp((S.t - S.salam.t0) / 1.2, 0, 1)) : 0;

  function updatePlayer(dt) {
    const p = S.p;
    let axis = dialogOpen() ? 0 : movementAxis();
    if (axis) { p.target = null; if (S.salam && S.salam.phase !== 'doa') salamEnd(); }
    let dir = axis;
    if (!dir && p.target && !dialogOpen()) {
      const dx = p.target.x - p.x;
      if (Math.abs(dx) < 7) {
        const tg = p.target; p.target = null;
        if (tg.station) {
          const st = STATIONS.find(item => item.id === tg.station);
          if (st) p.facing = st.x >= p.x ? 1 : -1;
          openStation(tg.station);
        }
        if (tg.then) tg.then();
      } else dir = Math.sign(dx);
    }
    const before = p.x;
    const guard = wall();
    const maxX = guard ? guard.x - 80 : W - 40; // 80: sprite & label nama tidak bertumpuk
    if (dir) {
      p.facing = dir;
      const fast = p.target && p.target.fast;
      p.x = clamp(p.x + dir * SPEED * (fast ? 1.7 : 1) * dt, 40, maxX);
    }
    p.moving = p.x !== before;
    if (dir > 0 && !p.moving && guard && S.t > (S.bumpT || 0)) {
      S.bumpT = S.t + 4;
      guardTalk(guard);
      toast('Belum bisa lanjut. ' + (COARSE ? 'Ketuk' : 'Klik') + ' papan ' + posLabel(STATIONS.find(st => st.id === guard.guard)) + ' yang ditunjuk panah, ya.', 4200);
    }
    if (dir && !p.moving) p.target = null;
    if (p.moving) p.walk += dt * (p.target && p.target.fast ? 1.6 : 1); else p.walk = 0;
    if (p.y < 0 || p.vy) {
      p.vy += 2300 * dt; p.y += p.vy * dt;
      if (p.y >= 0) {
        p.y = 0; p.vy = 0; p.land = 1;
        for (let i = 0; i < 6; i++) emit({ kind: 'dust', x: p.x + (Math.random() - 0.5) * 40, y: GY, vx: (Math.random() - 0.5) * 90, vy: -12, max: 0.55, size: 4 });
      }
    }
    p.land = Math.max(0, (p.land || 0) - dt * 6);
    if (p.moving && p.y === 0) {
      const f = walkFrame(S.avatar, true, p.walk);
      if (f !== p.lastStep && (f === 1 || f === 5)) emit({ kind: 'dust', x: p.x - p.facing * 12, y: GY - 2, vx: -p.facing * 30, vy: -8, max: 0.5, size: 3 });
      p.lastStep = f;
    }
    // kupu-kupu & papan galeri ikut bergoyang ketika tamu lewat
    STATIONS.forEach(st => { if (p.moving && Math.abs(st.x - p.x) < 140) st.wind = Math.min(1, st.wind + dt * 1.5); });
  }
  function updateNpcs(dt) {
    NPCS.forEach(n => {
      n.cool -= dt;
      const playing = S.mode === 'play';
      const dist = Math.abs(n.x - S.p.x);
      if (n.guard) {
        n.moving = false; n.walk = 0;
        if (playing && dist < 240 && !dialogOpen()) {
          n.facing = S.p.x >= n.x ? 1 : -1;
          const done = visited.has(n.guard);
          // Belum selesai: terus mengajak (tiap 7 detik). Sudah selesai: berterima kasih sekali.
          if (done ? !n.thanked : n.cool <= 0) { n.thanked = done; guardTalk(n); }
        }
        return;
      }
      if (playing && dist < 150 && n.cool <= 0 && !dialogOpen()) {
        n.say = pickLine(n); n.sayUntil = S.t + 3.2; n.cool = 10; n.pause = 2.6;
        n.facing = S.p.x >= n.x ? 1 : -1;
      }
      if (n.pause > 0) { n.pause -= dt; n.moving = false; n.walk = 0; return; }
      n.x += n.dir * 62 * dt; n.facing = n.dir; n.moving = true; n.walk += dt;
      if (n.x < n.min || n.x > n.max) { n.x = clamp(n.x, n.min, n.max); n.dir *= -1; n.pause = 1.5 + Math.random() * 2.5; }
    });
  }
  function updateLocation() {
    const near = nearestStation();
    const id = near ? near.id : null;
    if (S.nearId === id) return;
    S.nearId = id;
    D.signs.forEach(b => b.classList.toggle('is-near', b.dataset.station === id));
    const label = near ? near.title : (S.p.x < GATE_X + 150 ? 'Gerbang selamat datang' : 'Jalan taman');
    if (D.location) D.location.textContent = label;
    if (D.interact) {
      D.interact.disabled = !near;
      if (near) {
        const hint = document.createElement('kbd'); hint.textContent = 'E'; hint.setAttribute('aria-hidden', 'true');
        D.interact.replaceChildren('Buka ' + near.title, hint);
      } else D.interact.textContent = 'Dekati sebuah pos';
      D.interact.setAttribute('aria-label', near ? 'Buka ' + near.title : 'Dekati sebuah pos untuk membukanya');
    }
    if (near && near.id === 'gallery') near.flash = 1;
    if (near && near.id === 'couple' && !S.coupleTalk) S.coupleTalk = { text: 'Hatur nuhun sudah datang, ' + S.name + '!', until: S.t + 3.5 };
    document.dispatchEvent(new CustomEvent('location-change', { detail: { id, label } }));
  }
  function updateMinimap() {
    if (!D.marker) return;
    const x = S.mode === 'play' ? S.p.x : S.att.x;
    const left = (x / W * 100).toFixed(2) + '%', walking = S.mode === 'play' && S.p.moving;
    if (left !== D.marker._left) { D.marker._left = left; D.marker.style.left = left; }
    if (walking !== D.marker._walking) { D.marker._walking = walking; D.marker.classList.toggle('is-walking', walking); }
  }

  function openStation(id) {
    if (S.mode !== 'play' || dialogOpen()) return;
    clearMovement();
    S.p.target = null;
    if (D.toast) D.toast.classList.remove('is-visible'); // pengingat "Selesaikan pos…" sudah tidak relevan
    const st = STATIONS.find(item => item.id === id);
    if (st) {
      st.pulse = 1; st.wind = 1; st.blink = 0.4;
      if (window.WeddingMusic) window.WeddingMusic.sfx('open');
      if (id === 'couple') hearts(st.x, BASE - 260, 10);
      if (id === 'gallery') st.flash = 1;
    }
    document.dispatchEvent(new CustomEvent('open-station', { detail: { id } }));
  }
  function goToStation(id, open) {
    let st = STATIONS.find(item => item.id === id);
    if (!st) return false;
    const guard = wall();
    if (guard && st.x > guard.x) {
      // Pos di balik penjaga masih terkunci: arahkan ke pos yang belum selesai.
      st = STATIONS.find(item => item.id === guard.guard); id = st.id;
      if (S.mode === 'play') toast('Selesaikan ' + posLabel(st) + ' dulu, ya.');
    }
    if (S.mode !== 'play') { S.pendingStation = id; return true; }
    clearMovement();
    const tx = standX(st);
    if (Math.abs(tx - S.p.x) < 10) { if (open) openStation(id); return true; }
    if (Math.abs(tx - S.p.x) > 1100) {
      fadeTo(() => {
        S.p.x = tx; S.p.facing = st.x >= tx ? 1 : -1; S.p.target = null; snapCam(S.p.x);
        if (open) window.setTimeout(() => openStation(id), 380);
      });
    } else {
      S.p.target = { x: tx, station: open ? id : null, fast: Math.abs(tx - S.p.x) > 450 };
    }
    return true;
  }
  function focusStation(id) { return goToStation(id, true); }

  function flagVisited(id) {
    const was = visited.size;
    visited.add(id);
    const b = D.signs && D.signs.find(item => item.dataset.station === id);
    const st = STATIONS.find(item => item.id === id);
    if (b && st) { b.classList.add('is-visited'); b.setAttribute('aria-label', 'Buka ' + st.title + ', sudah dikunjungi'); }
    if (S.armed && was < STATIONS.length && visited.size === STATIONS.length && !S.celebrated) celebrate();
  }
  // Pulihkan progres dari server (lanjut perjalanan / main ulang): ganti seluruh daftar pos selesai tanpa kembang api.
  function setProgress(ids) {
    visited.clear();
    S.celebrated = false;
    NPCS.forEach(n => { if (n.guard) n.thanked = false; });
    (D.signs || []).forEach(b => {
      const st = STATIONS.find(item => item.id === b.dataset.station);
      b.classList.remove('is-visited');
      if (st) b.setAttribute('aria-label', 'Buka ' + st.title);
    });
    const armed = S.armed;
    S.armed = false;
    (ids || []).forEach(id => { if (STATIONS.some(st => st.id === id)) flagVisited(id); });
    S.armed = armed;
    S.celebrated = visited.size === STATIONS.length;
  }
  function celebrate() {
    S.celebrated = true;
    if (window.WeddingMusic) window.WeddingMusic.sfx('celebrate');
    toast('Alhamdulillah — semua pos sudah kamu kunjungi. Hatur nuhun!', 5200);
    let n = 0;
    const timer = window.setInterval(() => {
      if (n++ > (REDUCED ? 3 : 14)) { window.clearInterval(timer); return; }
      firework(S.cam + 150 + Math.random() * (S.viewW - 300));
      burstPetals(S.cam + Math.random() * S.viewW, topY() + 40, 8, ['#fffaf0', '#f6c3cc', '#f6d36b']);
    }, 420);
  }
  let toastTimer = 0;
  function toast(text, ms) {
    if (!D.toast) return;
    D.toast.textContent = text;
    D.toast.classList.add('is-visible');
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => D.toast.classList.remove('is-visible'), ms || 3200);
  }

  /* ---------- Papan pos (DOM) ---------- */
  function buildSigns() {
    D.layer.replaceChildren();
    D.signs = STATIONS.map((st, i) => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'station-sign station-sign--' + st.id; b.dataset.station = st.id;
      b.setAttribute('aria-label', 'Buka ' + st.title);
      b.innerHTML = '<span class="sign-rope" aria-hidden="true"></span><span class="sign-board"><span class="sign-num"></span><span class="sign-title"></span><span class="sign-sub"></span><span class="sign-stamp" aria-hidden="true">Selesai</span></span><span class="sign-hint" aria-hidden="true"></span>' +
        '<span class="sign-arrow" aria-hidden="true"><svg viewBox="0 0 40 46"><path d="M13 3h14v19h10L20 43 3 22h10z" fill="#f2c14e" stroke="#3b2414" stroke-width="3" stroke-linejoin="round"/></svg></span>';
      b.querySelector('.sign-num').textContent = String(i + 1).padStart(2, '0');
      b.querySelector('.sign-title').textContent = st.title;
      b.querySelector('.sign-sub').textContent = st.subtitle;
      b.querySelector('.sign-hint').textContent = COARSE ? 'Ketuk untuk membuka' : 'Tekan E · klik';
      b.addEventListener('click', () => { if (S.mode === 'play' && !dialogOpen()) goToStation(st.id, true); });
      b.addEventListener('pointerenter', () => { S.hoverId = st.id; });
      b.addEventListener('pointerleave', () => { if (S.hoverId === st.id) S.hoverId = null; });
      b.addEventListener('focus', () => { S.hoverId = st.id; });
      b.addEventListener('blur', () => { if (S.hoverId === st.id) S.hoverId = null; });
      D.layer.append(b);
      if (visited.has(st.id)) b.classList.add('is-visited');
      return b;
    });
    D.nextHint = document.createElement('button');
    D.nextHint.type = 'button'; D.nextHint.className = 'next-hint'; D.nextHint.hidden = true;
    D.nextHint.addEventListener('click', () => { const st = nextStation(); if (st && !dialogOpen()) goToStation(st.id, true); });
    D.layer.append(D.nextHint);
  }
  function positionSigns() {
    if (!D.signs) return;
    const sc = clamp(S.s, 0.62, 1.08);
    const next = nextStation();
    let nextX = 0;
    D.signs.forEach((b, i) => {
      const st = STATIONS[i], art = ART[st.id];
      const sx = (st.x - S.cam) * S.s;
      if ((st === next) !== b._next) { b._next = st === next; b.classList.toggle('is-next', b._next); }
      if (st === next) nextX = sx;
      const off = sx < -220 || sx > S.w + 220;
      if (off !== b._off) { b._off = off; b.style.visibility = off ? 'hidden' : ''; }
      if (off) return;
      const sy = S.offY + (BASE + (art ? art.sign : -320)) * S.s;
      // Tulis style hanya bila berubah: menulis tiap frame membuat browser menghitung ulang style walau diam.
      const tf = 'translate3d(' + sx.toFixed(1) + 'px,' + sy.toFixed(1) + 'px,0) translate(-50%,-100%) scale(' + sc.toFixed(3) + ')';
      if (tf !== b._tf) { b._tf = tf; b.style.transform = tf; }
    });
    // Papan pos berikutnya di luar layar (sering di ponsel tegak): tombol di tepi layar menunjuk arahnya.
    const side = !next ? '' : nextX < 30 ? 'left' : nextX > S.w - 30 ? 'right' : '';
    const key = side && next.id + side;
    if (D.nextHint && D.nextHint._key !== key) {
      D.nextHint._key = key;
      D.nextHint.hidden = !side;
      if (side) {
        D.nextHint.classList.toggle('is-left', side === 'left');
        D.nextHint.textContent = side === 'left' ? '← Kembali ke ' + next.title : 'Lanjut ke ' + next.title + ' →';
      }
    }
  }

  /* ---------- Input penunjuk ---------- */
  function toWorld(e, par) {
    const r = D.canvas.getBoundingClientRect();
    return { x: (e.clientX - r.left) / S.s + S.cam * (par == null ? 1 : par), y: (e.clientY - r.top - S.offY) / S.s };
  }
  function hitTest(e) {
    const w = toWorld(e, 1);
    for (const n of NPCS) if (Math.abs(n.x - w.x) < 42 && w.y > GY - 190 && w.y < GY) return { kind: 'npc', o: n };
    if (S.mode === 'play' && Math.abs(S.p.x - w.x) < 44 && w.y > GY + S.p.y - 165 && w.y < GY + S.p.y + 8) return { kind: 'player' };
    for (const st of STATIONS) {
      const art = ART[st.id];
      if (art && Math.abs(st.x - w.x) < art.half && w.y > BASE + art.top && w.y < BASE + 8) return { kind: 'station', o: st };
    }
    for (const o of TREES) {
      const box = TREE_BOX[o.type];
      if (Math.abs(o.x - w.x) < box[0] * o.s && w.y > treeBase(o) - box[1] * o.s && w.y < treeBase(o) + 6) return { kind: 'tree', o, x: o.x, y: treeBase(o) - box[1] * o.s * 0.6 };
    }
    const b = toWorld(e, 0.7);
    for (const k in BACK_CACHE) {
      const o = BACK_CACHE[k], box = TREE_BOX[o.type];
      if (Math.abs(o.x - b.x) < box[0] * o.s && b.y > 560 - box[1] * o.s && b.y < 560) return { kind: 'backtree', o };
    }
    if (Math.abs(GATE_X - w.x) < 190 && w.y > BASE - 380 && w.y < BASE) return { kind: 'gate' };
    return { kind: 'ground', x: w.x };
  }
  function onPointerDown(e) {
    if (S.mode !== 'play' || dialogOpen()) return;
    if (e.button && e.button !== 0) return;
    D.viewport.focus({ preventScroll: true });
    const hit = hitTest(e);
    const w = toWorld(e, 1);
    S.drag = { id: e.pointerId, x0: e.clientX, active: false };
    switch (hit.kind) {
      case 'npc':
        if (hit.o.guard) {
          guardTalk(hit.o);
          if (!visited.has(hit.o.guard)) goToStation(hit.o.guard, true);
        } else {
          hit.o.say = pickLine(hit.o); hit.o.sayUntil = S.t + 3; hit.o.pause = 2.5; hit.o.facing = S.p.x >= hit.o.x ? 1 : -1; hit.o.cool = 6;
        }
        hearts(hit.o.x, GY - 170, 2);
        break;
      case 'player':
        jump(); hearts(S.p.x, GY - 180, 3);
        break;
      case 'station':
        goToStation(hit.o.id, true);
        hit.o.wind = 1;
        break;
      case 'tree':
        hit.o.shake = 1;
        if (hit.o.type === 'kamboja' || hit.o.type === 'round') burstPetals(hit.x, hit.y, 14, ['#fffaf0', '#fff1d0', '#f6c3cc']);
        else if (hit.o.type === 'bush') burstPetals(hit.x, hit.y + 40, 10, hit.o.variant ? ['#fffaf0'] : ['#e889ad', '#f3a6c3']);
        for (let i = 0; i < 6; i++) emit({ kind: 'leaf', x: hit.x + (Math.random() - 0.5) * 100, y: hit.y, vx: (Math.random() - 0.5) * 140, vy: -80 - Math.random() * 80, max: 3, size: 6, col: pick(['#6e9d5d', '#87b06c']), vr: (Math.random() - 0.5) * 8, floor: GY + 20 });
        BUTTERFLIES.forEach(b => { if (Math.abs(b.x - hit.x) < 220) b.flee = 1.5; });
        break;
      case 'backtree':
        hit.o.shake = 1;
        break;
      case 'gate':
        S.p.target = { x: clamp(w.x, 40, W - 40) };
        emit({ kind: 'ripple', x: clamp(w.x, 40, W - 40), y: GY, max: 0.6 });
        burstPetals(GATE_X, BASE - 260, 10, ['#fffaf0', '#f6d36b']);
        break;
      default:
        S.p.target = { x: clamp(w.x, 40, W - 40) };
        emit({ kind: 'ripple', x: clamp(w.x, 40, W - 40), y: GY, max: 0.6 });
    }
  }
  function onPointerMove(e) {
    const w = toWorld(e, 1);
    S.pointer = { x: w.x, y: w.y };
    if (S.mode !== 'play') return;
    if (S.drag && S.drag.id === e.pointerId && (e.pointerType !== 'mouse' || e.buttons & 1)) {
      if (Math.abs(e.clientX - S.drag.x0) > 14) S.drag.active = true;
      if (S.drag.active) S.p.target = { x: clamp(w.x, 40, W - 40) };
      return;
    }
    if (e.pointerType === 'mouse') {
      const hit = hitTest(e);
      S.hoverId = hit.kind === 'station' ? hit.o.id : (D.signs.some(b => b.matches(':hover')) ? S.hoverId : null);
      D.canvas.style.cursor = hit.kind === 'ground' ? 'default' : 'pointer';
    }
  }
  function onPointerUp(e) { if (S.drag && S.drag.id === e.pointerId) S.drag = null; }

  function bindMoveButton(button, direction) {
    if (!button) return;
    button.addEventListener('pointerdown', e => {
      if (S.mode !== 'play' || dialogOpen()) return;
      e.preventDefault();
      heldPointers.set(e.pointerId, direction);
      button.classList.add('is-held');
      try { button.setPointerCapture(e.pointerId); } catch (_) { /* abaikan */ }
    });
    const stop = e => releasePointer(e.pointerId);
    button.addEventListener('pointerup', stop);
    button.addEventListener('pointercancel', stop);
    button.addEventListener('lostpointercapture', stop);
  }
  // Jari dilepas di mana pun (di luar tombol, setelah menu tekan-lama, capture gagal): karakter tetap berhenti.
  function releasePointer(id) {
    if (!heldPointers.delete(id)) return;
    const held = Array.from(heldPointers.values());
    if (D.left && !held.includes(-1)) D.left.classList.remove('is-held');
    if (D.right && !held.includes(1)) D.right.classList.remove('is-held');
  }
  ['pointerup', 'pointercancel'].forEach(type => window.addEventListener(type, e => releasePointer(e.pointerId)));
  document.addEventListener('visibilitychange', () => { if (document.hidden) clearMovement(); });

  /* ---------- Layar penuh ---------- */
  function fullscreenSupported() { return !!(document.documentElement.requestFullscreen || document.documentElement.webkitRequestFullscreen); }
  function isFullscreen() { return !!(document.fullscreenElement || document.webkitFullscreenElement); }
  function toggleFullscreen() {
    const el = document.documentElement;
    if (isFullscreen()) {
      (document.exitFullscreen || document.webkitExitFullscreen).call(document);
    } else {
      const req = el.requestFullscreen || el.webkitRequestFullscreen;
      if (req) {
        const result = req.call(el, { navigationUI: 'hide' });
        if (result && result.catch) result.catch(() => {});
      }
    }
  }
  function syncFullscreenButton() {
    if (!D.fullscreen) return;
    const on = isFullscreen();
    D.fullscreen.classList.toggle('is-on', on);
    D.fullscreen.setAttribute('aria-label', on ? 'Keluar dari layar penuh' : 'Layar penuh');
    D.fullscreen.title = on ? 'Keluar dari layar penuh' : 'Layar penuh';
  }

  /* =========================================================
     Pemuatan & siklus hidup
     ========================================================= */
  function supportsFilter() {
    try { const x = document.createElement('canvas').getContext('2d'); return typeof x.filter === 'string'; } catch (_) { return false; }
  }
  function loadSheet(key) {
    if (sheets[key]) return sheets[key];
    const meta = ANIM[key];
    if (!meta) return null;
    const sheet = { meta, img: new Image(), ready: false };
    sheet.img.decoding = 'async';
    sheet.img.onload = () => {
      sheet.ready = true;
      NPCS.forEach(n => {
        if (n.sheet !== key || n.img) return;
        if (!supportsFilter()) { n.img = sheet.img; return; }
        const cv = document.createElement('canvas'); cv.width = sheet.img.naturalWidth; cv.height = sheet.img.naturalHeight;
        const x = cv.getContext('2d'); x.filter = n.tint; x.drawImage(sheet.img, 0, 0);
        n.img = cv;
      });
    };
    sheet.img.src = meta.image;
    sheets[key] = sheet;
    return sheet;
  }
  function loadCouple() {
    const img = new Image();
    img.onload = () => { coupleImage = img; };
    img.src = 'img/couple-idle.webp';
  }
  function resize() {
    const w = Math.max(1, D.viewport.clientWidth), h = Math.max(1, D.viewport.clientHeight);
    let dpr = tierScale(S.tier);
    if (w * h * dpr * dpr > 4.6e6) dpr = Math.sqrt(4.6e6 / (w * h));
    S.w = w; S.h = h; S.dpr = dpr; S.uiDpr = Math.min(window.devicePixelRatio || 1, 2);
    const portrait = h > w * 1.05;
    const pad = portrait ? Math.min(150, h * 0.15) : 0;
    S.s0 = Math.min((h - pad) / (portrait ? H : h < 520 ? 740 : 800), w / (portrait ? 500 : 620));
    S.off0 = h - pad - H * S.s0;
    applyView();
    [C.main, C.land].forEach(cv => { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); });
    C.main.style.width = w + 'px'; C.main.style.height = h + 'px';
    C.ui.width = Math.round(w * S.uiDpr); C.ui.height = Math.round(h * S.uiDpr); S.uiTop = -1;
    D.vignette.style.setProperty('--vg0', (Math.min(w, h) * 0.35).toFixed(1) + 'px');
    D.vignette.style.setProperty('--vg1', (Math.max(w, h) * 0.78).toFixed(1) + 'px');
    S.cam = clamp(S.cam, 0, Math.max(0, W - S.viewW));
    Q.skipUntil = performance.now() + 600;
    if (S.last !== null) render();
  }

  /* ---------- Kualitas adaptif ----------
     Berdasarkan frame time nyata (p90 per jendela ±1,5 dtk), bukan user-agent. scale = piksel kanvas dunia per
     piksel CSS (boleh < 1× bila perlu); teks, HUD, dialog & tombol tetap tajam (kanvas UI/DOM resolusi penuh).
     Histeresis: naik hanya bila 3 jendela berturut-turut longgar menurut perkiraan biaya tingkat di atasnya,
     tidak naik 8 dtk setelah turun, dan bila naik-lalu-turun lagi dalam 10 dtk, kenaikan ditahan 60 dtk × n. */
  const TIERS = [
    { name: 'high', scale: 2, fx: 1, down: 21 },               // target 60 FPS
    { name: 'balanced', scale: 1.25, fx: 0.7, down: 36 },      // target 30–60 FPS
    { name: 'performance', scale: 0.85, fx: 0.45, down: 45, cap: 30 },  // target 30 FPS stabil
    { name: 'performance', scale: 0.65, fx: 0.3, cap: 30 }              // cadangan terakhir untuk HP sangat lemah
  ];
  function tierScale(i) { return Math.min(window.devicePixelRatio || 1, TIERS[i].scale); }
  const Q = { ft: [], wk: [], sum: 0, good: 0, holdUntil: 0, lastUp: -1e9, flaps: 0, skipUntil: 0 };
  function p90(a) { a.sort((x, y) => x - y); return a[Math.floor(a.length * 0.9)] || 0; }
  function setTier(i, now) {
    S.tier = i; S.fx = TIERS[i].fx; Q.good = 0;
    resize();
    Q.skipUntil = now + 600;
  }
  function adaptQuality(frameMs, workMs, now) {
    Q.ft.push(frameMs); Q.wk.push(workMs); Q.sum += frameMs;
    if (Q.sum < 1500) return;
    const pf = p90(Q.ft), pw = p90(Q.wk), cur = TIERS[S.tier];
    Q.ft = []; Q.wk = []; Q.sum = 0;
    if (cur.down && pf > cur.down) {
      Q.holdUntil = now + (now - Q.lastUp < 10000 ? 60000 * ++Q.flaps : 8000);
      setTier(S.tier + 1, now);
      return;
    }
    if (!S.tier || now < Q.holdUntil) return;
    const up = TIERS[S.tier - 1], cost = (tierScale(S.tier - 1) / tierScale(S.tier)) ** 2;
    if (pw * cost < up.down * 0.6 && pf < up.down) {
      if (++Q.good >= 3) { Q.lastUp = now; setTier(S.tier - 1, now); }
    } else Q.good = 0;
  }

  /* ---------- Diagnostik performa (developer) ----------
     ?perf=1 (atau localStorage jb-perf=1) menampilkan panel: FPS, p95 frame time, long frame (> 50 ms), draw call,
     render scale & tingkat kualitas. window.WeddingPerf.snapshot() selalu tersedia untuk pengujian. */
  const P = { on: false, i: 0, n: 0, ft: new Float32Array(600), wk: new Float32Array(600), long: 0, draws: 0, drawsLast: 0, strips: 0, el: null, next: 0, sec: {}, mark: 0 };
  function mark(name) { if (P.on) { P.sec[name] = P.draws - P.mark; P.mark = P.draws; } }
  function pct(sorted, p) { return sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))] : 0; }
  function snapshot() {
    const ft = Array.from(P.ft.subarray(0, P.n)).sort((a, b) => a - b), wk = Array.from(P.wk.subarray(0, P.n)).sort((a, b) => a - b);
    const total = ft.reduce((a, b) => a + b, 0);
    return {
      fps: total ? +(ft.length * 1000 / total).toFixed(1) : 0, p50: +pct(ft, 0.5).toFixed(1), p95: +pct(ft, 0.95).toFixed(1),
      p99: +pct(ft, 0.99).toFixed(1), workP95: +pct(wk, 0.95).toFixed(1), longFrames: P.long, drawCalls: P.on ? P.drawsLast : null,
      scale: +S.dpr.toFixed(2), tier: TIERS[S.tier].name + ' ' + tierScale(S.tier) + '×', stripRedraws: P.strips, frames: ft.length,
      drawsBySection: P.on ? Object.assign({}, P.sec) : null
    };
  }
  function perfFrame(raw, work) {
    if (raw) { P.ft[P.i] = raw; P.wk[P.i] = work; P.i = (P.i + 1) % 600; P.n = Math.min(P.n + 1, 600); if (raw > 50) P.long++; }
    P.drawsLast = P.draws; P.draws = 0; P.mark = 0;
    if (!P.el || performance.now() < P.next) return;
    P.next = performance.now() + 500;
    const s = snapshot();
    P.el.textContent = s.fps + ' FPS · p95 ' + s.p95 + ' ms · kerja p95 ' + s.workP95 + ' ms · long ' + s.longFrames + '\n' +
      'draw ' + s.drawCalls + ' · scale ' + s.scale + ' (' + s.tier + ') · strip ' + s.stripRedraws;
  }
  function perfSetup() {
    try { P.on = /[?&]perf=1\b/.test(window.location.search) || window.localStorage.getItem('jb-perf') === '1'; } catch (_) { P.on = false; }
    window.WeddingPerf = { snapshot, reset() { P.i = 0; P.n = 0; P.long = 0; P.strips = 0; } };
    if (!P.on) return;
    [C.m, C.l, C.u].forEach(ctx => ['drawImage', 'fill', 'stroke', 'fillRect', 'strokeRect', 'fillText', 'strokeText', 'clearRect'].forEach(k => {
      const f = ctx[k];
      ctx[k] = function () { P.draws++; return f.apply(this, arguments); };
    }));
    P.el = document.createElement('pre');
    P.el.className = 'perf-panel';
    P.el.setAttribute('aria-hidden', 'true');
    document.body.appendChild(P.el);
  }

  function loop(now) {
    window.requestAnimationFrame(loop);
    if (document.hidden || S.paused) { S.last = null; return; }
    // Frame pacing tingkat Performance: 30 FPS yang rata lebih nyaman daripada 20–45 FPS yang naik-turun.
    if (TIERS[S.tier].cap && S.last !== null && now - S.last < 1000 / TIERS[S.tier].cap - 4) return;
    const raw = S.last === null ? 0 : Math.min(now - S.last, 250);
    S.last = now; S.frame++; S.inFrame = true;
    const t0 = performance.now();
    // Langkah tetap ≤ 1/30 dtk: kecepatan, lompatan & tabrakan sama di 15, 30 atau 60 FPS.
    if (!raw) update(0);
    for (let rem = raw / 1000; rem > 1e-6; rem -= 1 / 30) { const step = Math.min(rem, 1 / 30); S.t += step; update(step); }
    // Di balik dialog dunia cukup digambar ±20 FPS (tetap hidup, tapi hemat baterai).
    const dialog = dialogOpen();
    if (!dialog || S.frame % 3 === 0) render();
    const work = performance.now() - t0;
    S.inFrame = false;
    perfFrame(raw, work);
    if (raw && !dialog && now > Q.skipUntil) adaptQuality(raw, work, now);
  }

  function mount() {
    if (S.mounted) return true;
    D.root = document.getElementById('game-root');
    D.viewport = document.getElementById('game-viewport');
    D.canvas = document.getElementById('scene');
    D.layer = document.getElementById('station-layer');
    D.left = document.getElementById('move-left');
    D.right = document.getElementById('move-right');
    D.jump = document.getElementById('jump-button');
    D.interact = document.getElementById('interact-button');
    D.location = document.getElementById('location-label');
    D.toast = document.getElementById('toast');
    D.fullscreen = document.getElementById('fullscreen-button');
    if (!D.root || !D.viewport || !D.canvas || !D.canvas.getContext) return false;
    C.main = D.canvas; C.m = C.main.getContext('2d');
    C.land = document.createElement('canvas'); C.l = C.land.getContext('2d');
    // Di atas kanvas dunia: teks resolusi penuh & vignette CSS (dikomposit GPU, tidak diisi ulang tiap frame).
    C.ui = document.createElement('canvas'); C.ui.className = 'scene-ui'; C.ui.setAttribute('aria-hidden', 'true'); C.u = C.ui.getContext('2d');
    D.vignette = document.createElement('div'); D.vignette.className = 'scene-vignette';
    D.canvas.after(C.ui, D.vignette);
    perfSetup();
    buildSigns();
    ['male', 'female', 'groom', 'bride'].forEach(loadSheet);
    if (FACES) FACES.preload(['yadul/' + FACES.couple.yadul, 'rahma/' + FACES.couple.rahma]);
    loadCouple();

    D.canvas.addEventListener('pointerdown', onPointerDown);
    D.canvas.addEventListener('pointermove', onPointerMove);
    D.canvas.addEventListener('pointerleave', () => { S.pointer = null; });
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    bindMoveButton(D.left, -1);
    bindMoveButton(D.right, 1);
    // Tahan tombol di HP: tanpa menu tekan-lama, seleksi teks, atau seret (hanya di area kontrol game).
    const controls = document.querySelector('.game-controls');
    if (controls) ['contextmenu', 'selectstart', 'dragstart'].forEach(type => controls.addEventListener(type, e => e.preventDefault()));
    if (D.jump) D.jump.addEventListener('click', () => { if (!dialogOpen()) jump(); });
    if (D.interact) D.interact.addEventListener('click', () => { const near = nearestStation(); if (near) openStation(near.id); });
    if (D.fullscreen) {
      if (!fullscreenSupported()) D.fullscreen.hidden = true;
      D.fullscreen.addEventListener('click', toggleFullscreen);
      document.addEventListener('fullscreenchange', syncFullscreenButton);
      document.addEventListener('webkitfullscreenchange', syncFullscreenButton);
    }
    if (window.ResizeObserver) new ResizeObserver(resize).observe(D.viewport);
    else window.addEventListener('resize', resize);
    S.mounted = true;
    resize();
    Q.skipUntil = performance.now() + 2500; // decode aset awal bukan ukuran kemampuan perangkat
    S.cam = clamp(S.att.x - S.viewW * (S.w < 760 ? 0.45 : 0.66), 0, Math.max(0, W - S.viewW));
    window.requestAnimationFrame(loop);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { /* teks canvas otomatis memakai fon begitu siap */ });
    return true;
  }

  function attract() {
    if (!mount()) return false;
    if (S.mode === 'idle') S.mode = 'attract';
    // Sambutan sebelum isi nama (alur 2026-12-11): selesai sambutan → kembali ke taman latar layar judul.
    else if (S.mode === 'cutscene') fadeTo(() => { S.mode = 'attract'; S.speaker = null; D.root.classList.remove('is-cutscene'); }, '#160f20');
    return true;
  }

  // Adegan sambutan: kamera menuju pelaminan malam hari, sebelum permainan dimulai.
  function cutscene(options) {
    options = options || {};
    if (!mount()) return false;
    if (options.name) S.name = String(options.name).trim().slice(0, 48) || 'Tamu';
    const enter = () => {
      S.mode = 'cutscene'; S.cutT = 0; S.speaker = null;
      const st = coupleStation();
      applyView();
      S.cam = clamp((st ? st.x : W - 700) - S.viewW / 2, 0, Math.max(0, W - S.viewW));
      D.root.classList.add('is-cutscene');
    };
    if (S.mode === 'cutscene') enter(); else fadeTo(enter, '#160f20');
    return true;
  }
  function setSpeaker(who) { S.speaker = who === 'groom' || who === 'bride' || who === 'both' ? who : null; S.hearts = 0; }
  // Efek sambutan di pelaminan: hati / konfeti (kembang api kecil). Tanpa efek bila gerak dikurangi.
  function fx(kind) {
    const st = coupleStation();
    if (!st || REDUCED) return;
    if (kind === 'hearts') hearts(st.x, BASE - 230, 8);
    else if (kind === 'confetti') { firework(st.x - 220); firework(st.x + 220); }
  }

  function init(options) {
    options = options || {};
    if (!mount()) return false;
    S.name = String(options.name || 'Tamu').trim().slice(0, 48) || 'Tamu';
    S.avatar = options.avatar === 'female' ? 'female' : 'male';
    loadSheet(S.avatar);
    S.speaker = null;
    // Tamu yang kembali langsung dibawa ke pos berikutnya (dipakai oleh start() lewat pendingStation).
    if (options.resumeAt && STATIONS.some(st => st.id === options.resumeAt)) S.pendingStation = options.resumeAt;
    D.root.classList.add('is-playing');
    if (D.marker) D.marker.remove();
    const menu = document.getElementById('journey-menu');
    if (menu) {
      menu.querySelectorAll('[data-station]').forEach(btn => {
        const st = STATIONS.find(item => item.id === btn.dataset.station);
        if (st) btn.style.left = (st.x / W * 100).toFixed(2) + '%';
      });
      D.marker = document.createElement('span');
      D.marker.className = 'journey-marker journey-marker--' + S.avatar;
      D.marker.setAttribute('aria-hidden', 'true');
      menu.append(D.marker);
    }
    const start = () => {
      S.mode = 'play';
      D.root.classList.remove('is-cutscene');
      applyView();
      S.p.x = 60; S.p.y = 0; S.p.vy = 0; S.p.facing = 1;
      S.p.target = { x: GATE_X + 170, then: () => say('Bismillah, ayo jalan!', 2.4) };
      S.nearId = undefined;
      snapCam(S.p.x + 200);
      updateLocation();
      if (S.pendingStation) { const id = S.pendingStation; S.pendingStation = null; window.setTimeout(() => goToStation(id, false), 50); }
      window.setTimeout(() => toast('Wilujeng sumping, ' + S.name + '! ' + (COARSE ? 'Ketuk tanah untuk berjalan.' : 'Klik tanah untuk berjalan.'), 4200), REDUCED ? 0 : 500);
      if (COARSE && S.h > S.w) window.setTimeout(() => toast('Tip: miringkan ponselmu agar tamannya terlihat lebih luas.', 4200), 5200);
    };
    if (S.mode === 'play') start(); else fadeTo(start, S.mode === 'cutscene' ? '#160f20' : '#fbf5e8');
    window.setTimeout(() => { S.armed = true; }, 400);
    D.viewport.focus({ preventScroll: true });
    return true;
  }

  /* ---------- Keyboard global ---------- */
  document.addEventListener('keydown', e => {
    if (S.mode !== 'play' || dialogOpen() || isInput(e.target)) return;
    const key = e.key.toLowerCase();
    if (['arrowleft', 'arrowright', 'a', 'd'].includes(key)) {
      e.preventDefault(); heldKeys.add(key);
    } else if ((key === ' ' || key === 'arrowup' || key === 'w') && !e.repeat) {
      if (key === ' ' && e.target.closest && e.target.closest('button, a, summary')) return;
      e.preventDefault(); jump();
    } else if ((key === 'e' || key === 'enter') && !e.repeat) {
      if (e.target.closest && e.target.closest('button, a, summary')) return;
      const near = nearestStation();
      if (near) { e.preventDefault(); openStation(near.id); }
    } else if (key === 'f' && !e.repeat && fullscreenSupported()) {
      toggleFullscreen();
    }
  });
  document.addEventListener('keyup', e => heldKeys.delete(e.key.toLowerCase()));
  document.addEventListener('station-visited', e => { if (e.detail && e.detail.id) flagVisited(e.detail.id); });
  window.addEventListener('blur', clearMovement);

  // Hentikan sementara gambar dunia (misalnya saat film intro diputar ulang di atasnya).
  function pause(on) { S.paused = !!on; }

  // debug(): baca-saja untuk pengukuran (posisi pemain tidak boleh bergantung pada FPS).
  window.WeddingGame = { init, attract, cutscene, setSpeaker, fx, focusStation, pause, setProgress, salam, salamEnd, debug: () => ({ x: S.p.x, tier: S.tier, scale: S.dpr }) };
}());
