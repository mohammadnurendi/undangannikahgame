// Film intro "Kisah Kami": diputar otomatis begitu undangan dibuka, lalu mengalir ke layar judul.
//
// • Tokohnya sprite chibi yang sama dengan game. Versi SD, santri, dan dewasa dibuat langsung di
//   browser dengan mewarnai ulang pakaian sprite tamu lewat masker (img/masker-tamu-*.png, ±18 KB),
//   jadi tidak ada gambar tokoh baru yang perlu diunduh.
// • Semua latar digambar dengan kode memakai seni bersama (seni.js), senada dengan dunia game.
// • Naskah, durasi tiap bagian, dan warna kostum ada di js/data/cerita.js.
(function () {
  'use strict';

  const A = window.WeddingArt;
  if (!A) return;
  const { TAU, OUT, SERIF, SANS, REDUCED, clamp, lerp, smooth, hash, ramp, nramp, hexRgb, qpt,
    rr, fs, ell, circle, line, shadow, diamond, heartPath, flower5, bamboo, janurTassel,
    drawTree, roofSunda, volcano, moonSprite, glowSprite, hills, treeline, ground, grassFront,
    pelaminanBack, pelaminanFront, nameTag } = A;
  const STORY = window.WEDDING_STORY || {};
  const ANIM = window.WEDDING_ANIMATION_DATA || {};

  const GY = 600;          // garis pijak tokoh (sama dengan game)
  const BASE = 560;        // dasar bangunan di belakang jalan
  const KID = 0.255, TEEN = 0.285, ADULT = 0.31, COUPLE_SC = 0.42;
  const CREAM = '#fff4dc';

  /* =========================================================
     Utilitas
     ========================================================= */
  const seg = (t, a, b) => clamp((t - a) / (b - a), 0, 1);
  const ease = t => { t = clamp(t, 0, 1); return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };
  const easeOut = t => 1 - Math.pow(1 - clamp(t, 0, 1), 3);
  const popIn = t => { t = clamp(t, 0, 1); const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); };
  const bump = (t, a, b) => Math.sin(Math.PI * seg(t, a, b));
  function parseCol(s) {
    if (s[0] === '#') return hexRgb(s);
    const m = s.match(/[\d.]+/g);
    return m ? m.slice(0, 3).map(Number) : [0, 0, 0];
  }
  function mix(a, b, u) {
    const x = parseCol(a), y = parseCol(b);
    return 'rgb(' + Math.round(lerp(x[0], y[0], u)) + ',' + Math.round(lerp(x[1], y[1], u)) + ',' + Math.round(lerp(x[2], y[2], u)) + ')';
  }
  function rgba(col, a) { const x = parseCol(col); return 'rgba(' + x[0] + ',' + x[1] + ',' + x[2] + ',' + a + ')'; }
  function makeCanvas(w, h) { const cv = document.createElement('canvas'); cv.width = w; cv.height = h; return cv; }

  /* Warna langit menurut waktu (0 pagi → 1 malam), sama dengan dunia game */
  const SKY_TOP = ramp([[0, '#8ec3e6'], [0.4, '#7db4de'], [0.66, '#8d8fc6'], [0.86, '#3f4479'], [1, '#1b2250']]);
  const SKY_MID = ramp([[0, '#cfe7f1'], [0.4, '#d6ecf1'], [0.66, '#f4b99c'], [0.86, '#b06d95'], [1, '#4a3b78']]);
  const SKY_LOW = ramp([[0, '#fdf0d8'], [0.4, '#fff5de'], [0.66, '#ffd79c'], [0.86, '#f3a67e'], [1, '#c27a88']]);
  const MTN_FAR = ramp([[0, '#bccfd8'], [0.4, '#b8ccd4'], [0.66, '#d1abb2'], [0.86, '#866897'], [1, '#433c6e']]);
  const MTN_NEAR = ramp([[0, '#98b4bb'], [0.4, '#93b0b6'], [0.66, '#ae8f9d'], [0.86, '#664f7d'], [1, '#302e5a']]);
  const CLOUD = ramp([[0, '#ffffff'], [0.4, '#ffffff'], [0.66, '#ffe0cc'], [0.86, '#e2a7b6'], [1, '#6e6299']]);
  const TINT = ramp([[0, '#ffd9a8'], [0.4, '#ffffff'], [0.66, '#ff9c6b'], [0.86, '#7d4f8f'], [1, '#262a66']]);
  const SUN = ramp([[0, '#fff6dc'], [1, '#ff9f62']]);
  const TINT_A = nramp([[0, 0.06], [0.4, 0], [0.66, 0.13], [0.86, 0.3], [1, 0.44]]);
  const RAIN = { top: '#7f8a98', mid: '#a9b2bb', low: '#d8dad3', cloud: '#b7bfc8', mtn: '#9aa6ad', tint: '#6f7f94' };
  const nightOf = tod => smooth((tod - 0.6) / 0.32);

  const STARS = Array.from({ length: 90 }, (_, i) => ({ x: hash(i * 1.7), y: hash(i * 2.9) * 0.8, r: 0.5 + hash(i * 4.1) * 1.3, sp: 1 + hash(i * 5.3) * 3, ph: hash(i * 6.7) * TAU }));
  const CLOUDS = Array.from({ length: 8 }, (_, i) => ({
    x: i * 340 + hash(i * 3.1) * 160, y: 70 + hash(i * 7.7) * 160, s: 0.6 + hash(i * 5.3) * 0.7,
    puffs: Array.from({ length: 5 }, (_, j) => [(j - 2) * 34 + hash(i * 10 + j) * 14, -hash(i * 20 + j) * 26 - (j % 2) * 10, 26 + hash(i * 30 + j) * 20])
  }));
  const BOKEH = Array.from({ length: 34 }, (_, i) => ({ x: hash(i * 3.3), y: hash(i * 7.1) * 1.2, r: 0.012 + hash(i * 1.9) * 0.05, sp: 0.4 + hash(i * 2.3), tw: 0.6 + hash(i * 8.8) * 1.4, ph: hash(i * 9.4) * TAU }));
  const FIREFLY = Array.from({ length: 26 }, (_, i) => ({ x: hash(i * 2.2), y: hash(i * 3.4), sp: 0.5 + hash(i * 4.6), ph: hash(i * 5.8) * TAU }));

  /* =========================================================
     Naskah
     ========================================================= */
  const DEFAULT_CHAPTERS = {
    sd: { seconds: 7, title: 'Sejak SD', text: 'Sejak SD kami sudah berteman. Belum ada rasa apa-apa, cuma dua bocah yang seru bermain bersama.' },
    lulus: { seconds: 5.6, title: 'Lulus SD', text: 'Lulus SD, kami berpisah untuk melanjutkan pendidikan masing-masing.' },
    pondok: { seconds: 7, title: 'Enam Tahun Mondok', text: 'Enam tahun kami mondok di tempat yang berbeda, sibuk belajar dan mengaji.' },
    sahabat: { seconds: 7, title: 'Kabar Baru', text: 'Selesai mondok, di awal kuliah kami mulai berkabar lagi, berbagi cerita dan pengalaman.' },
    rasa: { seconds: 6.6, title: 'Salah Tingkah', text: 'Sekitar semester empat, obrolan kami makin sering… dan entah kenapa jadi sering salah tingkah.' },
    taaruf: { seconds: 6.4, title: 'Ta’aruf', text: 'Kami memutuskan untuk ta’aruf, saling mengenal dengan niat yang serius.' },
    bersama: { seconds: 6.8, title: 'Mantap Melangkah', text: 'Setelah merasa cocok, kami mantap melangkah ke jenjang yang lebih serius.' },
    nikah: { seconds: 8.6, title: 'Menuju Halal', text: 'Dan kini, dengan izin Allah, kami akan menikah.' }
  };
  function chapter(id) {
    const list = Array.isArray(STORY.chapters) ? STORY.chapters : [];
    return Object.assign({}, DEFAULT_CHAPTERS[id], list.find(ch => ch && ch.id === id) || {});
  }
  const secs = id => clamp(Number(chapter(id).seconds) || DEFAULT_CHAPTERS[id].seconds, 4, 20);
  const ENDING = Object.assign({ title: 'Nazhifa & Yadul', text: 'Dengan penuh syukur, kami mengundangmu hadir di hari bahagia kami.', seconds: 3.6 }, STORY.ending || {});
  const PONDOK = {
    groom: [(STORY.pondok && STORY.pondok.groom && STORY.pondok.groom.line1) || 'Pondok', (STORY.pondok && STORY.pondok.groom && STORY.pondok.groom.line2) || 'Pesantren Putra'],
    bride: [(STORY.pondok && STORY.pondok.bride && STORY.pondok.bride.line1) || 'Pondok', (STORY.pondok && STORY.pondok.bride && STORY.pondok.bride.line2) || 'Pesantren Putri']
  };
  const NAMES = {
    groom: (window.WEDDING_CONFIG && window.WEDDING_CONFIG.couple && window.WEDDING_CONFIG.couple.groom.shortName) || 'Yadul',
    bride: (window.WEDDING_CONFIG && window.WEDDING_CONFIG.couple && window.WEDDING_CONFIG.couple.bride.shortName) || 'Nazhifa'
  };

  /* =========================================================
     Pemeran: sprite tamu yang pakaiannya diwarnai ulang
     ========================================================= */
  // Masker: 4 lapis bertumpuk (rambut/kerudung, baju, celana/rok, sepatu) seukuran sheet sprite tamu.
  const REGION = { rambut: 2, kerudung: 2, baju: 3, celana: 4, rok: 4, sepatu: 5 };
  // Kecerahan dasar tiap bagian pakaian pada sprite asli (dipakai agar bayangan kain tetap terjaga).
  // Angka ini & PECI dihasilkan oleh assets/game-v1/buat-masker-kostum.py.
  const BASE_LUM = { male: { 2: 58.7, 3: 151.8, 4: 68.0, 5: 90.5 }, female: { 2: 231.2, 3: 164.1, 4: 143.5, 5: 52.7 } };
  const COSTUME_BASE = {
    'rifqi-sd': { base: 'male', colors: { baju: '#f7f5f0', celana: '#c62f2b', sepatu: '#3a3433' } },
    'nadzhifah-sd': { base: 'female', colors: { kerudung: '#fbfaf7', baju: '#f7f5f0', rok: '#c62f2b', sepatu: '#3a3433' } },
    'rifqi-santri': { base: 'male', peci: true, colors: { baju: '#f3eee2', celana: '#35624f' } },
    'nadzhifah-santri': { base: 'female', colors: { kerudung: '#f6f3ea', baju: '#7d4a5c', rok: '#7d4a5c' } },
    'rifqi-dewasa': { base: 'male', colors: { baju: '#3d5b88', celana: '#56463b' } },
    'nadzhifah-dewasa': { base: 'female', colors: { kerudung: '#d8a1a5', baju: '#f2e7d4', rok: '#8d6677' } }
  };
  const COSTUMES = {};
  Object.keys(COSTUME_BASE).forEach(id => {
    const own = (STORY.costumes && STORY.costumes[id]) || {};
    COSTUMES[id] = Object.assign({}, COSTUME_BASE[id], { colors: Object.assign({}, COSTUME_BASE[id].colors, own) });
  });
  // Puncak rambut & garis dahi tiap frame sprite tamu laki-laki (px pada frame 240 × 320), untuk peci santri.
  const PECI = [[8, 48], [11, 50], [10, 48], [7, 46], [11, 50], [14, 52], [12, 50], [7, 46]];

  // Wajah foto (js/engine/wajah.js): tokoh film memakai badan tanpa kepala + stiker wajah per ekspresi.
  const FACES = window.WeddingFaces || null;
  const FACE_DATA = FACES && FACES.data;
  const WHO = id => /^(rifqi|groom)/.test(id) ? 'yadul' : /^(nadzhifah|bride)/.test(id) ? 'rahma' : null;
  const FACE_DEFAULT = { yadul: 'laugh', rahma: 'happy' };
  // Efek suara adegan lewat mixer musik (ikut mute/volume; tidak berbunyi sebelum audio diizinkan).
  const sfx = name => { if (window.WeddingMusic) window.WeddingMusic.sfx(name); };
  // Sprite asli (dengan kepala lama) hanya dimuat bila semua wajah seseorang gagal dimuat.
  const ORIGINAL = {
    male: (ANIM.male && ANIM.male.image) || 'img/guest-male-walk.webp',
    female: (ANIM.female && ANIM.female.image) || 'img/guest-female-walk.webp',
    groom: (ANIM.groomOrig && ANIM.groomOrig.image) || 'img/groom-walk.webp',
    bride: (ANIM.brideOrig && ANIM.brideOrig.image) || 'img/bride-walk.webp'
  };
  const IMG = {
    male: FACE_DATA ? FACE_DATA.sheets.male.image : ORIGINAL.male,
    female: FACE_DATA ? FACE_DATA.sheets.female.image : ORIGINAL.female,
    groom: (ANIM.groom && ANIM.groom.image) || 'img/groom-walk.webp',
    bride: (ANIM.bride && ANIM.bride.image) || 'img/bride-walk.webp',
    couple: 'img/couple-idle.webp',
    maskMale: 'img/masker-tamu-laki.png',
    maskFemale: 'img/masker-tamu-perempuan.png'
  };
  const IM = {};        // gambar yang sudah termuat (false bila gagal)
  const VARIANT = {};   // kanvas kostum yang sudah dibuat
  function loadAll() {
    Object.keys(IMG).forEach(key => {
      if (IM[key] !== undefined) return;
      const im = new Image();
      im.decoding = 'async';
      im.onload = () => { IM[key] = im; };
      im.onerror = () => { IM[key] = false; };
      im.src = IMG[key];
    });
  }
  function loadOriginal(key) {
    const k = key + 'Orig';
    if (IM[k] !== undefined || IMG[k]) return;
    IMG[k] = ORIGINAL[key];
    const im = new Image();
    im.onload = () => { IM[k] = im; };
    im.onerror = () => { IM[k] = false; };
    im.src = IMG[k];
  }
  // Kunci "yadul/laugh" = wajah (siap bila termuat atau gagal; gagal → ekspresi lain / sprite asli).
  const ready = keys => keys.every(k => k.indexOf('/') > 0 ? (!FACES || FACES.status(k) !== 'loading') : IM[k] !== undefined);

  function relLum(hex) { const [r, g, b] = hexRgb(hex); return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255; }
  function grey(v) { v = Math.round(clamp(v, 0, 1) * 255); return 'rgb(' + v + ',' + v + ',' + v + ')'; }
  // Mewarnai ulang tiap bagian pakaian: atur kecerahan (multiply / color-dodge) lalu ganti rona (blend "color").
  // Hanya memakai operasi komposit, jadi tetap jalan walau halaman dibuka langsung dari berkas.
  function buildVariant(def, baseKey) {
    const img = IM[baseKey], mask = IM[def.base === 'male' ? 'maskMale' : 'maskFemale'];
    if (!img) return null;
    const W = img.naturalWidth, H = img.naturalHeight;
    const out = makeCanvas(W, H), o = out.getContext('2d');
    o.drawImage(img, 0, 0);
    if (mask) {
      const tmp = makeCanvas(W, H), t = tmp.getContext('2d');
      const work = makeCanvas(W, H), w = work.getContext('2d');
      const MH = mask.naturalHeight / 4;
      Object.keys(def.colors).forEach(region => {
        const label = REGION[region], hex = String(def.colors[region] || '');
        if (!label || !/^#[0-9a-f]{6}$/i.test(hex)) return;
        const src = [mask, 0, (label - 2) * MH, mask.naturalWidth, MH, 0, 0, W, H];
        t.globalCompositeOperation = 'copy'; t.drawImage(img, 0, 0);
        t.globalCompositeOperation = 'destination-in'; t.drawImage(...src);
        w.globalCompositeOperation = 'copy'; w.drawImage(tmp, 0, 0);
        const f = relLum(hex) / (BASE_LUM[def.base][label] / 255);
        if (f < 0.97) { w.globalCompositeOperation = 'multiply'; w.fillStyle = grey(f); w.fillRect(0, 0, W, H); }
        else if (f > 1.03) { w.globalCompositeOperation = 'color-dodge'; w.fillStyle = grey(1 - 1 / f); w.fillRect(0, 0, W, H); }
        w.globalCompositeOperation = 'color'; w.fillStyle = hex; w.fillRect(0, 0, W, H);
        w.globalCompositeOperation = 'destination-in'; w.drawImage(tmp, 0, 0);
        o.globalCompositeOperation = 'destination-out'; o.drawImage(...src);
        o.globalCompositeOperation = 'source-over'; o.drawImage(work, 0, 0);
      });
    }
    // Peci digambar di kepala lama; dengan wajah foto kepala itu sudah tidak ada.
    if (def.peci && baseKey !== def.base) drawPeci(o, W / 960);
    else if (def.peci && !FACE_DATA) drawPeci(o, W / 960);
    return out;
  }
  function drawPeci(o, k) {
    PECI.forEach(([top, yf], f) => {
      o.save(); o.scale(k, k); o.translate((f % 4) * 240, Math.floor(f / 4) * 320);
      const L = 52, R = 184, T = top - 3, Bf = yf + 5, Bb = yf + 16, M = (L + R) / 2;
      o.beginPath();
      o.moveTo(L + 2, Bb);
      o.bezierCurveTo(L - 4, Bb - 16, L - 2, T + 18, L + 18, T + 7);
      o.quadraticCurveTo(M, T - 8, R - 18, T + 5);
      o.bezierCurveTo(R + 2, T + 10, R + 4, Bf - 16, R, Bf);
      o.bezierCurveTo(M + 30, Bf + 10, M - 30, Bb + 9, L + 2, Bb);
      o.closePath();
      const g = o.createLinearGradient(0, T, 0, Bb);
      g.addColorStop(0, '#4b4140'); g.addColorStop(1, '#1d1817');
      o.fillStyle = g; o.fill();
      o.lineJoin = 'round'; o.lineWidth = 3.6; o.strokeStyle = '#2a1a10'; o.stroke();
      o.beginPath(); o.moveTo(L + 26, T + 15); o.quadraticCurveTo(M, T + 2, R - 30, T + 13);
      o.strokeStyle = 'rgba(255,255,255,.24)'; o.lineWidth = 4; o.lineCap = 'round'; o.stroke();
      o.beginPath(); o.moveTo(L + 8, Bb - 9); o.bezierCurveTo(M - 30, Bb - 1, M + 30, Bf - 1, R - 4, Bf - 9);
      o.strokeStyle = 'rgba(255,255,255,.1)'; o.lineWidth = 3; o.stroke();
      o.restore();
    });
  }
  function sheetFor(id) {
    const who = WHO(id), orig = Boolean(who && FACES && FACES.failed(who));
    if (id === 'groom' || id === 'bride') {
      if (orig) loadOriginal(id);
      const img = IM[orig ? id + 'Orig' : id];
      return img ? { meta: ANIM[id], img, key: id, orig } : null;
    }
    const def = COSTUMES[id];
    if (!def || !ANIM[def.base]) return null;
    if (orig) loadOriginal(def.base);
    const baseKey = orig ? def.base + 'Orig' : def.base, vk = id + (orig ? '|orig' : '');
    if (!IM[baseKey]) return null;
    if (VARIANT[vk] === undefined) {
      try { VARIANT[vk] = buildVariant(def, baseKey) || IM[baseKey]; } catch (error) { VARIANT[vk] = IM[baseKey]; }
    }
    return { meta: ANIM[def.base], img: VARIANT[vk], key: def.base, orig };
  }
  // Menggambar tokoh: kaki di (x, footY), skala sc, menghadap 1 (kanan) / -1 (kiri).
  function actor(c, id, x, footY, sc, facing, frame, o) {
    const sh = sheetFor(id);
    if (!sh || !sh.meta) return;
    o = o || {};
    const who = sh.orig ? null : WHO(id), expr = o.face || (who && FACE_DEFAULT[who]);
    if (who && FACES && !FACES.image(who, expr)) return; // tunggu wajahnya: tidak pernah tampil tanpa kepala
    const m = sh.meta, fw = m.frameWidth, fh = m.frameHeight, fr = m.frames[frame] || {};
    const src = sh.img, k = (src.naturalWidth || src.width) / (m.columns * fw);
    const lift = o.lift || 0;
    shadow(c, x, footY + 2, 96 * sc * (1 - clamp(-lift / 120, 0, 0.5)));
    c.save();
    c.translate(x, footY + lift);
    if (facing < 0) c.scale(-1, 1);
    const sq = o.squash || 1;
    c.scale(sc / sq, sc * sq);
    c.drawImage(src, (frame % m.columns) * fw * k, Math.floor(frame / m.columns) * fh * k, fw * k, fh * k,
      -fw / 2 + (fr.offsetX || 0), -(m.footY || 500) + (fr.offsetY || 0), fw, fh);
    if (who && FACES) FACES.onSprite(c, sh.key, frame, m, facing, who, expr, o.tilt != null ? o.tilt : (REDUCED ? 0 : Math.sin(F.rt * 3 + x * 0.01) * 0.03));
    c.restore();
  }
  const frameOf = (moving, phase) => moving ? Math.floor(F.rt * 8 + (phase || 0) * 8) % 8 : 2;
  const headY = (footY, sc) => footY - 520 * sc;
  // Tokoh berjalan dari x0 ke x1 antara detik t0..t1 (langkah awal & akhir sedikit melambat).
  function walk(t, t0, t1, x0, x1) {
    if (t <= t0) return { x: x0, moving: false };
    if (t >= t1) return { x: x1, moving: false };
    const u = (t - t0) / (t1 - t0);
    return { x: lerp(x0, x1, lerp(u, smooth(u), 0.4)), moving: true };
  }
  const hop = (t, t0, h) => (t > t0 && t < t0 + 0.42) ? -h * 4 * ((t - t0) / 0.42) * (1 - (t - t0) / 0.42) : 0;

  /* =========================================================
     Kanvas, kamera & lapisan
     ========================================================= */
  const C = {};
  const D = {};
  const F = { w: 1, h: 1, t: 0, rt: 0, last: 0, playing: false, shot: -1, waited: 0, trans: null, cap: null, done: null, finishing: false, raf: 0, fired: {} };
  let DPR = 1;
  let UI = [];
  const GLOWS = [];

  function resize() {
    if (!D.screen || D.screen.hidden) return; // film selesai: kanvasnya sudah dilepas, jangan dialokasikan lagi
    const r = D.screen.getBoundingClientRect();
    F.w = Math.max(1, r.width || window.innerWidth); F.h = Math.max(1, r.height || window.innerHeight);
    let dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (F.w * F.h * dpr * dpr > 3.2e6) dpr = Math.sqrt(3.2e6 / (F.w * F.h));
    DPR = dpr;
    const W = Math.round(F.w * dpr), H = Math.round(F.h * dpr);
    [C.main, C.land, C.snap].forEach(cv => { if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; } });
    F.vignette = null;
    TREE_CACHE.clear();
  }
  const portrait = () => F.w < F.h * 0.95;
  const short = () => F.h < 520;

  // Sebuah panel (layar penuh atau separuh) dengan titik fokus kamera di dunia.
  function view(px, py, pw, ph, f) {
    const fit = Math.min(pw / f.vw, ph / f.vh);
    return {
      px, py, pw, ph, fit, x: f.x, y: f.y, z: REDUCED ? 1 : (f.z || 1), ay: f.ay == null ? 0.5 : f.ay,
      x0: f.x0 == null ? f.x : f.x0, y0: f.y0 == null ? f.y : f.y0
    };
  }
  // p = parallax: 0 diam (langit), 1 bidang tokoh, >1 latar depan.
  function layerOf(V, p) {
    const s = V.fit * (1 + (V.z - 1) * p);
    const cx = V.x0 + (V.x - V.x0) * p, cy = V.y0 + (V.y - V.y0) * p;
    return { s, ox: V.px + V.pw / 2 - cx * s, oy: V.py + V.ph * V.ay - cy * s };
  }
  function useLayer(c, V, p) { const L = layerOf(V, p); c.setTransform(L.s * DPR, 0, 0, L.s * DPR, L.ox * DPR, L.oy * DPR); return L; }
  function spanX(V, p) { const L = layerOf(V, p); return [(V.px - L.ox) / L.s, (V.px + V.pw - L.ox) / L.s]; }
  function toScreen(V, x, y, p) { const L = layerOf(V, p == null ? 1 : p); return [L.ox + x * L.s, L.oy + y * L.s, L.s]; }
  function panelRect(V) { return [V.px * DPR, V.py * DPR, V.pw * DPR, V.ph * DPR]; }

  // Titik cahaya dari seni bersama (lampion, jendela) dicatat dalam piksel layar lalu digambar terakhir.
  let glowCtx = null, glowNight = 1, glowClip = null;
  function sinkGlow(x, y, r, kind, a) {
    if (!glowCtx || !glowCtx.getTransform) return;
    const m = glowCtx.getTransform();
    const k = kind === 'white' || kind === 'pink' ? 1 : glowNight;
    GLOWS.push({ x: m.a * x + m.c * y + m.e, y: m.b * x + m.d * y + m.f, r: r * Math.hypot(m.a, m.b), kind: kind || 'warm', a: (a == null ? 1 : a) * k, clip: glowClip });
  }
  function drawGlows(c) {
    c.save();
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.globalCompositeOperation = 'lighter';
    let clip = 0;
    c.save();
    GLOWS.forEach(g => {
      if (g.a < 0.02) return;
      if (g.clip !== clip) {
        c.restore(); c.save();
        clip = g.clip;
        if (clip) { c.beginPath(); c.rect(clip[0], clip[1], clip[2], clip[3]); c.clip(); }
      }
      c.globalAlpha = Math.min(1, g.a);
      c.drawImage(glowSprite(g.kind), g.x - g.r, g.y - g.r, g.r * 2, g.r * 2);
    });
    c.restore();
    c.restore();
    GLOWS.length = 0;
  }

  /* ---------- Lapisan pemandangan ---------- */
  function paintSky(c, V, tod, o) {
    const [x, y, w, h] = panelRect(V);
    const hz = toScreen(V, 0, 470, 0.15)[1] * DPR;
    const r = o.rain || 0;
    const top = mix(SKY_TOP(tod), RAIN.top, r), mid = mix(SKY_MID(tod), RAIN.mid, r), low = mix(SKY_LOW(tod), RAIN.low, r);
    c.setTransform(1, 0, 0, 1, 0, 0);
    const g = c.createLinearGradient(0, Math.min(y, hz - 60 * DPR), 0, hz);
    g.addColorStop(0, top); g.addColorStop(0.62, mid); g.addColorStop(1, low);
    c.fillStyle = g; c.fillRect(x, y, w, h);
    const night = nightOf(tod) * (1 - r);
    if (night > 0.02) {
      c.fillStyle = '#fffbe8';
      STARS.forEach(st => {
        const a = night * (0.45 + 0.55 * Math.sin(F.rt * st.sp + st.ph));
        if (a < 0.03) return;
        c.globalAlpha = a; circle(c, x + st.x * w, y + st.y * Math.max(20, hz - y), st.r * DPR); c.fill();
      });
      c.globalAlpha = 1;
    }
    if (o.moon && night > 0.05) {
      const [mx, my] = toScreen(V, o.moon[0], o.moon[1], 0.04);
      const R = 30 * V.fit * DPR, X = mx * DPR, Y = my * DPR;
      const mg = c.createRadialGradient(X, Y, 0, X, Y, R * 4);
      mg.addColorStop(0, 'rgba(255,245,215,' + 0.35 * night + ')'); mg.addColorStop(1, 'rgba(255,245,215,0)');
      c.fillStyle = mg; c.fillRect(X - R * 4, Y - R * 4, R * 8, R * 8);
      c.globalAlpha = night; c.drawImage(moonSprite(), X - R, Y - R, R * 2, R * 2); c.globalAlpha = 1;
    }
    if (o.sun) {
      const [sx, sy] = toScreen(V, o.sun[0], o.sun[1], 0.04);
      const R = (o.sunR || 44) * V.fit * DPR, X = sx * DPR, Y = sy * DPR, k = o.sunWarm || 0, glowR = R * (o.sunGlow || 5);
      const sg = c.createRadialGradient(X, Y, R * 0.5, X, Y, glowR);
      sg.addColorStop(0, rgba(mix('#ffecbe', '#ffb27a', k), 0.62 * (1 - r))); sg.addColorStop(1, 'rgba(255,236,190,0)');
      c.fillStyle = sg; c.fillRect(X - glowR, Y - glowR, glowR * 2, glowR * 2);
      c.globalAlpha = 1 - r * 0.85; circle(c, X, Y, R); c.fillStyle = SUN(k); c.fill(); c.globalAlpha = 1;
    }
  }
  function paintClouds(c, V, tod, o) {
    if (o.clouds === 0) return;
    useLayer(c, V, 0.08);
    const [x0, x1] = spanX(V, 0.08), span = 2720, r = o.rain || 0;
    c.fillStyle = mix(CLOUD(tod), RAIN.cloud, r);
    c.globalAlpha = Math.min(1, 0.85 * (o.clouds || 1));
    CLOUDS.forEach(cl => {
      const x = x0 - 300 + (((cl.x + F.rt * 7) % span) + span) % span;
      if (x > x1 + 300) return;
      const s = cl.s * (1 + r * 0.5);
      c.beginPath();
      cl.puffs.forEach(([dx, dy, pr]) => { c.moveTo(x + dx * s + pr * s, cl.y + dy * s); c.arc(x + dx * s, cl.y + dy * s, pr * s, 0, TAU); });
      c.rect(x - 80 * s, cl.y - 6 * s, 160 * s, 22 * s);
      c.fill();
    });
    c.globalAlpha = 1;
  }
  function paintMountains(c, V, tod, o) {
    const r = o.rain || 0, seed = o.seed || 0;
    [{ p: 0.06, base: 500, col: MTN_FAR, seed: 11 + seed, gap: 520, h0: 150, h1: 250 }, { p: 0.13, base: 515, col: MTN_NEAR, seed: 29 + seed, gap: 420, h0: 80, h1: 170 }].forEach(R => {
      useLayer(c, V, R.p);
      const [x0, x1] = spanX(V, R.p);
      c.beginPath();
      c.rect(x0 - 10, R.base - 1, x1 - x0 + 20, 3000);
      for (let i = Math.floor((x0 - 500) / R.gap); i <= Math.ceil((x1 + 500) / R.gap); i++) {
        const x = i * R.gap + hash(i + R.seed) * R.gap * 0.5, h = lerp(R.h0, R.h1, hash(i * 3 + R.seed));
        volcano(c, x, R.base, h * 3.3, h);
      }
      c.fillStyle = mix(R.col(tod), RAIN.mtn, r * 0.8); c.fill();
    });
    const y0 = toScreen(V, 0, 440, 0.13)[1] * DPR, y1 = toScreen(V, 0, 540, 0.13)[1] * DPR;
    const [px, , pw] = panelRect(V);
    c.setTransform(1, 0, 0, 1, 0, 0);
    const low = mix(SKY_LOW(tod), RAIN.low, r);
    const g = c.createLinearGradient(0, y0, 0, y1); g.addColorStop(0, rgba(low, 0)); g.addColorStop(1, rgba(low, 0.75));
    c.fillStyle = g; c.fillRect(px, y0, pw, y1 - y0);
  }
  function haze(l, V, a, col) {
    const [x, y, w, h] = panelRect(V);
    l.setTransform(1, 0, 0, 1, 0, 0);
    l.globalCompositeOperation = 'source-atop'; l.globalAlpha = a; l.fillStyle = col; l.fillRect(x, y, w, h);
    l.globalAlpha = 1; l.globalCompositeOperation = 'source-over';
  }
  // Batas gambar tiap jenis pohon (satuan dunia, skala 1, titik pangkal di 0,0).
  const TREE_BOX = { kamboja: [-145, -240, 290, 258], banana: [-155, -305, 310, 322], round: [-130, -292, 260, 310], bamboo: [-140, -425, 280, 443] };
  const TREE_CACHE = new Map();
  function treeSprite(type, variant, scale) {
    const q = Math.max(0.25, Math.ceil(scale * 8) / 8);
    const key = type + variant + '@' + q;
    let sp = TREE_CACHE.get(key);
    if (sp) return sp;
    const b = TREE_BOX[type];
    const cv = makeCanvas(Math.ceil(b[2] * q), Math.ceil(b[3] * q)), c = cv.getContext('2d');
    c.setTransform(q, 0, 0, q, -b[0] * q, -b[1] * q);
    c.lineJoin = 'round'; c.lineCap = 'round';
    drawTree(c, { type, seed: variant * 2.37 + 0.5, shake: 0 }, 0, 0, 1, 0);
    sp = { cv, b, q };
    TREE_CACHE.set(key, sp);
    if (TREE_CACHE.size > 48) TREE_CACHE.delete(TREE_CACHE.keys().next().value);
    return sp;
  }
  function farLand(l, V, tod, o) {
    o = o || {};
    const low = mix(SKY_LOW(tod), RAIN.low, o.rain || 0);
    let s = spanX(V, 0.28); useLayer(l, V, 0.28); hills(l, s[0] - 60, s[1] + 60, F.rt);
    haze(l, V, 0.24, low);
    s = spanX(V, 0.45); useLayer(l, V, 0.45); treeline(l, s[0] - 60, s[1] + 60);
    haze(l, V, 0.12, low);
    if (o.backTrees !== false) {
      const types = o.treeTypes || ['bamboo', 'round', 'kamboja', 'banana'], seed = o.treeSeed || 0;
      useLayer(l, V, 0.7);
      s = spanX(V, 0.7);
      const Lr = layerOf(V, 0.7);
      for (let i = Math.floor((s[0] - 250) / 210); i <= Math.ceil((s[1] + 250) / 210); i++) {
        if (hash(i * 2.1 + seed) < 0.24) continue;
        const tx = i * 210 + hash(i * 4.4 + seed) * 100;
        if (o.avoid && o.avoid.some(([ax, ar]) => Math.abs(Lr.ox + tx * Lr.s - ax) < ar)) continue;
        const type = types[Math.floor(hash(i * 1.3 + seed) * types.length)], ts = 0.6 + hash(i * 5.1 + seed) * 0.14;
        const sp = treeSprite(type, Math.floor(hash(i + seed) * 3), ts * Lr.s * DPR);
        const sway = REDUCED ? 0 : Math.sin(F.rt * 0.8 + i * 1.7) * 0.012;
        l.save(); l.translate(tx, 560); l.transform(1, 0, sway, 1, 0, 0);
        l.drawImage(sp.cv, sp.b[0] * ts, sp.b[1] * ts, sp.b[2] * ts, sp.b[3] * ts);
        l.restore();
      }
      haze(l, V, 0.1, low);
    }
  }
  function groundLayer(l, V) { useLayer(l, V, 1); const s = spanX(V, 1); ground(l, s[0] - 40, s[1] + 40); useLayer(l, V, 1); }
  function frontLayer(l, V) { useLayer(l, V, 1.25); const s = spanX(V, 1.25); grassFront(l, s[0] - 80, s[1] + 80, F.rt); useLayer(l, V, 1); }
  const tree = (l, type, x, s, seed, variant) => drawTree(l, { type, seed: seed || 1, shake: 0, variant: variant || 0 }, x, type === 'bush' ? GY - 54 : GY - 64, s, F.rt);

  // Satu panel adegan: langit di kanvas utama, daratan + tokoh di kanvas daratan (diberi warna suasana).
  function scene(V, tod, o, land) {
    const m = C.m, l = C.l, rect = panelRect(V);
    m.save();
    m.setTransform(1, 0, 0, 1, 0, 0); m.beginPath(); m.rect(rect[0], rect[1], rect[2], rect[3]); m.clip();
    paintSky(m, V, tod, o);
    if (o.skyFx) o.skyFx(m, V);
    paintClouds(m, V, tod, o);
    paintMountains(m, V, tod, o);
    if (o.skyTop) o.skyTop(m, V);
    m.restore();

    l.save();
    l.setTransform(1, 0, 0, 1, 0, 0);
    l.clearRect(rect[0], rect[1], rect[2], rect[3]);
    l.beginPath(); l.rect(rect[0], rect[1], rect[2], rect[3]); l.clip();
    l.lineJoin = 'round'; l.lineCap = 'round';
    glowCtx = l; glowNight = o.glowNight != null ? o.glowNight : nightOf(tod); glowClip = rect;
    land(l, V);
    glowCtx = null;
    const ta = o.tintA != null ? o.tintA : TINT_A(tod);
    if (ta > 0.004) {
      l.setTransform(1, 0, 0, 1, 0, 0);
      l.globalCompositeOperation = 'source-atop'; l.globalAlpha = ta; l.fillStyle = o.tint || TINT(tod);
      l.fillRect(rect[0], rect[1], rect[2], rect[3]);
      l.globalAlpha = 1; l.globalCompositeOperation = 'source-over';
    }
    l.restore();
    m.save(); m.setTransform(1, 0, 0, 1, 0, 0);
    m.drawImage(C.land, rect[0], rect[1], rect[2], rect[3], rect[0], rect[1], rect[2], rect[3]);
    m.restore();
  }

  /* =========================================================
     Bangunan & properti (gaya sama dengan pos di game)
     ========================================================= */
  function fitFont(c, text, size, maxW, family, weight) {
    c.font = (weight || 400) + ' ' + size + 'px ' + family;
    const w = c.measureText(text).width;
    if (w > maxW) c.font = (weight || 400) + ' ' + Math.max(9, Math.floor(size * maxW / w)) + 'px ' + family;
  }
  function signText(c, lines, y, maxW, big) {
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#6b4a33';
    if (lines.length > 1) {
      fitFont(c, lines[0].toUpperCase(), 12.5, maxW, SANS, 600); c.fillText(lines[0].toUpperCase(), 0, y - 12);
      fitFont(c, lines[1], big || 25, maxW, SERIF); c.fillText(lines[1], 0, y + 9);
    } else {
      fitFont(c, lines[0], big || 25, maxW, SERIF); c.fillText(lines[0], 0, y + 1);
    }
  }
  function windowBox(c, x, y, w, h, lit) {
    rr(c, x - w / 2 - 6, y - 6, w + 12, h + 12, 4); fs(c, '#a8754a', OUT, 2.2);
    rr(c, x - w / 2, y, w, h, 2); fs(c, lit > 0.05 ? mix('#cfe6ee', '#ffd98a', lit) : '#cfe6ee', OUT, 1.6);
    if (lit < 0.6) {
      c.save(); rr(c, x - w / 2, y, w, h, 2); c.clip();
      c.globalAlpha = 0.55 * (1 - lit); c.strokeStyle = '#ffffff'; c.lineWidth = 6;
      c.beginPath(); c.moveTo(x - w / 2 + 2, y + h * 0.75); c.lineTo(x - w / 2 + w * 0.5, y - 6); c.stroke();
      c.restore(); c.globalAlpha = 1;
    }
    line(c, x, y, x, y + h, '#a8754a', 3);
    line(c, x - w / 2, y + h * 0.45, x + w / 2, y + h * 0.45, '#a8754a', 3);
    rr(c, x - w / 2 - 10, y + h + 3, w + 20, 7, 3); fs(c, '#c8955f', OUT, 1.6);
    if (lit > 0.05) A.glow(x, y + h / 2, w * 1.6, 'warm', lit * 0.8);
  }
  // Sekolah dasar beratap julang ngapak, dinding bilik, jendela kayu.
  function school(c, x, lit) {
    c.save(); c.translate(x, BASE);
    shadow(c, 0, 6, 340);
    rr(c, -302, -30, 604, 30, 6); fs(c, '#cfb994', OUT, 2.4);
    c.strokeStyle = 'rgba(140,110,70,.45)'; c.lineWidth = 1.5; c.beginPath();
    for (let bx = -262; bx < 300; bx += 44) { c.moveTo(bx, -28); c.lineTo(bx, -3); }
    c.stroke();
    rr(c, -282, -178, 564, 150, 3); fs(c, '#f7eedb', OUT, 2.6);
    c.save(); c.beginPath(); c.rect(-282, -80, 564, 50); c.clip();
    c.fillStyle = '#e6d2a8'; c.fillRect(-282, -80, 564, 50);
    c.strokeStyle = 'rgba(150,115,70,.5)'; c.lineWidth = 1.4; c.beginPath();
    for (let k = -340; k < 300; k += 14) { c.moveTo(k, -80); c.lineTo(k + 50, -30); c.moveTo(k + 50, -80); c.lineTo(k, -30); }
    c.stroke(); c.restore();
    line(c, -282, -80, 282, -80, OUT, 2);
    [-282, -150, 150, 282].forEach(px => { rr(c, px - 9, -182, 18, 154, 3); fs(c, '#a8754a', OUT, 2.2); });
    [-216, -88, 88, 216].forEach(wx => windowBox(c, wx, -156, 54, 60, lit));
    rr(c, -40, -164, 80, 136, 4); fs(c, '#9a6a40', OUT, 2.4);
    line(c, 0, -160, 0, -32, '#7a5232', 2);
    c.strokeStyle = 'rgba(255,230,190,.35)'; c.lineWidth = 1.5;
    rr(c, -33, -154, 27, 52, 3); c.stroke(); rr(c, 6, -154, 27, 52, 3); c.stroke();
    rr(c, -33, -92, 27, 52, 3); c.stroke(); rr(c, 6, -92, 27, 52, 3); c.stroke();
    circle(c, -8, -98, 3); fs(c, '#e8c46a', OUT, 1); circle(c, 8, -98, 3); fs(c, '#e8c46a', OUT, 1);
    rr(c, -56, -16, 112, 16, 3); fs(c, '#dcc8a3', OUT, 2);
    rr(c, -298, -194, 596, 18, 4); fs(c, '#8c5a36', OUT, 2.4);
    c.save(); c.translate(0, -196); c.scale(1.6, 0.9); roofSunda(c, 0, 0, 1); c.restore();
    c.restore();
  }
  // Papan nama berkaki dua (seperti papan nama sekolah).
  function signboard(c, x, lines, h0, w) {
    w = w || 230;
    c.save(); c.translate(x, BASE + 2);
    shadow(c, 0, 2, w * 0.5);
    [-w / 2 + 26, w / 2 - 26].forEach(px => { rr(c, px - 6, -h0, 12, h0, 3); fs(c, '#7a5232', OUT, 2); });
    rr(c, -w / 2, -h0 - 66, w, 66, 10); fs(c, '#8c5a36', OUT, 2.6);
    rr(c, -w / 2 + 8, -h0 - 58, w - 16, 50, 7); fs(c, '#f8eedb', '#d6ae5c', 2);
    signText(c, lines, -h0 - 33, w - 34, 24);
    c.restore();
  }
  function flagpole(c, x, t) {
    c.save(); c.translate(x, BASE + 2);
    shadow(c, 0, 2, 50);
    rr(c, -32, -14, 64, 14, 3); fs(c, '#d9c39a', OUT, 2);
    rr(c, -22, -26, 44, 13, 3); fs(c, '#e6d4b0', OUT, 2);
    rr(c, -4, -300, 8, 276, 3); fs(c, '#f4f2ec', OUT, 2);
    circle(c, 0, -304, 7); fs(c, '#e8c46a', OUT, 2);
    const fw = 96, fh = 62, top = -292, N = 14;
    const wave = u => (REDUCED ? 0 : Math.sin(u * 5.2 - t * 5) * 6) * u;
    const edge = (yy, dir) => { for (let i = 0; i <= N; i++) { const u = dir > 0 ? i / N : 1 - i / N; c.lineTo(4 + u * fw, yy + wave(u)); } };
    c.beginPath(); c.moveTo(4, top); edge(top, 1); edge(top + fh / 2, -1); c.closePath(); fs(c, '#d83a34');
    c.beginPath(); c.moveTo(4, top + fh / 2); edge(top + fh / 2, 1); edge(top + fh, -1); c.closePath(); fs(c, '#fbfaf5');
    c.beginPath(); c.moveTo(4, top); edge(top, 1); edge(top + fh, -1); c.closePath(); c.lineWidth = 2; c.strokeStyle = OUT; c.stroke();
    c.restore();
  }
  function crescent(c, x, y, r) {
    c.beginPath();
    c.arc(x, y, r, -0.94, 0.94, true);
    c.arc(x + r * 0.45, y, r * 0.82, 1.4, -1.4, false);
    c.closePath(); fs(c, '#efcb6b', OUT, 1.4);
  }
  function archWin(c, x, yb, w, h, lit) {
    const r = w / 2, top = yb - h;
    c.beginPath(); c.moveTo(x - r, yb); c.lineTo(x - r, top + r * 1.1);
    c.quadraticCurveTo(x - r, top + r * 0.15, x, top); c.quadraticCurveTo(x + r, top + r * 0.15, x + r, top + r * 1.1);
    c.lineTo(x + r, yb); c.closePath();
    fs(c, lit > 0.05 ? mix('#5f7f8e', '#ffd98a', lit) : '#5f7f8e', OUT, 2);
    if (lit > 0.05) A.glow(x, yb - h * 0.45, w * 2.4, 'warm', lit * 0.7);
  }
  function minaret(c, x, o, lit) {
    rr(c, x - 21, -306, 42, 306, 3); fs(c, '#f4ead6', OUT, 2.4);
    c.fillStyle = o.trim;
    for (let y = -268; y < -20; y += 52) c.fillRect(x - 20, y, 40, 6);
    archWin(c, x, -196, 13, 30, lit); archWin(c, x, -110, 13, 30, lit);
    rr(c, x - 31, -318, 62, 14, 4); fs(c, o.trim, OUT, 2);
    rr(c, x - 15, -362, 30, 46, 3); fs(c, '#f4ead6', OUT, 2);
    archWin(c, x, -326, 10, 22, lit);
    c.beginPath(); c.moveTo(x - 20, -360);
    c.bezierCurveTo(x - 23, -386, x - 6, -398, x, -410); c.bezierCurveTo(x + 6, -398, x + 23, -386, x + 20, -360);
    c.closePath(); fs(c, o.dome, OUT, 2);
    line(c, x, -410, x, -422, '#c9a04e', 2.4);
    crescent(c, x - 2, -430, 7);
  }
  // Masjid pondok: aula berjendela lengkung, kubah bawang, menara.
  function masjid(c, x, o, lit) {
    c.save(); c.translate(x, BASE - 10); c.scale(o.s, o.s);
    shadow(c, 0, 4, 260);
    if (o.minaret) minaret(c, o.minaret, o, lit);
    rr(c, -236, -26, 472, 26, 5); fs(c, '#dccaa8', OUT, 2.4);
    rr(c, -208, -178, 416, 154, 3); fs(c, '#f7efdf', OUT, 2.6);
    [-152, -82, 82, 152].forEach(wx => archWin(c, wx, -48, 38, 88, lit));
    archWin(c, 0, -26, 66, 124, lit * 0.85);
    rr(c, -220, -194, 440, 20, 4); fs(c, o.trim, OUT, 2.2);
    for (let k = -196; k <= 196; k += 28) diamond(c, k, -184, 4.5, '#f3d488');
    rr(c, -94, -238, 188, 46, 4); fs(c, '#f4ead6', OUT, 2.4);
    for (let k = -64; k <= 64; k += 32) archWin(c, k, -200, 13, 24, lit);
    c.beginPath(); c.moveTo(-102, -236);
    c.bezierCurveTo(-124, -304, -54, -334, -8, -374); c.lineTo(0, -384); c.lineTo(8, -374);
    c.bezierCurveTo(54, -334, 124, -304, 102, -236); c.closePath();
    const g = c.createLinearGradient(-100, -384, 100, -236); g.addColorStop(0, o.hi); g.addColorStop(1, o.dome);
    c.fillStyle = g; c.fill(); c.lineWidth = 2.8; c.strokeStyle = OUT; c.stroke();
    c.save(); c.clip();
    c.strokeStyle = 'rgba(255,255,255,.22)'; c.lineWidth = 2.4; c.beginPath();
    [-62, -24, 24, 62].forEach(k => { c.moveTo(k, -236); c.quadraticCurveTo(k * 0.6, -320, 0, -382); });
    c.stroke();
    ell(c, -50, -292, 13, 32, 0.4); c.fillStyle = 'rgba(255,255,255,.3)'; c.fill();
    c.restore();
    rr(c, -106, -244, 212, 11, 4); fs(c, o.trim, OUT, 2);
    line(c, 0, -384, 0, -410, '#c9a04e', 3); circle(c, 0, -402, 5); fs(c, '#efcb6b', OUT, 1.4);
    crescent(c, -2, -420, 9);
    c.restore();
  }
  // Gerbang pondok dengan papan nama.
  function gapura(c, x, lines, lit, domeCol) {
    c.save(); c.translate(x, BASE + 6);
    shadow(c, 0, 0, 175);
    [-1, 1].forEach(side => {
      const px = side * 124;
      rr(c, px - 22, -236, 44, 236, 4); fs(c, '#f3e7cf', OUT, 2.4);
      c.strokeStyle = 'rgba(190,150,100,.55)'; c.lineWidth = 1.5; c.beginPath();
      for (let y = -140; y < -24; y += 30) { c.moveTo(px - 12, y); c.lineTo(px, y + 10); c.lineTo(px + 12, y); }
      c.stroke();
      rr(c, px - 30, -22, 60, 22, 4); fs(c, '#e2d0ad', OUT, 2.2);
      rr(c, px - 30, -252, 60, 18, 4); fs(c, '#e2d0ad', OUT, 2.2);
      c.beginPath(); c.moveTo(px - 21, -252);
      c.bezierCurveTo(px - 23, -278, px - 6, -290, px, -302); c.bezierCurveTo(px + 6, -290, px + 23, -278, px + 21, -252);
      c.closePath(); fs(c, domeCol, OUT, 2.2);
      crescent(c, px - 1, -312, 6);
      if (lit > 0.05) {
        rr(c, px - 8, -150, 16, 20, 4); fs(c, '#ffe3a1', OUT, 1.6);
        A.glow(px, -140, 70, 'warm', lit * 0.75);
      }
    });
    rr(c, -156, -232, 312, 74, 12); fs(c, '#8c5a36', OUT, 2.6);
    rr(c, -147, -223, 294, 56, 9); fs(c, '#f8eedb', '#d6ae5c', 2);
    signText(c, lines, -195, 268, 26);
    c.restore();
  }
  // Saung bambu beratap ijuk.
  function saung(c, x, y, s) {
    c.save(); c.translate(x, y); c.scale(s, s);
    shadow(c, 0, 2, 120);
    [-74, 74].forEach(px => bamboo(c, px, 0, -150, 13, '#c9a15a'));
    rr(c, -96, -60, 192, 13, 3); fs(c, '#b78a52', OUT, 2);
    c.strokeStyle = 'rgba(90,60,30,.45)'; c.lineWidth = 1.2; c.beginPath();
    for (let k = -88; k < 96; k += 12) { c.moveTo(k, -59); c.lineTo(k, -48); }
    c.stroke();
    c.beginPath(); c.moveTo(-126, -134); c.quadraticCurveTo(-64, -172, 0, -214); c.quadraticCurveTo(64, -172, 126, -134);
    c.lineTo(108, -124); c.lineTo(-108, -124); c.closePath(); fs(c, '#55402f', OUT, 2.4);
    c.save(); c.clip(); c.strokeStyle = 'rgba(160,120,80,.35)'; c.lineWidth = 1.3; c.beginPath();
    for (let k = -130; k < 130; k += 8) { c.moveTo(k * 0.15, -210); c.lineTo(k, -120); }
    c.stroke(); c.restore();
    for (let pass = 0; pass < 2; pass++) {
      c.lineWidth = pass ? 3 : 6; c.strokeStyle = pass ? '#9a6c42' : OUT;
      c.beginPath(); c.moveTo(0, -210); c.lineTo(-18, -236); c.moveTo(0, -210); c.lineTo(18, -236); c.stroke();
    }
    c.restore();
  }
  // Rumah panggung kampung (latar adegan hujan).
  function house(c, x, y, s, v) {
    c.save(); c.translate(x, y); c.scale(s, s);
    shadow(c, 0, 4, 200);
    for (let k = -150; k <= 150; k += 60) { rr(c, k - 6, -42, 12, 42, 2); fs(c, '#8c6a48', OUT, 1.6); }
    rr(c, -172, -52, 344, 13, 3); fs(c, '#a8754a', OUT, 2);
    rr(c, -160, -156, 320, 106, 2); fs(c, v > 0.5 ? '#ead6ae' : '#e2cfa4', OUT, 2.2);
    c.save(); c.beginPath(); c.rect(-160, -156, 320, 106); c.clip();
    c.strokeStyle = 'rgba(150,115,70,.35)'; c.lineWidth = 1.3; c.beginPath();
    for (let k = -230; k < 170; k += 14) { c.moveTo(k, -156); c.lineTo(k + 106, -50); c.moveTo(k + 106, -156); c.lineTo(k, -50); }
    c.stroke(); c.restore();
    windowBox(c, -88, -132, 46, 44, 0); windowBox(c, 88, -132, 46, 44, 0);
    rr(c, -24, -142, 48, 90, 3); fs(c, '#8f6240', OUT, 2);
    c.translate(0, -158); roofSunda(c, 0, 0, 0.92);
    c.restore();
  }
  function lampPost(c, x, lit) {
    const y = GY - 50;
    rr(c, x - 3.5, y - 104, 7, 104, 3); fs(c, '#4a3a2c');
    rr(c, x - 13, y - 6, 26, 7, 3); fs(c, '#4a3a2c');
    rr(c, x - 12, y - 140, 24, 34, 4); fs(c, lit > 0.1 ? '#ffe9b0' : '#f6eedc', '#3d2f24', 2.2);
    c.beginPath(); c.moveTo(x - 16, y - 140); c.lineTo(x, y - 154); c.lineTo(x + 16, y - 140); c.closePath(); fs(c, '#4a3a2c');
    if (lit > 0.05) A.glow(x, y - 123, 110, 'warm', lit);
  }
  function penjor(c, x, t, seed, flip) {
    const base = GY - 60, sw = REDUCED ? 0 : Math.sin(t * 0.9 + seed) * 5, d = flip ? -1 : 1;
    const x0 = x, y0 = base, cx = x - 8 * d, cy = base - 250, x1 = x + (56 + sw) * d, y1 = base - 332;
    for (let pass = 0; pass < 2; pass++) {
      c.strokeStyle = pass ? '#c69d5f' : OUT; c.lineWidth = pass ? 7.5 : 11;
      c.beginPath(); c.moveTo(x0, y0); c.quadraticCurveTo(cx, cy, x1, y1); c.stroke();
    }
    [0.38, 0.55, 0.7].forEach((u, i) => { const p = qpt(x0, y0, cx, cy, x1, y1, u); janurTassel(c, p[0] + 3 * d, p[1], t, seed + i, 30); });
    janurTassel(c, x1, y1, t, seed, 78);
    return qpt(x0, y0, cx, cy, x1, y1, 0.82);
  }
  function stringLights(c, a, b, t) {
    const cx = (a[0] + b[0]) / 2, cy = Math.max(a[1], b[1]) + 80;
    c.strokeStyle = '#4b3a2c'; c.lineWidth = 1.6; c.beginPath(); c.moveTo(a[0], a[1]); c.quadraticCurveTo(cx, cy, b[0], b[1]); c.stroke();
    const n = Math.floor(Math.abs(b[0] - a[0]) / 30);
    for (let i = 1; i < n; i++) {
      const [px, py] = qpt(a[0], a[1], cx, cy, b[0], b[1], i / n);
      ell(c, px, py + 8, 4.6, 6.2); fs(c, i % 3 === 0 ? '#ffd8a6' : '#fff2c4', 'rgba(80,60,40,.6)', 1);
      A.glow(px, py + 8, 34, i % 3 === 0 ? 'pink' : 'warm', 0.85 * (0.82 + 0.18 * Math.sin(t * 3 + i * 1.7)));
    }
  }
  function carpet(c, x) {
    c.save(); c.translate(x, BASE);
    c.beginPath(); c.moveTo(-82, 0); c.lineTo(82, 0); c.lineTo(112, 74); c.lineTo(-112, 74); c.closePath(); fs(c, '#a8453f', OUT, 2);
    c.beginPath(); c.moveTo(-70, 0); c.lineTo(-96, 74); c.moveTo(70, 0); c.lineTo(96, 74); c.strokeStyle = '#e0bd73'; c.lineWidth = 3; c.stroke();
    for (let i = 0; i < 6; i++) flower5(c, (i % 2 ? -1 : 1) * 14, 8 + i * 12, 4.5, 'rgba(255,240,220,.85)', '#e0bd73', i);
    c.restore();
  }
  // Payung geulis khas Tasikmalaya.
  function payung(c, x, y, open, t) {
    if (open <= 0.01) return;
    c.save(); c.translate(x, y); c.rotate(-0.07 + (REDUCED ? 0 : Math.sin(t * 2.4) * 0.025));
    const w = 112 * (0.18 + 0.82 * open), h = 52 * (0.55 + 0.45 * open);
    line(c, 0, -h + 4, 0, 96, '#6b4a33', 4.2);
    c.beginPath(); c.moveTo(-w, 0); c.quadraticCurveTo(-w * 0.92, -h * 1.08, 0, -h); c.quadraticCurveTo(w * 0.92, -h * 1.08, w, 0);
    const n = 8;
    for (let i = 0; i < n; i++) { const a = w - i * (2 * w / n), b = a - 2 * w / n; c.quadraticCurveTo((a + b) / 2, 10, b, 0); }
    c.closePath();
    const g = c.createLinearGradient(0, -h, 0, 8); g.addColorStop(0, '#e86a6a'); g.addColorStop(1, '#b8343f');
    c.fillStyle = g; c.fill(); c.lineWidth = 2.4; c.strokeStyle = OUT; c.stroke();
    c.save(); c.clip();
    c.strokeStyle = 'rgba(90,30,30,.45)'; c.lineWidth = 1.4; c.beginPath();
    for (let i = 0; i <= n; i++) { const bx = -w + i * (2 * w / n); c.moveTo(0, -h); c.quadraticCurveTo(bx * 0.55, -h * 0.75, bx, 2); }
    c.stroke();
    c.beginPath(); c.ellipse(0, -h * 0.05, w * 0.98, h * 0.42, 0, Math.PI, TAU); c.strokeStyle = 'rgba(243,212,136,.95)'; c.lineWidth = 4 * open; c.stroke();
    for (let i = 0; i < 7; i++) { const u = (i + 0.5) / 7 * 2 - 1; flower5(c, u * w * 0.78, -h * 0.42 - (1 - u * u) * h * 0.18, 5.5 * open, '#fff3d6', '#f2c94c', i); }
    c.restore();
    circle(c, 0, -h - 4, 4.5); fs(c, '#efcb6b', OUT, 1.4);
    c.restore();
  }
  function bigHeart(c, x, y, k, t) {
    if (k <= 0.001) return;
    const s = 44 * popIn(k) * (1 + (REDUCED ? 0 : Math.sin(t * 3.2) * 0.05 * k));
    A.glow(x, y - s * 0.3, 150, 'pink', 0.6 * k);
    c.save(); c.translate(x, y + s * 0.25);
    heartPath(c, 0, 0, s);
    const g = c.createLinearGradient(0, -s, 0, s * 0.4); g.addColorStop(0, '#ff93a6'); g.addColorStop(1, '#d6445d');
    c.fillStyle = g; c.fill(); c.lineWidth = 3; c.strokeStyle = '#7a2534'; c.stroke();
    ell(c, -s * 0.36, -s * 0.5, s * 0.16, s * 0.09, -0.6); c.fillStyle = 'rgba(255,255,255,.65)'; c.fill();
    c.restore();
  }
  function rainbow(c, V, a) {
    if (a <= 0.01) return;
    const [cx, cy, s] = toScreen(V, V.x + 260, 600, 0.1);
    c.save(); c.setTransform(DPR, 0, 0, DPR, 0, 0);
    const R = 560 * s, bw = 10 * s;
    ['#ff8a80', '#ffc56b', '#fff07a', '#9be59b', '#86c5ff', '#b49cff'].forEach((col, i) => {
      c.globalAlpha = a * 0.5; c.lineWidth = bw * 1.05; c.strokeStyle = col;
      c.beginPath(); c.arc(cx, cy, R - i * bw, Math.PI * 1.04, Math.PI * 1.96); c.stroke();
    });
    c.restore();
  }
  function sunRays(c, V, a, sun) {
    if (a <= 0.01) return;
    const [sx, sy] = toScreen(V, sun[0], sun[1], 0.04);
    c.save(); c.setTransform(DPR, 0, 0, DPR, 0, 0); c.translate(sx, sy); c.rotate(REDUCED ? 0 : F.rt * 0.02);
    c.globalCompositeOperation = 'lighter';
    const L = Math.max(F.w, F.h);
    for (let i = 0; i < 12; i++) {
      c.rotate(TAU / 12);
      c.globalAlpha = a * (0.05 + 0.04 * Math.sin(F.rt * 0.7 + i * 2.1));
      c.beginPath(); c.moveTo(0, 0); c.lineTo(L, -L * 0.06); c.lineTo(L, L * 0.06); c.closePath(); c.fillStyle = '#ffd9a0'; c.fill();
    }
    c.restore();
  }

  /* =========================================================
     Partikel (piksel layar)
     ========================================================= */
  const PS = [];
  const U = () => Math.min(F.w, F.h) / 800 + 0.35;
  function emit(p) { if (PS.length < 520) PS.push(Object.assign({ life: 0, vx: 0, vy: 0, rot: 0, vr: 0, ph: Math.random() * TAU }, p)); }
  function petals(x, y, n, cols, spread) {
    for (let i = 0; i < n; i++) emit({ kind: 'petal', x: x + (Math.random() - 0.5) * (spread || 120), y: y + (Math.random() - 0.5) * 40, vx: -10 - Math.random() * 20, vy: 10 + Math.random() * 30, max: 7, size: (3.5 + Math.random() * 3) * U(), col: cols[i % cols.length], vr: (Math.random() - 0.5) * 5 });
  }
  function sparkles(x, y, n, col) {
    for (let i = 0; i < n; i++) { const a = Math.random() * TAU, sp = (40 + Math.random() * 80) * U(); emit({ kind: 'spark', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 20, max: 0.6 + Math.random() * 0.4, size: 1.5 * U(), col: col || '#ffe7a8' }); }
  }
  function rocket(x, y0, y1, col) { emit({ kind: 'rocket', layer: 'sky', x, y: y0, vy: -(y0 - y1) * 1.6, max: 0.62 + Math.random() * 0.12, col }); }
  function updateParticles(dt) {
    for (let i = PS.length - 1; i >= 0; i--) {
      const q = PS[i];
      q.life += dt;
      if (q.life > q.max) {
        if (q.kind === 'rocket') {
          const n = REDUCED ? 20 : 64, sp0 = 170 * U();
          for (let j = 0; j < n; j++) {
            const a = Math.random() * TAU, sp = sp0 * Math.sqrt(0.08 + Math.random() * 0.92);
            emit({ kind: 'spark', layer: 'sky', streak: true, x: q.x, y: q.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, max: 1.0 + Math.random() * 0.8, col: j % 5 ? q.col : '#fff8e6', size: (1.2 + Math.random() * 0.8) * U() });
          }
          emit({ kind: 'flash', layer: 'sky', x: q.x, y: q.y, max: 0.45, size: 70 * U(), col: q.col });
        }
        if (q.kind === 'rain' && Math.random() < 0.5) emit({ kind: 'splash', x: q.x, y: q.y, max: 0.35, size: (5 + Math.random() * 5) * U() });
        PS.splice(i, 1);
        continue;
      }
      switch (q.kind) {
        case 'petal':
          q.vy = Math.min(q.vy + 30 * dt, 55 * U()); q.vx += Math.sin(F.rt * 1.4 + q.ph) * 22 * dt;
          q.x += q.vx * dt; q.y += q.vy * dt; q.rot += q.vr * dt;
          break;
        case 'spark': q.vx *= 1 - 1.6 * dt; q.vy = q.vy * (1 - 1.6 * dt) + (q.streak ? 95 : 60) * U() * dt; q.x += q.vx * dt; q.y += q.vy * dt; break;
        case 'rocket': q.y += q.vy * dt; q.vy *= 1 - 1.2 * dt; break;
        case 'rain': q.x += q.vx * dt; q.y += q.vy * dt; break;
        case 'heart': q.y += q.vy * dt; q.x += Math.sin(q.life * 4 + q.ph) * 22 * dt; break;
        default:
      }
    }
  }
  function drawParticles(c, additive, layer) {
    c.save(); c.setTransform(DPR, 0, 0, DPR, 0, 0);
    if (additive) c.globalCompositeOperation = 'lighter';
    const glowW = glowSprite('white');
    let rain = false;
    PS.forEach(q => {
      if ((q.layer || null) !== (layer || null)) return;
      const add = q.kind === 'spark' || q.kind === 'rocket' || q.kind === 'flash';
      if (add !== additive) return;
      if (q.kind === 'rain') { rain = true; return; }
      const fade = clamp((q.max - q.life) / 0.6, 0, 1) * clamp(q.life / 0.15, 0, 1);
      switch (q.kind) {
        case 'petal':
          c.globalAlpha = fade; ell(c, q.x, q.y, q.size, q.size * (0.25 + 0.4 * Math.abs(Math.cos(q.rot))), q.rot); c.fillStyle = q.col; c.fill();
          break;
        case 'spark':
          if (q.streak) {
            c.globalAlpha = fade; c.lineCap = 'round';
            line(c, q.x - q.vx * 0.09, q.y - q.vy * 0.09, q.x, q.y, q.col, q.size * 1.5);
            const r = q.size * 3.5; c.globalAlpha = fade * 0.45; c.drawImage(glowW, q.x - r, q.y - r, r * 2, r * 2);
          } else {
            c.globalAlpha = fade; circle(c, q.x, q.y, q.size); c.fillStyle = q.col; c.fill();
            const r = q.size * 3.5; c.globalAlpha = fade * 0.5; c.drawImage(glowW, q.x - r, q.y - r, r * 2, r * 2);
          }
          break;
        case 'flash': {
          const u = q.life / q.max, r = q.size * (0.6 + u);
          c.globalAlpha = (1 - u) * 0.5; c.drawImage(glowSprite('warm'), q.x - r, q.y - r, r * 2, r * 2);
          break;
        }
        case 'rocket':
          c.globalAlpha = 0.9; circle(c, q.x, q.y, 2.2 * U()); c.fillStyle = q.col; c.fill();
          c.globalAlpha = 0.4; c.lineCap = 'round'; line(c, q.x, q.y + 3, q.x, q.y + 26 * U(), q.col, 1.8);
          break;
        case 'splash': {
          const u = q.life / q.max;
          c.globalAlpha = 0.6 * (1 - u); ell(c, q.x, q.y, q.size * (0.4 + u), q.size * (0.4 + u) * 0.3); c.strokeStyle = '#eef4fb'; c.lineWidth = 1.2; c.stroke();
          break;
        }
        case 'heart':
          c.globalAlpha = fade; heartPath(c, q.x, q.y, q.size); c.fillStyle = q.col; c.fill();
          break;
        default:
      }
    });
    if (rain) {
      c.globalAlpha = 0.5; c.strokeStyle = '#e3ebf5'; c.lineWidth = 1.3; c.beginPath();
      PS.forEach(q => { if (q.kind === 'rain') { c.moveTo(q.x, q.y); c.lineTo(q.x - q.vx * 0.03, q.y - q.vy * 0.03); } });
      c.stroke();
    }
    c.restore();
  }
  function fireflies(c, a, x0, y0, w, h) {
    if (a <= 0.02) return;
    c.save(); c.setTransform(DPR, 0, 0, DPR, 0, 0); c.globalCompositeOperation = 'lighter';
    const spr = glowSprite('firefly'), r = 9 * U();
    FIREFLY.forEach((f, i) => {
      const x = x0 + ((f.x * w + F.rt * 9 * f.sp) % w), y = y0 + f.y * h + Math.sin(F.rt * f.sp + f.ph) * 14;
      c.globalAlpha = a * (0.5 + 0.5 * Math.sin(F.rt * 2.2 * f.sp + i));
      c.drawImage(spr, x - r, y - r, r * 2, r * 2);
    });
    c.restore();
  }

  /* ---------- Teks & ikon di atas kepala (ukuran tetap di layar) ---------- */
  function tagAt(V, x, y, text, a) {
    if (a <= 0.01) return;
    const [sx, sy] = toScreen(V, x, y);
    UI.push(() => {
      const c = C.m;
      c.save(); c.setTransform(DPR, 0, 0, DPR, 0, 0); c.globalAlpha = a; c.lineJoin = 'round';
      nameTag(c, sx, sy, text);
      c.restore();
    });
  }
  function emote(V, x, y, kind, u) {
    if (u <= 0 || u >= 1) return;
    const a = seg(u, 0, 0.1) * (1 - seg(u, 0.82, 1));
    const [sx, sy] = toScreen(V, x, y);
    const s = popIn(seg(u, 0, 0.22)) * Math.min(1.25, 0.8 + U() * 0.3);
    UI.push(() => {
      const c = C.m;
      c.save(); c.setTransform(DPR, 0, 0, DPR, 0, 0); c.globalAlpha = a; c.translate(sx, sy - 8 * u); c.scale(s, s);
      c.lineJoin = 'round';
      c.beginPath(); c.moveTo(-7, -6); c.lineTo(0, 5); c.lineTo(7, -6); c.closePath(); fs(c, '#fff8e6', '#3b2414', 2.5);
      circle(c, 0, -22, 18); fs(c, '#fff8e6');
      circle(c, 0, -22, 18); c.lineWidth = 2.5; c.strokeStyle = '#3b2414'; c.stroke();
      c.beginPath(); c.moveTo(-6, -5); c.lineTo(6, -5); c.strokeStyle = '#fff8e6'; c.lineWidth = 3; c.stroke();
      if (kind === 'heart') { heartPath(c, 0, -17, 10); c.fillStyle = '#e0566b'; c.fill(); }
      else if (kind === 'note') {
        c.fillStyle = '#3b2414';
        ell(c, -6, -13, 4.2, 3.2, -0.4); c.fill(); ell(c, 6, -15, 4.2, 3.2, -0.4); c.fill();
        c.fillRect(-2.4, -30, 2.2, 17); c.fillRect(9.6, -32, 2.2, 17);
        c.beginPath(); c.moveTo(-2.4, -30); c.lineTo(11.8, -32.5); c.lineTo(11.8, -28); c.lineTo(-2.4, -25.5); c.closePath(); c.fill();
      } else if (kind === 'excl') {
        rr(c, -3, -35, 6, 15, 3); c.fillStyle = '#c0392b'; c.fill(); circle(c, 0, -14, 3.2); c.fill();
      } else if (kind === 'book') {
        c.lineWidth = 2; c.strokeStyle = '#3b2414'; c.lineJoin = 'round';
        c.beginPath(); c.moveTo(0, -14); c.quadraticCurveTo(-6, -18, -12, -16); c.lineTo(-12, -29); c.quadraticCurveTo(-6, -31, 0, -27); c.closePath(); c.fillStyle = '#6f9e6b'; c.fill(); c.stroke();
        c.beginPath(); c.moveTo(0, -14); c.quadraticCurveTo(6, -18, 12, -16); c.lineTo(12, -29); c.quadraticCurveTo(6, -31, 0, -27); c.closePath(); c.fillStyle = '#8fbf86'; c.fill(); c.stroke();
      } else if (kind === 'chat') {
        c.fillStyle = '#3b2414';
        [-8, 0, 8].forEach((dx, i) => { circle(c, dx, -22 + (REDUCED ? 0 : Math.sin(F.rt * 8 + i) * 1.5), 2.6); c.fill(); });
      } else if (kind === 'smile') {
        c.strokeStyle = '#3b2414'; c.lineWidth = 2.4; c.lineCap = 'round';
        c.beginPath(); c.arc(-6, -24, 3, Math.PI * 1.1, Math.PI * 1.9); c.stroke();
        c.beginPath(); c.arc(6, -24, 3, Math.PI * 1.1, Math.PI * 1.9); c.stroke();
        c.beginPath(); c.arc(0, -19, 6, 0.2, Math.PI - 0.2); c.stroke();
      }
      c.restore();
    });
  }
  function envelope(c, x, y, rot, s, a) {
    c.save(); c.setTransform(DPR, 0, 0, DPR, 0, 0); c.translate(x, y); c.rotate(rot); c.scale(s, s); c.globalAlpha = a;
    c.lineJoin = 'round';
    rr(c, -17, -12, 34, 24, 3); fs(c, '#fff8e6', '#3b2414', 2);
    c.beginPath(); c.moveTo(-16, -11); c.lineTo(0, 2); c.lineTo(16, -11); c.strokeStyle = '#3b2414'; c.lineWidth = 1.6; c.stroke();
    heartPath(c, 0, 5, 5.5); c.fillStyle = '#d9465f'; c.fill();
    c.restore();
  }

  function notif(c, x, y, rot, s, a) {
    c.save(); c.setTransform(DPR, 0, 0, DPR, 0, 0); c.translate(x, y); c.rotate(rot); c.scale(s, s); c.globalAlpha = a;
    c.lineJoin = 'round';
    c.beginPath(); c.moveTo(-6, 11); c.lineTo(-12, 19); c.lineTo(2, 11); c.closePath(); fs(c, '#fff8e6', '#3b2414', 2);
    rr(c, -18, -12, 36, 24, 8); fs(c, '#fff8e6', '#3b2414', 2);
    c.fillStyle = '#3b2414'; [-8, 0, 8].forEach(dx => { circle(c, dx, 0, 2.4); c.fill(); });
    circle(c, 17, -11, 6); fs(c, '#d9465f', '#fff8e6', 1.6);
    c.restore();
  }

  /* =========================================================
     Adegan
     ========================================================= */

  // 0 — Pembuka: cahaya keemasan, "Bismillah", judul film.
  function shotOpening(t, D0) {
    const c = C.m, W = C.main.width, H = C.main.height, base = Math.min(W, H);
    c.setTransform(1, 0, 0, 1, 0, 0);
    const g = c.createRadialGradient(W / 2, H * 0.46, 0, W / 2, H * 0.46, Math.max(W, H) * 0.75);
    g.addColorStop(0, '#5b2f17'); g.addColorStop(0.45, '#2c140a'); g.addColorStop(1, '#120704');
    c.fillStyle = g; c.fillRect(0, 0, W, H);
    c.globalCompositeOperation = 'lighter';
    const spr = glowSprite('warm');
    BOKEH.forEach(b => {
      const y = (((b.y - F.rt * b.sp * 0.03) % 1.2) + 1.2) % 1.2 - 0.1;
      const a = (0.22 + 0.3 * Math.sin(F.rt * b.tw + b.ph)) * smooth(F.rt / 1.4);
      const r = b.r * base;
      if (a <= 0) return;
      c.globalAlpha = a; c.drawImage(spr, b.x * W - r, y * H - r, r * 2, r * 2);
    });
    c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
    // cincin ornamen (seperti monogram di pelaminan)
    const ra = smooth(seg(t, 0.3, 1.6)) * (1 - seg(t, D0 - 1.3, D0 - 0.7));
    if (ra > 0) {
      const R = base * 0.25 * (0.9 + 0.1 * easeOut(t / 2));
      c.save(); c.translate(W / 2, H * 0.46); c.rotate(REDUCED ? 0 : F.rt * 0.05); c.globalAlpha = ra * 0.6;
      c.strokeStyle = '#e3bf73'; c.lineWidth = base * 0.004; circle(c, 0, 0, R); c.stroke();
      c.globalAlpha = ra * 0.45; c.lineWidth = base * 0.002; circle(c, 0, 0, R * 0.9); c.stroke();
      c.globalAlpha = ra * 0.85;
      for (let i = 0; i < 16; i++) { const a = i / 16 * TAU; diamond(c, Math.cos(a) * R * 1.08, Math.sin(a) * R * 1.08, base * 0.007, '#e3bf73'); }
      c.restore();
    }
    // cahaya putih → pagi di sekolah
    const b = seg(t, D0 - 1.05, D0);
    if (b > 0) {
      const r = Math.max(W, H) * (0.12 + ease(b) * 1.1);
      const bg = c.createRadialGradient(W / 2, H * 0.46, 0, W / 2, H * 0.46, r);
      bg.addColorStop(0, rgba(CREAM, 1)); bg.addColorStop(0.55, rgba(CREAM, ease(b))); bg.addColorStop(1, rgba(CREAM, 0));
      c.fillStyle = bg; c.fillRect(0, 0, W, H);
      c.globalAlpha = ease(seg(b, 0.55, 1)); c.fillStyle = CREAM; c.fillRect(0, 0, W, H); c.globalAlpha = 1;
    }
  }

  // 1 — Sejak SD lalu lulus: bermain di halaman sekolah, konfeti kelulusan, lalu berpisah ke arah masing-masing.
  function shotSD(t, D0) {
    const D1 = secs('sd'), k = D1 / 8.4, L = Math.max(1, D0 - D1), tt = t - D1, grad = t >= D1, P = portrait();
    const r1 = walk(t, 0.15 * k, 3.0 * k, -80, 560), n1 = walk(t, 0.35 * k, 3.1 * k, 1360, 700);
    const r2 = walk(t, 4.9 * k, 8.0 * k, 560, 760), n2 = walk(t, 4.7 * k, 8.0 * k, 700, 900);
    const r3 = walk(tt, 0.5 * L, 0.96 * L, 760, 160), n3 = walk(tt, 0.55 * L, 0.98 * L, 900, 1440);
    const rB = t < 4.9 * k, nB = t < 4.7 * k, apart = grad && tt >= 0.5 * L;
    const rx = grad ? r3.x : rB ? r1.x : r2.x, nx = grad ? n3.x : nB ? n1.x : n2.x;
    const rm = grad ? r3.moving : rB ? r1.moving : r2.moving, nm = grad ? n3.moving : nB ? n1.moving : n2.moving;
    const rFace = apart ? -1 : 1, nFace = grad ? (apart ? 1 : -1) : nB ? -1 : 1;
    const rl = hop(t, 3.55 * k, 26) + (grad ? hop(tt, 0.12 * L, 30) : 0), nl = hop(t, 3.75 * k, 26) + (grad ? hop(tt, 0.18 * L, 30) : 0);
    const mid = (rx + nx) / 2;
    const f = P
      ? { x: clamp(mid, 420, 940), y: 440, vw: 410, vh: 760, ay: 0.64, x0: 640, z: 1 }
      : { x: grad ? 830 : lerp(630, 760, ease(seg(t, 3.6 * k, D1))), y: short() ? 390 : 370, vw: 1280, vh: short() ? 560 : 700, z: grad ? lerp(1.07, 0.97, ease(seg(tt, 0.4 * L, L))) : lerp(1, 1.07, ease(t / D1)), x0: 640, y0: 370 };
    const V = view(0, 0, F.w, F.h, f);
    const tod = grad ? lerp(0.1, 0.32, ease(seg(tt, 0, L))) : 0.1;
    const yFace = grad ? 'cry' : (t > 3.2 * k && t < 4.6 * k ? 'surprised' : 'laugh');
    const rFaceExpr = grad ? (apart ? 'smile' : 'sad') : 'laugh';
    scene(V, tod, { sun: [1060, 140], seed: 0 }, l => {
      farLand(l, V, tod, { treeSeed: 3 });
      useLayer(l, V, 1);
      tree(l, 'round', 1290, 1.0, 2);
      school(l, 920, 0);
      flagpole(l, 330, F.rt);
      signboard(l, 512, ['Sekolah Dasar'], 108, 220);
      tree(l, 'kamboja', 96, 1.05, 4);
      tree(l, 'bush', 205, 1, 1, 0);
      tree(l, 'bush', 1180, 0.95, 2, 1);
      groundLayer(l, V);
      actor(l, 'nadzhifah-sd', nx, GY - 6, KID, nFace, frameOf(nm, 0.4), { lift: nl, face: rFaceExpr });
      actor(l, 'rifqi-sd', rx, GY + 2, KID, rFace, frameOf(rm, 0), { lift: rl, face: yFace });
      frontLayer(l, V);
    });
    const ta = seg(t, 2.4 * k, 3.0 * k) * (1 - seg(t, 7.4 * k, 8.0 * k));
    tagAt(V, rx, headY(GY + 2, KID) + rl, NAMES.groom, ta);
    tagAt(V, nx, headY(GY - 6, KID) + nl, NAMES.bride, ta);
    emote(V, rx + 6, headY(GY + 2, KID) - 30 + rl, 'excl', seg(t, 3.2 * k, 4.6 * k));
    emote(V, nx - 6, headY(GY - 6, KID) - 30 + nl, 'note', seg(t, 3.5 * k, 4.9 * k));
    if (!F.fired.bell && t > 0.2) { F.fired.bell = true; sfx('bell'); }
    // kelulusan: konfeti & kelopak, lalu saling melambai dari jauh
    if (grad && !F.fired.grad) {
      F.fired.grad = true; sfx('graduate');
      const [cx, cy] = toScreen(V, mid, GY - 320);
      petals(cx, cy, 30, ['#f4d77d', '#f6c3cc', '#a8c8f0', '#fffaf0', '#9ccb98'], F.w * 0.7);
    }
    if (grad) emote(V, nx - 6, headY(GY - 6, KID) - 30 + nl, 'smile', seg(tt, 0.7 * L, L));
  }

  // 2 — Enam tahun mondok (layar terbelah, siang-malam berganti, belajar) lalu awal kuliah: kabar lewat notifikasi.
  function shotPondok(t, D0) {
    const D1 = secs('pondok'), k = D1 / 7.8, k2 = (D0 - D1) / 8, kuliah = t >= D1;
    const P = portrait(), gap = 8;
    const cyc = t / (D1 / 3); // tiga putaran siang-malam: waktu berjalan
    const tod = kuliah ? lerp(0.62, 0.92, ease(seg(t, D1, D1 + 3 * k2))) : 0.42 + 0.48 * (0.5 - 0.5 * Math.cos(cyc * TAU));
    const lit = smooth(seg(tod, 0.72, 0.95));
    const A1 = P ? [0, 0, F.w, F.h / 2 - gap / 2] : [0, 0, F.w / 2 - gap / 2, F.h];
    const A2 = P ? [0, F.h / 2 + gap / 2, F.w, F.h / 2 - gap / 2] : [F.w / 2 + gap / 2, 0, F.w / 2 - gap / 2, F.h];
    const r = kuliah ? walk(t, D1 + 0.2 * k2, D1 + 2.4 * k2, 300, 600) : walk(t, 0.25 * k, 3.4 * k, 260, 600);
    const n = kuliah ? walk(t, D1 + 0.3 * k2, D1 + 2.5 * k2, 980, 680) : walk(t, 0.45 * k, 3.6 * k, 1020, 680);
    const push = ease(t / D0) * 0.08;
    const fR = P ? { x: 600, y: 430, vw: 480, vh: 560, ay: 0.68, z: 1 + push } : { x: 600, y: 380, vw: 640, vh: short() ? 560 : 720, ay: 0.52, z: 1 + push };
    const fN = Object.assign({}, fR, { x: 680 });
    const VR = view(A1[0], A1[1], A1[2], A1[3], fR), VN = view(A2[0], A2[1], A2[2], A2[3], fN);
    // kabar: [waktu mulai, dari Yadul?]
    const L = [[D1 + 2.6 * k2, true], [D1 + 4.2 * k2, false], [D1 + 5.8 * k2, true]];
    const hopR = L.reduce((h, [s0, fromR]) => h + (fromR ? 0 : hop(t, s0 + 1.3, 22)), 0);
    const hopN = L.reduce((h, [s0, fromR]) => h + (fromR ? hop(t, s0 + 1.3, 22) : 0), 0);
    // ekspresi: belajar (berpikir) selama mondok; terkejut lalu senang saat kabar datang
    const arrived = toR => L.filter(([s0, fromR]) => fromR !== toR && t >= s0 + 1.3).map(([s0]) => s0 + 1.3).pop();
    const mood = (toR, idle, happy) => { const a = arrived(toR); return a == null ? idle : t - a < 1.1 ? 'surprised' : happy; };
    const rFace = kuliah ? mood(true, 'thinking', 'laugh') : (Math.floor(cyc) % 2 ? 'serious' : 'thinking');
    const nFace = kuliah ? mood(false, 'smile', 'happy') : (Math.floor(cyc) % 2 ? 'happy' : 'confused');
    const town = (l, V, seed, a, b) => {
      farLand(l, V, tod, { treeSeed: seed, treeTypes: ['round', 'banana'] });
      useLayer(l, V, 1);
      house(l, a, 548, 0.78, seed * 0.07); house(l, b, 552, 0.72, seed * 0.13);
      lampPost(l, 640, lit);
      groundLayer(l, V);
    };
    scene(VR, tod, { sun: [960, 210], moon: [400, 150], seed: 2 }, l => {
      if (kuliah) town(l, VR, 7, 260, 860);
      else {
        farLand(l, VR, tod, { treeSeed: 7, treeTypes: ['bamboo', 'round', 'banana'] });
        useLayer(l, VR, 1);
        tree(l, 'banana', 330, 0.95, 3);
        masjid(l, 600, { s: 0.7, dome: '#4f8a5b', hi: '#9ccb98', trim: '#5f8f62', minaret: 290 }, lit);
        tree(l, 'bamboo', 900, 0.9, 5);
        gapura(l, 600, PONDOK.groom, lit, '#5f9a6a');
        groundLayer(l, VR);
      }
      actor(l, kuliah ? 'rifqi-dewasa' : 'rifqi-santri', r.x, GY, kuliah ? ADULT : TEEN, 1, frameOf(r.moving, 0), { lift: hopR, face: rFace });
      frontLayer(l, VR);
    });
    scene(VN, tod, { sun: [320, 210], moon: [880, 150], seed: 5 }, l => {
      if (kuliah) town(l, VN, 13, 380, 980);
      else {
        farLand(l, VN, tod, { treeSeed: 13, treeTypes: ['kamboja', 'round', 'bamboo'] });
        useLayer(l, VN, 1);
        tree(l, 'kamboja', 380, 0.95, 6);
        masjid(l, 680, { s: 0.7, dome: '#d4a23a', hi: '#f7df92', trim: '#a8663f', minaret: -290 }, lit);
        tree(l, 'round', 960, 0.9, 7);
        gapura(l, 680, PONDOK.bride, lit, '#d8ad4c');
        groundLayer(l, VN);
      }
      actor(l, kuliah ? 'nadzhifah-dewasa' : 'nadzhifah-santri', n.x, GY - 4, kuliah ? ADULT : TEEN, -1, frameOf(n.moving, 0.4), { lift: hopN, face: nFace });
      frontLayer(l, VN);
    });
    divider(A1, A2, P);
    const sc = kuliah ? ADULT : TEEN;
    const ta = kuliah ? seg(t, D1 + 1.6 * k2, D1 + 2.2 * k2) * (1 - seg(t, D0 - 0.8, D0 - 0.3)) : seg(t, 2.6 * k, 3.4 * k) * (1 - seg(t, D1 - 0.6, D1 - 0.1));
    tagAt(VR, r.x, headY(GY, sc) + hopR, NAMES.groom, ta);
    tagAt(VN, n.x, headY(GY - 4, sc) + hopN, NAMES.bride, ta);
    fireflies(C.m, lit * 0.8, 0, F.h * 0.35, F.w, F.h * 0.55);
    if (!kuliah) {
      // waktu berjalan: tahun ke-1 … 6, sambil belajar
      const year = Math.min(6, 1 + Math.floor(t / (D1 / 6)));
      const ya = seg(t, 0.4, 1) * (1 - seg(t, D1 - 0.5, D1));
      UI.push(() => { const c = C.m; c.save(); c.setTransform(DPR, 0, 0, DPR, 0, 0); c.globalAlpha = ya; nameTag(c, F.w / 2, P ? 34 : 44, 'Tahun ke-' + year); c.restore(); });
      const beat = (t % (D1 / 3)) / (D1 / 3);
      emote(VR, r.x + 4, headY(GY, TEEN) - 6, 'book', seg(beat, 0.15, 0.85));
      emote(VN, n.x - 4, headY(GY - 4, TEEN) - 6, 'book', seg(beat, 0.25, 0.95));
      return;
    }
    // kabar bolak-balik lewat notifikasi
    L.forEach(([s0, fromR], i) => {
      const u = (t - s0) / 1.3;
      const from = fromR ? toScreen(VR, r.x + 16, GY - 70) : toScreen(VN, n.x - 16, GY - 74);
      const to = fromR ? toScreen(VN, n.x - 16, GY - 74) : toScreen(VR, r.x + 16, GY - 70);
      if (u > 0 && u < 1) {
        const e = ease(u), dx = to[0] - from[0], dy = to[1] - from[1], dist = Math.hypot(dx, dy);
        const cx = (from[0] + to[0]) / 2 + (P ? dist * 0.32 * (i % 2 ? -1 : 1) : 0), cy = (from[1] + to[1]) / 2 - (P ? 0 : dist * 0.42);
        const v = 1 - e, x = v * v * from[0] + 2 * v * e * cx + e * e * to[0], y = v * v * from[1] + 2 * v * e * cy + e * e * to[1];
        const scl = (0.9 + 0.5 * Math.sin(Math.PI * u)) * U();
        UI.push(() => notif(C.m, x, y, (fromR ? 1 : -1) * (0.2 - 0.4 * e) + Math.sin(F.rt * 6) * 0.05, scl * 1.2, seg(u, 0, 0.08) * (1 - seg(u, 0.94, 1))));
      }
      const key = 'notif' + i;
      if (u > 0 && !F.fired[key + 's']) { F.fired[key + 's'] = true; sfx('notif'); }
      if (u >= 1 && !F.fired[key]) { F.fired[key] = true; sparkles(to[0], to[1], 8, '#ffd98a'); }
      if (fromR) emote(VN, n.x - 4, headY(GY - 4, ADULT) - 6, i === 2 ? 'heart' : 'smile', (t - s0 - 1.3) / 1.6);
      else emote(VR, r.x + 4, headY(GY, ADULT) - 6, 'chat', (t - s0 - 1.3) / 1.6);
    });
  }
  function divider(A1, A2, P) {
    UI.push(() => {
      const c = C.m;
      c.save(); c.setTransform(DPR, 0, 0, DPR, 0, 0);
      if (P) {
        const y0 = A1[1] + A1[3], y1 = A2[1], mid = (y0 + y1) / 2;
        c.fillStyle = '#2a170c'; c.fillRect(0, y0 - 1, F.w, y1 - y0 + 2);
        c.fillStyle = '#e3bf73'; c.fillRect(0, mid - 1, F.w, 2);
        c.translate(F.w / 2, mid);
      } else {
        const x0 = A1[0] + A1[2], x1 = A2[0], mid = (x0 + x1) / 2;
        c.fillStyle = '#2a170c'; c.fillRect(x0 - 1, 0, x1 - x0 + 2, F.h);
        c.fillStyle = '#e3bf73'; c.fillRect(mid - 1, 0, 2, F.h);
        c.translate(mid, F.h / 2);
      }
      c.rotate(Math.PI / 4);
      rr(c, -11, -11, 22, 22, 4); fs(c, '#2a170c', '#e3bf73', 2.5);
      rr(c, -5, -5, 10, 10, 2); fs(c, '#e3bf73');
      c.restore();
    });
  }

  // 3 — Salah tingkah (semester empat): senja di bukit, saung, pohon kamboja.
  function shotRasa(t, D0) {
    const k = D0 / 7.4, u = t / D0, P = portrait();
    const tod = lerp(0.72, 0.8, u);
    const r = walk(t, 0.1 * k, 2.8 * k, 70, 570);
    const nFace = t < 2.5 * k ? 1 : -1, nx = 770;
    const heartK = seg(t, 3.1 * k, 3.9 * k);
    const sun = [800, 468];
    const f = P
      ? { x: lerp(540, 670, ease(seg(t, 0, 3.2 * k))), y: 440, vw: 440, vh: 760, ay: 0.64, z: 1 + 0.08 * ease(seg(t, 3.2 * k, D0)), x0: 640 }
      : { x: lerp(600, 690, ease(u)), y: short() ? 390 : 372, vw: 1280, vh: short() ? 560 : 700, z: lerp(1, 1.14, ease(u)), x0: 640, y0: 372 };
    const V = view(0, 0, F.w, F.h, f);
    scene(V, tod, { sun, sunR: 62, sunWarm: 0.85, sunGlow: 7, seed: 9, glowNight: 1, skyFx: (m, V2) => sunRays(m, V2, 1, sun) }, l => {
      farLand(l, V, tod, { treeSeed: 21, treeTypes: ['kamboja', 'banana', 'bamboo'], avoid: [[toScreen(V, (r.x + nx) / 2, 0)[0], 150 * V.fit], [toScreen(V, sun[0], 0, 0.04)[0], 120 * V.fit]] });
      useLayer(l, V, 1);
      l.beginPath(); l.moveTo(820, 560);
      l.bezierCurveTo(900, 520, 980, 470, 1100, 466); l.bezierCurveTo(1220, 462, 1320, 500, 1460, 560); l.closePath();
      const g = l.createLinearGradient(0, 460, 0, 560); g.addColorStop(0, '#a9c486'); g.addColorStop(1, '#93b26f');
      l.fillStyle = g; l.fill();
      l.beginPath(); l.moveTo(840, 552); l.bezierCurveTo(910, 516, 985, 474, 1100, 470); l.strokeStyle = 'rgba(214,232,172,.8)'; l.lineWidth = 3; l.stroke();
      saung(l, 1190, 486, 0.82);
      drawTree(l, { type: 'kamboja', seed: 6, shake: 0 }, 1010, 492, 1.22, F.rt);
      groundLayer(l, V);
      actor(l, 'nadzhifah-dewasa', nx, GY - 4, ADULT, nFace, 2, { face: heartK >= 1 ? 'love' : 'shy' });
      actor(l, 'rifqi-dewasa', r.x, GY, ADULT, 1, frameOf(r.moving, 0), { face: heartK >= 1 ? 'love' : 'nervous' });
      bigHeart(l, (r.x + nx) / 2 + 4, GY - 232, heartK, F.rt);
      frontLayer(l, V);
    });
    // kelopak kamboja berguguran & hati kecil
    if (!REDUCED && Math.random() < 3.2 * (1 / 60)) { const [tx, ty] = toScreen(V, 1010 + (Math.random() - 0.5) * 160, 330); petals(tx, ty, 1, ['#fffaf0', '#fff1d0', '#f6c3cc'], 40); }
    if (t > 1.2 * k && !F.fired.gugup) { F.fired.gugup = true; sfx('nervous'); }
    if (heartK > 0 && !F.fired.heart) { F.fired.heart = true; sfx('romance'); const [hx, hy] = toScreen(V, (r.x + nx) / 2, GY - 245); sparkles(hx, hy, 18, '#ffd1dc'); }
    if (heartK >= 1 && !REDUCED && Math.random() < 0.06) { const [hx, hy] = toScreen(V, (r.x + nx) / 2 + (Math.random() - 0.5) * 90, GY - 250); emit({ kind: 'heart', x: hx, y: hy, vy: -30 * U(), max: 1.8, size: (5 + Math.random() * 4) * U(), col: ['#e47a8a', '#f2a0b0', '#d9566b'][Math.floor(Math.random() * 3)] }); }
    fireflies(C.m, seg(t, 4.2 * k, D0) * 0.7, 0, F.h * 0.4, F.w, F.h * 0.5);
  }

  // 5 — Ta'aruf: siang teduh di depan rumah; berdiri berjarak sopan, saling mengenal dengan niat serius.
  function shotTaaruf(t, D0) {
    const k = D0 / 6.4, u = t / D0, P = portrait();
    const tod = lerp(0.3, 0.42, u);
    const r = walk(t, 0.1 * k, 2.2 * k, 120, 500), n = walk(t, 0.2 * k, 2.3 * k, 1180, 800);
    const talk = t > 2.6 * k;
    const f = P
      ? { x: clamp((r.x + n.x) / 2, 420, 860), y: 440, vw: 440, vh: 760, ay: 0.64, x0: 640 }
      : { x: lerp(640, 652, u), y: short() ? 390 : 372, vw: 1280, vh: short() ? 560 : 700, z: lerp(1, 1.1, ease(u)), x0: 640, y0: 372 };
    const V = view(0, 0, F.w, F.h, f);
    scene(V, tod, { sun: [980, 170], seed: 17 }, l => {
      farLand(l, V, tod, { treeSeed: 27, treeTypes: ['round', 'banana', 'kamboja'] });
      useLayer(l, V, 1);
      house(l, 650, 548, 0.95, 0.4);
      tree(l, 'kamboja', 250, 1, 5);
      tree(l, 'bush', 1060, 0.95, 3, 1);
      groundLayer(l, V);
      actor(l, 'nadzhifah-dewasa', n.x, GY - 4, ADULT, -1, frameOf(n.moving, 0.4), { face: talk && t > 4.6 * k ? 'shy' : 'smile' });
      // halo & sayap: sedang "jaga sikap" — humor ringan, bukan tentang ibadah
      actor(l, 'rifqi-dewasa', r.x, GY, ADULT, 1, frameOf(r.moving, 0), { face: talk && t > 4.2 * k ? 'smile' : 'serious' });
      frontLayer(l, V);
    });
    emote(V, r.x + 6, headY(GY, ADULT) - 30, 'chat', seg(t, 2.6 * k, 3.8 * k));
    emote(V, n.x - 6, headY(GY - 4, ADULT) - 30, 'chat', seg(t, 3.4 * k, 4.6 * k));
    emote(V, n.x - 6, headY(GY - 4, ADULT) - 30, 'smile', seg(t, 4.8 * k, D0));
  }

  // 6 — Melangkah bersama: hujan, payung geulis, lalu pelangi.
  function shotBersama(t, D0) {
    const k = D0 / 7.8, u = t / D0, P = portrait();
    const rain = 1 - smooth(seg(t, 3.9 * k, 5.7 * k));
    const tod = lerp(0.42, 0.6, u);
    const x = lerp(170, 1150, u), rx = x - 36, nx = x + 34;
    const f = P
      ? { x: x + 10, y: 440, vw: 440, vh: 760, ay: 0.64, x0: 640 }
      : { x: x + 90, y: short() ? 390 : 372, vw: 1280, vh: short() ? 560 : 700, x0: 640, y0: 372, z: 1.04 };
    const V = view(0, 0, F.w, F.h, f);
    const arc = smooth(seg(t, 4.6 * k, 6.3 * k));
    scene(V, tod, { rain, sun: [x + 520, 210], seed: 15, clouds: 1 + rain * 0.7, glowNight: 0.35 + rain * 0.4, tint: mix(TINT(tod), RAIN.tint, rain), tintA: lerp(TINT_A(tod), 0.16, rain), skyFx: (m, V2) => rainbow(m, V2, arc) }, l => {
      farLand(l, V, tod, { rain, treeSeed: 31, treeTypes: ['banana', 'bamboo', 'round'] });
      useLayer(l, V, 0.85);
      const s = spanX(V, 0.85);
      for (let i = Math.floor((s[0] - 300) / 560); i <= Math.ceil((s[1] + 300) / 560); i++) {
        const hx = i * 560 + hash(i * 3.7) * 160;
        house(l, hx, 548, 0.6 + hash(i * 1.9) * 0.08, hash(i * 5.3));
        drawTree(l, { type: hash(i * 8.1) > 0.5 ? 'banana' : 'bamboo', seed: i, shake: 0 }, hx + 250, 552, 0.72, F.rt);
      }
      haze(l, V, 0.08 + rain * 0.1, mix(SKY_LOW(tod), RAIN.low, rain));
      groundLayer(l, V);
      if (rain > 0.02) {
        const s1 = spanX(V, 1);
        l.globalAlpha = rain;
        l.fillStyle = 'rgba(95,110,130,.16)'; l.fillRect(s1[0] - 40, GY - 33, s1[1] - s1[0] + 80, 68);
        for (let i = Math.floor(s1[0] / 230) - 1; i <= Math.ceil(s1[1] / 230); i++) {
          const px = i * 230 + hash(i * 6.1) * 90, py = GY + 6 + hash(i * 2.7) * 22, pr = 26 + hash(i * 3.9) * 22;
          ell(l, px, py, pr, pr * 0.22); l.fillStyle = 'rgba(205,220,235,.55)'; l.fill();
          ell(l, px - pr * 0.3, py - 1, pr * 0.35, pr * 0.06); l.fillStyle = 'rgba(255,255,255,.5)'; l.fill();
        }
        l.globalAlpha = 1;
      }
      for (let i = Math.floor((spanX(V, 1)[0] - 200) / 420); i <= Math.ceil((spanX(V, 1)[1] + 200) / 420); i++) lampPost(l, i * 420 + 120, 0.9);
      actor(l, 'nadzhifah-dewasa', nx, GY - 6, ADULT, 1, frameOf(true, 0.5), { face: arc > 0.5 ? 'happy' : 'shy' });
      actor(l, 'rifqi-dewasa', rx, GY, ADULT, 1, frameOf(true, 0), { face: arc > 0.5 ? 'laugh' : 'love' });
      payung(l, x - 4, GY - 168, 1 - seg(t, 5.3 * k, 6.1 * k), F.rt);
      frontLayer(l, V);
    });
    if (!REDUCED && rain > 0.02) {
      const n = Math.round(rain * 7 * (F.w * F.h) / 800000 + rain * 2);
      for (let i = 0; i < n; i++) {
        const floor = F.h * (0.55 + Math.random() * 0.4);
        emit({ kind: 'rain', x: Math.random() * (F.w + 200) - 50, y: -20, vx: -120 * U(), vy: 900 * U(), max: floor / (900 * U()), size: 1 });
      }
    }
  }

  // 7 — Menuju halal: malam di pelaminan, lalu penutup dengan kembang api.
  function shotNikah(t, D0) {
    const D1 = secs('nikah'), k = D1 / 8.6, P = portrait();
    const walkEnd = 3.5 * k, seat = 3.75 * k;
    const g = walk(t, 0.2 * k, walkEnd, -70, 452);
    const seated = t >= seat;
    const tail = ease(seg(t, D1 - 0.2, D0 - 0.6));
    const zoom = seated ? lerp(1.18, 1.0, ease(seg(t, seat, D1))) : 1.06;
    const f = P
      ? { x: seated ? 640 : clamp(g.x + 60, 300, 640), y: lerp(400, 120, tail), vw: 520, vh: 780, ay: 0.64, z: zoom, x0: 640, y0: 400 }
      : { x: seated ? 640 : lerp(420, 600, ease(seg(t, 0, walkEnd))), y: lerp(short() ? 360 : 330, 80, tail), vw: 1280, vh: short() ? 600 : 760, z: zoom, x0: 640, y0: 330 };
    const V = view(0, 0, F.w, F.h, f);
    scene(V, 1, { moon: [300, 130], seed: 21, glowNight: 1, skyTop: m => drawParticles(m, true, 'sky') }, l => {
      farLand(l, V, 1, { treeSeed: 41, treeTypes: ['kamboja', 'round', 'bamboo'] });
      groundLayer(l, V);
      const a = penjor(l, 150, F.rt, 1, false), b = penjor(l, 1130, F.rt, 2, true);
      stringLights(l, a, [300, 150], F.rt); stringLights(l, [980, 150], b, F.rt);
      tree(l, 'bush', 300, 0.9, 3, 1); tree(l, 'bush', 985, 0.9, 4, 1);
      l.save(); l.translate(640, BASE);
      pelaminanBack(l);
      if (seated && IM.couple && (!FACES || FACES.coupleReady())) {
        const img = IM.couple, fw = 768, fh = 512, kk = img.naturalWidth / (fw * 2);
        const cyc = ((t - seat) * 1000) % 4540;
        const fr = cyc < 2200 ? 0 : cyc < 2320 ? 1 : cyc < 2440 ? 2 : 3;
        const bob = REDUCED ? 0 : Math.sin(F.rt * 1.6) * 1.2;
        l.drawImage(img, (fr % 2) * fw * kk, Math.floor(fr / 2) * fh * kk, fw * kk, fh * kk, -fw * COUPLE_SC / 2, -46 - 465 * COUPLE_SC + bob, fw * COUPLE_SC, fh * COUPLE_SC);
        if (FACES) FACES.onCouple(l, -fw * COUPLE_SC / 2, -46 - 465 * COUPLE_SC + bob, fw * COUPLE_SC, fh * COUPLE_SC);
        A.glow(0, -170, 260, 'white', 0.25 * (1 - seg(t, seat, seat + 2)));
      }
      pelaminanFront(l, F.rt);
      l.restore();
      carpet(l, 640);
      if (!seated) {
        actor(l, 'bride', g.x + 50, GY - 8, ADULT, 1, frameOf(g.moving, 0.4), { face: 'happy' });
        actor(l, 'groom', g.x, GY, ADULT, 1, frameOf(g.moving, 0), { face: 'laugh' });
      }
      frontLayer(l, V);
    });
    // kilat lembut saat pengantin duduk di pelaminan
    const fl = bump(t, seat - 0.45, seat + 0.55);
    if (fl > 0) UI.push(() => { const c = C.m; c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = fl * 0.85; c.fillStyle = CREAM; c.fillRect(0, 0, C.main.width, C.main.height); c.restore(); });
    if (seated && !F.fired.seat) { F.fired.seat = true; if (window.WeddingMusic) window.WeddingMusic.sfx('celebrate'); const [px, py] = toScreen(V, 640, 200); petals(px, py - F.h * 0.3, 26, ['#fffaf0', '#f6c3cc', '#fff1d0', '#f4d77d'], F.w * 0.8); }
    if (seated && !REDUCED && Math.random() < 0.05) petals(Math.random() * F.w, -10, 1, ['#fffaf0', '#f6c3cc', '#fff1d0']);
    // kembang api di langit
    if (seated) {
      const every = 0.75;
      const idx = Math.floor((t - seat - 0.5) / every);
      if (idx >= 0 && !F.fired['fw' + idx]) {
        F.fired['fw' + idx] = true;
        const xs = [0.2, 0.8, 0.5, 0.32, 0.68, 0.12, 0.88, 0.42, 0.58];
        const cols = ['#ffd77a', '#ffb3c1', '#fff4d6', '#c9f0ff', '#f7c6ff'];
        const top = toScreen(V, 0, 470, 0.15)[1];
        rocket(F.w * xs[idx % xs.length], Math.min(F.h * 0.7, top), F.h * (0.1 + hash(idx * 3.3) * 0.16), cols[idx % cols.length]);
      }
    }
    fireflies(C.m, 0.7, 0, F.h * 0.45, F.w, F.h * 0.45);
    // akhir film: cahaya krem menutup layar
    const end = seg(t, D0 - 0.9, D0);
    if (end > 0) UI.push(() => { const c = C.m; c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = ease(end); c.fillStyle = CREAM; c.fillRect(0, 0, C.main.width, C.main.height); c.restore(); });
  }

  /* =========================================================
     Linimasa
     ========================================================= */
  const OPEN_SECS = 4.4;
  // faces: ekspresi yang dipakai adegan (dimuat satu-dua adegan lebih awal; adegan menunggu wajahnya siap).
  // later: ekspresi yang baru dipakai beberapa detik kemudian (dimuat saat adegan mulai; sebelum siap, tampil
  // ekspresi lain orang yang sama yang sudah termuat — tidak pernah tanpa kepala).
  const shot = (o, needs, faces, later) => Object.assign(o, { needs: needs.concat(FACES ? faces : []), faces, later: later || [] });
  const SHOTS = [
    shot({ id: 'opening', dur: OPEN_SECS, draw: shotOpening }, [], []),
    shot({ id: 'sd', dur: secs('sd') + secs('lulus'), draw: shotSD, enter: 'flash', holdBefore: 1.15 }, ['male', 'female', 'maskMale', 'maskFemale'],
      ['yadul/laugh', 'rahma/laugh'], ['yadul/surprised', 'yadul/cry', 'rahma/sad', 'rahma/smile']),
    shot({ id: 'pondok', dur: secs('pondok') + secs('sahabat'), draw: shotPondok, enter: 'split' }, ['male', 'female'],
      ['yadul/thinking', 'yadul/serious', 'yadul/surprised', 'yadul/laugh', 'rahma/confused', 'rahma/happy', 'rahma/smile', 'rahma/surprised']),
    shot({ id: 'rasa', dur: secs('rasa'), draw: shotRasa, enter: 'dissolve' }, ['male', 'female'], ['yadul/nervous', 'yadul/love', 'rahma/shy', 'rahma/love']),
    shot({ id: 'taaruf', dur: secs('taaruf'), draw: shotTaaruf, enter: 'dissolve' }, ['male', 'female'], ['yadul/serious', 'yadul/smile', 'rahma/smile', 'rahma/shy']),
    shot({ id: 'bersama', dur: secs('bersama'), draw: shotBersama, enter: 'dissolve' }, ['male', 'female'], ['yadul/love', 'yadul/laugh', 'rahma/shy', 'rahma/happy']),
    shot({ id: 'nikah', dur: secs('nikah') + clamp(Number(ENDING.seconds) || 3.6, 2, 8), draw: shotNikah, enter: 'dissolve' }, ['groom', 'bride', 'couple'], ['yadul/laugh', 'rahma/happy'])
  ];
  let TOTAL = 0;
  SHOTS.forEach(s => { s.start = TOTAL; TOTAL += s.dur; });

  // Teks yang tampil pada detik tertentu di sebuah adegan.
  function captionAt(sh, t) {
    const win = (id, a, b) => (t >= a && t <= b) ? Object.assign({ key: id }, chapter(id)) : null;
    switch (sh.id) {
      case 'rasa': case 'taaruf': case 'bersama': return win(sh.id, 0.6, sh.dur - 0.35);
      case 'sd': { const D1 = secs('sd'); return win('sd', 0.6, D1 - 0.3) || win('lulus', D1 + 0.35, sh.dur - 0.35); }
      case 'pondok': { const D1 = secs('pondok'); return win('pondok', 0.6, D1 - 0.3) || win('sahabat', D1 + 0.35, sh.dur - 0.35); }
      case 'nikah': { const D1 = secs('nikah'); return win('nikah', 0.6, D1 - 0.35) || ((t >= D1 && t <= sh.dur - 0.7) ? { key: 'ending', title: ENDING.title, text: ENDING.text, ending: true } : null); }
      default: return null;
    }
  }

  /* =========================================================
     Pemutaran
     ========================================================= */
  function shotIndexAt(t) { let i = 0; while (i < SHOTS.length - 1 && t >= SHOTS[i + 1].start) i++; return i; }
  function enterShot(i) {
    const sh = SHOTS[i];
    if (F.shot >= 0 && (sh.enter === 'dissolve' || sh.enter === 'split')) {
      C.s.setTransform(1, 0, 0, 1, 0, 0); C.s.globalCompositeOperation = 'copy'; C.s.drawImage(C.main, 0, 0); C.s.globalCompositeOperation = 'source-over';
    }
    F.trans = sh.enter && F.shot >= 0 ? { kind: sh.enter, dur: sh.enter === 'split' ? 1.3 : sh.enter === 'flash' ? 0.9 : 1.1 } : null;
    F.shot = i;
    F.fired = {};
    if (FACES) FACES.preload(sh.later.concat(SHOTS[i + 1] ? SHOTS[i + 1].faces : []));
    PS.length = 0;
  }
  function step(dt) {
    let next = F.t + dt;
    for (let i = F.shot + 1; i < SHOTS.length; i++) {
      const sh = SHOTS[i], gate = sh.start - (sh.holdBefore || 0);
      if (next < gate) break;
      if (!ready(sh.needs) && F.waited < 12) { next = Math.max(F.t, Math.min(next, gate - 0.0001)); F.waited += dt; break; }
    }
    F.t = next;
    if (F.t >= TOTAL) return false;
    const i = shotIndexAt(F.t);
    if (i !== F.shot) enterShot(i);
    return true;
  }
  function overlayTransition(t) {
    const tr = F.trans;
    if (!tr) return;
    const u = t / tr.dur;
    if (u >= 1) { F.trans = null; return; }
    const c = C.m, W = C.main.width, H = C.main.height;
    c.save(); c.setTransform(1, 0, 0, 1, 0, 0);
    if (tr.kind === 'flash') {
      c.globalAlpha = 1 - ease(u); c.fillStyle = CREAM; c.fillRect(0, 0, W, H);
    } else if (tr.kind === 'dissolve') {
      const e = ease(u), s = 1 + 0.035 * e;
      c.globalAlpha = 1 - e; c.drawImage(C.snap, W * (1 - s) / 2, H * (1 - s) / 2, W * s, H * s);
    } else if (tr.kind === 'split') {
      const e = ease(u);
      if (portrait()) {
        const d = e * H * 0.56;
        c.drawImage(C.snap, 0, 0, W, H / 2, 0, -d, W, H / 2);
        c.drawImage(C.snap, 0, H / 2, W, H / 2, 0, H / 2 + d, W, H / 2);
      } else {
        const d = e * W * 0.56;
        c.drawImage(C.snap, 0, 0, W / 2, H, -d, 0, W / 2, H);
        c.drawImage(C.snap, W / 2, 0, W / 2, H, W / 2 + d, 0, W / 2, H);
      }
    }
    c.restore();
  }
  function vignette(c) {
    const W = C.main.width, H = C.main.height;
    if (!F.vignette) {
      F.vignette = c.createRadialGradient(W / 2, H * 0.55, Math.min(W, H) * 0.35, W / 2, H * 0.55, Math.max(W, H) * 0.8);
      F.vignette.addColorStop(0, 'rgba(30,14,6,0)'); F.vignette.addColorStop(1, 'rgba(30,14,6,.34)');
    }
    c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = F.vignette; c.fillRect(0, 0, W, H);
  }
  function render(dt) {
    const sh = SHOTS[F.shot], t = F.t - sh.start, c = C.m;
    c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
    UI = [];
    GLOWS.length = 0;
    const prevSink = A.glowSink;
    A.glowSink = sinkGlow;
    sh.draw(t, sh.dur);
    A.glowSink = prevSink;
    drawGlows(c);
    updateParticles(dt);
    drawParticles(c, false, null);
    drawParticles(c, true, null);
    if (sh.id !== 'opening') vignette(c);
    UI.forEach(fn => fn());
    overlayTransition(t);
    syncDom(sh, t);
  }

  /* ---------- Teks DOM ---------- */
  function syncDom(sh, t) {
    if (D.open) {
      const on = sh.id === 'opening';
      const T = on ? t : 99, D0 = SHOTS[0].dur;
      D.openLines.forEach((el, i) => el.classList.toggle('is-in', on && T >= [0.35, 0.95, 1.6][i]));
      D.open.classList.toggle('is-out', !on || T >= D0 - 0.95);
    }
    const cap = captionAt(sh, t);
    const key = cap ? cap.key : null;
    if (key === F.capKey) return;
    F.capKey = key;
    window.clearTimeout(F.capTimer);
    const wasIn = D.caption.classList.contains('is-in');
    D.caption.classList.remove('is-in');
    D.screen.classList.toggle('has-caption', !!cap);
    if (!cap) return;
    if (window.WeddingMusic && !F.finishing) window.WeddingMusic.sfx('page');
    F.capTimer = window.setTimeout(() => {
      D.capTitle.textContent = cap.title || '';
      D.capText.textContent = cap.text || '';
      D.caption.classList.toggle('is-ending', !!cap.ending);
      D.screen.dataset.cap = cap.key; // posisi teks per adegan (film.css), mengikuti area kosong tiap komposisi
      void D.caption.offsetWidth;
      D.caption.classList.add('is-in');
    }, wasIn ? 420 : 30);
  }

  function loop(now) {
    F.raf = 0;
    if (!F.playing) return;
    if (document.hidden) { F.last = 0; F.raf = window.requestAnimationFrame(loop); return; }
    const dt = F.last ? Math.min(0.05, (now - F.last) / 1000) : 0;
    F.last = now;
    F.rt += dt;
    if (!step(dt)) { finish(false); return; }
    render(dt);
    F.raf = window.requestAnimationFrame(loop);
  }

  function finish(fast) {
    if (F.finishing) return;
    F.finishing = true;
    window.clearTimeout(F.capTimer);
    D.caption.classList.remove('is-in');
    D.screen.classList.remove('is-playing');
    D.screen.classList.add('is-leaving');
    const done = F.done;
    F.done = null;
    if (typeof done === 'function') done();
    window.setTimeout(() => {
      F.playing = false;
      if (F.raf) window.cancelAnimationFrame(F.raf);
      F.raf = 0;
      D.screen.hidden = true;
      D.screen.classList.remove('is-leaving');
      // Lepas memori kanvas film (3 × layar penuh) selama game berjalan; play() mengalokasikannya lagi bila diputar ulang.
      [C.main, C.land, C.snap].forEach(cv => { cv.width = 1; cv.height = 1; });
      TREE_CACHE.clear();
    }, fast ? 750 : 1150);
  }
  function skip() { if (F.playing && !F.finishing) finish(true); }

  function mount() {
    if (D.screen) return true;
    D.screen = document.getElementById('film-screen');
    C.main = document.getElementById('film-canvas');
    if (!D.screen || !C.main || !C.main.getContext) { D.screen = null; return false; }
    C.m = C.main.getContext('2d');
    C.land = makeCanvas(1, 1); C.l = C.land.getContext('2d');
    C.snap = makeCanvas(1, 1); C.s = C.snap.getContext('2d');
    D.caption = document.getElementById('film-caption');
    D.capTitle = document.getElementById('film-cap-title');
    D.capText = document.getElementById('film-cap-text');
    D.open = document.getElementById('film-open');
    D.openLines = D.open ? Array.from(D.open.children) : [];
    const intro = Object.assign({ kicker: 'Bismillahirrahmanirrahim', title: 'Kisah Kami', names: NAMES.bride + ' & ' + NAMES.groom }, STORY.intro || {});
    if (D.openLines[0]) D.openLines[0].textContent = intro.kicker;
    if (D.openLines[1]) D.openLines[1].textContent = intro.title;
    if (D.openLines[2]) D.openLines[2].textContent = intro.names;
    const skipBtn = document.getElementById('film-skip');
    if (skipBtn) skipBtn.addEventListener('click', skip);
    document.addEventListener('keydown', event => { if (F.playing && !F.finishing && event.key === 'Escape') skip(); });
    if (window.ResizeObserver) new ResizeObserver(resize).observe(D.screen);
    else window.addEventListener('resize', resize);
    loadAll();
    // Hanya wajah adegan pertama; adegan berikutnya dimuat saat adegan sebelumnya mulai (enterShot).
    if (FACES) FACES.preload(SHOTS[1].faces);
    return true;
  }
  function play(onDone) {
    if (!mount()) { if (typeof onDone === 'function') onDone(); return false; }
    Object.assign(F, { t: 0, rt: 0, last: 0, shot: -1, waited: 0, trans: null, capKey: null, finishing: false, done: onDone, fired: {} });
    PS.length = 0;
    D.screen.hidden = false;
    D.screen.classList.remove('is-leaving', 'has-caption');
    D.caption.classList.remove('is-in');
    resize();
    window.requestAnimationFrame(() => D.screen.classList.add('is-playing'));
    F.playing = true;
    enterShot(0);
    if (!F.raf) F.raf = window.requestAnimationFrame(loop);
    return true;
  }

  // Untuk pengujian: lompat ke detik tertentu.
  function seek(t) {
    if (!F.playing) return;
    F.t = clamp(t, 0, TOTAL - 0.05);
    F.shot = -1;
    enterShot(shotIndexAt(F.t));
    F.trans = null;
  }

  window.WeddingFilm = { mount, play, skip, seek, isPlaying: () => F.playing && !F.finishing, duration: () => TOTAL, shots: () => SHOTS.map(s => ({ id: s.id, start: s.start, dur: s.dur })) };
}());
