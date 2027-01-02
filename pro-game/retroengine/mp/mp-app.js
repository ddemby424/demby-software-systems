/*
 * mp-app.js — wires the lobby into RetroEngine's start menu and playtest.
 *
 *   Menu → Multiplayer  opens the lobby (or "Server offline" if the
 *   relay isn't running). Start campaign / Playtest still work with no
 *   server — we only open a socket when you enter the lobby.
 *
 * Server URL, in this order:
 *   1. ?mp=ws://host/ws          (or wss://…)
 *   2. ws://localhost:8080/ws    when the page itself is on localhost
 *   3. wss://dembysoftwaresystems.com/ws   on https
 *   4. otherwise, same host as the page, path /ws
 */
import { mountLobby } from './lobby.js?v=3.0.0-rc2';   // 1.6.1: ?v= so phones fetch the new lobby
import { attachMultiplayer } from './mp-dmbtech1.js?v=3.0.0-rc2';
import { makeAvatarPicker, thumbFor } from './avatar-picker.js?v=3.0.0-rc2';   // miniature previews (1.6.1: thumbs resolve from this file)

const NAME_KEY = 'retroengine.playerName';

/* 1.6.3: Pro's preset (?mode=pro, opened from Pro's title screen).
   The lobby lists Sgt. Protagonist's suit in 4 colours (the modelId carries the colour, so every player sees yours),
   Pro's ten chapter maps, and a mode toggle: Player vs Player, or Co-op vs AI (co-op against the chapter's
   enemies and bosses). The relay only knows rooms by name, so the mode rides in the room name as a tag:
   "[CO-OP] Night Shift" / "[PVP] Night Shift". The tag is drawn as a badge in the room list. */
export function proPreset() {
  try { return new URLSearchParams(location.search).get('mode') === 'pro'; } catch (e) { return false; }
}
export const MODES = [
  { id: 'pvp', label: 'Player vs Player', short: 'PvP', tag: '[PVP]', hint: 'Last soldier standing. No damage until FIGHT!' },
  { id: 'coop', label: 'Co-op vs AI', short: 'Co-op', tag: '[CO-OP]', hint: 'Team up against the chapter\'s enemies and bosses. 1 to 8 players.' }
];
// Mode from a room name: '[CO-OP] …' = co-op, anything else = PvP (every pre-1.6.3 room).
export function modeOfName(name) { return /^\s*\[CO-?OP\]/i.test(String(name || '')) ? 'coop' : 'pvp'; }
export function stripModeTag(name) { return String(name || '').replace(/^\s*\[(CO-?OP|PVP)\]\s*/i, ''); }

// Multiplayer spawn.
//   'shared' (default for testing): everyone starts on the host's pad (pad 1,
//            or the map's single start), nudged apart so nobody stacks, then a
//            10-second countdown lets you spread out before damage turns on.
//   'fixed'  = join order (player 1 at pad 1, player 2 at pad 2, wrapping).
//   'random' = a random pad. LATER (not built yet): do it the Doom deathmatch
//            way: pick a random deathmatch start and skip any pad another
//            player is standing on (Doom's G_CheckSpot), so nobody telefrags.
export const mpSettings = { spawnMode: 'shared', countdownSec: 10 };

// Small offsets around the shared pad (cells). Slot 0 is the pad itself.
const SHARED_OFFSETS = [[0, 0], [0.8, 0], [-0.8, 0], [0, 0.8], [0, -0.8], [0.8, 0.8], [-0.8, 0.8], [0.8, -0.8], [-0.8, -0.8], [1.6, 0], [-1.6, 0], [0, 1.6], [0, -1.6]];

function cellOpen(level, x, y) {
  const cx = Math.floor(x), cy = Math.floor(y), w = level.w | 0, h = level.h | 0;
  if (!w || !h) return true;
  if (cx < 0 || cy < 0 || cx >= w || cy >= h) return false;
  const i = cy * w + cx;
  const wall = level.wall && level.wall[i], kind = level.kind && level.kind[i];
  return !wall || !!kind;
}

// Shared start for join slot N: the first pad plus a small open offset.
export function sharedSpawnPoint(level, slot) {
  const pad = spawnList(level)[0];
  if (!pad) return null;
  const n = SHARED_OFFSETS.length;
  const start = ((slot | 0) % n + n) % n;
  for (let k = 0; k < n; k++) {
    const o = SHARED_OFFSETS[(start + k) % n];
    const x = pad.x + o[0], y = pad.y + o[1];
    // Check the spot and a player-radius box around it for walls.
    if (cellOpen(level, x, y) && cellOpen(level, x - 0.25, y - 0.25) && cellOpen(level, x + 0.25, y - 0.25)
      && cellOpen(level, x - 0.25, y + 0.25) && cellOpen(level, x + 0.25, y + 0.25)) {
      return { x: x, y: y, r: pad.r || 0 };
    }
  }
  return { x: pad.x, y: pad.y, r: pad.r || 0 };
}

export function spawnList(level) {
  if (!level) return [];
  if (level.spawns && level.spawns.length) return level.spawns;
  if (level.spawn) return [level.spawn];
  return [];
}

export function pickSpawnIndex(welcome, level, mode) {
  const list = spawnList(level);
  const n = list.length || 1;
  const joinIndex = (welcome && welcome.peers && welcome.peers.length) || 0;
  const use = mode || mpSettings.spawnMode || 'fixed';
  if (use === 'shared') return 0;
  if (use === 'random') return Math.floor(Math.random() * n);
  return ((joinIndex % n) + n) % n;
}

export function defaultMpUrl() {
  try {
    const q = new URLSearchParams(location.search).get('mp');
    if (q && /^(ws|wss):\/\//i.test(q)) return q;
  } catch (e) { /* ignore */ }
  const host = location.hostname;
  if (location.pathname.indexOf('/pro/retroengine/pro/') === 0) { // hosted by Demby Software Systems
    return (location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws';
  }
  if (host === 'localhost' || host === '127.0.0.1') return 'ws://localhost:8080/ws';
  if (location.protocol === 'https:') return 'wss://dembysoftwaresystems.com/ws';
  return (location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws';
}

export function starterLevelSlug(name) {
  return String(name || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 24);
}

// Prefer a stable id the joiner can resolve on a fresh editor (pack-… or
// starter-…), not l0/l1 which only mean "slot N of *this* client's project".
export function canonicalLevelId(selectedId, level, pack, starters) {
  if (typeof selectedId === 'string' && (selectedId.indexOf('pack-') === 0 || selectedId.indexOf('starter-') === 0)) {
    return selectedId;
  }
  const name = level && level.name;
  const packs = pack || [];
  if (name) {
    for (let i = 0; i < packs.length; i++) {
      if (packs[i] && packs[i].name === name && packs[i].id) return packs[i].id;
    }
  }
  const list = starters || [];
  if (name) {
    const want = 'starter-' + starterLevelSlug(name);
    for (let i = 0; i < list.length; i++) {
      if (list[i] && (list[i].name === name || list[i].id === want)) return list[i].id || want;
    }
    if (!packs.length && !list.length) return want;
  }
  return selectedId || 'l0';
}

function levelList(project, pack, starters) {
  const packs = pack || [];
  const starts = starters || [];
  const seen = {};
  const out = [];
  function add(id, name) {
    if (!id || seen[id]) return;
    seen[id] = true;
    out.push({ id: id, name: name || id });
  }
  const levels = (project && project.levels) || [];
  levels.forEach(function (lv, i) {
    add(canonicalLevelId('l' + i, lv, packs, starts), lv.name || ('Level ' + (i + 1)));
  });
  packs.forEach(function (p) { if (p) add(p.id, p.name); });
  return out;
}

function characterList(RT, pro) {
  const models = (RT && RT.PLAYER_MODELS) || {};
  // 1.6.3: Pro's lobby offers only the four Pro suits; the editor's lobby keeps its own cast.
  return Object.keys(models).filter(function (id) { if (models[id].locked) return false; return pro ? !!models[id].pro : !models[id].pro; }).map(function (id) {
    // 1.6.1: each entry carries its miniature + licence so the Character dropdown can show them.
    return { id: id, name: models[id].name || id, thumb: thumbFor(id, models[id]), license: models[id].license || '' };
  });
}

function parseLevelIndex(project, levelId, levelName) {
  const levels = (project && project.levels) || [];
  if (typeof levelId === 'string' && /^l\d+$/.test(levelId)) {
    const i = +levelId.slice(1);
    if (i >= 0 && i < levels.length) return i;
  }
  if (levelName) {
    for (let i = 0; i < levels.length; i++) {
      if (levels[i].name === levelName) return i;
    }
  }
  const asNum = Number(levelId);
  if (Number.isInteger(asNum) && asNum >= 0 && asNum < levels.length) return asNum;
  return 0;
}

export async function resolveRoomLevel(welcome, api, rooms) {
  api = api || {};
  welcome = welcome || {};
  let id = welcome.level;
  let name = welcome.levelName;
  const list = rooms || [];
  if ((!name || !id) && list.length && welcome.room) {
    for (let i = 0; i < list.length; i++) {
      if (list[i] && list[i].id === welcome.room) {
        if (!name) name = list[i].levelName;
        if (!id) id = list[i].level;
        break;
      }
    }
  }
  const packOf = function (token) {
    if (typeof token === 'string' && token.indexOf('pack-') === 0) return token.slice(5);
    return null;
  };
  try {
    const slug = packOf(id);
    if (slug && api.loadPackLevel) {
      return { id: id, name: name, override: await api.loadPackLevel(slug), source: 'pack' };
    }
    if (typeof id === 'string' && id.indexOf('starter-') === 0 && api.loadStarterLevel) {
      return { id: id, name: name, override: api.loadStarterLevel(id), source: 'starter' };
    }
    if (name && api.getPackLevels) {
      const pack = await api.getPackLevels();
      for (let i = 0; i < (pack || []).length; i++) {
        if (pack[i] && pack[i].name === name && pack[i].id) {
          const s = packOf(pack[i].id);
          if (s && api.loadPackLevel) {
            return { id: pack[i].id, name: name, override: await api.loadPackLevel(s), source: 'pack-name' };
          }
        }
      }
    }
    if (name && api.loadStarterLevel) {
      try {
        const lv = api.loadStarterLevel(name);
        if (lv) return { id: 'starter-' + starterLevelSlug(name), name: name, override: lv, source: 'starter-name' };
      } catch (e) { /* not a starter */ }
    }
  } catch (e) {
    return { error: e };
  }
  const idx = parseLevelIndex(api.getProject && api.getProject(), id, name);
  return { id: id, name: name, idx: idx, source: 'project' };
}

/**
 * Hook Multiplayer into the editor. api:
 *   RT, getProject, playtest(index, extra), stopPlaytest(),
 *   getPlayHandle(), playHost, toast?
 * Returns { openLobby, teardown, defaultMpUrl, tick }.
 */
export function installMultiplayer(api) {
  const host = document.getElementById('mp-lobby-host');
  if (!host) {
    console.warn('RetroEngine: #mp-lobby-host missing, multiplayer lobby disabled');
    return { openLobby: function () {}, teardown: function () {}, defaultMpUrl: defaultMpUrl, tick: function () {} };
  }

  let lobbyUi = null;
  let mpSession = null;
  let entering = false;     // true while we start play after a join
  let mpTickFn = null;
  // Pre-match countdown (performance.now ms when damage turns on).
  let fightAt = 0, fightShownUntil = 0, isHost = false, cdEl = null, lastCdText = '';
  // Match phase: 'waiting' (pre-match roster + Ready) → 'countdown' → 'fight'.
  let waitShownAt = 0;
  let phase = 'waiting', hostId = null, waitEl = null, waitKey = '', curMp = null, offKeys = null;

  function now() { return (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now(); }
  function countdownLeft() { return Math.max(0, (fightAt - now()) / 1000); }
  function canDamage() { return phase !== 'waiting' && countdownLeft() <= 0; }
  // 1.6.3: room mode. Co-op = no player-vs-player damage (only enemies and bosses hurt you).
  const pro = !!(api && api.pro) || proPreset();
  let roomMode = 'pvp', lastCreated = '';
  // 2.1: the room code, kept on screen after the lobby is torn down so the host can share it.
  let roomCode = '', codeEl = null;
  function pvpOn() { return roomMode !== 'coop' && canDamage(); }
  function setCountdown(sec) {
    const was = countdownLeft() > 0;
    fightAt = now() + Math.max(0, sec) * 1000;
    if (was && sec <= 0) fightShownUntil = now() + 1500;
  }
  function showCountdown() {
    const left = countdownLeft();
    let text = '';
    if (left > 0) text = 'Deathmatch begins in ' + Math.ceil(left) + '\u2026';
    else if (fightAt && now() < fightAt + 1500) text = 'FIGHT!';
    else if (now() < fightShownUntil) text = 'FIGHT!';
    if (text === lastCdText) return;
    lastCdText = text;
    if (!cdEl) {
      cdEl = document.createElement('div');
      cdEl.id = 'mp-countdown';
      cdEl.style.cssText = 'position:fixed;left:0;right:0;top:22%;text-align:center;z-index:9999;pointer-events:none;'
        + 'font:700 clamp(22px,6vw,48px)/1.2 system-ui,sans-serif;color:#ffd24a;text-shadow:0 2px 0 #000,0 0 12px #000;letter-spacing:1px;';
      document.body.appendChild(cdEl);
    }
    cdEl.textContent = text;
    cdEl.style.display = text ? 'block' : 'none';
  }
  function removeCountdown() {
    if (cdEl && cdEl.parentNode) cdEl.parentNode.removeChild(cdEl);
    cdEl = null; lastCdText = ''; fightAt = 0; fightShownUntil = 0;
    if (waitEl && waitEl.parentNode) waitEl.parentNode.removeChild(waitEl);
    if (codeEl && codeEl.parentNode) codeEl.parentNode.removeChild(codeEl);
    codeEl = null; roomCode = '';
    waitEl = null; waitKey = ''; waitShownAt = 0; phase = 'waiting'; hostId = null; curMp = null;
    if (offKeys) { offKeys(); offKeys = null; }
  }

  /* ---------- pre-match: "Waiting for players" roster ---------- */
  function roster(mp) {
    const models = (api.RT && api.RT.PLAYER_MODELS) || {};
    const charName = function (id) { return (models[id] && models[id].name) || id || ''; };
    const me = { id: mp.id, name: playerName(), modelId: playerModel(), ready: mp.isReady(), me: true };
    const others = (mp.getPeers ? mp.getPeers() : []).map(function (p) {
      return { id: p.id, name: p.name || 'Player', modelId: p.modelId, ready: mp.isReady(p.id) };
    });
    const order = mp.joinOrder || [];
    const list = [me].concat(others).sort(function (a, b) {
      const ia = order.indexOf(a.id), ib = order.indexOf(b.id);
      return (ia < 0 ? 999 : ia) - (ib < 0 ? 999 : ib);
    });
    list.forEach(function (r) { r.char = charName(r.modelId); r.host = r.id === hostId; });
    return list;
  }
  function readyCount(list) { return list.filter(function (r) { return r.ready; }).length; }
  function toggleReady() { if (curMp && phase === 'waiting') { curMp.sendReady(!curMp.isReady()); waitKey = ''; } }
  function hostStart() {
    if (!curMp || !isHost || phase !== 'waiting') return false;
    if (roomMode !== 'coop' && roster(curMp).length < 2) return false;   // 1.6.7: co-op can start solo vs AI
    startCountdown();
    return true;
  }
  function startCountdown() {
    phase = 'countdown';
    setCountdown(mpSettings.countdownSec || 10);
    if (curMp && curMp.sendMatch) curMp.sendMatch(countdownLeft());
  }
  function showWaiting() {
    // Hide while the game's own pause/menu is up, so its Resume button is never covered.
    const ph = api.getPlayHandle && api.getPlayHandle();
    if (phase !== 'waiting' || !curMp || (ph && ph.state && ph.state !== 'playing')) {
      if (waitEl) waitEl.style.display = 'none';
      waitKey = '';
      return;
    }
    // Free the mouse so the buttons can be clicked: the game grabs it on start
    // (sometimes a moment after the panel appears), so keep letting go for 2 s.
    // Later the player may click the view to look around; we leave that alone.
    if (!waitShownAt) waitShownAt = now();
    if (now() - waitShownAt < 2000) { try { if (document.pointerLockElement) document.exitPointerLock(); } catch (e) { /* ignore */ } }
    const list = roster(curMp), n = list.length, rc = readyCount(list);
    showCodeChip(n);
    const key = JSON.stringify([list, isHost, roomCode]);
    if (key === waitKey && waitEl) return;
    waitKey = key;
    if (!waitEl) {
      waitEl = document.createElement('div');
      waitEl.id = 'mp-waiting';
      waitEl.style.cssText = 'position:fixed;left:50%;top:8%;transform:translateX(-50%);width:min(92vw,420px);z-index:9999;'
        + 'background:rgba(8,10,14,.88);border:1px solid #3a4250;border-radius:10px;padding:14px;color:#dfe6ee;'
        + 'font:15px/1.35 system-ui,sans-serif;box-shadow:0 6px 24px rgba(0,0,0,.6);';
      document.body.appendChild(waitEl);
      waitEl.addEventListener('click', function (ev) {
        const b = ev.target && ev.target.closest && ev.target.closest('button[data-mp]');
        if (!b) return;
        ev.preventDefault(); ev.stopPropagation();
        if (b.dataset.mp === 'ready') toggleReady();
        if (b.dataset.mp === 'start') hostStart();
      });
    }
    const esc = function (t) { return String(t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
    const big = 'display:block;width:100%;min-height:56px;margin-top:10px;font:700 20px system-ui,sans-serif;border-radius:8px;border:0;cursor:pointer;touch-action:manipulation;';
    const meReady = curMp.isReady();
    waitEl.style.display = 'block';
    waitEl.innerHTML = '<div style="font:700 20px system-ui,sans-serif;color:#ffd24a">Waiting for players</div>'
      + (roomCode ? '<div data-mp-code style="margin:8px 0 2px;padding:8px 10px;border:1px solid #2f5f70;border-radius:8px;background:rgba(20,40,50,.6)">'
        + '<div style="font-size:11px;letter-spacing:.16em;text-transform:uppercase;color:#9fb0c2">Room code</div>'
        + '<div data-mp-code-v style="font:700 30px/1.2 ui-monospace,monospace;letter-spacing:.14em;color:#7fe6ff">' + esc(roomCode) + '</div>'
        + '<div style="font-size:12px;color:#9fb0c2">Tell your friend this code. They tap Join with a room code.</div></div>' : '')
      + '<div data-mp-count style="margin:4px 0 8px;color:#9fb0c2">' + rc + '/' + n + ' ready' + (roomMode !== 'coop' && n < 2 ? ' \u00b7 need 2 players' : '') + '</div>'
      + list.map(function (r) {
        return '<div data-mp-row style="display:flex;justify-content:space-between;padding:6px 0;border-top:1px solid #222a35">'
          + '<span>' + esc(r.name) + (r.me ? ' (you)' : '') + (r.host ? ' \u2605' : '') + ' <span style="color:#8a97a8">' + esc(r.char) + '</span></span>'
          + '<b style="color:' + (r.ready ? '#5be37a' : '#ff6a5a') + '">' + (r.ready ? 'Ready' : 'Not ready') + '</b></div>';
      }).join('')
      + '<button data-mp="ready" style="' + big + 'background:' + (meReady ? '#3a4250' : '#2fae5a') + ';color:#fff">' + (meReady ? 'Not ready' : 'Ready') + ' <small style="opacity:.6">(Y)</small></button>'
      + (isHost ? '<button data-mp="start" ' + ((roomMode !== 'coop' && n < 2) ? 'disabled ' : '') + 'style="' + big + 'background:' + ((roomMode !== 'coop' && n < 2) ? '#2a2f38;color:#667' : '#d9822b;color:#fff') + '">Start now <small style="opacity:.6">(G)</small></button>' : '')
      + '<div style="margin-top:8px;color:#7d8a9a;font-size:13px">Starts when everyone is Ready' + (isHost ? ', or press Start.' : ' or the host presses Start.') + ' No damage until FIGHT!</div>';
  }

  // Small code badge, top-left, for when the waiting panel is hidden (pause menu, countdown, match).
  function showCodeChip(n) {
    if (!roomCode) return;
    if (!codeEl) {
      codeEl = document.createElement('div');
      codeEl.id = 'mp-room-code';
      codeEl.style.cssText = 'position:fixed;left:8px;top:8px;z-index:9998;pointer-events:none;padding:4px 8px;border-radius:6px;'
        + 'background:rgba(8,10,14,.75);border:1px solid #2f5f70;color:#9fb0c2;font:600 12px/1.3 system-ui,sans-serif;letter-spacing:.08em;';
      document.body.appendChild(codeEl);
    }
    codeEl.innerHTML = 'ROOM <b style="color:#7fe6ff;font:700 16px ui-monospace,monospace;letter-spacing:.12em"></b>';
    codeEl.querySelector('b').textContent = roomCode;
    codeEl.style.display = 'block';
  }

  function playerName() {
    try { return localStorage.getItem(NAME_KEY) || 'Player'; } catch (e) { return 'Player'; }
  }
  function setPlayerName(n) {
    n = String(n || 'Player').trim() || 'Player';
    try { localStorage.setItem(NAME_KEY, n); } catch (e) { /* ignore */ }
    return n;
  }
  function playerModel() {
    const RT = api.RT, S = RT && RT.S;
    const models = RT && RT.PLAYER_MODELS;
    const cur = S && S.playerModel;
    if (models && models[cur] && !!models[cur].pro === pro) return cur;   // 1.6.3: Pro's lobby = a Pro suit, editor's lobby = its cast
    return pro && models && models.pro_cyan ? 'pro_cyan' : 'george';
  }
  function setPlayerModel(id) {
    const RT = api.RT;
    if (!RT || !RT.PLAYER_MODELS || !RT.PLAYER_MODELS[id]) return;
    RT.S.playerModel = id;
    if (RT.saveSettings) RT.saveSettings();
    const handle = api.getPlayHandle && api.getPlayHandle();
    if (handle && handle.game) handle.game.playerModel = id;
  }

  function closeLobby(keepSocket) {
    if (!lobbyUi) { host.classList.remove('on'); return; }
    lobbyUi.destroy(!!keepSocket);
    lobbyUi = keepSocket ? null : null;
    if (!keepSocket) lobbyUi = null;
    // destroy() already removes the root. Always hide the host unless we
    // only wanted to hide — for keepSocket we still unmount the UI.
    host.classList.remove('on');
    host.innerHTML = '';
    lobbyUi = null;
  }

  function hideLobbyKeepSocket() {
    if (lobbyUi && lobbyUi.hide) lobbyUi.hide();
    host.classList.remove('on');
  }

  function teardown() {
    mpTickFn = null;
    removeCountdown();
    if (mpSession) {
      try { mpSession.disconnect(); } catch (e) { /* ignore */ }
      mpSession = null;
    }
    closeLobby(false);
  }

  function attachToHandle(handle, mp) {
    if (!handle) return null;
    const engine = {
      createRemotePlayer: function (id) { return handle.createRemotePlayer(id); },
      get game() { return handle.game; },
      on: function (ev, fn) {
        if (ev !== 'tick') return function () {};
        mpTickFn = fn;
        return function () { if (mpTickFn === fn) mpTickFn = null; };
      }
    };
    const G = handle.game;
    if (G) G.playerModel = playerModel();
    const session = attachMultiplayer(engine, {
      mp: mp,
      profile: { name: playerName(), modelId: playerModel() },
      weaponDamage: function (i) {
        const w = api.RT && api.RT.WEAPON_DEFS && api.RT.WEAPON_DEFS[i];
        return (w && w.dmg) || 10;
      },
      weaponMeleeRange: function (i) {
        const w = api.RT && api.RT.WEAPON_DEFS && api.RT.WEAPON_DEFS[i];
        return (w && w.melee) ? (w.range || 1.15) : 0;
      },
      weaponSplash: function (i) {
        const w = api.RT && api.RT.WEAPON_DEFS && api.RT.WEAPON_DEFS[i];
        return !!(w && w.splash);
      },
      onFx: function (fx) {
        // 1.3.0: another player's rocket / grenade / blast. Visual only;
        // their client sends the damage as a 'hit'.
        const h = api.getPlayHandle && api.getPlayHandle();
        if (fx && fx.t === 'e') { if (roomMode === 'coop' && h && h.coopHit) h.coopHit(fx.i, fx.dmg); return; }   // 1.6.3: partner's hit on a shared enemy
        if (fx && fx.t === 'r') { if (roomMode === 'coop' && window.PRO_RESCUE_API) window.PRO_RESCUE_API.remote(fx); return; }   // 2.4: co-op prisoner rescue
        if (fx && (fx.t === 'ionb' || fx.t === 'ions')) { if (window.PRO_ION) window.PRO_ION.remote(fx); return; }   // 3.0 rc2: teammate ion burst / shield FX only
        if (h && h.remoteFx) { try { h.remoteFx(fx); } catch (e) { console.warn('remoteFx', e); } }
      },
      onShot: function (shot) {
        const h = api.getPlayHandle && api.getPlayHandle();
        if (h && h.playRemoteShot) h.playRemoteShot(shot);
      },
      canDamage: pvpOn,                     // 1.6.3: co-op rooms never send gun hits at your partner
      lineClear: function (x1, y1, x2, y2) {
        const h = api.getPlayHandle && api.getPlayHandle();
        return !(h && h.lineClear) || h.lineClear(x1, y1, x2, y2);
      },
      onMatch: function (m) {
        // Only the room host's clock counts; it already subtracted elapsed time.
        if (isHost || !m) return;
        if (m.remaining > 0) { phase = 'countdown'; setCountdown(m.remaining); return; }
        // 0 = fight is on. Show FIGHT! only if we were counting down; a late
        // joiner (or a repeat of the host's 0) just carries on.
        if (phase === 'countdown') setCountdown(0);
        else if (phase === 'waiting') fightAt = now() - 5000;
        phase = 'fight';
        const hh = api.getPlayHandle && api.getPlayHandle(); if (hh && hh.setCombat) hh.setCombat(true);
      },
      onHit: function (hit) {
        const h = api.getPlayHandle && api.getPlayHandle();
        const my = mp && mp.id;
        if (!h || !hit || !my || hit.targetId !== my) return;
        if (!canDamage()) return;          // countdown: no PvP damage yet
        if (roomMode === 'coop') return;   // 2.2: co-op never applies a teammate hit, even if a stray packet arrives
        if (h.damagePlayer) h.damagePlayer(hit.dmg || 10, hit.x, hit.y);
      }
    });
    mpSession = session;
    // 1.2.5: no automatic start. Everyone waits on a roster with a Ready
    // button. The host (room creator; if they leave, the next oldest player)
    // starts the 10 s countdown when all players (2+) are Ready, or on Start.
    // A late joiner gets the host's time left (countdown) or 0 (fight already
    // on, so they just spawn in). Everyone else waits for the host's number.
    if (session && session.enabled && mp) {
      curMp = mp;
      phase = 'waiting';
      const known = !isHost && mp.match;
      if (known) {
        const left = known.remaining - (now() - known.at) / 1000;
        phase = left > 0 ? 'countdown' : 'fight';
        if (left > 0) setCountdown(left); else fightAt = now() - 5000;    // late joiner after FIGHT: no banner
      }
      if (mp.on) {
        mp.on('join', function () { if (isHost && phase !== 'waiting') mp.sendMatch(countdownLeft()); waitKey = ''; });
        mp.on('leave', function (ev) {
          if (ev && ev.id === hostId) {          // host left: next oldest player takes over
            const order = mp.joinOrder || [];
            hostId = order[0] || mp.id;
            isHost = hostId === mp.id;
          }
          waitKey = '';
        });
        mp.on('ready', function () { waitKey = ''; });
      }
      const onKey = function (ev) {
        if (phase !== 'waiting' || (ev.target && /INPUT|SELECT|TEXTAREA/.test(ev.target.tagName))) return;
        if (ev.code === 'KeyY') toggleReady();
        if (ev.code === 'KeyG') hostStart();
      };
      window.addEventListener('keydown', onKey);
      offKeys = function () { window.removeEventListener('keydown', onKey); };
      // Host repeats the time left every 2 s during the countdown, so a
      // phone that was busy loading the map re-syncs to the host's clock.
      let resendAt = 0;
      const innerTick = mpTickFn;
      mpTickFn = function (dt) {
        if (innerTick) innerTick(dt);
        if (isHost && phase === 'waiting') {
          const list = roster(mp);
          if (list.length >= 2 && readyCount(list) === list.length) startCountdown();
        }
        if (isHost && phase !== 'waiting' && mp.sendMatch && fightAt && now() >= resendAt && now() < fightAt + 2000) {
          resendAt = now() + 2000;
          mp.sendMatch(countdownLeft());
        }
        if (phase === 'countdown' && countdownLeft() <= 0) {
          phase = 'fight';
          const hh = api.getPlayHandle && api.getPlayHandle(); if (hh && hh.setCombat) hh.setCombat(true);   // 2.0 r3: the host's own copy starts fighting too (only guests heard the 0 from onMatch)
        }
        showWaiting();
        showCountdown();
      };
    }
    try { window.RETROENGINE_MP = session; } catch (e) { /* ignore */ }
    return session;
  }

  /* ---------- 1.3.0: rockets, grenades and blasts ----------
     The engine fires 'proj' / 'grenade' / 'boom' for the local player. We
     forward the visuals to the room, and for a blast we work out who is in
     range (with a wall check) and send them a 'hit' — shooter-authoritative,
     same as bullets, and never before FIGHT. */
  function engineEvent(ev, arg) {
    const mp = curMp || (mpSession && mpSession.mp);
    if (!mp || !arg || !mp.sendFx) return;
    if (ev === 'proj') { mp.sendFx({ t: 'p', kind: arg.kind, x: arg.x, y: arg.y, z: arg.z, dx: arg.dx, dy: arg.dy, dz: arg.dz }); return; }
    if (ev === 'grenade') { mp.sendFx({ t: 'g', x: arg.x, y: arg.y, z: arg.z, vx: arg.vx, vy: arg.vy, vz: arg.vz }); return; }
    if (ev === 'boss_warp') { mp.sendFx({ t: 'w', x: arg.x, y: arg.y, z: arg.z, tx: arg.tx, ty: arg.ty, tz: arg.tz }); return; }
    if (ev === 'boss_rise') { mp.sendFx({ t: 'u', x: arg.x, y: arg.y, z: arg.z }); return; }
    if (ev === 'boss_pose') { mp.sendFx({ t: 's', x: arg.x, y: arg.y, z: arg.z, hp: arg.hp, yaw: arg.yaw, state: arg.state }); return; }
    if (ev === 'ehit') { if (roomMode === 'coop') mp.sendFx({ t: 'e', i: arg.i, dmg: arg.dmg, x: arg.x, y: arg.y, z: arg.z }); return; }
    if (ev === 'boss_hit') { if (canDamage() && arg && arg.targetId) mp.sendHit({ targetId: arg.targetId, dmg: arg.dmg || 18 }); return; }
    if (ev !== 'boom') return;
    mp.sendFx({ t: 'b', x: arg.x, y: arg.y, z: arg.z, rad: arg.rad, src: arg.src });
    if (!pvpOn() || !(arg.dmg > 0)) return;               // 1.6.3: co-op blasts never hurt your partner
    const h = api.getPlayHandle && api.getPlayHandle();
    const peers = mp.getPeers ? mp.getPeers() : [];
    for (let i = 0; i < peers.length; i++) {
      const p = peers[i];
      if (!p || !p.id || p.live === false) continue;
      const d = Math.hypot((p.x || 0) - arg.x, (p.y || 0) - arg.y);
      if (d >= arg.rad || Math.abs((p.z || 0) + 0.4 - arg.z) > arg.rad) continue;
      if (h && h.lineClear && !h.lineClear(arg.x, arg.y, p.x, p.y)) continue;   // walls block blasts
      mp.sendHit({ targetId: p.id, dmg: Math.round(arg.dmg * (1 - d / arg.rad * 0.7)) });
    }
  }

  async function startGameForRoom(welcome, profile, mp) {
    if (entering || mpSession) return;
    entering = true;
    if (profile && profile.modelId) setPlayerModel(profile.modelId);
    if (profile && profile.name) setPlayerName(profile.name);
    const socket = mp;
    hideLobbyKeepSocket();
    if (lobbyUi) {
      lobbyUi.destroy(true);
      lobbyUi = null;
      host.classList.remove('on');
      host.innerHTML = '';
    }
    // Opened Multiplayer from the in-game Play screen? Close that single-player
    // game first, so the room starts fresh on the room's map without bots.
    if (api.getPlayHandle && api.getPlayHandle() && api.stopPlaytest) api.stopPlaytest();
    const project = api.getProject();
    let override = null;
    let idx = 0;
    const rooms = (socket && socket.rooms) || (api.getRooms && api.getRooms()) || [];
    const resolved = await resolveRoomLevel(welcome, api, rooms);
    if (resolved && resolved.error) {
      if (api.toast) api.toast('Could not load that map: ' + (resolved.error && resolved.error.message ? resolved.error.message : resolved.error), 'bad');
      entering = false;
      return;
    }
    if (resolved && resolved.override) {
      override = resolved.override;
      idx = 0;
    } else {
      idx = (resolved && resolved.idx != null) ? resolved.idx : parseLevelIndex(project, welcome && welcome.level, welcome && welcome.levelName);
    }
    const level = override || (project && project.levels && project.levels[idx]) || null;
    const roomRow = rooms.find ? rooms.find(function (r) { return r && welcome && r.id === welcome.room; }) : null;
    roomCode = String((welcome && welcome.room) || (socket && socket.room) || '');
    roomMode = modeOfName((welcome && welcome.roomName) || (roomRow && roomRow.name) || lastCreated);
    try { window.RETROENGINE_MP_MODE = roomMode; } catch (e) { /* ignore */ }
    const slot = (welcome && welcome.peers && welcome.peers.length) || 0;
    isHost = slot === 0;
    hostId = isHost ? (socket && socket.id) : (welcome.peers[0] && welcome.peers[0].id);
    if (welcome && welcome.hostId) { // use the host chosen by the server
      hostId = welcome.hostId;
      isHost = hostId === (socket && socket.id);
    }
    const spawnIndex = pickSpawnIndex(welcome, level, mpSettings.spawnMode);
    const spawnPoint = mpSettings.spawnMode === 'shared' ? sharedSpawnPoint(level, slot) : null;
    const loadedId = (resolved && resolved.id) || (welcome && welcome.level) || null;
    const loadedName = (level && level.name) || (resolved && resolved.name) || (welcome && welcome.levelName) || null;
    // Wait two frames so the lobby click (mousedown/mouseup) finishes
    // before the play canvas is shown. Otherwise that same click can
    // hold-fire and drag-look, kicking the camera into the ceiling.
    function go() {
      try {
        try { window.dispatchEvent(new MouseEvent('mouseup', { bubbles: true })); } catch (e) { /* ignore */ }
        // Enemies are simulated locally and are not sent over the relay, so a
        // room full of clients would each see a different fight. Skip them in
        // multiplayer rooms; single-player playtest is unchanged.
        const coop = roomMode === 'coop';
        // 1.6.3 co-op: both clients run the chapter's enemies (hits are shared over the relay), the host drives the boss.
        const extra = { autoPlay: true, spawnIndex: spawnIndex, skipEnemies: !coop, coop: coop, multiplayer: true, driveBoss: !!isHost, getPeers: function () { return mp.getPeers ? mp.getPeers() : []; } };
        if (pro) {                                                    // 1.6.7: Pro MP uses the same rules and feel as the campaign
          extra.lively = true;
          extra.pack = { inventory: false, regen: false };
          extra.ringShots = true;
          extra.offHand = 1;
          extra.gameName = 'Pro';
          extra.quitLabel = 'Quit to Title';
          extra.musicShuffle = true;
          if (api.playExtras) Object.assign(extra, api.playExtras(idx, coop));
        }
        if (spawnPoint) extra.spawnPoint = spawnPoint;
        if (override) extra.levelOverride = override;
        let handle = api.getPlayHandle && api.getPlayHandle();
        if (!handle) {
          api.playtest(idx, extra);
          handle = api.getPlayHandle && api.getPlayHandle();
        } else {
          try { handle.loadLevel(idx, false); } catch (e) { /* ignore */ }
          try { handle.begin(); } catch (e) { /* ignore */ }
          if (spawnPoint && api.applySpawnPoint) api.applySpawnPoint(handle, spawnPoint);
          else if (api.applySpawnIndex) api.applySpawnIndex(handle, spawnIndex);
        }
        attachToHandle(handle, socket);
        if (api.onPlayStart) api.onPlayStart(handle, socket);
        const info = {
          id: loadedId,
          name: (handle && handle.game && handle.game.L && handle.game.L.name) || loadedName
        };
        try { if (mpSession) mpSession.level = info; window.RETROENGINE_MP_LEVEL = info; } catch (e) { /* ignore */ }
      } finally {
        entering = false;
      }
    }
    requestAnimationFrame(function () { requestAnimationFrame(go); });
  }

  function openLobby() {
    // If we're already in a match, just show a note? Re-open browse only
    // after leaving. Tear down a leftover hidden UI first.
    if (mpSession && api.getPlayHandle && api.getPlayHandle()) {
      if (api.toast) api.toast('Already in a match. Quit to the menu first.', 'warn');
      return;
    }
    closeLobby(false);

    const RT = api.RT;
    const project = api.getProject();
    const characters = characterList(RT, pro);
    const levelsP = api.getPackLevels ? api.getPackLevels() : Promise.resolve([]);
    const starters = api.getStarterLevels ? api.getStarterLevels() : [];
    function mount(levels) {
      host.classList.add('on');
      lobbyUi = mountLobby(host, Object.assign({
        url: defaultMpUrl(),
        playerName: playerName(),
        playerModel: playerModel(),
        levels: levels,
        characters: characters,
        onCharacterChange: setPlayerModel,
        renderCharacterPicker: makeAvatarPicker(RT),   // thumbnails + live turntable
        onNameChange: setPlayerName,
        onClose: function () { closeLobby(false); if (api.onLobbyClose) api.onLobbyClose(); else if (pro) location.href = new URL('pro/', location.href).href; },
        onCreate: function (name) { lastCreated = name; },
        onJoin: function (welcome, profile) {
          startGameForRoom(welcome, profile, lobbyUi && lobbyUi.mp);
        }
      }, pro ? { brand: 'pro', title: 'Pro · Multiplayer', modes: MODES, charLabel: 'Suit colour', youLabel: 'Sgt. Protagonist', hideRooms: true, playerCap: api.playerCap || 4, defaultLevel: api.defaultLevel, defaultMode: api.defaultMode, onPlayerCap: api.onPlayerCap } : {}));
    }
    Promise.resolve(levelsP).then(function (pack) {
      if (pro && api.proLevelList && api.proLevelList.length) return mount(api.proLevelList);
      const levels = levelList(project, pack || [], starters);
      if (!pro) return mount(levels);
      return proLevels(pack || []).then(function (pl) { mount(pl.length ? pl : levels); });
    }).catch(function () {
      mount((pro && api.proLevelList) || levelList(project, [], starters));
    });
  }
  // 1.6.3: Pro's seven chapters, in campaign order and with Pro's chapter names ("Ch 3 · The Drains").
  function proLevels(pack) {
    return fetch(new URL('pro/campaign.json', location.href)).then(function (r) { return r.ok ? r.json() : null; }).then(function (c) {
      if (!c || !c.levels) return [];
      return c.levels.map(function (lv, k) {
        const slug = String(lv.file || '').replace(/\.retro$/, '');
        if (!/^[A-Za-z0-9._-]+$/.test(slug)) return null;
        const p = pack.find(function (m) { return m.id === 'pack-' + slug; });     // every chapter map lives in maps/ (Catacomb Relay is not in the editor's pack list)
        return { id: 'pack-' + slug, name: 'Ch ' + (k + 1) + ' · ' + String(lv.name || (p && p.name) || slug).replace(/^\d+ · /, '') };
      }).filter(Boolean);
    }).catch(function () { return []; });
  }

  return {
    openLobby: openLobby,
    teardown: teardown,
    defaultMpUrl: defaultMpUrl,
    tick: function (dt) { if (mpTickFn) mpTickFn(dt); },
    engineEvent: engineEvent,
    get session() { return mpSession; },
    get spawnMode() { return mpSettings.spawnMode; },
    set spawnMode(v) { if (v === 'shared' || v === 'fixed' || v === 'random') mpSettings.spawnMode = v; },
    pickSpawnIndex: pickSpawnIndex,
    sharedSpawnPoint: sharedSpawnPoint,
    // Test hook: enter a room with an already-open socket (the lobby does this on Join).
    startGameForRoom: startGameForRoom,
    get countdownLeft() { return countdownLeft(); },
    get phase() { return phase; },
    get mode() { return roomMode; },
    get pro() { return pro; },
    get isHost() { return isHost; },
    roster: function () { return curMp ? roster(curMp) : []; },
    toggleReady: toggleReady,
    hostStart: hostStart,
    canDamage: canDamage,
    spawnList: spawnList,
    mpSettings: mpSettings,
    canonicalLevelId: canonicalLevelId,
    resolveRoomLevel: resolveRoomLevel,
    starterLevelSlug: starterLevelSlug
  };
}

export default { installMultiplayer, defaultMpUrl, mpSettings, pickSpawnIndex, sharedSpawnPoint, spawnList, canonicalLevelId, resolveRoomLevel, starterLevelSlug };
