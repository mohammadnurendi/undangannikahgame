// Konten dari dashboard (Konten Undangan). /api/v1/content/published.js mengisi window.WEDDING_CONTENT hanya
// untuk bagian yang sudah dipublikasikan; bagian lain tetap memakai data bawaan di config.js & js/data/.
// Bila server tidak terjangkau, skrip itu gagal dimuat dan game berjalan dengan data bawaan.
// ID pos, bab film, baris sambutan dan posisi di dunia game tetap milik engine; hanya teks & berkas yang diganti.
(function () {
  'use strict';

  const C = window.WEDDING_CONTENT;
  if (!C || typeof C !== 'object') return;
  const isObject = value => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
  const config = window.WEDDING_CONFIG = window.WEDDING_CONFIG || {};

  if (isObject(C.couple) && isObject(C.couple.groom) && isObject(C.couple.bride)) config.couple = C.couple;
  if (Array.isArray(C.events)) config.events = C.events;
  if (isObject(C.venue)) config.venue = C.venue;
  if (Array.isArray(C.gallery)) {
    config.gallery = C.gallery;
    config.galleryVideo = isObject(C.galleryVideo) ? C.galleryVideo : null;
  }
  if (isObject(C.music)) config.music = C.music;
  if (isObject(C.story) && Array.isArray(C.story.chapters)) window.WEDDING_STORY = C.story;
  if (isObject(C.greeting) && Array.isArray(C.greeting.lines)) window.WEDDING_GREETING = C.greeting;
  if (Array.isArray(C.npcLines)) {
    const lines = C.npcLines.filter(line => typeof line === 'string' && line);
    if (lines.length) window.WEDDING_NPC_LINES = lines;
  }

  const stations = Array.isArray(window.WEDDING_STATIONS) ? window.WEDDING_STATIONS : [];
  if (Array.isArray(C.stations)) {
    C.stations.forEach(item => {
      const station = isObject(item) && stations.find(s => s.id === item.id);
      if (!station) return;
      ['title', 'subtitle', 'dialogTitle', 'guard'].forEach(key => {
        if (typeof item[key] === 'string' && item[key] && (key !== 'guard' || station.guard)) station[key] = item[key];
      });
    });
  } else if (config.couple && config.couple.groom && config.couple.bride) {
    // Nama panggilan baru ikut ke papan Pelaminan bila label pos belum pernah diatur di dashboard.
    const couple = stations.find(s => s.id === 'couple');
    if (couple) couple.subtitle = couple.dialogTitle = config.couple.bride.shortName + ' & ' + config.couple.groom.shortName;
  }
  if (config.couple && config.couple.groom && config.couple.bride) {
    document.querySelectorAll('[data-couple]').forEach(node => {
      const person = config.couple[node.getAttribute('data-couple')];
      if (person && typeof person.shortName === 'string' && person.shortName) node.textContent = person.shortName;
    });
    document.title = 'A Special Chapter - ' + config.couple.bride.shortName + ' & ' + config.couple.groom.shortName;
  }

  if (C.preview === true) {
    const banner = document.createElement('div');
    banner.className = 'preview-banner';
    banner.setAttribute('role', 'status');
    banner.append('PRATINJAU DRAF · belum terlihat tamu · ');
    const exit = document.createElement('a');
    exit.href = '/api/v1/content/preview/exit';
    exit.textContent = 'Keluar pratinjau';
    banner.append(exit);
    document.body.append(banner);
  }
}());
