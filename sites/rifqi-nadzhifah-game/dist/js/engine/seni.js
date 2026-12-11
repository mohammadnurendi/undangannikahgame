// Seni bersama: primitif gambar, tanaman, ornamen Sunda, pelaminan, dan teks di atas kepala.
// Dipakai oleh dunia game (game.js) dan film intro (film.js) supaya gayanya satu.
// Semua fungsi menggambar dalam satuan dunia; pemanggil yang mengatur transformasi kanvas.
(function () {
  'use strict';
  // Inisial pengantin untuk monogram pelaminan, dari nama panggilan (config.js / Konten Undangan).
  const COUPLE = (window.WEDDING_CONFIG && window.WEDDING_CONFIG.couple) || {};
  const initial = (person, fallback) => ((person && typeof person.shortName === 'string' && person.shortName.trim()) || fallback).charAt(0).toUpperCase();
  const MONOGRAM = initial(COUPLE.bride, 'Nazhifa') + '&' + initial(COUPLE.groom, 'Yadul');

  const TAU = Math.PI * 2;
  const OUT = '#5a3d29';
  const SERIF = '"Lilita One", "Fredoka", system-ui, sans-serif';
  const SANS = 'Fredoka, "Segoe UI", system-ui, sans-serif';
  const REDUCED = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const smooth = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
  const hash = n => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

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

  /* ---------- Primitif ---------- */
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

  // Titik cahaya diteruskan ke mesin yang sedang menggambar (game atau film).
  const Art = { glowSink: null };
  function glow(x, y, r, kind, a) { if (Art.glowSink) Art.glowSink(x, y, r, kind, a); }

  /* ---------- Ornamen ---------- */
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
  function drawTree(c, o, x, y, s, t) {
    const sway = REDUCED ? 0 : Math.sin(t * 0.8 + o.seed) * 0.012 + o.shake * Math.sin(t * 28) * 0.05;
    c.save(); c.translate(x, y); c.scale(s, s); c.rotate(sway);
    if (o.type !== 'bush') shadow(c, 0, 2, 70);
    TREE_DRAW[o.type](c, o, t);
    c.restore();
  }

  /* ---------- Bangunan & lanskap ---------- */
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
  function volcano(c, x, base, w, h) {
    c.moveTo(x - w / 2, base);
    c.bezierCurveTo(x - w * 0.26, base - h * 0.32, x - w * 0.12, base - h * 0.94, x - w * 0.055, base - h);
    c.quadraticCurveTo(x, base - h * 1.03, x + w * 0.05, base - h * 0.98);
    c.bezierCurveTo(x + w * 0.12, base - h * 0.9, x + w * 0.26, base - h * 0.32, x + w / 2, base);
    c.closePath();
  }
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

  /* ---------- Lanskap berlapis (bukit sawah, deret pohon, tanah & jalan setapak, rumput depan) ---------- */
  const GY = 600;  // garis pijak tokoh
  const H = 720;   // tinggi desain dunia
  function hillY(x) { return 470 + 24 * Math.sin(x / 320) + 13 * Math.sin(x / 127 + 2) + 7 * Math.sin(x / 53 + 1); }
  // part: 'body' (bukit & pematang, statis: boleh di-cache) atau 'deco' (saung & palem yang bergoyang); kosong = semuanya.
  function hills(c, x0, x1, t, part) {
    if (part !== 'deco') hillsBody(c, x0, x1);
    if (part === 'body') return;
    for (let i = Math.floor(x0 / 170); i <= Math.ceil(x1 / 170); i++) {
      const x = i * 170 + hash(i) * 110;
      const r = hash(i + 5.3);
      if (r > 0.86) hut(c, x, hillY(x) + 8, 0.7, '#8c9d74');
      else if (r > 0.42) palm(c, x, hillY(x) + 8, 0.5 + hash(i * 2.2) * 0.2, '#86a472', t);
    }
  }
  function hillsBody(c, x0, x1) {
    // Titik sampel pada kelipatan tetap: potongan (tile) yang bersebelahan tersambung tanpa sambungan terlihat.
    x0 = Math.floor(x0 / 120) * 120; // KPK langkah badan (20) & pematang (24)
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
  }
  function treeline(c, x0, x1) {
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
  function ground(c, x0, x1) {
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
  function grassFront(c, x0, x1, t) {
    for (let i = Math.floor(x0 / 64); i <= Math.ceil(x1 / 64); i++) {
      const x = i * 64 + hash(i * 9.1) * 40, y = H + 4 + hash(i * 1.1) * 26;
      const sw = REDUCED ? 0 : Math.sin(t * 1.6 + x * 0.01) * 6;
      for (let b = 0; b < 6; b++) {
        const bx = x + (b - 2.5) * 6, h = 34 + hash(i + b) * 34;
        c.beginPath(); c.moveTo(bx - 4, y); c.quadraticCurveTo(bx + sw * 0.4, y - h * 0.6, bx + sw + (b - 2.5) * 5, y - h); c.quadraticCurveTo(bx + sw * 0.4 + 2, y - h * 0.5, bx + 4, y);
        c.fillStyle = b % 2 ? '#6b9150' : '#80a862'; c.fill();
      }
      if (hash(i * 4.4) > 0.72) flower5(c, x + 4, y - 50 + sw * 0.3, 8, hash(i) > 0.5 ? '#fffaf0' : '#f3a6b8', '#f2c94c', i);
    }
  }

  /* ---------- Pelaminan (gebyok, tirai, panggung, monogram; bunga & lampion di depan) ---------- */
  function pelaminanBack(c) {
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
    c.beginPath();
    for (let x = -286; x <= 286; x += 28) for (let y = -406; y <= -40; y += 28) { c.moveTo(x + 2.2, y); c.arc(x, y, 2.2, 0, TAU); }
    c.fillStyle = 'rgba(240,210,140,.6)'; c.fill();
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
    // monogram inisial nama panggilan (Nazhifa & Yadul → N&Y) di latar pelaminan
    c.save(); c.translate(0, -318);
    circle(c, 0, 0, 58); c.fillStyle = 'rgba(255,240,205,.16)'; c.fill();
    circle(c, 0, 0, 50); c.strokeStyle = '#e3bf73'; c.lineWidth = 3; c.stroke();
    circle(c, 0, 0, 43); c.strokeStyle = 'rgba(227,191,115,.6)'; c.lineWidth = 1.5; c.stroke();
    for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; diamond(c, Math.cos(a) * 58, Math.sin(a) * 58, 4, '#e3bf73'); }
    c.font = '400 34px ' + SERIF; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.lineWidth = 5; c.strokeStyle = '#6b4320'; c.strokeText(MONOGRAM, 0, 2);
    c.fillStyle = '#ffe9b0'; c.fillText(MONOGRAM, 0, 2);
    c.restore();
  }
  function pelaminanFront(c, t) {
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
  function speech(c, x, y, text, alpha, minX, maxX) {
    c.save(); c.globalAlpha = alpha;
    c.font = '500 15px ' + SANS;
    const words = text.split(' ');
    const lines = [];
    let cur = '';
    words.forEach(wd => { const test = cur ? cur + ' ' + wd : wd; if (c.measureText(test).width > 190 && cur) { lines.push(cur); cur = wd; } else cur = test; });
    if (cur) lines.push(cur);
    const w = Math.max(...lines.map(l => c.measureText(l).width)) + 28, h = lines.length * 20 + 16;
    const bx = clamp(x - w / 2, minX, maxX - w);
    rr(c, bx, y - h - 9, w, h, 12); c.fillStyle = '#3b2414'; c.fill();
    rr(c, bx, y - h - 12, w, h, 12); fs(c, '#fff8e6', '#3b2414', 2.5);
    c.beginPath(); c.moveTo(x - 8, y - 13.5); c.lineTo(x, y - 1); c.lineTo(x + 8, y - 13.5); c.fillStyle = '#fff8e6'; c.fill();
    c.beginPath(); c.moveTo(x - 8, y - 12.5); c.lineTo(x, y - 1); c.lineTo(x + 8, y - 12.5); c.strokeStyle = '#3b2414'; c.lineWidth = 2.5; c.stroke();
    c.fillStyle = '#3b2414'; c.textAlign = 'center'; c.textBaseline = 'middle';
    lines.forEach((l, i) => c.fillText(l, bx + w / 2, y - h - 12 + 18 + i * 20));
    c.restore();
  }

  Object.assign(Art, {
    TAU, OUT, SERIF, SANS, REDUCED, clamp, lerp, smooth, hash, seeded, hexRgb, ramp, nramp, qpt,
    rr, fs, ell, circle, line, shadow, diamond, heartPath, flower5, glow,
    bamboo, lantern, garland, janurTassel, flowerClump, pot,
    treeKamboja, treeBanana, treeRound, treeBamboo, bush, drawTree,
    roofSunda, volcano, palm, hut, moonSprite, glowSprite, hillY, hills, treeline, ground, grassFront,
    pelaminanBack, pelaminanFront, fitText, nameTag, speech
  });
  window.WeddingArt = Art;
}());
