// Pos 04 — Amplop (dimuat hanya saat pos ini dibuka). Hadiah sepenuhnya opsional.
// Nominal, nomor pesanan dan status selalu dari server: kembali dari halaman pembayaran tidak pernah
// dianggap lunas sebelum server memeriksanya ke penyedia pembayaran. Transfer bank menunggu dicocokkan
// pengantin dengan mutasi rekening; bukti foto saja tidak membuat transfer dianggap diterima.
(function () {
  'use strict';

  const Api = window.WeddingApi;
  const RETURN_KEY = 'jalan-berdua:amplop-kembali';
  const POLL_MS = 3000;
  const POLL_MAX = 10;
  // Hanya halaman checkout simulasi lokal atau Midtrans yang boleh dituju.
  const CHECKOUT_URL = /^(\/mock-checkout\/JB-[0-9A-Z]{26}$|https:\/\/app\.(sandbox\.)?midtrans\.com\/)/;
  const STATUS = {
    pending: { gateway: 'Menunggu pembayaran', manual: 'Menunggu dicocokkan', cash: 'Menunggu' },
    paid: 'Diterima — terima kasih!',
    failed: 'Tidak berhasil',
    expired: 'Waktu pembayaran habis',
    refunded: 'Dikembalikan',
    rejected: 'Belum ditemukan di mutasi',
    reversed: 'Dibatalkan'
  };
  const METHOD = { gateway: 'QRIS', manual: 'Transfer bank', cash: 'Tunai' };

  let root = null;
  let ctx = null;
  let state = null;          // GET /me/gifts
  let amount = null;
  let anonymous = false;
  let pendingKey = null;     // Idempotency-Key: dipakai ulang hanya bila respons hilang (gangguan jaringan)
  let pollTimer = null;

  /* ---------- Utilitas ---------- */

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
  function rupiah(value) {
    return 'Rp' + Number(value).toLocaleString('id-ID', { maximumFractionDigits: 0 });
  }
  function digits(value) {
    const only = String(value || '').replace(/\D/g, '').slice(0, 10);
    return only ? Number(only) : null;
  }
  function isCurrent(session) {
    return ctx === session && Boolean(root && root.closest('dialog[open]'));
  }
  function show(nodes) {
    if (!root) return;
    root.replaceChildren(...nodes.filter(Boolean));
    const body = root.closest('.dialog-body');
    if (body) body.scrollTop = 0;
    const heading = root.querySelector('h3');
    if (heading) { heading.setAttribute('tabindex', '-1'); heading.focus({ preventScroll: true }); }
  }
  function busy(node, on, label) {
    if (on) { node.dataset.label = node.textContent; node.textContent = label; node.disabled = true; node.setAttribute('aria-busy', 'true'); }
    else { if (node.dataset.label) node.textContent = node.dataset.label; node.disabled = false; node.removeAttribute('aria-busy'); }
  }
  function stopPolling() {
    if (pollTimer) window.clearTimeout(pollTimer);
    pollTimer = null;
  }
  function statusText(gift) {
    const label = STATUS[gift.status];
    return typeof label === 'string' ? label : label[gift.source];
  }
  function testBanner() {
    const env = state && state.gateway.enabled ? state.gateway.environment : null;
    return env ? h('p', { className: 'notice notice--warning amplop-test', role: 'note' }, [
      h('strong', { text: 'MODE UJI · ' }),
      'Pembayaran online di sini simulasi. Tidak ada uang sungguhan yang berpindah.'
    ]) : null;
  }

  /* ---------- Muat state ---------- */

  async function load(session, then) {
    show([note('Memuat pos amplop…', 'loading', 'status')]);
    try {
      const result = await Api.get('/me/gifts');
      if (!isCurrent(session)) return;
      state = result.data;
      then();
    } catch (error) {
      if (!isCurrent(session)) return;
      show([
        note(error.message + ' Hadiah tidak wajib; kamu bisa lanjut ke pos berikutnya.', 'warning', 'alert'),
        h('div', { className: 'form-actions' }, [button('Coba lagi', 'button--secondary', () => load(session, then))])
      ]);
    }
  }

  /* ---------- Halaman utama ---------- */

  function home() {
    stopPolling();
    const session = ctx;
    const lead = h('p', { className: 'modal-lead', text: 'Doa baik dan kehadiranmu sudah menjadi hadiah yang berarti bagi kami.' });
    const history = historyList(session);
    const staticQris = qrisCard();
    if (!state.enabled || (!state.gateway.enabled && !state.manual.enabled)) {
      show([h('h3', { className: 'visually-hidden', text: 'Amplop' }), lead,
        staticQris || h('div', { className: 'empty-state' }, [h('p', { text: 'Pengiriman hadiah lewat undangan sedang tidak tersedia. Terima kasih atas doa dan kehadiranmu.' })]),
        history]);
      return;
    }

    const error = h('p', { id: 'amplop-amount-error', className: 'field-error', hidden: true });
    const other = h('input', {
      id: 'amplop-other', type: 'text', inputmode: 'numeric', autocomplete: 'off', placeholder: 'Contoh: 75.000',
      'aria-describedby': 'amplop-amount-error amplop-amount-hint', maxlength: 14
    });
    const chips = state.presets.map(value => {
      const input = h('input', { type: 'radio', name: 'amplop-preset', value: String(value), className: 'visually-hidden' });
      input.checked = amount === value;
      input.addEventListener('change', () => { amount = value; other.value = ''; clearError(); resetKey(); });
      return h('label', { className: 'amplop-chip' }, [input, h('span', { text: rupiah(value) })]);
    });
    if (amount && !state.presets.includes(amount)) other.value = amount.toLocaleString('id-ID');
    other.addEventListener('input', () => {
      amount = digits(other.value);
      other.value = amount ? amount.toLocaleString('id-ID') : '';
      root.querySelectorAll('input[name=amplop-preset]').forEach(radio => { radio.checked = false; });
      clearError();
      resetKey();
    });
    function clearError() { error.hidden = true; other.removeAttribute('aria-invalid'); }
    function fail(message) { error.textContent = message; error.hidden = false; other.setAttribute('aria-invalid', 'true'); other.focus(); }
    function valid(method) {
      const limits = state[method];
      if (!amount) { fail('Pilih atau isi nominal hadiah.'); return false; }
      if (amount < limits.min || amount > limits.max) { fail('Nominal ' + (method === 'gateway' ? 'QRIS' : 'transfer') + ' antara ' + rupiah(limits.min) + ' dan ' + rupiah(limits.max) + '.'); return false; }
      return true;
    }

    const anon = h('input', { id: 'amplop-anon', type: 'checkbox' });
    anon.checked = anonymous;
    anon.addEventListener('change', () => { anonymous = anon.checked; resetKey(); });

    const feedback = h('div', { 'aria-live': 'polite' });
    const qris = state.gateway.enabled ? button('Bayar dengan QRIS', 'button--primary', () => { if (valid('gateway')) payQris(session, qris, feedback); }) : null;
    const transfer = state.manual.enabled ? button('Transfer bank', qris ? 'button--secondary' : 'button--primary', () => { if (valid('manual')) manual(); }) : null;

    show([
      h('h3', { className: 'visually-hidden', text: 'Amplop' }),
      lead,
      staticQris,
      h('p', { className: 'modal-note', text: 'Bila ingin memberi hadiah, pilih nominal lalu caranya. Sepenuhnya tidak wajib.' }),
      testBanner(),
      h('fieldset', { className: 'amplop-amount' }, [
        h('legend', { text: 'Nominal hadiah' }),
        h('div', { className: 'amplop-chips' }, chips),
        h('div', { className: 'field' }, [
          h('label', { for: 'amplop-other', text: 'Nominal lain (Rp)' }), other,
          h('small', { id: 'amplop-amount-hint', text: 'Rupiah tanpa desimal.' }), error
        ])
      ]),
      // Satu label yang membungkus kotak + teks: ketukan di mana pun pada baris ini mencentang/membatalkan.
      h('label', { className: 'amplop-check' }, [
        anon,
        h('span', { className: 'amplop-check-text' }, [
          h('strong', { text: 'Kirim sebagai anonim' }),
          h('small', { text: 'Namamu tidak ditampilkan ke pengantin di daftar hadiah. Data pembayaran tetap tercatat untuk pencocokan, jadi anonim bukan jaminan mutlak.' })
        ])
      ]),
      h('div', { className: 'form-actions amplop-methods' }, [qris, transfer]),
      feedback,
      history
    ]);
  }

  function resetKey() { pendingKey = null; }

  /* ---------- QRIS statis (nominal bebas, tanpa status otomatis) ---------- */

  function qrisCard() {
    const qris = state.qris;
    if (!qris || !qris.enabled) return null;
    const alt = 'Kode QRIS hadiah pernikahan, penerima ' + qris.name;
    const loading = note('Memuat QRIS…', 'loading', 'status');
    const failed = h('div', { hidden: true }, [
      note('QRIS belum dapat dimuat. Periksa koneksi lalu coba lagi.', 'warning', 'alert'),
      button('Coba lagi', 'button--secondary', () => { failed.hidden = true; loading.hidden = false; image.src = qris.imageUrl + '?r=' + Date.now(); })
    ]);
    const image = h('img', { className: 'qris-image', src: qris.imageUrl, alt, decoding: 'async' });
    const actions = h('div', { className: 'form-actions qris-actions', hidden: true }, [
      button('Perbesar QRIS', 'button--primary', () => zoomQris(image.src, alt, qris.name)),
      h('a', { className: 'button button--secondary', href: qris.imageUrl, download: 'QRIS-Hadiah-Yadul-Nazhifa.jpg', text: 'Simpan QRIS' })
    ]);
    image.addEventListener('load', () => { loading.hidden = true; image.hidden = false; actions.hidden = false; });
    image.addEventListener('error', () => { loading.hidden = true; image.hidden = true; actions.hidden = true; failed.hidden = false; });
    image.hidden = true;

    return h('article', { className: 'qris-card', 'aria-labelledby': 'qris-title' }, [
      h('h4', { id: 'qris-title', text: 'Kirim hadiah lewat QRIS' }),
      h('p', { className: 'qris-lead', text: 'Pindai dengan aplikasi bank atau dompet digital apa pun. Nominal kamu isi sendiri di aplikasi.' }),
      // Bingkai putih = zona tenang QR; gambar asli tidak dipotong atau diubah rasionya.
      h('div', { className: 'qris-frame' }, [loading, image, failed]),
      h('p', { className: 'qris-name' }, ['Nama penerima di aplikasi: ', h('strong', { text: qris.name })]),
      actions,
      h('small', { className: 'qris-hint', text: 'Bila tombol Simpan tidak bekerja (misalnya di browser WhatsApp atau Instagram), tekan lama gambar QRIS lalu pilih Simpan, atau ambil tangkapan layar.' }),
      note('Hadiah lewat QRIS dicatat manual oleh pengantin, jadi statusnya tidak muncul otomatis di sini. Terima kasih!', null, 'note')
    ]);
  }

  function zoomQris(src, alt, name) {
    const close = button('Tutup', 'button--primary', () => big.close());
    const big = h('dialog', { className: 'qris-zoom', 'aria-label': 'QRIS diperbesar' }, [
      h('img', { src, alt }),
      h('p', { className: 'qris-name' }, ['Penerima: ', h('strong', { text: name })]),
      close
    ]);
    big.addEventListener('close', () => big.remove());
    big.addEventListener('click', event => { if (event.target === big) big.close(); });
    root.append(big);
    big.showModal();
    close.focus();
  }

  function historyList(session) {
    if (!state.gifts.length) return null;
    return h('section', { className: 'amplop-history', 'aria-label': 'Hadiahmu' }, [
      h('h4', { text: 'Hadiahmu' }),
      h('ul', {}, state.gifts.map(gift => h('li', {}, [
        h('span', { className: 'amplop-history-main' }, [
          h('strong', { text: rupiah(gift.amount) }),
          h('span', { text: ' · ' + METHOD[gift.source] + (gift.anonymous ? ' · anonim' : '') + (gift.testMode && gift.source === 'gateway' ? ' · uji' : '') })
        ]),
        h('span', { className: 'amplop-status is-' + gift.status, text: statusText(gift) }),
        gift.source === 'gateway' && gift.status === 'pending'
          ? button('Lihat status', 'link-button', () => statusView(session, gift.id))
          : null
      ])))
    ]);
  }

  /* ---------- QRIS ---------- */

  async function payQris(session, btn, feedback) {
    pendingKey = pendingKey || Api.newKey();
    busy(btn, true, 'Menyiapkan pembayaran…');
    feedback.replaceChildren();
    try {
      const result = await Api.post('/me/gifts', { amount, anonymous }, { idempotencyKey: pendingKey });
      if (!isCurrent(session)) return;
      pendingKey = null;
      const gift = result.data;
      if (gift.status !== 'pending' || !gift.checkoutUrl || !CHECKOUT_URL.test(gift.checkoutUrl)) {
        await refresh(session);
        statusView(session, gift.id);
        return;
      }
      try { window.sessionStorage.setItem(RETURN_KEY, JSON.stringify({ profileId: ctx.profileId, id: gift.id })); } catch (error) { /* status tetap terlihat di riwayat */ }
      show([note('Mengalihkan ke halaman pembayaran ' + (state.gateway.environment ? '(mode uji)' : '') + '…', 'loading', 'status')]);
      window.location.assign(gift.checkoutUrl);
    } catch (error) {
      if (!isCurrent(session)) return;
      // Kunci yang sama hanya dipakai lagi bila respons tidak sampai; jawaban server berarti percobaan selesai.
      if (error.status !== 0) pendingKey = null;
      busy(btn, false);
      const message = error.fieldErrors && error.fieldErrors.amount ? error.fieldErrors.amount : error.message;
      feedback.replaceChildren(note(message, 'warning', 'alert'));
    }
  }

  async function refresh(session) {
    try {
      const result = await Api.get('/me/gifts');
      if (isCurrent(session)) state = result.data;
    } catch (error) { /* tetap pakai state lama */ }
  }

  /** Status satu hadiah, diperiksa server ke penyedia. Diperbarui berkala sebentar selama masih menunggu. */
  function statusView(session, id, attempt) {
    stopPolling();
    attempt = attempt || 0;
    if (attempt === 0) show([note('Memeriksa status hadiah…', 'loading', 'status')]);
    Api.get('/me/gifts/' + encodeURIComponent(id)).then(result => {
      if (!isCurrent(session)) return;
      renderStatus(session, result.data, attempt);
    }).catch(error => {
      if (!isCurrent(session)) return;
      show([h('h3', { text: 'Status hadiah' }),
        note(error.status === 404 ? 'Hadiah ini tidak ditemukan untuk profil yang sedang dipakai.' : error.message, 'warning', 'alert'),
        h('div', { className: 'form-actions' }, [
          error.status === 404 ? null : button('Periksa lagi', 'button--secondary', () => statusView(session, id)),
          button('Kembali', 'button--secondary', home)
        ])]);
    });
  }

  function renderStatus(session, gift, attempt) {
    const waiting = gift.status === 'pending';
    if (!waiting) forgetReturn(gift.id);
    const explain = {
      paid: gift.testMode && gift.source === 'gateway'
        ? 'Pembayaran simulasi berhasil (mode uji, bukan uang sungguhan). Terima kasih!'
        : 'Hadiahmu sudah diterima. Terima kasih atas perhatian dan doamu!',
      pending: gift.source === 'manual'
        ? 'Konfirmasi terkirim. Pengantin akan mencocokkannya dengan mutasi rekening; sampai saat itu statusnya "Menunggu dicocokkan".'
        : 'Menunggu konfirmasi dari penyedia pembayaran. Kamu boleh menutup pos ini; status diperbarui otomatis.',
      failed: 'Pembayaran tidak berhasil. Kamu bisa mencoba lagi atau memakai transfer bank.',
      expired: 'Waktu pembayaran habis sebelum selesai. Kamu bisa mencoba lagi bila masih ingin.',
      refunded: 'Pembayaran ini sudah dikembalikan oleh penyedia pembayaran.',
      rejected: 'Transfer belum ditemukan di mutasi rekening. Bila sudah transfer, hubungi pengantin.',
      reversed: 'Catatan hadiah ini dibatalkan oleh pengelola undangan.'
    }[gift.status];

    const keepPolling = waiting && gift.source === 'gateway' && attempt < POLL_MAX;
    show([
      h('h3', { text: 'Status hadiah' }),
      h('div', { className: 'amplop-receipt' }, [
        h('p', { className: 'amplop-receipt-amount', text: rupiah(gift.amount) }),
        h('p', { text: METHOD[gift.source] + (gift.anonymous ? ' · anonim' : '') }),
        h('p', { className: 'amplop-status is-' + gift.status, role: 'status', text: statusText(gift) })
      ]),
      note(explain, gift.status === 'paid' ? 'success' : (waiting ? null : 'warning')),
      keepPolling ? note('Memperbarui status otomatis…', 'loading') : null,
      h('div', { className: 'form-actions' }, [
        waiting && gift.checkoutUrl && CHECKOUT_URL.test(gift.checkoutUrl)
          ? h('a', { className: 'button button--primary', href: gift.checkoutUrl, text: 'Lanjutkan pembayaran' })
          : null,
        waiting && gift.source === 'gateway' ? button('Periksa lagi', 'button--secondary', () => statusView(session, gift.id)) : null,
        button('Kembali ke Amplop', 'button--secondary', () => { refresh(session).then(() => { if (isCurrent(session)) home(); }); })
      ])
    ]);
    if (keepPolling) pollTimer = window.setTimeout(() => statusView(session, gift.id, attempt + 1), POLL_MS);
  }

  function forgetReturn(id) {
    try {
      const saved = JSON.parse(window.sessionStorage.getItem(RETURN_KEY) || 'null');
      if (saved && saved.id === id) window.sessionStorage.removeItem(RETURN_KEY);
    } catch (error) { /* abaikan */ }
  }

  /* ---------- Transfer bank ---------- */

  function manual() {
    stopPolling();
    const session = ctx;
    const account = state.manual.account;
    const copyFeedback = h('p', { className: 'field-error', role: 'status', hidden: true });
    const copy = (value, done) => ctx.copyText(value)
      .then(() => { copyFeedback.textContent = done; copyFeedback.className = 'notice notice--success'; copyFeedback.hidden = false; })
      .catch(() => { copyFeedback.textContent = 'Belum dapat menyalin otomatis. Salin dari teks di atas.'; copyFeedback.className = 'notice notice--warning'; copyFeedback.hidden = false; });

    const sender = h('input', { id: 'amplop-sender', type: 'text', maxlength: 80, autocomplete: 'name', placeholder: 'Nama di rekening pengirim' });
    const reference = h('input', { id: 'amplop-ref', type: 'text', maxlength: 80, autocomplete: 'off', placeholder: 'Contoh: nama bank / 4 digit terakhir' });
    const when = h('input', { id: 'amplop-when', type: 'datetime-local' });
    const proof = h('input', { id: 'amplop-proof', type: 'file', accept: state.manual.proofTypes.join(',') });
    const fields = { senderName: sender, reference, transferredAt: when, proof };
    const errors = {};
    Object.entries(fields).forEach(([name, input]) => {
      errors[name] = h('p', { id: input.id + '-error', className: 'field-error', hidden: true });
      input.setAttribute('aria-describedby', input.id + '-error');
      input.addEventListener('input', () => { errors[name].hidden = true; input.removeAttribute('aria-invalid'); });
    });
    const progress = h('div', { 'aria-live': 'polite' });
    const submit = button('Kirim konfirmasi', 'button--primary', () => sendClaim(session, fields, errors, submit, progress));

    show([
      h('h3', { text: 'Transfer bank' }),
      h('article', { className: 'bank-card' }, [
        h('h4', { text: account.bankName }),
        h('p', { className: 'bank-number', text: account.accountNumber }),
        h('p', { text: 'Atas nama ' + account.accountHolder }),
        h('div', { className: 'form-actions' }, [
          button('Salin nomor rekening', 'button--secondary', () => copy(account.accountNumber, 'Nomor rekening disalin.')),
          button('Salin nominal ' + rupiah(amount), 'button--secondary', () => copy(String(amount), 'Nominal disalin.'))
        ]),
        copyFeedback
      ]),
      h('ol', { className: 'amplop-steps' }, [
        h('li', { text: 'Transfer ' + rupiah(amount) + ' dari aplikasi bank atau dompet digitalmu.' }),
        h('li', { text: 'Sesudahnya, kirim konfirmasi di bawah agar pengantin bisa mencocokkannya dengan mutasi rekening. Konfirmasi tidak wajib.' })
      ]),
      h('div', { className: 'field' }, [h('label', { for: sender.id, text: 'Nama pengirim (opsional)' }), sender, errors.senderName]),
      h('div', { className: 'field' }, [h('label', { for: reference.id, text: 'Catatan untuk pencocokan (opsional)' }), reference, errors.reference]),
      h('div', { className: 'field' }, [h('label', { for: when.id, text: 'Waktu transfer (opsional)' }), when, errors.transferredAt]),
      h('div', { className: 'field' }, [
        h('label', { for: proof.id, text: 'Bukti transfer (opsional)' }), proof,
        h('small', { text: 'Gambar JPG, PNG atau WebP, maks. ' + Math.round(state.manual.proofMaxBytes / 1000) + ' KB. Hanya untuk pengantin; bukti saja tidak membuat transfer dianggap diterima.' }),
        errors.proof
      ]),
      progress,
      h('div', { className: 'form-actions' }, [submit, button('Kembali', 'button--secondary', home)])
    ]);
  }

  async function sendClaim(session, fields, errors, submit, progress) {
    const file = fields.proof.files && fields.proof.files[0];
    if (file && file.size > state.manual.proofMaxBytes) {
      errors.proof.textContent = 'Ukuran bukti maksimal ' + Math.round(state.manual.proofMaxBytes / 1000) + ' KB. Pilih gambar lain atau kirim tanpa bukti.';
      errors.proof.hidden = false;
      fields.proof.setAttribute('aria-invalid', 'true');
      fields.proof.focus();
      return;
    }
    let transferredAt = '';
    if (fields.transferredAt.value) {
      const parsed = new Date(fields.transferredAt.value);
      transferredAt = Number.isNaN(parsed.getTime()) ? '' : parsed.toISOString();
    }
    pendingKey = pendingKey || Api.newKey();
    busy(submit, true, 'Mengirim…');
    progress.replaceChildren();
    try {
      const result = await Api.upload('/me/manual-gifts', () => {
        const form = new FormData();
        form.append('amount', String(amount));
        form.append('anonymous', anonymous ? '1' : '0');
        if (fields.senderName.value.trim()) form.append('senderName', fields.senderName.value.trim());
        if (fields.reference.value.trim()) form.append('reference', fields.reference.value.trim());
        if (transferredAt) form.append('transferredAt', transferredAt);
        if (file) form.append('proof', file, file.name);
        return form;
      }, {
        idempotencyKey: pendingKey,
        onProgress: ratio => { if (file) progress.replaceChildren(note('Mengirim bukti… ' + Math.round(ratio * 100) + '%', 'loading')); },
        onRetry: () => progress.replaceChildren(note('Koneksi terputus, mencoba lagi…', 'loading'))
      });
      if (!isCurrent(session)) return;
      pendingKey = null;
      await refresh(session);
      renderStatus(session, result.data, POLL_MAX);
    } catch (error) {
      if (!isCurrent(session)) return;
      if (error.status !== 0) pendingKey = null;
      busy(submit, false);
      const fieldErrors = error.fieldErrors || {};
      let focused = false;
      Object.entries(fieldErrors).forEach(([name, message]) => {
        if (!errors[name]) return;
        errors[name].textContent = message;
        errors[name].hidden = false;
        fields[name].setAttribute('aria-invalid', 'true');
        if (!focused) { fields[name].focus(); focused = true; }
      });
      progress.replaceChildren(note(fieldErrors.amount || error.message, 'warning', 'alert'));
    }
  }

  /* ---------- Antarmuka untuk app.js ---------- */

  window.WeddingGiftStation = {
    /** ctx: { profileId, copyText(value) → Promise } */
    open(container, options) {
      stopPolling();
      root = container;
      ctx = Object.assign({}, options);
      const session = ctx;
      let returning = null;
      try {
        const saved = JSON.parse(window.sessionStorage.getItem(RETURN_KEY) || 'null');
        if (saved && saved.profileId === ctx.profileId && /^[0-9A-Za-z]{26}$/.test(saved.id)) returning = saved.id;
      } catch (error) { returning = null; }
      load(session, () => (returning ? statusView(session, returning) : home()));
    },
    close() {
      stopPolling();
      ctx = null;
      root = null;
    }
  };
}());
