// Sesi tamu, profil (maks. sesuai pengaturan mempelai), sinkronisasi progres pos dan draf formulir.
// Server adalah sumber kebenaran. Yang disimpan di perangkat hanya data tidak rahasia:
// antrean kunjungan pos yang belum terkirim dan draf formulir, keduanya per profil.
(function () {
  'use strict';

  const api = window.WeddingApi;
  const DRAFT_TTL_MS = 24 * 60 * 60 * 1000;
  const AUTO_RETRIES = 4;

  let bootPromise = null;
  let session = null;
  let active = null;          // profil yang sedang dimainkan
  let pending = [];           // kunjungan pos yang belum dikonfirmasi server (berurutan): { station, run }
  let flushing = false;
  let failures = 0;
  let retryTimer = 0;
  let stopped = null;         // ApiError fatal: sinkronisasi dihentikan
  const listeners = [];
  let status = { state: 'idle' };
  let turnstileWidget = null;

  /* ---------- Penyimpanan lokal (aman bila tidak tersedia) ---------- */

  function readLocal(key) {
    try { const raw = window.localStorage.getItem(key); return raw ? JSON.parse(raw) : null; } catch (error) { return null; }
  }
  function writeLocal(key, value) {
    try { window.localStorage.setItem(key, JSON.stringify(value)); return true; } catch (error) { return false; }
  }
  function removeLocal(key) {
    try { window.localStorage.removeItem(key); } catch (error) { /* abaikan */ }
  }
  function scoped(kind, profileId = active && active.id) { return profileId ? 'jalan-berdua:' + kind + ':' + profileId : null; }

  /* ---------- Sesi & profil ---------- */

  function boot() {
    if (!bootPromise) {
      bootPromise = api.startSession().then(data => { session = data; return data; });
      bootPromise.catch(() => { bootPromise = null; });
    }
    return bootPromise;
  }

  function rememberProfile(profile) {
    if (!session) return;
    const index = session.profiles.findIndex(item => item.id === profile.id);
    if (index >= 0) session.profiles[index] = profile; else session.profiles.push(profile);
    session.activeProfileId = profile.id;
  }

  // Turnstile dimuat hanya bila server memberi site key, dan hanya saat membuat profil.
  function loadTurnstile() {
    if (window.turnstile) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
      script.async = true;
      script.onload = () => resolve();
      script.onerror = () => reject(new api.ApiError(0, 'CHALLENGE_UNAVAILABLE', 'Verifikasi keamanan belum dapat dimuat. Periksa koneksi lalu coba lagi.'));
      document.head.append(script);
    });
  }

  async function challenge(box) {
    if (!session || !session.turnstileSiteKey || !box) return null;
    await loadTurnstile();
    box.hidden = false;
    return new Promise((resolve, reject) => {
      const failed = () => reject(new api.ApiError(403, 'CHALLENGE_FAILED', 'Verifikasi keamanan gagal. Coba lagi.'));
      if (turnstileWidget !== null) window.turnstile.remove(turnstileWidget);
      turnstileWidget = window.turnstile.render(box, {
        sitekey: session.turnstileSiteKey, callback: resolve, 'error-callback': failed, 'expired-callback': failed
      });
    });
  }

  /** key: Idempotency-Key yang sama dipakai ulang bila tamu mengirim ulang data yang sama. */
  async function createProfile(name, avatar, key, turnstileBox) {
    const token = await challenge(turnstileBox);
    const result = await api.post('/profiles', { displayName: name, avatar }, {
      idempotencyKey: key, headers: token ? { 'X-Turnstile-Token': token } : {}
    });
    session.remainingProfiles = Math.max(0, session.remainingProfiles - 1);
    rememberProfile(result.data);
    return result.data;
  }

  async function selectProfile(id) {
    const result = await api.post('/profiles/' + encodeURIComponent(id) + '/select', undefined, { retry: true });
    rememberProfile(result.data);
    return result.data;
  }

  /* ---------- Progres pos ---------- */

  function setStatus(next) {
    status = next;
    listeners.forEach(fn => fn(status));
  }

  function persistPending() {
    const key = scoped('antrean-pos');
    if (!key) return;
    if (pending.length) writeLocal(key, pending); else removeLocal(key);
  }

  /** Mulai memainkan profil ini. Antrean lama milik profil ini (dari kunjungan sebelumnya) ikut dikirim. */
  function activate(profile) {
    active = profile;
    api.setProfile(profile.id);
    stopped = null;
    failures = 0;
    const stored = readLocal(scoped('antrean-pos'));
    // Hanya kunjungan dari perjalanan (run) yang sama; antrean dari sebelum "Main ulang" dibuang.
    pending = Array.isArray(stored)
      ? stored.filter(item => item && typeof item.station === 'string' && item.run === profile.progress.run).slice(0, 6)
      : [];
    setStatus({ state: 'idle' });
    if (pending.length) flush();
  }

  function visit(id) {
    if (!active || stopped) return;
    const known = active.progress.visited.includes(id) || pending.some(item => item.station === id);
    if (known) return;
    pending.push({ station: id, run: active.progress.run });
    persistPending();
    flush();
  }

  function applyServer(progress) {
    active.progress = progress;
    rememberProfile(active);
  }

  async function flush() {
    if (flushing || stopped || !active) return;
    window.clearTimeout(retryTimer);
    flushing = true;
    setStatus({ state: 'saving' });
    while (pending.length) {
      try {
        const item = pending[0];
        const result = await api.post('/me/progress/visit', item, { retry: true });
        pending = pending.filter(entry => entry !== item); // antrean bisa berubah selama menunggu (mis. main ulang)
        failures = 0;
        persistPending();
        applyServer(result.data);
      } catch (error) {
        flushing = false;
        if (error.fatal) { stopped = error; pending = []; persistPending(); setStatus({ state: 'stopped', error }); return; }
        if (error.code === 'STALE_RUN') {
          // Kunjungan dari perjalanan lama (main ulang di tab lain): buang, lanjutkan sisanya.
          try {
            applyServer((await api.get('/me/progress')).data);
            pending = pending.filter(item => item.run === active.progress.run);
            persistPending();
            setStatus({ state: 'resync', progress: active.progress, error });
            flush();
          } catch (ignored) { setStatus({ state: 'offline', error }); }
          return;
        }
        if (error.code === 'STATION_LOCKED' || error.code === 'RSVP_REQUIRED') {
          // Progres di server berbeda (mis. main ulang di tab lain): ikuti server.
          pending = [];
          persistPending();
          try { applyServer((await api.get('/me/progress')).data); } catch (ignored) { /* status di bawah */ }
          setStatus({ state: 'resync', progress: active.progress, error });
          return;
        }
        failures += 1;
        setStatus({ state: 'offline', error });
        // Coba lagi otomatis beberapa kali (jeda makin panjang), lalu tunggu koneksi kembali atau tombol "Coba lagi".
        if (failures <= AUTO_RETRIES) retryTimer = window.setTimeout(flush, 4000 * failures);
        return;
      }
    }
    flushing = false;
    setStatus({ state: 'saved' });
  }

  window.addEventListener('online', () => { if (pending.length) { failures = 0; flush(); } });

  /* ---------- Draf formulir (per profil, kedaluwarsa 24 jam) ---------- */

  function readDraft(kind, profileId) {
    const key = scoped('draf-' + kind, profileId);
    const draft = key ? readLocal(key) : null;
    if (!draft || typeof draft !== 'object' || !(Date.now() - Number(draft.savedAt) < DRAFT_TTL_MS)) {
      if (key) removeLocal(key);
      return null;
    }
    return draft.value;
  }
  function saveDraft(kind, value, profileId) {
    const key = scoped('draf-' + kind, profileId);
    return key ? writeLocal(key, { value, savedAt: Date.now() }) : false;
  }
  function clearDraft(kind, profileId) {
    const key = scoped('draf-' + kind, profileId);
    if (key) removeLocal(key);
  }

  window.WeddingGuest = {
    boot,
    session: () => session,
    active: () => active,
    createProfile,
    selectProfile,
    activate,
    visit,
    flush,
    pendingCount: () => pending.length,
    // Main ulang: antrean lama tidak relevan lagi untuk perjalanan baru.
    replay: () => api.post('/me/replay', undefined, { retry: true }).then(result => {
      applyServer(result.data);
      pending = pending.filter(item => item.run === result.data.run);
      persistPending();
      return result.data;
    }),
    markIntroSeen: () => api.post('/me/progress/intro', undefined, { retry: true }).then(result => { applyServer(result.data); }),
    onStatus(fn) { listeners.push(fn); fn(status); },
    readDraft,
    saveDraft,
    clearDraft
  };
}());
