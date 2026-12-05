// Klien API tamu (fetch bawaan browser, tanpa pustaka). Satu origin dengan server.
// - Cookie sesi tamu bersifat HttpOnly: tidak pernah dibaca atau disimpan oleh JavaScript.
// - Token CSRF hanya disimpan di memori halaman, didapat dari POST /api/v1/session.
// - Percobaan ulang otomatis hanya untuk permintaan yang aman diulang (GET, atau yang punya
//   Idempotency-Key / memang idempoten di server), dengan batas dan jeda yang makin panjang.
(function () {
  'use strict';

  const BASE = '/api/v1';
  const TIMEOUT_MS = 12000;
  const MAX_ATTEMPTS = 3;
  const RETRY_STATUS = [408, 425, 429, 500, 502, 503, 504];

  let csrfToken = null;
  let profileId = null;

  class ApiError extends Error {
    constructor(status, code, message, extra) {
      super(message);
      this.status = status;
      this.code = code;
      this.fieldErrors = (extra && extra.fieldErrors) || {};
      this.retryAfter = (extra && extra.retryAfter) || 0;
      // Masalah jaringan/server sementara: aman dicoba lagi bila permintaannya idempoten.
      // Token Turnstile sekali pakai: kegagalan verifikasi tidak pernah diulang otomatis dengan token yang sama.
      this.retryable = (status === 0 || RETRY_STATUS.includes(status) || code === 'IDEMPOTENCY_IN_PROGRESS' || code === 'SUBMISSION_IN_PROGRESS')
        && String(code).indexOf('CHALLENGE_') !== 0;
      // Tidak bisa dipulihkan dengan mencoba lagi: sesi/profil diblokir, berakhir, atau diganti di tab lain.
      this.fatal = ['SESSION_BLOCKED', 'PROFILE_BLOCKED', 'GUEST_SESSION_REQUIRED', 'PROFILE_CHANGED', 'NO_PROFILE_SELECTED'].includes(code);
    }
  }

  function sleep(ms) { return new Promise(resolve => window.setTimeout(resolve, ms)); }

  function backoff(attempt, retryAfter) {
    if (retryAfter > 0) return Math.min(retryAfter, 10) * 1000;
    return 600 * Math.pow(2, attempt - 1) + Math.random() * 300;
  }

  /** Kunci acak untuk Idempotency-Key (format yang diterima server: [A-Za-z0-9_-]{8,64}). */
  function newKey() {
    const bytes = new Uint8Array(16);
    window.crypto.getRandomValues(bytes);
    return Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
  }

  async function once(method, path, body, headers) {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), TIMEOUT_MS);
    let response;
    try {
      response = await window.fetch(BASE + path, {
        method, headers, credentials: 'same-origin', cache: 'no-store', signal: controller.signal,
        body: body === undefined ? undefined : JSON.stringify(body)
      });
    } catch (error) {
      const offline = navigator.onLine === false;
      throw new ApiError(0, offline ? 'OFFLINE' : 'NETWORK_ERROR', offline
        ? 'Perangkatmu sedang offline. Periksa koneksi internet lalu coba lagi.'
        : 'Koneksi ke server terputus atau terlalu lambat. Coba lagi sebentar lagi.');
    } finally {
      window.clearTimeout(timer);
    }
    let data = null;
    try { data = await response.json(); } catch (error) { data = null; }
    if (response.ok) return data;
    throw new ApiError(response.status, (data && data.code) || 'HTTP_' + response.status,
      (data && data.message) || 'Server sedang bermasalah. Coba lagi sebentar lagi.',
      { fieldErrors: data && data.fieldErrors, retryAfter: Number(response.headers.get('Retry-After')) || 0 });
  }

  /**
   * options.retry: boleh diulang otomatis (default: hanya GET).
   * options.idempotencyKey: dikirim sebagai Idempotency-Key, sekaligus membuat permintaan boleh diulang.
   */
  /* ---------- Pratinjau admin: baca-saja ----------
     Saat admin membuka "Pratinjau di game" (window.WEDDING_CONTENT.preview), tidak ada tamu, RSVP, progres,
     kenangan atau hadiah sungguhan yang dibuat: semua panggilan API tamu dijawab dari memori halaman ini dan
     hilang saat halaman ditutup. Bukan batas keamanan (server tetap memeriksa semuanya), hanya pencegah data
     review masuk ke data tamu. */
  const PREVIEW = Boolean(window.WEDDING_CONTENT && window.WEDDING_CONTENT.preview === true);
  const STATIONS = ['rsvp', 'gallery', 'event', 'gift', 'wishes', 'couple'];
  const mockState = { profiles: [], active: null, rsvp: null };
  const READ_ONLY = 'Pratinjau admin: kenangan dan hadiah tidak dikirim. Buka undangan tanpa pratinjau untuk mencoba sebagai tamu.';
  function mockId() {
    const chars = '0123456789ABCDEFGHJKMNPQRSTVWXYZ', bytes = new Uint8Array(26);
    window.crypto.getRandomValues(bytes);
    return Array.from(bytes, b => chars[b % 32]).join('');
  }
  function mockProgress(p) {
    return { run: p.run, visited: STATIONS.slice(0, p.visited), completed: p.visited === STATIONS.length, introSeen: p.introSeen };
  }
  function mockProfile(p) {
    return { id: p.id, displayName: p.displayName, avatar: p.avatar, isBlocked: false, createdAt: p.createdAt, progress: mockProgress(p) };
  }
  async function mock(method, path, body) {
    await sleep(80);
    const p = mockState.profiles.find(item => item.id === mockState.active) || null;
    const rsvpMeta = { enabled: true, maxPartySize: 5 };
    if (path === '/session') {
      return { data: { csrfToken: 'pratinjau', resumed: mockState.profiles.length > 0, activeProfileId: mockState.active, profiles: mockState.profiles.map(mockProfile),
        maxProfiles: 3, remainingProfiles: 3 - mockState.profiles.length, expiresAt: new Date(Date.now() + 3600e3).toISOString(), turnstileSiteKey: null } };
    }
    if (path === '/profiles') {
      if (method === 'GET') return { data: mockState.profiles.map(mockProfile) };
      if (mockState.profiles.length >= 3) throw new ApiError(409, 'PROFILE_LIMIT_REACHED', 'Batas profil tamu di pratinjau tercapai.');
      const created = { id: mockId(), displayName: String(body.displayName || 'Admin').slice(0, 60), avatar: body.avatar === 'male' ? 'male' : 'female',
        createdAt: new Date().toISOString(), run: 1, visited: 0, introSeen: false };
      mockState.profiles.push(created);
      mockState.active = created.id;
      return { data: mockProfile(created) };
    }
    const select = path.match(/^\/profiles\/([^/]+)\/select$/);
    if (select) {
      const found = mockState.profiles.find(item => item.id === decodeURIComponent(select[1]));
      if (!found) throw new ApiError(404, 'NOT_FOUND', 'Profil tidak ditemukan.');
      mockState.active = found.id;
      return { data: mockProfile(found) };
    }
    if (!p) throw new ApiError(409, 'NO_PROFILE_SELECTED', 'Pilih atau buat profil tamu terlebih dahulu.');
    if (path === '/me') return { data: mockProfile(p) };
    if (path === '/me/progress') return { data: mockProgress(p) };
    if (path === '/me/progress/visit') {
      if (STATIONS.indexOf(body && body.station) === p.visited) p.visited += 1;
      return { data: mockProgress(p) };
    }
    if (path === '/me/progress/intro') { p.introSeen = true; return { data: mockProgress(p) }; }
    if (path === '/me/replay') { p.run += 1; p.visited = 0; return { data: mockProgress(p) }; }
    if (path === '/me/rsvp') {
      if (method === 'PUT') mockState.rsvp = { name: body.name, status: body.status, partySize: body.status === 'not_attending' ? 0 : (body.partySize || 1), updatedAt: new Date().toISOString() };
      return { data: mockState.rsvp, meta: rsvpMeta };
    }
    throw new ApiError(409, 'PREVIEW_READ_ONLY', READ_ONLY);
  }

  async function request(method, path, body, options) {
    options = options || {};
    // Doa-doa Baik is public, read-only data: the admin preview shows the real list.
    if (PREVIEW && path.indexOf('/wishes') !== 0) return mock(method, path, body);
    const canRetry = method === 'GET' || options.retry === true || Boolean(options.idempotencyKey);
    let csrfRefreshed = false;
    for (let attempt = 1; ; attempt++) {
      const headers = { Accept: 'application/json' };
      if (body !== undefined) headers['Content-Type'] = 'application/json';
      if (csrfToken && method !== 'GET') headers['X-CSRF-Token'] = csrfToken;
      if (profileId && path.indexOf('/me') === 0) headers['X-Guest-Profile'] = profileId;
      if (options.idempotencyKey) headers['Idempotency-Key'] = options.idempotencyKey;
      Object.assign(headers, options.headers || {});
      try {
        return await once(method, path, body, headers);
      } catch (error) {
        // Token CSRF kedaluwarsa (mis. halaman dibiarkan lama): ambil ulang sekali dari sesi yang sama.
        if (error.code === 'CSRF_TOKEN_MISMATCH' && !csrfRefreshed) {
          csrfRefreshed = true;
          const session = await startSession();
          if (!session.resumed) throw new ApiError(401, 'GUEST_SESSION_REQUIRED', 'Sesi tamu sudah berakhir. Muat ulang halaman untuk melanjutkan.');
          attempt -= 1;
          continue;
        }
        if (!canRetry || !error.retryable || attempt >= (options.attempts || MAX_ATTEMPTS)) throw error;
        await sleep(backoff(attempt, error.retryAfter));
      }
    }
  }

  function headersFor(path, options) {
    const headers = { Accept: 'application/json' };
    if (csrfToken) headers['X-CSRF-Token'] = csrfToken;
    if (profileId && path.indexOf('/me') === 0) headers['X-Guest-Profile'] = profileId;
    if (options.idempotencyKey) headers['Idempotency-Key'] = options.idempotencyKey;
    Object.assign(headers, options.headers || {});
    return headers;
  }

  function xhrOnce(path, form, options) {
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open('POST', BASE + path);
      Object.entries(headersFor(path, options)).forEach(([key, value]) => xhr.setRequestHeader(key, value));
      xhr.timeout = 60000;
      if (options.onProgress) xhr.upload.onprogress = event => { if (event.lengthComputable) options.onProgress(event.loaded / event.total); };
      xhr.onload = () => {
        let data = null;
        try { data = JSON.parse(xhr.responseText); } catch (error) { data = null; }
        if (xhr.status >= 200 && xhr.status < 300) { resolve(data); return; }
        reject(new ApiError(xhr.status, (data && data.code) || 'HTTP_' + xhr.status,
          (data && data.message) || 'Server sedang bermasalah. Coba lagi sebentar lagi.',
          { fieldErrors: data && data.fieldErrors, retryAfter: Number(xhr.getResponseHeader('Retry-After')) || 0 }));
      };
      const failed = () => reject(new ApiError(0, navigator.onLine === false ? 'OFFLINE' : 'NETWORK_ERROR',
        navigator.onLine === false ? 'Perangkatmu sedang offline. Periksa koneksi internet lalu coba lagi.' : 'Koneksi terputus saat mengirim. Coba lagi.'));
      xhr.onerror = failed;
      xhr.ontimeout = failed;
      xhr.send(form);
    });
  }

  /**
   * Unggah berkas (multipart) dengan progres. Wajib Idempotency-Key: percobaan ulang (terbatas) memakai kunci
   * yang sama, jadi respons yang hilang tidak membuat kiriman ganda.
   */
  async function upload(path, makeForm, options) {
    if (PREVIEW) throw new ApiError(409, 'PREVIEW_READ_ONLY', READ_ONLY);
    for (let attempt = 1; ; attempt++) {
      try {
        return await xhrOnce(path, makeForm(), options);
      } catch (error) {
        if (!error.retryable || attempt >= (options.attempts || MAX_ATTEMPTS)) throw error;
        if (options.onRetry) options.onRetry(attempt);
        await sleep(backoff(attempt, error.retryAfter));
      }
    }
  }

  /** Membuat atau melanjutkan sesi tamu (cookie HttpOnly dari server). Aman diulang. */
  async function startSession() {
    const result = await request('POST', '/session', undefined, { retry: true });
    csrfToken = result.data.csrfToken;
    return result.data;
  }

  window.WeddingApi = {
    ApiError,
    newKey,
    preview: PREVIEW,
    startSession,
    setProfile(id) { profileId = id || null; },
    get(path, options) { return request('GET', path, undefined, options); },
    post(path, body, options) { return request('POST', path, body, options); },
    put(path, body, options) { return request('PUT', path, body, options); },
    upload
  };
}());
