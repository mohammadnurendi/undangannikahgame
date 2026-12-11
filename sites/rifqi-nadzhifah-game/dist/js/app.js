// Alur aplikasi: film pembuka → layar judul (profil tamu dari server) → sambutan → game,
// ditambah progres pos (disimpan di server) dan isi dialog tiap pos.
(function () {
  'use strict';

  const config = window.WEDDING_CONFIG || {};
  const STATION_LIST = window.WEDDING_STATIONS || [];
  const Api = window.WeddingApi;
  const Guest = window.WeddingGuest;
  const RENDERERS = {
    rsvp: renderRsvp,
    gallery: renderGallery,
    event: renderEvent,
    gift: renderGift,
    wishes: renderWishes,
    couple: renderCouple
  };
  const RSVP_STATUSES = [['attending', 'Insyaallah hadir'], ['not_attending', 'Belum bisa hadir'], ['undecided', 'Masih menyesuaikan']];
  const SKIP_FILM_KEY = 'jalan-berdua:lewati-film';
  // Diisi js/amplop.js sebelum mengalihkan ke halaman pembayaran: { profileId, id }.
  const GIFT_RETURN_KEY = 'jalan-berdua:amplop-kembali';
  // Sambutan sudah ditonton di tab ini (sebelum isi nama): refresh tidak memutarnya lagi.
  const GREETED_KEY = 'jalan-berdua:sambutan-dilihat';
  let returnedFromCheckout = false;
  let bootReady = Promise.resolve();

  let profile = null;
  let visited = new Set();
  let dialog;
  let dialogContent;
  let dialogOpener;
  let started = false;
  let busy = false;
  let uid = 0;
  let renderSeq = 0;
  let chosenId = null;
  let createAttempt = null;
  let rsvpAttempt = null;
  const ui = {};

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

  function isPlainObject(value) {
    return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
  }

  function note(message, type) {
    return element('p', { className: 'notice' + (type ? ' notice--' + type : ''), text: message });
  }

  function feedbackNode() {
    return element('p', { className: 'notice', role: 'status', 'aria-live': 'polite', hidden: true });
  }

  function statusMessage(node, message, success) {
    node.hidden = false;
    node.className = 'notice notice--' + (success ? 'success' : 'warning');
    node.textContent = message;
    // Pastikan pesan terlihat walau layar pendek (lanskap) atau keyboard virtual terbuka.
    window.requestAnimationFrame(() => node.scrollIntoView({ block: 'nearest', behavior: 'smooth' }));
  }

  function button(label, extraClass) {
    return element('button', { type: 'button', className: 'button' + (extraClass ? ' ' + extraClass : ''), text: label });
  }

  function submitButton(label) {
    const node = button(label, 'button--primary');
    node.type = 'submit';
    return node;
  }

  // Pesan dari server sudah berbahasa Indonesia dan selalu ditampilkan sebagai teks biasa.
  function errorText(error) {
    return error && error.message ? error.message : 'Terjadi kesalahan. Coba lagi sebentar lagi.';
  }

  function setBusy(node, label) {
    if (!node) return;
    if (label) {
      node.dataset.label = node.textContent;
      node.textContent = label;
      node.disabled = true;
      node.setAttribute('aria-busy', 'true');
    } else {
      if (node.dataset.label) node.textContent = node.dataset.label;
      node.disabled = false;
      node.removeAttribute('aria-busy');
    }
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

  // Pos terbuka di layar langsung (agar tamu tidak tertahan saat koneksi putus); penyimpanan ke server
  // berjalan di belakang dan statusnya terlihat di HUD (lihat showSyncStatus).
  function markVisited(id) {
    if (!visited.has(id) && window.WeddingMusic) window.WeddingMusic.sfx('visit');
    visited.add(id);
    updateProgress();
    document.dispatchEvent(new CustomEvent('station-visited', { detail: { id } }));
    Guest.visit(id);
  }

  function applyServerProgress(progress) {
    visited = new Set(progress.visited);
    if (window.WeddingGame && typeof window.WeddingGame.setProgress === 'function') window.WeddingGame.setProgress(progress.visited);
    updateProgress();
  }

  let syncHideTimer = 0;
  function showSyncStatus(status) {
    const pill = ui.sync;
    if (!pill) return;
    window.clearTimeout(syncHideTimer);
    const show = (message, state, actionable) => {
      pill.hidden = false;
      pill.textContent = message;
      pill.dataset.state = state;
      pill.disabled = !actionable;
    };
    switch (status.state) {
      case 'saving': show('Menyimpan progres…', 'saving', false); break;
      case 'saved':
        show('Progres tersimpan', 'ok', false);
        syncHideTimer = window.setTimeout(() => { pill.hidden = true; }, 2500);
        break;
      case 'offline': show('Progres belum tersimpan · Coba lagi', 'warning', true); break;
      case 'resync':
        applyServerProgress(status.progress);
        show('Progres disesuaikan dengan data server', 'warning', false);
        syncHideTimer = window.setTimeout(() => { pill.hidden = true; }, 5000);
        break;
      case 'stopped': show(status.error.message + ' · Muat ulang', 'error', true); break;
      default: pill.hidden = true;
    }
  }

  /* ---------- Dialog pos ---------- */

  function openStation(id, opener) {
    const station = findStation(id);
    if (!station || !dialog || !dialogContent) return;
    if (!dialog.open) dialogOpener = opener && typeof opener.focus === 'function' ? opener : document.activeElement;
    const number = String(STATION_LIST.indexOf(station) + 1).padStart(2, '0');
    document.getElementById('dialog-title').textContent = station.dialogTitle;
    document.getElementById('dialog-eyebrow').textContent = 'Pos ' + number + ' · ' + station.title;
    if (window.WeddingMemories) window.WeddingMemories.close();
    if (window.WeddingGiftStation) window.WeddingGiftStation.close();
    stopGalleryVideo();
    dialogContent.replaceChildren();
    renderSeq += 1;
    RENDERERS[id]();
    if (!dialog.open) dialog.showModal();
    // Buku Tamu baru dihitung selesai setelah server menyimpan konfirmasinya (lihat renderRsvp).
    if (id !== 'rsvp') markVisited(id);
    window.requestAnimationFrame(() => {
      const target = dialogContent.querySelector('input, select, textarea, button, a[href]') || document.getElementById('dialog-close');
      if (target) target.focus({ preventScroll: true });
    });
  }

  /* Pos 01 — Buku Tamu (RSVP ke server) */
  function renderRsvp() {
    const seq = renderSeq;
    const stack = element('div', { className: 'modal-stack' }, [
      element('p', { className: 'notice notice--loading', role: 'status', text: 'Memuat konfirmasi kehadiranmu…' })
    ]);
    dialogContent.append(stack);
    Api.get('/me/rsvp').then(result => {
      if (seq === renderSeq) buildRsvp(stack, result.data, result.meta);
    }).catch(error => {
      if (seq !== renderSeq) return;
      const retry = button('Coba lagi', 'button--secondary');
      retry.addEventListener('click', () => { stack.remove(); renderSeq += 1; renderRsvp(); });
      stack.replaceChildren(note(errorText(error), 'warning'), element('div', { className: 'form-actions' }, [retry]));
      retry.focus();
    });
  }

  function buildRsvp(stack, saved, meta) {
    const lead = element('p', { className: 'modal-lead', text: 'Kehadiran dan doa baikmu sangat berarti bagi kami.' });
    if (!meta.enabled) {
      const next = button('Lanjutkan perjalanan', 'button--primary');
      next.addEventListener('click', () => { markVisited('rsvp'); dialog.close(); });
      stack.replaceChildren(lead, note('Konfirmasi kehadiran sedang ditutup oleh mempelai. Kamu tetap bisa melanjutkan perjalanan.', 'warning'));
      if (saved) stack.append(note('Konfirmasi tersimpan: ' + saved.name + ' · ' + statusLabel(saved.status) + (saved.status === 'attending' ? ' · ' + saved.partySize + ' orang' : '') + '.'));
      stack.append(element('div', { className: 'form-actions' }, [next]));
      return;
    }

    const max = Math.max(1, Number(meta.maxPartySize) || 1);
    const draft = Guest.readDraft('rsvp');
    const start = isPlainObject(draft) ? draft : (saved || {});
    const form = element('form', { className: 'modal-stack', novalidate: true });
    const name = element('input', { type: 'text', name: 'name', required: true, maxlength: 60, autocomplete: 'name', value: text(start.name, 60) || profile.displayName });
    const status = select('status', RSVP_STATUSES, RSVP_STATUSES.some(([value]) => value === start.status) ? start.status : 'undecided');
    const sizes = Array.from({ length: max }, (_, i) => [String(i + 1), (i + 1) + ' orang']);
    const startSize = Number.isInteger(start.partySize) && start.partySize >= 1 ? Math.min(start.partySize, max) : 1;
    const partySize = select('partySize', sizes, String(startSize));
    const submit = submitButton(saved ? 'Perbarui konfirmasi' : 'Kirim konfirmasi');
    const feedback = feedbackNode();

    const syncPartySize = () => { partySize.disabled = status.value === 'not_attending'; };
    const values = () => ({ name: text(name.value, 60), status: status.value, partySize: Number(partySize.value) });
    syncPartySize();
    status.addEventListener('change', syncPartySize);
    form.addEventListener('input', () => Guest.saveDraft('rsvp', values()));
    form.addEventListener('change', () => Guest.saveDraft('rsvp', values()));

    form.append(lead);
    if (!visited.has('rsvp')) form.append(note('Tekan tombol "' + submit.textContent + '" agar bisa lanjut ke pos berikutnya.'));
    if (isPlainObject(draft)) form.append(note('Isian yang belum terkirim dimuat dari perangkat ini.', 'warning'));
    else if (saved) form.append(note('Konfirmasimu sudah diterima mempelai. Kamu bisa mengubahnya kapan saja.', 'success'));
    form.append(
      field('Nama tamu', name),
      element('div', { className: 'form-grid' }, [field('Rencana kehadiran', status), field('Jumlah orang (termasuk kamu)', partySize)]),
      feedback,
      element('div', { className: 'form-actions' }, [submit])
    );

    form.addEventListener('submit', async event => {
      event.preventDefault();
      if (busy) return;
      [name, status, partySize].forEach(clearError);
      const answer = values();
      let firstInvalid;
      if (!answer.name) { setError(name, 'Isi nama tamu terlebih dahulu.'); firstInvalid = name; }
      if (!RSVP_STATUSES.some(([value]) => value === answer.status)) { setError(status, 'Pilih rencana kehadiran.'); firstInvalid = firstInvalid || status; }
      if (answer.status !== 'not_attending' && !(answer.partySize >= 1 && answer.partySize <= max)) { setError(partySize, 'Pilih jumlah orang antara 1 dan ' + max + '.'); firstInvalid = firstInvalid || partySize; }
      if (firstInvalid) { firstInvalid.focus(); return; }
      name.value = answer.name;

      const body = { name: answer.name, status: answer.status, partySize: answer.status === 'not_attending' ? null : answer.partySize };
      const payload = JSON.stringify(body);
      // Kirim ulang data yang sama memakai kunci yang sama: server tidak menggandakan RSVP.
      if (!rsvpAttempt || rsvpAttempt.payload !== payload) rsvpAttempt = { payload, key: Api.newKey() };
      busy = true;
      setBusy(submit, 'Mengirim…');
      feedback.hidden = true;
      try {
        await Api.put('/me/rsvp', body, { idempotencyKey: rsvpAttempt.key });
        rsvpAttempt = null;
        Guest.clearDraft('rsvp');
        submit.dataset.label = 'Perbarui konfirmasi';
        statusMessage(feedback, Api.preview ? 'Pratinjau admin: konfirmasi tidak dikirim (hanya simulasi).' : 'Konfirmasi kehadiran terkirim ke mempelai. Hatur nuhun!', true);
        markVisited('rsvp');
      } catch (error) {
        Guest.saveDraft('rsvp', answer);
        if (error.code === 'RSVP_CLOSED') { busy = false; renderSeq += 1; stack.remove(); renderRsvp(); return; }
        const fields = { name, status, partySize };
        Object.entries(error.fieldErrors).forEach(([key, message]) => { if (fields[key]) setError(fields[key], message); });
        statusMessage(feedback, 'Belum terkirim. ' + errorText(error) + (error.retryable ? ' Isianmu tetap tersimpan di perangkat ini; tekan tombol di bawah untuk mencoba lagi.' : ''), false);
      } finally {
        busy = false;
        setBusy(submit, null);
      }
    });
    stack.replaceWith(form);
  }

  function statusLabel(value) {
    const found = RSVP_STATUSES.find(([key]) => key === value);
    return found ? found[1] : value;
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
      alt: text(item.alt, 200) || text(item.caption, 200) || 'Foto ' + coupleNames('dan'),
      className: 'gallery-image', loading: lazy ? 'lazy' : 'eager', decoding: 'async'
    });
    image.addEventListener('error', () => {
      image.hidden = true;
      image.after(note('Foto ini belum dapat ditampilkan.', 'warning'));
    }, { once: true });
    return image;
  }

  // Video prewedding (Konten Undangan → Galeri): poster dulu, diputar hanya setelah Play (preload none).
  // Musik latar ditahan selama video berputar dan dilanjutkan di posisi semula sesudahnya.
  let videoHold = false;
  function setVideoHold(on) {
    if (videoHold === on) return;
    videoHold = on;
    if (window.WeddingMusic && window.WeddingMusic.hold) window.WeddingMusic.hold(on);
  }
  // Dipanggil sebelum isi dialog diganti/ditutup: video yang dilepas dari DOM tidak memicu "pause".
  function stopGalleryVideo() {
    if (dialogContent) dialogContent.querySelectorAll('video.gallery-video').forEach(video => { try { video.pause(); } catch (error) { /* abaikan */ } });
    setVideoHold(false);
  }

  function galleryVideo() {
    const data = isPlainObject(config.galleryVideo) ? config.galleryVideo : null;
    const src = data ? validImageSource(data.src) : '';
    if (!src) return null;
    const title = text(data.caption, 120) || 'Video prewedding';
    const video = element('video', {
      className: 'gallery-video', src, poster: validImageSource(data.poster) || null,
      controls: true, playsinline: true, preload: 'none', 'aria-label': title
    });
    video.addEventListener('play', () => setVideoHold(true));
    video.addEventListener('pause', () => setVideoHold(false));
    video.addEventListener('ended', () => setVideoHold(false));
    video.addEventListener('error', () => { setVideoHold(false); video.after(note('Video belum dapat diputar. Coba lagi nanti.', 'warning')); }, { once: true });
    return element('figure', { className: 'gallery-video-card' }, [video, element('figcaption', { className: 'gallery-caption', text: title })]);
  }

  function renderGallery(focusIndex) {
    stopGalleryVideo();
    const items = galleryItems();
    const video = galleryVideo();
    const stack = element('div', { className: 'modal-stack' });
    if (video) stack.append(video);
    if (!items.length && !video) {
      stack.append(element('div', { className: 'empty-state' }, [
        element('span', { className: 'badge', text: 'Galeri menyusul' }),
        element('p', { text: 'Foto kenangan ' + coupleNames('dan') + ' akan ditambahkan di sini.' })
      ]));
    } else if (items.length) {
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
    stopGalleryVideo();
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
    // Undangan memakai "Ahad" untuk hari Minggu.
    return new Intl.DateTimeFormat('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(date).replace(/^Minggu/, 'Ahad');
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

  // Hitung mundur ke acara pertama yang punya tanggal & jam (akad). Semua waktu dalam WIB (UTC+7).
  function eventStart(event) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(text(event.date, 10)) || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(text(event.time, 5))) return null;
    const at = new Date(event.date + 'T' + event.time + ':00+07:00');
    return Number.isNaN(at.getTime()) ? null : at;
  }

  function countdownText(target, title) {
    const ms = target.getTime() - Date.now();
    if (ms <= 0) return 'Alhamdulillah, ' + title.toLowerCase() + ' sudah berlangsung. Terima kasih atas doanya.';
    const minutes = Math.floor(ms / 60000), days = Math.floor(minutes / 1440), hours = Math.floor((minutes % 1440) / 60);
    return 'Menuju ' + title.toLowerCase() + ': ' + (days ? days + ' hari ' : '') + hours + ' jam ' + (minutes % 60) + ' menit lagi';
  }

  function renderEvent() {
    const seq = renderSeq;
    const stack = element('div', { className: 'modal-stack' });
    const events = Array.isArray(config.events) ? config.events.filter(isPlainObject) : [];
    const first = events.find(eventStart);
    if (first) {
      const target = eventStart(first), title = text(first.title, 100) || 'Acara';
      const counter = element('p', { className: 'event-countdown', role: 'timer', 'aria-live': 'off', text: countdownText(target, title) });
      stack.append(counter);
      const timer = window.setInterval(() => {
        if (seq !== renderSeq || !dialog.open) { window.clearInterval(timer); return; }
        counter.textContent = countdownText(target, title);
      }, 30000);
    }
    events.forEach(event => {
      const time = formatTime(event.time, event.endTime);
      const note = text(event.timeNote, 40);
      stack.append(element('article', { className: 'event-card' }, [
        element('h3', { text: text(event.title, 100) || 'Acara pernikahan' }),
        element('p', { className: 'event-date', text: formatDate(event.date) }),
        element('p', { text: note && time !== 'Waktu menyusul' ? time + ' – ' + note : time }),
        text(event.place, 120) ? element('p', { className: 'event-place', text: text(event.place, 120) }) : null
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

  // Rekening, nominal dan status datang dari server (js/amplop.js + css, dimuat hanya saat pos ini dibuka).
  let giftScript = null;
  let giftStyle = null;
  function loadGiftStation() {
    if (!giftStyle) {
      giftStyle = loadStationAsset(element('link', { rel: 'stylesheet', href: 'css/amplop.css?v=20261211' }))
        .catch(error => { giftStyle = null; throw error; });
    }
    if (!giftScript) {
      giftScript = loadStationAsset(element('script', { src: 'js/amplop.js?v=20261211' }))
        .catch(error => { giftScript = null; throw error; });
    }
    return Promise.all([giftStyle, giftScript]);
  }

  function renderGift() {
    const seq = renderSeq;
    const stack = element('div', { className: 'modal-stack' }, [
      element('p', { className: 'notice notice--loading', role: 'status', text: 'Memuat pos amplop…' })
    ]);
    dialogContent.append(stack);
    loadGiftStation().then(() => {
      if (seq !== renderSeq || !dialog.open) return;
      window.WeddingGiftStation.open(stack, { profileId: profile.id, copyText });
    }).catch(() => {
      if (seq !== renderSeq || !dialog.open) return;
      const retry = button('Coba lagi', 'button--secondary');
      retry.addEventListener('click', () => { stack.remove(); renderSeq += 1; renderGift(); });
      stack.replaceChildren(note('Pos amplop belum dapat dimuat. Periksa koneksi lalu coba lagi. Hadiah tidak wajib; kamu bisa lanjut ke pos berikutnya.', 'warning'),
        element('div', { className: 'form-actions' }, [retry]));
    });
  }

  /* Pos 05 — Ucapan & kenangan: modulnya (js/kenangan.js + css) dimuat hanya saat pos ini dibuka,
     agar unduhan awal game tidak bertambah. */
  let memoriesScript = null;
  let memoriesStyle = null;
  function loadStationAsset(asset) {
    return new Promise((resolve, reject) => {
      asset.onload = resolve;
      asset.onerror = () => { asset.remove(); reject(new Error('Aset pos belum dapat dimuat.')); };
      document.head.append(asset);
    });
  }
  function loadMemories() {
    if (!memoriesStyle) {
      memoriesStyle = loadStationAsset(element('link', { rel: 'stylesheet', href: 'css/kenangan.css' }))
        .catch(error => { memoriesStyle = null; throw error; });
    }
    if (!memoriesScript) {
      memoriesScript = loadStationAsset(element('script', { src: 'js/kenangan.js?v=20261211b' }))
        .catch(error => { memoriesScript = null; throw error; });
    }
    return Promise.all([memoriesStyle, memoriesScript]);
  }

  function renderWishes() {
    const seq = renderSeq;
    const stack = element('div', { className: 'modal-stack' }, [
      element('p', { className: 'notice notice--loading', role: 'status', text: 'Memuat pos ucapan…' })
    ]);
    dialogContent.append(stack);
    loadMemories().then(() => {
      if (seq !== renderSeq || !dialog.open) return;
      window.WeddingMemories.open(stack, { profileId: profile.id, close: () => dialog.close() });
    }).catch(() => {
      if (seq !== renderSeq || !dialog.open) return;
      const retry = button('Coba lagi', 'button--secondary');
      retry.addEventListener('click', () => { stack.remove(); renderSeq += 1; renderWishes(); });
      stack.replaceChildren(note('Pos ucapan belum dapat dimuat. Periksa koneksi lalu coba lagi. Ucapan tidak wajib; kamu bisa lanjut ke Pelaminan.', 'warning'),
        element('div', { className: 'form-actions' }, [retry]));
    });
  }

  /* Pos 06 — Pelaminan */
  // Nama, keterangan orang tua, foto (opsional) dan pesan penutup dari Konten Undangan (default: config.js).
  function couplePerson(person) {
    const parts = [];
    const photo = validImageSource(person.photo);
    if (photo) parts.push(element('img', { className: 'couple-photo', src: photo, alt: 'Foto ' + text(person.name, 80), loading: 'lazy', decoding: 'async' }));
    parts.push(element('h3', { text: text(person.name, 80) }));
    if (text(person.parents, 160)) parts.push(element('p', { className: 'couple-parents', text: text(person.parents, 160) }));
    const handle = text(person.instagram, 30);
    if (/^[A-Za-z0-9._]{1,30}$/.test(handle)) {
      parts.push(element('a', { className: 'couple-instagram', href: 'https://www.instagram.com/' + handle + '/', target: '_blank', rel: 'noopener noreferrer', text: '@' + handle }));
    }
    return element('div', { className: 'couple-person' }, parts);
  }

  function renderCouple() {
    const couple = isPlainObject(config.couple) ? config.couple : {};
    const groom = isPlainObject(couple.groom) ? couple.groom : {};
    const bride = isPlainObject(couple.bride) ? couple.bride : {};
    dialogContent.append(element('div', { className: 'modal-stack couple-card' }, [
      element('span', { className: 'badge', text: 'Wilujeng sumping' }),
      element('p', { className: 'modal-lead', text: 'Senang sekali kamu hadir dalam perjalanan kecil menuju hari bahagia kami.' }),
      element('div', { className: 'couple-names' }, [
        couplePerson(bride),
        element('span', { 'aria-hidden': 'true', text: '&' }),
        couplePerson(groom)
      ]),
      element('p', { text: text(couple.closing, 300) || ('Terima kasih sudah menemani ' + coupleNames('dan') + '. Semoga doa dan kebahagiaan baik selalu menyertai kita.') }),
      salamButton(),
      element('p', { className: 'modal-note', text: 'Tidak wajib: hanya animasi kecil, tidak ada data yang dikirim.' })
    ]));
  }

  /* Salaman & doa (Phase 6.1): animasi lokal yang bisa diulang; tidak membuat RSVP, hadiah, ucapan atau kuota. */
  const DOA = {
    arab: 'بَارَكَ اللَّهُ لَكُمَا وَبَارَكَ عَلَيْكُمَا وَجَمَعَ بَيْنَكُمَا فِي خَيْرٍ',
    latin: 'Barakallahu lakuma wa baraka ‘alaikuma wa jama‘a bainakuma fi khair.',
    arti: 'Semoga Allah memberkahi kalian berdua, melimpahkan keberkahan kepada kalian, dan menyatukan kalian dalam kebaikan.'
  };
  let doaOpen = false;

  function salamButton() {
    const trigger = button('Salaman & Ucapkan Doa', 'button--primary');
    trigger.addEventListener('click', () => startSalam(trigger));
    return trigger;
  }

  function startSalam(trigger) {
    if (trigger) trigger.disabled = true; // debounce: satu salaman sampai selesai
    const game = window.WeddingGame;
    // Reset sinkron: event "close" dari dialog sebelumnya datang belakangan dan tidak boleh membatalkan salaman baru.
    if (doaOpen) { doaOpen = false; if (game && game.salamEnd) game.salamEnd(); }
    if (dialog.open) dialog.close();
    if (!game || typeof game.salam !== 'function' || !game.salam(showDoa)) showDoa();
  }

  function showDoa() {
    if (!dialog || !dialogContent) return;
    doaOpen = true;
    if (!dialog.open) dialogOpener = document.activeElement;
    document.getElementById('dialog-title').textContent = 'Salaman & doa';
    document.getElementById('dialog-eyebrow').textContent = 'Pelaminan';
    dialogContent.replaceChildren();
    renderSeq += 1;
    const names = coupleNames('&');
    const faces = window.WeddingFaces;
    const photo = (who, expr) => faces && faces.has(who, expr) && !faces.failed(who)
      ? element('img', { src: 'img/wajah/' + who + '/' + expr + '.webp', alt: '', width: 64, height: 64 }) : null;
    const again = button('Salaman lagi', 'button--secondary');
    again.addEventListener('click', () => startSalam(again));
    dialogContent.append(element('div', { className: 'modal-stack doa-card' }, [
      element('p', { className: 'modal-lead', text: 'Kamu memberi salam kepada ' + names + '. Doa untuk kedua pengantin:' }),
      element('p', { className: 'doa-arab', lang: 'ar', dir: 'rtl', text: DOA.arab }),
      element('p', { className: 'doa-latin', lang: 'ar-Latn', text: DOA.latin }),
      element('p', { className: 'doa-arti', text: DOA.arti }),
      element('div', { className: 'doa-thanks', role: 'status' }, [
        photo('yadul', 'laugh'), photo('rahma', 'love'),
        element('p', { text: names + ': “Aamiin, terima kasih doanya' + (profile ? ', ' + profile.displayName : '') + '!”' })
      ]),
      element('div', { className: 'form-actions' }, [again])
    ]));
    if (!dialog.open) dialog.showModal();
    // showModal memfokuskan tombol di bawah dan menggulir isi; doa harus terbaca dari atas (Arab dulu).
    window.requestAnimationFrame(() => {
      const close = document.getElementById('dialog-close');
      if (close) close.focus({ preventScroll: true });
      const body = dialogContent.closest('.dialog-body') || dialogContent;
      body.scrollTop = 0;
    });
  }

  function coupleNames(joiner) {
    const couple = isPlainObject(config.couple) ? config.couple : {};
    const short = person => (isPlainObject(person) && text(person.shortName, 24)) || '';
    return [short(couple.bride) || 'Nazhifa', short(couple.groom) || 'Yadul'].join(' ' + joiner + ' '); // pihak perempuan: Nazhifa dulu
  }

  /* ---------- Layar penuh ---------- */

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

  /* ---------- Layar judul: profil tamu ---------- */

  function showGuestStatus(message, canRetry) {
    ui.status.hidden = false;
    ui.statusText.textContent = message;
    ui.retry.hidden = !canRetry;
    ui.picker.hidden = true;
    ui.form.hidden = true;
  }

  function prepareTitle() {
    showGuestStatus('Menyiapkan undanganmu…', false);
    bootReady = Guest.boot().then(renderTitleCard).catch(error => {
      showGuestStatus(errorText(error), error.code !== 'SESSION_BLOCKED');
    });
  }

  function renderTitleCard() {
    const session = Guest.session();
    if (session.profiles.length) renderPicker(); else showForm(false);
  }

  function progressText(item) {
    if (item.isBlocked) return 'Dinonaktifkan pengelola';
    if (item.progress.completed) return 'Perjalanan selesai';
    return item.progress.visited.length ? item.progress.visited.length + '/' + STATION_LIST.length + ' pos' : 'Belum mulai';
  }

  function chosenProfile() {
    const session = Guest.session();
    return session ? session.profiles.find(item => item.id === chosenId && !item.isBlocked) || null : null;
  }

  function renderPicker(message) {
    const session = Guest.session();
    ui.status.hidden = true;
    ui.form.hidden = true;
    ui.picker.hidden = false;
    ui.restartConfirm.hidden = true;
    ui.pickerActions.hidden = false;
    if (!session.profiles.some(item => item.id === chosenId && !item.isBlocked)) {
      const preferred = session.profiles.find(item => item.id === session.activeProfileId && !item.isBlocked) || session.profiles.find(item => !item.isBlocked);
      chosenId = preferred ? preferred.id : null;
    }
    ui.profileList.replaceChildren(...session.profiles.map(item => {
      const input = element('input', { type: 'radio', name: 'guest-profile', value: item.id, disabled: item.isBlocked });
      input.checked = item.id === chosenId;
      input.addEventListener('change', () => { chosenId = item.id; ui.pickerError.hidden = true; updatePickerActions(); });
      return element('label', { className: 'profile-option' + (item.isBlocked ? ' is-blocked' : '') }, [input,
        element('span', { className: 'profile-option-body' }, [
          element('img', { src: 'img/portrait-' + (item.avatar === 'female' ? 'female' : 'male') + '.webp', alt: '', width: 44, height: 44 }),
          element('span', { className: 'profile-text' }, [
            element('strong', { className: 'profile-name', text: item.displayName }),
            element('small', { className: 'profile-progress', text: progressText(item) })
          ])
        ])
      ]);
    }));
    const remaining = session.remainingProfiles;
    ui.newProfile.hidden = remaining <= 0;
    ui.profileLimit.hidden = false;
    ui.profileLimit.textContent = remaining > 0
      ? 'Datang bersama keluarga? Browser ini masih bisa menambah ' + remaining + ' profil tamu lagi.'
      : 'Browser ini sudah memakai batas ' + session.maxProfiles + ' profil tamu. Pilih salah satu profil di atas untuk melanjutkan, ya.';
    ui.pickerError.hidden = !message;
    ui.pickerError.textContent = message || '';
    updatePickerActions();
  }

  function updatePickerActions() {
    const item = chosenProfile();
    const count = item ? item.progress.visited.length : 0;
    ui.continueButton.disabled = !item;
    ui.continueButton.textContent = count ? 'Lanjutkan perjalanan' : 'Mulai perjalanan';
    ui.restartButton.hidden = !item || count === 0;
    ui.greetingButton.hidden = !item || !item.progress.introSeen;
  }

  // Langkah form: 'name' (isi nama → Lanjut) lalu 'avatar' (pilih karakter → Mulai perjalanan).
  function formStep(step) {
    const avatar = step === 'avatar';
    ui.form.dataset.step = step;
    ui.nameStep.hidden = avatar;
    ui.avatarStep.hidden = !avatar;
    ui.backToName.hidden = !avatar;
    ui.startButton.textContent = avatar ? 'Mulai perjalanan' : 'Lanjut';
    ui.formError.hidden = true;
    const target = avatar ? ui.avatarStep.querySelector('input:checked') : ui.nameInput;
    if (target && !ui.welcome.hidden) target.focus({ preventScroll: true });
  }

  function showForm(canGoBack) {
    ui.status.hidden = true;
    ui.picker.hidden = true;
    ui.form.hidden = false;
    ui.backButton.hidden = !canGoBack;
    ui.formError.hidden = true;
    formStep('name');
    const coarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
    if (!coarse && !ui.welcome.hidden) window.setTimeout(() => ui.nameInput.focus({ preventScroll: true }), 100);
  }

  // Dipanggil langsung dari gestur tamu (klik/tekan), sebelum menunggu server: layar penuh & suara butuh gestur.
  function gestureStart() {
    requestImmersive();
    if (window.WeddingMusic) { window.WeddingMusic.start(); window.WeddingMusic.sfx('start'); }
    if (window.WeddingIntro) window.WeddingIntro.prime();
  }

  async function playProfile(id, introMode, restart, trigger) {
    if (busy || started) return;
    gestureStart();
    busy = true;
    setBusy(trigger, 'Menyiapkan…');
    ui.pickerError.hidden = true;
    try {
      Guest.activate(await Guest.selectProfile(id));
      if (restart) await Guest.replay();
      beginGame(Guest.active(), introMode);
    } catch (error) {
      if (error.code === 'PROFILE_BLOCKED') {
        const item = Guest.session().profiles.find(entry => entry.id === id);
        if (item) item.isBlocked = true;
      }
      renderPicker(errorText(error));
    } finally {
      busy = false;
      setBusy(trigger, null);
    }
  }

  async function createProfile(event) {
    event.preventDefault();
    if (busy || started) return;
    clearError(ui.nameInput);
    ui.formError.hidden = true;
    const name = text(ui.nameInput.value, 60);
    if (!name) {
      formStep('name');
      setError(ui.nameInput, 'Isi namamu agar kami bisa menyambutmu.');
      ui.nameInput.focus();
      return;
    }
    if (ui.form.dataset.step !== 'avatar') { formStep('avatar'); return; }
    if (!window.WeddingGame || typeof window.WeddingGame.init !== 'function') {
      setError(ui.nameInput, 'Permainan belum siap. Muat ulang halaman lalu coba lagi.');
      return;
    }
    const chosen = ui.form.querySelector('input[name="avatar"]:checked');
    const avatar = chosen && chosen.value === 'female' ? 'female' : 'male';
    const payload = JSON.stringify([name, avatar]);
    // Tekan "Mulai" lagi setelah gagal dengan isian yang sama → kunci yang sama → tidak ada profil ganda.
    if (!createAttempt || createAttempt.payload !== payload) createAttempt = { payload, key: Api.newKey() };
    gestureStart();
    busy = true;
    setBusy(ui.startButton, 'Menyiapkan…');
    try {
      const created = await Guest.createProfile(name, avatar, createAttempt.key, ui.turnstile);
      createAttempt = null;
      Guest.activate(created);
      // Sambutan sudah diputar sebelum isi nama → langsung ke taman (dan dicatat sudah dilihat).
      beginGame(created, greeted() ? 'seen' : 'auto');
    } catch (error) {
      if (error.code === 'PROFILE_LIMIT_REACHED') {
        Guest.session().remainingProfiles = 0;
        renderPicker(errorText(error));
      } else if (error.fieldErrors && error.fieldErrors.displayName) {
        formStep('name');
        setError(ui.nameInput, error.fieldErrors.displayName);
        ui.nameInput.focus();
      } else {
        ui.formError.hidden = false;
        ui.formError.textContent = errorText(error) + (error.retryable ? ' Tekan "Mulai perjalanan" untuk mencoba lagi.' : '');
      }
    } finally {
      busy = false;
      setBusy(ui.startButton, null);
    }
  }

  /* ---------- Mulai bermain ---------- */

  function beginGame(selected, introMode) {
    started = true;
    profile = selected;
    const progress = selected.progress;
    visited = new Set(progress.visited);
    updateProgress();
    document.getElementById('guest-label').textContent = selected.displayName;
    ui.hudPlayer.setAttribute('aria-label', 'Ganti profil tamu (sekarang: ' + selected.displayName + ')');
    document.getElementById('avatar-label').textContent = selected.avatar === 'female' ? 'Tamu perempuan' : 'Tamu laki-laki';
    const portrait = document.getElementById('hud-portrait');
    if (portrait) portrait.src = 'img/portrait-' + (selected.avatar === 'female' ? 'female' : 'male') + '.webp';
    ui.gameRoot.hidden = false;

    // Tamu yang kembali langsung diantar ke pos berikutnya (atau Pelaminan bila sudah selesai).
    const next = STATION_LIST.find(station => !visited.has(station.id));
    const resumeAt = progress.visited.length ? (next || findStation('couple')).id : null;
    const enterGame = () => {
      window.WeddingGame.setProgress(progress.visited);
      if (!window.WeddingGame.init({ name: selected.displayName, avatar: selected.avatar, resumeAt })) throw new Error('init');
      if (returnedFromCheckout && visited.has('gift') && pendingGiftFor(selected.id)) {
        returnedFromCheckout = false;
        window.setTimeout(() => openStation('gift'), 900);
      }
    };
    try {
      ui.welcome.classList.add('is-leaving');
      window.setTimeout(() => { ui.welcome.hidden = true; }, 700);
      const intro = window.WeddingIntro;
      // Sambutan diputar otomatis hanya pada permainan pertama profil ini; sesudahnya lewat tombol "Putar ulang sambutan".
      // 'seen' = sudah ditonton sebelum isi nama di kunjungan ini: dicatat ke server, tidak diputar lagi.
      if (introMode === 'seen' && !progress.introSeen) Guest.markIntroSeen().catch(() => { /* diputar lagi lain kali; tidak mengganggu */ });
      const playIntro = introMode === 'replay' || (introMode !== 'seen' && !progress.introSeen);
      if (playIntro && intro && typeof window.WeddingGame.cutscene === 'function' && window.WeddingGame.cutscene({ name: selected.displayName })) {
        setMood('sambutan');
        intro.play({
          name: selected.displayName,
          onDone: () => {
            if (!progress.introSeen) Guest.markIntroSeen().catch(() => { /* sambutan akan diputar lagi lain kali; tidak mengganggu permainan */ });
            setMood('game');
            enterGame();
          }
        });
      } else {
        setMood('game');
        enterGame();
      }
    } catch (error) {
      started = false;
      ui.welcome.classList.remove('is-leaving');
      ui.welcome.hidden = false;
      renderPicker('Permainan belum dapat dibuka. Muat ulang halaman lalu coba lagi.');
    }
  }

  // Ganti profil: kembali ke layar judul tanpa film. Antrean progres tersimpan per profil, jadi tidak hilang.
  function switchProfile() {
    if (!started) return;
    const question = Guest.pendingCount()
      ? 'Sebagian progres belum tersimpan ke server dan akan dikirim lagi saat profil ini dibuka kembali. Ganti profil tamu sekarang?'
      : 'Kembali ke layar judul untuk mengganti profil tamu?';
    if (!window.confirm(question)) return;
    try { window.sessionStorage.setItem(SKIP_FILM_KEY, '1'); } catch (error) { /* film diputar lagi; tetap bisa dilewati */ }
    window.location.reload();
  }


  /* ---------- Film intro, musik & layar judul ---------- */

  function setMood(name) { if (window.WeddingMusic) window.WeddingMusic.setMood(name); }

  function showTitle() {
    setMood('menu');
    ui.welcome.classList.toggle('after-film', !!(window.WeddingFilm));
    ui.welcome.hidden = false;
    const game = window.WeddingGame;
    if (game && typeof game.attract === 'function') game.attract();
    if (game && typeof game.pause === 'function') game.pause(false);
    const coarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
    if (!coarse && !ui.form.hidden) window.setTimeout(() => ui.nameInput.focus({ preventScroll: true }), 600);
  }

  // Film diputar begitu halaman dibuka (tanpa tombol), lalu mengalir ke layar judul.
  // Musik langsung disiapkan; bila browser belum mengizinkan suara, musik menyala pada sentuhan pertama.
  // Pengecualian: tamu yang baru saja memilih "Ganti profil" langsung kembali ke layar judul.
  // Kembali dari halaman pembayaran (?amplop=…): URL dibersihkan dan film dilewati. Status hadiah tetap
  // diperiksa server saat pos Amplop terbuka; parameter ini sendiri tidak berarti apa-apa.
  function takeCheckoutReturn() {
    try {
      const params = new URLSearchParams(window.location.search);
      if (!params.has('amplop')) return false;
      params.delete('amplop');
      const query = params.toString();
      window.history.replaceState(null, '', window.location.pathname + (query ? '?' + query : '') + window.location.hash);
      return true;
    } catch (error) { return false; }
  }

  function pendingGiftFor(profileId) {
    try {
      const saved = JSON.parse(window.sessionStorage.getItem(GIFT_RETURN_KEY) || 'null');
      return Boolean(saved && saved.profileId === profileId);
    } catch (error) { return false; }
  }

  function greeted() {
    try { return window.sessionStorage.getItem(GREETED_KEY) === '1'; } catch (error) { return false; }
  }

  // Alur tamu baru (owner 2026-12-11): Buka Undangan → Kisah Kami → Sambutan → isi nama → pilih karakter → taman.
  // Browser yang sudah punya profil (atau sudah menonton sambutan di tab ini) langsung ke layar judul; sambutan
  // tetap bisa diputar ulang dari sana. Sesi & progres tamu lama tidak berubah.
  function afterFilm() {
    bootReady.then(() => {
      const session = Guest.session();
      if (started || greeted() || !session || session.profiles.length) { showTitle(); return; }
      const intro = window.WeddingIntro;
      const game = window.WeddingGame;
      if (!intro || !game || typeof game.cutscene !== 'function' || !game.cutscene({})) { showTitle(); return; }
      setMood('sambutan');
      intro.play({
        enterLabel: 'Lanjut isi buku tamu',
        onDone: () => {
          try { window.sessionStorage.setItem(GREETED_KEY, '1'); } catch (error) { /* sambutan diputar lagi setelah refresh */ }
          game.attract();
          showTitle();
        }
      });
    });
  }

  // Sampul "Buka Undangan": ketukan ini memberi izin suara (musik menyala di gestur yang sama), lalu film diputar.
  function openCover(film) {
    const cover = document.getElementById('film-cover');
    const open = document.getElementById('open-invitation');
    if (!cover || !open) { film.play(afterFilm); return; }
    cover.hidden = false;
    open.addEventListener('click', () => {
      if (window.WeddingMusic) window.WeddingMusic.start();
      cover.hidden = true;
      film.play(afterFilm);
    }, { once: true });
    const coarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
    if (!coarse) open.focus({ preventScroll: true });
  }

  function setupOpening() {
    if (window.WeddingMusic) { window.WeddingMusic.start(); window.WeddingMusic.setMood('story'); }
    const film = window.WeddingFilm;
    const replay = document.getElementById('replay-film');
    let skipFilm = false;
    try {
      skipFilm = window.sessionStorage.getItem(SKIP_FILM_KEY) === '1';
      window.sessionStorage.removeItem(SKIP_FILM_KEY);
    } catch (error) { skipFilm = false; }
    returnedFromCheckout = takeCheckoutReturn();
    skipFilm = skipFilm || returnedFromCheckout;
    if (!film) {
      if (replay) replay.hidden = true;
      showTitle();
      return;
    }
    if (skipFilm) {
      document.getElementById('film-screen').hidden = true;
      showTitle();
    } else {
      openCover(film);
    }
    if (replay) {
      replay.addEventListener('click', () => {
        if (film.isPlaying() || started) return;
        if (window.WeddingGame && typeof window.WeddingGame.pause === 'function') window.WeddingGame.pause(true);
        setMood('story');
        film.play(() => showTitle());
      });
    }
  }

  function initialise() {
    dialog = document.getElementById('station-dialog');
    dialogContent = document.getElementById('dialog-content');
    Object.assign(ui, {
      welcome: document.getElementById('welcome-screen'),
      gameRoot: document.getElementById('game-root'),
      form: document.getElementById('welcome-form'),
      nameInput: document.getElementById('guest-name'),
      startButton: document.getElementById('start-button'),
      nameStep: document.getElementById('name-step'),
      avatarStep: document.getElementById('avatar-step'),
      backToName: document.getElementById('back-to-name'),
      formError: document.getElementById('welcome-error'),
      turnstile: document.getElementById('turnstile-box'),
      backButton: document.getElementById('back-to-profiles'),
      status: document.getElementById('guest-status'),
      statusText: document.getElementById('guest-status-text'),
      retry: document.getElementById('guest-retry'),
      picker: document.getElementById('profile-picker'),
      profileList: document.getElementById('profile-list'),
      pickerError: document.getElementById('picker-error'),
      pickerActions: document.getElementById('picker-actions'),
      continueButton: document.getElementById('continue-button'),
      restartButton: document.getElementById('restart-button'),
      greetingButton: document.getElementById('greeting-button'),
      restartConfirm: document.getElementById('restart-confirm'),
      newProfile: document.getElementById('new-profile-button'),
      profileLimit: document.getElementById('profile-limit'),
      hudPlayer: document.getElementById('hud-player'),
      sync: document.getElementById('sync-status')
    });

    buildJourneyMenu();
    updateProgress();
    // Sesi tamu disiapkan bersamaan dengan film, sehingga layar judul biasanya langsung siap.
    prepareTitle();
    setupOpening();

    ui.nameInput.addEventListener('input', () => clearError(ui.nameInput));
    ui.form.addEventListener('submit', createProfile);
    ui.retry.addEventListener('click', prepareTitle);
    ui.backButton.addEventListener('click', () => renderPicker());
    ui.backToName.addEventListener('click', () => formStep('name'));
    ui.newProfile.addEventListener('click', () => showForm(true));
    ui.continueButton.addEventListener('click', () => { if (chosenId) playProfile(chosenId, 'auto', false, ui.continueButton); });
    ui.greetingButton.addEventListener('click', () => { if (chosenId) playProfile(chosenId, 'replay', false, ui.greetingButton); });
    ui.restartButton.addEventListener('click', () => {
      ui.pickerActions.hidden = true;
      ui.restartConfirm.hidden = false;
      document.getElementById('restart-yes').focus();
    });
    document.getElementById('restart-no').addEventListener('click', () => renderPicker());
    document.getElementById('restart-yes').addEventListener('click', event => {
      if (chosenId) playProfile(chosenId, 'auto', true, event.currentTarget);
    });
    ui.hudPlayer.addEventListener('click', switchProfile);
    ui.sync.addEventListener('click', () => {
      if (ui.sync.dataset.state === 'error') window.location.reload();
      else Guest.flush();
    });
    Guest.onStatus(showSyncStatus);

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
      renderSeq += 1;
      if (doaOpen) { doaOpen = false; if (window.WeddingGame && window.WeddingGame.salamEnd) window.WeddingGame.salamEnd(); }
      stopGalleryVideo();
      // Kamera/mikrofon dilepas dan game/musik dipulihkan setiap kali dialog ditutup.
      if (window.WeddingMemories) window.WeddingMemories.close();
      if (window.WeddingGiftStation) window.WeddingGiftStation.close();
      if (dialogOpener && dialogOpener.isConnected && typeof dialogOpener.focus === 'function') dialogOpener.focus({ preventScroll: true });
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initialise, { once: true });
  else initialise();
}());
