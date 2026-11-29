// Animasi kisah Rifqi & Nadzhifah bergaya diorama kertas, dengan gunungan wayang
// sebagai peralihan adegan. Semua digambar dengan kode di canvas (tanpa berkas gambar),
// jadi ringan diunduh dan tetap tajam di layar apa pun.
//
//   WeddingStory.mount()        → tampilkan layar "Ketuk untuk memulai" (gunungan)
//   WeddingStory.ready(p)       → progres memuat 0..1; tombol mulai muncul saat 1
//   WeddingStory.play(onDone)   → putar kisah; onDone dipanggil saat selesai/dilewati
(function () {
  'use strict';

  const DATA = window.WEDDING_STORY || { chapters: [] };
  const CHAPTERS = DATA.chapters || [];
  const REDUCED = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const TAU = Math.PI * 2;
  const GROUND = 560;
  const TRANS = REDUCED ? 0.5 : 1.5;
  const END_SECONDS = 5.5;
  const DISPLAY = '"Lilita One", Fredoka, system-ui, sans-serif';
  const SANS = 'Fredoka, "Segoe UI", system-ui, sans-serif';
  const SPLIT_PORTRAIT = 0.38;

  const st = {
    mounted: false, phase: 'idle', w: 1, h: 1, dpr: 1, t: 0, last: null,
    idx: -1, lt: 0, trans: null, onDone: null, raf: 0, captionTimer: 0,
    grain: null, gun: null, portrait: false, hands: {}
  };
  const el = {};

  /* =========================================================
     Alat bantu
     ========================================================= */
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const ease = t => (t = clamp(t, 0, 1), t * t * (3 - 2 * t));
  const easeIn = t => (t = clamp(t, 0, 1), t * t * t);
  const easeOut = t => (t = clamp(t, 0, 1), 1 - Math.pow(1 - t, 3));
  const span = (t, a, b) => clamp((t - a) / (b - a), 0, 1);
  function seeded(seed) {
    let s = seed >>> 0;
    return () => { s = (s + 0x6d2b79f5) >>> 0; let r = Math.imul(s ^ (s >>> 15), 1 | s); r ^= r + Math.imul(r ^ (r >>> 7), 61 | r); return ((r ^ (r >>> 14)) >>> 0) / 4294967296; };
  }
  const rnd = seeded(1811);
  const STARS = Array.from({ length: 90 }, () => ({ x: rnd() * 1800 - 260, y: rnd() * 760 - 380, r: 0.8 + rnd() * 1.8, ph: rnd() * TAU }));
  const PETALS = Array.from({ length: 34 }, () => ({ x: rnd() * 1600 - 160, y: rnd() * 900 - 400, s: 3 + rnd() * 4, sp: 18 + rnd() * 26, ph: rnd() * TAU, c: rnd() }));
  const DROPS = Array.from({ length: 140 }, () => ({ x: rnd() * 1800 - 260, y: rnd() * 1000 - 400, l: 14 + rnd() * 14, sp: 520 + rnd() * 240 }));

  function rr(c, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
  }
  function ell(c, x, y, rx, ry, rot) { c.moveTo(x + rx, y); c.ellipse(x, y, rx, ry, rot || 0, 0, TAU); }
  function circ(c, x, y, r) { c.moveTo(x + r, y); c.arc(x, y, r, 0, TAU); }
  // Lapisan kertas: bayangan tipis di bawah, lalu bentuk berwarna di atasnya.
  function paper(c, color, build, off, shade) {
    off = off == null ? 5 : off;
    if (off) {
      c.save(); c.translate(0, off);
      c.fillStyle = shade || 'rgba(58,30,12,.17)'; c.beginPath(); build(c); c.fill();
      c.restore();
    }
    c.fillStyle = color; c.beginPath(); build(c); c.fill();
  }
  function fillPath(c, color, build) { c.fillStyle = color; c.beginPath(); build(c); c.fill(); }
  function strokePath(c, color, width, build) { c.strokeStyle = color; c.lineWidth = width; c.beginPath(); build(c); c.stroke(); }
  // Punggung bukit bergelombang selebar layar
  function ridge(V, base, amp, freq, phase) {
    return c => {
      c.moveTo(V.x0 - 20, V.y1 + 20);
      for (let x = V.x0 - 20; x <= V.x1 + 40; x += 30) {
        c.lineTo(x, base - amp * (0.6 * Math.sin(x * freq + phase) + 0.4 * Math.sin(x * freq * 2.3 + phase * 1.7)));
      }
      c.lineTo(V.x1 + 40, V.y1 + 20); c.closePath();
    };
  }
  function sky(c, V, stops) {
    const g = c.createLinearGradient(0, V.y0, 0, GROUND);
    stops.forEach(s => g.addColorStop(s[0], s[1]));
    c.fillStyle = g; c.fillRect(V.x0 - 2, V.y0 - 2, V.x1 - V.x0 + 4, V.y1 - V.y0 + 4);
  }
  function glowAt(c, x, y, r, color, a) {
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color.replace('A', String(a))); g.addColorStop(1, color.replace('A', '0'));
    c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2);
  }
  function cloud(c, x, y, s, color) {
    paper(c, color, p => { circ(p, x, y, 26 * s); circ(p, x + 30 * s, y - 12 * s, 32 * s); circ(p, x + 64 * s, y, 24 * s); rr(p, x - 18 * s, y, 104 * s, 22 * s, 11 * s); }, 4, 'rgba(60,70,90,.12)');
  }
  function tree(c, x, y, s, trunk, leaf, light, blossom) {
    paper(c, trunk, p => { rr(p, x - 8 * s, y - 90 * s, 16 * s, 90 * s, 5 * s); });
    paper(c, leaf, p => { circ(p, x - 34 * s, y - 104 * s, 40 * s); circ(p, x + 30 * s, y - 112 * s, 44 * s); circ(p, x, y - 146 * s, 46 * s); });
    fillPath(c, light, p => { circ(p, x - 12 * s, y - 158 * s, 22 * s); circ(p, x + 34 * s, y - 128 * s, 18 * s); });
    if (blossom) {
      c.fillStyle = blossom;
      const r2 = seeded(Math.round(x));
      c.beginPath();
      for (let i = 0; i < 16; i++) circ(c, x + (r2() - 0.5) * 130 * s, y - 100 * s - r2() * 90 * s, 3.6 * s);
      c.fill();
    }
  }
  function bush(c, x, y, s, color, light) {
    paper(c, color, p => { circ(p, x - 22 * s, y - 14 * s, 22 * s); circ(p, x + 6 * s, y - 24 * s, 26 * s); circ(p, x + 32 * s, y - 12 * s, 20 * s); rr(p, x - 44 * s, y - 14 * s, 96 * s, 16 * s, 8 * s); }, 4);
    if (light) fillPath(c, light, p => { circ(p, x + 2 * s, y - 34 * s, 10 * s); });
  }
  function palm(c, x, y, s, trunk, leaf) {
    strokePath(c, trunk, 9 * s, p => { p.moveTo(x, y); p.quadraticCurveTo(x - 10 * s, y - 80 * s, x + 6 * s, y - 160 * s); });
    for (let i = 0; i < 6; i++) {
      const a = -Math.PI / 2 + (i - 2.5) * 0.55;
      paper(c, leaf, p => {
        const tx = x + 6 * s + Math.cos(a) * 80 * s, ty = y - 160 * s + Math.sin(a) * 50 * s + 30 * s;
        p.moveTo(x + 6 * s, y - 160 * s);
        p.quadraticCurveTo((x + tx) / 2 + 6 * s, ty - 40 * s, tx, ty);
        p.quadraticCurveTo((x + tx) / 2, ty - 18 * s, x + 6 * s, y - 154 * s);
      }, 3);
    }
  }
  function bird(c, x, y, s, flap) {
    strokePath(c, 'rgba(40,30,40,.6)', 2.2, p => { p.moveTo(x - 9 * s, y - flap * 5 * s); p.quadraticCurveTo(x - 4 * s, y - 2 * s, x, y); p.quadraticCurveTo(x + 4 * s, y - 2 * s, x + 9 * s, y - flap * 5 * s); });
  }
  function heartPath(c, x, y, s) {
    c.moveTo(x, y + 9 * s);
    c.bezierCurveTo(x - 16 * s, y - 2 * s, x - 10 * s, y - 16 * s, x, y - 7 * s);
    c.bezierCurveTo(x + 10 * s, y - 16 * s, x + 16 * s, y - 2 * s, x, y + 9 * s);
    c.closePath();
  }
  function stars(c, V, a) {
    c.fillStyle = '#fff6dc';
    STARS.forEach(sr => {
      if (sr.x < V.x0 || sr.x > V.x1 || sr.y < V.y0 || sr.y > 470) return;
      c.globalAlpha = a * (0.45 + 0.55 * Math.abs(Math.sin(st.t * 1.3 + sr.ph)));
      c.beginPath(); circ(c, sr.x, sr.y, sr.r); c.fill();
    });
    c.globalAlpha = 1;
  }
  function moon(c, x, y, r, bg) {
    glowAt(c, x, y, r * 3.2, 'rgba(255,240,200,A)', 0.25);
    fillPath(c, '#fff3cf', p => circ(p, x, y, r));
    fillPath(c, bg, p => circ(p, x + r * 0.45, y - r * 0.2, r * 0.86));
  }
  function nameTag(c, x, y, text, s) {
    s = s || 1;
    c.font = '600 ' + (14 * s).toFixed(1) + 'px ' + SANS;
    const w = c.measureText(text).width + 20 * s, h = 22 * s;
    paper(c, '#e8c27a', p => { p.moveTo(x - 6 * s, y - 2 * s); p.lineTo(x, y + 6 * s); p.lineTo(x + 6 * s, y - 2 * s); p.closePath(); }, 0);
    paper(c, 'rgba(43,26,14,.9)', p => rr(p, x - w / 2, y - h - 1 * s, w, h, 7 * s), 3);
    c.fillStyle = '#fff3d6'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(text, x, y - h / 2 - 1 * s);
  }

  /* =========================================================
     Tokoh chibi kertas
     ========================================================= */
  const SKIN = '#f2c7a0';
  const AGE = {
    kid: { R: 23, torso: 31, legs: 22, tw: 28, aw: 7.5 },
    teen: { R: 25, torso: 43, legs: 32, tw: 31, aw: 8 },
    adult: { R: 26, torso: 52, legs: 40, tw: 35, aw: 8.5 }
  };
  const OUTFIT = {
    'sd-m': { top: '#fbfaf3', bottom: '#c8423a', lower: 'shorts', hair: '#3a2a20', shoe: '#2e2a2a', sock: '#ffffff', short: true, tie: '#c8423a', bag: '#4f7fb0' },
    'sd-f': { top: '#fbfaf3', bottom: '#c8423a', lower: 'skirt', hijab: '#ffffff', hijabSh: '#e3dfd4', shoe: '#2e2a2a', bag: '#e48b9c' },
    'santri-m': { top: '#f4efe2', bottom: '#3f7a5a', stripe: 'rgba(25,60,40,.45)', lower: 'sarung', peci: '#252121', shoe: '#7a5236', koko: true },
    'santri-f': { top: '#7c9bb5', bottom: '#7c9bb5', lower: 'gamis', hijab: '#f2e7d5', hijabSh: '#d9c9ae', khimar: true, shoe: '#5b4a3e' },
    'adult-m': { top: '#86a76a', bottom: '#4b4a5c', lower: 'pants', hair: '#2f231b', shoe: '#3a2c22', collar: '#6f8f56' },
    'adult-f': { top: '#e0a59a', bottom: '#f3e1c3', lower: 'skirt', hijab: '#cf8c86', hijabSh: '#b77570', shoe: '#6b4a3a' },
    'nikah-m': { top: '#fbf6ea', bottom: '#7a4a2a', lower: 'kain', bendo: '#6b3f22', trim: '#d9aa45', shoe: '#efe3c8', beskap: true },
    'nikah-f': { top: '#fdf8ee', bottom: '#7a4a2a', lower: 'kain', hijab: '#fffaf2', hijabSh: '#e6dac4', siger: '#e3b54a', trim: '#d9aa45', melati: true, shoe: '#efe3c8' }
  };
  const OUTLINE = 'rgba(59,36,20,.5)';

  function limb(c, x, y, len, w, angle, color, hand, sleeveTo) {
    c.save(); c.translate(x, y); c.rotate(angle);
    c.fillStyle = color; c.beginPath(); rr(c, -w / 2, -w / 2, w, len + w / 2, w / 2); c.fill();
    if (sleeveTo != null) { c.fillStyle = SKIN; c.beginPath(); rr(c, -w / 2 + 0.5, len * sleeveTo, w - 1, len * (1 - sleeveTo) + w / 2, w / 2 - 0.5); c.fill(); }
    if (hand) { c.fillStyle = SKIN; c.beginPath(); circ(c, 0, len + 1, w * 0.62); c.fill(); }
    c.restore();
  }

  // Menggambar satu tokoh. Mengembalikan posisi tangan depan (koordinat adegan).
  function person(c, p) {
    const A = AGE[p.age], O = OUTFIT[p.outfit];
    const f = p.f || 1, sc = p.s || 1;
    const moving = p.walk != null;
    const ph = moving ? p.walk : 0;
    const swing = moving ? Math.sin(ph) * 0.5 : 0;
    const bob = moving ? -Math.abs(Math.cos(ph)) * 3 : Math.sin(st.t * 1.8 + p.x * 0.01) * 0.7;
    const hipY = -A.legs + bob, shY = hipY - A.torso, R = A.R, headY = shY - R * 0.8;
    const long = O.lower !== 'shorts' && O.lower !== 'pants';
    c.save(); c.translate(p.x, p.y); c.scale(sc * f, sc);

    // bayangan
    c.fillStyle = 'rgba(40,20,10,.2)'; c.beginPath(); ell(c, 0, 1, A.tw * 0.78, 5); c.fill();

    // tas punggung (anak SD)
    if (O.bag) paper(c, O.bag, q => rr(q, -A.tw / 2 - 9, shY + 3, 15, A.torso * 0.78, 6), 2);

    // lengan belakang
    let backAngle = moving ? -swing * 0.9 : 0.08;
    if (p.pose === 'hold2') backAngle = -0.9;
    limb(c, -A.tw * 0.08, shY + 6, A.torso * 0.74, A.aw, backAngle, shade(O.top, -0.12), true, O.short ? 0.38 : null);

    // kaki & bawahan
    const legW = A.aw + 1;
    if (!long) {
      [[-1, -swing], [1, swing]].forEach(([side, a], i) => {
        c.save(); c.translate(side * 4, hipY); c.rotate(a);
        const L = A.legs + 1;
        if (O.lower === 'shorts') {
          c.fillStyle = SKIN; c.beginPath(); rr(c, -legW / 2, 0, legW, L, legW / 2); c.fill();
          c.fillStyle = O.sock; c.beginPath(); rr(c, -legW / 2, L * 0.62, legW, L * 0.38, 2); c.fill();
          c.fillStyle = O.bottom; c.beginPath(); rr(c, -legW / 2 - 1.5, -2, legW + 3, L * 0.45, 3); c.fill();
        } else {
          c.fillStyle = i === 0 ? shade(O.bottom, -0.1) : O.bottom; c.beginPath(); rr(c, -legW / 2, -2, legW, L + 2, legW / 2); c.fill();
        }
        c.fillStyle = O.shoe; c.beginPath(); ell(c, 3, L, legW * 0.85, 4.2); c.fill();
        c.restore();
      });
    } else {
      // rok / sarung / gamis / kain: melebar ke bawah, kaki mengintip saat berjalan
      [[-1, -swing], [1, swing]].forEach(([side, a]) => {
        c.fillStyle = O.shoe; c.beginPath(); ell(c, side * 5 + Math.sin(a) * 9 + 3, -1, legW * 0.85, 4); c.fill();
      });
      const top = hipY - (O.lower === 'gamis' ? A.torso * 0.4 : 2), wTop = A.tw * 0.92, wBot = A.tw * 1.14, sway = swing * 3;
      paper(c, O.bottom, q => { q.moveTo(-wTop / 2, top); q.lineTo(wTop / 2, top); q.lineTo(wBot / 2 + sway, -3); q.quadraticCurveTo(sway, 1, -wBot / 2 + sway, -3); q.closePath(); }, 0);
      if (O.lower === 'sarung') {
        c.strokeStyle = O.stripe; c.lineWidth = 2; c.beginPath();
        for (let k = 1; k < 5; k++) { const yy = top + (-3 - top) * k / 5; c.moveTo(-wTop / 2 - (wBot - wTop) * k / 10 + sway * k / 5, yy); c.lineTo(wTop / 2 + (wBot - wTop) * k / 10 + sway * k / 5, yy); }
        c.moveTo(-2, top); c.lineTo(-2 + sway, -3); c.moveTo(8, top); c.lineTo(9 + sway, -3);
        c.stroke();
      } else if (O.lower === 'kain') {
        c.fillStyle = 'rgba(240,200,140,.55)';
        c.beginPath();
        for (let yy = top + 6; yy < -6; yy += 8) for (let xx = -wBot / 2 + 4; xx < wBot / 2; xx += 8) circ(c, xx + ((yy / 8) % 2) * 4 + sway * 0.5, yy, 1.4);
        c.fill();
        strokePath(c, 'rgba(240,200,140,.8)', 1.6, q => { q.moveTo(wTop / 2 - 4, top + 2); q.lineTo(-2 + sway, -3); });
      }
    }

    // badan
    const torsoTop = shY, torsoH = A.torso + 2;
    paper(c, O.top, q => rr(q, -A.tw / 2, torsoTop, A.tw, torsoH, 9), 0);
    c.fillStyle = 'rgba(60,30,10,.07)'; c.beginPath(); rr(c, -A.tw / 2, torsoTop, 7, torsoH, 6); c.fill();
    strokePath(c, OUTLINE, 1.4, q => rr(q, -A.tw / 2, torsoTop, A.tw, torsoH, 9));
    if (O.tie) {
      fillPath(c, '#ffffff', q => { q.moveTo(-6, torsoTop); q.lineTo(2, torsoTop + 7); q.lineTo(10, torsoTop); q.closePath(); });
      fillPath(c, O.tie, q => { q.moveTo(1, torsoTop + 5); q.lineTo(5, torsoTop + 5); q.lineTo(6, torsoTop + 18); q.lineTo(3, torsoTop + 22); q.lineTo(0, torsoTop + 18); q.closePath(); });
    }
    if (O.koko) {
      strokePath(c, 'rgba(120,100,70,.5)', 1.4, q => { q.moveTo(5, torsoTop + 3); q.lineTo(5, torsoTop + A.torso * 0.6); });
      fillPath(c, 'rgba(120,100,70,.6)', q => { for (let k = 0; k < 3; k++) circ(q, 5, torsoTop + 9 + k * 8, 1.4); });
    }
    if (O.collar) fillPath(c, O.collar, q => { q.moveTo(-5, torsoTop); q.lineTo(3, torsoTop + 8); q.lineTo(11, torsoTop); q.closePath(); });
    if (O.beskap) {
      fillPath(c, O.trim, q => { rr(q, -A.tw / 2 + 4, torsoTop, A.tw - 8, 5, 2); for (let k = 0; k < 4; k++) circ(q, 6, torsoTop + 12 + k * 9, 1.8); });
      fillPath(c, '#f6f0ff', q => { circ(q, -6, torsoTop + 14, 4); });
      fillPath(c, O.trim, q => circ(q, -6, torsoTop + 14, 1.8));
    }
    if (O.lower === 'kain' && O.trim && !O.beskap) {
      strokePath(c, O.trim, 2, q => { q.moveTo(-A.tw / 2 + 2, torsoTop + A.torso); q.lineTo(A.tw / 2 - 2, torsoTop + A.torso); });
      fillPath(c, O.trim, q => circ(q, 4, torsoTop + 16, 3));
    }

    // lengan depan
    let frontAngle = moving ? swing * 0.9 : -0.05;
    if (p.wave) frontAngle = lerp(frontAngle, -2.75 + Math.sin(st.t * 11) * 0.28, ease(p.wave));
    if (p.carry === 'book') frontAngle = -0.95;
    if (p.carry === 'letter') frontAngle = -1.25;
    if (p.carry === 'umbrella') frontAngle = lerp(frontAngle, -2.35, ease(p.raise == null ? 1 : p.raise));
    if (p.pose === 'hold2') frontAngle = -0.9;
    const armLen = A.torso * 0.74, ax = A.tw * 0.14, ay = shY + 6;
    // gamis/khimar: lengan sewarna baju; SD laki-laki: lengan pendek
    limb(c, ax, ay, armLen, A.aw, frontAngle, O.top, true, O.short ? 0.38 : null);
    const hx = ax - Math.sin(frontAngle) * (armLen + 1), hy = ay + Math.cos(frontAngle) * (armLen + 1);
    if (p.carry === 'book') {
      paper(c, p.bookColor || '#7a4a2a', q => rr(q, hx - 4, hy - 16, 15, 20, 2), 2);
      fillPath(c, '#f6ecd4', q => rr(q, hx + 7, hy - 15, 3, 18, 1));
      fillPath(c, '#e3b54a', q => rr(q, hx - 1, hy - 10, 8, 2, 1));
    }
    if (p.carry === 'letter') {
      paper(c, '#fffaf0', q => rr(q, hx - 2, hy - 14, 22, 15, 2), 2);
      strokePath(c, 'rgba(120,90,60,.6)', 1.2, q => { q.moveTo(hx - 2, hy - 14); q.lineTo(hx + 9, hy - 6); q.lineTo(hx + 20, hy - 14); });
      fillPath(c, '#c8423a', q => circ(q, hx + 9, hy - 6, 2.4));
    }

    // kerudung terulur ke bahu (sebelum kepala)
    if (O.hijab) {
      const dropTo = O.khimar ? shY + A.torso * 0.62 : shY + A.torso * 0.3;
      paper(c, O.hijab, q => {
        q.moveTo(-R * 0.82, headY + R * 0.2);
        q.quadraticCurveTo(-A.tw * 0.72, dropTo - 6, -A.tw * 0.62, dropTo);
        q.quadraticCurveTo(0, dropTo + (O.khimar ? 12 : 8), A.tw * 0.66, dropTo - 2);
        q.quadraticCurveTo(A.tw * 0.7, headY + R * 0.6, R * 0.8, headY + R * 0.2);
        q.closePath();
      }, 2);
      strokePath(c, O.hijabSh, 1.4, q => { q.moveTo(R * 0.6, headY + R * 0.9); q.quadraticCurveTo(R * 0.1, dropTo - 4, -A.tw * 0.4, dropTo - 2); });
    }

    // kepala
    if (O.hijab) {
      paper(c, O.hijab, q => circ(q, -R * 0.06, headY - R * 0.05, R * 1.14), 2);
      strokePath(c, OUTLINE, 1.3, q => circ(q, -R * 0.06, headY - R * 0.05, R * 1.14));
      fillPath(c, SKIN, q => ell(q, R * 0.13, headY + R * 0.08, R * 0.74, R * 0.8));
      strokePath(c, O.hijabSh, 1.6, q => ell(q, R * 0.13, headY + R * 0.08, R * 0.76, R * 0.82));
    } else {
      paper(c, SKIN, q => circ(q, 0, headY, R), 2);
      strokePath(c, OUTLINE, 1.3, q => circ(q, 0, headY, R));
      fillPath(c, SKIN, q => circ(q, -R * 0.62, headY + R * 0.1, R * 0.2));
      // rambut / peci / bendo
      const capColor = O.bendo || O.hair;
      c.save(); c.beginPath(); circ(c, 0, headY, R * 1.06); c.clip();
      c.fillStyle = capColor; c.beginPath();
      c.moveTo(-R * 1.2, headY - R * 1.2); c.lineTo(R * 1.2, headY - R * 1.2); c.lineTo(R * 1.2, headY - R * 0.42);
      c.quadraticCurveTo(R * 0.6, headY - R * (O.bendo ? 0.2 : 0.06), R * 0.15, headY - R * 0.36);
      c.quadraticCurveTo(-R * 0.2, headY - R * 0.1, -R * 0.45, headY - R * 0.2);
      c.lineTo(-R * 0.48, headY + R * (O.bendo ? 0.1 : 0.3)); c.lineTo(-R * 1.2, headY + R * 0.5); c.closePath(); c.fill();
      if (O.bendo) {
        c.fillStyle = 'rgba(230,190,120,.6)';
        c.beginPath(); for (let k = 0; k < 9; k++) circ(c, -R * 0.8 + k * R * 0.22, headY - R * 0.62 + ((k % 2) * R * 0.18), 1.6); c.fill();
      }
      c.restore();
      if (O.bendo) {
        fillPath(c, O.bendo, q => circ(q, -R * 0.98, headY - R * 0.05, R * 0.3));
        fillPath(c, O.trim, q => circ(q, R * 0.2, headY - R * 0.72, 3.2));
      }
      if (O.peci) {
        paper(c, O.peci, q => { q.moveTo(-R * 0.82, headY - R * 0.48); q.lineTo(-R * 0.74, headY - R * 1.18); q.quadraticCurveTo(0, headY - R * 1.32, R * 0.8, headY - R * 1.12); q.lineTo(R * 0.88, headY - R * 0.44); q.quadraticCurveTo(0, headY - R * 0.6, -R * 0.82, headY - R * 0.48); }, 2);
        strokePath(c, 'rgba(255,255,255,.18)', 2, q => { q.moveTo(-R * 0.8, headY - R * 0.62); q.quadraticCurveTo(0, headY - R * 0.76, R * 0.86, headY - R * 0.58); });
      }
    }
    // siger & ronce melati (pengantin perempuan)
    if (O.siger) {
      const sy = headY - R * 0.9;
      paper(c, O.siger, q => {
        q.moveTo(-R * 0.95, sy + R * 0.3);
        for (let k = 0; k <= 6; k++) {
          const a = Math.PI + k / 6 * Math.PI, rr2 = k % 2 ? R * 0.8 : R * 1.08;
          q.lineTo(Math.cos(a) * rr2, sy + Math.sin(a) * rr2 * 0.85);
        }
        q.lineTo(R * 0.95, sy + R * 0.3);
        q.quadraticCurveTo(0, sy + R * 0.05, -R * 0.95, sy + R * 0.3);
      }, 2);
      fillPath(c, '#fff3c4', q => { circ(q, 0, sy - R * 0.52, 3.6); circ(q, -R * 0.5, sy - R * 0.32, 2.6); circ(q, R * 0.5, sy - R * 0.32, 2.6); });
      strokePath(c, '#b7862a', 1.3, q => { q.moveTo(-R * 0.9, sy + R * 0.22); q.quadraticCurveTo(0, sy - R * 0.05, R * 0.9, sy + R * 0.22); });
    }
    if (O.melati) {
      c.fillStyle = '#ffffff';
      [-1, 1].forEach(side => {
        const sx = side * R * 0.98 + 2, sw = Math.sin(st.t * 1.6 + side) * 1.5;
        c.beginPath();
        for (let k = 0; k < 9; k++) circ(c, sx + sw * k / 8, headY - R * 0.1 + k * 6.2, 2.7);
        c.fill();
        strokePath(c, 'rgba(160,190,110,.8)', 1, q => { q.moveTo(sx, headY - R * 0.1); q.lineTo(sx + sw, headY - R * 0.1 + 50); });
        c.fillStyle = '#ffffff';
      });
    }
    // wajah
    const blink = (Math.sin(st.t * 0.9 + p.x * 0.07) > 0.985) || p.closed;
    const ex1 = R * 0.46, ex2 = -R * 0.02, ey = headY + R * 0.12;
    c.fillStyle = '#2b1d16';
    c.beginPath();
    if (blink) { rr(c, ex1 - 3, ey, 6, 1.6, 0.8); rr(c, ex2 - 3, ey, 6, 1.6, 0.8); }
    else { ell(c, ex1, ey, 2.5, 3.4); ell(c, ex2, ey, 2.5, 3.4); }
    c.fill();
    if (!blink) { c.fillStyle = '#ffffff'; c.beginPath(); circ(c, ex1 + 0.8, ey - 1.2, 0.9); circ(c, ex2 + 0.8, ey - 1.2, 0.9); c.fill(); }
    c.fillStyle = 'rgba(240,140,140,' + (p.blush ? 0.75 : 0.42) + ')';
    c.beginPath(); ell(c, R * 0.66, headY + R * 0.42, 4.4, 2.6); ell(c, -R * 0.2, headY + R * 0.42, 4, 2.4); c.fill();
    strokePath(c, '#7a3a2a', 1.5, q => { q.arc(R * 0.24, headY + R * 0.38, 3.6, 0.15 * Math.PI, 0.85 * Math.PI); });

    c.restore();
    // posisi tangan depan dalam koordinat adegan
    return { x: p.x + hx * sc * f, y: p.y + hy * sc, top: p.y + (headY - R * 1.2) * sc };
  }
  function shade(hex, amt) {
    const n = parseInt(hex.slice(1), 16);
    let r = n >> 16, g = (n >> 8) & 255, b = n & 255;
    const k = amt < 0 ? 0 : 255, t = Math.abs(amt);
    r = Math.round(r + (k - r) * t); g = Math.round(g + (k - g) * t); b = Math.round(b + (k - b) * t);
    return 'rgb(' + r + ',' + g + ',' + b + ')';
  }

  /* =========================================================
     Panggung & tata letak
     ========================================================= */
  // rect: area tata letak (menentukan skala); clip: area gambar (boleh lebih besar).
  function makeStage(rect, panel, zoom, clip) {
    const tall = rect.h > rect.w * 1.05, short = st.h < 520;
    const s = (panel ? Math.min(rect.h / 560, rect.w / 590) : Math.min(rect.h / (short ? 600 : 700), rect.w / (tall ? 540 : 600))) * (zoom || 1);
    const gy = panel ? (st.portrait ? 0.92 : 0.74) : (tall ? 0.66 : 0.74);
    const ox = rect.x + rect.w / 2 - 640 * s, oy = rect.y + rect.h * gy - GROUND * s;
    const area = clip || rect;
    return { s, ox, oy, rect: area, x0: (area.x - ox) / s, x1: (area.x + area.w - ox) / s, y0: (area.y - oy) / s, y1: (area.y + area.h - oy) / s };
  }
  function fullStage(zoom) { return makeStage({ x: 0, y: 0, w: st.w, h: st.h }, false, zoom); }
  function splitStages() {
    if (st.portrait) {
      // atas: Rifqi, bawah: Nadzhifah; area di bawahnya untuk teks cerita
      const hh = Math.round(st.h * SPLIT_PORTRAIT);
      return [makeStage({ x: 0, y: 0, w: st.w, h: hh }, true),
        makeStage({ x: 0, y: hh, w: st.w, h: hh }, true, 1, { x: 0, y: hh, w: st.w, h: st.h - hh })];
    }
    const hw = Math.round(st.w / 2);
    return [makeStage({ x: 0, y: 0, w: hw, h: st.h }, true), makeStage({ x: hw, y: 0, w: st.w - hw, h: st.h }, true)];
  }
  function begin(c, V) {
    c.save();
    c.setTransform(st.dpr, 0, 0, st.dpr, 0, 0);
    c.beginPath(); c.rect(V.rect.x, V.rect.y, V.rect.w, V.rect.h); c.clip();
    c.setTransform(st.dpr * V.s, 0, 0, st.dpr * V.s, st.dpr * V.ox, st.dpr * V.oy);
    c.lineJoin = 'round'; c.lineCap = 'round';
  }
  function end(c) { c.restore(); }
  function toScreen(V, x, y) { return { x: V.ox + x * V.s, y: V.oy + y * V.s }; }
  // Garis sobekan kertas di antara dua panel
  function tornDivider(c) {
    c.save(); c.setTransform(st.dpr, 0, 0, st.dpr, 0, 0);
    const r2 = seeded(7);
    c.fillStyle = '#fff6df'; c.shadowColor = 'rgba(40,20,10,.35)'; c.shadowBlur = 10;
    c.beginPath();
    if (st.portrait) {
      const y = Math.round(st.h * SPLIT_PORTRAIT);
      c.moveTo(0, y - 4);
      for (let x = 0; x <= st.w + 16; x += 16) c.lineTo(x, y - 4 - r2() * 5);
      for (let x = st.w + 16; x >= 0; x -= 16) c.lineTo(x, y + 4 + r2() * 5);
    } else {
      const x = Math.round(st.w / 2);
      c.moveTo(x - 4, 0);
      for (let y = 0; y <= st.h + 16; y += 16) c.lineTo(x - 4 - r2() * 5, y);
      for (let y = st.h + 16; y >= 0; y -= 16) c.lineTo(x + 4 + r2() * 5, y);
    }
    c.closePath(); c.fill();
    c.restore();
  }

  /* =========================================================
     Adegan
     ========================================================= */
  function ground(c, V, grass, pathCol, edge) {
    paper(c, grass, p => p.rect(V.x0 - 20, GROUND - 46, V.x1 - V.x0 + 40, V.y1 - GROUND + 80), 0);
    if (pathCol) {
      paper(c, pathCol, p => p.rect(V.x0 - 20, GROUND - 18, V.x1 - V.x0 + 40, 40), 4);
      fillPath(c, edge, p => p.rect(V.x0 - 20, GROUND + 20, V.x1 - V.x0 + 40, 3));
    }
  }

  // 1 — Teman sejak SD
  function sceneSD(c, lt) {
    const V = fullStage();
    begin(c, V);
    sky(c, V, [[0, '#86c6ea'], [0.75, '#cdebf3'], [1, '#eef8f2']]);
    const sx = Math.min(930, V.x1 - 110);
    c.save(); c.translate(sx, 150); c.rotate(st.t * 0.12);
    c.fillStyle = 'rgba(255,236,160,.45)'; c.beginPath();
    for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; c.moveTo(Math.cos(a) * 58, Math.sin(a) * 58); c.lineTo(Math.cos(a + 0.12) * 86, Math.sin(a + 0.12) * 86); c.lineTo(Math.cos(a - 0.12) * 86, Math.sin(a - 0.12) * 86); }
    c.fill(); c.restore();
    paper(c, '#ffe08a', p => circ(p, sx, 150, 48), 0);
    cloud(c, 260 + (lt * 9) % 900 - 300, 140, 1, '#ffffff');
    cloud(c, 700 + (lt * 6) % 900 - 300, 90, 0.8, '#ffffff');
    paper(c, '#b8dca0', ridge(V, 452, 26, 0.006, 1), 4);
    paper(c, '#9fcd84', ridge(V, 496, 18, 0.009, 3), 4);
    tree(c, 230, 520, 1, '#8a5a3a', '#6fae5a', '#8cc673');
    tree(c, 1060, 520, 1.1, '#8a5a3a', '#6fae5a', '#8cc673');
    ground(c, V, '#8fc46f', '#ead6a8', '#d7bd86');
    // gedung sekolah
    paper(c, '#f6ead2', p => rr(p, 420, 385, 440, 150, 6));
    fillPath(c, '#e9d8b8', p => rr(p, 420, 505, 440, 30, 4));
    paper(c, '#c9553f', p => { p.moveTo(398, 392); p.lineTo(440, 318); p.lineTo(840, 318); p.lineTo(882, 392); p.closePath(); });
    strokePath(c, 'rgba(120,40,30,.35)', 2, p => { for (let k = 1; k < 4; k++) { p.moveTo(398 + k * 10.5, 392 - k * 18.5); p.lineTo(882 - k * 10.5, 392 - k * 18.5); } });
    [455, 535, 745, 825].forEach(x => {
      paper(c, '#ffffff', p => rr(p, x - 26, 412, 52, 58, 4), 2);
      fillPath(c, '#bfe3f2', p => { rr(p, x - 21, 417, 19, 48, 2); rr(p, x + 2, 417, 19, 48, 2); });
    });
    paper(c, '#8a5a32', p => rr(p, 610, 430, 60, 105, 4), 2);
    fillPath(c, '#e3b54a', p => circ(p, 660, 485, 3));
    paper(c, '#fffaf0', p => rr(p, 548, 330, 184, 40, 8), 3);
    strokePath(c, '#c9553f', 2.5, p => rr(p, 548, 330, 184, 40, 8));
    c.font = '400 21px ' + DISPLAY; c.fillStyle = '#c9553f'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText('SEKOLAH DASAR', 640, 351);
    // tiang bendera merah putih
    const fx = Math.min(940, V.x1 - 50);
    fillPath(c, '#d8d2c4', p => rr(p, fx - 3, 250, 6, GROUND - 260, 3));
    fillPath(c, '#e3b54a', p => circ(p, fx, 248, 6));
    const flagUp = 0.4 + 0.6 * ease(lt / 2.5);
    const fy = lerp(470, 262, flagUp);
    [['#d8343a', 0], ['#ffffff', 1]].forEach(([col, row]) => {
      c.fillStyle = col; c.beginPath();
      for (let k = 0; k <= 10; k++) { const x = fx + 3 + k * 7, y = fy + row * 21 + Math.sin(st.t * 5 - k * 0.6) * k * 0.7; if (k === 0) c.moveTo(x, y); else c.lineTo(x, y); }
      for (let k = 10; k >= 0; k--) { const x = fx + 3 + k * 7, y = fy + (row + 1) * 21 + Math.sin(st.t * 5 - k * 0.6) * k * 0.7; c.lineTo(x, y); }
      c.closePath(); c.fill();
    });
    bush(c, 360, GROUND + 6, 1, '#6fae5a', '#8cc673');
    bush(c, 920, GROUND + 6, 0.9, '#6fae5a', '#8cc673');
    for (let i = 0; i < 3; i++) bird(c, ((lt * 50 + i * 40) % 1400) + V.x0 - 60, 120 + i * 14, 1, Math.sin(st.t * 9 + i));

    // tokoh
    const meet = 3.0, go = 5.0;
    const rx = lt < meet ? lerp(V.x0 - 60, 585, ease(lt / meet)) : lt < go ? 585 : 585 + (lt - go) * 46;
    const nx = lt < meet ? lerp(V.x1 + 60, 695, ease(lt / meet)) : lt < go ? 695 : 695 + (lt - go) * 46;
    const walkingA = lt < meet - 0.15 || lt > go;
    const r = person(c, { x: rx, y: GROUND + 6, age: 'kid', outfit: 'sd-m', f: 1, walk: walkingA ? lt * 9 : null, wave: span(lt, meet + 0.1, meet + 0.5) * (1 - span(lt, go - 0.4, go)) });
    const n = person(c, { x: nx, y: GROUND + 6, age: 'kid', outfit: 'sd-f', f: lt < go - 0.2 ? -1 : 1, walk: walkingA ? lt * 9 + 1 : null, wave: span(lt, meet + 0.4, meet + 0.8) * (1 - span(lt, go - 0.4, go)) });
    nameTag(c, rx, r.top - 6, 'Rifqi');
    nameTag(c, nx, n.top - 6, 'Nadzhifah');
    end(c);
  }

  function pondok(c, V, lt, side) {
    const left = side === 'groom';
    const m = left ? 1 : -1;
    const X = x => 640 + m * (x - 640);
    const names = (DATA.pondok || {})[side] || { line1: 'Pondok Pesantren', line2: '' };
    sky(c, V, [[0, left ? '#f2b98a' : '#efb28f'], [0.7, '#fbdcb0'], [1, '#fff0d4']]);
    paper(c, '#ffe0a0', p => circ(p, X(820), 300, 56), 0);
    paper(c, '#e9b48a', ridge(V, 470, 22, 0.007, left ? 2 : 5), 4);
    paper(c, '#c99a72', ridge(V, 505, 14, 0.011, left ? 1 : 4), 4);
    palm(c, X(940), 520, 0.9, '#7a5236', '#5f9a5c');
    ground(c, V, '#9cc47a', '#ead6a8', '#d7bd86');
    // bangunan pondok (kubah hijau untuk Baitul Hidayah, keemasan untuk Daarul Huda)
    const cx = X(690);
    const dome = left ? '#4f8a62' : '#c9922f', domeLight = left ? '#6aa77c' : '#e2b04d', roof = left ? '#3f7655' : '#b0523b';
    paper(c, '#f6ecd6', p => rr(p, cx - 140, 392, 280, 142, 6));
    paper(c, roof, p => { p.moveTo(cx - 160, 398); p.lineTo(cx - 122, 360); p.lineTo(cx + 122, 360); p.lineTo(cx + 160, 398); p.closePath(); });
    paper(c, dome, p => { p.moveTo(cx - 66, 362); p.bezierCurveTo(cx - 66, 292, cx + 66, 292, cx + 66, 362); p.closePath(); });
    fillPath(c, domeLight, p => { p.moveTo(cx - 38, 350); p.bezierCurveTo(cx - 36, 314, cx - 2, 304, cx + 8, 306); p.bezierCurveTo(cx - 12, 318, cx - 22, 334, cx - 26, 352); p.closePath(); });
    strokePath(c, '#e3b54a', 3, p => { p.moveTo(cx, 302); p.lineTo(cx, 272); });
    fillPath(c, '#e3b54a', p => circ(p, cx, 264, 9));
    fillPath(c, '#fbdcb0', p => circ(p, cx + 4, 261, 7.5));
    if (!left) [cx - 108, cx + 108].forEach(x => paper(c, dome, p => { p.moveTo(x - 24, 362); p.bezierCurveTo(x - 24, 328, x + 24, 328, x + 24, 362); p.closePath(); }, 3));
    // menara
    const mx = X(870);
    paper(c, '#f6ecd6', p => rr(p, mx - 15, 300, 30, 234, 4));
    paper(c, dome, p => { p.moveTo(mx - 21, 304); p.lineTo(mx, 262); p.lineTo(mx + 21, 304); p.closePath(); });
    fillPath(c, roof, p => rr(p, mx - 19, 360, 38, 8, 3));
    for (let k = 0; k < 4; k++) {
      const x = cx - 102 + k * 68;
      if (Math.abs(x - cx) < 20) continue;
      paper(c, left ? '#cfe6d6' : '#f3dcb8', p => { p.moveTo(x - 13, 470); p.lineTo(x - 13, 432); p.quadraticCurveTo(x, 412, x + 13, 432); p.lineTo(x + 13, 470); p.closePath(); }, 2);
    }
    paper(c, '#8a5a32', p => { p.moveTo(cx - 22, 534); p.lineTo(cx - 22, 480); p.quadraticCurveTo(cx, 458, cx + 22, 480); p.lineTo(cx + 22, 534); p.closePath(); }, 2);
    // papan nama pondok
    const bx = X(470);
    fillPath(c, '#6b4320', p => { rr(p, bx - 74, 474, 8, GROUND - 470, 3); rr(p, bx + 66, 474, 8, GROUND - 470, 3); });
    paper(c, '#8a5a32', p => rr(p, bx - 96, 402, 192, 78, 10), 5);
    strokePath(c, '#e3b54a', 2.4, p => rr(p, bx - 89, 409, 178, 64, 7));
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillStyle = '#ffe1a0'; c.font = '600 14px ' + SANS; c.fillText(names.line1, bx, 426);
    c.fillStyle = '#fff4d4'; c.font = '400 24px ' + DISPLAY; c.fillText(names.line2, bx, 453, 170);
    bush(c, X(395), GROUND + 6, 0.8, '#5f9a5c', '#7cb874');
  }

  // 2 — Dua pondok
  function scenePondok(c, lt) {
    const [A, B] = splitStages();
    begin(c, A);
    pondok(c, A, lt, 'groom');
    const rx = lerp(A.x0 - 40, 610, ease(lt / 3.4));
    const r = person(c, { x: rx, y: GROUND + 6, age: 'teen', outfit: 'santri-m', f: 1, walk: lt < 3.3 ? lt * 8 : null, carry: 'book' });
    nameTag(c, rx, r.top - 6, 'Rifqi');
    end(c);
    begin(c, B);
    pondok(c, B, lt, 'bride');
    const nx = lerp(B.x1 + 40, 670, ease((lt - 0.4) / 3.4));
    const n = person(c, { x: nx, y: GROUND + 6, age: 'teen', outfit: 'santri-f', f: -1, walk: lt < 3.7 ? lt * 8 : null, carry: 'book', bookColor: '#3f6a7a' });
    nameTag(c, nx, n.top - 6, 'Nadzhifah');
    end(c);
    tornDivider(c);
  }

  function nightPondok(c, V, side, lt) {
    const left = side === 'groom';
    sky(c, V, [[0, '#141a3f'], [0.7, '#2f3570'], [1, '#4a3f7a']]);
    stars(c, V, 1);
    moon(c, left ? 470 : 810, 190, 28, '#1a2148');
    paper(c, '#232a58', ridge(V, 478, 22, 0.007, left ? 2 : 5), 4, 'rgba(0,0,0,.2)');
    // siluet pondok dengan jendela menyala
    const bx = left ? 640 : 640;
    paper(c, '#2b2f5e', p => { rr(p, bx - 180, 380, 360, 156, 6); p.moveTo(bx - 70, 382); p.bezierCurveTo(bx - 70, 316, bx + 70, 316, bx + 70, 382); }, 0);
    paper(c, '#2b2f5e', p => { rr(p, (left ? 860 : 420) - 15, 300, 30, 236, 4); p.moveTo((left ? 860 : 420) - 21, 304); p.lineTo(left ? 860 : 420, 266); p.lineTo((left ? 860 : 420) + 21, 304); }, 0);
    for (let k = 0; k < 5; k++) {
      const x = bx - 128 + k * 64, on = 0.75 + 0.25 * Math.sin(st.t * 2 + k * 1.7);
      glowAt(c, x, 440, 34, 'rgba(255,214,130,A)', 0.35 * on);
      fillPath(c, 'rgba(255,214,130,' + on.toFixed(2) + ')', p => { p.moveTo(x - 12, 462); p.lineTo(x - 12, 428); p.quadraticCurveTo(x, 410, x + 12, 428); p.lineTo(x + 12, 462); p.closePath(); });
    }
    paper(c, '#3b5a4a', p => p.rect(V.x0 - 20, GROUND - 40, V.x1 - V.x0 + 40, V.y1 - GROUND + 80), 0);
    paper(c, '#57525e', p => p.rect(V.x0 - 20, GROUND - 16, V.x1 - V.x0 + 40, 38), 3);
    // pelita
    const lx = left ? 520 : 760;
    fillPath(c, '#4a3826', p => rr(p, lx - 3, 470, 6, GROUND - 470, 2));
    glowAt(c, lx, 462, 90, 'rgba(255,200,110,A)', 0.42 + Math.sin(st.t * 7) * 0.04);
    paper(c, '#ffd27a', p => rr(p, lx - 9, 452, 18, 20, 5), 2);
  }

  // 3 — Sahabat (berkirim surat)
  function sceneSahabat(c, lt) {
    const [A, B] = splitStages();
    const send1 = [1.2, 3.4], send2 = [4.4, 6.6];
    begin(c, A);
    nightPondok(c, A, 'groom', lt);
    const rHas = lt < send1[0] || lt > send2[1];
    const r = person(c, { x: 610, y: GROUND + 6, age: 'teen', outfit: 'santri-m', f: 1, carry: rHas ? 'letter' : null, blush: lt > send2[1] });
    nameTag(c, 610, r.top - 6, 'Rifqi');
    end(c);
    begin(c, B);
    nightPondok(c, B, 'bride', lt);
    const nHas = lt > send1[1] && lt < send2[0];
    const n = person(c, { x: 670, y: GROUND + 6, age: 'teen', outfit: 'santri-f', f: -1, carry: nHas ? 'letter' : null, blush: lt > send1[1] });
    nameTag(c, 670, n.top - 6, 'Nadzhifah');
    end(c);
    tornDivider(c);
    // surat terbang melintasi sobekan
    const a = toScreen(A, r.x, r.y - 10), b = toScreen(B, n.x, n.y - 10);
    [[send1, a, b], [send2, b, a]].forEach(([win, from, to]) => {
      const k = span(lt, win[0], win[1]);
      if (k <= 0 || k >= 1) return;
      const e = ease(k);
      const x = lerp(from.x, to.x, e), y = lerp(from.y, to.y, e) - Math.sin(e * Math.PI) * Math.min(st.h, st.w) * 0.22;
      c.save(); c.setTransform(st.dpr, 0, 0, st.dpr, 0, 0);
      const sz = clamp(Math.min(st.w, st.h) / 22, 16, 30);
      for (let i = 1; i < 7; i++) {
        const kk = clamp(e - i * 0.03, 0, 1);
        const tx = lerp(from.x, to.x, kk), ty = lerp(from.y, to.y, kk) - Math.sin(kk * Math.PI) * Math.min(st.h, st.w) * 0.22;
        c.globalAlpha = 0.5 * (1 - i / 7); c.fillStyle = '#ffe9a8'; c.beginPath(); circ(c, tx, ty, sz * 0.14 * (1 - i / 8)); c.fill();
      }
      c.globalAlpha = 1;
      c.translate(x, y); c.rotate(Math.sin(st.t * 6) * 0.15);
      glowAt(c, 0, 0, sz * 1.8, 'rgba(255,230,160,A)', 0.4);
      paper(c, '#fffaf0', p => rr(p, -sz / 2, -sz * 0.34, sz, sz * 0.68, 3), 3);
      strokePath(c, 'rgba(120,90,60,.7)', 1.4, p => { p.moveTo(-sz / 2, -sz * 0.34); p.lineTo(0, sz * 0.06); p.lineTo(sz / 2, -sz * 0.34); });
      fillPath(c, '#c8423a', p => circ(p, 0, sz * 0.06, sz * 0.1));
      c.restore();
    });
  }

  // 4 — Tumbuh rasa (senja di bukit)
  function sceneRasa(c, lt) {
    const V = fullStage(REDUCED ? 1 : 1 + lt * 0.01);
    begin(c, V);
    sky(c, V, [[0, '#6c5a9c'], [0.45, '#e7889a'], [0.8, '#f9b98a'], [1, '#fde0a8']]);
    stars(c, V, 0.35);
    glowAt(c, 640, 470, 260, 'rgba(255,210,140,A)', 0.55);
    paper(c, '#ffd690', p => circ(p, 640, 470, 86), 0);
    paper(c, '#d98c8a', ridge(V, 470, 26, 0.006, 2), 4);
    paper(c, '#b46b80', ridge(V, 505, 16, 0.01, 5), 4);
    // bukit tempat mereka berdiri
    paper(c, '#7d4f6e', p => { p.moveTo(V.x0 - 20, V.y1 + 20); p.lineTo(V.x0 - 20, 600); p.quadraticCurveTo(420, 548, 560, 548); p.lineTo(740, 548); p.quadraticCurveTo(880, 548, V.x1 + 20, 610); p.lineTo(V.x1 + 20, V.y1 + 20); p.closePath(); }, 5);
    tree(c, 860, 556, 1.15, '#5a3a4a', '#8e5a7a', '#a8708e', '#f6b3c4');
    for (let i = 0; i < 2; i++) bird(c, ((lt * 34 + i * 30) % 1200) + V.x0 - 40, 230 + i * 12, 1.1, Math.sin(st.t * 7 + i));
    const shy = span(lt, 1.6, 2.4);
    person(c, { x: 575, y: 552, age: 'adult', outfit: 'adult-m', f: 1, blush: shy > 0.5 });
    person(c, { x: 705, y: 552, age: 'adult', outfit: 'adult-f', f: -1, blush: shy > 0.5, closed: lt > 2.6 && lt < 3.2 });
    // hati tumbuh di antara mereka
    const hk = easeOut(span(lt, 2.0, 2.9));
    if (hk > 0) {
      const over = hk < 1 ? 1 + Math.sin(hk * Math.PI) * 0.25 : 1;
      const hy = 420 - span(lt, 2.9, 7) * 30 + Math.sin(st.t * 2.2) * 4;
      glowAt(c, 640, hy, 90 * hk, 'rgba(255,170,190,A)', 0.55);
      paper(c, '#e2556b', p => heartPath(p, 640, hy, 2.2 * hk * over), 4);
      fillPath(c, 'rgba(255,255,255,.55)', p => ell(p, 628, hy - 14 * hk, 5 * hk, 3 * hk, -0.6));
      for (let i = 0; i < 5; i++) {
        const k = ((lt - 2.6) * 0.35 + i / 5) % 1;
        if (lt < 2.6) break;
        c.globalAlpha = (1 - k) * 0.85;
        paper(c, '#f08ba0', p => heartPath(p, 640 + Math.sin(i * 2.1 + k * 6) * 60, hy - 30 - k * 160, 0.7), 0);
        c.globalAlpha = 1;
      }
    }
    petals(c, V, lt, ['#f6b3c4', '#ffe0e8', '#f8c9a0']);
    end(c);
  }
  function petals(c, V, lt, colors) {
    PETALS.forEach((pt, i) => {
      const y = ((pt.y + lt * pt.sp) % 900 + 900) % 900 - 380;
      const x = pt.x + Math.sin(lt * 1.2 + pt.ph) * 24 + lt * 8;
      if (x < V.x0 - 10 || x > V.x1 + 10) return;
      c.save(); c.translate(x, y); c.rotate(lt * 2 + pt.ph);
      c.fillStyle = colors[i % colors.length]; c.beginPath(); ell(c, 0, 0, pt.s, pt.s * 0.55); c.fill();
      c.restore();
    });
  }

  // 5 — Melangkah bersama (hujan lalu pelangi)
  function sceneBersama(c, lt) {
    const V = fullStage();
    const rain = span(lt, 2.2, 3.0) * (1 - span(lt, 5.8, 6.6));
    const scroll = lt * 70;
    begin(c, V);
    const mix = (a, b) => { const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16); const ch = sh => Math.round(lerp((pa >> sh) & 255, (pb >> sh) & 255, rain)); return 'rgb(' + ch(16) + ',' + ch(8) + ',' + ch(0) + ')'; };
    sky(c, V, [[0, mix('#8fcbea', '#6f7f96')], [0.8, mix('#d4eef2', '#a9b4bf')], [1, mix('#eef7ec', '#c3c8c6')]]);
    if (lt > 6.0) {
      const a = span(lt, 6.0, 7.4) * 0.6;
      ['#f28b82', '#f6b26b', '#ffe08a', '#a8d08d', '#8ec5e8', '#a89ad6'].forEach((col, i) => {
        c.globalAlpha = a; strokePath(c, col, 12, p => p.arc(820, 600, 330 - i * 12, Math.PI * 1.08, Math.PI * 1.92)); c.globalAlpha = 1;
      });
    }
    cloud(c, 300 - scroll * 0.1 % 400, 120, 1, mix('#ffffff', '#8e98a8'));
    cloud(c, 860 - scroll * 0.1 % 400, 90, 1.2, mix('#ffffff', '#8e98a8'));
    paper(c, mix('#b8dca0', '#8fa68a'), ridge(V, 440, 30, 0.005, scroll * 0.0006), 4);
    // sawah terasering
    [[470, '#a9d07f'], [500, '#97c46f'], [526, '#86b861']].forEach(([y, col], i) => {
      paper(c, mix(col, '#7e9a72'), ridge(V, y, 6, 0.012, scroll * 0.004 * (i + 1) + i), 3);
    });
    ground(c, V, mix('#8fc46f', '#76a062'), mix('#ead6a8', '#c9bba0'), mix('#d7bd86', '#b0a184'));
    for (let k = -1; k < 8; k++) {
      const x = ((k * 260 - scroll) % 2080 + 2080) % 2080 + V.x0 - 260;
      if (x < V.x0 - 200 || x > V.x1 + 200) continue;
      if (k % 2) tree(c, x, 528, 0.85, '#8a5a3a', mix('#6fae5a', '#5d8a56'), mix('#8cc673', '#76a46a'));
      else bush(c, x, GROUND - 26, 0.8, mix('#6fae5a', '#5d8a56'), mix('#8cc673', '#76a46a'));
    }
    const raise = span(lt, 2.6, 3.1) * (1 - span(lt, 6.6, 7.0));
    const r = person(c, { x: 600, y: GROUND + 6, age: 'adult', outfit: 'adult-m', f: 1, walk: lt * 7.5, carry: raise > 0 ? 'umbrella' : null, raise });
    person(c, { x: 680, y: GROUND + 6, age: 'adult', outfit: 'adult-f', f: 1, walk: lt * 7.5 + 2 });
    if (raise > 0) {
      const ux = 640, uy = r.y - 210, k = easeOut(raise);
      strokePath(c, '#5a3a24', 3, p => { p.moveTo(r.x, r.y); p.lineTo(ux, uy + 4); });
      c.save(); c.translate(ux, uy); c.scale(k, k);
      paper(c, '#b5463a', p => {
        p.moveTo(-96, 18); p.quadraticCurveTo(-90, -62, 0, -66); p.quadraticCurveTo(90, -62, 96, 18);
        for (let i = 0; i < 6; i++) { const x0 = 96 - i * 32, x1 = x0 - 32; p.quadraticCurveTo((x0 + x1) / 2, 4, x1, 18); }
        p.closePath();
      }, 5);
      strokePath(c, 'rgba(255,240,220,.6)', 2, p => { for (let i = -2; i <= 2; i++) { p.moveTo(0, -64); p.quadraticCurveTo(i * 22, -30, i * 32, 14); } });
      fillPath(c, '#e3b54a', p => circ(p, 0, -68, 5));
      c.restore();
    }
    // hujan
    if (rain > 0.01) {
      c.strokeStyle = 'rgba(220,235,255,' + (0.55 * rain).toFixed(2) + ')'; c.lineWidth = 2; c.beginPath();
      DROPS.forEach(d => {
        const y = ((d.y + lt * d.sp) % 1000 + 1000) % 1000 - 400;
        if (d.x < V.x0 || d.x > V.x1) return;
        c.moveTo(d.x - y * 0.08, y); c.lineTo(d.x - (y + d.l) * 0.08, y + d.l);
      });
      c.stroke();
      c.fillStyle = 'rgba(40,50,70,' + (0.12 * rain).toFixed(2) + ')'; c.fillRect(V.x0, V.y0, V.x1 - V.x0, V.y1 - V.y0);
    }
    end(c);
  }

  // 6 — Menuju halal (pelaminan)
  function sceneNikah(c, lt) {
    const V = fullStage(REDUCED ? 1 : 1 + lt * 0.006);
    const lights = ease(span(lt, 0.3, 1.6));
    begin(c, V);
    sky(c, V, [[0, '#1f1838'], [0.75, '#4a2f55'], [1, '#6b3f55']]);
    stars(c, V, 0.9);
    paper(c, '#3a2a48', ridge(V, 486, 18, 0.007, 3), 4, 'rgba(0,0,0,.2)');
    paper(c, '#4d3a3a', p => p.rect(V.x0 - 20, GROUND - 40, V.x1 - V.x0 + 40, V.y1 - GROUND + 80), 0);
    // karpet merah
    paper(c, '#a8323a', p => { p.moveTo(600, GROUND); p.lineTo(680, GROUND); p.lineTo(730, V.y1 + 10); p.lineTo(550, V.y1 + 10); p.closePath(); }, 0);
    // gebyok ukir
    glowAt(c, 640, 420, 330, 'rgba(255,200,120,A)', 0.35 * lights);
    paper(c, '#7a4a2c', p => { p.moveTo(420, 536); p.lineTo(420, 330); p.quadraticCurveTo(420, 250, 640, 236); p.quadraticCurveTo(860, 250, 860, 330); p.lineTo(860, 536); p.closePath(); }, 6);
    c.save(); c.beginPath(); c.moveTo(436, 530); c.lineTo(436, 334); c.quadraticCurveTo(436, 266, 640, 252); c.quadraticCurveTo(844, 266, 844, 334); c.lineTo(844, 530); c.closePath(); c.clip();
    c.fillStyle = '#8f5b36'; c.fillRect(430, 240, 420, 300);
    c.strokeStyle = 'rgba(232,190,110,' + (0.35 + 0.35 * lights).toFixed(2) + ')'; c.lineWidth = 1.6; c.beginPath();
    for (let x = 420; x <= 860; x += 26) for (let y = 240; y <= 540; y += 26) { c.moveTo(x, y - 10); c.lineTo(x + 10, y); c.lineTo(x, y + 10); c.lineTo(x - 10, y); c.closePath(); }
    c.stroke(); c.restore();
    strokePath(c, '#e3b54a', 3, p => { p.moveTo(436, 530); p.lineTo(436, 334); p.quadraticCurveTo(436, 266, 640, 252); p.quadraticCurveTo(844, 266, 844, 334); p.lineTo(844, 530); });
    // monogram
    paper(c, 'rgba(255,240,205,.14)', p => circ(p, 640, 318, 40), 0);
    strokePath(c, '#e3b54a', 2.6, p => circ(p, 640, 318, 36));
    c.font = '400 26px ' + DISPLAY; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.lineWidth = 4; c.strokeStyle = '#6b4320'; c.strokeText('R&N', 640, 320); c.fillStyle = '#ffe9b0'; c.fillText('R&N', 640, 320);
    // tirai & janur
    [-1, 1].forEach(sd => {
      paper(c, '#fbf3e3', p => { const x = 640 + sd * 230; p.moveTo(x, 232); p.lineTo(x + sd * 50, 232); p.quadraticCurveTo(x + sd * 40, 400, x + sd * 64, 536); p.lineTo(x + sd * 20, 536); p.quadraticCurveTo(x + sd * 6, 420, x, 232); p.closePath(); }, 4);
      fillPath(c, '#d9aa45', p => ell(p, 640 + sd * 246, 420, 10, 6));
      // rangkaian bunga
      for (let k = 0; k < 5; k++) {
        const x = 640 + sd * (150 + k * 22), y = 262 + k * k * 2.6;
        paper(c, k % 2 ? '#f6c1cc' : '#ffffff', p => circ(p, x, y, 11 - k), 2);
        fillPath(c, '#e3b54a', p => circ(p, x, y, 3));
      }
      // janur melengkung
      strokePath(c, '#c9d77a', 4, p => { p.moveTo(640 + sd * 300, 540); p.quadraticCurveTo(640 + sd * 330, 330, 640 + sd * 250, 220); });
      for (let k = 0; k < 8; k++) {
        const u = k / 8, x = lerp(640 + sd * 300, 640 + sd * 250, u) + sd * Math.sin(u * 3) * 30, y = lerp(540, 220, u);
        fillPath(c, '#d8e48a', p => { p.moveTo(x, y); p.lineTo(x + sd * 22, y + 10); p.lineTo(x + sd * 4, y + 14); p.closePath(); });
      }
      // lampion
      const lx = 640 + sd * 150, ly = 236 + Math.sin(st.t * 1.4 + sd) * 3;
      strokePath(c, '#5a3a24', 1.5, p => { p.moveTo(lx, 200); p.lineTo(lx, ly - 18); });
      glowAt(c, lx, ly, 80, 'rgba(255,200,110,A)', 0.55 * lights);
      paper(c, lights > 0.5 ? '#ffd27a' : '#c9a060', p => ell(p, lx, ly, 14, 18), 3);
      fillPath(c, '#b5463a', p => { rr(p, lx - 9, ly - 22, 18, 5, 2); rr(p, lx - 9, ly + 17, 18, 5, 2); });
    });
    // panggung
    paper(c, '#f3e6cc', p => rr(p, 400, 532, 480, 30, 6), 5);
    fillPath(c, '#d9aa45', p => rr(p, 402, 540, 476, 4, 2));
    // lampu tali
    for (let k = 0; k < 14; k++) {
      const x = 430 + k * 32, y = 210 + Math.sin(k / 13 * Math.PI) * 26;
      const on = lights * (0.6 + 0.4 * Math.sin(st.t * 3 + k));
      glowAt(c, x, y, 16, 'rgba(255,230,160,A)', 0.6 * on);
      fillPath(c, 'rgba(255,240,190,' + (0.3 + 0.7 * on).toFixed(2) + ')', p => circ(p, x, y, 3));
    }
    // pasangan pengantin
    const sway = Math.sin(st.t * 1.2) * 1.2;
    person(c, { x: 610 + sway, y: 536, age: 'adult', outfit: 'nikah-m', f: 1, s: 1.04 });
    person(c, { x: 672 - sway, y: 536, age: 'adult', outfit: 'nikah-f', f: -1, s: 1.04, blush: true });
    if (lt > 1.4 && !REDUCED) {
      for (let i = 0; i < 4; i++) {
        const k = ((lt - 1.4) * 0.3 + i / 4) % 1;
        c.globalAlpha = (1 - k) * 0.9;
        paper(c, i % 2 ? '#f08ba0' : '#ffd0da', p => heartPath(p, 641 + Math.sin(i * 1.7 + k * 5) * 50, 380 - k * 170, 0.75), 0);
        c.globalAlpha = 1;
      }
    }
    petals(c, V, lt, ['#ffffff', '#ffd0da', '#ffe9a8']);
    if (lights < 1) { c.fillStyle = 'rgba(15,8,20,' + (0.55 * (1 - lights)).toFixed(2) + ')'; c.fillRect(V.x0, V.y0, V.x1 - V.x0, V.y1 - V.y0); }
    end(c);
  }

  const SCENES = { sd: sceneSD, pondok: scenePondok, sahabat: sceneSahabat, rasa: sceneRasa, bersama: sceneBersama, nikah: sceneNikah };

  /* =========================================================
     Kelir (layar wayang) & gunungan
     ========================================================= */
  function kelir(c, a) {
    c.save(); c.setTransform(st.dpr, 0, 0, st.dpr, 0, 0);
    const flick = 1 + Math.sin(st.t * 9) * 0.02 + Math.sin(st.t * 23) * 0.015;
    const g = c.createRadialGradient(st.w / 2, st.h * 0.42, 0, st.w / 2, st.h * 0.42, Math.max(st.w, st.h) * 0.75 * flick);
    g.addColorStop(0, '#b5652c'); g.addColorStop(0.45, '#6e3216'); g.addColorStop(1, '#1e0c06');
    c.globalAlpha = a == null ? 1 : a;
    c.fillStyle = g; c.fillRect(0, 0, st.w, st.h);
    c.restore();
  }
  // Satuan gunungan: tinggi 520 (y −320..200), lebar 360.
  function gunPath(c, k) {
    k = k || 1;
    c.moveTo(0, -320 * k);
    c.bezierCurveTo(46 * k, -256 * k, 130 * k, -176 * k, 168 * k, -62 * k);
    c.bezierCurveTo(192 * k, 12 * k, 182 * k, 116 * k, 146 * k, 172 * k);
    c.lineTo(156 * k, 200 * k); c.lineTo(-156 * k, 200 * k); c.lineTo(-146 * k, 172 * k);
    c.bezierCurveTo(-182 * k, 116 * k, -192 * k, 12 * k, -168 * k, -62 * k);
    c.bezierCurveTo(-130 * k, -176 * k, -46 * k, -256 * k, 0, -320 * k);
    c.closePath();
  }
  function buildGunungan() {
    const S2 = 2, cv = document.createElement('canvas');
    cv.width = 420 * S2; cv.height = 560 * S2;
    const c = cv.getContext('2d');
    c.scale(S2, S2); c.translate(210, 340);
    c.lineJoin = 'round'; c.lineCap = 'round';
    const g = c.createLinearGradient(0, -320, 0, 200);
    g.addColorStop(0, '#8e2b1c'); g.addColorStop(0.6, '#6a1d14'); g.addColorStop(1, '#3e120c');
    c.fillStyle = g; c.beginPath(); gunPath(c, 1); c.fill();
    c.strokeStyle = '#e8c06a'; c.lineWidth = 7; c.beginPath(); gunPath(c, 1); c.stroke();
    c.strokeStyle = 'rgba(232,192,106,.7)'; c.lineWidth = 2; c.beginPath(); gunPath(c, 0.9); c.stroke();
    c.fillStyle = '#e8c06a';
    // pohon hayat
    c.strokeStyle = '#e8c06a'; c.lineWidth = 5; c.beginPath(); c.moveTo(0, 150); c.lineTo(0, -250); c.stroke();
    c.lineWidth = 3;
    for (let i = 0; i < 6; i++) {
      const y = 70 - i * 52, len = 120 - i * 15;
      [-1, 1].forEach(sd => {
        c.beginPath(); c.moveTo(0, y);
        c.bezierCurveTo(sd * len * 0.4, y - 26, sd * len * 0.9, y - 6, sd * len, y - 34);
        c.stroke();
        c.beginPath(); c.arc(sd * len, y - 42, 8, 0, TAU); c.stroke();
        c.beginPath(); c.arc(sd * len * 0.55, y - 24, 4, 0, TAU); c.fill();
        for (let k = 1; k < 4; k++) {
          const x = sd * len * k / 4, yy = y - 12 - k * 6;
          c.beginPath(); c.moveTo(x, yy - 7); c.lineTo(x + 4, yy); c.lineTo(x, yy + 7); c.lineTo(x - 4, yy); c.closePath(); c.fill();
        }
      });
    }
    c.beginPath(); c.arc(0, -262, 12, 0, TAU); c.fill();
    // gapura di kaki gunungan
    c.fillStyle = '#f3dfae';
    c.beginPath(); c.moveTo(-58, 176); c.lineTo(-58, 116); c.lineTo(-74, 116); c.lineTo(0, 64); c.lineTo(74, 116); c.lineTo(58, 116); c.lineTo(58, 176); c.closePath(); c.fill();
    c.fillStyle = '#6a1d14'; c.fillRect(-36, 126, 32, 50); c.fillRect(4, 126, 32, 50);
    c.strokeStyle = '#e8c06a'; c.lineWidth = 2; c.strokeRect(-36, 126, 32, 50); c.strokeRect(4, 126, 32, 50);
    c.fillStyle = '#e8c06a'; c.fillRect(-90, 176, 180, 10); c.fillRect(-110, 186, 220, 10);
    // awan-awan kecil di pucuk
    c.strokeStyle = 'rgba(232,192,106,.8)'; c.lineWidth = 2;
    [[-60, -190], [60, -190], [-100, -110], [100, -110]].forEach(([x, y]) => {
      c.beginPath(); c.arc(x, y, 10, Math.PI, TAU); c.arc(x + 14, y, 7, Math.PI, TAU); c.stroke();
    });
    return cv;
  }
  function drawGun(c, cx, cy, k, rot, alpha) {
    if (!st.gun) st.gun = buildGunungan();
    c.save(); c.setTransform(st.dpr, 0, 0, st.dpr, 0, 0);
    c.globalAlpha = alpha == null ? 1 : alpha;
    c.translate(cx, cy); c.rotate(rot || 0); c.scale(k, k);
    c.drawImage(st.gun, -210, -340, 420, 560);
    c.restore();
  }
  function splashMetrics() {
    const k = Math.min(st.h * 0.5 / 520, st.w * 0.78 / 360);
    return { k, cy: st.h * 0.52 };
  }
  function splashGun(c, glow) {
    const { k, cy } = splashMetrics();
    c.save(); c.setTransform(st.dpr, 0, 0, st.dpr, 0, 0);
    glowAt(c, st.w / 2, cy - 40 * k, 330 * k, 'rgba(255,200,110,A)', (0.32 + Math.sin(st.t * 1.5) * 0.06) * (glow == null ? 1 : glow));
    c.restore();
    drawGun(c, st.w / 2, cy, k, Math.sin(st.t * 0.8) * 0.018);
    return { k, cy };
  }

  /* =========================================================
     Latar debu kertas & vinyet
     ========================================================= */
  function grain(c) {
    if (!st.grain) {
      const cv = document.createElement('canvas'); cv.width = cv.height = 140;
      const g = cv.getContext('2d'), img = g.createImageData(140, 140);
      for (let i = 0; i < img.data.length; i += 4) { const v = 120 + Math.random() * 135; img.data[i] = v; img.data[i + 1] = v * 0.92; img.data[i + 2] = v * 0.8; img.data[i + 3] = 255; }
      g.putImageData(img, 0, 0);
      st.grain = c.createPattern(cv, 'repeat');
    }
    c.save(); c.setTransform(st.dpr, 0, 0, st.dpr, 0, 0);
    c.globalAlpha = 0.06; c.fillStyle = st.grain; c.fillRect(0, 0, st.w, st.h);
    c.globalAlpha = 1;
    const v = c.createRadialGradient(st.w / 2, st.h / 2, Math.min(st.w, st.h) * 0.35, st.w / 2, st.h / 2, Math.max(st.w, st.h) * 0.75);
    v.addColorStop(0, 'rgba(30,15,5,0)'); v.addColorStop(1, 'rgba(30,15,5,.35)');
    c.fillStyle = v; c.fillRect(0, 0, st.w, st.h);
    c.restore();
  }

  /* =========================================================
     Alur
     ========================================================= */
  function drawScene(c, idx, lt) {
    if (idx === -1) { kelir(c); if (!(st.trans && st.trans.fromSplash)) splashGun(c); return; }
    if (idx >= CHAPTERS.length) { kelir(c); const g = splashGun(c, 1.2); endingSparkles(c, g, lt); return; }
    const fn = SCENES[CHAPTERS[idx].id];
    if (fn) fn(c, lt); else kelir(c);
  }
  function endingSparkles(c, g, lt) {
    c.save(); c.setTransform(st.dpr, 0, 0, st.dpr, 0, 0);
    for (let i = 0; i < 14; i++) {
      const a = i / 14 * TAU + st.t * 0.2, rad = (200 + Math.sin(st.t + i) * 20) * g.k;
      const x = st.w / 2 + Math.cos(a) * rad, y = g.cy - 60 * g.k + Math.sin(a) * rad * 0.8;
      c.globalAlpha = 0.5 + 0.5 * Math.sin(st.t * 3 + i);
      c.fillStyle = '#ffe9a8'; c.beginPath(); circ(c, x, y, 2.5); c.fill();
    }
    c.restore();
  }
  function render() {
    const c = st.c;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.fillStyle = '#1e0c06'; c.fillRect(0, 0, st.canvas.width, st.canvas.height);
    const tr = st.trans;
    if (tr) {
      const p = clamp(tr.t, 0, 1);
      drawScene(c, st.idx, st.lt);
      grain(c);
      if (REDUCED) {
        c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1 - Math.abs(p - 0.5) * 2; c.fillStyle = '#1e0c06'; c.fillRect(0, 0, st.canvas.width, st.canvas.height); c.restore();
        return;
      }
      // gunungan meluncur mendekat, menutup layar, lalu menembus ke adegan baru
      const k0 = splashMetrics().k, cy0 = splashMetrics().cy;
      const kc = Math.max(st.w / 270, st.h / 210) * 1.06;
      let k, cy, alpha;
      if (p < 0.5) {
        const e = easeIn(p * 2);
        k = lerp(tr.fromSplash ? k0 : k0 * 0.6, kc, e);
        cy = lerp(tr.fromSplash ? cy0 : st.h + 300 * k0, st.h / 2 - 52 * kc, e);
        alpha = tr.fromSplash ? 1 : clamp(p * 6, 0, 1);
      } else {
        const e = easeOut((p - 0.5) * 2);
        k = lerp(kc, kc * 2.8, e); cy = st.h / 2 - 52 * k; alpha = 1 - e;
      }
      drawGun(c, st.w / 2, cy, k, (p - 0.5) * 0.12, alpha);
      return;
    }
    drawScene(c, st.idx, st.lt);
    grain(c);
  }
  function update(dt) {
    st.t += dt;
    if (st.trans) {
      const tr = st.trans;
      tr.t += dt / TRANS;
      if (!tr.swapped && tr.t >= 0.5) { tr.swapped = true; st.idx = tr.to; st.lt = 0; }
      if (tr.t >= 1) { st.trans = null; onArrive(st.idx); }
      if (tr.swapped) st.lt += dt;
      else if (st.idx >= 0) st.lt += dt;
      return;
    }
    if (st.phase !== 'story') return;
    st.lt += dt;
    const dur = st.idx < CHAPTERS.length ? (CHAPTERS[st.idx].seconds || 8) : END_SECONDS;
    if (st.lt >= dur) next();
  }
  function loop(now) {
    st.raf = window.requestAnimationFrame(loop);
    if (document.hidden) { st.last = null; return; }
    const dt = st.last == null ? 0 : Math.min((now - st.last) / 1000, 0.05);
    st.last = now;
    update(dt);
    render();
  }

  function goTo(idx) {
    if (st.trans) return;
    hideCaption();
    st.trans = { to: idx, t: 0, fromSplash: st.idx === -1 };
    if (window.WeddingMusic) window.WeddingMusic.sfx('page');
    updatePips(idx);
  }
  function next() {
    if (st.phase !== 'story' || st.trans) return;
    if (st.idx >= CHAPTERS.length) { finish(); return; }
    goTo(st.idx + 1);
  }
  function onArrive(idx) {
    window.clearTimeout(st.captionTimer);
    st.captionTimer = window.setTimeout(() => showCaption(idx), REDUCED ? 0 : 250);
  }

  /* ---------- Teks DOM ---------- */
  function showCaption(idx) {
    if (!el.caption) return;
    const ch = CHAPTERS[idx];
    el.caption.classList.toggle('is-ending', !ch);
    if (ch) {
      el.label.textContent = 'Bagian ' + (idx + 1) + ' dari ' + CHAPTERS.length;
      el.title.textContent = ch.title || '';
      el.text.textContent = ch.text || '';
    } else {
      const e = DATA.ending || {};
      el.label.textContent = 'Rifqi & Nadzhifah';
      el.title.textContent = e.title || '';
      el.text.textContent = e.text || '';
    }
    el.caption.classList.add('is-in');
  }
  function hideCaption() { window.clearTimeout(st.captionTimer); if (el.caption) el.caption.classList.remove('is-in'); }
  function updatePips(idx) {
    if (!el.pips) return;
    Array.from(el.pips.children).forEach((pip, i) => {
      pip.classList.toggle('is-done', i < idx);
      pip.classList.toggle('is-now', i === idx);
    });
  }

  function resize() {
    if (!st.canvas) return;
    const w = Math.max(1, window.innerWidth), h = Math.max(1, window.innerHeight);
    let dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (w * h * dpr * dpr > 3.2e6) dpr = Math.sqrt(3.2e6 / (w * h));
    st.w = w; st.h = h; st.dpr = dpr; st.portrait = h > w * 1.05;
    st.canvas.width = Math.round(w * dpr); st.canvas.height = Math.round(h * dpr);
    st.canvas.style.width = w + 'px'; st.canvas.style.height = h + 'px';
  }

  function finish() {
    if (st.phase === 'done') return;
    st.phase = 'done';
    hideCaption();
    const done = st.onDone; st.onDone = null;
    el.root.classList.add('is-leaving');
    window.setTimeout(() => {
      el.root.hidden = true;
      window.cancelAnimationFrame(st.raf); st.raf = 0;
      st.gun = null; st.grain = null;
    }, 900);
    if (typeof done === 'function') done();
  }

  /* =========================================================
     API
     ========================================================= */
  function mount() {
    if (st.mounted) return;
    st.mounted = true;
    el.root = document.getElementById('story-screen');
    st.canvas = document.getElementById('story-canvas');
    st.c = st.canvas.getContext('2d');
    el.splash = document.getElementById('splash-ui');
    el.ui = document.getElementById('story-ui');
    el.caption = document.getElementById('story-caption');
    el.label = document.getElementById('story-label');
    el.title = document.getElementById('story-title');
    el.text = document.getElementById('story-text');
    el.pips = document.getElementById('story-pips');
    el.skip = document.getElementById('story-skip');
    el.fill = document.getElementById('loader-fill');
    el.loaderText = document.getElementById('loader-text');
    el.start = document.getElementById('splash-start');
    if (el.pips) el.pips.replaceChildren(...CHAPTERS.map(() => document.createElement('i')));
    resize();
    window.addEventListener('resize', resize);
    st.phase = 'splash'; st.idx = -1;
    st.raf = window.requestAnimationFrame(loop);
    st.canvas.addEventListener('click', () => { if (st.phase === 'story') next(); });
    el.caption.addEventListener('click', () => { if (st.phase === 'story') next(); });
    if (el.skip) el.skip.addEventListener('click', () => { if (st.phase === 'story') finish(); });
    document.addEventListener('keydown', e => {
      if (st.phase !== 'story' || el.root.hidden) return;
      if (e.key === 'Escape') { e.preventDefault(); finish(); }
      else if ((e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowRight') && !e.repeat) {
        if (e.target && e.target.closest && e.target.closest('button')) return;
        e.preventDefault(); next();
      }
    });
  }
  function ready(progress) {
    if (!el.fill) return;
    const p = clamp(progress, 0, 1);
    el.fill.style.width = Math.round(p * 100) + '%';
    if (p >= 1) {
      el.root.classList.add('is-loaded');
      if (el.loaderText) el.loaderText.textContent = 'Siap';
      if (el.start) { el.start.hidden = false; el.start.focus({ preventScroll: true }); }
    } else if (el.loaderText) el.loaderText.textContent = 'Menyiapkan undangan… ' + Math.round(p * 100) + '%';
  }
  function play(onDone) {
    mount();
    st.onDone = onDone;
    st.phase = 'story';
    el.root.classList.add('is-playing');
    if (el.splash) el.splash.classList.add('is-gone');
    if (el.ui) el.ui.hidden = false;
    if (!CHAPTERS.length) { finish(); return; }
    goTo(0);
  }
  function skipToEnd() { if (st.phase === 'story') finish(); }

  window.WeddingStory = { mount, ready, play, skip: skipToEnd };
}());
