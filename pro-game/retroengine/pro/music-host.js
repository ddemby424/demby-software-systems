/* music-host.js — loads the shared Pro Music player into the game (Options + pause).
   The player code lives at /pro/music/player.js so the standalone app and the game
   share one module and one IndexedDB. Game SFX stay on the engine; when Pro Music
   is playing we pause the engine soundtrack so the two decks do not fight. */
const VER = '3.0.0-rc1';
const MUSIC = '../../music/';                                   // /pro/retroengine/pro/ -> /pro/music/

function loadCss(href) {
  if (document.querySelector('link[data-pm="' + href + '"]')) return;
  const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = href; l.dataset.pm = href;
  document.head.appendChild(l);
}
function loadScript(src) {
  return new Promise((resolve, reject) => {
    if (document.querySelector('script[data-pm="' + src + '"]')) return resolve();
    const s = document.createElement('script'); s.src = src; s.dataset.pm = src;
    s.onload = () => resolve(); s.onerror = () => reject(new Error(src));
    document.head.appendChild(s);
  });
}

function builtinTracks(cfg) {
  return ((cfg && cfg.music && cfg.music.tracks) || []).map(t => ({
    id: t.id, title: t.title, artist: t.artist,
    // campaign paths are relative to retroengine/ (assetBase '../' from the Pro page)
    url: new URL('../' + t.file, import.meta.url).href
  }));
}

function duckEngine(handle, on) {
  try {
    const tp = handle && handle.music;
    if (tp && tp.audio) { if (on) tp.audio.pause(); }
  } catch (e) {}
}

export function installMusicHost(opts) {
  opts = opts || {};
  let api = null, opening = null;
  loadCss(MUSIC + 'music.css?v=' + VER);

  async function ensure() {
    if (api) return api;
    if (opening) return opening;
    opening = (async () => {
      await loadScript(MUSIC + 'vendor/Tone.js?v=' + VER);
      await loadScript(MUSIC + 'player.js?v=' + VER);
      api = await window.createProMusic({
        mode: 'overlay',
        root: document.body,
        toneSrc: MUSIC + 'vendor/Tone.js?v=' + VER,
        tracks: builtinTracks(opts.cfg && opts.cfg()),
        onPlay(playing) { duckEngine(opts.handle && opts.handle(), playing); },
        onClose() { duckEngine(opts.handle && opts.handle(), false); }
      });
      return api;
    })();
    return opening;
  }

  async function open() {
    const p = await ensure();
    p.open();
    window.PRO_MUSIC_OPEN = true;
    return p;
  }
  function close() { if (api) api.close(); window.PRO_MUSIC_OPEN = false; }

  // Shot / explosion: duck Pro Music a little so SFX still read, without touching game audio.
  function onEvent(ev) {
    if (!api || !api.playing) return;
    if (ev === 'shot' || ev === 'boom' || ev === 'hit') api.duck(0.4);
  }

  window.PRO_MUSIC_HOST = { open, close, onEvent, ensure };
  return { open, close, onEvent, ensure };
}
