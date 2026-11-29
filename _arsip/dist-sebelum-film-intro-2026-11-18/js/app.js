// Alur aplikasi: layar pembuka → kisah → layar judul (buat karakter) → sambutan → game,
// ditambah progres pos dan isi dialog tiap pos.
(function () {
  'use strict';

  const config = window.WEDDING_CONFIG || {};
  const STATION_LIST = window.WEDDING_STATIONS || [];
  const RENDERERS = {
    rsvp: renderRsvp,
    gallery: renderGallery,
    event: renderEvent,
    gift: renderGift,
    wishes: renderWishes,
    couple: renderCouple
  };
  const STORAGE = {
    profile: 'rifqi-nadzhifah:profile:v1',
    progress: 'rifqi-nadzhifah:progress:v1',
    rsvp: 'rifqi-nadzhifah:rsvp:v1',
    wishes: 'rifqi-nadzhifah:wishes:v1'
  };
  const SAVED_LOCALLY = 'Tersimpan di perangkat ini. Belum dikirim ke mempelai.';

  let profile = { name: '', avatar: 'male' };
  const visited = new Set();
  let dialog;
  let dialogContent;
  let dialogOpener;
  let started = false;
  let uid = 0;

  /* ---------- Utilitas ---------- */

  function findStation(id) {
    return STATION_LIST.find(station => station.id === id);
  }

  function element(tag, attributes, children) {
    const node = document.createElement(tag);
    Object.entries(attributes || {}).forEach(([key, value]) => {
      if (value === null || value === undefined || value === false) return;
      if (key === 'text') node.textContent = String(value);
      else if (key === 'className') node.className = value;
      else if (key === 'htmlFor') node.htmlFor = value;
      else node.setAttribute(key, value === true ? '' : String(value));
    });
    (children || []).forEach(child => {
      if (child !== null && child !== undefined) node.append(child);
    });
    return node;
  }

  function text(value, limit) {
    return typeof value === 'string' ? value.trim().slice(0, limit || 500) : '';
  }

  function readStorage(key, fallback) {
    try {
      const raw = window.localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (error) {
      return fallback;
    }
  }

  function writeStorage(key, value) {
    try {
      window.localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (error) {
      return false;
    }
  }

  function isPlainObject(value) {
    return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
  }

  function note(message, type) {
    return element('p', { className: 'notice' + (type ? ' notice--' + type : ''), text: message });
  }

  function localNotice() {
    return note('Mode pratinjau: data hanya disimpan di perangkat ini dan belum terhubung ke mempelai.', 'warning');
  }

  function feedbackNode() {
    return element('p', { className: 'notice', role: 'status', 'aria-live': 'polite', hidden: true });
  }

  function statusMessage(node, message, success) {
    node.hidden = false;
    node.className = 'notice notice--' + (success ? 'success' : 'warning');
    node.textContent = message;
  }

  function button(label, extraClass) {
    return element('button', { type: 'button', className: 'button' + (extraClass ? ' ' + extraClass : ''), text: label });
  }

  function submitButton(label) {
    const node = button(label, 'button--primary');
    node.type = 'submit';
    return node;
  }

  /* ---------- Field formulir & pesan galat ---------- */

  function field(label, control) {
    const id = control.id || 'wedding-field-' + (++uid);
    control.id = id;
    const error = element('p', { id: id + '-error', className: 'field-error', hidden: true });
    control.setAttribute('aria-describedby', error.id);
    control.addEventListener('input', () => clearError(control));
    control.addEventListener('change', () => clearError(control));
    return element('div', { className: 'field' }, [
      element('label', { htmlFor: id, text: label }), control, error
    ]);
  }

  function clearError(control) {
    control.removeAttribute('aria-invalid');
    const error = document.getElementById(control.id + '-error');
    if (error) {
      error.textContent = '';
      error.hidden = true;
    }
  }

  function setError(control, message) {
    control.setAttribute('aria-invalid', 'true');
    const error = document.getElementById(control.id + '-error');
    if (error) {
      error.textContent = message;
      error.hidden = false;
    }
  }

  function select(name, options, selected) {
    const control = element('select', { name, required: true });
    options.forEach(([value, label]) => control.append(element('option', { value, text: label })));
    control.value = selected;
    return control;
  }

  /* ---------- Menu & progres ---------- */

  function buildJourneyMenu() {
    const menu = document.getElementById('journey-menu');
    if (!menu) return;
    menu.replaceChildren(...STATION_LIST.map((station, index) => element('button', {
      type: 'button', 'data-station': station.id
    }, [
      element('span', { className: 'journey-number', text: String(index + 1).padStart(2, '0') }),
      station.title
    ])));
    menu.querySelectorAll('[data-station]').forEach(item => {
      item.addEventListener('click', () => {
        if (!started) return;
        if (window.WeddingGame && typeof window.WeddingGame.focusStation === 'function') window.WeddingGame.focusStation(item.dataset.station);
        else openStation(item.dataset.station, item);
      });
    });
  }

  function updateProgress() {
    const total = STATION_LIST.length;
    const label = document.getElementById('progress-label');
    const fill = document.getElementById('progress-fill');
    if (label) label.textContent = visited.size + '/' + total;
    if (fill) fill.textContent = visited.size + ' dari ' + total + ' pos sudah dikunjungi';
    const pips = document.getElementById('progress-pips');
    if (pips) {
      if (pips.children.length !== total) pips.replaceChildren(...STATION_LIST.map(() => element('i', {})));
      Array.from(pips.children).forEach((pip, index) => pip.classList.toggle('is-done', visited.has(STATION_LIST[index].id)));
    }
    document.querySelectorAll('#journey-menu [data-station]').forEach(item => {
      const station = findStation(item.dataset.station);
      const isVisited = visited.has(item.dataset.station);
      item.classList.toggle('visited', isVisited);
      item.setAttribute('aria-label', station.title + (isVisited ? ', sudah dikunjungi' : ''));
    });
  }

  function markVisited(id) {
    if (!visited.has(id) && window.WeddingMusic) window.WeddingMusic.sfx('visit');
    visited.add(id);
    writeStorage(STORAGE.progress, Array.from(visited));
    updateProgress();
  }

  /* ---------- Dialog pos ---------- */

  function openStation(id, opener) {
    const station = findStation(id);
    if (!station || !dialog || !dialogContent) return;
    if (!dialog.open) dialogOpener = opener && typeof opener.focus === 'function' ? opener : document.activeElement;
    const number = String(STATION_LIST.indexOf(station) + 1).padStart(2, '0');
    document.getElementById('dialog-title').textContent = station.dialogTitle;
    document.getElementById('dialog-eyebrow').textContent = 'Pos ' + number + ' · ' + station.title;
    dialogContent.replaceChildren();
    RENDERERS[id]();
    if (!dialog.open) dialog.showModal();
    markVisited(id);
    document.dispatchEvent(new CustomEvent('station-visited', { detail: { id } }));
    window.requestAnimationFrame(() => {
      const target = dialogContent.querySelector('input, select, textarea, button, a[href]') || document.getElementById('dialog-close');
      if (target) target.focus({ preventScroll: true });
    });
  }

  /* Pos 01 — Buku Tamu */
  function renderRsvp() {
    const STATUSES = ['hadir', 'tidak', 'belum'];
    let saved = readStorage(STORAGE.rsvp, null);
    if (!isPlainObject(saved)) saved = {};
    const savedCount = Number.isInteger(saved.guestCount) && saved.guestCount >= 1 && saved.guestCount <= 5 ? saved.guestCount : 1;

    const form = element('form', { className: 'modal-stack', novalidate: true });
    const name = element('input', { type: 'text', name: 'name', required: true, maxlength: 60, autocomplete: 'name', value: text(saved.name, 60) || profile.name });
    const attendance = select('status', [
      ['belum', 'Masih menyesuaikan'], ['hadir', 'Insyaallah hadir'], ['tidak', 'Belum bisa hadir']
    ], STATUSES.includes(saved.status) ? saved.status : 'belum');
    const guestCount = select('guestCount', [1, 2, 3, 4, 5].map(n => [String(n), n + ' orang']), String(savedCount));
    const feedback = feedbackNode();

    form.append(
      element('p', { className: 'modal-lead', text: 'Kehadiran dan doa baikmu sangat berarti bagi kami.' }),
      localNotice(),
      field('Nama tamu', name),
      element('div', { className: 'form-grid' }, [field('Rencana kehadiran', attendance), field('Jumlah tamu jika hadir', guestCount)]),
      element('div', { className: 'form-actions' }, [submitButton('Simpan konfirmasi')]),
      feedback
    );
    if (saved.savedAt) form.append(element('p', { className: 'modal-note', text: 'Konfirmasi sebelumnya dari perangkat ini sudah dimuat.' }));

    form.addEventListener('submit', event => {
      event.preventDefault();
      [name, attendance, guestCount].forEach(clearError);
      const cleanName = text(name.value, 60);
      const count = Number(guestCount.value);
      let firstInvalid;
      if (!cleanName) { setError(name, 'Isi nama tamu terlebih dahulu.'); firstInvalid = name; }
      if (!STATUSES.includes(attendance.value)) { setError(attendance, 'Pilih rencana kehadiran.'); firstInvalid = firstInvalid || attendance; }
      if (!Number.isInteger(count) || count < 1 || count > 5) { setError(guestCount, 'Pilih jumlah tamu antara 1 dan 5.'); firstInvalid = firstInvalid || guestCount; }
      if (firstInvalid) { firstInvalid.focus(); return; }
      name.value = cleanName;
      const success = writeStorage(STORAGE.rsvp, { name: cleanName, status: attendance.value, guestCount: count, savedAt: new Date().toISOString() });
      statusMessage(feedback, success ? SAVED_LOCALLY : 'Penyimpanan perangkat tidak tersedia. Konfirmasi belum disimpan atau dikirim.', success);
    });
    dialogContent.append(form);
  }

  /* Pos 02 — Galeri */
  function validImageSource(value) {
    const source = text(value, 2048);
    if (!source) return '';
    try {
      const url = new URL(source, window.location.href);
      if (url.protocol === 'http:' || url.protocol === 'https:') return url.href;
      // Izinkan path relatif saat halaman dibuka lewat file://
      if (url.protocol === 'file:' && !/^[a-z][a-z\d+.-]*:/i.test(source) && !source.startsWith('//')) return url.href;
    } catch (error) { /* URL tidak valid diabaikan. */ }
    return '';
  }

  function galleryItems() {
    if (!Array.isArray(config.gallery)) return [];
    return config.gallery.filter(item => isPlainObject(item) && validImageSource(item.src));
  }

  function galleryImage(item, lazy) {
    const image = element('img', {
      src: validImageSource(item.src),
      alt: text(item.alt, 200) || text(item.caption, 200) || 'Foto Rifqi dan Nadzhifah',
      className: 'gallery-image', loading: lazy ? 'lazy' : 'eager', decoding: 'async'
    });
    image.addEventListener('error', () => {
      image.hidden = true;
      image.after(note('Foto ini belum dapat ditampilkan.', 'warning'));
    }, { once: true });
    return image;
  }

  function renderGallery(focusIndex) {
    const items = galleryItems();
    const stack = element('div', { className: 'modal-stack' });
    if (!items.length) {
      stack.append(element('div', { className: 'empty-state' }, [
        element('span', { className: 'badge', text: 'Galeri menyusul' }),
        element('p', { text: 'Foto kenangan Rifqi dan Nadzhifah akan ditambahkan di sini.' })
      ]));
    } else {
      stack.append(element('p', { className: 'modal-lead', text: 'Sentuh foto untuk melihat lebih dekat.' }));
      const grid = element('div', { className: 'gallery-grid' });
      items.forEach((item, index) => {
        const caption = text(item.caption, 200);
        const entry = button('', 'gallery-item');
        entry.dataset.galleryIndex = index;
        entry.setAttribute('aria-label', 'Perbesar foto ' + (index + 1) + (caption ? ': ' + caption : ''));
        entry.append(galleryImage(item, true));
        if (caption) entry.append(element('span', { className: 'gallery-caption', text: caption }));
        entry.addEventListener('click', () => renderGalleryViewer(item, index));
        grid.append(entry);
      });
      stack.append(grid);
    }
    dialogContent.replaceChildren(stack);
    if (typeof focusIndex === 'number') {
      const previous = dialogContent.querySelector('[data-gallery-index="' + focusIndex + '"]');
      if (previous) previous.focus();
    }
  }

  function renderGalleryViewer(item, index) {
    const back = button('Kembali ke galeri', 'button--secondary');
    back.addEventListener('click', () => renderGallery(index));
    const figure = element('figure', { className: 'gallery-lightbox' }, [galleryImage(item, false)]);
    const caption = text(item.caption, 200);
    if (caption) figure.append(element('figcaption', { className: 'gallery-caption', text: caption }));
    dialogContent.replaceChildren(element('div', { className: 'modal-stack' }, [back, figure]));
    back.focus();
  }

  /* Pos 03 — Acara */
  function formatDate(value) {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text(value, 10));
    if (!match) return 'Tanggal menyusul';
    const [year, month, day] = match.slice(1).map(Number);
    const date = new Date(year, month - 1, day);
    if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return 'Tanggal menyusul';
    return new Intl.DateTimeFormat('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(date);
  }

  function formatTime(start, end) {
    const valid = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
    const first = text(start, 5);
    const last = text(end, 5);
    if (!valid.test(first)) return 'Waktu menyusul';
    return first.replace(':', '.') + (valid.test(last) ? '–' + last.replace(':', '.') : '') + ' WIB';
  }

  function validMapsUrl(value) {
    const source = text(value, 2048);
    if (!source) return '';
    try {
      const url = new URL(source);
      if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) return '';
      const host = url.hostname.toLowerCase();
      if (host === 'maps.app.goo.gl' || /^maps\.google\.(com|co\.id)$/.test(host)) return url.href;
      if (/^(www\.)?google\.(com|co\.id)$/.test(host) && /^\/maps(?:\/|$)/.test(url.pathname)) return url.href;
    } catch (error) { /* Hanya tautan Google Maps yang diizinkan. */ }
    return '';
  }

  function renderEvent() {
    const stack = element('div', { className: 'modal-stack' });
    const events = Array.isArray(config.events) ? config.events.filter(isPlainObject) : [];
    events.forEach(event => {
      stack.append(element('article', { className: 'event-card' }, [
        element('h3', { text: text(event.title, 100) || 'Acara pernikahan' }),
        element('p', { className: 'event-date', text: formatDate(event.date) }),
        element('p', { text: formatTime(event.time, event.endTime) })
      ]));
    });
    if (!events.length) stack.append(note('Informasi acara akan ditambahkan.'));

    const venue = isPlainObject(config.venue) ? config.venue : {};
    const location = element('section', { className: 'event-card' }, [
      element('h3', { text: text(venue.name, 200) || 'Lokasi menyusul' })
    ]);
    if (text(venue.address, 500)) location.append(element('p', { text: text(venue.address, 500) }));
    const maps = validMapsUrl(venue.mapsUrl);
    if (maps) {
      location.append(element('a', { className: 'button button--secondary', href: maps, target: '_blank', rel: 'noopener noreferrer', text: 'Buka Google Maps' }));
    } else {
      const unavailable = button('Peta belum tersedia', 'button--secondary');
      unavailable.disabled = true;
      location.append(unavailable);
    }
    stack.append(location);
    dialogContent.append(stack);
  }

  /* Pos 04 — Amplop */
  function copyText(value) {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      return navigator.clipboard.writeText(value).catch(() => legacyCopy(value));
    }
    return legacyCopy(value);
  }

  function legacyCopy(value) {
    return new Promise((resolve, reject) => {
      const previous = document.activeElement;
      const buffer = element('textarea', { readonly: true, tabindex: -1, 'aria-label': 'Nomor rekening untuk disalin' });
      buffer.value = value;
      buffer.style.cssText = 'position:fixed;opacity:0;left:0;top:0;width:1px;height:1px;pointer-events:none;';
      (dialog && dialog.open ? dialog : document.body).append(buffer);
      buffer.select();
      let copied = false;
      try { copied = document.execCommand('copy'); } catch (error) { copied = false; }
      buffer.remove();
      if (previous && typeof previous.focus === 'function') previous.focus({ preventScroll: true });
      if (copied) resolve();
      else reject(new Error('Clipboard unavailable'));
    });
  }

  function renderGift() {
    const stack = element('div', { className: 'modal-stack' }, [
      element('p', { className: 'modal-lead', text: 'Doa baik dan kehadiranmu sudah menjadi hadiah yang berarti bagi kami.' })
    ]);
    const accounts = Array.isArray(config.bankAccounts)
      ? config.bankAccounts.filter(account => isPlainObject(account) && text(account.bankName, 100) && text(account.accountNumber, 100) && text(account.accountHolder, 120))
      : [];
    if (!accounts.length) {
      stack.append(element('div', { className: 'empty-state' }, [
        element('p', { text: 'Informasi rekening akan ditambahkan.' })
      ]));
    }
    accounts.forEach(account => {
      const number = text(account.accountNumber, 100);
      const copy = button('Salin nomor rekening', 'button--secondary');
      const feedback = feedbackNode();
      copy.addEventListener('click', () => {
        copyText(number)
          .then(() => statusMessage(feedback, 'Nomor rekening disalin.', true))
          .catch(() => statusMessage(feedback, 'Belum dapat menyalin otomatis. Silakan salin nomor rekening yang tertera.', false));
      });
      stack.append(element('article', { className: 'bank-card' }, [
        element('h3', { text: text(account.bankName, 100) }),
        element('p', { className: 'bank-number', text: number }),
        element('p', { text: 'Atas nama ' + text(account.accountHolder, 120) }),
        copy, feedback
      ]));
    });
    dialogContent.append(stack);
  }

  /* Pos 05 — Ucapan */
  function wishesRecords() {
    const records = readStorage(STORAGE.wishes, []);
    if (!Array.isArray(records)) return [];
    return records
      .filter(record => isPlainObject(record) && text(record.name, 60) && text(record.message, 500))
      .slice(0, 100)
      .map(record => ({ name: text(record.name, 60), message: text(record.message, 500), createdAt: text(record.createdAt, 40) }));
  }

  function wishCard(record) {
    const card = element('article', { className: 'wish-card' }, [
      element('h4', { className: 'wish-author', text: record.name }),
      element('p', { className: 'wish-message', text: record.message })
    ]);
    const date = new Date(record.createdAt);
    if (Number.isFinite(date.getTime())) {
      card.append(element('time', {
        className: 'wish-time', datetime: date.toISOString(),
        text: new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(date)
      }));
    }
    return card;
  }

  function renderWishes() {
    let records = wishesRecords();
    const form = element('form', { className: 'modal-stack', novalidate: true });
    const name = element('input', { type: 'text', name: 'name', required: true, maxlength: 60, autocomplete: 'name', value: profile.name });
    const message = element('textarea', { name: 'message', required: true, maxlength: 500, rows: 4, placeholder: 'Tuliskan doa atau ucapan baikmu…' });
    const feedback = feedbackNode();
    const list = element('div', { className: 'wish-list', 'aria-live': 'polite' });

    function refreshList() {
      if (!records.length) {
        list.replaceChildren(element('p', { className: 'modal-note', text: 'Belum ada ucapan yang disimpan di perangkat ini.' }));
        return;
      }
      list.replaceChildren(...records.map(wishCard));
    }

    form.append(localNotice(), field('Namamu', name), field('Doa dan ucapan', message), element('div', { className: 'form-actions' }, [submitButton('Simpan ucapan')]), feedback);
    form.addEventListener('submit', event => {
      event.preventDefault();
      [name, message].forEach(clearError);
      const cleanName = text(name.value, 60);
      const cleanMessage = text(message.value, 500);
      let firstInvalid;
      if (!cleanName) { setError(name, 'Isi namamu terlebih dahulu.'); firstInvalid = name; }
      if (!cleanMessage) { setError(message, 'Tuliskan doa atau ucapan terlebih dahulu.'); firstInvalid = firstInvalid || message; }
      if (firstInvalid) { firstInvalid.focus(); return; }
      const updated = [{ name: cleanName, message: cleanMessage, createdAt: new Date().toISOString() }].concat(wishesRecords()).slice(0, 100);
      const success = writeStorage(STORAGE.wishes, updated);
      statusMessage(feedback, success ? SAVED_LOCALLY : 'Penyimpanan perangkat tidak tersedia. Ucapan belum disimpan atau dikirim.', success);
      if (success) {
        records = updated;
        name.value = cleanName;
        message.value = '';
        refreshList();
      }
    });
    refreshList();
    dialogContent.append(element('div', { className: 'modal-stack' }, [
      form, element('h3', { className: 'section-title', text: 'Ucapan di perangkat ini' }), list
    ]));
  }

  /* Pos 06 — Pelaminan */
  function renderCouple() {
    dialogContent.append(element('div', { className: 'modal-stack couple-card' }, [
      element('span', { className: 'badge', text: 'Wilujeng sumping' }),
      element('p', { className: 'modal-lead', text: 'Senang sekali kamu hadir dalam perjalanan kecil menuju hari bahagia kami.' }),
      element('div', { className: 'couple-names' }, [
        element('h3', { text: 'Rifqi Iyadul Husni' }),
        element('span', { 'aria-hidden': 'true', text: '&' }),
        element('h3', { text: 'Nadzhifah Syarifah Rahmani' })
      ]),
      element('p', { text: 'Terima kasih sudah menemani Rifqi dan Nadzhifah. Semoga doa dan kebahagiaan baik selalu menyertai kita.' })
    ]));
  }

  /* ---------- Mulai ---------- */

  function restoreState() {
    const storedProfile = readStorage(STORAGE.profile, null);
    if (isPlainObject(storedProfile)) {
      profile.name = text(storedProfile.name, 60);
      profile.avatar = storedProfile.avatar === 'female' ? 'female' : 'male';
    }
    const storedProgress = readStorage(STORAGE.progress, []);
    if (Array.isArray(storedProgress)) storedProgress.filter(findStation).forEach(id => visited.add(id));
  }

  function startGame(welcomeScreen, gameRoot, startButton, nameInput) {
    started = true;
    startButton.disabled = true;
    writeStorage(STORAGE.profile, profile);
    document.getElementById('guest-label').textContent = profile.name;
    document.getElementById('avatar-label').textContent = profile.avatar === 'female' ? 'Tamu perempuan' : 'Tamu laki-laki';
    const portrait = document.getElementById('hud-portrait');
    if (portrait) portrait.src = 'img/portrait-' + (profile.avatar === 'female' ? 'female' : 'male') + '.webp';
    gameRoot.hidden = false;
    const enterGame = () => {
      if (!window.WeddingGame.init({ name: profile.name, avatar: profile.avatar })) throw new Error('init');
      visited.forEach(id => document.dispatchEvent(new CustomEvent('station-visited', { detail: { id } })));
    };
    try {
      // Layar judul memudar; lalu sambutan dari pengantin diputar sebelum permainan dimulai.
      welcomeScreen.classList.add('is-leaving');
      window.setTimeout(() => { welcomeScreen.hidden = true; }, 700);
      const intro = window.WeddingIntro;
      if (intro && typeof window.WeddingGame.cutscene === 'function' && window.WeddingGame.cutscene({ name: profile.name })) {
        setMood('sambutan');
        intro.play({ name: profile.name, onDone: () => { setMood('game'); enterGame(); } });
      } else {
        setMood('game');
        enterGame();
      }
    } catch (error) {
      started = false;
      startButton.disabled = false;
      welcomeScreen.classList.remove('is-leaving');
      welcomeScreen.hidden = false;
      setError(nameInput, 'Permainan belum dapat dibuka. Muat ulang halaman lalu coba lagi.');
      nameInput.focus();
    }
  }

  // Di ponsel/tablet, minta layar penuh saat tamu menekan "Mulai" (harus dari gestur pengguna).
  function requestImmersive() {
    const coarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
    if (!coarse) return;
    const root = document.documentElement;
    const request = root.requestFullscreen || root.webkitRequestFullscreen;
    if (!request || document.fullscreenElement || document.webkitFullscreenElement) return;
    try {
      const result = request.call(root, { navigationUI: 'hide' });
      if (result && typeof result.catch === 'function') result.catch(() => {});
    } catch (error) { /* abaikan: browser tidak mengizinkan */ }
  }

  /* ---------- Layar pembuka, musik & kisah ---------- */

  function setMood(name) { if (window.WeddingMusic) window.WeddingMusic.setMood(name); }

  // Muat gambar & fon lebih dulu (sambil menampilkan progres di layar pembuka).
  function preload(onProgress) {
    const images = ['guest-male-walk', 'guest-female-walk', 'groom-walk', 'bride-walk', 'couple-idle',
      'portrait-groom', 'portrait-bride', 'portrait-male', 'portrait-female'].map(name => 'img/' + name + '.webp');
    const jobs = images.map(src => new Promise(resolve => {
      const img = new Image();
      img.onload = img.onerror = resolve;
      img.src = src;
    }));
    if (document.fonts && document.fonts.load) {
      jobs.push(Promise.all([document.fonts.load('400 24px "Lilita One"'), document.fonts.load('500 16px Fredoka'), document.fonts.load('600 16px Fredoka')]).catch(() => {}));
    }
    let done = 0;
    jobs.forEach(job => job.then(() => { done += 1; onProgress(done / jobs.length); }));
    // jangan pernah tertahan lebih dari 8 detik di koneksi lambat
    return Promise.race([Promise.all(jobs), new Promise(resolve => window.setTimeout(resolve, 8000))]);
  }

  function showTitle(welcomeScreen, nameInput) {
    setMood('menu');
    welcomeScreen.hidden = false;
    if (window.WeddingGame && typeof window.WeddingGame.attract === 'function') window.WeddingGame.attract();
    const coarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
    if (!coarse) window.setTimeout(() => nameInput.focus({ preventScroll: true }), 600);
  }

  function setupOpening(welcomeScreen, nameInput) {
    const story = window.WeddingStory;
    const startButton = document.getElementById('splash-start');
    if (!story || !startButton) { showTitle(welcomeScreen, nameInput); return; }
    story.mount();
    preload(p => story.ready(Math.min(p, 0.99))).then(() => story.ready(1));
    startButton.addEventListener('click', () => {
      // Ketukan pertama membuka izin suara & layar penuh (harus dari gestur pengguna).
      startButton.disabled = true;
      requestImmersive();
      if (window.WeddingMusic) {
        window.WeddingMusic.start();
        window.WeddingMusic.setMood('story');
        window.WeddingMusic.sfx('start');
      }
      story.play(() => showTitle(welcomeScreen, nameInput));
    }, { once: true });
  }

  function initialise() {
    dialog = document.getElementById('station-dialog');
    dialogContent = document.getElementById('dialog-content');
    const welcomeForm = document.getElementById('welcome-form');
    const nameInput = document.getElementById('guest-name');
    const welcomeScreen = document.getElementById('welcome-screen');
    const gameRoot = document.getElementById('game-root');
    const startButton = document.getElementById('start-button');

    restoreState();
    buildJourneyMenu();
    updateProgress();
    // Layar pembuka → kisah → layar judul (dunia game hidup di belakangnya).
    setupOpening(welcomeScreen, nameInput);

    nameInput.value = profile.name;
    nameInput.addEventListener('input', () => clearError(nameInput));
    const avatarRadio = welcomeForm.querySelector('input[name="avatar"][value="' + profile.avatar + '"]');
    if (avatarRadio) avatarRadio.checked = true;

    welcomeForm.addEventListener('submit', event => {
      event.preventDefault();
      if (started) return;
      clearError(nameInput);
      const cleanName = text(nameInput.value, 60);
      if (!cleanName) {
        setError(nameInput, 'Isi namamu agar kami bisa menyambutmu.');
        nameInput.focus();
        return;
      }
      if (!window.WeddingGame || typeof window.WeddingGame.init !== 'function') {
        setError(nameInput, 'Permainan belum siap. Muat ulang halaman lalu coba lagi.');
        return;
      }
      const chosen = welcomeForm.querySelector('input[name="avatar"]:checked');
      profile = { name: cleanName, avatar: chosen && chosen.value === 'female' ? 'female' : 'male' };
      requestImmersive();
      if (window.WeddingMusic) { window.WeddingMusic.start(); window.WeddingMusic.sfx('start'); }
      if (window.WeddingIntro) window.WeddingIntro.prime();
      startGame(welcomeScreen, gameRoot, startButton, nameInput);
    });

    document.addEventListener('open-station', event => {
      if (started && event.detail && typeof event.detail.id === 'string') openStation(event.detail.id, event.detail.opener);
    });

    document.getElementById('dialog-close').addEventListener('click', () => dialog.close());
    // Klik di luar kotak dialog (pada backdrop) menutup dialog.
    dialog.addEventListener('click', event => {
      if (event.target !== dialog) return;
      const rect = dialog.getBoundingClientRect();
      if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) dialog.close();
    });
    dialog.addEventListener('close', () => {
      if (dialogOpener && dialogOpener.isConnected && typeof dialogOpener.focus === 'function') dialogOpener.focus({ preventScroll: true });
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initialise, { once: true });
  else initialise();
}());
