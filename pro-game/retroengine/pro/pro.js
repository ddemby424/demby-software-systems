// PRO — a standalone game built with DMB Tech 1 and RetroEngine (ten chapters, Lab -> Offices -> Marble Shrine -> broadcast).
// 1.6.1: every local import carries ?v=3.0.0-rc2 so phones never mix a cached old module with new ones.
// This page only *hosts* DMB Tech 1: it loads the ten chapter maps, adds story cards between them,
// seals each exit until that level's goal is met, and saves how far you got in localStorage.
import { createRuntime } from '../dmbtech1.js?v=3.0.0-rc2';          // the DMB Tech 1 engine (same file the editor uses)
import { mountPro } from './viewer.js?v=3.0.0-rc2';                  // Pro's turntable for the intro and ending cards
import { sprayTitle } from './spray.js?v=3.0.0-rc2';                 // spray-paints the PRO title on the splash
import { installJuice } from './juice.js?v=3.0.0-rc2';
import { initInstall, onInstallChange, isInstalled, canPrompt, installSteps, promptInstall, offlineStatus, checkLatest, updateNow, APP_VERSION } from './install.js?v=3.0.0-rc2';   // 1.6.1: Play Online / Install App               // 1.6.0: hitmarkers, dash, streaks, orbs, Pro HUD, Web Audio SFX
import { installMultiplayer } from '../mp/mp-app.js?v=3.0.0-rc2';         // 1.6.7: the lobby lives inside Pro, never the editor
import { installFront, gradeOf } from './front.js?v=3.0.0-rc2';          // 2.0: Pro's own front end (title, menus, briefings, results, credits)
import { installAtmos } from './atmos.js?v=3.0.0-rc2';                // 2.1: server-room alarms (red beacon + PA voice) and outdoor searchlights
import { installDress } from './dress.js?v=3.0.0-rc2';                // 2.2: procedural posters, notices and resistance graffiti
import { installLook } from './look.js?v=3.0.0-rc2';                  // 2.3: PBR maps, PMREM env, High shadows, light shafts
import { installKit } from './kit.js?v=3.0.0-rc2';                    // 2.3: instanced trim, pipes, vents, visual crates
import { installImpact } from './impact.js?v=3.0.0-rc2';              // 2.3: material debris, dust, fading holes (client-side only)
import { migrateLegacy, activeIndex, setActive, listSlots, readSlot, writeSlot, deleteSlot, captureRun, thumbFromCanvas } from './saves.js?v=3.0.0-rc2';
import { installRescue } from './rescue.js?v=3.0.0-rc2';              // 2.4: medical prisoners, biometric cells, required rescues
import { installMap } from './map.js?v=3.0.0-rc2';                    // 3.0: map markers + legend
import { installMusicHost } from './music-host.js?v=3.0.0-rc2';       // 3.0: shared Pro Music overlay
import { dressCannon, pulseCannon } from './suit.js?v=3.0.0-rc2';     // 3.0 rc2: gunmetal cannon, closed FPS shell, mode pulse
import { installIon } from './ion.js?v=3.0.0-rc2';                   // 3.0 rc2: Ion Wave Burst and Emergency Ion Wave Shield
import { installScores } from './scores.js?v=3.0.0-rc2';             // 3.0 rc2: local high scores, no online table

initInstall();                                           // 1.6.1: catch beforeinstallprompt early + register sw.js
const RT = createRuntime();                              // one engine instance for the whole campaign
const ION = installIon(RT);                              // 3.0 rc2: per-player ion meters; numbers come from campaign.json
const SCORES = installScores();                          // 3.0 rc2: device-local high scores
let GYRO = null;                                         // gyro module stays unloaded until the Options toggle is turned on
function gyroNote(text) {                                // small note; never blocks play
  try {
    let n = document.getElementById('gyro-note');        // reuse one note
    if (!n) { n = document.createElement('div'); n.id = 'gyro-note'; n.setAttribute('role', 'status'); document.body.appendChild(n); }
    n.textContent = text || 'Gyro unavailable';          // player-facing line
    n.hidden = false;                                    // show
    clearTimeout(gyroNote.t);                            // reset hide timer
    gyroNote.t = setTimeout(() => { n.hidden = true; }, 4200); // then get out of the way
  } catch (e) {}                                         // note failure is ignored
}
function gyroOff(why) {                                  // automatic shutdown
  try { if (GYRO && GYRO.disable) GYRO.disable(); } catch (e) {}
  GYRO = null;                                           // drop the module handle
  if (why) gyroNote(why);                                // a manual off stays quiet; a failure shows Gyro unavailable
}
async function gyroEnable() {                            // dynamic import, only when the toggle turns on
  try {
    const mod = await import('./gyro.js?v=3.0.0-rc2');    // own module, not part of boot
    GYRO = mod.installGyro({ onFail: gyroOff });         // setup is try/caught inside
    const ok = await GYRO.enable();                      // permission + listeners
    if (!ok) gyroOff('Gyro unavailable');                // enable already reported failure
    return ok;
  } catch (e) { gyroOff('Gyro unavailable'); return false; } // import or init failed
}
function gyroLook(dt) {                                  // engine callback; safe when gyro is off
  try { return GYRO && GYRO.lookAdd ? GYRO.lookAdd(dt) : null; } catch (e) { gyroOff('Gyro unavailable'); return null; }
}
try {                                                    // restore a previous ON choice without blocking boot
  const raw = JSON.parse(localStorage.getItem('retroengine.pro.gyro.v1') || '{}');
  if (raw && raw.on) gyroEnable();                       // still OFF unless the player turned it on before
} catch (e) {}
const JUICE = installJuice(RT, { levels: () => (CFG ? CFG.levels : []) });   // modern-feel layer (pro/juice.js)
const ATMOS = installAtmos(RT);                          // 2.1: alarms + searchlights (pro/atmos.js), driven by each chapter's "atmos" in campaign.json
const DRESS = installDress();                            // 2.2: wall posters / graffiti, placed once per chapter
const LOOK = installLook();                              // 2.3: PBR + environment
const KIT = installKit();                                // 2.3: wall kit
const IMPACT = installImpact();                          // 2.3: hit feedback
let RESCUE = null;                                       // 2.4: filled after CFG loads
const MAP = installMap();                                // 3.0: markers + legend
let MUSIC = null;                                        // 3.0: filled after CFG loads
// 2.1: Marble Shrine pale marble colour (campaign.json "marbleTint"). The wall/column materials are cached and shared
// with other chapters (Catacomb Relay uses marble_dark walls), so the shrine gets tinted copies, never the shared ones.
const MARBLE_TINTED = new WeakSet();
const MARBLE_DEFS = { marble_dark: { rough: 0.46, metal: 0.05 }, marble_veined: { rough: 0.38, metal: 0.04 }, marble_stained: { rough: 0.48, metal: 0.03 }, marble_shrine: { rough: 0.4, metal: 0.04 } };   // same rough/metal as DMB Tech 1's TEX_DEFS
function tintShrineMarble(h) {
  const g = h && h.game; if (!g || !g.scene || !g.L || MARBLE_TINTED.has(g.scene)) return;
  const lv = CFG.levels[g.index], tint = lv && lv.marbleTint; if (!tint) { MARBLE_TINTED.add(g.scene); return; }
  MARBLE_TINTED.add(g.scene);
  const rough = +(lv.marbleRough || 0);   // 2.1: matte shrine copies (Darcy approved the 0.85 look), shared materials keep theirs
  const want = Object.keys(tint).filter(k => !k.startsWith('_')).map(k => [k, +tint[k], MARBLE_DEFS[k]]);
  const copies = new Map();
  g.scene.traverse(o => {
    if (!o.isMesh || !o.material || Array.isArray(o.material)) return;
    const m = o.material; if (!m.isMeshStandardMaterial || !m.map || m.userData.shrineTint) return;
    const hit = want.find(([, k, d]) => d && Math.abs(m.roughness - d.rough) < 1e-6 && Math.abs(m.metalness - d.metal) < 1e-6);
    if (!hit || !(hit[1] > 0) || hit[1] === 1) return;
    let c = copies.get(m); if (!c) { c = m.clone(); c.color.multiplyScalar(hit[1]); if (rough > 0) c.roughness = rough; c.userData.shrineTint = hit[1]; copies.set(m, c); }
    o.material = c;
  });
}
const atmosOf = i => (CFG && CFG.levels[i] && CFG.levels[i].atmos) || null;
// 2.1: the sleeker look. campaign.json "look" sets the calmer film grain / edge fringing / vignette for every chapter (a chapter's grade can still override).
const gradeFor = i => { const g = (CFG.levels[i] || {}).grade; const k = (CFG && CFG.look) || {}; return g ? Object.assign({}, k.grade || {}, g) : (k.grade ? Object.assign({}, k.grade) : null); };
const lookOpts = () => { const k = (CFG && CFG.look) || {}; return { wallAO: k.wallAO || true, grime: k.grime != null ? k.grime : 1 }; };
const $ = id => document.getElementById(id);             // tiny helper: element by id
const card = $('card'), host = $('game');
let CFG = null, LEVELS = [], handle = null, viewer = null, FRONT = null;
// 2.0: per-chapter accuracy for the results screen (a shot counts once, however many pellets hit).
const RUN = { shots: 0, hitShots: 0, shotHit: false };
function trackRun(ev) {
  if (ev === 'start') { RUN.shots = 0; RUN.hitShots = 0; RUN.shotHit = false; }
  else if (ev === 'shot') { RUN.shots++; RUN.shotHit = false; }
  else if (ev === 'hit' && !RUN.shotHit && RUN.shots) { RUN.hitShots++; RUN.shotHit = true; }
}

/* ---------- saved progress ---------- */
// 1.6.1 save shape: { version: 2, slug: '<map file without .retro>', done: <true after the ending> }.
// The old 1.5.x / 1.6.0 save stored a raw chapter index ({ level: 2 }). Chapters were re-ordered when the campaign
// grew from 4 to 7, so an old index pointed at the wrong map (old "2" = Factory, new "2" = The Drains).
// Saving the map's slug instead means a re-ordered campaign can never drop you into the wrong chapter again,
// and anything that is not a version-2 save (old key, old shape, unknown map) simply starts fresh at Chapter 1.
const SAVE_VERSION = 3;                                                      // 1.6.7: cleared chapters + MP prefs
function slugOf(i) { const lv = CFG.levels[i]; return lv ? lv.file.replace(/\.retro$/, '') : ''; }
function indexOfSlug(slug) { return CFG.levels.findIndex(lv => lv.file.replace(/\.retro$/, '') === slug); }
function emptySave() { return { level: 0, done: false, cleared: [], farthest: 0, grades: {}, mp: { players: 8, mode: 'coop', slug: '' }, secrets: {} }; }
function loadSave() {
  const fresh = emptySave();
  try {
    migrateLegacy();
    const slot = readSlot(activeIndex());
    const s = slot || JSON.parse(localStorage.getItem(CFG.saveKey));
    if (!s) return fresh;
    // v2: { version: 2, slug, done }. v3 adds cleared[] + farthest + mp. v4 is a 2.3 slot.
    const i = indexOfSlug(s.slug);
    const level = i < 0 ? 0 : i;
    const cleared = Array.isArray(s.cleared) ? s.cleared.filter(x => indexOfSlug(x) >= 0) : [];
    const farthest = Math.max(level, Number(s.farthest) || 0, ...cleared.map(indexOfSlug));
    const mp = s.mp && typeof s.mp === 'object' ? { players: Math.min(8, Math.max(1, s.mp.players || 8)), mode: s.mp.mode === 'pvp' ? 'pvp' : 'coop', slug: s.mp.slug || '' } : fresh.mp;
    const grades = s.grades && typeof s.grades === 'object' ? s.grades : {};   // 2.0: best grade per chapter slug
    return { level, done: !!s.done, cleared, farthest, grades, mp, checkpoint: s.checkpoint || null, score: s.score || 0, ammo: s.ammo || null, keys: s.keys || {}, difficulty: s.difficulty, suit: s.suit, playTime: s.playTime || 0, thumb: s.thumb || '',
      rescues: s.rescues && typeof s.rescues === 'object' ? s.rescues : {}, clearance: s.clearance || 0, unlocks: Array.isArray(s.unlocks) ? s.unlocks : [], hpCap: s.hpCap || 100,
      secrets: s.secrets && typeof s.secrets === 'object' ? s.secrets : {} };
  } catch (e) { return fresh; }
}
function writeSave(s) {
  const cur = Object.assign(emptySave(), loadSave(), s || {});
  if (s && s.level != null) cur.level = s.level;
  if (s && 'done' in s) cur.done = !!s.done;
  if (s && s.cleared) cur.cleared = s.cleared;
  if (s && s.farthest != null) cur.farthest = Math.max(cur.farthest, s.farthest);
  if (s && s.mp) cur.mp = Object.assign({}, cur.mp, s.mp);
  if (s && s.grades) cur.grades = Object.assign({}, cur.grades, s.grades);
  cur.farthest = Math.max(cur.farthest || 0, cur.level || 0);
  const blob = { version: SAVE_VERSION, slug: slugOf(cur.level), done: !!cur.done, cleared: cur.cleared || [], farthest: cur.farthest || 0, grades: cur.grades || {}, mp: cur.mp, secrets: cur.secrets || {} };
  try { localStorage.setItem(CFG.saveKey, JSON.stringify(blob)); } catch (e) {}   // keep the old key in sync with the active slot
  writeSlot(activeIndex(), Object.assign({}, blob, {
    checkpoint: s && 'checkpoint' in s ? s.checkpoint : cur.checkpoint,
    score: s && s.score != null ? s.score : cur.score,
    ammo: s && s.ammo ? s.ammo : cur.ammo,
    keys: s && s.keys ? s.keys : cur.keys,
    difficulty: (RT.S && RT.S.difficulty) || cur.difficulty || 'normal',
    suit: (RT.S && RT.S.playerModel) || cur.suit || 'pro_cyan',
    playTime: s && s.playTime != null ? s.playTime : cur.playTime,
    thumb: s && s.thumb ? s.thumb : cur.thumb,
    rescues: s && s.rescues ? s.rescues : cur.rescues,
    clearance: s && s.clearance != null ? s.clearance : cur.clearance,
    unlocks: s && s.unlocks ? s.unlocks : cur.unlocks,
    hpCap: s && s.hpCap != null ? s.hpCap : cur.hpCap,
    secrets: s && s.secrets ? s.secrets : cur.secrets
  }));
}
function markCleared(index) {
  const s = loadSave();
  const slug = slugOf(index);
  if (slug && (s.cleared || []).indexOf(slug) < 0) s.cleared = (s.cleared || []).concat([slug]);
  s.farthest = Math.max(s.farthest || 0, index + 1, s.level || 0);
  writeSave(s);
}

function dropOldSaves() {                                                    // 1.6.1: clear pre-1.6.1 keys so they can never come back
  (CFG.legacySaveKeys || []).forEach(k => { try { localStorage.removeItem(k); } catch (e) {} });
}
function clampLevel(i) { return Math.max(0, Math.min(LEVELS.length - 1, i | 0)); }                    // never point past the last map

/* ---------- story cards ---------- */
// showCard({ kicker, title, lines, buttons: [{ label, pri, go }], hero, broadcast })
function showCard(o) {
  $('kicker').textContent = o.kicker || '';
  $('ctitle').textContent = o.title || '';
  const body = $('cbody'); body.innerHTML = '';
  (o.lines || []).forEach(t => { const p = document.createElement('p'); p.textContent = t; body.appendChild(p); }); // textContent = no HTML injection
  if (o.stats && o.stats.length) {                          // 1.6.3: the chapter's score line (label / value pairs)
    const d = document.createElement('div'); d.className = 'cstats';
    o.stats.forEach(([k, v]) => { const i = document.createElement('span'), b = document.createElement('b'); i.textContent = k; b.textContent = v; d.append(i, b); });
    body.appendChild(d);
  }
  const btns = $('cbtns'); btns.innerHTML = '';
  (o.buttons || []).forEach(b => {
    const el = document.createElement('button'); el.textContent = b.label; if (b.pri) el.className = 'pri';
    el.dataset.btn = b.id || ''; el.addEventListener('click', b.go); btns.appendChild(el);   // data-btn = test hook
  });
  card.classList.toggle('hero', !!o.hero);               // hero = show the spinning Pro model
  card.classList.toggle('broadcast', !!o.broadcast);     // broadcast = red "pirate TV" look
  card.classList.add('on'); card.dataset.kind = o.kind || '';
  if (o.hero && !viewer) viewer = mountPro($('pro3d'), { spin: 0.5 });   // start the turntable only when needed
  if (!o.hero && viewer) { viewer.dispose(); viewer = null; }            // free the GPU when it is not on screen
}
function hideCard() { card.classList.remove('on'); card.dataset.kind = ''; if (viewer) { viewer.dispose(); viewer = null; } }

/* ---------- each level's goal (seals the exit pad until it is met) ---------- */
function exitGate(G) {
  const lv = CFG.levels[G.index], g = lv && lv.goal;     // G.index = which campaign chapter is running
  if (!g) return '';
  if (g.type === 'kill' && G.enemies.some(e => e.sub === g.enemy && e.state !== 'dead')) return g.msg; // a living target seals it
  if (g.type === 'key' && !G.keys[g.key]) return g.msg;  // no key yet: sealed
  const prisoners = RESCUE && RESCUE.gate ? RESCUE.gate(G) : '';   // 2.4: every prisoner on this floor must be freed
  if (prisoners) return prisoners;
  return '';                                                // 'boss': DMB Tech 1 already seals it while the minotaur lives
}

/* ---------- starting and leaving the game ---------- */
function visualTick(index, arg) {
  const slug = slugOf(index), low = LOOK.tier(handle) === 'lo';
  tintShrineMarble(handle); LOOK.tick(handle, slug); KIT.tick(handle, slug, low);
  ATMOS.tick(handle, atmosOf, arg); DRESS.tick(handle, slug); IMPACT.tick(handle, arg);
  if (RESCUE) RESCUE.tick(handle);
  MAP.tick(handle);
  dressViewCannon(handle);
  ION.tick(typeof arg === 'number' ? arg : 0.016);            // 3.0 rc2: charge meters, burst countdown, shield decay
}
function dressViewCannon(h) {
  const meshes = h && h.weaponMeshes; if (!meshes) return;
  const wm = meshes[1] || meshes.find(m => m && m.userData && m.userData.glb);
  if (!wm || !wm.userData.glb) return;
  dressCannon(RT.THREE, wm.userData.glb);
  if (wm.userData.glb.userData.glowMats) wm.userData.glowMats = wm.userData.glb.userData.glowMats;
  const G = h.game; if (!G) return;
  const mode = (h.cannon && h.cannon.index) ? ['pulse', 'rockets', 'emp', 'cal50'][h.cannon.index()] : 'pulse';
  pulseCannon(wm.userData.glb, mode || 'pulse', (G.recoil || 0) > 0.15, G.time || 0);
}
function persistRun() {
  if (!handle || !handle.game) return;
  const canvas = handle.renderer && handle.renderer.domElement;
  writeSave(Object.assign(captureRun(handle), { thumb: thumbFromCanvas(canvas), playTime: handle.game.time || 0 }));
}
function startAt(index, resume) {
  hideCard(); if (FRONT) FRONT.hide();
  if (handle) { persistRun(); ATMOS.stop(); JUICE.detach(); try { handle.destroy(); } catch (e) {} handle = null; }
  const vm = CFG.viewModel;                                   // Pro's own arm cannon as the first-person Pulse Cannon
  const project = { name: CFG.name, levels: LEVELS, models: vm ? { [vm.slot]: Object.assign({}, vm, { src: new URL(vm.src, import.meta.url).href }) } : {} };  // src made absolute; len/flip/off size and aim it
  if (RESCUE) RESCUE.prepare({ saved: resume || loadSave() });
  handle = RT.play(host, project, {
    level: index,                                             // chapter to open
    autoPlay: true,                                           // 2.1: Deploy on the briefing starts the chapter; skip the engine's extra player-model start screen
    assetBase: '../',                                         // shared enemy/prop models + music live one folder up
    gameName: 'Pro',                                          // 1.5.1: engine screens say Pro / DMB Tech 1, never the editor's name
    exitGate,                                                 // our per-level seal (see above)
    ringShots: true,                                          // Pro's cannon fires glowing cyan energy rings
    cannon: CFG.cannon || null,                               // 2.0 r2: one arm cannon, four modes (PULSE / ROCKETS / EMP / .50 CAL), no other guns
    checkpoints: CFG.checkpoints || null,                     // 2.0 r2: mid-chapter checkpoints (Retry from checkpoint on death)
    tactics: CFG.tactics || null,                             // 2.0 r2: cover / peek, flanking pairs, frags at campers, fall back, barks
    offHand: 1,                                               // 1.6.2: the arm cannon is his right arm; every other weapon is held left-handed
    musicNote: "Darcy D. Demby's tracks © DembySoftwareSystems, used in Pro with permission. Other tracks: CC0 or CC BY 4.0 (Kevin MacLeod, Shane Ivers, cinameng, Tsorthan Grove); see CREDITS.",   // 1.6.6: the list now mixes Darcy's songs with CC0 / CC BY tracks, each credited in the player
    musicShuffle: true,                                       // 1.6.6: shuffled rotation: Darcy's songs about 1 in 4-5, never the same track twice in a row
    quitLabel: 'Quit to Title',
    lively: true,                                             // 1.6.3: every enemy strides / hovers / recoils / flashes (no cardboard cut-outs)
    pack: CFG.pack || { inventory: false, regen: false },    // 1.6.3: points / score only (campaign.json can turn regen or the Pack on)
    safeSpawn: CFG.safeSpawn || { grace: 4 },                 // 1.6.3: start every chapter out of sight with a short "get ready" window
    toughness: CFG.toughness || null,                         // 1.6.4: Pro's harder campaign (HP / damage / fire rate / reactions, ramping per chapter)
    post: { grade: gradeFor(index) }, ...lookOpts(),         // 2.1: calmer grain + soft wall AO + lighter texture grime (campaign.json "look")
    perLevel: i => ({ lighting: CFG.lighting ? Object.assign({}, CFG.lighting, (CFG.levels[i] || {}).lighting || {}) : null, grade: gradeFor(i) }),   // 2.0: chapter 7's lighting also applies when you walk in from chapter 6   // 2.0: DMB Tech 1 1.4.0 post stack + wall-base AO (Low quality turns the post stack off)
    lighting: CFG.lighting ? Object.assign({}, CFG.lighting, CFG.levels[index].lighting || {}) : null,   // 1.6.4: brighter ambient, bounce, fixtures and glowing accents (a chapter can tune its own)
    pauseExtras: [{ id: 'install', label: isInstalled() ? 'App installed · offline status' : 'Download / Install App' }, { id: 'promusic', label: 'Pro Music' }],
    onMenu: id => { if (id === 'install') installClick(); if (id === 'promusic' && MUSIC) MUSIC.open(); },
    onQuit: () => { persistRun(); ATMOS.stop(); MAP.stop(); if (handle) { JUICE.detach(); handle.destroy(); handle = null; } titleCard(); },
    onEvent: (ev, arg) => { trackRun(ev); JUICE.onEvent(ev, arg); IMPACT.event(ev, arg, handle); if (RESCUE) RESCUE.event(ev, arg, handle); if (MUSIC) MUSIC.onEvent(ev); if (ev === 'hit') ION.onHit(arg); if (ev === 'tick') visualTick(index, arg); if (ev === 'checkpoint') persistRun(); if (ev === 'won') { ATMOS.stop(); persistRun(); levelDone(arg); } },  // 'won' fires when you step on an open exit pad
    suitUnlocks: (loadSave().unlocks || []),
    lookAdd: gyroLook                                          // 3.0 rc2: gyro fine aim, or nothing if gyro is off
  });
  JUICE.attach(handle, host.querySelector('.dfg-root') || host);   // Pro HUD + feel layer for this run
  IMPACT.bind(handle, LOOK.tier(handle) === 'lo');
  if (RESCUE) RESCUE.bind(handle, { saved: loadSave() });
  MAP.bind(handle);
  ION.bind(handle, host.querySelector('.dfg-root') || host, { cfg: CFG.ionWave, versus: false }); // meters reset; nothing about them is saved
  writeSave({ level: index, done: false });                   // remember the chapter you are on
  if (resume && resume.checkpoint && handle.checkpoint && handle.checkpoint.restore) {
    try { handle.checkpoint.restore(resume.checkpoint); handle.begin(); } catch (e) {}
  }
  if (resume && resume.suit && RT.S) { RT.S.playerModel = resume.suit; RT.saveSettings && RT.saveSettings(); }
  if (resume && resume.difficulty && RT.S) { RT.S.difficulty = resume.difficulty; RT.saveSettings && RT.saveSettings(); }
}
function chapterStats() {                                    // 1.6.3: points / score for the summary cards
  const G = handle && handle.game; if (!G) return [];
  const t = Math.round(G.time || 0), out = [['Score', (G.points || 0).toLocaleString()]];
  if (G.clearBonus) out.push(['Clear bonus', '+' + G.clearBonus.toLocaleString()]);
  out.push(['Kills', (G.kills || 0) + ' / ' + (G.totalEnemies || 0)], ['Time', Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0')]);
  return out;
}
function levelDone(i) {
  const next = i + 1, G = handle && handle.game;
  const rc = RESCUE ? RESCUE.chapterCounts(i, G) : { n: 0, total: 0 };
  const r = { index: i, name: CFG.levels[i].name, after: CFG.levels[i].after, time: G ? G.time : 0, kills: G ? G.kills || 0 : 0, total: G ? G.totalEnemies || 0 : 0,
    shots: RUN.shots, hitShots: RUN.hitShots, score: G ? G.points || 0 : 0, hp: G ? G.hp : 0, prisonersN: rc.n, prisonersT: rc.total };
  const g = gradeOf(r), slug = slugOf(i), sv = loadSave(), prev = (sv.grades || {})[slug];
  const RANK = { S: 5, A: 4, B: 3, C: 2, D: 1 };
  const best = prev && RANK[prev] >= RANK[g.letter] ? prev : g.letter;
  markCleared(i); writeSave({ grades: { [slug]: best } });
  const hi = SCORES.recordChapter(activeIndex(), slug, { score: r.score, time: r.time, prisoners: r.prisonersN }); // local bests for this slot
  const high = (hi.newScore || hi.qualifiesTop) ? { score: r.score, kind: 'chapter', difficulty: RT.S.difficulty || 'normal' } : null; // prompt only on a new best or a Top 10 place
  if (next >= LEVELS.length) {                                  // the Minotaur is dead: results, then the broadcast and the credits
    writeSave({ level: i, done: true });
    return FRONT.results(Object.assign(r, { best, high, scores: SCORES, onNext: () => endingCard(), onTitle: quitToTitle }));
  }
  writeSave({ level: next, done: false });                    // a reload now resumes at the next chapter
  const nx = CFG.levels[next];
  FRONT.results(Object.assign(r, { best, high, scores: SCORES, nextName: nx.name, nextBrief: nx.brief, onTitle: quitToTitle, onNext: () => {
    const b = host.querySelector('[data-a="next"]');         // the engine's own "Next level" button keeps your guns and ammo
    if (b) b.click(); else startAt(next);                    // fallback: open the next map fresh
  } }));
}
function quitToTitle() { if (handle) { ATMOS.stop(); JUICE.detach(); try { handle.destroy(); } catch (e) {} handle = null; } titleCard(); }
function endingCard() {
  hideCard();
  if (handle) { ATMOS.stop(); JUICE.detach(); try { handle.destroy(); } catch (e) {} handle = null; }
  const s = loadSave(), g = s.grades || {};
  const letters = Object.values(g), rank = { S: 5, A: 4, B: 3, C: 2, D: 1 };
  const avg = letters.length ? letters.reduce((a, l) => a + (rank[l] || 1), 0) / letters.length : 0;
  const overall = avg >= 4.5 ? 'S' : avg >= 3.5 ? 'A' : avg >= 2.5 ? 'B' : avg >= 1.5 ? 'C' : letters.length ? 'D' : '—';
  const camp = SCORES.recordCampaign(activeIndex(), s.score || 0); // best full-campaign score for this slot
  FRONT.ending(CFG.ending, [['Chapters', (s.cleared || []).length + ' / ' + CFG.levels.length], ['Campaign grade', overall], ['Difficulty', (RT.S.difficulty || 'normal').toUpperCase()], ['Score', String(s.score || 0)]], titleCard, (camp.newCampaign || camp.qualifiesTop) ? { score: s.score || 0, kind: 'campaign', difficulty: RT.S.difficulty || 'normal', scores: SCORES } : null);
}
function titleCard() {
  closeLobbyUi(); hideCard();
  FRONT.main();
  if (location.hash === '#multiplayer' && !window.PRO_MP_OPENED) {
    window.PRO_MP_OPENED = true;
    try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {}
    openMultiplayer();
  }
}

// 1.6.3 Install button (title card, splash corner and the pause menu): the browser's one-tap dialog when it offered one,
// otherwise a friendly sheet with this browser's steps, an "Install to Home Screen" button and the offline-ready badge.
async function installClick() {
  installSheet();                                                            // 1.6.4: the sheet opens first and checks for the latest version
  if (!isInstalled() && canPrompt()) {                                       // the browser's own one-tap dialog (still inside this tap)
    const r = await promptInstall();
    installSheet(r === 'accepted' ? 'Installing Pro…' : undefined);
  }
}
function installSheet(head) {
  let m = $('install-sheet');
  if (!m) {
    m = document.createElement('div'); m.id = 'install-sheet'; m.className = 'isheet'; m.setAttribute('role', 'dialog'); m.setAttribute('aria-modal', 'true');
    m.innerHTML = '<div class="isheet-box"><button class="isheet-x" aria-label="Close">×</button>'
      + '<img src="assets/icon-192.png" alt="" class="isheet-ico"><div class="isheet-k">PRO · BUILT WITH DMB TECH 1 AND RETROENGINE</div><h2></h2>'
      + '<ol class="isheet-steps"></ol>'
      + '<div class="isheet-ver wait"><i></i><span>Checking for the latest version…</span><button data-ib="check" class="mini">Check again</button><button data-ib="update" class="upd">Update now</button></div>'
      + '<div class="isheet-off"><i></i><span></span></div>'
      + '<div class="isheet-btns"><button class="pri" data-ib="go"></button><button data-ib="close">Not now</button></div></div>';
    m.addEventListener('click', ev => {                                      // tap outside the box or × / Not now closes it
      ev.stopPropagation();                                                  // never reaches the splash's tap-to-continue
      const b = ev.target.closest('button');
      if (ev.target === m || (b && (b.classList.contains('isheet-x') || b.dataset.ib === 'close'))) return closeSheet();
      if (b && b.dataset.ib === 'go') sheetGo();
      if (b && b.dataset.ib === 'check') refreshVersion();
      if (b && b.dataset.ib === 'update') { b.disabled = true; b.textContent = 'Updating…'; updateNow(m.dataset.latest); }
    });
    document.body.appendChild(m);
  }
  const inst = isInstalled();
  m.querySelector('h2').textContent = head || (inst ? 'Pro is installed' : 'Install Pro');
  const ol = m.querySelector('.isheet-steps'); ol.innerHTML = '';
  const steps = inst ? ['You are playing the installed app.', 'Open it any time from your home screen / desktop.']
    : canPrompt() ? ['Tap “Install to Home Screen” below.', 'Pro opens full screen from its own icon.'] : installSteps();
  steps.forEach(t => { const li = document.createElement('li'); li.textContent = t; ol.appendChild(li); });
  const go = m.querySelector('[data-ib="go"]');
  go.textContent = inst ? 'Done' : 'Install to Home Screen';
  go.dataset.mode = inst ? 'done' : canPrompt() ? 'prompt' : 'steps';
  m.classList.add('on');
  refreshOffline(); refreshVersion();
  window.PRO_INSTALL_SHEET = { open: true, steps, mode: go.dataset.mode };   // test hook
}
async function sheetGo() {
  const go = $('install-sheet').querySelector('[data-ib="go"]');
  if (go.dataset.mode === 'prompt') { const r = await promptInstall(); if (r === 'accepted') { installSheet('Installing Pro…'); return; } installSheet(); return; }
  if (go.dataset.mode === 'steps') { const ol = $('install-sheet').querySelector('.isheet-steps'); ol.classList.remove('flash'); void ol.offsetWidth; ol.classList.add('flash'); return; }   // point at the steps
  closeSheet();
}
function closeSheet() { const m = $('install-sheet'); if (m) m.classList.remove('on'); if (window.PRO_INSTALL_SHEET) window.PRO_INSTALL_SHEET.open = false; }
// 1.6.4: the live version check (fresh version.json from the server vs the code running now).
let verBusy = null;
function refreshVersion() {
  const m = $('install-sheet'); if (!m) return Promise.resolve();
  if (verBusy) return verBusy;
  const box = m.querySelector('.isheet-ver'), txt = box.querySelector('span'), upd = box.querySelector('[data-ib="update"]');
  box.className = 'isheet-ver wait'; txt.textContent = 'Checking for the latest version…'; upd.disabled = false; upd.textContent = 'Update now';
  window.PRO_VERSION_CHECK = { state: 'checking', running: APP_VERSION };
  verBusy = checkLatest().then(v => {
    verBusy = null;
    if (v.state === 'current') { box.className = 'isheet-ver ok'; txt.textContent = 'Up to date · v' + v.running + (v.engine ? ' · DMB Tech 1 ' + v.engine : ''); }
    else if (v.state === 'update') { box.className = 'isheet-ver upd'; txt.textContent = 'Update available · v' + v.latest + ' (you have v' + v.running + ')'; m.dataset.latest = v.latest; }
    else { box.className = 'isheet-ver no'; txt.textContent = 'Can’t reach the server right now · running v' + v.running; }
    window.PRO_VERSION_CHECK = Object.assign({ text: txt.textContent }, v);   // test hook
  });
  return verBusy;
}
// The offline badge: green "Offline ready" once the service worker holds the engine, the campaign and some maps.
async function refreshOffline() {
  const m = $('install-sheet'); if (!m) return;
  const box = m.querySelector('.isheet-off'), txt = box.querySelector('span');
  const st = await offlineStatus();
  const total = CFG ? CFG.levels.length : 10;
  let cls = 'wait', msg;
  if (st.sw === 'none') { cls = 'no'; msg = 'Offline play needs the https page (open the online link once).'; }
  else if (st.sw === 'starting') msg = 'Saving an offline copy… (ready after this load)';
  else if (st.core && st.maps >= total) { cls = 'ok'; msg = 'Offline ready · all ' + total + ' chapters saved (' + st.files + ' files)'; }
  else if (st.core) { cls = 'ok'; msg = 'Offline ready · ' + st.maps + '/' + total + ' chapter maps saved (' + st.files + ' files)'; }
  else msg = 'Saving an offline copy… ' + (st.files || 0) + ' files so far';
  box.className = 'isheet-off ' + cls; txt.textContent = msg;
  window.PRO_OFFLINE = Object.assign({ state: cls, msg }, st);              // test hook
}
// 2.4 secret codes. Darcy: change a code here. The UI never prints these values.
// Each entry is code -> effect. Add more rows later; trySkip looks the typed code up in this table.
const SECRET_CODES = {
  '0451': { effect: 'unlockAllFloors', label: 'All floors open' }   // player's asset number in the story
};
// 1.6.7: hashed chapter-skip codes (SHA-256 of the uppercase password). No plaintext in this file.
const SKIP = {
  '0d621abdf45b65adfe3907d70169fc838c3a957e013819664526fc542b796900': 1,
  'c16233f80f5840abfbd25e0b81b80371e25fe8a0aac977698fd30f4241ce0a4b': 2,
  '1faf1c435d23b581f1beb4822c8d0e75e63e2ab3c37218f510100a8f89907638': 3,
  '363f7714f9be3795683118e90eb8f8fa4a48f99c3e7ffe0d9ace95fe996d4215': 4,
  'fcb3686e32f940c1539baf063256cbd17bc6b020b2054e38c7e27f7f0503872b': 5,
  '1b4184d7d967203870e9a07aeb9fe426044813ce34417405d7580614ec053c17': 6,
  'd9d5bafc76043f5cac9a5cc870aa245aac8e3b7316e331422eb010a4cd587984': 7,
  'c651874aed776ae74ab9ec8b0fe6d435f4d150f68bff33b6f11cf98183d34d0b': 8,
  'cc4730ac2a9d8174afbf5a3d903b56febb3eed39dec3c855da90b752caa251fc': 9
};
async function hashSkip(s) {
  const v = String(s || '').trim().toUpperCase().replace(/\s+/g, '');
  if (!v || !crypto.subtle) return '';
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(v));
  return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
}
function secretKey(raw) { return String(raw || '').trim().toUpperCase().replace(/\s+/g, ''); }
function applySecret(effect, on) {
  const s = loadSave();
  const secrets = Object.assign({}, s.secrets || {});
  if (on) secrets[effect] = true; else delete secrets[effect];
  writeSave({ secrets });   // do not raise farthest: turning the unlock off must lock uncleared floors again
  return secrets;
}
async function trySkip(raw, msgEl) {
  const typed = secretKey(raw);
  const row = SECRET_CODES[typed] || SECRET_CODES[String(raw || '').trim()];
  if (row) {
    applySecret(row.effect, true);
    if (msgEl) msgEl.textContent = 'ACCESS GRANTED · ' + row.label;
    return { ok: true, secret: true, effect: row.effect, label: row.label };
  }
  const hex = await hashSkip(raw);
  if (SKIP[hex] == null) { if (msgEl) msgEl.textContent = 'ACCESS DENIED'; return false; }
  const index = SKIP[hex];
  writeSave({ level: index, done: false, farthest: index });
  if (msgEl) msgEl.textContent = '';
  briefCard(index);
  return true;
}
// 1.6.7: Multiplayer stays on this page (DMB Tech 1 + the /ws relay). Never open the editor.
let MP = null, lobbyOpen = false;
function closeLobbyUi() {
  const host = $('mp-lobby-host');
  if (host) { host.classList.remove('on'); host.innerHTML = ''; }
  lobbyOpen = false;
  if (MP && MP.teardown) { try { MP.teardown(); } catch (e) {} }
}
function proLevelList() {
  return (CFG.levels || []).map((lv, k) => ({ id: 'l' + k, name: 'Ch ' + (k + 1) + ' · ' + String(lv.name || '').replace(/^\d+ · /, '') }));
}
function ensureMp() {
  if (MP) return MP;
  const hostNeed = $('mp-lobby-host');
  if (!hostNeed) return null;
  MP = installMultiplayer({
    RT, pro: true, toast: (m) => { try { console.info('Pro MP', m); } catch (e) {} },
    getProject: () => ({ name: CFG.name, levels: LEVELS }),
    proLevelList: proLevelList(),
    playtest: (idx, extra) => startAtMp(idx, extra || {}),
    stopPlaytest: () => { JUICE.detach(); if (handle) { try { handle.destroy(); } catch (e) {} handle = null; } },
    getPlayHandle: () => handle,
    onLobbyClose: () => { closeLobbyUi(); titleCard(); },
    onPlayStart: (h, socket) => {
      const root = (h && h.root) || host.querySelector('.dfg-root') || host;
      JUICE.attach(h, root);
      const nameOf = (id) => {
        if (!socket) return 'Player';
        if (id === socket.id) return 'You';
        const peers = (socket.getPeers && socket.getPeers()) || [];
        const p = peers.find(x => x.id === id);
        return (p && p.name) || 'Player';
      };
      JUICE.setNet({
        getPeers: () => (socket && socket.getPeers && socket.getPeers()) || [],
        sendChat: (text) => { if (socket && socket.sendChat) socket.sendChat(text); }
      });
      if (socket && socket.on) socket.on('chat', msg => JUICE.onChat(nameOf(msg.id), msg.text));
    },
    playExtras: (idx) => {
      const lv = CFG.levels[idx] || {};
      return {
        toughness: CFG.toughness || null,
        cannon: CFG.cannon || null,                           // the same one-cannon kit in multiplayer
        tactics: CFG.tactics || null,                         // 2.0 r3: the same soldier tactics in co-op (each client already runs the room's enemies; kills sync through ehit)
        lighting: CFG.lighting ? Object.assign({}, CFG.lighting, lv.lighting || {}) : null,
        post: { grade: gradeFor(idx) }, ...lookOpts(),            // 2.1: the same cleaner look in multiplayer
        musicNote: "Darcy D. Demby's tracks © DembySoftwareSystems, used in Pro with permission. Other tracks: CC0 or CC BY 4.0 (Kevin MacLeod, Shane Ivers, cinameng, Tsorthan Grove); see CREDITS.",
        onQuit: () => { ATMOS.stop(); JUICE.detach(); if (handle) { try { handle.destroy(); } catch (e) {} handle = null; } closeLobbyUi(); titleCard(); }
      };
    },
    playerCap: (loadSave().mp && loadSave().mp.players) || 8,
    defaultLevel: (() => { const s = loadSave(); const i = s.mp && s.mp.slug ? indexOfSlug(s.mp.slug) : s.level; return 'l' + Math.max(0, i); })(),
    defaultMode: (loadSave().mp && loadSave().mp.mode) || 'coop',
    onPlayerCap: n => writeSave({ mp: { players: n } })
  });
  return MP;
}
function startAtMp(index, extra) {
  hideCard(); if (FRONT) FRONT.hide();
  if (handle) { ATMOS.stop(); JUICE.detach(); try { handle.destroy(); } catch (e) {} handle = null; }
  const vm = CFG.viewModel;
  const project = { name: CFG.name, levels: LEVELS, models: vm ? { [vm.slot]: Object.assign({}, vm, { src: new URL(vm.src, import.meta.url).href }) } : {} };
  const lv = CFG.levels[index] || {};
  if (RESCUE) RESCUE.prepare({ saved: loadSave(), coop: !!(extra && extra.coop), versus: !!(extra && extra.multiplayer && !extra.coop) });
  handle = RT.play(host, project, Object.assign({
    level: index, assetBase: '../', gameName: 'Pro', exitGate, ringShots: true, offHand: 1, lookAdd: gyroLook,
    musicNote: "Darcy D. Demby's tracks © DembySoftwareSystems, used in Pro with permission. Other tracks: CC0 or CC BY 4.0 (Kevin MacLeod, Shane Ivers, cinameng, Tsorthan Grove); see CREDITS.",
    musicShuffle: true, quitLabel: 'Quit to Title', lively: true,
    pack: CFG.pack || { inventory: false, regen: false },
    safeSpawn: CFG.safeSpawn || { grace: 4 },
    toughness: CFG.toughness || null,
    post: { grade: gradeFor(index) }, ...lookOpts(),
    perLevel: i => ({ lighting: CFG.lighting ? Object.assign({}, CFG.lighting, (CFG.levels[i] || {}).lighting || {}) : null, grade: gradeFor(i) }),
    lighting: CFG.lighting ? Object.assign({}, CFG.lighting, lv.lighting || {}) : null,
    pauseExtras: [{ id: 'install', label: isInstalled() ? 'App installed · offline status' : 'Download / Install App' }, { id: 'promusic', label: 'Pro Music' }],
    onMenu: id => { if (id === 'install') installClick(); if (id === 'promusic' && MUSIC) MUSIC.open(); },
    onQuit: () => { ATMOS.stop(); MAP.stop(); JUICE.detach(); if (handle) { try { handle.destroy(); } catch (e) {} handle = null; } closeLobbyUi(); titleCard(); },
    onEvent: (ev, arg) => {
      JUICE.onEvent(ev, arg); IMPACT.event(ev, arg, handle); if (RESCUE) RESCUE.event(ev, arg, handle); if (MUSIC) MUSIC.onEvent(ev);       if (ev === 'hit') ION.onHit(arg); if (ev === 'tick') visualTick(index, arg); if (ev === 'won') { ATMOS.stop(); markCleared(index); }
      // 2.0 r3: drive the room like the editor does. Pro never forwarded these, so the Ready countdown never reached FIGHT!,
      // poses only moved on the relay's own messages, and co-op kills / rockets / boss moves never reached the other players.
      if (!MP || !extra || !(extra.multiplayer || extra.coop)) return;
      if (ev === 'tick' || ev === 'idle') { if (MP.tick) MP.tick(arg); }
      else if ((ev === 'proj' || ev === 'grenade' || ev === 'boom' || ev === 'boss_warp' || ev === 'boss_rise' || ev === 'boss_pose' || ev === 'boss_hit' || ev === 'ehit') && MP.engineEvent) MP.engineEvent(ev, arg);
    },
    suitUnlocks: (loadSave().unlocks || [])
  }, extra || {}));
  writeSave({ mp: { slug: slugOf(index), mode: extra && extra.coop ? 'coop' : (extra && extra.multiplayer ? 'pvp' : (loadSave().mp || {}).mode) }, farthest: index });
  JUICE.attach(handle, host.querySelector('.dfg-root') || host);
  MAP.bind(handle);
  const versus = !!(extra && extra.multiplayer && !extra.coop); // deathmatch
  ION.bind(handle, host.querySelector('.dfg-root') || host, { cfg: CFG.ionWave, versus: versus && !(CFG.ionWave && CFG.ionWave.deathmatch) }); // co-op on, deathmatch off
  ION.setSend(fx => { const s = MP && MP.session; if (s && s.mp && s.mp.sendFx) s.mp.sendFx(fx); }); // teammates see burst and shield FX
  if (RESCUE) {
    RESCUE.bind(handle, { saved: loadSave(), coop: !!(extra && extra.coop), versus: !!(extra && extra.multiplayer && !extra.coop) });
    RESCUE.setSend(fx => { const s = MP && MP.session; if (s && s.mp && s.mp.sendFx) s.mp.sendFx(fx); });
  }
  return handle;
}
function openMultiplayer() {
  hideCard(); if (FRONT) FRONT.hide();
  const box = $('mp-lobby-host'); if (!box) return;
  box.classList.add('on'); lobbyOpen = true;
  const api = ensureMp();
  if (api && api.openLobby) api.openLobby();
}

// Title card is on screen and install state changed (prompt became available / app got installed): redraw it.
onInstallChange(() => { if (FRONT && FRONT.screen === 'main') FRONT.main(); });
function briefCard(index) { hideCard(); FRONT.brief(index); }        // 2.0: the briefing is part of Pro's front end

/* ---------- 1.6.0: Pro's own enemies (only this page's DMB Tech 1 runtime knows them) ---------- */
function registerProEnemies() {
  for (const [id, d] of Object.entries(CFG.enemies || {})) {
    const def = Object.assign({}, d); delete def.model;      // stats only; the model goes in the asset pack
    RT.registerEnemy(Object.assign({ id }, def));             // e.g. trooper: lift 0.42 = floats, proj 'redring' = crimson rings
    if (d.model) RT.ASSET_PACK['enemy_' + id] = Object.assign({}, d.model);  // src is relative to assetBase '../'
  }
  // 1.6.2: stock enemies get Pro's powers (soldiers shoot blue lightning, turrets fire lasers, ball walkers slam floor waves).
  // RT is Pro's own runtime copy, so the editor's enemies never change.
  for (const [id, mod] of Object.entries(CFG.enemyMods || {})) if (id[0] !== '_' && RT.ENEMY_DEFS[id]) Object.assign(RT.ENEMY_DEFS[id], mod);
  // 2.1: a retired enemy that still turns up (a multiplayer map, a future map) wears its replacement's model, never the old eyeball walker.
  for (const [from, to] of Object.entries(CFG.retire || {})) if (from[0] !== '_' && RT.ASSET_PACK['enemy_' + to]) RT.ASSET_PACK['enemy_' + from] = Object.assign({}, RT.ASSET_PACK['enemy_' + to]);
  if (!RT.PROP_DEFS.pro_prop) RT.PROP_DEFS.pro_prop = { name: 'Community model', solid: 0.3 };  // slot used by chapter 6
  // 1.6.6: set dressing (benches, counters, vending machines...). Registered at runtime, so the editor's palette never sees them.
  for (const [id, d] of Object.entries(CFG.props || {})) {
    if (id[0] === '_') continue;
    RT.PROP_DEFS[id] = { name: d.name, solid: d.solid, hp: d.hp };
    if (d.model) RT.ASSET_PACK['prop_' + id] = Object.assign({}, d.model);   // src is relative to assetBase '../'
  }
  // 1.6.2: Pro's own music list (1.6.6: Darcy's three flagged rare + 10 CC0 / CC BY tracks).
  // This runtime has its own MUSIC_TRACKS array, so the editor's CC BY list is untouched.
  const proTracks = ((CFG.music && CFG.music.tracks) || []).map(t => Object.assign({}, t));   // copies, in campaign.json order
  if (proTracks.length) RT.MUSIC_TRACKS.splice(0, RT.MUSIC_TRACKS.length, ...proTracks);       // replace the list in place (the runtime holds this array)
}
// Swap stock enemies for Pro's: every Nth one, plus the N nearest the start (so you meet them right away).
function swapEnemies(level, rules) {
  const sp = level.spawn || { x: 0, y: 0 };
  for (const r of rules) {
    const list = level.ents.filter(e => e.t === 'enemy' && e.s === r.from)
      .sort((a, b) => Math.hypot(a.x - sp.x, a.y - sp.y) - Math.hypot(b.x - sp.x, b.y - sp.y));   // nearest first
    list.forEach((e, i) => { if (i < (r.nearest || 0) || i % (r.every || 1) === (r.every > 1 ? r.every - 1 : 0)) e.s = r.to; });
  }
}
// Asset hooks: if a file exists in pro/assets/, use it for that slot (e.g. pro_minotaur.glb for the shrine boss).
async function applyAssetHooks() {
  const hooks = Object.entries(CFG.assetHooks || {}).filter(([k, v]) => k[0] !== '_' && v.enabled !== false);   // 1.6.2: disabled hooks are not even asked for (no 404)
  await Promise.all(hooks.map(async ([slot, spec]) => {
    try { const r = await fetch('../' + spec.src, { method: 'HEAD' }); if (!r.ok) return; } catch (e) { return; }   // not dropped in yet
    RT.ASSET_PACK[slot] = Object.assign({}, RT.ASSET_PACK[slot] || {}, spec);
    (window.PRO_HOOKS = window.PRO_HOOKS || []).push(slot);   // test hook: which drop-ins are live
  }));
}

/* ---------- splash screen + boot: read campaign.json, fetch each map, warm Pro's models ---------- */
const splash = $('splash');
let loaded = 0, total = 1;                                    // loading-bar counters (total grows once we know the maps)
let filesReady = false, sprayed = false;                      // "tap to continue" needs both
// Splash part 1: spray-paint the title right away, then show the engine badge.
const spray = sprayTitle($('sp-spray'), { duration: 2600 });
spray.done.then(() => { sprayed = true; splash.classList.add('sprayed'); maybeReady(); });
// Splash part 2: swap the still image for the live spinning suit with the ion charge in his cannon.
const splashViewer = mountPro($('sp-3d'), { spin: 0.55, charge: true });
splashViewer.ready.then(ok => { if (ok) splash.classList.add('live'); });   // if the GLB fails, the still image stays
function tick(label) {                                        // one file finished: move the bar and say what loaded
  loaded++; $('sp-fill').style.width = Math.round(100 * loaded / total) + '%';
  if (label) $('sp-status').textContent = 'LOADING ' + label.toUpperCase() + '…';
}
function maybeReady() { if (filesReady && sprayed) splashReady(); }  // paint done AND files loaded
// 1.6.3: the splash's install chip (top-right). Its tap never counts as "tap to continue".
const spInstall = $('sp-install');
if (spInstall) {
  if (isInstalled()) spInstall.innerHTML = '<i>✓</i>Installed · offline';
  ['pointerdown', 'click'].forEach(t => spInstall.addEventListener(t, ev => ev.stopPropagation()));
  spInstall.addEventListener('click', () => installClick());
}
function splashReady() {                                      // everything loaded: wait for a tap
  if (splash.classList.contains('ready')) return;             // only once
  splash.classList.add('ready'); $('sp-fill').style.width = '100%';
  $('sp-status').textContent = 'TAP TO CONTINUE';
  splash.addEventListener('click', () => {                    // the tap also unlocks sound on phones
    splash.classList.add('gone');                             // fade out (CSS), then remove it from view
    setTimeout(() => { splash.style.display = 'none'; splashViewer.dispose(); }, 450);  // free the splash's 3D view
    if (spInstall) spInstall.classList.add('gone');           // the title card has its own Install button
    titleCard();                                              // straight to the campaign menu
  }, { once: true });
  window.PRO_SPLASH_READY = true;                             // test hook
}
async function boot() {
  try {
    CFG = await (await fetch('campaign.json?v=3.0.0-rc2', { cache: 'no-store' })).json();
    dropOldSaves();                                           // 1.6.1: forget the pre-1.6.1 save (wrong chapter index)
    registerProEnemies();                                     // 1.6.0: troopers + Dystopia drones, Pro's runtime only
    RESCUE = installRescue({ RT, cfg: CFG, save: { load: () => loadSave(), write: s => writeSave(s) } });
    MUSIC = installMusicHost({ cfg: () => CFG, handle: () => handle });
    FRONT = installFront({ RT, version: CFG.version, cfg: () => CFG, save: () => loadSave(), write: s => writeSave(s), slugOf, isInstalled,
      onSetting: (k, v) => { if (k === 'touchLayout') document.body.classList.toggle('lefty', v === 'lefty'); },
      slots: {
        list: () => listSlots(),
        pick: (i, mode) => {
          setActive(i);
          if (mode === 'new') { deleteSlot(i); writeSlot(i, { slug: slugOf(0), difficulty: RT.S.difficulty, suit: RT.S.playerModel || 'pro_cyan' }); briefCard(0); }
          else { const s = readSlot(i); if (!s) return briefCard(0); if (s.difficulty) RT.S.difficulty = s.difficulty; if (s.suit) RT.S.playerModel = s.suit; briefCard(indexOfSlug(s.slug) < 0 ? 0 : indexOfSlug(s.slug)); }
        },
        remove: i => { deleteSlot(i); if (activeIndex() === i) writeSave({ level: 0, done: false, cleared: [], farthest: 0 }); }
      },
      act: { deploy: i => { const s = loadSave(); startAt(i, s.checkpoint && indexOfSlug((s.checkpoint && CFG.levels[s.checkpoint.index] && slugOf(s.checkpoint.index)) || '') === i ? s : null); }, openMP: openMultiplayer, install: installClick, trySkip, preview: () => { location.href = 'preview.html'; }, ending: endingCard, music: () => MUSIC && MUSIC.open(), scores: () => SCORES, slot: () => activeIndex(), gyroEnable, gyroOff, gyroNote,
        secretList: () => Object.keys(SECRET_CODES).map(k => ({ effect: SECRET_CODES[k].effect, label: SECRET_CODES[k].label })),
        setSecret: (effect, on) => applySecret(effect, on) } });
    document.body.classList.toggle('lefty', RT.S.touchLayout === 'lefty');
    await applyAssetHooks();                                  // 1.6.0: drop-in Meshy models (minotaur, community prop)
    total = 1 + CFG.levels.length + 2;                        // campaign.json + each map + suit + cannon
    tick('campaign');
    LEVELS = await Promise.all(CFG.levels.map(async lv => {
      const r = await fetch('../maps/' + lv.file);            // the same .retro map files the game ships with
      if (!r.ok) throw new Error(lv.file + ' (' + r.status + ')');
      const level = RT.unpackLevel(await r.json()).level;     // DMB Tech 1's own .retro reader
      level.name = lv.name;                                   // show the chapter name in the HUD
      if (lv.swap) swapEnemies(level, lv.swap);               // put Pro's enemies into the stock maps
      if (CFG.retire) level.ents.forEach(e => { if (e.t === 'enemy' && CFG.retire[e.s]) e.s = CFG.retire[e.s]; });   // 2.1: no eyeball Heavy Walkers left anywhere (every one becomes a Ballisticus Sentinel)
      if (lv.add) level.ents.push(...lv.add.map(e => Object.assign({}, e)));   // 1.6.6: Pro's props and security guards (planned on flat, connected floor beside walls)
      if (lv.floorRetex) {                                      // 2.0 r2: swap floor textures (the shrine's pale marble -> dark veined stone)
        const m = lv.floorRetex; level.floor = level.floor.map(t => (t && m[t]) || t);
        if (m[level.props.floorTex]) level.props = Object.assign({}, level.props, { floorTex: m[level.props.floorTex] });
      }
      if (lv.track) level.props = Object.assign({}, level.props, { track: lv.track });   // e.g. Jungle Slap for the Minotaur
      if (lv.bossTrack) level.props = Object.assign({}, level.props, { bossTrack: lv.bossTrack });   // 1.6.2: Bass Angel takes over when you meet a boss
      (lv.nudge || []).forEach(n => level.ents.forEach(e => {  // move an entity a little, e.g. the tall Minotaur steps off his throne
        if (e.t === 'enemy' && e.s === n.s) { e.x += n.dx || 0; e.y += n.dy || 0; }
      }));
      tick(lv.name.replace(/^\d+ · /, ''));                  // e.g. "LOADING THE YARD…"
      return level;
    }));
    // Warm the browser cache with Pro's suit and cannon so the menu and first chapter open fast.
    await Promise.all(['assets/pro_suit.glb', CFG.viewModel.src].map(src =>
      fetch(src).then(r => r.arrayBuffer()).catch(() => null).then(() => tick(src.indexOf('cannon') >= 0 ? 'arm cannon' : 'suit'))));
    filesReady = true; $('sp-fill').style.width = '100%';
    if (!sprayed) $('sp-status').textContent = 'READY';      // still painting: wait for the last stroke
    maybeReady();
    // 2.3: if the live version.json is newer than this build, take the new service worker and reload.
    // An installed Fold app was keeping an old copy after earlier marble fixes.
    checkLatest().then(v => { if (v && v.state === 'update' && v.latest) updateNow(v.latest); }).catch(() => {});
  } catch (e) {
    splash.style.display = 'none';
    showCard({ kind: 'error', title: 'COULD NOT LOAD', lines: ['The game files did not load: ' + e.message, 'Check your connection and reload.'] });
  }
}
// Test hook for the automated checks (the game never reads it).
window.PRO_SPLASH = { spray, viewer: splashViewer };          // test hook: spray progress + charge level
window.PRO_UI = { get front() { return FRONT; }, main: () => FRONT.main(), chapters: () => FRONT.chapters(), options: () => FRONT.options(), brief: i => FRONT.brief(i), codes: () => FRONT.codes(), ending: () => endingCard(), credits: () => FRONT.credits(), scores: () => FRONT.scores(), results: r => FRONT.results(r), run: RUN };
window.PRO_CAMPAIGN = { installClick, levelDone, endingCard, installSheet, closeSheet, openMultiplayer, canPrompt, juice: JUICE, get handle() { return handle; }, get cfg() { return CFG; }, get levels() { return LEVELS; }, loadSave: () => loadSave(), startAt, startAtMp, titleCard, exitGate, trySkip, get mp() { return MP; }, get rescue() { return RESCUE; }, get map() { return MAP; }, get music() { return MUSIC; } };
boot();
