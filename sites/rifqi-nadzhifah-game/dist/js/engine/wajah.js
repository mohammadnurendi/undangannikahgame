// Wajah foto Yadul & Nazhifa: stiker dari owner (assets/expressions → img/wajah, dibuat tools/wajah.py) dipasang
// sebagai layer kepala di atas badan asli. Sprite jalan pengantin memakai salinan body-only (img/badan);
// pelaminan duduk menutup kepala lama dengan stiker. Ekspresi dimuat per kebutuhan, tidak sekaligus.
// Stiker tidak pernah dicerminkan (ada simbol & tulisan). Bila semua wajah seseorang gagal dimuat, engine
// kembali ke sprite asli (lihat failed()).
(function () {
  'use strict';

  const DATA = window.WEDDING_FACES || null;
  const ANIM = window.WEDDING_ANIMATION_DATA || {};
  const CACHE = {};
  const HEAD_SCALE = 1.12;
  // Ekspresi pasangan di pelaminan saat ini (sambutan mengubahnya per kalimat).
  const couple = { yadul: 'laugh', rahma: 'happy' };

  // Sprite jalan pengantin: body-only bila data wajah tersedia; sprite asli disimpan sebagai cadangan.
  if (DATA) {
    [['groom', 'groom'], ['bride', 'bride']].forEach(([key, sheet]) => {
      if (!ANIM[key] || !DATA.sheets[sheet]) return;
      ANIM[key + 'Orig'] = Object.assign({}, ANIM[key]);
      ANIM[key] = Object.assign({}, ANIM[key], { image: DATA.sheets[sheet].image });
    });
  }

  const has = (who, expr) => Boolean(DATA && DATA.expressions[who] && DATA.expressions[who].indexOf(expr) >= 0);

  function load(who, expr) {
    if (!has(who, expr)) return null;
    const key = who + '/' + expr;
    if (!CACHE[key]) {
      const im = new Image();
      const entry = CACHE[key] = { im, state: 'loading' };
      im.decoding = 'async';
      im.onload = () => { entry.state = 'ok'; };
      im.onerror = () => { entry.state = 'fail'; };
      im.src = 'img/wajah/' + key + '.webp';
    }
    return CACHE[key];
  }

  /** "yadul/laugh" → 'ok' | 'fail' | 'loading' (memulai pemuatan bila perlu). */
  function status(item) {
    const [who, expr] = item.split('/');
    const entry = load(who, expr);
    return entry ? entry.state : 'fail';
  }
  const preload = items => items.forEach(status);

  // Ekspresi yang diminta, atau ekspresi lain orang yang sama yang sudah siap (tanpa kedip kosong).
  function image(who, expr) {
    const entry = load(who, expr);
    if (entry && entry.state === 'ok') return entry.im;
    for (const key in CACHE) if (key.indexOf(who + '/') === 0 && CACHE[key].state === 'ok') return CACHE[key].im;
    return null;
  }

  /** True bila wajah orang ini tidak bisa ditampilkan: tanpa data, atau semua yang dicoba gagal. */
  function failed(who) {
    if (!DATA) return true;
    let tried = false;
    for (const key in CACHE) {
      if (key.indexOf(who + '/') !== 0) continue;
      tried = true;
      if (CACHE[key].state !== 'fail') return false;
    }
    return tried;
  }

  /** Stiker dengan dagu di (x, y) pada transform saat ini; headW = lebar kepala lama di satuan yang sama. */
  function draw(c, who, expr, x, y, headW, tilt) {
    const im = image(who, expr);
    if (!im) return false;
    const size = headW / DATA.faceShare[who] * HEAD_SCALE;
    c.save();
    c.translate(x, y);
    if (tilt) c.rotate(tilt);
    c.drawImage(im, -size * DATA.anchor[0], -size * DATA.anchor[1], size, size);
    c.restore();
    return true;
  }

  /**
   * Di dalam transform tempat frame sprite digambar (kaki di 0,0; bisa dicerminkan): kepala di dagu frame itu.
   * facing < 0 → transform sudah dicerminkan; stiker dibalik lagi agar tidak terbaca terbalik.
   */
  function onSprite(c, sheetKey, frame, meta, facing, who, expr, tilt) {
    const sheet = DATA && DATA.sheets[sheetKey], anchor = sheet && sheet.chin[frame];
    if (!anchor || !meta) return false;
    const fr = meta.frames[frame] || {}, kx = meta.frameWidth / sheet.frame[0], ky = meta.frameHeight / sheet.frame[1];
    const x = -meta.frameWidth / 2 + (fr.offsetX || 0) + anchor.x * kx;
    const y = -(meta.footY || 500) + (fr.offsetY || 0) + anchor.y * ky;
    c.save();
    if (facing < 0) { c.translate(x, 0); c.scale(-1, 1); c.translate(-x, 0); }
    const ok = draw(c, who, expr, x, y, anchor.w * kx, facing < 0 ? -(tilt || 0) : tilt);
    c.restore();
    return ok;
  }

  /** Pelaminan duduk: sheet couple-idle digambar di (x, y, w, h); kedua stiker menutup kepala lama. */
  function onCouple(c, x, y, w, h) {
    if (!DATA) return;
    const sheet = DATA.sheets.couple, kx = w / sheet.frame[0], ky = h / sheet.frame[1];
    ['yadul', 'rahma'].forEach((who, i) => {
      const anchor = sheet.chin[i];
      draw(c, who, couple[who], x + anchor.x * kx, y + anchor.y * ky, anchor.w * kx, 0);
    });
  }

  /** Pelaminan siap digambar tanpa memperlihatkan kepala lama: wajah siap atau memang gagal. */
  const coupleReady = () => !DATA || ['yadul', 'rahma'].every(who => image(who, couple[who]) || failed(who));

  window.WeddingFaces = { data: DATA, couple, has, status, preload, image, failed, draw, onSprite, onCouple, coupleReady };
}());
