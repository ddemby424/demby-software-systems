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
    const d = { volume: 0.85, eq: PRESETS.Flat.slice(), preset: 'Flat', drive: 0.45, depth: 0.4, punch: 0.5, shuffle: false, repeat: 'all' };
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
      shelf.gain.value = 2 + prefs.drive * 10;                 // Drive: shelf boost
      sub.subGain.gain.value = prefs.depth * 0.55;             // Depth: sub blend (Follower still scales it)
      comp.ratio.value = 2 + prefs.punch * 8;                  // Punch: tighter compressor
      comp.threshold.value = -12 - prefs.punch * 12;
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
      ui.play.textContent = '❚❚';
      if (opts.onPlay) opts.onPlay(true);
    }
    function pause() {
      player.stop();
      playing = false;
      ui.play.textContent = '▶';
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

    // ---- UI ----
    const wrap = document.createElement('div');
    wrap.className = 'pm-root pm-' + mode;
    wrap.innerHTML = [
      '<div class="pm-shell">',
      '  <header class="pm-top">',
      '    <div class="pm-brand"><b>PRO MUSIC</b><small>RetroEngine audio deck</small></div>',
      '    <canvas class="pm-viz" width="640" height="120" aria-hidden="true"></canvas>',
      '    <button type="button" class="pm-x" aria-label="Close">×</button>',
      '  </header>',
      '  <div class="pm-now"><div class="pm-title">—</div><div class="pm-artist"></div></div>',
      '  <div class="pm-seekrow"><span class="pm-t0">0:00</span><input class="pm-seek" type="range" min="0" max="1000" value="0"><span class="pm-t1">0:00</span></div>',
      '  <div class="pm-ctrls">',
      '    <button type="button" data-a="prev">⏮</button>',
      '    <button type="button" class="pm-play" data-a="play">▶</button>',
      '    <button type="button" data-a="next">⏭</button>',
      '    <button type="button" data-a="shuf">SHUF</button>',
      '    <button type="button" data-a="rep">REP</button>',
      '    <label class="pm-vol">VOL <input class="pm-volume" type="range" min="0" max="1" step="0.01"></label>',
      '  </div>',
      '  <div class="pm-grid">',
      '    <section class="pm-eq"><h3>10-BAND EQ</h3><div class="pm-presets"></div><div class="pm-bands"></div></section>',
      '    <section class="pm-bass"><h3>PRO BASS</h3>',
      '      <label>DRIVE <input data-k="drive" type="range" min="0" max="1" step="0.01"></label>',
      '      <label>DEPTH <input data-k="depth" type="range" min="0" max="1" step="0.01"></label>',
      '      <label>PUNCH <input data-k="punch" type="range" min="0" max="1" step="0.01"></label>',
      '    </section>',
      '    <section class="pm-list"><h3>PLAYLIST</h3>',
      '      <div class="pm-add"><label class="pm-file">Add your tracks<input type="file" accept="audio/*" multiple></label></div>',
      '      <ol class="pm-tracks"></ol>',
      '    </section>',
      '  </div>',
      '  <footer class="pm-foot"><span class="pm-powered">Powered by RetroEngine Pro</span>',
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
      tracks: wrap.querySelector('.pm-tracks'),
      vol: wrap.querySelector('.pm-volume')
    };
    ui.vol.value = prefs.volume;
    wrap.querySelector('[data-k=drive]').value = prefs.drive;
    wrap.querySelector('[data-k=depth]').value = prefs.depth;
    wrap.querySelector('[data-k=punch]').value = prefs.punch;

    const presets = wrap.querySelector('.pm-presets');
    Object.keys(PRESETS).forEach(name => {
      const b = document.createElement('button'); b.type = 'button'; b.textContent = name;
      b.className = prefs.preset === name ? 'on' : '';
      b.addEventListener('click', () => {
        prefs.preset = name; prefs.eq = PRESETS[name].slice(); applyEq(); savePrefs(prefs); drawBands();
        presets.querySelectorAll('button').forEach(x => x.classList.toggle('on', x.textContent === name));
      });
      presets.appendChild(b);
    });
    const bandsEl = wrap.querySelector('.pm-bands');
    function drawBands() {
      bandsEl.innerHTML = '';
      BANDS.forEach((f, i) => {
        const lab = document.createElement('label');
        lab.innerHTML = '<input type="range" min="-12" max="12" step="0.5" value="' + (prefs.eq[i] || 0) + '"><span>' + (f >= 1000 ? (f / 1000) + 'k' : f) + '</span>';
        lab.querySelector('input').addEventListener('input', ev => {
          prefs.eq[i] = +ev.target.value; prefs.preset = 'Custom'; applyEq(); savePrefs(prefs);
        });
        bandsEl.appendChild(lab);
      });
    }
    drawBands();

    wrap.querySelectorAll('.pm-bass input').forEach(inp => {
      inp.addEventListener('input', () => {
        prefs[inp.dataset.k] = +inp.value; applyBass(); savePrefs(prefs);
      });
    });
    ui.vol.addEventListener('input', () => { prefs.volume = +ui.vol.value; master.gain.value = prefs.volume; savePrefs(prefs); });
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
    wrap.querySelector('.pm-file input').addEventListener('change', async ev => {
      const files = Array.from(ev.target.files || []);
      for (const f of files) {
        const id = 'u:' + Date.now().toString(36) + ':' + Math.random().toString(36).slice(2, 7);
        await dbPut({ id, title: f.name.replace(/\.[^.]+$/, ''), artist: 'Your track', blob: f, added: Date.now() });
      }
      ev.target.value = '';
      await buildPlaylist();
    });
    wrap.querySelector('.pm-x').addEventListener('click', () => api.close());
    if (mode === 'app') wrap.querySelector('.pm-x').style.display = 'none';

    function renderList() {
      ui.tracks.innerHTML = '';
      playlist.forEach((tr, i) => {
        const li = document.createElement('li');
        li.className = i === index ? 'on' : '';
        li.innerHTML = '<button type="button" class="pm-pick"></button>' + (tr.builtin ? '' : '<button type="button" class="pm-del" aria-label="Remove">×</button>');
        li.querySelector('.pm-pick').textContent = tr.title + ' — ' + (tr.artist || '');
        li.querySelector('.pm-pick').addEventListener('click', () => loadIndex(i, true));
        const del = li.querySelector('.pm-del');
        if (del) del.addEventListener('click', async () => { await dbDel(tr.id); await buildPlaylist(); });
        ui.tracks.appendChild(li);
      });
    }

    // visualizer + seek clock
    const vctx = ui.viz.getContext('2d');
    let raf = 0;
    function frame() {
      raf = requestAnimationFrame(frame);
      const w = ui.viz.width, h = ui.viz.height;
      vctx.fillStyle = 'rgba(4,8,14,.55)'; vctx.fillRect(0, 0, w, h);
      const bins = analyser.getValue();
      const n = bins.length, bw = w / n;
      for (let i = 0; i < n; i++) {
        const v = Math.max(0, (bins[i] + 90) / 90);
        const bh = v * (h - 8);
        vctx.fillStyle = i < n * 0.2 ? '#4fe8ff' : i < n * 0.6 ? '#7a6cff' : '#ff4ad6';
        vctx.fillRect(i * bw + 1, h - bh, Math.max(1, bw - 2), bh);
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
      open() { wrap.classList.add('on'); wrap.style.display = 'flex'; Tone.start().catch(() => {}); },
      close() { wrap.classList.remove('on'); if (mode === 'overlay') wrap.style.display = 'none'; if (opts.onClose) opts.onClose(); },
      duck(amount) { duck.gain.rampTo(Math.max(0.15, 1 - (amount || 0.45)), 0.05); setTimeout(() => duck.gain.rampTo(1, 0.2), 160); },
      play, pause, toggle, next, prev,
      get playing() { return playing; },
      refresh: buildPlaylist,
      destroy() { cancelAnimationFrame(raf); pause(); wrap.remove(); }
    };
    if (mode === 'overlay') { wrap.style.display = 'none'; }
    else wrap.classList.add('on');
    root.PRO_MUSIC = api;
    return api;
  }

  root.createProMusic = createProMusic;
})(typeof window !== 'undefined' ? window : globalThis);
