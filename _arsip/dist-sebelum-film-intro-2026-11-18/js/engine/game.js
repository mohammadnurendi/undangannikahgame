// Dunia game layar penuh — Rifqi & Nadzhifah.
// Seluruh pemandangan digambar langsung di <canvas> (parallax berlapis, langit yang
// berganti pagi → senja → malam, partikel, cahaya). Papan pos tetap berupa <button>
// agar bisa dipakai lewat keyboard dan pembaca layar.
(function () {
  'use strict';

  /* =========================================================
     Konstanta & utilitas
     ========================================================= */
  const H = 720;           // tinggi desain (unit dunia)
  const GY = 600;          // garis pijak karakter
  const BASE = GY - 40;    // garis dasar bangunan pos (di belakang jalan)
  const W = 5800;          // panjang dunia
  const SPEED = 285;
  const NEAR = 175;
  const TAU = Math.PI * 2;
  const OUT = '#5a3d29';
  const SERIF = '"Lilita One", "Fredoka", system-ui, sans-serif';
  const SANS = 'Fredoka, "Segoe UI", system-ui, sans-serif';
  const STATIONS = (window.WEDDING_STATIONS || []).map(item => Object.assign({ wind: 0, pulse: 0, hover: 0 }, item));
  const ANIM = window.WEDDING_ANIMATION_DATA || {};
  const REDUCED = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const COARSE = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const smooth = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
  const hash = n => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
  const pick = list => list[Math.floor(Math.random() * list.length)];

  function seeded(seed) {
    return function () {
      seed = (seed + 0x6D2B79F5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function hexRgb(c) { const n = parseInt(c.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
  function ramp(stops) {
    const list = stops.map(([t, c]) => [t, hexRgb(c)]);
    return function (t) {
      let i = 1;
      while (i < list.length - 1 && t > list[i][0]) i++;
      const a = list[i - 1], b = list[i];
      const u = clamp((t - a[0]) / ((b[0] - a[0]) || 1), 0, 1);
      return 'rgb(' + Math.round(lerp(a[1][0], b[1][0], u)) + ',' + Math.round(lerp(a[1][1], b[1][1], u)) + ',' + Math.round(lerp(a[1][2], b[1][2], u)) + ')';
    };
  }
  function nramp(stops) {
    return function (t) {
      let i = 1;
      while (i < stops.length - 1 && t > stops[i][0]) i++;
      const a = stops[i - 1], b = stops[i];
      return lerp(a[1], b[1], clamp((t - a[0]) / ((b[0] - a[0]) || 1), 0, 1));
    };
  }
  function qpt(x0, y0, cx, cy, x1, y1, u) {
    const v = 1 - u;
    return [v * v * x0 + 2 * v * u * cx + u * u * x1, v * v * y0 + 2 * v * u * cy + u * u * y1];
  }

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
  let vignette = null;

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
  function pickLine(n) {
    const atEnd = n.x > 4700;
    let line;
    do { line = pick(NPC_LINES); } while ((atEnd && /ujung jalan|buku tamu/i.test(line)) || line === n.say);
    return line;
  }
  const NPC_LINES = [
    'Wilujeng sumping!', 'Sudah isi buku tamu?', 'Galerinya manis sekali.',
    'Pelaminan ada di ujung jalan, lho.', 'Jangan lupa titip doa, ya.', 'Dekorasinya cantik, masya Allah.',
    'Coba ketuk pohon kambojanya!', 'Sampai jumpa di resepsi!', 'Lampunya nyala kalau sudah senja.'
  ];

  /* =========================================================
     Primitif gambar
     ========================================================= */
  function rr(c, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    c.beginPath();
    c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r);
    c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r);
    c.arcTo(x, y, x + w, y, r);
    c.closePath();
  }
  function fs(c, fill, stroke, lw) {
    if (fill) { c.fillStyle = fill; c.fill(); }
    if (stroke) { c.lineWidth = lw || 2.5; c.strokeStyle = stroke; c.stroke(); }
  }
  function ell(c, x, y, rx, ry, rot) { c.beginPath(); c.ellipse(x, y, Math.abs(rx), Math.abs(ry), rot || 0, 0, TAU); }
  function circle(c, x, y, r) { c.beginPath(); c.arc(x, y, Math.abs(r), 0, TAU); }
  function line(c, x1, y1, x2, y2, col, lw) { c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.strokeStyle = col; c.lineWidth = lw; c.stroke(); }
  function shadow(c, x, y, rx) { ell(c, x, y, rx, rx * 0.085); c.fillStyle = 'rgba(62,44,24,.2)'; c.fill(); }
  function diamond(c, x, y, r, col) { c.beginPath(); c.moveTo(x, y - r); c.lineTo(x + r * 0.8, y); c.lineTo(x, y + r); c.lineTo(x - r * 0.8, y); c.closePath(); c.fillStyle = col; c.fill(); }
  function heartPath(c, x, y, s) {
    c.beginPath();
    c.moveTo(x, y + s * 0.35);
    c.bezierCurveTo(x - s * 1.1, y - s * 0.35, x - s * 0.45, y - s * 1.05, x, y - s * 0.45);
    c.bezierCurveTo(x + s * 0.45, y - s * 1.05, x + s * 1.1, y - s * 0.35, x, y + s * 0.35);
    c.closePath();
  }
  function flower5(c, x, y, r, petal, center, rot) {
    c.fillStyle = petal;
    for (let i = 0; i < 5; i++) {
      const a = rot + i * TAU / 5;
      ell(c, x + Math.cos(a) * r * 0.62, y + Math.sin(a) * r * 0.62, r * 0.62, r * 0.36, a);
      c.fill();
    }
    circle(c, x, y, r * 0.3); c.fillStyle = center; c.fill();
  }
  // Mencatat titik cahaya (dalam koordinat dunia) untuk digambar setelah warna senja.
  const G = { ox: 0, oy: 0 };
  function glow(x, y, r, kind, a) { S.glows.push({ x: G.ox + x, y: G.oy + y, r, kind: kind || 'warm', a: a == null ? 1 : a }); }

  function bamboo(c, x, y0, y1, w, col) {
    rr(c, x - w / 2, y1, w, y0 - y1, w / 2); fs(c, col, OUT, 2);
    line(c, x - w * 0.18, y1 + 5, x - w * 0.18, y0 - 5, 'rgba(255,240,205,.5)', 2);
    c.strokeStyle = 'rgba(90,60,30,.5)'; c.lineWidth = 1.6; c.beginPath();
    for (let y = y0 - 26; y > y1 + 8; y -= 32) { c.moveTo(x - w / 2 + 1, y); c.lineTo(x + w / 2 - 1, y); }
    c.stroke();
  }
  function lantern(c, x, y, t, seed) {
    const a = Math.sin(t * 1.4 + seed * 2) * 0.08;
    c.save(); c.translate(x, y); c.rotate(a);
    line(c, 0, 0, 0, 16, OUT, 1.5);
    rr(c, -7, 13, 14, 5, 2); fs(c, '#6b4a33');
    ell(c, 0, 34, 13, 17); fs(c, '#f5dba0', OUT, 2);
    c.strokeStyle = '#d4a557'; c.lineWidth = 1.3; ell(c, 0, 34, 6, 17); c.stroke();
    line(c, -13, 34, 13, 34, '#d4a557', 1.3);
    rr(c, -7, 49, 14, 5, 2); fs(c, '#6b4a33');
    line(c, 0, 54, 0, 68, '#b8564a', 2.6);
    c.restore();
    glow(x, y + 34, 80, 'warm', 1);
  }
  function garland(c, x1, y1, x2, y2, sag, t, tassels) {
    const cx = (x1 + x2) / 2, cy = Math.max(y1, y2) + sag * 2;
    c.strokeStyle = '#7d9a5c'; c.lineWidth = 2; c.beginPath(); c.moveTo(x1, y1); c.quadraticCurveTo(cx, cy, x2, y2); c.stroke();
    const len = Math.abs(x2 - x1);
    const n = Math.max(4, Math.floor(len / 9));
    for (let i = 0; i <= n; i++) {
      const [px, py] = qpt(x1, y1, cx, cy, x2, y2, i / n);
      circle(c, px, py, i % 6 === 0 ? 4.6 : 3.3);
      c.fillStyle = i % 6 === 0 ? '#f4d77d' : '#fffaf0'; c.fill();
      c.strokeStyle = 'rgba(150,120,80,.55)'; c.lineWidth = 0.8; c.stroke();
    }
    if (tassels) {
      for (let i = 1; i < tassels; i++) {
        const [px, py] = qpt(x1, y1, cx, cy, x2, y2, i / tassels);
        const sw = Math.sin(t * 1.6 + i) * 3;
        for (let j = 1; j <= 5; j++) {
          circle(c, px + sw * j / 5, py + j * 6.5, 2.8); c.fillStyle = '#fffaf0'; c.fill();
        }
        circle(c, px + sw, py + 38, 3.6); c.fillStyle = '#f4d77d'; c.fill();
      }
    }
  }
  function janurTassel(c, x, y, t, seed, len) {
    len = len || 70;
    for (let i = 0; i < 9; i++) {
      const sw = Math.sin(t * 1.5 + seed + i * 0.6) * 7;
      const dx = (i - 4) * 4.2;
      c.strokeStyle = i % 2 ? '#ead27a' : '#d6b551';
      c.lineWidth = 3.2;
      c.beginPath(); c.moveTo(x + dx * 0.3, y);
      c.quadraticCurveTo(x + dx + sw * 0.5, y + len * 0.5, x + dx * 1.4 + sw, y + len * (0.8 + (i % 3) * 0.1));
      c.stroke();
    }
    diamond(c, x, y + 4, 11, '#e9cf6f');
    c.strokeStyle = '#b9963f'; c.lineWidth = 1.2; c.beginPath(); c.moveTo(x, y - 7); c.lineTo(x, y + 15); c.stroke();
  }
  function flowerClump(c, x, y, s, palette, seed) {
    c.save(); c.translate(x, y); c.scale(s, s);
    const blobs = [[-22, -16, 18], [0, -24, 21], [22, -15, 17], [-8, -8, 15], [12, -7, 15]];
    blobs.forEach(([bx, by, r]) => { circle(c, bx, by, r + 2.4); c.fillStyle = OUT; c.fill(); });
    blobs.forEach(([bx, by, r]) => { circle(c, bx, by, r); c.fillStyle = '#6f9a59'; c.fill(); });
    blobs.forEach(([bx, by, r]) => { circle(c, bx - r * 0.25, by - r * 0.3, r * 0.55); c.fillStyle = '#87b06c'; c.fill(); });
    for (let i = 0; i < 11; i++) {
      const fx = (hash(seed + i) - 0.5) * 60, fy = -6 - hash(seed + i * 2.3) * 34;
      flower5(c, fx, fy, 5.5, palette[i % palette.length], '#f2c94c', i);
    }
    c.restore();
  }
  function pot(c, x, y, s, v, t) {
    c.save(); c.translate(x, y); c.scale(s, s);
    const sw = Math.sin(t * 1.2 + x) * 0.05;
    const leaf = v === 1 ? '#5f8f55' : '#6f9a59';
    for (let i = 0; i < 6; i++) {
      const a = -Math.PI / 2 + (i - 2.5) * 0.36 + sw;
      ell(c, Math.cos(a) * 24, -40 + Math.sin(a) * 24, 22, 6.5, a); fs(c, leaf, '#3f6640', 1.2);
    }
    const flowers = [['#f3a6b8', '#fffaf0'], ['#fffaf0', '#f6dc85'], ['#f6c26a', '#fff1c4']][v];
    for (let i = 0; i < 5; i++) flower5(c, -18 + i * 9, -58 - (i % 2) * 12 + Math.sin(t + i) * 1.5, 6, flowers[i % 2], '#e5a93c', i);
    c.beginPath(); c.moveTo(-22, -34); c.lineTo(22, -34); c.lineTo(16, 0); c.lineTo(-16, 0); c.closePath(); fs(c, '#c47b55', OUT, 2);
    rr(c, -26, -41, 52, 9, 3); fs(c, '#d8946b', OUT, 2);
    line(c, -14, -20, 14, -20, 'rgba(255,230,200,.45)', 2);
    c.restore();
  }

  /* ---------- Pohon & semak ---------- */
  function treeKamboja(c, o, t) {
    const branches = [[0, 0, 0, -96, 20], [0, -88, -58, -150, 13], [0, -88, 52, -160, 13], [-58, -150, -94, -178, 8], [52, -160, 88, -198, 8], [0, -98, 8, -188, 10]];
    for (let pass = 0; pass < 2; pass++) {
      c.strokeStyle = pass ? '#9c7656' : OUT;
      branches.forEach(([x1, y1, x2, y2, w]) => {
        c.lineWidth = w + (pass ? 0 : 4);
        c.beginPath(); c.moveTo(x1, y1); c.quadraticCurveTo((x1 + x2) / 2 + 9, (y1 + y2) / 2 + 4, x2, y2); c.stroke();
      });
    }
    const tips = [[-94, -180], [88, -200], [8, -192], [-46, -146], [44, -156]];
    tips.forEach(([tx, ty], j) => {
      for (let i = 0; i < 8; i++) {
        const a = i * TAU / 8 + j;
        ell(c, tx + Math.cos(a) * 18, ty + Math.sin(a) * 12, 21, 7.5, a); fs(c, i % 2 ? '#5d8b52' : '#6e9d5d', '#3f6640', 1.1);
      }
      for (let i = 0; i < 4; i++) {
        const a = i * 1.7 + j;
        flower5(c, tx + Math.cos(a) * 12, ty + Math.sin(a) * 9 - 4, 8.5, '#fffaf0', '#f2c94c', a);
      }
    });
  }
  function treeBanana(c, o, t) {
    c.beginPath(); c.moveTo(-13, 0); c.lineTo(-8, -152); c.lineTo(8, -152); c.lineTo(13, 0); c.closePath(); fs(c, '#9db56c', OUT, 2.2);
    line(c, -3, -10, -2, -145, 'rgba(240,250,210,.5)', 2);
    const angles = [-2.75, -2.3, -1.9, -1.45, -1.05, -0.6, -0.25];
    angles.forEach((base, i) => {
      const a = base + Math.sin(t * 1.1 + i + o.seed) * 0.05 + o.shake * Math.sin(t * 25 + i) * 0.12;
      const len = 112 + (i % 3) * 18;
      c.save(); c.translate(0, -148); c.rotate(a);
      if (Math.cos(a) < 0) c.scale(1, -1);
      c.beginPath(); c.moveTo(0, 0);
      c.bezierCurveTo(len * 0.3, -26, len * 0.75, -22, len, 10);
      c.bezierCurveTo(len * 0.7, 16, len * 0.3, 14, 0, 0);
      fs(c, i % 2 ? '#7fae5c' : '#8dba67', '#4e7a3c', 1.6);
      c.beginPath(); c.moveTo(2, 0); c.quadraticCurveTo(len * 0.5, -7, len, 10); c.strokeStyle = '#cfe2a4'; c.lineWidth = 2; c.stroke();
      c.strokeStyle = 'rgba(78,122,60,.6)'; c.lineWidth = 1; c.beginPath();
      for (let k = 0.2; k < 0.95; k += 0.14) { const lx = len * k; c.moveTo(lx, -4); c.lineTo(lx + 8, -16 + k * 8); }
      c.stroke();
      c.restore();
    });
  }
  function treeRound(c, o, t) {
    c.beginPath(); c.moveTo(-15, 0); c.quadraticCurveTo(-10, -70, -16, -128); c.lineTo(16, -128); c.quadraticCurveTo(10, -70, 15, 0); c.closePath(); fs(c, '#94704f', OUT, 2.2);
    const blobs = [[-62, -172, 50], [0, -212, 66], [64, -170, 52], [-34, -128, 44], [38, -126, 46], [0, -158, 58]];
    blobs.forEach(([x, y, r]) => { circle(c, x, y, r + 3); c.fillStyle = OUT; c.fill(); });
    blobs.forEach(([x, y, r]) => { circle(c, x, y, r); c.fillStyle = '#6a9656'; c.fill(); });
    blobs.forEach(([x, y, r]) => { circle(c, x - r * 0.22, y - r * 0.3, r * 0.62); c.fillStyle = '#80ad69'; c.fill(); });
    blobs.forEach(([x, y, r]) => { circle(c, x - r * 0.35, y - r * 0.45, r * 0.25); c.fillStyle = '#9cc581'; c.fill(); });
    for (let i = 0; i < 16; i++) {
      const fx = (hash(o.seed + i) - 0.5) * 190, fy = -140 - hash(o.seed + i * 3.1) * 110;
      circle(c, fx, fy, 4.2); c.fillStyle = i % 3 ? '#f1b7c4' : '#fff4dc'; c.fill();
    }
  }
  function treeBamboo(c, o, t) {
    for (let i = 0; i < 6; i++) {
      const bx = -32 + i * 12;
      const h = 300 + hash(o.seed + i) * 90;
      const lean = (i - 2.5) * 0.07 + Math.sin(t * 0.8 + i * 0.4 + o.seed) * 0.03 + o.shake * Math.sin(t * 22 + i) * 0.08;
      const tx = bx + lean * h, ty = -h;
      for (let pass = 0; pass < 2; pass++) {
        c.strokeStyle = pass ? (i % 2 ? '#a3b763' : '#8faa55') : OUT;
        c.lineWidth = pass ? 6 : 9;
        c.beginPath(); c.moveTo(bx, 0); c.quadraticCurveTo(bx, -h * 0.5, tx, ty); c.stroke();
      }
      for (let u = 0.12; u < 1; u += 0.13) {
        const [nx, ny] = qpt(bx, 0, bx, -h * 0.5, tx, ty, u);
        line(c, nx - 4, ny, nx + 4, ny, '#5f7438', 1.6);
      }
      [0.55, 0.72, 0.88, 1].forEach((u, j) => {
        const [lx, ly] = qpt(bx, 0, bx, -h * 0.5, tx, ty, u);
        for (let k = 0; k < 5; k++) {
          const a = -Math.PI / 2 + (k - 2) * 0.55 + (j % 2 ? 0.4 : -0.4);
          ell(c, lx + Math.cos(a) * 15, ly + Math.sin(a) * 15, 17, 3.6, a); fs(c, k % 2 ? '#7aa452' : '#8cb562', '#4e7a3c', 0.9);
        }
      });
    }
  }
  function bush(c, o, t) {
    const pal = o.variant ? ['#fffaf0', '#fff1d0'] : ['#e889ad', '#f3a6c3', '#d9739c'];
    flowerClump(c, 0, 0, 1.25, pal, o.seed * 10);
  }
  const TREE_DRAW = { kamboja: treeKamboja, banana: treeBanana, round: treeRound, bamboo: treeBamboo, bush };
  const treeBase = o => (o.type === 'bush' ? GY - 54 : GY - 64);
  const TREE_BOX = { kamboja: [110, 230], banana: [130, 270], round: [120, 285], bamboo: [70, 380], bush: [50, 75] };

  function drawTree(c, o, x, y, s, t) {
    const sway = REDUCED ? 0 : Math.sin(t * 0.8 + o.seed) * 0.012 + o.shake * Math.sin(t * 28) * 0.05;
    c.save(); c.translate(x, y); c.scale(s, s); c.rotate(sway);
    if (o.type !== 'bush') shadow(c, 0, 2, 70);
    TREE_DRAW[o.type](c, o, t);
    c.restore();
  }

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
  function roofSunda(c, x, y, scale) {
    c.save(); c.translate(x, y); c.scale(scale, scale);
    c.beginPath(); c.moveTo(-198, 8); c.quadraticCurveTo(-160, -2, -134, -30); c.lineTo(0, -150); c.lineTo(134, -30); c.quadraticCurveTo(160, -2, 198, 8); c.lineTo(178, 15); c.lineTo(-178, 15); c.closePath();
    fs(c, '#6d4a2f', OUT, 2.6);
    c.save(); c.clip();
    c.strokeStyle = '#87613d'; c.lineWidth = 2; c.beginPath();
    for (let i = -11; i <= 11; i++) { c.moveTo(0, -150); c.lineTo(i * 19, 16); }
    c.stroke();
    c.fillStyle = 'rgba(40,24,12,.35)'; c.fillRect(-200, 0, 400, 16);
    c.restore();
    c.beginPath(); c.moveTo(-76, -16); c.lineTo(0, -112); c.lineTo(76, -16); c.closePath(); fs(c, '#c99e69', OUT, 2.2);
    c.save(); c.clip(); c.strokeStyle = '#a77d4e'; c.lineWidth = 1.5; c.beginPath();
    for (let i = -66; i <= 66; i += 11) { c.moveTo(i, -16); c.lineTo(i, -120); }
    c.stroke(); c.restore();
    circle(c, 0, -54, 11); fs(c, '#7a5232', OUT, 1.6);
    c.strokeStyle = '#d7b46b'; c.lineWidth = 1.6; circle(c, 0, -54, 6); c.stroke();
    for (let pass = 0; pass < 2; pass++) {
      c.lineWidth = pass ? 3.4 : 6.5; c.strokeStyle = pass ? '#9a6c42' : OUT;
      c.beginPath(); c.moveTo(0, -146); c.lineTo(-22, -178); c.moveTo(0, -146); c.lineTo(22, -178); c.stroke();
    }
    rr(c, -182, 8, 364, 9, 4); fs(c, '#4f3420');
    c.restore();
  }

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
    shadow(c, 0, 0, 350);
    // panel gebyok berukir
    c.beginPath(); c.moveTo(-300, -40); c.lineTo(-300, -330); c.quadraticCurveTo(-300, -418, -196, -426); c.lineTo(196, -426); c.quadraticCurveTo(300, -418, 300, -330); c.lineTo(300, -40); c.closePath();
    fs(c, '#7f5232', OUT, 3);
    c.save();
    c.beginPath(); c.moveTo(-284, -40); c.lineTo(-284, -326); c.quadraticCurveTo(-284, -404, -194, -410); c.lineTo(194, -410); c.quadraticCurveTo(284, -404, 284, -326); c.lineTo(284, -40); c.closePath();
    const g = c.createLinearGradient(0, -410, 0, -40); g.addColorStop(0, '#b98552'); g.addColorStop(1, '#9a6a40'); c.fillStyle = g; c.fill();
    c.clip();
    c.strokeStyle = 'rgba(232,196,120,.55)'; c.lineWidth = 2; c.beginPath();
    for (let x = -300; x <= 300; x += 28) for (let y = -420; y <= -40; y += 28) {
      c.moveTo(x, y - 12); c.lineTo(x + 12, y); c.lineTo(x, y + 12); c.lineTo(x - 12, y); c.closePath();
    }
    c.stroke();
    for (let x = -286; x <= 286; x += 28) for (let y = -406; y <= -40; y += 28) { circle(c, x, y, 2.2); c.fillStyle = 'rgba(240,210,140,.6)'; c.fill(); }
    c.restore();
    c.strokeStyle = '#e3bf73'; c.lineWidth = 4;
    c.beginPath(); c.moveTo(-284, -40); c.lineTo(-284, -326); c.quadraticCurveTo(-284, -404, -194, -410); c.lineTo(194, -410); c.quadraticCurveTo(284, -404, 284, -326); c.lineTo(284, -40); c.stroke();
    // tirai kiri & kanan
    [-1, 1].forEach(side => {
      c.save(); c.scale(side, 1);
      c.beginPath(); c.moveTo(-332, -440); c.quadraticCurveTo(-250, -380, -170, -432); c.lineTo(-150, -440); c.closePath(); fs(c, '#fbf3e3', '#c9b08a', 1.6);
      c.beginPath(); c.moveTo(-336, -444); c.lineTo(-290, -444); c.quadraticCurveTo(-268, -260, -246, -190); c.quadraticCurveTo(-276, -150, -300, -40); c.lineTo(-340, -40); c.closePath();
      fs(c, '#fbf3e3', '#c9b08a', 1.8);
      c.strokeStyle = 'rgba(201,176,138,.7)'; c.lineWidth = 1.4; c.beginPath();
      c.moveTo(-326, -440); c.quadraticCurveTo(-300, -280, -318, -40); c.moveTo(-308, -440); c.quadraticCurveTo(-284, -280, -260, -196); c.stroke();
      ell(c, -262, -196, 12, 7, 0.3); fs(c, '#d6ae5c', OUT, 1.4);
      c.restore();
    });
    // panggung
    rr(c, -350, -48, 700, 48, 6); fs(c, '#f3e6cc', OUT, 2.5);
    c.fillStyle = '#d9b25e'; c.fillRect(-348, -36, 696, 6);
    for (let x = -330; x <= 330; x += 30) diamond(c, x, -16, 5, '#e3c98f');
    // monogram R & N di latar pelaminan
    c.save(); c.translate(0, -318);
    circle(c, 0, 0, 58); c.fillStyle = 'rgba(255,240,205,.16)'; c.fill();
    circle(c, 0, 0, 50); c.strokeStyle = '#e3bf73'; c.lineWidth = 3; c.stroke();
    circle(c, 0, 0, 43); c.strokeStyle = 'rgba(227,191,115,.6)'; c.lineWidth = 1.5; c.stroke();
    for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; diamond(c, Math.cos(a) * 58, Math.sin(a) * 58, 4, '#e3bf73'); }
    c.font = '400 34px ' + SERIF; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.lineWidth = 5; c.strokeStyle = '#6b4320'; c.strokeText('R&N', 0, 2);
    c.fillStyle = '#ffe9b0'; c.fillText('R&N', 0, 2);
    c.restore();
    // pengantin duduk (sprite idle)
    if (coupleImage) {
      const sc = COUPLE_SC, fw = 768, fh = 512;
      let frame = 0;
      const cycle = (S.t * 1000) % 4540;
      if (st.blink > 0) frame = 2;
      else frame = cycle < 2200 ? 0 : cycle < 2320 ? 1 : cycle < 2440 ? 2 : 3;
      const bob = REDUCED ? 0 : Math.sin(S.t * 1.6) * 1.2;
      const k = coupleImage.naturalWidth / (fw * 2);
      c.drawImage(coupleImage, (frame % 2) * fw * k, Math.floor(frame / 2) * fh * k, fw * k, fh * k, -fw * sc / 2, -46 - 465 * sc + bob, fw * sc, fh * sc);
      if (S.mode === 'cutscene' && S.speaker) {
        const sx = (S.speaker === 'groom' ? -0.17 : 0.17) * fw * sc;
        const hy = -46 - 465 * sc + fh * sc * 0.32;
        const pulse = 0.75 + Math.sin(S.t * 5) * 0.12;
        glow(sx, hy + 30, 150, 'warm', 0.32 * pulse);
      }
    }
    // bunga berdiri
    [-1, 1].forEach(side => {
      const x = side * 330;
      rr(c, x - 4, -240, 8, 240, 3); fs(c, '#d6ae5c', OUT, 1.6);
      rr(c, x - 22, -12, 44, 12, 4); fs(c, '#d6ae5c', OUT, 1.6);
      c.save(); c.translate(x, -250);
      for (let i = 0; i < 7; i++) { const a = -Math.PI / 2 + (i - 3) * 0.45; ell(c, Math.cos(a) * 40, Math.sin(a) * 30 + 20, 26, 8, a); fs(c, '#6f9a59', '#3f6640', 1.2); }
      const blooms = [[-24, -6, 15, '#fffaf0'], [0, -20, 17, '#f7d9cf'], [24, -6, 15, '#fffaf0'], [-12, 10, 13, '#f3c2b2'], [12, 10, 13, '#fff1d6'], [0, 2, 12, '#fffaf0']];
      blooms.forEach(([bx, by, r, col]) => { circle(c, bx, by, r); fs(c, col, '#c9a98a', 1.4); circle(c, bx, by, r * 0.45); c.strokeStyle = 'rgba(200,160,130,.6)'; c.lineWidth = 1.2; c.stroke(); });
      for (let i = 0; i < 5; i++) { const a = i * 1.3; line(c, Math.cos(a) * 18, Math.sin(a) * 14 + 26, Math.cos(a) * 22, Math.sin(a) * 18 + 50 + i * 4, '#f4e6c8', 2); }
      c.restore();
    });
    garland(c, -300, -428, 300, -428, 18, t, 9);
    lantern(c, -240, -426, t, 3); lantern(c, 240, -426, t, 4);
    glow(0, -180, 330, 'warm', 0.55);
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
  let MOON = null;
  function moonSprite() {
    if (MOON) return MOON;
    const cv = document.createElement('canvas'); cv.width = cv.height = 120;
    const x = cv.getContext('2d');
    x.beginPath(); x.arc(60, 60, 52, 0, TAU); x.fillStyle = '#fdf3d6'; x.fill();
    x.globalCompositeOperation = 'destination-out';
    x.beginPath(); x.arc(84, 46, 46, 0, TAU); x.fill();
    MOON = cv;
    return cv;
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
  function volcano(c, x, base, w, h) {
    c.moveTo(x - w / 2, base);
    c.bezierCurveTo(x - w * 0.26, base - h * 0.32, x - w * 0.12, base - h * 0.94, x - w * 0.055, base - h);
    c.quadraticCurveTo(x, base - h * 1.03, x + w * 0.05, base - h * 0.98);
    c.bezierCurveTo(x + w * 0.12, base - h * 0.9, x + w * 0.26, base - h * 0.32, x + w / 2, base);
    c.closePath();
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

  function hillY(x) { return 470 + 24 * Math.sin(x / 320) + 13 * Math.sin(x / 127 + 2) + 7 * Math.sin(x / 53 + 1); }
  function palm(c, x, y, s, col, t) {
    c.save(); c.translate(x, y); c.scale(s, s);
    c.strokeStyle = col; c.lineWidth = 6; c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(10, -60, 4, -120); c.stroke();
    c.fillStyle = col;
    for (let i = 0; i < 7; i++) {
      const a = -Math.PI / 2 + (i - 3) * 0.5 + Math.sin(t + i) * 0.03;
      c.save(); c.translate(4, -120); c.rotate(a);
      if (Math.cos(a) < 0) c.scale(1, -1);
      c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(30, -14, 62, 10); c.quadraticCurveTo(30, -2, 0, 0); c.fill();
      c.restore();
    }
    c.restore();
  }
  function hut(c, x, y, s, col) {
    c.save(); c.translate(x, y); c.scale(s, s); c.fillStyle = col;
    c.fillRect(-18, -24, 36, 24);
    c.beginPath(); c.moveTo(-30, -20); c.lineTo(0, -48); c.lineTo(30, -20); c.closePath(); c.fill();
    c.restore();
  }
  function drawHills(c) {
    setT(c, 0.28);
    const x0 = S.cam * 0.28 - 60, x1 = x0 + S.viewW + 120;
    c.beginPath(); c.moveTo(x0, H + 400);
    for (let x = x0; x <= x1 + 20; x += 20) c.lineTo(x, hillY(x));
    c.lineTo(x1 + 20, H + 400); c.closePath();
    const g = c.createLinearGradient(0, 440, 0, 620); g.addColorStop(0, '#bcd39b'); g.addColorStop(1, '#a0bd82');
    c.fillStyle = g; c.fill();
    c.save(); c.clip();
    for (let j = 1; j <= 11; j++) {
      c.beginPath();
      for (let x = x0; x <= x1 + 24; x += 24) {
        const y = hillY(x) + j * 12 + 3 * Math.sin(x / 70 + j * 1.7);
        if (x === x0) c.moveTo(x, y); else c.lineTo(x, y);
      }
      c.strokeStyle = 'rgba(214,232,172,.9)'; c.lineWidth = 2.4; c.stroke();
      c.translate(0, 2.2); c.strokeStyle = 'rgba(132,166,104,.55)'; c.lineWidth = 1.2; c.stroke(); c.translate(0, -2.2);
    }
    c.restore();
    for (let i = Math.floor(x0 / 170); i <= Math.ceil(x1 / 170); i++) {
      const x = i * 170 + hash(i) * 110;
      const r = hash(i + 5.3);
      if (r > 0.86) hut(c, x, hillY(x) + 8, 0.7, '#8c9d74');
      else if (r > 0.42) palm(c, x, hillY(x) + 8, 0.5 + hash(i * 2.2) * 0.2, '#86a472', S.t);
    }
  }
  function drawTreeline(c) {
    setT(c, 0.45);
    const x0 = S.cam * 0.45 - 80, x1 = x0 + S.viewW + 160;
    c.beginPath(); c.rect(x0, 530, x1 - x0, 400);
    for (let i = Math.floor(x0 / 36); i <= Math.ceil(x1 / 36); i++) {
      const x = i * 36, r = 24 + hash(i * 7.1) * 30, y = 532 - hash(i * 3.3) * 26;
      c.moveTo(x + r, y); c.arc(x, y, r, 0, TAU);
    }
    c.fillStyle = '#8bae74'; c.fill();
    c.beginPath();
    for (let i = Math.floor(x0 / 36); i <= Math.ceil(x1 / 36); i++) {
      const x = i * 36, r = 24 + hash(i * 7.1) * 30, y = 532 - hash(i * 3.3) * 26;
      c.moveTo(x - r * 0.25 + r * 0.5, y - r * 0.3); c.arc(x - r * 0.25, y - r * 0.3, r * 0.5, 0, TAU);
    }
    c.fillStyle = 'rgba(166,198,138,.7)'; c.fill();
  }
  function drawBackTrees(c) {
    setT(c, 0.7);
    const x0 = S.cam * 0.7 - 250, x1 = x0 + S.viewW + 500;
    const types = ['bamboo', 'round', 'kamboja', 'banana'];
    for (let i = Math.floor(x0 / 210); i <= Math.ceil(x1 / 210); i++) {
      if (hash(i * 2.1) < 0.22) continue;
      const o = BACK_CACHE[i] || (BACK_CACHE[i] = { type: types[Math.floor(hash(i * 1.3) * 4)], seed: hash(i) * 10, shake: 0, back: true, x: i * 210 + hash(i * 4.4) * 100, s: 0.6 + hash(i * 5.1) * 0.14 });
      drawTree(c, o, o.x, 560, o.s, S.t);
    }
  }
  const BACK_CACHE = {};
  function haze(c, a) {
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.globalCompositeOperation = 'source-atop';
    c.globalAlpha = a; c.fillStyle = SKY_LOW(S.tod); c.fillRect(0, 0, C.land.width, C.land.height);
    c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
  }

  function drawGround(c) {
    setT(c, 1);
    const x0 = S.cam - 30, x1 = S.cam + S.viewW + 30;
    const g = c.createLinearGradient(0, GY - 70, 0, H + 60);
    g.addColorStop(0, '#b3cb8b'); g.addColorStop(1, '#93b26f');
    c.fillStyle = g; c.fillRect(x0, GY - 68, x1 - x0, H + 500);
    c.fillStyle = '#a5c17e';
    c.beginPath();
    for (let i = Math.floor(x0 / 22); i <= Math.ceil(x1 / 22); i++) {
      const x = i * 22 + hash(i) * 8, h = 8 + hash(i * 1.9) * 9;
      c.moveTo(x - 6, GY - 66); c.lineTo(x, GY - 66 - h); c.lineTo(x + 6, GY - 66);
    }
    c.fill();
    // jalan setapak
    c.fillStyle = '#d2b48a'; c.fillRect(x0, GY - 40, x1 - x0, 8);
    c.fillStyle = '#ead6b0'; c.fillRect(x0, GY - 33, x1 - x0, 68);
    c.fillStyle = '#c4a57a'; c.fillRect(x0, GY + 35, x1 - x0, 7);
    c.fillStyle = 'rgba(255,248,230,.45)'; c.fillRect(x0, GY - 32, x1 - x0, 5);
    for (let i = Math.floor(x0 / 44); i <= Math.ceil(x1 / 44); i++) {
      const x = i * 44 + hash(i) * 22, y = GY - 22 + hash(i * 1.7) * 48, r = 7 + hash(i * 2.3) * 9;
      ell(c, x, y + 1.5, r, r * 0.42); c.fillStyle = 'rgba(160,130,90,.35)'; c.fill();
      ell(c, x, y, r, r * 0.42); c.fillStyle = '#dcc49c'; c.fill();
      ell(c, x - r * 0.2, y - r * 0.12, r * 0.5, r * 0.18); c.fillStyle = 'rgba(255,248,230,.6)'; c.fill();
    }
    // rumput depan
    c.fillStyle = 'rgba(122,156,92,.5)';
    for (let i = Math.floor(x0 / 31); i <= Math.ceil(x1 / 31); i++) {
      const x = i * 31 + hash(i * 3.7) * 20, y = GY + 60 + hash(i * 5.9) * 70;
      c.beginPath(); c.moveTo(x - 4, y); c.lineTo(x - 1, y - 9); c.lineTo(x + 1, y); c.lineTo(x + 4, y - 7); c.lineTo(x + 6, y); c.fill();
    }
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
    TREES.forEach(o => { if (o.x > x0 && o.x < x1 && o.type !== 'bush') drawTree(c, o, o.x, treeBase(o), o.s, S.t); });
    TREES.forEach(o => { if (o.x > x0 && o.x < x1 && o.type === 'bush') drawTree(c, o, o.x, treeBase(o), o.s, S.t); });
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
  function drawSprite(c, key, img, frame, x, footY, sc, facing, squash) {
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
        const squash = p.land > 0 ? 1 - p.land * 0.08 : breathe;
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
    for (let i = Math.floor(x0 / 64); i <= Math.ceil(x1 / 64); i++) {
      const x = i * 64 + hash(i * 9.1) * 40, y = H + 4 + hash(i * 1.1) * 26;
      const sw = REDUCED ? 0 : Math.sin(S.t * 1.6 + x * 0.01) * 6;
      for (let b = 0; b < 6; b++) {
        const bx = x + (b - 2.5) * 6, h = 34 + hash(i + b) * 34;
        c.beginPath(); c.moveTo(bx - 4, y); c.quadraticCurveTo(bx + sw * 0.4, y - h * 0.6, bx + sw + (b - 2.5) * 5, y - h); c.quadraticCurveTo(bx + sw * 0.4 + 2, y - h * 0.5, bx + 4, y);
        c.fillStyle = b % 2 ? '#6b9150' : '#80a862'; c.fill();
      }
      if (hash(i * 4.4) > 0.72) flower5(c, x + 4, y - 50 + sw * 0.3, 8, hash(i) > 0.5 ? '#fffaf0' : '#f3a6b8', '#f2c94c', i);
    }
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
      const rate = (REDUCED ? 1 : 5) * dt;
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
            const n = REDUCED ? 16 : 46;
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
  const GLOW_SPRITES = {};
  function glowSprite(kind) {
    if (GLOW_SPRITES[kind]) return GLOW_SPRITES[kind];
    const col = { warm: '255,206,120', pink: '255,170,190', white: '255,250,235', firefly: '214,255,140' }[kind] || '255,206,120';
    const cv = document.createElement('canvas'); cv.width = cv.height = 128;
    const x = cv.getContext('2d');
    const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, 'rgba(' + col + ',1)'); g.addColorStop(0.25, 'rgba(' + col + ',.45)'); g.addColorStop(1, 'rgba(' + col + ',0)');
    x.fillStyle = g; x.fillRect(0, 0, 128, 128);
    GLOW_SPRITES[kind] = cv;
    return cv;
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
  function fitText(c, text, max) {
    if (c.measureText(text).width <= max) return text;
    let s = text;
    while (s.length > 1 && c.measureText(s + '…').width > max) s = s.slice(0, -1);
    return s + '…';
  }
  function nameTag(c, x, y, text) {
    c.font = '600 14px ' + SANS;
    const label = fitText(c, text, 150);
    const w = c.measureText(label).width + 24;
    c.beginPath(); c.moveTo(x - 7, y - 4); c.lineTo(x, y + 5); c.lineTo(x + 7, y - 4); c.closePath(); fs(c, '#e8c27a', '#3b2414', 2);
    rr(c, x - w / 2, y - 27, w, 25, 8); fs(c, 'rgba(43,26,14,.92)', '#e8c27a', 2);
    c.fillStyle = '#fff3d6'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(label, x, y - 14);
  }
  function bubble(c, x, y, text, alpha) {
    c.save(); c.globalAlpha = alpha;
    c.font = '500 15px ' + SANS;
    const words = text.split(' ');
    const lines = [];
    let cur = '';
    words.forEach(wd => { const test = cur ? cur + ' ' + wd : wd; if (c.measureText(test).width > 190 && cur) { lines.push(cur); cur = wd; } else cur = test; });
    if (cur) lines.push(cur);
    const w = Math.max(...lines.map(l => c.measureText(l).width)) + 28, h = lines.length * 20 + 16;
    const bx = clamp(x - w / 2, S.cam + 8, S.cam + S.viewW - w - 8);
    rr(c, bx, y - h - 9, w, h, 12); c.fillStyle = '#3b2414'; c.fill();
    rr(c, bx, y - h - 12, w, h, 12); fs(c, '#fff8e6', '#3b2414', 2.5);
    c.beginPath(); c.moveTo(x - 8, y - 13.5); c.lineTo(x, y - 1); c.lineTo(x + 8, y - 13.5); c.fillStyle = '#fff8e6'; c.fill();
    c.beginPath(); c.moveTo(x - 8, y - 12.5); c.lineTo(x, y - 1); c.lineTo(x + 8, y - 12.5); c.strokeStyle = '#3b2414'; c.lineWidth = 2.5; c.stroke();
    c.fillStyle = '#3b2414'; c.textAlign = 'center'; c.textBaseline = 'middle';
    lines.forEach((l, i) => c.fillText(l, bx + w / 2, y - h - 12 + 18 + i * 20));
    c.restore();
  }
  function drawUi(c) {
    setT(c, 1);
    NPCS.forEach(n => {
      if (n.sayUntil > S.t) bubble(c, n.x, GY - 18 - 146 * n.scale, n.say, clamp((n.sayUntil - S.t) * 3, 0, 1));
    });
    if (S.mode === 'play') {
      const p = S.p;
      nameTag(c, p.x, GY + p.y - 160, S.name);
      if (p.say && p.sayUntil > S.t) bubble(c, p.x, GY + p.y - 192, p.say, clamp((p.sayUntil - S.t) * 3, 0, 1));
    }
    if (S.coupleTalk && S.coupleTalk.until > S.t) {
      const st = STATIONS.find(item => item.id === 'couple');
      if (st) bubble(c, st.x, BASE - 236, S.coupleTalk.text, clamp((S.coupleTalk.until - S.t) * 3, 0, 1));
    }
  }

  /* =========================================================
     Render utama
     ========================================================= */
  function render() {
    const m = C.m, l = C.l;
    S.glows.length = 0;
    m.setTransform(1, 0, 0, 1, 0, 0);
    m.globalAlpha = 1; m.globalCompositeOperation = 'source-over';
    drawSky(m); drawClouds(m); drawBirds(m); drawMountains(m);

    l.setTransform(1, 0, 0, 1, 0, 0);
    l.globalAlpha = 1; l.globalCompositeOperation = 'source-over';
    l.clearRect(0, 0, C.land.width, C.land.height);
    l.lineJoin = 'round'; l.lineCap = 'round';
    drawHills(l); haze(l, 0.24);
    drawTreeline(l); haze(l, 0.12);
    drawBackTrees(l); haze(l, 0.1);
    drawGround(l);
    drawFences(l);
    drawPoles(l);
    drawMainTrees(l);
    drawStations(l);
    drawParticles(l, false);
    drawCharacters(l);
    drawButterflies(l);
    drawFront(l);
    drawForeground(l);
    const ta = TINT_A(S.tod);
    if (ta > 0.004) {
      l.setTransform(1, 0, 0, 1, 0, 0);
      l.globalCompositeOperation = 'source-atop'; l.globalAlpha = ta; l.fillStyle = TINT(S.tod);
      l.fillRect(0, 0, C.land.width, C.land.height);
      l.globalAlpha = 1; l.globalCompositeOperation = 'source-over';
    }
    m.setTransform(1, 0, 0, 1, 0, 0);
    m.drawImage(C.land, 0, 0);
    drawGlows(m);
    drawUi(m);
    m.setTransform(1, 0, 0, 1, 0, 0);
    if (!vignette) {
      const w = C.main.width, h = C.main.height;
      vignette = m.createRadialGradient(w / 2, h * 0.55, Math.min(w, h) * 0.35, w / 2, h * 0.55, Math.max(w, h) * 0.78);
      vignette.addColorStop(0, 'rgba(40,24,12,0)'); vignette.addColorStop(1, 'rgba(40,24,12,.28)');
    }
    m.fillStyle = vignette; m.fillRect(0, 0, C.main.width, C.main.height);
    if (S.fade > 0) { m.globalAlpha = smooth(S.fade); m.fillStyle = S.fadeCol; m.fillRect(0, 0, C.main.width, C.main.height); m.globalAlpha = 1; }
    positionSigns();
  }

  /* =========================================================
     Logika
     ========================================================= */
  function isInput(target) { return target && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)); }
  function dialogOpen() {
    return Array.from(document.querySelectorAll('dialog[open]')).some(d => d.getClientRects().length > 0);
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
        hearts(st.x + (S.speaker === 'groom' ? -55 : 55), BASE - 210, 2);
      }
    } else if (S.mode === 'play') {
      updatePlayer(dt);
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
  function updatePlayer(dt) {
    const p = S.p;
    let axis = dialogOpen() ? 0 : movementAxis();
    if (axis) p.target = null;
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
    if (dir) {
      p.facing = dir;
      const fast = p.target && p.target.fast;
      p.x = clamp(p.x + dir * SPEED * (fast ? 1.7 : 1) * dt, 40, W - 40);
    }
    p.moving = p.x !== before;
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
    D.marker.style.left = (x / W * 100).toFixed(2) + '%';
    D.marker.classList.toggle('is-walking', S.mode === 'play' && S.p.moving);
  }

  function openStation(id) {
    if (S.mode !== 'play' || dialogOpen()) return;
    clearMovement();
    S.p.target = null;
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
    const st = STATIONS.find(item => item.id === id);
    if (!st) return false;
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
      b.innerHTML = '<span class="sign-rope" aria-hidden="true"></span><span class="sign-board"><span class="sign-num"></span><span class="sign-title"></span><span class="sign-sub"></span><span class="sign-stamp" aria-hidden="true">Selesai</span></span><span class="sign-hint" aria-hidden="true"></span>';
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
  }
  function positionSigns() {
    if (!D.signs) return;
    const sc = clamp(S.s, 0.62, 1.08);
    D.signs.forEach((b, i) => {
      const st = STATIONS[i], art = ART[st.id];
      const sx = (st.x - S.cam) * S.s;
      const off = sx < -220 || sx > S.w + 220;
      if (off !== b._off) { b._off = off; b.style.visibility = off ? 'hidden' : ''; }
      if (off) return;
      const sy = S.offY + (BASE + (art ? art.sign : -320)) * S.s;
      b.style.transform = 'translate3d(' + sx.toFixed(1) + 'px,' + sy.toFixed(1) + 'px,0) translate(-50%,-100%) scale(' + sc.toFixed(3) + ')';
    });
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
        hit.o.say = pickLine(hit.o); hit.o.sayUntil = S.t + 3; hit.o.pause = 2.5; hit.o.facing = S.p.x >= hit.o.x ? 1 : -1; hit.o.cool = 6;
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
    const stop = e => {
      heldPointers.delete(e.pointerId);
      if (!Array.from(heldPointers.values()).includes(direction)) button.classList.remove('is-held');
    };
    button.addEventListener('pointerup', stop);
    button.addEventListener('pointercancel', stop);
    button.addEventListener('lostpointercapture', stop);
  }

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
    let dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (w * h * dpr * dpr > 4.6e6) dpr = Math.sqrt(4.6e6 / (w * h));
    S.w = w; S.h = h; S.dpr = dpr;
    const portrait = h > w * 1.05;
    const pad = portrait ? Math.min(150, h * 0.15) : 0;
    S.s0 = Math.min((h - pad) / (portrait ? H : h < 520 ? 740 : 800), w / (portrait ? 500 : 620));
    S.off0 = h - pad - H * S.s0;
    applyView();
    [C.main, C.land].forEach(cv => { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); });
    C.main.style.width = w + 'px'; C.main.style.height = h + 'px';
    vignette = null;
    S.cam = clamp(S.cam, 0, Math.max(0, W - S.viewW));
    if (S.last !== null) render();
  }
  function loop(now) {
    window.requestAnimationFrame(loop);
    if (document.hidden) { S.last = null; return; }
    const dt = S.last === null ? 0 : Math.min((now - S.last) / 1000, 0.05);
    S.last = now;
    S.t += dt;
    update(dt);
    render();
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
    buildSigns();
    ['male', 'female', 'groom', 'bride'].forEach(loadSheet);
    loadCouple();

    D.canvas.addEventListener('pointerdown', onPointerDown);
    D.canvas.addEventListener('pointermove', onPointerMove);
    D.canvas.addEventListener('pointerleave', () => { S.pointer = null; });
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    bindMoveButton(D.left, -1);
    bindMoveButton(D.right, 1);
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
    S.cam = clamp(S.att.x - S.viewW * (S.w < 760 ? 0.45 : 0.66), 0, Math.max(0, W - S.viewW));
    window.requestAnimationFrame(loop);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { /* teks canvas otomatis memakai fon begitu siap */ });
    return true;
  }

  function attract() {
    if (!mount()) return false;
    if (S.mode === 'idle') S.mode = 'attract';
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
  function setSpeaker(who) { S.speaker = who === 'groom' || who === 'bride' ? who : null; S.hearts = 0; }

  function init(options) {
    options = options || {};
    if (!mount()) return false;
    S.name = String(options.name || 'Tamu').trim().slice(0, 48) || 'Tamu';
    S.avatar = options.avatar === 'female' ? 'female' : 'male';
    loadSheet(S.avatar);
    S.speaker = null;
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

  window.WeddingGame = { init, attract, cutscene, setSpeaker, focusStation };
}());
