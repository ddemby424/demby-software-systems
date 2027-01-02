/* player.js — Pro Music, one shared module for the in-game overlay and /pro/music/.
   Engine: Tone.js 14.8.49 (MIT), bundled locally in vendor/Tone.js.
   Built-in game soundtrack is the default playlist. User tracks are picked with a
   file input and stored only in this browser's IndexedDB (never uploaded).
   Same origin = same IndexedDB, so a track added in the game appears in the app.
   Graph: source -> 10-band EQ -> PRO BASS (low shelf + subharmonic blend) ->
   compressor -> brickwall limiter -> speakers. Songs are never pitch-shifted.
   EQ and bass knobs save per device in localStorage. */
(function (root) {
  'use strict';

  const DB_NAME = 'pro-music';                                 // shared by the game and the standalone app
  const DB_VER = 1;
  const STORE = 'tracks';
  const PREF = 'pro.music.prefs.v1';
  const BANDS = [31, 62, 125, 250, 500, 1000, 2000, 4000, 8000, 16000];
  const PRESETS = {
    Flat:    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    'Pro Bass': [6, 5, 3, 1, 0, 0, -1, 0, 1, 2],
    Gaming:  [4, 3, 1, 0, -1, 0, 2, 3, 3, 2],
    Vocal:   [-2, -1, 0, 1, 3, 4, 3, 1, 0, -1]
  };

  function loadPrefs() {
    const d = { volume: 0.85, eq: PRESETS.Flat.slice(), preset: 'Flat', drive: 0.45, depth: 0.4, punch: 0.5, shuffle: false, repeat: 'all', bassOn: true, order: [] };
    try { return Object.assign(d, JSON.parse(localStorage.getItem(PREF) || '{}')); } catch (e) { return d; }
  }
  function savePrefs(p) { try { localStorage.setItem(PREF, JSON.stringify(p)); } catch (e) {} }

  function openDb() {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VER);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: 'id' });
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
  async function dbAll() {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readonly');
      const q = tx.objectStore(STORE).getAll();
      q.onsuccess = () => resolve(q.result || []);
      q.onerror = () => reject(q.error);
    });
  }
  async function dbPut(row) {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).put(row);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }
  async function dbDel(id) {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  function loadTone(src) {
    if (root.Tone) return Promise.resolve(root.Tone);
    return new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = src; s.async = true;
      s.onload = () => root.Tone ? resolve(root.Tone) : reject(new Error('Tone.js missing'));
      s.onerror = () => reject(new Error('Tone.js failed to load'));
      document.head.appendChild(s);
    });
  }

  function fmt(t) {
    t = Math.max(0, t || 0);
    const m = Math.floor(t / 60), s = Math.floor(t % 60);
    return m + ':' + String(s).padStart(2, '0');
  }

  /* Subharmonic helper: a sine one octave below a slow envelope of the bass band.
     The song itself is never pitch-shifted; this only blends a generated sub under it. */
  function makeSub(Tone) {
    const lp = new Tone.Filter(90, 'lowpass');
    const env = new Tone.Follower(0.08);
    const sub = new Tone.Oscillator(48, 'sine').start();
    const subGain = new Tone.Gain(0);
    lp.connect(env);
    env.connect(subGain.gain);
    sub.connect(subGain);
    return { lp, env, sub, subGain };
  }

  async function createProMusic(opts) {
    opts = opts || {};
    const Tone = await loadTone(opts.toneSrc || 'vendor/Tone.js');
    const prefs = loadPrefs();
    const uiRoot = opts.root || document.body;
    const mode = opts.mode || 'app';                           // 'app' | 'overlay'

    // ---- audio graph ----
    await Tone.start().catch(() => {});
    const player = new Tone.Player({ autostart: false, loop: false, fadeIn: 0.02, fadeOut: 0.04 });
    const eq = BANDS.map((f, i) => {
      const type = i === 0 ? 'lowshelf' : i === BANDS.length - 1 ? 'highshelf' : 'peaking';
      const b = new Tone.Filter({ frequency: f, type, Q: 1.1, gain: prefs.eq[i] || 0 });
      return b;
    });
    const shelf = new Tone.Filter({ frequency: 70, type: 'lowshelf', gain: 4 }); // 40-90 Hz signature shelf
    const sub = makeSub(Tone);
    const comp = new Tone.Compressor({ threshold: -18, ratio: 4, attack: 0.01, release: 0.12 });
    const limit = new Tone.Limiter(-1);                        // brickwall so gaming rigs do not clip
    const master = new Tone.Gain(prefs.volume);
    const analyser = new Tone.Analyser('fft', 64);
    const duck = new Tone.Gain(1);

    player.connect(eq[0]);
    for (let i = 0; i < eq.length - 1; i++) eq[i].connect(eq[i + 1]);
    eq[eq.length - 1].connect(shelf);
    shelf.connect(comp);
    // split a copy into the sub generator and mix it back before the compressor
    shelf.connect(sub.lp);
    sub.subGain.connect(comp);
    comp.connect(limit);
    limit.connect(duck);
    duck.connect(master);
    master.connect(Tone.Destination);
    master.connect(analyser);

    let playlist = [];                                         // { id, title, artist, url, builtin, blob }
    let index = 0, playing = false, seeking = false;
    let objectUrls = [];

    function applyEq() {
      eq.forEach((b, i) => { b.gain.value = prefs.eq[i] || 0; });
    }
    function applyBass() {
      const on = prefs.bassOn !== false;
      shelf.gain.value = on ? 2 + prefs.drive * 10 : 0;        // Drive: shelf boost; off = flat
      sub.subGain.gain.value = on ? prefs.depth * 0.55 : 0;    // Depth: sub blend
      comp.ratio.value = on ? 2 + prefs.punch * 8 : 2;         // Punch: tighter compressor
      comp.threshold.value = on ? -12 - prefs.punch * 12 : -18;
    }
    applyEq(); applyBass();

    async function refreshUserTracks() {
      objectUrls.forEach(u => { try { URL.revokeObjectURL(u); } catch (e) {} });
      objectUrls = [];
      const rows = await dbAll().catch(() => []);
      return rows.map(r => {
        const url = URL.createObjectURL(r.blob);
        objectUrls.push(url);
        return { id: r.id, title: r.title, artist: r.artist || 'Your track', url, builtin: false };
      });
    }

    async function buildPlaylist() {
      const builtin = (opts.tracks || []).map(t => ({
        id: 'b:' + t.id, title: t.title, artist: t.artist, url: t.url, builtin: true
      }));
      const user = await refreshUserTracks();
      playlist = builtin.concat(user);
      if (index >= playlist.length) index = 0;
      renderList();
    }

    async function loadIndex(i, autoplay) {
      if (!playlist.length) return;
      index = (i + playlist.length) % playlist.length;
      const tr = playlist[index];
      try {
        await player.load(tr.url);
      } catch (e) {
        console.warn('Pro Music load', e);
      }
      ui.title.textContent = tr.title;
      ui.artist.textContent = tr.artist || '';
      renderList();
      if (autoplay) play();
    }

    function play() {
      Tone.start().catch(() => {});
      player.start();
      playing = true;
      if (ui.play) ui.play.setAttribute('aria-label', 'Pause');
      if (ui.disc) ui.disc.classList.add('play');
      if (opts.onPlay) opts.onPlay(true);
    }
    function pause() {
      player.stop();
      playing = false;
      if (ui.play) ui.play.setAttribute('aria-label', 'Play');
      if (ui.disc) ui.disc.classList.remove('play');
      if (opts.onPlay) opts.onPlay(false);
    }
    function toggle() { playing ? pause() : play(); }
    function next() {
      if (prefs.shuffle) loadIndex(Math.floor(Math.random() * playlist.length), true);
      else loadIndex(index + 1, true);
    }
    function prev() { loadIndex(index - 1, true); }

    player.onstop = () => {
      if (!playing) return;
      if (player.state === 'stopped' && player.buffer && player.buffer.duration && player.toSeconds() >= player.buffer.duration - 0.08) {
        if (prefs.repeat === 'one') loadIndex(index, true);
        else if (prefs.repeat === 'all' || index < playlist.length - 1) next();
        else pause();
      }
    };

    // ---- UI: sci-fi deck ----
    const ICO = {
      prev: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 5h2v14H6zm3.5 7L18 5v14z"/></svg>',
      play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>',
      next: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M16 5h2v14h-2zM6 5l8.5 7L6 19z"/></svg>'
    };
    const art = opts.art || (mode === 'app' ? '../retroengine/pro/assets/pro_splash.webp' : 'assets/pro_splash.webp');
    const wrap = document.createElement('div');
    wrap.className = 'pm-root pm-' + mode;
    wrap.innerHTML = [
      '<div class="pm-shell">',
      '  <div class="pm-boot" aria-hidden="true"><b>PRO MUSIC</b><span>AUDIO DECK ONLINE</span></div>',
      '  <header class="pm-top">',
      '    <div class="pm-brand"><b>PRO MUSIC</b><small>RETROENGINE AUDIO DECK</small></div>',
      '    <button type="button" class="pm-x" aria-label="Close">×</button>',
      '  </header>',
      '  <div class="pm-stage">',
      '    <div class="pm-discwrap"><canvas class="pm-viz" width="280" height="280" aria-hidden="true"></canvas>',
      '      <div class="pm-disc" style="background-image:url(\'' + art + '\')"></div></div>',
      '    <div>',
      '      <div class="pm-now"><div class="pm-title">—</div><div class="pm-artist"></div></div>',
      '      <div class="pm-seekrow"><span class="pm-t0">0:00</span><input class="pm-seek" type="range" min="0" max="1000" value="0" aria-label="Seek"><span class="pm-t1">0:00</span></div>',
      '      <div class="pm-ctrls">',
      '        <button type="button" data-a="prev" aria-label="Previous">' + ICO.prev + '</button>',
      '        <button type="button" class="pm-play" data-a="play" aria-label="Play">' + ICO.play + '</button>',
      '        <button type="button" data-a="next" aria-label="Next">' + ICO.next + '</button>',
      '        <button type="button" data-a="shuf">SHUF</button>',
      '        <button type="button" data-a="rep">REP</button>',
      '      </div>',
      '      <div class="pm-knobs"></div>',
      '      <button type="button" class="pm-bass-tog" aria-pressed="true">PRO BASS</button>',
      '    </div>',
      '  </div>',
      '  <div class="pm-grid">',
      '    <section class="pm-eq"><h3>10-BAND EQ</h3><div class="pm-presets"></div>',
      '      <div class="pm-eqwrap"><canvas class="pm-curve" width="520" height="120" aria-hidden="true"></canvas><div class="pm-bands"></div></div></section>',
      '    <section class="pm-drawer"><h3>PLAYLIST</h3>',
      '      <label class="pm-drop">Add your tracks — drop files here<input type="file" accept="audio/*" multiple></label>',
      '      <ol class="pm-tracks"></ol></section>',
      '  </div>',
      '  <footer class="pm-ad"><span class="pm-powered">Powered by RetroEngine Pro</span>',
      '    <a class="pm-playgame" href="/pro/">Play RetroEngine Pro</a></footer>',
      '</div>'
    ].join('');
    uiRoot.appendChild(wrap);

    const ui = {
      wrap,
      title: wrap.querySelector('.pm-title'),
      artist: wrap.querySelector('.pm-artist'),
      play: wrap.querySelector('.pm-play'),
      seek: wrap.querySelector('.pm-seek'),
      t0: wrap.querySelector('.pm-t0'),
      t1: wrap.querySelector('.pm-t1'),
      viz: wrap.querySelector('.pm-viz'),
      curve: wrap.querySelector('.pm-curve'),
      tracks: wrap.querySelector('.pm-tracks'),
      disc: wrap.querySelector('.pm-disc'),
      discwrap: wrap.querySelector('.pm-discwrap'),
      bass: wrap.querySelector('.pm-bass-tog'),
      knobs: wrap.querySelector('.pm-knobs')
    };
    ui.bass.classList.toggle('on', prefs.bassOn !== false);
    ui.bass.setAttribute('aria-pressed', prefs.bassOn !== false ? 'true' : 'false');

    function knobSvg(val) {
      const a = -120 + val * 240;                              // degrees
      const rad = a * Math.PI / 180;
      const x = 36 + Math.cos(rad) * 26, y = 36 + Math.sin(rad) * 26;
      return '<svg viewBox="0 0 72 72"><circle cx="36" cy="36" r="26" class="arc"/>' +
        '<path class="val" d="M36 10 A26 26 0 ' + (val > 0.5 ? 1 : 0) + ' 1 ' + x.toFixed(1) + ' ' + y.toFixed(1) + '"/>' +
        '<circle cx="36" cy="36" r="16" fill="#0a1018" stroke="#4fe8ff"/>' +
        '<line x1="36" y1="36" x2="' + x.toFixed(1) + '" y2="' + y.toFixed(1) + '" stroke="#9a6cff" stroke-width="2"/></svg>';
    }
    function mountKnob(key, label) {
      const el = document.createElement('div');
      el.className = 'pm-knob'; el.tabIndex = 0; el.setAttribute('role', 'slider');
      el.setAttribute('aria-label', label); el.dataset.k = key;
      function paint() {
        const v = key === 'volume' ? prefs.volume : prefs[key];
        el.innerHTML = knobSvg(v) + '<b>' + label + '</b><output>' + Math.round(v * 100) + '</output>';
        el.setAttribute('aria-valuenow', String(Math.round(v * 100)));
      }
      function setFrom(dy, start) {
        let v = Math.max(0, Math.min(1, start - dy / 140));
        if (key === 'volume') { prefs.volume = v; master.gain.value = v; }
        else prefs[key] = v;
        applyBass(); savePrefs(prefs); paint();
      }
      let y0 = 0, v0 = 0;
      el.addEventListener('pointerdown', ev => { y0 = ev.clientY; v0 = key === 'volume' ? prefs.volume : prefs[key]; el.setPointerCapture(ev.pointerId); });
      el.addEventListener('pointermove', ev => { if (el.hasPointerCapture(ev.pointerId)) setFrom(ev.clientY - y0, v0); });
      el.addEventListener('keydown', ev => {
        const cur = key === 'volume' ? prefs.volume : prefs[key];
        if (ev.key === 'ArrowUp' || ev.key === 'ArrowRight') setFrom(-8, cur);
        if (ev.key === 'ArrowDown' || ev.key === 'ArrowLeft') setFrom(8, cur);
      });
      paint();
      ui.knobs.appendChild(el);
    }
    mountKnob('drive', 'DRIVE'); mountKnob('depth', 'DEPTH'); mountKnob('punch', 'PUNCH'); mountKnob('volume', 'VOL');

    ui.bass.addEventListener('click', () => {
      prefs.bassOn = !(prefs.bassOn !== false);
      ui.bass.classList.toggle('on', prefs.bassOn);
      ui.bass.setAttribute('aria-pressed', prefs.bassOn ? 'true' : 'false');
      ui.discwrap.classList.toggle('surge', prefs.bassOn);
      applyBass(); savePrefs(prefs);
    });
    if (prefs.bassOn !== false) ui.discwrap.classList.add('surge');

    const presets = wrap.querySelector('.pm-presets');
    Object.keys(PRESETS).forEach(name => {
      const b = document.createElement('button'); b.type = 'button'; b.textContent = name;
      b.className = prefs.preset === name ? 'on' : '';
      b.addEventListener('click', () => {
        prefs.preset = name; prefs.eq = PRESETS[name].slice(); applyEq(); savePrefs(prefs); drawBands(); drawCurve();
        presets.querySelectorAll('button').forEach(x => x.classList.toggle('on', x.textContent === name));
      });
      presets.appendChild(b);
    });
    const bandsEl = wrap.querySelector('.pm-bands');
    function drawBands() {
      bandsEl.innerHTML = '';
      BANDS.forEach((f, i) => {
        const lab = document.createElement('label');
        lab.innerHTML = '<input type="range" min="-12" max="12" step="0.5" value="' + (prefs.eq[i] || 0) + '" aria-label="' + f + ' Hz"><span>' + (f >= 1000 ? (f / 1000) + 'k' : f) + '</span>';
        lab.querySelector('input').addEventListener('input', ev => {
          prefs.eq[i] = +ev.target.value; prefs.preset = 'Custom'; applyEq(); savePrefs(prefs); drawCurve();
        });
        bandsEl.appendChild(lab);
      });
    }
    function drawCurve() {
      const c = ui.curve, x = c.getContext('2d'), w = c.width, h = c.height;
      x.clearRect(0, 0, w, h);
      x.strokeStyle = '#4fe8ff'; x.lineWidth = 2; x.shadowColor = '#4fe8ff'; x.shadowBlur = 8;
      x.beginPath();
      prefs.eq.forEach((g, i) => {
        const px = (i + 0.5) * (w / 10), py = h / 2 - (g / 12) * (h * 0.42);
        if (i === 0) x.moveTo(px, py); else x.lineTo(px, py);
      });
      x.stroke();
    }
    drawBands(); drawCurve();

    wrap.querySelector('.pm-ctrls').addEventListener('click', ev => {
      const a = ev.target.closest('button'); if (!a) return;
      if (a.dataset.a === 'play') toggle();
      if (a.dataset.a === 'next') next();
      if (a.dataset.a === 'prev') prev();
      if (a.dataset.a === 'shuf') { prefs.shuffle = !prefs.shuffle; a.classList.toggle('on', prefs.shuffle); savePrefs(prefs); }
      if (a.dataset.a === 'rep') {
        prefs.repeat = prefs.repeat === 'all' ? 'one' : prefs.repeat === 'one' ? 'off' : 'all';
        a.textContent = 'REP ' + prefs.repeat.toUpperCase(); savePrefs(prefs);
      }
    });
    ui.seek.addEventListener('pointerdown', () => { seeking = true; });
    ui.seek.addEventListener('change', () => {
      const dur = player.buffer ? player.buffer.duration : 0;
      if (dur) player.seek(dur * (+ui.seek.value / 1000));
      seeking = false;
    });

    async function addFiles(files) {
      for (const f of files) {
        const id = 'u:' + Date.now().toString(36) + ':' + Math.random().toString(36).slice(2, 7);
        await dbPut({ id, title: f.name.replace(/\.[^.]+$/, ''), artist: 'Your track', blob: f, added: Date.now() });
      }
      await buildPlaylist();
    }
    const drop = wrap.querySelector('.pm-drop');
    drop.querySelector('input').addEventListener('change', async ev => { await addFiles(Array.from(ev.target.files || [])); ev.target.value = ''; });
    drop.addEventListener('dragover', ev => { ev.preventDefault(); drop.classList.add('hot'); });
    drop.addEventListener('dragleave', () => drop.classList.remove('hot'));
    drop.addEventListener('drop', async ev => { ev.preventDefault(); drop.classList.remove('hot'); await addFiles(Array.from(ev.dataTransfer.files || [])); });

    wrap.querySelector('.pm-x').addEventListener('click', () => api.close());
    if (mode === 'app') wrap.querySelector('.pm-x').style.display = 'none';

    let dragFrom = -1;
    function renderList() {
      ui.tracks.innerHTML = '';
      playlist.forEach((tr, i) => {
        const li = document.createElement('li');
        li.className = i === index ? 'on' : '';
        li.draggable = true;
        li.innerHTML = '<button type="button" class="pm-pick"></button>' + (tr.builtin ? '' : '<button type="button" class="pm-del" aria-label="Remove">×</button>');
        li.querySelector('.pm-pick').textContent = tr.title + ' — ' + (tr.artist || '');
        li.querySelector('.pm-pick').addEventListener('click', () => loadIndex(i, true));
        const del = li.querySelector('.pm-del');
        if (del) del.addEventListener('click', async () => { await dbDel(tr.id); await buildPlaylist(); });
        li.addEventListener('dragstart', () => { dragFrom = i; li.classList.add('drag'); });
        li.addEventListener('dragend', () => li.classList.remove('drag'));
        li.addEventListener('dragover', ev => ev.preventDefault());
        li.addEventListener('drop', ev => {
          ev.preventDefault();
          if (dragFrom < 0 || dragFrom === i) return;
          const item = playlist.splice(dragFrom, 1)[0];
          playlist.splice(i, 0, item);
          if (index === dragFrom) index = i;
          renderList();
        });
        ui.tracks.appendChild(li);
      });
    }

    const vctx = ui.viz.getContext('2d');
    let raf = 0, vizOn = true, idleT = 0;
    function frame() {
      raf = requestAnimationFrame(frame);
      if (!vizOn) return;                                      // overlay closed: skip draw
      idleT += 0.04;
      const w = ui.viz.width, h = ui.viz.height, cx = w / 2, cy = h / 2;
      vctx.clearRect(0, 0, w, h);
      const bins = analyser.getValue();
      const n = bins.length;
      let bass = 0;
      for (let i = 0; i < 8; i++) bass += Math.max(0, (bins[i] + 90) / 90);
      bass /= 8;
      const pulse = playing ? bass : 0.18 + Math.sin(idleT) * 0.06; // idle still breathes
      ui.discwrap.style.filter = 'drop-shadow(0 0 ' + (10 + pulse * 22) + 'px rgba(79,232,255,' + (0.35 + pulse * 0.5) + '))';
      for (let i = 0; i < n; i++) {
        const v = playing ? Math.max(0.08, (bins[i] + 90) / 90) : 0.12 + Math.sin(idleT + i * 0.3) * 0.05;
        const ang = (i / n) * Math.PI * 2 - Math.PI / 2;
        const r0 = 78, r1 = 78 + v * 48;
        vctx.strokeStyle = i < n * 0.25 ? '#4fe8ff' : i < n * 0.6 ? '#9a6cff' : '#ff4ad6';
        vctx.lineWidth = 3;
        vctx.beginPath();
        vctx.moveTo(cx + Math.cos(ang) * r0, cy + Math.sin(ang) * r0);
        vctx.lineTo(cx + Math.cos(ang) * r1, cy + Math.sin(ang) * r1);
        vctx.stroke();
      }
      if (!seeking && player.buffer) {
        const dur = player.buffer.duration || 0;
        const t = Math.min(dur, player.toSeconds ? player.toSeconds() : 0);
        ui.seek.value = dur ? String(Math.round(1000 * t / dur)) : '0';
        ui.t0.textContent = fmt(t); ui.t1.textContent = fmt(dur);
      }
    }
    frame();

    await buildPlaylist();
    if (playlist.length) await loadIndex(0, false);

    const api = {
      open() { vizOn = true; wrap.classList.add('on'); wrap.style.display = 'flex'; Tone.start().catch(() => {}); },
      close() { vizOn = false; wrap.classList.remove('on'); if (mode === 'overlay') wrap.style.display = 'none'; if (opts.onClose) opts.onClose(); },
      duck(amount) { duck.gain.rampTo(Math.max(0.15, 1 - (amount || 0.45)), 0.05); setTimeout(() => duck.gain.rampTo(1, 0.2), 160); },
      play, pause, toggle, next, prev,
      get playing() { return playing; },
      refresh: buildPlaylist,
      destroy() { vizOn = false; cancelAnimationFrame(raf); pause(); wrap.remove(); }
    };
    if (mode === 'overlay') { wrap.style.display = 'none'; vizOn = false; }
    else wrap.classList.add('on');
    root.PRO_MUSIC = api;
    return api;
  }

  root.createProMusic = createProMusic;
})(typeof window !== 'undefined' ? window : globalThis);
