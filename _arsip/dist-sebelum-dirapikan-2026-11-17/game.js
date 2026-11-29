(function () {
  'use strict';

  const WORLD_WIDTH = 4200;
  const PLAYER_SPEED = 230;
  const INTERACTION_DISTANCE = 190;
  const STATIONS = [
    { id: 'rsvp', x: 350, title: 'Buku Tamu', subtitle: 'Konfirmasi hadir' },
    { id: 'gallery', x: 1000, title: 'Galeri', subtitle: 'Cerita dalam gambar' },
    { id: 'event', x: 1650, title: 'Acara', subtitle: 'Hari bahagia' },
    { id: 'gift', x: 2300, title: 'Hadiah', subtitle: 'Tanda kasih' },
    { id: 'wishes', x: 2950, title: 'Ucapan', subtitle: 'Doa untuk berdua' },
    { id: 'couple', x: 3600, title: 'Pengantin', subtitle: 'Rifqi & Nadzhifah' }
  ];
  const visited = new Set();
  const heldKeys = new Set();
  const heldPointers = new Map();
  const sprites = {};
  const state = {
    mounted: false, active: false, playerX: 120, cameraX: 0, facing: 1,
    moving: false, walkTime: 0, avatar: 'male', name: 'Tamu',
    nearId: undefined, lastTime: null, lastPlayerFrame: -1, npcTime: 0,
    lastNpcFrame: -1, pendingStation: null
  };
  const elements = {};
  let npcImage;
  let npcMode = '';

  function svg(content, extra) {
    return '<svg viewBox="0 0 420 300" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false" ' + (extra || '') + '><g stroke="#79604b" stroke-width="4" stroke-linecap="round" stroke-linejoin="round">' + content + '</g></svg>';
  }

  function stationArt(id) {
    if (id === 'rsvp') return svg(
      '<ellipse cx="210" cy="274" rx="139" ry="13" fill="#bda17c" opacity=".22" stroke="none"/>' +
      '<path d="M105 102v171m210-171v171" stroke="#98714d" stroke-width="14"/>' +
      '<path d="M72 100 110 45h200l38 55Z" fill="#d8a78b"/>' +
      '<path d="M74 101h272v15q-17 20-34 0-17 20-34 0-17 20-34 0-17 20-34 0-17 20-34 0-17 20-34 0-17 20-34 0-17 20-34 0Z" fill="#edc8a4"/>' +
      '<rect x="108" y="133" width="204" height="114" rx="13" fill="#fff4d9"/>' +
      '<path d="m111 139 99 72 99-72M112 240l71-60m125 60-71-60" fill="none"/>' +
      '<path d="M210 181c-19-21-43 5-24 23l24 21 24-21c19-18-5-44-24-23Z" fill="#c48070" stroke-width="3"/>' +
      '<path d="M94 138q-24 49 5 91m-8-74q-28-13-23 10 9 16 24 9m-1 19q-24-10-20 10 9 13 23 6" fill="#9bae8a" stroke-width="3"/>' +
      '<path d="M325 134q22 42 3 85m4-65q24-15 23 6-7 16-23 12m0 19q24-12 22 9-7 14-23 8" fill="#9bae8a" stroke-width="3"/>'
    );
    if (id === 'gallery') return svg(
      '<ellipse cx="210" cy="276" rx="161" ry="12" fill="#bda17c" opacity=".22" stroke="none"/>' +
      '<path d="M89 218v63m242-63v63" stroke="#94704d" stroke-width="16"/>' +
      '<rect x="54" y="39" width="312" height="213" rx="12" fill="#b68a59"/>' +
      '<rect x="67" y="52" width="286" height="187" rx="5" fill="#d6bf95"/>' +
      '<path d="m83 72 252 3" stroke="#9b7652" stroke-width="2"/>' +
      '<g transform="rotate(-7 138 139)"><rect x="88" y="85" width="103" height="127" rx="2" fill="#fff9e9" stroke-width="2"/><rect x="97" y="96" width="85" height="83" fill="#becbb0" stroke="none"/><circle cx="163" cy="113" r="10" fill="#efcf88" stroke="none"/><path d="m97 162 25-28 22 19 17-13 21 22v17H97Z" fill="#92a585" stroke="none"/><path d="M127 192h25" stroke="#c5b99f" stroke-width="3"/><rect x="131" y="72" width="13" height="25" rx="3" fill="#e1b982" stroke-width="2"/></g>' +
      '<g transform="rotate(6 271 146)"><rect x="218" y="91" width="103" height="127" rx="2" fill="#fff9e9" stroke-width="2"/><rect x="227" y="102" width="85" height="83" fill="#e4c3ad" stroke="none"/><path d="M237 173v-26q0-17 17-17t17 17v26m-11 0v-20q0-17 17-17t17 17v20" fill="#c1a28c" stroke="none"/><circle cx="254" cy="127" r="12" fill="#c1a28c" stroke="none"/><circle cx="277" cy="133" r="11" fill="#ad8e78" stroke="none"/><path d="M257 198h25" stroke="#c5b99f" stroke-width="3"/><rect x="264" y="78" width="13" height="25" rx="3" fill="#c68774" stroke-width="2"/></g>' +
      '<path d="M64 43 210 12l146 31" fill="none" stroke="#c99c66" stroke-width="5"/>' +
      '<path d="M86 39v18l17-17m23-9v19l17-19m24-9v20l17-20m55 0v20l17-20m24 9v19l17-19m23 9v18l17-17" fill="#c38a77" stroke="none"/>'
    );
    if (id === 'event') return svg(
      '<ellipse cx="210" cy="276" rx="128" ry="13" fill="#bda17c" opacity=".22" stroke="none"/>' +
      '<path d="M112 272V104a98 98 0 0 1 196 0v168" fill="#b5bd9b" stroke-width="5"/>' +
      '<path d="M129 272V107a81 81 0 0 1 162 0v165" fill="#f4e7cc"/>' +
      '<circle cx="210" cy="91" r="39" fill="#fff9e9"/>' +
      '<path d="M210 65v27l18 11" fill="none" stroke-width="5"/><circle cx="210" cy="92" r="4" fill="#79604b" stroke="none"/>' +
      '<path d="M175 154h98v92H160v-77q0-15 15-15Z" fill="#fffaf0" stroke-width="3"/>' +
      '<path d="M161 168h-9q-18-14 0-24h19m102 102h-94q-17-10 0-21h94" fill="#e6d1a5" stroke-width="3"/>' +
      '<path d="M180 177h70m-70 19h56m-56 18h62" stroke="#c1aa86" stroke-width="4"/>' +
      '<path d="M108 264h204" stroke="#98724d" stroke-width="8"/>' +
      '<circle cx="120" cy="108" r="13" fill="#d6ad91" stroke-width="2"/><circle cx="306" cy="108" r="13" fill="#d6ad91" stroke-width="2"/>'
    );
    if (id === 'gift') return svg(
      '<ellipse cx="210" cy="277" rx="150" ry="12" fill="#bda17c" opacity=".22" stroke="none"/>' +
      '<path d="M94 207v67m232-67v67" stroke="#98724d" stroke-width="13"/>' +
      '<path d="M75 189h270v24H75Z" fill="#b99165"/>' +
      '<path d="M84 212h252l-8 44H92Z" fill="#ead7b7" stroke-width="3"/>' +
      '<path d="M105 117h103v72H105Z" fill="#d6a58b"/><rect x="99" y="107" width="115" height="23" rx="4" fill="#e7bfa4"/><path d="M149 108v80" stroke="#f5dfb3" stroke-width="12"/>' +
      '<path d="M156 107q-46-1-34-22 13-17 34 22 20-41 33-22 11 22-33 22Z" fill="#f1dcae" stroke-width="3"/>' +
      '<path d="M226 98h86v91h-86Z" fill="#a5b598"/><rect x="220" y="88" width="98" height="23" rx="4" fill="#bdc8a8"/><path d="M268 89v99" stroke="#f5dfb3" stroke-width="11"/>' +
      '<path d="M269 88q-40 1-30-19 12-17 30 19 18-38 30-19 9 20-30 19Z" fill="#f1dcae" stroke-width="3"/>' +
      '<path d="m177 157 48-9 8 41-48 9Z" fill="#fff9e9" stroke-width="2"/><path d="m179 158 28 15 19-24" fill="none" stroke-width="2"/>'
    );
    if (id === 'wishes') return svg(
      '<ellipse cx="210" cy="276" rx="138" ry="12" fill="#bda17c" opacity=".22" stroke="none"/>' +
      '<path d="M200 163v104h25V143m-13 72-52-58m52 38 53-49" fill="#a88561" stroke-width="5"/>' +
      '<path d="M106 137q-35-43 14-65-1-49 59-40 30-45 71-3 60-13 66 38 55 22 20 63 5 49-56 42-32 32-62 5-52 30-69-8-53 10-43-32Z" fill="#b7c4a4"/>' +
      '<path d="M113 111q47 20 90 2t96-1" fill="none" stroke="#879975" stroke-width="3"/>' +
      '<path d="M129 115v28m55-26v50m64-52v31m51-31v53" stroke="#9e8868" stroke-width="2"/>' +
      '<rect x="113" y="140" width="33" height="42" rx="3" fill="#f5ddb0" stroke-width="2" transform="rotate(-9 129 160)"/><rect x="168" y="164" width="33" height="42" rx="3" fill="#e8b6a5" stroke-width="2" transform="rotate(7 184 184)"/><rect x="232" y="143" width="33" height="42" rx="3" fill="#fff3d8" stroke-width="2" transform="rotate(8 248 163)"/><rect x="283" y="165" width="33" height="42" rx="3" fill="#e2c99b" stroke-width="2" transform="rotate(-8 299 185)"/>' +
      '<path d="M118 154h18m-17 10h12m55 14 5 6 8-10m46-17h17m-16 9h11m43 14h16m-17 9h12" stroke="#b4916d" stroke-width="2"/>' +
      '<path d="M183 263h59l-5 18h-49Z" fill="#c68e73" stroke-width="3"/>'
    );
    return svg('<path d="M120 246q90-64 180 0" fill="none" stroke="#a8b795" stroke-width="8"/><path d="M210 213c-16-19-38 4-21 20l21 18 21-18c17-16-5-39-21-20Z" fill="#d19a85" stroke-width="3"/>');
  }

  function treeArt(index) {
    const palettes = ['#b7c3a2', '#c3cbaa', '#a9b89a'];
    return '<svg viewBox="0 0 170 220" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><path d="M78 107h17v109H78Z" fill="#ad8d69" stroke="#8f765b" stroke-width="3"/><path d="m85 149-27-26m30 10 25-26" fill="none" stroke="#8f765b" stroke-width="4" stroke-linecap="round"/><path d="M35 119C-2 102 4 56 37 51 31 13 78-7 99 20c34-20 72 10 61 42 32 25 8 73-26 66-28 23-70 22-99-9Z" fill="' + palettes[index % palettes.length] + '" stroke="#8a9c79" stroke-width="3"/><path d="M35 74q21-20 41-8m21-19q20-9 34 8" fill="none" stroke="#dce2c9" stroke-width="5" stroke-linecap="round" opacity=".65"/></svg>';
  }

  function flowerArt(index) {
    return '<svg viewBox="0 0 76 85" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><path d="M37 53V20m0 27-15-12m15 5 16-12" fill="none" stroke="#879b75" stroke-width="4" stroke-linecap="round"/><ellipse cx="20" cy="34" rx="10" ry="5" fill="#aebd91" transform="rotate(25 20 34)"/><ellipse cx="53" cy="27" rx="10" ry="5" fill="#aebd91" transform="rotate(-25 53 27)"/><g fill="' + (index % 2 ? '#e6beaa' : '#e9d6a1') + '" stroke="#b99776" stroke-width="1.5"><circle cx="37" cy="10" r="8"/><circle cx="28" cy="18" r="8"/><circle cx="46" cy="18" r="8"/><circle cx="32" cy="28" r="8"/><circle cx="43" cy="28" r="8"/></g><circle cx="37" cy="20" r="6" fill="#c9a269"/><path d="M18 53h39l-5 28H24Z" fill="#c89578" stroke="#8d7055" stroke-width="3"/><rect x="15" y="49" width="45" height="10" rx="3" fill="#d5ab8b" stroke="#8d7055" stroke-width="3"/></svg>';
  }

  function buildWorld() {
    const treePositions = [10, 205, 590, 775, 1200, 1400, 1855, 2060, 2505, 2725, 3185, 3895, 4110];
    const flowerPositions = [75, 610, 1190, 1450, 1870, 2520, 2735, 3170, 3910, 4080];
    const trees = treePositions.map((x, index) => '<div class="garden-tree" style="left:' + x + 'px;--tree-size:' + (index % 3 === 0 ? 190 : index % 3 === 1 ? 156 : 210) + 'px">' + treeArt(index) + '</div>').join('');
    const flowers = flowerPositions.map((x, index) => '<div class="garden-flower" style="left:' + x + 'px">' + flowerArt(index) + '</div>').join('');
    const sprigs = Array.from({ length: 43 }, (_, index) => '<i class="garden-sprig" style="left:' + (44 + index * 98) + 'px;bottom:' + (index % 2 ? 39 : 160) + 'px"></i>').join('');
    const stationMarkup = STATIONS.map(station => '<button type="button" class="world-station station-' + station.id + '" data-station="' + station.id + '" style="left:' + station.x + 'px" aria-label="Buka ' + station.title + '"><span class="station-art">' + stationArt(station.id) + '</span><span class="station-label"><span class="station-label-title">' + station.title + '</span><span class="station-label-subtitle">' + station.subtitle + '</span><span class="station-visited-mark" aria-hidden="true">✓</span></span></button>').join('');
    elements.world.innerHTML = '<div class="garden-backdrop" aria-hidden="true"><div class="garden-hill hill-one"></div><div class="garden-hill hill-two"></div><div class="garden-cloud cloud-one"></div><div class="garden-cloud cloud-two"></div><div class="garden-cloud cloud-three"></div></div><div class="garden-trees" aria-hidden="true">' + trees + '</div><div class="garden-ground" aria-hidden="true"></div><div class="garden-path" aria-hidden="true"></div><div class="garden-sprigs" aria-hidden="true">' + sprigs + '</div><div class="garden-flowers" aria-hidden="true">' + flowers + '</div><div class="couple-scene"><canvas id="couple-canvas" width="768" height="512" role="img" aria-label="Rifqi dan Nadzhifah duduk di pelaminan"></canvas></div><div class="world-stations">' + stationMarkup + '</div><div class="game-player"><span class="game-player-name"></span><canvas id="guest-canvas" width="384" height="512" role="img" aria-label="Avatar tamu"></canvas><span class="game-player-shadow" aria-hidden="true"></span></div>';
    elements.player = elements.world.querySelector('.game-player');
    elements.playerName = elements.world.querySelector('.game-player-name');
    elements.playerCanvas = document.getElementById('guest-canvas');
    elements.playerContext = elements.playerCanvas.getContext('2d');
    elements.npcCanvas = document.getElementById('couple-canvas');
    elements.npcContext = elements.npcCanvas.getContext('2d');
    elements.stationButtons = Array.from(elements.world.querySelectorAll('[data-station]'));
    elements.stationButtons.forEach(button => {
      button.addEventListener('focus', () => {
        if (state.mounted && !dialogOpen()) focusStation(button.dataset.station);
        window.requestAnimationFrame(() => { elements.viewport.scrollLeft = 0; });
      });
      button.addEventListener('click', () => {
        const id = button.dataset.station;
        focusStation(id);
        openStation(id);
      });
      if (visited.has(button.dataset.station)) flagVisited(button.dataset.station);
    });
  }

  function loadSprite(avatar) {
    if (sprites[avatar]) return;
    const provided = (window.WEDDING_ANIMATION_DATA || {})[avatar] || {};
    const sprite = {
      image: new Image(), ready: false,
      metadata: Object.assign({ image: 'assets/guest-' + avatar + '-walk.png', frameWidth: 384, frameHeight: 512, columns: 4, frameCount: 8, fps: 8, frames: [] }, provided)
    };
    if (!Array.isArray(sprite.metadata.frames)) sprite.metadata.frames = [];
    let source = sprite.metadata.image;
    if (!/^(?:[a-z]+:|\/|assets\/)/i.test(source)) source = 'assets/' + source;
    sprite.image.onload = () => { sprite.ready = true; state.lastPlayerFrame = -1; };
    sprite.image.onerror = () => { elements.player.classList.add('sprite-unavailable'); };
    sprite.image.src = source;
    sprites[avatar] = sprite;
  }

  function loadCouple() {
    const idle = new Image();
    idle.onload = () => {
      if (idle.naturalWidth < 1536 || idle.naturalHeight < 1024) return loadCoupleFallback();
      npcImage = idle;
      npcMode = 'idle';
      state.lastNpcFrame = -1;
    };
    idle.onerror = loadCoupleFallback;
    idle.src = 'assets/couple-idle.png';
  }

  function loadCoupleFallback() {
    const fallback = new Image();
    fallback.onload = () => { npcImage = fallback; npcMode = 'still'; state.lastNpcFrame = -1; };
    fallback.src = 'assets/pelaminan.png';
  }

  function drawPlayer() {
    const sprite = sprites[state.avatar];
    if (!sprite || !sprite.ready) return;
    const metadata = sprite.metadata;
    const frame = state.moving ? Math.floor(state.walkTime * (metadata.fps || 8)) % metadata.frameCount : 2;
    if (frame === state.lastPlayerFrame) return;
    state.lastPlayerFrame = frame;
    const offsets = metadata.frames[frame] || {};
    const offsetX = Number.isFinite(offsets.offsetX) ? offsets.offsetX : 0;
    const offsetY = Number.isFinite(offsets.offsetY) ? offsets.offsetY : 0;
    const context = elements.playerContext;
    context.clearRect(0, 0, 384, 512);
    context.drawImage(sprite.image, (frame % metadata.columns) * metadata.frameWidth, Math.floor(frame / metadata.columns) * metadata.frameHeight, metadata.frameWidth, metadata.frameHeight, offsetX, offsetY, metadata.frameWidth, metadata.frameHeight);
  }

  function drawCouple() {
    if (!npcImage) return;
    let frame = 0;
    if (npcMode === 'idle') {
      const cycle = (state.npcTime * 1000) % 4540;
      frame = cycle < 2200 ? 0 : cycle < 2320 ? 1 : cycle < 2440 ? 2 : 3;
    }
    if (frame === state.lastNpcFrame) return;
    state.lastNpcFrame = frame;
    const context = elements.npcContext;
    context.clearRect(0, 0, 768, 512);
    if (npcMode === 'idle') context.drawImage(npcImage, (frame % 2) * 768, Math.floor(frame / 2) * 512, 768, 512, 0, 0, 768, 512);
    else context.drawImage(npcImage, 0, 0, 768, 512);
  }

  function clamp(value, min, max) { return Math.max(min, Math.min(max, value)); }

  function isInput(target) {
    return target && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName));
  }

  function dialogOpen() {
    return Array.from(document.querySelectorAll('dialog[open], [role="dialog"][aria-modal="true"]')).some(dialog => !dialog.hidden && dialog.getAttribute('aria-hidden') !== 'true' && dialog.getClientRects().length > 0);
  }

  function clearMovement() {
    heldKeys.clear();
    heldPointers.clear();
    state.moving = false;
    if (elements.left) elements.left.classList.remove('is-held');
    if (elements.right) elements.right.classList.remove('is-held');
  }

  function movementAxis() {
    if (dialogOpen() || isInput(document.activeElement)) { clearMovement(); return 0; }
    let axis = 0;
    if (heldKeys.has('arrowleft') || heldKeys.has('a')) axis -= 1;
    if (heldKeys.has('arrowright') || heldKeys.has('d')) axis += 1;
    heldPointers.forEach(direction => { axis += direction; });
    return Math.sign(axis);
  }

  function nearestStation() {
    let nearest = null;
    let distance = INTERACTION_DISTANCE;
    for (const station of STATIONS) {
      const currentDistance = Math.abs(station.x - state.playerX);
      if (currentDistance <= distance) { distance = currentDistance; nearest = station; }
    }
    return nearest;
  }

  function updateLocation() {
    const nearest = nearestStation();
    const id = nearest ? nearest.id : null;
    if (state.nearId === id) return;
    state.nearId = id;
    elements.stationButtons.forEach(button => button.classList.toggle('is-near', button.dataset.station === id));
    const label = nearest ? nearest.title : 'Jalan taman';
    if (elements.location) elements.location.textContent = label;
    if (elements.interact) {
      elements.interact.disabled = !nearest;
      elements.interact.textContent = nearest ? 'Buka ' + nearest.title : 'Dekati sebuah tempat';
      elements.interact.setAttribute('aria-label', nearest ? 'Buka ' + nearest.title : 'Dekati sebuah tempat untuk berinteraksi');
    }
    document.dispatchEvent(new CustomEvent('location-change', { detail: { id, label } }));
  }

  function openStation(id) {
    if (!state.active || dialogOpen()) return;
    clearMovement();
    state.lastPlayerFrame = -1;
    drawPlayer();
    document.dispatchEvent(new CustomEvent('open-station', { detail: { id } }));
  }

  function focusStation(id) {
    const station = STATIONS.find(item => item.id === id);
    if (!station) return false;
    if (!state.mounted) { state.pendingStation = id; return true; }
    clearMovement();
    state.playerX = clamp(station.x - 105, 65, WORLD_WIDTH - 65);
    state.facing = 1;
    state.lastPlayerFrame = -1;
    const width = elements.viewport.clientWidth;
    state.cameraX = clamp(state.playerX - width * .42, 0, Math.max(0, WORLD_WIDTH - width));
    positionWorld();
    updateLocation();
    drawPlayer();
    return true;
  }

  function flagVisited(id) {
    visited.add(id);
    if (!elements.stationButtons) return;
    const button = elements.stationButtons.find(item => item.dataset.station === id);
    const station = STATIONS.find(item => item.id === id);
    if (button && station) {
      button.classList.add('is-visited');
      button.setAttribute('aria-label', 'Buka ' + station.title + ', sudah dikunjungi');
    }
  }

  function bindMoveButton(button, direction) {
    if (!button) return;
    button.addEventListener('pointerdown', event => {
      if (!state.active || dialogOpen()) return;
      event.preventDefault();
      heldPointers.set(event.pointerId, direction);
      button.classList.add('is-held');
      try { button.setPointerCapture(event.pointerId); } catch (_) {}
    });
    const stop = event => {
      heldPointers.delete(event.pointerId);
      if (!Array.from(heldPointers.values()).includes(direction)) button.classList.remove('is-held');
    };
    button.addEventListener('pointerup', stop);
    button.addEventListener('pointercancel', stop);
    button.addEventListener('lostpointercapture', stop);
  }

  function positionWorld() {
    elements.player.style.transform = 'translate3d(' + (state.playerX - 70) + 'px,0,0)';
    elements.player.classList.toggle('is-facing-left', state.facing < 0);
    elements.player.classList.toggle('is-walking', state.moving);
    elements.world.style.transform = 'translate3d(' + (-state.cameraX) + 'px,0,0)';
  }

  function loop(time) {
    if (!state.active) return;
    const delta = state.lastTime === null ? 0 : Math.min((time - state.lastTime) / 1000, .04);
    state.lastTime = time;
    const axis = movementAxis();
    const before = state.playerX;
    if (axis) {
      state.facing = axis;
      state.playerX = clamp(state.playerX + axis * PLAYER_SPEED * delta, 65, WORLD_WIDTH - 65);
    }
    state.moving = state.playerX !== before;
    if (state.moving) state.walkTime += delta;
    else state.walkTime = 0;
    state.npcTime += delta;
    const width = elements.viewport.clientWidth;
    const target = clamp(state.playerX - width * .42, 0, Math.max(0, WORLD_WIDTH - width));
    state.cameraX += (target - state.cameraX) * (1 - Math.exp(-delta * 8));
    positionWorld();
    updateLocation();
    drawPlayer();
    drawCouple();
    window.requestAnimationFrame(loop);
  }

  function init(options) {
    options = options || {};
    state.name = String(options.name || 'Tamu').trim().slice(0, 48) || 'Tamu';
    state.avatar = options.avatar === 'female' ? 'female' : 'male';
    if (!state.mounted) {
      elements.root = document.getElementById('game-root');
      elements.viewport = document.getElementById('game-viewport');
      elements.world = document.getElementById('world');
      elements.left = document.getElementById('move-left');
      elements.right = document.getElementById('move-right');
      elements.interact = document.getElementById('interact-button');
      elements.location = document.getElementById('location-label');
      if (!elements.root || !elements.viewport || !elements.world) return false;
      elements.viewport.tabIndex = 0;
      elements.viewport.setAttribute('aria-label', 'Taman undangan. Gunakan panah kiri dan kanan atau A dan D untuk berjalan. Tekan E untuk membuka tempat terdekat.');
      buildWorld();
      state.mounted = true;
      bindMoveButton(elements.left, -1);
      bindMoveButton(elements.right, 1);
      if (elements.interact) elements.interact.addEventListener('click', () => {
        const nearest = nearestStation();
        if (nearest) openStation(nearest.id);
      });
      loadCouple();
    }
    elements.root.hidden = false;
    elements.root.classList.add('is-playing');
    elements.playerName.textContent = state.name;
    elements.playerCanvas.setAttribute('aria-label', 'Avatar tamu ' + state.name);
    elements.player.classList.remove('sprite-unavailable');
    loadSprite(state.avatar);
    state.lastPlayerFrame = -1;
    state.nearId = undefined;
    if (!state.active) {
      state.active = true;
      state.lastTime = null;
      window.requestAnimationFrame(loop);
    }
    if (state.pendingStation) {
      focusStation(state.pendingStation);
      state.pendingStation = null;
    }
    positionWorld();
    updateLocation();
    elements.viewport.focus({ preventScroll: true });
    return true;
  }

  document.addEventListener('keydown', event => {
    if (!state.active || dialogOpen() || isInput(event.target)) return;
    const key = event.key.toLowerCase();
    if (['arrowleft', 'arrowright', 'a', 'd'].includes(key)) {
      event.preventDefault();
      heldKeys.add(key);
    } else if (['e', 'enter', ' '].includes(key) && !event.repeat) {
      if (event.target.closest && event.target.closest('button, a, summary')) return;
      const nearest = nearestStation();
      if (nearest) { event.preventDefault(); openStation(nearest.id); }
    }
  });
  document.addEventListener('keyup', event => heldKeys.delete(event.key.toLowerCase()));
  document.addEventListener('pointerup', event => heldPointers.delete(event.pointerId));
  document.addEventListener('pointercancel', event => heldPointers.delete(event.pointerId));
  document.addEventListener('station-visited', event => { if (event.detail && event.detail.id) flagVisited(event.detail.id); });
  window.addEventListener('blur', clearMovement);
  document.addEventListener('visibilitychange', () => { if (document.hidden) { clearMovement(); state.lastTime = null; } });
  window.addEventListener('resize', () => {
    if (!state.mounted) return;
    state.cameraX = clamp(state.cameraX, 0, Math.max(0, WORLD_WIDTH - elements.viewport.clientWidth));
    positionWorld();
  });

  window.WeddingGame = { init, focusStation };
})();
