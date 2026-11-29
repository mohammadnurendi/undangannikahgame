(function () {
  'use strict';

  var config = window.WEDDING_CONFIG || {};
  var STATIONS = {
    rsvp: { title: 'Konfirmasi kehadiran', eyebrow: 'Buku tamu', render: renderRsvp },
    gallery: { title: 'Galeri kenangan', eyebrow: 'Cerita dalam gambar', render: renderGallery },
    event: { title: 'Hari bahagia kami', eyebrow: 'Waktu & tempat', render: renderEvent },
    gift: { title: 'Hadiah pernikahan', eyebrow: 'Tanda kasih', render: renderGift },
    wishes: { title: 'Doa & ucapan', eyebrow: 'Pesan untuk mempelai', render: renderWishes },
    couple: { title: 'Rifqi & Nadzhifah', eyebrow: 'Kedua mempelai', render: renderCouple }
  };
  var STORAGE = {
    profile: 'rifqi-nadzhifah:profile:v1',
    progress: 'rifqi-nadzhifah:progress:v1',
    rsvp: 'rifqi-nadzhifah:rsvp:v1',
    wishes: 'rifqi-nadzhifah:wishes:v1'
  };
  var profile = { name: '', avatar: 'male' };
  var visited = new Set();
  var dialog;
  var dialogContent;
  var dialogOpener;
  var started = false;
  var uid = 0;

  function element(tag, attributes, children) {
    var node = document.createElement(tag);
    Object.keys(attributes || {}).forEach(function (key) {
      var value = attributes[key];
      if (value === null || value === undefined || value === false) return;
      if (key === 'text') node.textContent = String(value);
      else if (key === 'className') node.className = value;
      else if (key === 'htmlFor') node.htmlFor = value;
      else node.setAttribute(key, value === true ? '' : String(value));
    });
    (children || []).forEach(function (child) {
      if (child !== null && child !== undefined) node.append(child);
    });
    return node;
  }

  function text(value, limit) {
    return typeof value === 'string' ? value.trim().slice(0, limit || 500) : '';
  }

  function readStorage(key, fallback) {
    try {
      var raw = window.localStorage.getItem(key);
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

  function note(message, type) {
    return element('p', { className: 'notice' + (type ? ' notice--' + type : ''), text: message });
  }

  function localNotice() {
    return note('Mode pratinjau: data hanya disimpan di perangkat ini dan belum terhubung ke mempelai.', 'warning');
  }

  function statusMessage(node, message, success) {
    node.hidden = false;
    node.className = 'notice notice--' + (success ? 'success' : 'warning');
    node.textContent = message;
  }

  function field(label, control) {
    var id = control.id || 'wedding-field-' + (++uid);
    control.id = id;
    var error = element('p', { id: id + '-error', className: 'field-error', hidden: true });
    control.setAttribute('aria-describedby', error.id);
    control.addEventListener('input', function () { clearError(control); });
    control.addEventListener('change', function () { clearError(control); });
    return element('div', { className: 'field' }, [
      element('label', { htmlFor: id, text: label }), control, error
    ]);
  }

  function clearError(control) {
    control.removeAttribute('aria-invalid');
    var error = document.getElementById(control.id + '-error');
    if (error) {
      error.textContent = '';
      error.hidden = true;
    }
  }

  function setError(control, message) {
    control.setAttribute('aria-invalid', 'true');
    var error = document.getElementById(control.id + '-error');
    if (error) {
      error.textContent = message;
      error.hidden = false;
    }
  }

  function setSelect(control, options, selected) {
    options.forEach(function (entry) {
      control.append(element('option', { value: entry[0], text: entry[1] }));
    });
    control.value = selected;
    return control;
  }

  function button(label, extraClass) {
    return element('button', { type: 'button', className: 'button' + (extraClass ? ' ' + extraClass : ''), text: label });
  }

  function updateProgress() {
    var progress = document.getElementById('progress-label');
    if (progress) progress.textContent = visited.size + ' dari 6 tempat dikunjungi';
    document.querySelectorAll('#journey-menu [data-station]').forEach(function (item) {
      var isVisited = visited.has(item.dataset.station);
      item.classList.toggle('visited', isVisited);
      item.dataset.visited = String(isVisited);
      if (!item.dataset.baseLabel) item.dataset.baseLabel = item.textContent.trim();
      item.setAttribute('aria-label', item.dataset.baseLabel + (isVisited ? ', sudah dikunjungi' : ''));
    });
  }

  function markVisited(id) {
    visited.add(id);
    writeStorage(STORAGE.progress, Array.from(visited));
    updateProgress();
  }

  function openStation(id, opener) {
    var station = STATIONS[id];
    if (!station || !dialog || !dialogContent) return;
    if (!dialog.open) dialogOpener = opener && typeof opener.focus === 'function' ? opener : document.activeElement;
    document.getElementById('dialog-title').textContent = station.title;
    document.getElementById('dialog-eyebrow').textContent = station.eyebrow;
    dialogContent.replaceChildren();
    station.render();
    if (!dialog.open) dialog.showModal();
    markVisited(id);
    document.dispatchEvent(new CustomEvent('station-visited', { detail: { id: id } }));
    window.requestAnimationFrame(function () {
      var target = dialogContent.querySelector('input, select, textarea, button, a[href]') || document.getElementById('dialog-close');
      if (target) target.focus({ preventScroll: true });
    });
  }

  function renderRsvp() {
    var saved = readStorage(STORAGE.rsvp, null);
    if (!saved || typeof saved !== 'object' || Array.isArray(saved)) saved = {};
    var form = element('form', { className: 'modal-stack', novalidate: true });
    var name = element('input', { type: 'text', name: 'name', required: true, maxlength: 60, autocomplete: 'name', value: text(saved.name, 60) || profile.name });
    var attendance = setSelect(element('select', { name: 'status', required: true }), [
      ['belum', 'Masih menyesuaikan'], ['hadir', 'Insyaallah hadir'], ['tidak', 'Belum bisa hadir']
    ], ['hadir', 'tidak', 'belum'].indexOf(saved.status) >= 0 ? saved.status : 'belum');
    var guestCount = setSelect(element('select', { name: 'guestCount', required: true }), [
      ['1', '1 orang'], ['2', '2 orang'], ['3', '3 orang'], ['4', '4 orang'], ['5', '5 orang']
    ], String(Number.isInteger(saved.guestCount) && saved.guestCount >= 1 && saved.guestCount <= 5 ? saved.guestCount : 1));
    var submit = button('Simpan konfirmasi', 'button--primary');
    submit.type = 'submit';
    var feedback = element('p', { className: 'notice', role: 'status', 'aria-live': 'polite', hidden: true });
    form.append(
      element('p', { className: 'modal-lead', text: 'Kehadiran dan doa baikmu sangat berarti bagi kami.' }),
      localNotice(),
      field('Nama tamu', name),
      element('div', { className: 'form-grid' }, [field('Rencana kehadiran', attendance), field('Jumlah tamu jika hadir', guestCount)]),
      element('div', { className: 'form-actions' }, [submit]), feedback
    );
    if (saved.savedAt) form.append(element('p', { className: 'modal-note', text: 'Konfirmasi sebelumnya dari perangkat ini sudah dimuat.' }));
    form.addEventListener('submit', function (event) {
      event.preventDefault();
      [name, attendance, guestCount].forEach(clearError);
      var cleanName = text(name.value, 60);
      var count = Number(guestCount.value);
      var firstInvalid;
      if (!cleanName) { setError(name, 'Isi nama tamu terlebih dahulu.'); firstInvalid = name; }
      if (['hadir', 'tidak', 'belum'].indexOf(attendance.value) < 0) { setError(attendance, 'Pilih rencana kehadiran.'); firstInvalid = firstInvalid || attendance; }
      if (!Number.isInteger(count) || count < 1 || count > 5) { setError(guestCount, 'Pilih jumlah tamu antara 1 dan 5.'); firstInvalid = firstInvalid || guestCount; }
      if (firstInvalid) { firstInvalid.focus(); return; }
      name.value = cleanName;
      var success = writeStorage(STORAGE.rsvp, { name: cleanName, status: attendance.value, guestCount: count, savedAt: new Date().toISOString() });
      statusMessage(feedback, success ? 'Tersimpan di perangkat ini. Belum dikirim ke mempelai.' : 'Penyimpanan perangkat tidak tersedia. Konfirmasi belum disimpan atau dikirim.', success);
    });
    dialogContent.append(form);
  }

  function validImageSource(value) {
    var source = text(value, 2048);
    if (!source) return '';
    try {
      var url = new URL(source, window.location.href);
      if (url.protocol === 'http:' || url.protocol === 'https:') return url.href;
      if (url.protocol === 'file:' && !/^[a-z][a-z\d+.-]*:/i.test(source) && source.slice(0, 2) !== '//') return url.href;
    } catch (error) { /* Invalid URLs are omitted. */ }
    return '';
  }

  function galleryItems() {
    if (!Array.isArray(config.gallery)) return [];
    return config.gallery.filter(function (item) { return item && typeof item === 'object' && validImageSource(item.src); });
  }

  function galleryImage(item, lazy) {
    var image = element('img', {
      src: validImageSource(item.src), alt: text(item.alt, 200) || text(item.caption, 200) || 'Foto Rifqi dan Nadzhifah',
      className: 'gallery-image', loading: lazy ? 'lazy' : 'eager', decoding: 'async'
    });
    image.addEventListener('error', function () {
      image.hidden = true;
      image.after(note('Foto ini belum dapat ditampilkan.', 'warning'));
    }, { once: true });
    return image;
  }

  function renderGallery(focusIndex) {
    var items = galleryItems();
    var stack = element('div', { className: 'modal-stack' });
    if (!items.length) {
      stack.append(element('div', { className: 'empty-state' }, [
        element('span', { className: 'badge', text: 'Galeri menyusul' }),
        element('p', { text: 'Foto kenangan Rifqi dan Nadzhifah akan ditambahkan di sini.' })
      ]));
    } else {
      stack.append(element('p', { className: 'modal-lead', text: 'Sentuh foto untuk melihat lebih dekat.' }));
      var grid = element('div', { className: 'gallery-grid' });
      items.forEach(function (item, index) {
        var entry = button('', 'gallery-item');
        entry.dataset.galleryIndex = index;
        entry.setAttribute('aria-label', 'Perbesar foto ' + (index + 1) + (text(item.caption, 200) ? ': ' + text(item.caption, 200) : ''));
        entry.append(galleryImage(item, true));
        if (text(item.caption, 200)) entry.append(element('span', { className: 'gallery-caption', text: text(item.caption, 200) }));
        entry.addEventListener('click', function () { renderGalleryViewer(item, index); });
        grid.append(entry);
      });
      stack.append(grid);
    }
    dialogContent.replaceChildren(stack);
    if (typeof focusIndex === 'number') {
      var previous = dialogContent.querySelector('[data-gallery-index="' + focusIndex + '"]');
      if (previous) previous.focus();
    }
  }

  function renderGalleryViewer(item, index) {
    var back = button('← Kembali ke galeri', 'button--secondary');
    back.addEventListener('click', function () { renderGallery(index); });
    var figure = element('figure', { className: 'gallery-lightbox' }, [galleryImage(item, false)]);
    if (text(item.caption, 200)) figure.append(element('figcaption', { className: 'gallery-caption', text: text(item.caption, 200) }));
    dialogContent.replaceChildren(element('div', { className: 'modal-stack' }, [back, figure]));
    back.focus();
  }

  function formatDate(value) {
    var match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text(value, 10));
    if (!match) return 'Tanggal menyusul';
    var year = Number(match[1]);
    var month = Number(match[2]);
    var day = Number(match[3]);
    var date = new Date(year, month - 1, day);
    if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return 'Tanggal menyusul';
    return new Intl.DateTimeFormat('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(date);
  }

  function formatTime(start, end) {
    var valid = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
    var first = text(start, 5);
    var last = text(end, 5);
    if (!valid.test(first)) return 'Waktu menyusul';
    return first.replace(':', '.') + (valid.test(last) ? '–' + last.replace(':', '.') : '') + ' WIB';
  }

  function validMapsUrl(value) {
    var source = text(value, 2048);
    if (!source) return '';
    try {
      var url = new URL(source);
      if (['https:', 'http:'].indexOf(url.protocol) < 0 || url.username || url.password) return '';
      var host = url.hostname.toLowerCase();
      if (host === 'maps.app.goo.gl' || /^maps\.google\.(com|co\.id)$/.test(host)) return url.href;
      if (/^(www\.)?google\.(com|co\.id)$/.test(host) && /^\/maps(?:\/|$)/.test(url.pathname)) return url.href;
    } catch (error) { /* Invalid or non-Google Maps links stay disabled. */ }
    return '';
  }

  function renderEvent() {
    var stack = element('div', { className: 'modal-stack' });
    var events = Array.isArray(config.events) ? config.events : [];
    events.forEach(function (event) {
      if (!event || typeof event !== 'object') return;
      stack.append(element('article', { className: 'event-card' }, [
        element('h3', { text: text(event.title, 100) || 'Acara pernikahan' }),
        element('p', { className: 'event-date', text: formatDate(event.date) }),
        element('p', { text: formatTime(event.time, event.endTime) })
      ]));
    });
    if (!events.length) stack.append(note('Informasi acara akan ditambahkan.'));
    var venue = config.venue && typeof config.venue === 'object' ? config.venue : {};
    var location = element('section', { className: 'event-card' }, [
      element('h3', { text: text(venue.name, 200) || 'Lokasi belum diisi' })
    ]);
    if (text(venue.address, 500)) location.append(element('p', { text: text(venue.address, 500) }));
    var maps = validMapsUrl(venue.mapsUrl);
    if (maps) location.append(element('a', { className: 'button button--secondary', href: maps, target: '_blank', rel: 'noopener noreferrer', text: 'Buka Google Maps' }));
    else {
      var unavailable = button('Peta belum tersedia', 'button--secondary');
      unavailable.disabled = true;
      location.append(unavailable);
    }
    stack.append(location);
    dialogContent.append(stack);
  }

  function copyText(value) {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      return navigator.clipboard.writeText(value).catch(function () { return legacyCopy(value); });
    }
    return legacyCopy(value);
  }

  function legacyCopy(value) {
    return new Promise(function (resolve, reject) {
      var previous = document.activeElement;
      var buffer = element('textarea', { readonly: true, tabindex: -1, 'aria-label': 'Nomor rekening untuk disalin' });
      buffer.value = value;
      buffer.style.cssText = 'position:fixed;opacity:0;left:0;top:0;width:1px;height:1px;pointer-events:none;';
      (dialog && dialog.open ? dialog : document.body).append(buffer);
      buffer.select();
      var copied = false;
      try { copied = document.execCommand('copy'); } catch (error) { copied = false; }
      buffer.remove();
      if (previous && typeof previous.focus === 'function') previous.focus({ preventScroll: true });
      if (copied) resolve();
      else reject(new Error('Clipboard unavailable'));
    });
  }

  function renderGift() {
    var stack = element('div', { className: 'modal-stack' }, [
      element('p', { className: 'modal-lead', text: 'Doa baik dan kehadiranmu sudah menjadi hadiah yang berarti bagi kami.' })
    ]);
    var accounts = Array.isArray(config.bankAccounts) ? config.bankAccounts.filter(function (account) {
      return account && typeof account === 'object' && text(account.bankName, 100) && text(account.accountNumber, 100) && text(account.accountHolder, 120);
    }) : [];
    if (!accounts.length) stack.append(element('div', { className: 'empty-state' }, [
      element('p', { text: 'Informasi rekening akan ditambahkan.' })
    ]));
    accounts.forEach(function (account) {
      var number = text(account.accountNumber, 100);
      var copy = button('Salin nomor rekening', 'button--secondary');
      var feedback = element('p', { className: 'notice', role: 'status', 'aria-live': 'polite', hidden: true });
      copy.addEventListener('click', function () {
        copyText(number).then(function () {
          statusMessage(feedback, 'Nomor rekening disalin.', true);
        }).catch(function () {
          statusMessage(feedback, 'Belum dapat menyalin otomatis. Silakan salin nomor rekening yang tertera.', false);
        });
      });
      stack.append(element('article', { className: 'bank-card' }, [
        element('h3', { text: text(account.bankName, 100) }),
        element('p', { className: 'bank-number', text: number }),
        element('p', { text: 'Atas nama ' + text(account.accountHolder, 120) }), copy, feedback
      ]));
    });
    dialogContent.append(stack);
  }

  function wishesRecords() {
    var records = readStorage(STORAGE.wishes, []);
    if (!Array.isArray(records)) return [];
    return records.filter(function (record) {
      return record && typeof record === 'object' && text(record.name, 60) && text(record.message, 500);
    }).slice(0, 100).map(function (record) {
      return { name: text(record.name, 60), message: text(record.message, 500), createdAt: text(record.createdAt, 40) };
    });
  }

  function renderWishes() {
    var records = wishesRecords();
    var form = element('form', { className: 'modal-stack', novalidate: true });
    var name = element('input', { type: 'text', name: 'name', required: true, maxlength: 60, autocomplete: 'name', value: profile.name });
    var message = element('textarea', { name: 'message', required: true, maxlength: 500, rows: 4, placeholder: 'Tuliskan doa atau ucapan baikmu…' });
    var submit = button('Simpan ucapan', 'button--primary');
    submit.type = 'submit';
    var feedback = element('p', { className: 'notice', role: 'status', 'aria-live': 'polite', hidden: true });
    var list = element('div', { className: 'wish-list', 'aria-live': 'polite' });
    function refreshList() {
      list.replaceChildren();
      if (!records.length) {
        list.append(element('p', { className: 'modal-note', text: 'Belum ada ucapan yang disimpan di perangkat ini.' }));
        return;
      }
      records.forEach(function (record) {
        var card = element('article', { className: 'wish-card' }, [
          element('h4', { className: 'wish-author', text: record.name }),
          element('p', { className: 'wish-message', text: record.message })
        ]);
        var date = new Date(record.createdAt);
        if (Number.isFinite(date.getTime())) card.append(element('time', {
          className: 'wish-time', datetime: date.toISOString(),
          text: new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(date)
        }));
        list.append(card);
      });
    }
    form.append(localNotice(), field('Namamu', name), field('Doa dan ucapan', message), element('div', { className: 'form-actions' }, [submit]), feedback);
    form.addEventListener('submit', function (event) {
      event.preventDefault();
      [name, message].forEach(clearError);
      var cleanName = text(name.value, 60);
      var cleanMessage = text(message.value, 500);
      var firstInvalid;
      if (!cleanName) { setError(name, 'Isi namamu terlebih dahulu.'); firstInvalid = name; }
      if (!cleanMessage) { setError(message, 'Tuliskan doa atau ucapan terlebih dahulu.'); firstInvalid = firstInvalid || message; }
      if (firstInvalid) { firstInvalid.focus(); return; }
      var updated = [{ name: cleanName, message: cleanMessage, createdAt: new Date().toISOString() }].concat(wishesRecords()).slice(0, 100);
      var success = writeStorage(STORAGE.wishes, updated);
      statusMessage(feedback, success ? 'Tersimpan di perangkat ini. Belum dikirim ke mempelai.' : 'Penyimpanan perangkat tidak tersedia. Ucapan belum disimpan atau dikirim.', success);
      if (success) {
        records = updated;
        name.value = cleanName;
        message.value = '';
        refreshList();
      }
    });
    refreshList();
    dialogContent.append(element('div', { className: 'modal-stack' }, [
      form, element('h3', { text: 'Ucapan di perangkat ini' }), list
    ]));
  }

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

  function initialise() {
    dialog = document.getElementById('station-dialog');
    dialogContent = document.getElementById('dialog-content');
    var welcomeForm = document.getElementById('welcome-form');
    var nameInput = document.getElementById('guest-name');
    var welcomeScreen = document.getElementById('welcome-screen');
    var gameRoot = document.getElementById('game-root');
    var startButton = document.getElementById('start-button');
    var storedProfile = readStorage(STORAGE.profile, null);
    if (storedProfile && typeof storedProfile === 'object' && !Array.isArray(storedProfile)) {
      profile.name = text(storedProfile.name, 60);
      profile.avatar = storedProfile.avatar === 'female' ? 'female' : 'male';
    }
    var storedProgress = readStorage(STORAGE.progress, []);
    if (Array.isArray(storedProgress)) storedProgress.forEach(function (id) { if (Object.prototype.hasOwnProperty.call(STATIONS, id)) visited.add(id); });
    updateProgress();

    if (nameInput) {
      nameInput.maxLength = 60;
      nameInput.required = true;
      nameInput.value = profile.name;
      if (!document.getElementById('guest-name-error')) nameInput.after(element('p', { id: 'guest-name-error', className: 'field-error', hidden: true }));
      var descriptions = (nameInput.getAttribute('aria-describedby') || '').split(/\s+/).filter(Boolean);
      if (descriptions.indexOf('guest-name-error') < 0) descriptions.push('guest-name-error');
      nameInput.setAttribute('aria-describedby', descriptions.join(' '));
      nameInput.addEventListener('input', function () { clearError(nameInput); });
    }
    var avatarRadio = document.querySelector('input[name="avatar"][value="' + profile.avatar + '"]');
    if (avatarRadio) avatarRadio.checked = true;

    if (welcomeForm) welcomeForm.addEventListener('submit', function (event) {
      event.preventDefault();
      if (started) return;
      clearError(nameInput);
      var cleanName = text(nameInput.value, 60);
      if (!cleanName) { setError(nameInput, 'Isi namamu agar kami bisa menyambutmu.'); nameInput.focus(); return; }
      var chosen = welcomeForm.querySelector('input[name="avatar"]:checked');
      profile = { name: cleanName, avatar: chosen && chosen.value === 'female' ? 'female' : 'male' };
      if (!window.WeddingGame || typeof window.WeddingGame.init !== 'function') {
        setError(nameInput, 'Permainan belum siap. Muat ulang halaman lalu coba lagi.');
        return;
      }
      started = true;
      if (startButton) startButton.disabled = true;
      writeStorage(STORAGE.profile, profile);
      var guestLabel = document.getElementById('guest-label');
      var avatarLabel = document.getElementById('avatar-label');
      if (guestLabel) guestLabel.textContent = profile.name;
      if (avatarLabel) avatarLabel.textContent = profile.avatar === 'female' ? 'Tamu perempuan' : 'Tamu laki-laki';
      if (welcomeScreen) welcomeScreen.hidden = true;
      if (gameRoot) gameRoot.hidden = false;
      document.body.classList.add('game-started');
      try {
        window.WeddingGame.init({ name: profile.name, avatar: profile.avatar });
        visited.forEach(function (id) {
          document.dispatchEvent(new CustomEvent('station-visited', { detail: { id: id } }));
        });
        if (gameRoot) {
          if (!gameRoot.hasAttribute('tabindex')) gameRoot.tabIndex = -1;
          gameRoot.focus({ preventScroll: true });
        }
      } catch (error) {
        started = false;
        if (startButton) startButton.disabled = false;
        if (welcomeScreen) welcomeScreen.hidden = false;
        if (gameRoot) gameRoot.hidden = true;
        document.body.classList.remove('game-started');
        setError(nameInput, 'Permainan belum dapat dibuka. Muat ulang halaman lalu coba lagi.');
        nameInput.focus();
      }
    });

    document.querySelectorAll('#journey-menu [data-station]').forEach(function (item) {
      item.addEventListener('click', function () {
        if (!started || !STATIONS[item.dataset.station]) return;
        if (window.WeddingGame && typeof window.WeddingGame.focusStation === 'function') window.WeddingGame.focusStation(item.dataset.station);
        else openStation(item.dataset.station, item);
      });
    });
    document.addEventListener('open-station', function (event) {
      if (started && event.detail && typeof event.detail.id === 'string') openStation(event.detail.id, event.detail.opener);
    });

    var closeButton = document.getElementById('dialog-close');
    if (dialog) {
      if (closeButton) closeButton.addEventListener('click', function () { dialog.close(); });
      dialog.addEventListener('click', function (event) {
        if (event.target !== dialog) return;
        var rect = dialog.getBoundingClientRect();
        if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) dialog.close();
      });
      dialog.addEventListener('close', function () {
        if (dialogOpener && dialogOpener.isConnected && typeof dialogOpener.focus === 'function') dialogOpener.focus({ preventScroll: true });
      });
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initialise, { once: true });
  else initialise();
}());
