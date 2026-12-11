// Pos 05 — Ucapan & kenangan (dimuat hanya saat pos ini dibuka). Ucapan tulisan, voice note dan video
// bersifat opsional dan privat: hanya pemilik profil dan pengelola undangan yang bisa membukanya.
// Kamera/mikrofon baru diminta saat tamu memilih merekam. Rekaman belum terkirim disimpan sebagai draf
// di perangkat ini (IndexedDB, per profil, 24 jam) dan baru dihapus setelah server mengonfirmasi.
(function () {
  'use strict';

  const Api = window.WeddingApi;
  const Guest = window.WeddingGuest;
  const DRAFT_TTL_MS = 24 * 60 * 60 * 1000;
  const QUALITY_KEY = 'jalan-berdua:kualitas-video';
  // iPhone/iPad (semua browser & WebView iOS = WebKit): MP4/AAC lebih dulu. WebM buatan WebKit tanpa durasi bisa
  // diam saat diputar ulang; MP4/AAC diputar di semua perangkat. Browser lain tetap Opus (server menormalkan ke M4A).
  const APPLE = /Apple/.test(navigator.vendor || '');
  const AUDIO_TYPES = APPLE
    ? ['audio/mp4;codecs=mp4a.40.2', 'audio/mp4', 'audio/webm;codecs=opus', 'audio/ogg;codecs=opus', 'audio/webm']
    : ['audio/webm;codecs=opus', 'audio/ogg;codecs=opus', 'audio/mp4;codecs=mp4a.40.2', 'audio/mp4', 'audio/webm'];
  const VIDEO_TYPES = ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/webm;codecs=vp8,opus', 'video/webm;codecs=vp9,opus', 'video/webm', 'video/mp4'];
  // Langkah kualitas video: diturunkan otomatis bila hasil rekaman melebihi 500 KB pada perangkat ini.
  const VIDEO_STEPS = [
    { bits: 560000, width: 640, height: 480, label: '480p' },
    { bits: 380000, width: 480, height: 360, label: '360p' },
    { bits: 250000, width: 320, height: 240, label: '240p' }
  ];
  const AUDIO_STEPS = [32000, 24000, 16000];
  const LABELS = {
    text: { title: 'Tulis Ucapan', noun: 'ucapan', icon: '✍️' },
    audio: { title: 'Rekam Suara', noun: 'voice note', icon: '🎙️' },
    video: { title: 'Rekam Video', noun: 'video', icon: '🎥' }
  };
  const CONSENT = 'Kenangan disimpan oleh pengelola undangan dan hanya bisa dilihat serta diunduh oleh kedua mempelai dan developer yang berwenang. ' +
    'Tidak ditampilkan ke publik. Pengiriman tidak wajib; penghapusan bisa diminta kepada mempelai.';

  let root = null;
  let ctx = null;
  let state = null;          // GET /me/memories
  let active = null;         // perekam yang sedang terbuka: { stream, recorder, audioCtx, urls[], timers[] }
  let pendingSend = null;
  let leaveGuard = null;

  /* ---------- Utilitas DOM ---------- */

  function h(tag, attrs, children) {
    const node = document.createElement(tag);
    Object.entries(attrs || {}).forEach(([key, value]) => {
      if (value === null || value === undefined || value === false) return;
      if (key === 'text') node.textContent = String(value);
      else if (key === 'className') node.className = value;
      else if (key.indexOf('on') === 0 && typeof value === 'function') node.addEventListener(key.slice(2), value);
      else node.setAttribute(key, value === true ? '' : String(value));
    });
    (children || []).forEach(child => { if (child !== null && child !== undefined && child !== false) node.append(child); });
    return node;
  }
  function note(message, type, role) {
    return h('p', { className: 'notice' + (type ? ' notice--' + type : ''), text: message, role: role || null });
  }
  function button(label, extra, onclick) {
    return h('button', { type: 'button', className: 'button' + (extra ? ' ' + extra : ''), text: label, onclick });
  }
  function isCurrent(session, node = root) {
    return ctx === session && Boolean(root && root.closest('dialog[open]') && root.contains(node));
  }
  function show(nodes) {
    if (!isCurrent(ctx)) return;
    root.replaceChildren(h('div', { className: 'modal-stack memories' }, nodes));
    // A new view starts at the top; the recorder's focused Stop button left the body scrolled down (landscape).
    const body = root.closest('.dialog-body');
    if (body) body.scrollTop = 0;
    const first = root.querySelector('h3, button, textarea');
    if (first && first.tagName !== 'H3') first.focus({ preventScroll: true });
  }
  function kb(bytes) { return Math.max(1, Math.round(bytes / 1000)) + ' KB'; }
  function seconds(ms) { return (ms / 1000).toLocaleString('id-ID', { maximumFractionDigits: 1 }) + ' detik'; }
  function errorText(error) { return error && error.message ? error.message : 'Terjadi kesalahan. Coba lagi.'; }
  function responseState(result) {
    if (!result?.data?.kinds) throw new Api.ApiError(0, 'INVALID_RESPONSE', 'Server belum mengonfirmasi kiriman. Coba lagi.');
    return result.data;
  }

  /* ---------- Penahan game & musik, pelepasan perangkat ---------- */

  function holdGame(on) {
    if (window.WeddingMusic && typeof window.WeddingMusic.hold === 'function') window.WeddingMusic.hold(on);
    if (window.WeddingGame && typeof window.WeddingGame.pause === 'function') window.WeddingGame.pause(on);
  }

  // Kategori AudioSession iOS untuk merekam (lihat WeddingMusic.capture); dipulihkan hanya setelah semua track berhenti.
  function captureAudio(on) {
    if (window.WeddingMusic && typeof window.WeddingMusic.capture === 'function') window.WeddingMusic.capture(on);
  }

  // Hentikan kamera/mikrofon, timer dan URL sementara. Dipanggil saat batal, selesai, pindah tampilan atau dialog ditutup.
  function release() {
    if (!active) { captureAudio(false); return; }
    // Dibatalkan di tengah rekaman: lepas handler dulu agar rekaman yang dibatalkan tidak menjadi draf.
    try {
      if (active.recorder) {
        active.recorder.ondataavailable = null;
        active.recorder.onstop = null;
        if (active.recorder.state !== 'inactive') active.recorder.stop();
      }
    } catch (error) { /* sudah berhenti */ }
    if (active.stream) active.stream.getTracks().forEach(track => track.stop());
    if (active.audioCtx) active.audioCtx.close().catch(() => {});
    active.timers.forEach(id => { window.clearTimeout(id); window.cancelAnimationFrame(id); window.clearInterval(id); });
    active.urls.forEach(url => URL.revokeObjectURL(url));
    active = null;
    captureAudio(false);
    setLeaveGuard(false);
  }

  function setLeaveGuard(on) {
    if (on && !leaveGuard) {
      leaveGuard = event => { event.preventDefault(); event.returnValue = ''; };
      window.addEventListener('beforeunload', leaveGuard);
    } else if (!on && leaveGuard) {
      window.removeEventListener('beforeunload', leaveGuard);
      leaveGuard = null;
    }
  }

  /* ---------- Draf rekaman (IndexedDB, per profil) ---------- */

  function db() {
    return new Promise((resolve, reject) => {
      if (!window.indexedDB) { reject(new Error('unavailable')); return; }
      let request;
      try { request = window.indexedDB.open('jalan-berdua', 1); } catch (error) { reject(error); return; }
      request.onupgradeneeded = () => request.result.createObjectStore('drafts', { keyPath: 'key' });
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error('unavailable'));
    });
  }
  function tx(mode, work) {
    return db().then(database => new Promise((resolve, reject) => {
      const transaction = database.transaction('drafts', mode);
      const result = work(transaction.objectStore('drafts'));
      transaction.oncomplete = () => { database.close(); resolve(result && result.result); };
      transaction.onerror = transaction.onabort = () => { database.close(); reject(transaction.error || new Error('failed')); };
    }));
  }
  function draftKey(profileId, kind) { return profileId + ':' + kind; }
  function saveDraft(key, draft) { return tx('readwrite', store => store.put({ ...draft, key, savedAt: Date.now() })); }
  function loadDraft(key) {
    return tx('readonly', store => store.get(key))
      .then(draft => draft && draft.blob instanceof Blob && Date.now() - draft.savedAt <= DRAFT_TTL_MS ? draft : null)
      .catch(() => null);
  }
  function deleteDraft(key, idempotencyKey) {
    return tx('readwrite', store => {
      const request = store.get(key);
      request.onsuccess = () => {
        if (request.result && request.result.idempotencyKey === idempotencyKey) store.delete(key);
      };
      return request;
    }).catch(() => {});
  }
  function markDraftSentAttempt(key, draft) {
    draft.attempted = true;
    let saved = false;
    return tx('readwrite', store => {
      const request = store.get(key);
      request.onsuccess = () => {
        if (!request.result || request.result.idempotencyKey === draft.idempotencyKey) {
          store.put({ ...draft, key, savedAt: request.result?.savedAt || draft.savedAt || Date.now() });
          saved = true;
        }
      };
      return request;
    }).then(() => saved).catch(() => false);
  }
  // Draf kedaluwarsa dari profil mana pun di browser ini ikut dibersihkan.
  function purgeExpired() {
    return tx('readwrite', store => {
      const cursor = store.openCursor();
      cursor.onsuccess = () => {
        const item = cursor.result;
        if (!item) return;
        if (Date.now() - item.value.savedAt > DRAFT_TTL_MS) item.delete();
        item.continue();
      };
    }).catch(() => {});
  }

  /* ---------- Halaman utama pos ---------- */

  function readTextDraft(profileId) {
    const draft = Guest.readDraft('ucapan', profileId);
    if (typeof draft === 'string') return { text: draft, key: null };
    return draft && typeof draft.text === 'string' ? draft : null;
  }

  function kindCard(kind, draft) {
    const info = state.kinds[kind];
    const label = LABELS[kind];
    const card = h('article', { className: 'memory-card', 'data-kind': kind });
    const status = info.active
      ? 'Terkirim' + (info.active.version > 1 ? ' (revisi)' : '')
      : 'Belum dikirim';
    card.append(h('div', { className: 'memory-card-head' }, [
      h('span', { className: 'memory-icon', 'aria-hidden': 'true', text: label.icon }),
      h('div', {}, [
        h('h3', { text: label.title }),
        h('p', { className: 'memory-status' + (info.active ? ' is-sent' : ''), text: status })
      ])
    ]));
    if (info.active) {
      if (kind === 'text') card.append(h('p', { className: 'memory-text', text: info.active.text }));
      else card.append(h(kind === 'audio' ? 'audio' : 'video', { className: 'memory-player', controls: true, preload: 'none', src: info.active.url, playsinline: kind === 'video' }));
    }
    const remaining = info.remaining;
    card.append(h('p', { className: 'memory-quota', text: remaining === 0 ? 'Kesempatan kirim sudah habis (kiriman pertama + 1 revisi).'
      : info.active ? 'Sisa 1 kali revisi.' : 'Bisa dikirim 2 kali: kiriman pertama dan 1 revisi.' }));
    if (draft && kind !== 'text') card.append(note('Ada draf rekaman yang belum terkirim di perangkat ini.', 'warning'));
    if (!state.enabled || !info.enabled) {
      card.append(note('Pengiriman ' + label.noun + ' sedang ditutup oleh mempelai.'));
    }
    if (draft && (kind === 'text' ? draft.key : draft.attempted)) {
      card.append(button('Lanjutkan draf', 'button--secondary', () => openKind(kind, draft)));
    } else if (state.enabled && info.enabled && remaining > 0) {
      const verb = kind === 'text' ? (info.active ? 'Ubah ucapan' : 'Tulis ucapan') : draft ? 'Lanjutkan draf' : info.active ? 'Rekam ulang (revisi)' : label.title;
      card.append(button(verb, info.active ? 'button--secondary' : 'button--primary', () => openKind(kind, draft)));
    }
    return card;
  }

  function home(message) {
    const session = ctx;
    if (!isCurrent(session)) return;
    release();
    holdGame(false);
    const loading = note('Memuat pos ucapan…', 'loading', 'status');
    show([loading]);
    const drafts = { text: readTextDraft(session.profileId) };
    Promise.all(['audio', 'video'].map(kind => loadDraft(draftKey(session.profileId, kind)).then(draft => { drafts[kind] = draft; }))).then(() => {
      if (!isCurrent(session, loading)) return;
      show([
        h('p', { className: 'modal-lead', text: 'Titip doa dan kenangan untuk ' + ((window.WEDDING_CONFIG && window.WEDDING_CONFIG.couple && window.WEDDING_CONFIG.couple.bride.shortName) || 'Nazhifa') + ' & ' + ((window.WEDDING_CONFIG && window.WEDDING_CONFIG.couple && window.WEDDING_CONFIG.couple.groom.shortName) || 'Yadul') + '. Semuanya pilihan — kamu bisa langsung lanjut ke Pelaminan.' }),
        message ? note(message.text, message.type, 'status') : null,
        h('div', { className: 'memory-grid' }, ['text', 'audio', 'video'].map(kind => kindCard(kind, drafts[kind]))),
        h('p', { className: 'modal-note', text: CONSENT }),
        h('div', { className: 'form-actions memory-skip' }, [button('Lewati, lanjut ke Pelaminan', 'button--secondary', session.close)]),
        wishesSection()
      ]);
    });
  }

  /* ---------- Doa-doa Baik: ucapan tulisan yang dipublikasikan tamu (rekaman tetap pribadi) ---------- */
  const DATE_FMT = new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  function wishCard(w) {
    const name = String(w.name || 'Tamu');
    return h('article', { className: 'wish-card' }, [
      h('span', { className: 'wish-avatar wish-avatar--' + (w.avatar === 'female' ? 'female' : 'male'), 'aria-hidden': 'true', text: name.trim().charAt(0).toUpperCase() || '?' }),
      h('div', { className: 'wish-body' }, [
        h('p', { className: 'wish-meta' }, [h('strong', { text: name }), h('span', { text: w.at ? DATE_FMT.format(new Date(w.at)) : '' })]),
        h('p', { className: 'wish-text', text: String(w.text || '') })
      ])
    ]);
  }
  function wishesSection() {
    const list = h('div', { className: 'wish-list' });
    const count = h('span', { className: 'wish-count' });
    const status = h('p', { className: 'modal-note', role: 'status' });
    const more = button('Lihat Ucapan Lainnya', 'button--secondary');
    more.hidden = true;
    let next = 1, busy = false;
    const loadPage = () => {
      if (busy || !next) return;
      busy = true; more.disabled = true;
      status.hidden = false; status.textContent = 'Memuat doa-doa baik…';
      Api.get('/wishes?page=' + next).then(result => {
        busy = false;
        (result.data || []).forEach(w => list.append(wishCard(w)));
        count.textContent = result.total ? result.total + ' ucapan' : '';
        status.hidden = Boolean(result.total);
        status.textContent = 'Belum ada doa yang dibagikan. Jadilah yang pertama menuliskannya!';
        next = result.nextPage || null;
        more.textContent = 'Lihat Ucapan Lainnya'; more.hidden = !next; more.disabled = false;
      }).catch(() => {
        busy = false;
        status.hidden = false; status.textContent = 'Doa-doa baik belum bisa dimuat.';
        more.textContent = 'Coba lagi'; more.hidden = false; more.disabled = false;
      });
    };
    more.addEventListener('click', loadPage);
    loadPage();
    return h('section', { className: 'wish-section', 'aria-label': 'Doa-doa Baik' }, [
      h('div', { className: 'wish-head' }, [h('h4', { text: 'Doa-doa Baik' }), count]),
      h('p', { className: 'wish-sub', text: 'Dari mereka yang ikut berbahagia.' }),
      h('p', { className: 'modal-note', text: 'Ucapan tulisan tampil di sini hanya bila penulisnya mengizinkan. Voice note dan video selalu pribadi, hanya untuk pengantin.' }),
      status, list, h('div', { className: 'form-actions' }, [more])
    ]);
  }

  function load() {
    const session = ctx;
    const loading = note('Memuat pos ucapan…', 'loading', 'status');
    show([loading]);
    return Api.get('/me/memories').then(result => {
      if (!isCurrent(session, loading)) return;
      state = responseState(result);
      home();
    }).catch(error => {
      if (!isCurrent(session, loading)) return;
      show([note(errorText(error), 'warning'), h('div', { className: 'form-actions' }, [button('Coba lagi', 'button--secondary', load), button('Lewati, lanjut ke Pelaminan', '', session.close)])]);
    });
  }

  function openKind(kind, draft) {
    if (kind === 'text') textView(draft);
    else recorderView(kind, draft);
  }

  function consentBox() {
    const input = h('input', { type: 'checkbox', name: 'consent', required: true });
    return { input, node: h('label', { className: 'memory-consent' }, [input, h('span', { text: 'Aku mengerti: ' + CONSENT })]) };
  }

  /* ---------- Ucapan tulisan ---------- */

  function textView(draft) {
    const session = ctx;
    const info = state.kinds.text;
    const max = info.maxChars;
    const canWrite = state.enabled && info.enabled && info.remaining > 0;
    const area = h('textarea', { id: 'memory-text', name: 'text', rows: 5, maxlength: max, readonly: !canWrite, placeholder: 'Tuliskan doa atau ucapan baikmu…' });
    area.value = draft ? (draft.key ? draft.text : draft.text.slice(0, max)) : (info.active ? info.active.text : '');
    const counter = h('p', { className: 'field-counter', 'aria-live': 'polite' });
    const preview = h('blockquote', { className: 'memory-preview-text', hidden: true });
    const consent = consentBox();
    // Publikasi = pilihan terpisah & sukarela; tanpa centang ucapan hanya untuk pengantin.
    const publicInput = h('input', { type: 'checkbox', name: 'public' });
    const publicBox = h('label', { className: 'memory-consent' }, [publicInput, h('span', { text: 'Tampilkan ucapanku di "Doa-doa Baik" agar bisa dibaca semua tamu (nama profil, isi ucapan dan waktu). Tanpa centang, ucapan hanya untuk pengantin.' })]);
    const feedback = h('p', { className: 'notice', role: 'status', hidden: true });
    const send = button('', 'button--primary');
    let key = draft ? draft.key : null;
    let keyFor = key ? draft.text.trim() : null;
    const refresh = () => {
      counter.textContent = area.value.length + '/' + max + ' karakter';
      preview.textContent = area.value.trim();
      preview.hidden = !area.value.trim();
      send.textContent = key ? 'Kirim lagi' : info.active ? 'Kirim revisi' : 'Kirim ucapan';
    };
    area.addEventListener('input', () => {
      if (area.value.trim() !== keyFor) { key = null; keyFor = null; }
      Guest.saveDraft('ucapan', { text: area.value, key }, session.profileId);
      refresh();
    });
    refresh();

    send.addEventListener('click', async () => {
      const text = area.value.trim();
      if (pendingSend) return;
      if (!text) { feedback.hidden = false; feedback.className = 'notice notice--warning'; feedback.textContent = 'Tulis ucapan terlebih dahulu.'; area.focus(); return; }
      if (!consent.input.checked) { feedback.hidden = false; feedback.className = 'notice notice--warning'; feedback.textContent = 'Centang persetujuan penyimpanan terlebih dahulu.'; consent.input.focus(); return; }
      if (keyFor !== text) { key = Api.newKey(); keyFor = text; }
      // Simpan muatan dan kunci sebelum request agar refresh setelah respons hilang dapat mengulang kiriman yang sama.
      const saved = Guest.saveDraft('ucapan', { text, key }, session.profileId);
      const sending = { key };
      pendingSend = sending;
      send.disabled = true;
      area.readOnly = true;
      send.textContent = 'Mengirim…';
      try {
        const result = await Api.put('/me/memories/text', { text, consent: true, public: publicInput.checked }, {
          idempotencyKey: sending.key, headers: { 'X-Guest-Profile': session.profileId }
        });
        const confirmed = responseState(result);
        if (readTextDraft(session.profileId)?.key === sending.key) Guest.clearDraft('ucapan', session.profileId);
        if (!isCurrent(session, area)) return;
        state = confirmed;
        home({ text: 'Ucapanmu sudah diterima mempelai. Hatur nuhun!', type: 'success' });
      } catch (error) {
        if (!isCurrent(session, area)) return;
        feedback.hidden = false;
        feedback.className = 'notice notice--warning';
        feedback.textContent = (error.retryable ? 'Pengiriman belum terkonfirmasi. ' : 'Belum terkirim. ') + errorText(error) +
          (error.retryable ? (saved ? ' Tulisanmu tetap tersimpan sebagai draf; tekan Kirim lagi.' : ' Draf tidak bisa disimpan. Tekan Kirim lagi sebelum menutup halaman.') : '');
        send.disabled = false;
        area.readOnly = !canWrite;
        refresh();
      } finally {
        if (pendingSend === sending) pendingSend = null;
      }
    });

    show([
      h('h3', { className: 'section-title', text: info.active ? 'Ubah ucapan (revisi terakhir)' : 'Tulis ucapan' }),
      h('div', { className: 'field' }, [h('label', { for: 'memory-text', text: 'Doa dan ucapan' }), area, counter]),
      h('p', { className: 'modal-note', text: 'Pratinjau (begini ucapanmu akan dibaca mempelai):' }),
      preview,
      consent.node,
      publicBox,
      feedback,
      h('div', { className: 'form-actions' }, [send, button('Kembali', 'button--secondary', () => home())])
    ]);
  }

  /* ---------- Perekam suara & video ---------- */

  function supported(kind) {
    if (!window.isSecureContext) return 'Perekaman hanya bisa di alamat aman (https).';
    if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function' || !window.MediaRecorder) {
      const inApp = /FBAN|FBAV|Instagram|WhatsApp|Line\//i.test(navigator.userAgent || '');
      return (inApp ? 'Browser di dalam aplikasi ini belum mendukung perekaman. ' : 'Browser ini belum mendukung perekaman. ') +
        'Buka undangan lewat Chrome atau Safari (menu ⋮ atau ikon bagikan → Buka di browser). Kamu tetap bisa menulis ucapan atau melewati pos ini.';
    }
    if (!pickType(kind)) return 'Format rekaman yang didukung browser ini tidak tersedia. Coba Chrome atau Safari versi terbaru, atau tulis ucapan saja.';
    return null;
  }

  // Format yang diklaim didukung (isTypeSupported) tetapi gagal saat merekam di perangkat ini dilewati berikutnya,
  // sehingga browser memakai format lain yang ia dukung (mis. WebM VP8/Opus di Android). Disimpan per browser.
  const FAILED_KEY = 'jalan-berdua:format-rekaman-gagal';
  // Hanya per tab (sessionStorage): kegagalan sementara tidak boleh mengunci perekaman selamanya.
  const failedTypes = (() => { try { return new Set(JSON.parse(window.sessionStorage.getItem(FAILED_KEY) || '[]')); } catch (error) { return new Set(); } })();
  function markFailed(type) {
    failedTypes.add(type);
    try { window.sessionStorage.setItem(FAILED_KEY, JSON.stringify(Array.from(failedTypes))); } catch (error) { /* hanya di memori */ }
  }

  // Diagnostik yang terlihat di HP tamu: error asli + kemampuan browser, agar penyebab bisa dibaca dari layar.
  let lastFeedback = null;
  function diag(detail) {
    let types = '-';
    try { types = (pickType('audio') || 'tidak ada') + ' / ' + (pickType('video') || 'tidak ada'); } catch (error) { /* abaikan */ }
    const ua = (navigator.userAgent || '').replace(/^Mozilla\/5\.0 \(/, '(').slice(0, 110);
    const as = navigator.audioSession;
    return ' [Detail teknis: ' + (detail || '-') + ' · https=' + window.isSecureContext + ' · MediaRecorder=' + Boolean(window.MediaRecorder) +
      ' · audioSession=' + (as ? as.type + '/' + (as.state || '-') : 'n/a') +
      ' · format=' + types + ' · ' + ua + ']';
  }
  function errName(error) { return error ? (error.name || 'Error') + (error.message ? ': ' + String(error.message).slice(0, 140) : '') : '-'; }
  function report(detail) {
    if (!lastFeedback || !lastFeedback.isConnected) return;
    lastFeedback.hidden = false;
    lastFeedback.className = 'notice notice--warning';
    lastFeedback.textContent = 'Terjadi kesalahan di browser saat merekam. Coba lagi atau tulis ucapan saja.' + diag(detail);
  }
  window.addEventListener('error', event => report(event.message || 'error'));
  window.addEventListener('unhandledrejection', event => report(errName(event.reason)));
  function pickType(kind) {
    const list = kind === 'audio' ? AUDIO_TYPES : VIDEO_TYPES;
    const ok = type => { try { return !failedTypes.has(type) && window.MediaRecorder.isTypeSupported(type); } catch (error) { return false; } };
    return list.find(ok) || null;
  }

  function extension(mime) {
    if (/ogg/.test(mime)) return 'ogg';
    if (/mp4/.test(mime)) return /^audio/.test(mime) ? 'm4a' : 'mp4';
    return 'webm';
  }

  // Langkah membuka izin sesuai perangkat (deteksi dari browser, bukan janji prompt akan muncul lagi).
  function permissionHelp(device) {
    const ua = navigator.userAgent || '';
    if (/FBAN|FBAV|Instagram|WhatsApp|Line\//i.test(ua)) return 'Browser di dalam aplikasi ini sering tidak bisa memakai ' + device + ': buka undangan di Chrome atau Safari (menu ⋮ atau ikon bagikan → Buka di browser), lalu rekam dari sana.';
    if (/iP(hone|ad|od)/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return 'Di iPhone: ketuk ikon "aA" di bilah alamat → Pengaturan Situs Web → izinkan ' + device + ' (atau Pengaturan → Safari → Kamera/Mikrofon → Izinkan), lalu tekan "Coba lagi".';
    if (/Android/i.test(ua)) return 'Di Android: ketuk ikon gembok/pengaturan di bilah alamat → Izin → izinkan ' + device + ', lalu tekan "Coba lagi".';
    return 'Izinkan ' + device + ' lewat ikon gembok di bilah alamat browser, lalu tekan "Coba lagi".';
  }

  function permissionText(error, kind) {
    const device = kind === 'audio' ? 'mikrofon' : 'kamera atau mikrofon';
    switch (error && error.name) {
      case 'NotAllowedError': case 'SecurityError':
        return 'Izin ' + device + ' belum diberikan. ' + permissionHelp(device) +
          ' Progres game dan draf ucapanmu tetap tersimpan, jadi kamu bisa kembali kapan saja — atau tulis ucapan saja.';
      case 'NotFoundError': case 'OverconstrainedError':
        return 'Perangkat ' + device + ' tidak ditemukan di HP/komputer ini.';
      case 'NotReadableError': case 'AbortError':
        return 'Perangkat ' + device + ' sedang dipakai aplikasi lain. Tutup aplikasi itu lalu coba lagi.';
      default:
        return 'Perangkat ' + device + ' belum bisa dibuka. Coba lagi atau tulis ucapan saja.';
    }
  }

  function quality(kind) {
    let step = 0;
    try { step = Number(window.localStorage.getItem(QUALITY_KEY + ':' + kind)) || 0; } catch (error) { step = 0; }
    const steps = kind === 'audio' ? AUDIO_STEPS : VIDEO_STEPS;
    return Math.min(Math.max(step, 0), steps.length - 1);
  }
  function lowerQuality(kind) {
    const steps = kind === 'audio' ? AUDIO_STEPS : VIDEO_STEPS;
    const next = quality(kind) + 1;
    if (next >= steps.length) return false;
    try { window.localStorage.setItem(QUALITY_KEY + ':' + kind, String(next)); } catch (error) { /* abaikan */ }
    return true;
  }

  function recorderView(kind, draft) {
    release();
    holdGame(true);
    if (draft) {
      reviewView(kind, draft, draft.attempted ? 'Draf rekaman dimuat dari perangkat ini. Pengiriman sebelumnya belum terkonfirmasi.'
        : 'Draf rekaman yang belum terkirim dimuat dari perangkat ini.');
      return;
    }
    const info = state.kinds[kind];
    const label = LABELS[kind];
    const problem = supported(kind);
    const header = h('h3', { className: 'section-title', text: label.title + (info.active ? ' (revisi terakhir)' : '') });
    const limits = h('p', { className: 'modal-note', text: 'Maksimal ' + seconds(info.maxMs) + ' dan ' + kb(info.maxBytes) + '. Rekam ulang sebanyak yang kamu mau; hanya kiriman yang berhasil yang dihitung.' });
    const back = button('Kembali', 'button--secondary', () => home());
    if (problem) { show([header, note(problem, 'warning'), h('div', { className: 'form-actions' }, [back])]); return; }

    const stage = h('div', { className: 'memory-stage memory-stage--' + kind });
    const start = button(kind === 'audio' ? 'Mulai merekam' : 'Nyalakan kamera', 'button--primary');
    const feedback = h('p', { className: 'notice', role: 'status', hidden: true });
    stage.append(h('p', { className: 'memory-stage-hint', text: kind === 'audio'
      ? 'Tekan Mulai, lalu ucapkan doamu. Rekaman berhenti otomatis setelah 10 detik.'
      : 'Kamera depan dipakai lebih dulu. Ada hitung mundur 3 detik sebelum merekam 5 detik.' }));
    lastFeedback = feedback;
    start.addEventListener('click', () => openDevices(kind, stage, feedback, start));
    show([header, limits,
      note('Rekaman yang sedang berlangsung akan hilang bila tab ditutup sebelum selesai. Setelah selesai, rekaman disimpan sebagai draf di perangkat ini sampai berhasil terkirim — draf bisa hilang bila data browser dihapus.'),
      stage, feedback, h('div', { className: 'form-actions' }, [start, back])]);
  }

  async function openDevices(kind, stage, feedback, start, facing) {
    const session = ctx;
    start.disabled = true;
    start.textContent = 'Meminta izin…';
    release();
    const step = quality(kind);
    const audio = { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true };
    const constraints = kind === 'audio' ? { audio } : {
      audio,
      video: { facingMode: facing || 'user', width: { ideal: VIDEO_STEPS[step].width }, height: { ideal: VIDEO_STEPS[step].height }, frameRate: { ideal: 24 } }
    };
    let stream;
    captureAudio(true);
    try {
      try {
        stream = await navigator.mediaDevices.getUserMedia(constraints);
      } catch (first) {
        // Kamera HP tidak mendukung resolusi/fps yang diminta: coba permintaan yang lebih longgar sekali lagi.
        if (!(first && (first.name === 'OverconstrainedError' || first.name === 'NotReadableError') && kind === 'video')) throw first;
        stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: { facingMode: facing || 'user' } });
      }
    } catch (error) {
      const detail = diag(errName(error)); // kategori saat gagal, sebelum dipulihkan
      captureAudio(false);
      if (!isCurrent(session, stage)) return;
      feedback.hidden = false;
      feedback.className = 'notice notice--warning';
      feedback.textContent = permissionText(error, kind) + detail;
      start.disabled = false;
      start.textContent = 'Coba lagi';
      return;
    }
    // Dialog atau tampilan bisa ditutup sementara browser masih menunggu izin.
    if (!isCurrent(session, stage) || document.hidden) {
      stream.getTracks().forEach(track => track.stop());
      captureAudio(false);
      start.disabled = false;
      start.textContent = 'Coba lagi';
      return;
    }
    active = { stream, recorder: null, audioCtx: null, urls: [], timers: [], facing: facing || 'user' };
    start.hidden = true;
    feedback.hidden = true;
    if (kind === 'audio') recordNow(kind, stage, feedback);
    else cameraPreview(stage, feedback);
  }

  function cameraPreview(stage, feedback) {
    const session = ctx;
    const camera = active;
    const video = h('video', { className: 'memory-camera' + (active.facing === 'user' ? ' is-mirrored' : ''), autoplay: true, playsinline: true, muted: true });
    video.muted = true;
    video.srcObject = active.stream;
    const record = button('Mulai rekam (hitung mundur 3)', 'button--primary', () => { record.disabled = true; countdown(stage, feedback, video); });
    const controls = h('div', { className: 'form-actions' }, [record]);
    navigator.mediaDevices.enumerateDevices().then(devices => {
      if (isCurrent(session, controls) && active === camera && !record.disabled && devices.filter(d => d.kind === 'videoinput').length > 1) {
        controls.append(button('Ganti kamera', 'button--secondary', () => {
          if (record.disabled) return;
          const next = camera.facing === 'user' ? 'environment' : 'user';
          const start = button('Nyalakan kamera', 'button--primary');
          start.addEventListener('click', () => openDevices('video', stage, feedback, start, next));
          stage.replaceChildren(start);
          openDevices('video', stage, feedback, start, next);
        }));
      }
    }).catch(() => {});
    stage.replaceChildren(video, controls);
  }

  function countdown(stage, feedback, video) {
    let n = 3;
    const badge = h('span', { className: 'memory-countdown', 'aria-live': 'assertive', text: String(n) });
    stage.append(badge);
    const tick = window.setInterval(() => {
      n -= 1;
      if (n > 0) { badge.textContent = String(n); return; }
      window.clearInterval(tick);
      badge.remove();
      recordNow('video', stage, feedback, video);
    }, 1000);
    active.timers.push(tick);
  }

  function recordNow(kind, stage, feedback, video) {
    const session = ctx;
    const capture = active;
    const storageKey = draftKey(session.profileId, kind);
    const info = state.kinds[kind];
    const mime = pickType(kind);
    const step = quality(kind);
    const options = { mimeType: mime, audioBitsPerSecond: kind === 'audio' ? AUDIO_STEPS[step] : 32000 };
    if (kind === 'video') options.videoBitsPerSecond = VIDEO_STEPS[step].bits;
    // Encoder perangkat menolak format ini: tandai, lalu rekam ulang memakai format berikutnya yang didukung.
    let failed = false;
    const unavailable = detail => {
      if (failed) return;
      failed = true;
      markFailed(mime);
      release();
      holdGame(false);
      const next = pickType(kind);
      stage.replaceChildren(button(next ? 'Rekam ulang' : 'Kembali', next ? 'button--primary' : 'button--secondary', () => (next ? recorderView(kind, null) : home())));
      feedback.hidden = false;
      feedback.className = 'notice notice--warning';
      feedback.textContent = (next ? 'Rekaman gagal di format ini, jadi format lain yang didukung browsermu sudah dipilih. Silakan rekam ulang.'
        : 'Browser ini belum bisa merekam ' + (kind === 'audio' ? 'suara' : 'video') + '. Coba Chrome/Safari terbaru, atau tulis ucapan saja, ya.') +
        diag(mime + (detail ? ' → ' + detail : ''));
    };
    let recorder;
    try { recorder = new window.MediaRecorder(active.stream, options); } catch (error) {
      try { recorder = new window.MediaRecorder(active.stream, { mimeType: mime }); } catch (again) {
        unavailable(again && again.name); return;
      }
    }
    recorder.onerror = event => unavailable((event && event.error && event.error.name) || 'error');
    active.recorder = recorder;
    const chunks = [];
    const startedAt = performance.now();
    const timer = h('p', { className: 'memory-timer', 'aria-live': 'off' });
    const meter = h('span', { className: 'memory-meter', 'aria-hidden': 'true' }, [h('i', {})]);
    const stop = button('Berhenti', 'button--primary memory-stop');
    const recordingBadge = h('p', { className: 'memory-rec', role: 'status', text: 'Merekam…' });
    stage.replaceChildren(...(video ? [video] : []), recordingBadge, timer, ...(kind === 'audio' ? [meter] : []), h('div', { className: 'form-actions' }, [stop]));
    stop.focus();
    setLeaveGuard(true);
    levelMeter(meter);

    // Batas byte dijaga SELAMA merekam: sebagian HP (mis. Safari iOS) mengabaikan bitrate yang diminta, sehingga
    // rekaman bisa melebihi batas server dan tidak bisa dikirim. Berhenti otomatis sebelum batas (perkiraan 2 potongan lagi).
    let bytes = 0, sizeStop = false;
    recorder.ondataavailable = event => {
      if (!event.data || !event.data.size) return;
      chunks.push(event.data);
      bytes += event.data.size;
      if (recorder.state === 'recording' && bytes + event.data.size * 2 > info.maxBytes * 0.97) { sizeStop = true; recorder.stop(); }
    };
    recorder.onstop = () => {
      if (failed || active !== capture || !isCurrent(session, stage)) return;
      recorder.onstop = null;
      if (!bytes) { unavailable('rekaman kosong'); return; }
      const durationMs = Math.round(performance.now() - startedAt);
      const blob = new Blob(chunks, { type: (recorder.mimeType || mime).split(';')[0] });
      const key = Api.newKey();
      release();
      const draft = { blob, mime: blob.type, durationMs, idempotencyKey: key, kind };
      const review = message => { if (isCurrent(session, stage)) reviewView(kind, draft, message); };
      const early = sizeStop && blob.size <= info.maxBytes ? 'Rekaman berhenti otomatis di ' + seconds(durationMs) + ' agar ukurannya muat di batas ' + kb(info.maxBytes) + '. Silakan dengarkan/tonton lalu kirim.' : undefined;
      saveDraft(storageKey, draft).then(() => review(early)).catch(() => review('Draf tidak bisa disimpan di perangkat ini (penyimpanan browser penuh atau dimatikan). Kirim sebelum menutup halaman, ya.'));
    };
    stop.addEventListener('click', () => { stop.disabled = true; if (recorder.state !== 'inactive') recorder.stop(); });

    const draw = () => {
      if (!active) return;
      const elapsed = Math.min(performance.now() - startedAt, info.maxMs);
      timer.textContent = (elapsed / 1000).toFixed(1) + ' / ' + (info.maxMs / 1000) + ' detik';
      active.timers.push(window.requestAnimationFrame(draw));
    };
    draw();
    try { recorder.start(250); } catch (error) { unavailable(error && error.name); return; }
    // Berhenti sedikit sebelum batas agar stempel waktu kontainer tidak melewati batas server.
    active.timers.push(window.setTimeout(() => { if (recorder.state !== 'inactive') recorder.stop(); }, info.maxMs - 150));
  }

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden || !active?.stream) return;
    // Timer tab latar belakang bisa tertunda, jadi hentikan rekaman ketika tab tersembunyi.
    if (active.recorder && active.recorder.state !== 'inactive') active.recorder.stop();
    else if (!active.recorder) home();
  });

  // Indikator level suara ringan (AnalyserNode), tanpa menggambar canvas berat.
  function levelMeter(meter) {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx || !active || !meter.isConnected) return;
    try {
      const audioCtx = new AudioCtx();
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 256;
      audioCtx.createMediaStreamSource(active.stream).connect(analyser);
      active.audioCtx = audioCtx;
      const data = new Uint8Array(analyser.fftSize);
      const bar = meter.firstChild;
      const loop = () => {
        if (!active) return;
        analyser.getByteTimeDomainData(data);
        let sum = 0;
        for (let i = 0; i < data.length; i++) { const v = (data[i] - 128) / 128; sum += v * v; }
        bar.style.transform = 'scaleX(' + Math.min(1, Math.sqrt(sum / data.length) * 4).toFixed(3) + ')';
        active.timers.push(window.requestAnimationFrame(loop));
      };
      loop();
    } catch (error) { meter.hidden = true; }
  }

  /* ---------- Pratinjau, kirim, unggah ---------- */

  function reviewView(kind, draft, message) {
    release();
    holdGame(true);
    const session = ctx;
    const storageKey = draftKey(session.profileId, kind);
    const info = state.kinds[kind];
    const label = LABELS[kind];
    const canWrite = state.enabled && info.enabled && info.remaining > 0;
    active = { stream: null, recorder: null, audioCtx: null, urls: [], timers: [] };
    const url = URL.createObjectURL(draft.blob);
    active.urls.push(url);
    const player = h(kind === 'audio' ? 'audio' : 'video', { className: 'memory-player', controls: true, src: url, playsinline: kind === 'video', preload: 'metadata' });
    const tooBig = draft.blob.size > info.maxBytes;
    const consent = consentBox();
    const feedback = h('p', { className: 'notice', role: 'status', hidden: !tooBig });
    lastFeedback = feedback;
    const progress = h('progress', { className: 'memory-progress', max: 100, value: 0, hidden: true, 'aria-label': 'Progres unggah' });
    const send = button(draft.attempted ? 'Kirim lagi' : info.active ? 'Kirim revisi' : 'Kirim ' + label.noun, 'button--primary');
    const again = button('Rekam ulang', 'button--secondary', () => { deleteDraft(storageKey, draft.idempotencyKey); recorderView(kind, null); });
    if (tooBig) {
      const lowered = lowerQuality(kind);
      feedback.className = 'notice notice--warning';
      feedback.textContent = 'Ukuran rekaman ' + kb(draft.blob.size) + ', melebihi batas ' + kb(info.maxBytes) + '. ' +
        (lowered ? 'Kualitas rekaman berikutnya sudah diturunkan otomatis; silakan rekam ulang.' : 'Coba rekam ulang dengan durasi lebih pendek.');
      send.disabled = true;
    }

    send.addEventListener('click', async () => {
      if (pendingSend) return;
      if (!consent.input.checked) { feedback.hidden = false; feedback.className = 'notice notice--warning'; feedback.textContent = 'Centang persetujuan penyimpanan terlebih dahulu.'; consent.input.focus(); return; }
      const sending = {};
      pendingSend = sending;
      send.disabled = true; again.disabled = true;
      send.textContent = 'Mengunggah…';
      progress.hidden = false; progress.value = 0;
      feedback.hidden = false; feedback.className = 'notice'; feedback.textContent = 'Mengunggah ' + kb(draft.blob.size) + '… Jangan tutup halaman ini.';
      setLeaveGuard(true);
      const saved = await markDraftSentAttempt(storageKey, draft);
      try {
        const result = await Api.upload('/me/memories/' + kind, () => {
          const form = new FormData();
          form.append('file', draft.blob, 'rekaman.' + extension(draft.mime));
          form.append('consent', '1');
          return form;
        }, {
          idempotencyKey: draft.idempotencyKey,
          headers: { 'X-Guest-Profile': session.profileId },
          onProgress: ratio => { progress.value = Math.round(ratio * 100); },
          onRetry: attempt => { feedback.textContent = 'Koneksi bermasalah, mencoba lagi (' + attempt + ')…'; }
        });
        const confirmed = responseState(result);
        await deleteDraft(storageKey, draft.idempotencyKey);
        if (!isCurrent(session, player)) return;
        state = confirmed;
        home({ text: (kind === 'audio' ? 'Voice note' : 'Video') + ' kamu sudah diterima mempelai. Hatur nuhun!', type: 'success' });
      } catch (error) {
        const invalid = ['MEDIA_INVALID', 'MEDIA_TOO_LARGE', 'MEDIA_EMPTY', 'PAYLOAD_TOO_LARGE'].includes(error.code);
        if (invalid) deleteDraft(storageKey, draft.idempotencyKey);
        if (!isCurrent(session, player)) return;
        setLeaveGuard(false);
        progress.hidden = true;
        feedback.className = 'notice notice--warning';
        feedback.textContent = (error.retryable ? 'Pengiriman belum terkonfirmasi. ' : 'Belum terkirim. ') + errorText(error) +
          (invalid ? ' Silakan rekam ulang.' : saved ? ' Draf tetap tersimpan di perangkat ini; tekan Kirim lagi kapan saja.'
            : ' Draf tidak bisa disimpan. Tekan Kirim lagi sebelum menutup halaman.');
        send.disabled = invalid; again.disabled = false;
        send.textContent = 'Kirim lagi';
      } finally {
        if (pendingSend === sending) pendingSend = null;
      }
    });

    show([
      h('h3', { className: 'section-title', text: 'Pratinjau ' + label.noun }),
      message ? note(message, 'warning') : null,
      player,
      h('p', { className: 'modal-note', text: seconds(draft.durationMs) + ' · ' + kb(draft.blob.size) + ' · ' + (draft.mime || 'format browser') +
        (draft.savedAt ? ' · draf dari ' + new Date(draft.savedAt).toLocaleString('id-ID') : '') }),
      consent.node,
      progress,
      feedback,
      h('div', { className: 'form-actions' }, [send, canWrite ? again : null, button('Kembali', 'button--secondary', () => home())])
    ]);
  }

  /* ---------- Antarmuka untuk app.js ---------- */

  window.WeddingMemories = {
    open(container, options) {
      root = container;
      ctx = options;
      state = null;
      purgeExpired();
      return load();
    },
    // Dialog ditutup atau profil berganti: lepaskan perangkat & pulihkan game/musik.
    close() {
      release();
      holdGame(false);
      root = null;
      ctx = null;
      state = null;
      pendingSend = null;
    },
    isBusy: () => pendingSend !== null
  };
}());
