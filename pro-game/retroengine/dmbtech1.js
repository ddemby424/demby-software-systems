/* =====================================================================
   DMB Tech 1 v1.5.4 — standalone first-person engine for the browser.
   ES module. Peer dependency: Three.js r128 (do not bundle).
   See README.md for the public API, .retro format, and import map.
   DMB Tech 1 — Darcy D. Demby, Chief Software Architect,
   DembySoftwareSystems. Making cool tools with AI...
   ===================================================================== */
import * as THREE_NS from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { SkeletonUtils } from 'three/addons/utils/SkeletonUtils.js';
// Module namespace objects are immutable; the runtime attaches loaders on THREE like the classic build did.
const THREE = Object.assign({}, THREE_NS, { GLTFLoader, SkeletonUtils });

export const VERSION = '1.5.4';

export function createRuntime() {
'use strict';
const VERSION = '1.5.4';
const EYE = 0.62;            // eye height above the floor
const PLAYER_R = 0.22;       // player collision radius (in cells)
// Remote players: body height to match a real player's eye (EYE / 0.73, the Doom view-to-body ratio),
// (the old 1.28-1.4 m models were twice a player's real size, so a friend near a wall poked through it).
const REMOTE_BODY_H = 0.86;
const STEP_H = 0.36;         // max height you can walk up without jumping
const GRAV = 11;             // gravity (units / s^2)

/* ---------- small helpers ---------- */
const clamp = (v, a, b) => v < a ? a : (v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const rand = (a, b) => a + Math.random() * (b - a);
function seeded(seed) {             // repeatable random numbers (xorshift)
  let s = (seed >>> 0) || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}
function hexToRgb(h) { h = (h || '#888888').replace('#', ''); if (h.length === 3) h = h.split('').map(c => c + c).join(''); const n = parseInt(h, 16) || 0; return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
const esc0 = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));  // HTML-escape for early screens
function el(tag, cls, html) { const e = document.createElement(tag); if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; return e; }

/* ---------- settings (saved in the browser) ---------- */
const SETTINGS_KEY = 'retroengine.settings.v1';
// One-time migration: copy saves made under the old DOOMFORGE name to the new RetroEngine keys.
try { [['doomforge.settings.v2', SETTINGS_KEY], ['doomforge.autosave.v2', 'retroengine.autosave.v1'], ['doomforge.slots.v2', 'retroengine.slots.v1'], ['doomforge.seenHelp.v2', 'retroengine.seenHelp.v1']]
  .forEach(([o, n]) => { const v = localStorage.getItem(o); if (v !== null && localStorage.getItem(n) === null) localStorage.setItem(n, v); }); } catch (e) { /* storage blocked */ }
const DEFAULT_SETTINGS = { sens: 1.25, invertY: false, fov: 75, volume: 0.8, sfx: 0.9, music: 0.5, quality: 'auto', showFps: false, touchScale: 1.0, bob: true, difficulty: 'normal', haptics: true, aimAssist: 0.80, aimAssistMouse: false, playerModel: 'george' };
const S = Object.assign({}, DEFAULT_SETTINGS);
try {
  const saved = JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}');
  Object.assign(S, saved);
  // First 1.1.0 load: pick up the freer-movement and aim-assist defaults if this device still has the old 1.0.2 settings.
  if (saved.aimAssist === undefined) {
    S.aimAssist = 0.80;
    if (saved.sens === undefined || saved.sens === 1) S.sens = 1.25;
    if (saved.aimAssistMouse === undefined) S.aimAssistMouse = false;
  }
} catch (e) { /* private mode: keep defaults */ }
function saveSettings() { try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(S)); } catch (e) {} }
const QUALITY = {
  low:    { ratio: 0.6,  lights: 4, tex: 128, aa: false },
  medium: { ratio: 1.0,  lights: 6, tex: 256, aa: false },
  high:   { ratio: 1.75, lights: 8, tex: 256, aa: true }
};
// 'auto' picks a tier from the device, then the game adjusts render resolution live to hold the frame rate.
const AUTO_TIER = (function () {
  try {
    const mem = navigator.deviceMemory || 4, cores = navigator.hardwareConcurrency || 4;
    const coarse = !!(window.matchMedia && matchMedia('(pointer: coarse)').matches);
    if (mem <= 2 || cores <= 2 || (coarse && (mem <= 3 || cores <= 4))) return 'low';
    return coarse || cores < 8 ? 'medium' : 'high';
  } catch (e) { return 'medium'; }
})();
function Q() { return QUALITY[S.quality === 'auto' ? AUTO_TIER : S.quality] || QUALITY.medium; }
function hasWebGL() {
  try { const c = document.createElement('canvas'); return !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl') || c.getContext('experimental-webgl'))); }
  catch (e) { return false; }
}
const buzz = ms => { try { if (S.haptics && navigator.vibrate) navigator.vibrate(ms); } catch (e) {} };
const FS = {   // fullscreen with vendor prefixes; iPhone Safari has none, so the button hides there
  ok: () => !!(document.fullscreenEnabled || document.webkitFullscreenEnabled),
  el: () => document.fullscreenElement || document.webkitFullscreenElement || null,
  enter: e => { try { const r = (e.requestFullscreen || e.webkitRequestFullscreen).call(e); if (r && r.catch) r.catch(() => {}); } catch (x) {} },
  exit: () => { try { const r = (document.exitFullscreen || document.webkitExitFullscreen).call(document); if (r && r.catch) r.catch(() => {}); } catch (x) {} }
};

/* =====================================================================
   SOUND — everything is synthesized live with WebAudio (no audio files,
   so nothing copyrighted). Noise bursts = gunshots/explosions,
   oscillators = beeps, lasers and the ambient music drone.
   ===================================================================== */
const Sound = (function () {
  let ctx = null, master, sfxG, musG, noiseBuf, musicNodes = null, musicTimer = null;
  function init() {
    if (ctx) { if (ctx.state !== 'running') { try { const r = ctx.resume(); if (r && r.catch) r.catch(() => {}); } catch (e) {} } return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try { ctx = new AC(); } catch (e) { ctx = null; return; }
    master = ctx.createGain(); master.connect(ctx.destination);
    sfxG = ctx.createGain(); sfxG.connect(master);
    musG = ctx.createGain(); musG.connect(master);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    applyVolume();
  }
  function applyVolume() { if (!ctx) return; master.gain.value = S.volume; sfxG.gain.value = S.sfx; musG.gain.value = S.music * 0.35; }
  // Filtered noise burst with a fast-decay envelope
  function noise(dur, freq, q, gain, type, delay) {
    const t = ctx.currentTime + (delay || 0);
    const src = ctx.createBufferSource(); src.buffer = noiseBuf;
    const f = ctx.createBiquadFilter(); f.type = type || 'lowpass'; f.frequency.value = freq; f.Q.value = q || 1;
    const g = ctx.createGain(); g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(f); f.connect(g); g.connect(sfxG);
    src.start(t, Math.random()); src.stop(t + dur + 0.05);
  }
  // Oscillator sweep from f0 to f1
  function tone(dur, f0, f1, type, gain, delay) {
    const t = ctx.currentTime + (delay || 0);
    const o = ctx.createOscillator(); o.type = type || 'square';
    o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    const g = ctx.createGain(); g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(sfxG); o.start(t); o.stop(t + dur + 0.05);
  }
  function play(name, vol) {
    if (!ctx || ctx.state !== 'running') return;
    const v = vol === undefined ? 1 : vol;
    if (v < 0.02) return;
    switch (name) {
      case 'pistol': noise(0.18, 2200, 0.7, 0.5 * v); tone(0.08, 300, 60, 'square', 0.18 * v); break;
      case 'pulse': tone(0.18, 220, 55, 'square', 0.22 * v); tone(0.12, 880, 140, 'sawtooth', 0.16 * v); break;
      case 'rifle': noise(0.11, 3000, 0.8, 0.38 * v); tone(0.05, 420, 90, 'sawtooth', 0.12 * v); break;
      case 'shotgun': noise(0.42, 1200, 0.6, 0.8 * v); tone(0.2, 160, 40, 'square', 0.3 * v); noise(0.1, 4000, 1, 0.2 * v, 'highpass', 0.35); break;
      case 'rocket': noise(0.6, 600, 0.5, 0.5 * v); tone(0.5, 200, 50, 'sawtooth', 0.2 * v); break;
      case 'plasma': tone(0.16, 1400, 300, 'sawtooth', 0.16 * v); tone(0.12, 900, 2000, 'sine', 0.1 * v); break;
      case 'wrench': noise(0.08, 900, 2, 0.25 * v, 'bandpass'); break;
      case 'hit': tone(0.05, 1800, 1200, 'square', 0.06 * v); break;
      case 'explode': noise(1.1, 420, 0.4, 1.0 * v); tone(0.7, 90, 25, 'sine', 0.6 * v); break;
      case 'bolt': tone(0.22, 700, 160, 'sawtooth', 0.12 * v); break;
      // 1.3.2: electric zap (crackle + buzzing saw), laser zip (fast falling sine), shockwave quake (low thump + rumble)
      case 'zap': noise(0.16, 5200, 0.9, 0.42 * v, 'highpass'); tone(0.14, 1600, 240, 'sawtooth', 0.12 * v); tone(0.09, 95, 70, 'square', 0.1 * v); noise(0.07, 3800, 2, 0.25 * v, 'bandpass', 0.06); break;
      case 'laser': tone(0.12, 2600, 380, 'sine', 0.2 * v); tone(0.08, 5200, 900, 'triangle', 0.06 * v); break;
      case 'rebuild': tone(0.5, 220, 880, 'sawtooth', 0.06 * v); tone(0.45, 330, 1320, 'triangle', 0.08 * v, 0.08); noise(0.4, 2400, 1.5, 0.08 * v, 'bandpass'); break;   // 1.3.3 suit rebuild whine
      case 'quake': tone(0.55, 70, 28, 'sine', 0.55 * v); noise(0.6, 240, 0.7, 0.45 * v); tone(0.3, 160, 60, 'sawtooth', 0.08 * v, 0.05); break;
      case 'alert': tone(0.12, 220, 440, 'square', 0.1 * v); tone(0.12, 440, 330, 'square', 0.1 * v, 0.13); break;
      case 'pain': tone(0.15, 180, 90, 'sawtooth', 0.18 * v); noise(0.1, 700, 1, 0.15 * v, 'bandpass'); break;
      case 'edie': noise(0.7, 900, 0.6, 0.5 * v); tone(0.6, 400, 40, 'sawtooth', 0.25 * v); break;
      case 'hurt': tone(0.2, 140, 70, 'square', 0.25 * v); noise(0.12, 500, 1, 0.2 * v); break;
      case 'pickup': tone(0.08, 660, 990, 'square', 0.12 * v); tone(0.1, 990, 1320, 'square', 0.1 * v, 0.07); break;
      case 'weapon': tone(0.1, 300, 600, 'square', 0.14 * v); noise(0.2, 2000, 1, 0.15 * v, 'bandpass', 0.08); break;
      case 'key': [880, 1100, 1320, 1760].forEach((f, i) => tone(0.09, f, f, 'triangle', 0.12 * v, i * 0.07)); break;
      case 'door': noise(0.9, 260, 3, 0.3 * v, 'bandpass'); tone(0.9, 70, 55, 'sawtooth', 0.08 * v); break;
      case 'locked': tone(0.15, 180, 180, 'square', 0.15 * v); tone(0.15, 140, 140, 'square', 0.15 * v, 0.17); break;
      case 'empty': tone(0.04, 1200, 1100, 'square', 0.06 * v); break;
      case 'step': noise(0.06, 300 + Math.random() * 120, 1.5, 0.05 * v, 'bandpass'); break;
      case 'reload': noise(0.05, 1800, 3, 0.22 * v, 'bandpass'); noise(0.07, 900, 2, 0.25 * v, 'bandpass', 0.28); break;
      case 'reload2': noise(0.05, 2400, 3, 0.25 * v, 'bandpass'); noise(0.04, 1400, 3, 0.2 * v, 'bandpass', 0.07); break;
      case 'jump': noise(0.08, 500, 1, 0.08 * v, 'bandpass'); break;
      case 'win': [523, 659, 784, 1046].forEach((f, i) => tone(0.25, f, f, 'triangle', 0.15 * v, i * 0.12)); break;
      case 'ui': tone(0.04, 900, 900, 'sine', 0.06 * v); break;
      // 1.5.0 arm-cannon modes: selector click-clack, EMP charge + blast, .50 cal thump, overheat hiss, vent
      case 'clack': noise(0.035, 3200, 4, 0.32 * v, 'bandpass'); tone(0.03, 1900, 1500, 'square', 0.07 * v); noise(0.05, 1500, 3, 0.36 * v, 'bandpass', 0.11); tone(0.06, 180, 110, 'square', 0.12 * v, 0.11); break;
      case 'empcharge': tone(0.3, 300, 2400, 'sawtooth', 0.09 * v); tone(0.3, 600, 4800, 'sine', 0.05 * v); break;
      case 'empfire': tone(0.5, 2200, 60, 'sawtooth', 0.2 * v); noise(0.45, 5200, 0.8, 0.4 * v, 'highpass'); tone(0.35, 70, 35, 'sine', 0.45 * v); break;
      case 'cal50': noise(0.09, 1400, 0.7, 0.5 * v); tone(0.07, 140, 45, 'square', 0.22 * v); noise(0.03, 5000, 1, 0.12 * v, 'highpass'); break;
      case 'overheat': noise(0.9, 6000, 0.6, 0.3 * v, 'highpass'); tone(0.6, 900, 300, 'square', 0.06 * v); tone(0.12, 1400, 1400, 'square', 0.08 * v, 0.05); break;
      case 'vent': noise(0.4, 2500, 1, 0.18 * v, 'bandpass'); tone(0.1, 600, 900, 'triangle', 0.07 * v, 0.3); break;
    }
  }
  // Generative dark ambient music: two detuned drones + random minor-key blips.
  function music(on) {
    if (!ctx) return;
    if (!on) {
      if (musicNodes) { musicNodes.forEach(n => { try { n.stop(); } catch (e) {} }); musicNodes = null; }
      if (musicTimer) { clearInterval(musicTimer); musicTimer = null; }
      return;
    }
    if (musicNodes) return;
    musicNodes = [];
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 260; lp.connect(musG);
    [55, 55.4, 82.4].forEach((f, i) => {
      const o = ctx.createOscillator(); o.type = i === 2 ? 'triangle' : 'sawtooth'; o.frequency.value = f;
      const g = ctx.createGain(); g.gain.value = i === 2 ? 0.25 : 0.35; o.connect(g); g.connect(lp); o.start(); musicNodes.push(o);
    });
    const lfo = ctx.createOscillator(); lfo.frequency.value = 0.07; const lg = ctx.createGain(); lg.gain.value = 140;
    lfo.connect(lg); lg.connect(lp.frequency); lfo.start(); musicNodes.push(lfo);
    const scale = [220, 261.6, 293.7, 329.6, 392, 440, 523.3];
    musicTimer = setInterval(() => {
      if (!ctx || Math.random() < 0.45) return;
      const f = scale[(Math.random() * scale.length) | 0] * (Math.random() < 0.3 ? 0.5 : 1);
      const t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'triangle'; o.frequency.value = f; g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.18, t + 0.05); g.gain.exponentialRampToValueAtTime(0.001, t + 1.6);
      o.connect(g); g.connect(musG); o.start(t); o.stop(t + 1.7);
    }, 520);
  }
  // iOS/Safari and some webviews only start audio inside a touch/click: resume and play one silent sample then.
  let remade = 0;
  function unlock(fresh) {
    // Gecko (Firefox) can leave a context made during a touch's pointerup suspended for good, while one
    // created inside the click that follows starts fine: so if it is still stuck, rebuild it in that gesture.
    if (fresh && ctx && ctx.state === 'suspended' && !musicNodes && remade < 3) { remade++; try { ctx.close(); } catch (e) {} ctx = null; }
    init(); if (!ctx) return false;
    try { const b = ctx.createBuffer(1, 1, 22050), s = ctx.createBufferSource(); s.buffer = b; s.connect(ctx.destination); s.start(0); } catch (e) {}
    return ctx.state === 'running';
  }
  return { init, unlock, play, music, applyVolume, get ctx() { return ctx; } };
})();
if (!window.__reAudioUnlock) {
  window.__reAudioUnlock = true;
  const evs = ['touchend', 'pointerup', 'mousedown', 'keydown', 'click'];
  const un = e => { if (Sound.unlock(e.type === 'click')) evs.forEach(n => document.removeEventListener(n, un, true)); };
  evs.forEach(e => document.addEventListener(e, un, true));
}

/* =====================================================================
   PROCEDURAL TEXTURES — painted pixel-by-pixel on <canvas>.
   Each texture gives: an albedo (color) image, a normal map (fake bumps
   that catch the light, computed from brightness), and optionally an
   emissive image (parts that glow in the dark, e.g. LEDs, light strips).
   They tile seamlessly because the noise "wraps" around the edges.
   ===================================================================== */
// Tileable value noise: random values on a coarse grid, smoothly blended.
function valueNoise(S, cells, seed) {
  const r = seeded(seed), g = new Float32Array(cells * cells), out = new Float32Array(S * S);
  for (let i = 0; i < g.length; i++) g[i] = r();
  const k = cells / S;
  for (let y = 0; y < S; y++) {
    const fy = y * k, y0 = fy | 0, ty = fy - y0, sy = ty * ty * (3 - 2 * ty), y1 = (y0 + 1) % cells;
    for (let x = 0; x < S; x++) {
      const fx = x * k, x0 = fx | 0, tx = fx - x0, sx = tx * tx * (3 - 2 * tx), x1 = (x0 + 1) % cells;
      const a = g[y0 * cells + x0], b = g[y0 * cells + x1], c = g[y1 * cells + x0], d = g[y1 * cells + x1];
      out[y * S + x] = (a + (b - a) * sx) + ((c + (d - c) * sx) - (a + (b - a) * sx)) * sy;
    }
  }
  return out;
}
// Fractal noise: several noise layers, each finer and quieter (looks like grime / stone).
function fbm(S, seed, base, oct) {
  const out = new Float32Array(S * S); let amp = 1, tot = 0, cells = base;
  for (let o = 0; o < oct; o++) {
    const n = valueNoise(S, Math.min(cells, S), seed + o * 101);
    for (let i = 0; i < out.length; i++) out[i] += n[i] * amp;
    tot += amp; amp *= 0.5; cells *= 2;
  }
  for (let i = 0; i < out.length; i++) out[i] /= tot;
  return out;
}

const TEX_DEFS = {
  concrete:     { name: 'Concrete',        rough: 0.92, metal: 0.0,  bump: 2.2 },
  concrete_dark:{ name: 'Bunker Concrete', rough: 0.95, metal: 0.0,  bump: 2.6 },
  brick:        { name: 'Grimy Brick',     rough: 0.9,  metal: 0.0,  bump: 3.2 },
  metal_panel:  { name: 'Steel Panels',    rough: 0.72, metal: 0.4,  bump: 2.0 },
  tech:         { name: 'Tech Wall',       rough: 0.66, metal: 0.45, bump: 2.0, glow: true },
  rust:         { name: 'Rusted Steel',    rough: 0.85, metal: 0.35, bump: 2.8 },
  grate:        { name: 'Floor Grate',     rough: 0.7,  metal: 0.6,  bump: 3.5 },
  hazard:       { name: 'Hazard Stripes',  rough: 0.7,  metal: 0.3,  bump: 1.6 },
  tile:         { name: 'Ceramic Tile',    rough: 0.58, metal: 0.0,  bump: 1.8 },
  tile_dark:    { name: 'Industrial Tile', rough: 0.64, metal: 0.0,  bump: 1.8 },
  plate:        { name: 'Tread Plate',     rough: 0.64, metal: 0.6,  bump: 3.0 },
  asphalt:      { name: 'Asphalt',         rough: 0.95, metal: 0.0,  bump: 2.4 },
  wood:         { name: 'Wood Planks',     rough: 0.8,  metal: 0.0,  bump: 2.4 },
  ceiling:      { name: 'Ceiling Panels',  rough: 0.9,  metal: 0.0,  bump: 1.4 },
  light_panel:  { name: 'Ceiling Lights',  rough: 0.6,  metal: 0.1,  bump: 1.0, glow: true },
  server:       { name: 'Server Racks',    rough: 0.6,  metal: 0.6,  bump: 1.8, glow: true },
  door:         { name: 'Blast Door',      rough: 0.64, metal: 0.55, bump: 2.2, glow: true, door: true },
  door_red:     { name: 'Red Key Door',    rough: 0.64, metal: 0.55, bump: 2.2, glow: true, door: true },
  door_blue:    { name: 'Blue Key Door',   rough: 0.64, metal: 0.55, bump: 2.2, glow: true, door: true },
  door_yellow:  { name: 'Yellow Key Door', rough: 0.64, metal: 0.55, bump: 2.2, glow: true, door: true },
  sidewalk:        { name: 'Sidewalk',          rough: 0.93, metal: 0.0,  bump: 2.4 },
  curb:            { name: 'Curb',              rough: 0.9,  metal: 0.0,  bump: 2.8 },
  fence:           { name: 'Chain-Link Fence',  rough: 0.55, metal: 0.7,  bump: 1.6, alpha: true },
  brick_weathered: { name: 'Weathered Brick',   rough: 0.92, metal: 0.0,  bump: 3.4 },
  asphalt_lines:   { name: 'Asphalt (Lines)',   rough: 0.95, metal: 0.0,  bump: 2.4 },
  riveted:         { name: 'Riveted Bulkhead',  rough: 0.7,  metal: 0.55, bump: 3.0 },
  vent:            { name: 'Vent Grille',       rough: 0.62, metal: 0.65, bump: 3.2 },
  stained:         { name: 'Stained Concrete',  rough: 0.96, metal: 0.0,  bump: 2.6 },
  chevron:         { name: 'Hazard Chevrons',   rough: 0.7,  metal: 0.25, bump: 1.8 },
  lab_panel:       { name: 'Lab Wall Panels',   rough: 0.42, metal: 0.08, bump: 1.2, clean: true },
  office_wall:     { name: 'Office Wall',       rough: 0.55, metal: 0.0,  bump: 1.0, clean: true },
  office_dark:     { name: 'Dark Office Panels', rough: 0.7, metal: 0.0,  bump: 1.3 },
  carpet:          { name: 'Office Carpet',      rough: 0.92, metal: 0.0,  bump: 1.6 },
  med_wall:        { name: 'Med-Bay Wall',      rough: 0.45, metal: 0.05, bump: 1.3, clean: true },
  polished_tile:   { name: 'Polished Tile',     rough: 0.22, metal: 0.05, bump: 1.4, clean: true },
  clean_metal:     { name: 'Brushed Aluminium', rough: 0.35, metal: 0.7,  bump: 1.6, clean: true },
  bright_panel:    { name: 'Bright Ceiling Lights', rough: 0.35, metal: 0.08, bump: 0.8, glow: true, clean: true },
  marble:          { name: 'Grey Marble',       rough: 0.62, metal: 0.03, bump: 2.0, clean: true },   // 1.5.4: mid-grey, matte. Near-white marble clipped on phones.
  marble_veined:   { name: 'Veined Marble',     rough: 0.64, metal: 0.03, bump: 2.4, clean: true },
  marble_stained:  { name: 'Stained Marble',    rough: 0.68, metal: 0.03, bump: 2.6, clean: true },
  marble_dark:     { name: 'Dark Marble',       rough: 0.7,  metal: 0.03, bump: 2.2, clean: true },
  marble_shrine:   { name: 'Shrine Floor Marble', rough: 0.72, metal: 0.03, bump: 2.8, clean: true },   // 1.5.0: a host's darker, heavily veined stone floor (not in the editor's brush lists)
  water:           { name: 'Shrine Water',      rough: 0.08, metal: 0.15, bump: 0.6, clean: true }
};
const WALL_TEXTURES = ['concrete', 'concrete_dark', 'brick', 'brick_weathered', 'metal_panel', 'tech', 'rust', 'hazard', 'tile', 'tile_dark', 'wood', 'server', 'grate', 'plate', 'fence', 'sidewalk', 'curb', 'riveted', 'vent', 'stained', 'lab_panel', 'office_wall', 'office_dark', 'med_wall', 'clean_metal', 'marble', 'marble_veined', 'marble_stained', 'marble_dark'];
const FLOOR_TEXTURES = ['concrete', 'tile', 'tile_dark', 'plate', 'grate', 'asphalt', 'asphalt_lines', 'sidewalk', 'curb', 'wood', 'rust', 'metal_panel', 'hazard', 'concrete_dark', 'brick', 'brick_weathered', 'stained', 'chevron', 'polished_tile', 'clean_metal', 'lab_panel', 'marble', 'marble_veined', 'marble_stained', 'marble_dark', 'water', 'carpet'];
const CEIL_TEXTURES = ['ceiling', 'light_panel', 'bright_panel', 'concrete', 'metal_panel', 'grate', 'rust', 'concrete_dark', 'clean_metal', 'lab_panel', 'sky', 'marble', 'marble_dark'];

// Paints one texture. Returns { color: canvas, glow: canvas|null }.
function paintTexture(id, S) {
  const cv = document.createElement('canvas'); cv.width = cv.height = S;
  const c = cv.getContext('2d', { willReadFrequently: true });
  const img = c.createImageData(S, S), d = img.data;
  const seed = id.split('').reduce((a, ch) => a * 31 + ch.charCodeAt(0), 7) >>> 0;
  const n1 = fbm(S, seed, 4, 5), n2 = fbm(S, seed + 9, 16, 3);
  let glow = null, gc = null;
  const def = TEX_DEFS[id] || {};
  if (def.glow) { glow = document.createElement('canvas'); glow.width = glow.height = S; gc = glow.getContext('2d'); gc.fillStyle = '#000'; gc.fillRect(0, 0, S, S); }
  // 1) base color from noise
  const base = {
    concrete: [118, 116, 110], concrete_dark: [78, 80, 80], brick: [110, 56, 42], metal_panel: [92, 100, 110], tech: [44, 50, 60],
    rust: [112, 62, 34], grate: [52, 55, 58], hazard: [70, 70, 70], tile: [150, 152, 146], tile_dark: [70, 84, 80], plate: [112, 116, 122],
    asphalt: [46, 46, 48], asphalt_lines: [46, 46, 48], sidewalk: [126, 124, 116], curb: [132, 128, 118],
    fence: [70, 74, 76], brick_weathered: [118, 48, 36], wood: [112, 78, 46], ceiling: [128, 128, 122], light_panel: [100, 102, 104], server: [26, 28, 32],
    door: [84, 88, 92], door_red: [84, 80, 80], door_blue: [78, 84, 92], door_yellow: [88, 86, 76],
    riveted: [86, 90, 96], vent: [58, 62, 66], stained: [86, 80, 70], chevron: [64, 64, 62],
    lab_panel: [214, 218, 222], office_wall: [208, 206, 200], office_dark: [78, 74, 68], med_wall: [214, 222, 228], carpet: [86, 72, 58],
    polished_tile: [200, 206, 212], clean_metal: [168, 174, 180], bright_panel: [230, 234, 238],
    marble: [126, 122, 116], marble_veined: [118, 114, 108], marble_stained: [108, 102, 96], marble_dark: [86, 82, 78], marble_shrine: [104, 98, 92], water: [36, 56, 58]   // 1.5.4: mid-grey veined stone, not near-white. Pale marble blew out on phones even after light caps.
  }[id] || [100, 100, 100];
  for (let i = 0; i < S * S; i++) {
    let k = 0.75 + (n1[i] - 0.5) * 0.7 + (n2[i] - 0.5) * 0.35;
    if (id === 'rust') { const r2 = n2[i] > 0.62 ? 0.55 : 1; k *= r2; }
    if (id === 'asphalt' || id === 'asphalt_lines' || id === 'concrete' || id === 'concrete_dark' || id === 'sidewalk' || id === 'curb' || id === 'stained') { if (Math.random() < 0.06) k *= 0.75 + Math.random() * 0.5; }
    d[i * 4] = clamp(base[0] * k, 0, 255); d[i * 4 + 1] = clamp(base[1] * k, 0, 255); d[i * 4 + 2] = clamp(base[2] * k, 0, 255); d[i * 4 + 3] = (id === 'fence') ? 0 : 255;
    if (id === 'rust' && n1[i] < 0.38) { d[i * 4] = 70 * k; d[i * 4 + 1] = 74 * k; d[i * 4 + 2] = 80 * k; } // bare steel showing through
  }
  c.putImageData(img, 0, 0);
  const u = S / 64; // drawing unit: shapes below are designed on a 64px grid
  const R = seeded(seed + 3);
  const line = (x1, y1, x2, y2, col, w) => { c.strokeStyle = col; c.lineWidth = (w || 1) * u; c.beginPath(); c.moveTo(x1 * u, y1 * u); c.lineTo(x2 * u, y2 * u); c.stroke(); };
  const rect = (x, y, w, h, col) => { c.fillStyle = col; c.fillRect(x * u, y * u, w * u, h * u); };
  const rivet = (x, y) => { c.fillStyle = 'rgba(0,0,0,.45)'; c.beginPath(); c.arc(x * u + u * .4, y * u + u * .4, u * 1.1, 0, 7); c.fill(); c.fillStyle = 'rgba(255,255,255,.35)'; c.beginPath(); c.arc(x * u, y * u, u * 0.9, 0, 7); c.fill(); };
  const glowRect = (x, y, w, h, col) => { if (!gc) return; gc.fillStyle = col; gc.fillRect(x * u, y * u, w * u, h * u); rect(x, y, w, h, col); };
  // 2) per-material details
  switch (id) {
    case 'concrete': case 'concrete_dark':
      line(0, 32, 64, 32, 'rgba(0,0,0,.25)', 0.8); line(32, 0, 32, 64, 'rgba(0,0,0,.18)', 0.6);
      if (id === 'concrete_dark') [[16, 16], [48, 16], [16, 48], [48, 48]].forEach(p => rivet(p[0], p[1]));
      for (let i = 0; i < 4; i++) { let x = R() * 64, y = R() * 64; c.strokeStyle = 'rgba(20,20,20,.35)'; c.lineWidth = u * .6; c.beginPath(); c.moveTo(x * u, y * u); for (let j = 0; j < 6; j++) { x += rand(-5, 5); y += rand(2, 7); c.lineTo(x * u, y * u); } c.stroke(); }
      for (let i = 0; i < 6; i++) rect(R() * 64, 0, 1 + R() * 2, 64, 'rgba(30,25,20,.08)'); // water streaks
      break;
    case 'brick':
      for (let row = 0; row < 8; row++) {
        const off = (row % 2) * 8;
        line(0, row * 8, 64, row * 8, 'rgba(40,36,32,.9)', 1.4);
        for (let b = 0; b < 5; b++) { const x = (b * 16 + off) % 64; line(x, row * 8, x, row * 8 + 8, 'rgba(40,36,32,.9)', 1.4); rect(x + 1, row * 8 + 1, 14, 6, `rgba(${R() * 60 | 0},${R() * 20 | 0},0,${0.12 + R() * 0.15})`); }
      }
      rect(0, 46, 64, 18, 'rgba(10,10,10,.25)'); // grime near the floor
      break;
    case 'metal_panel': case 'rust':
      line(0, 0, 64, 0, 'rgba(0,0,0,.6)', 1.6); line(0, 32, 64, 32, 'rgba(0,0,0,.55)', 1.2); line(0, 0, 0, 64, 'rgba(0,0,0,.6)', 1.6); line(32, 0, 32, 64, 'rgba(0,0,0,.5)', 1.2);
      line(0, 1.4, 64, 1.4, 'rgba(255,255,255,.12)', 0.6); line(0, 33.4, 64, 33.4, 'rgba(255,255,255,.1)', 0.6);
      [[3, 3], [29, 3], [3, 29], [29, 29], [35, 3], [61, 3], [35, 29], [61, 29], [3, 35], [29, 35], [3, 61], [29, 61], [35, 35], [61, 35], [35, 61], [61, 61]].forEach(p => rivet(p[0], p[1]));
      for (let i = 0; i < 14; i++) { const x = R() * 64, y = R() * 64; line(x, y, x + rand(-8, 8), y + rand(-2, 2), 'rgba(255,255,255,.08)', 0.4); }
      if (id === 'rust') for (let i = 0; i < 8; i++) rect(R() * 64, R() * 30, 1.2, 10 + R() * 30, 'rgba(90,40,10,.25)');
      break;
    case 'tech':
      rect(4, 4, 56, 24, 'rgba(0,0,0,.25)'); rect(4, 36, 26, 24, 'rgba(0,0,0,.28)'); rect(34, 36, 26, 24, 'rgba(0,0,0,.28)');
      for (let i = 0; i < 6; i++) line(8, 40 + i * 3.5, 26, 40 + i * 3.5, 'rgba(0,0,0,.6)', 1.2);  // vents
      glowRect(6, 30.5, 52, 2.4, '#29d3ff');                     // cyan light strip
      glowRect(40, 42, 4, 3, '#ff3b30'); glowRect(48, 42, 4, 3, '#33ff88');
      [[6, 6], [58, 6], [6, 58], [58, 58]].forEach(p => rivet(p[0], p[1]));
      break;
    case 'grate':
      rect(0, 0, 64, 64, 'rgba(0,0,0,.35)');
      for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) rect(x * 8 + 1.6, y * 8 + 1.6, 4.8, 4.8, 'rgba(5,6,8,.85)');
      line(0, 0, 64, 0, 'rgba(255,255,255,.15)', 1); line(0, 0, 0, 64, 'rgba(255,255,255,.15)', 1);
      break;
    case 'hazard':
      c.save(); c.beginPath(); c.rect(0, 0, S, S); c.clip();
      for (let i = -64; i < 128; i += 16) { c.fillStyle = 'rgba(230,170,20,.85)'; c.beginPath(); c.moveTo(i * u, 0); c.lineTo((i + 8) * u, 0); c.lineTo((i + 8 - 64) * u, S); c.lineTo((i - 64) * u, S); c.fill(); }
      c.restore();
      for (let i = 0; i < 40; i++) rect(R() * 64, R() * 64, R() * 4, R() * 2, 'rgba(40,40,40,.5)'); // chipped paint
      break;
    case 'tile': case 'tile_dark':
      for (let i = 0; i <= 8; i++) { line(i * 8, 0, i * 8, 64, id === 'tile' ? 'rgba(70,70,60,.7)' : 'rgba(20,24,22,.8)', 0.9); line(0, i * 8, 64, i * 8, id === 'tile' ? 'rgba(70,70,60,.7)' : 'rgba(20,24,22,.8)', 0.9); }
      for (let i = 0; i < 18; i++) rect((R() * 8 | 0) * 8 + .5, (R() * 8 | 0) * 8 + .5, 7, 7, `rgba(${R() * 40 | 0},${R() * 30 | 0},10,${0.1 + R() * 0.15})`);
      break;
    case 'plate':
      for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { const cx = x * 8 + 4 + (y % 2) * 4, cy = y * 8 + 4; c.save(); c.translate(cx * u, cy * u); c.rotate((x + y) % 2 ? 0.8 : -0.8); c.fillStyle = 'rgba(255,255,255,.22)'; c.fillRect(-2.6 * u, -0.7 * u, 5.2 * u, 1.4 * u); c.fillStyle = 'rgba(0,0,0,.35)'; c.fillRect(-2.6 * u, 0.7 * u, 5.2 * u, 0.6 * u); c.restore(); }
      break;
    case 'asphalt':
      for (let i = 0; i < 120; i++) rect(R() * 64, R() * 64, 0.8, 0.8, `rgba(${150 + R() * 60 | 0},${150 + R() * 60 | 0},${150 + R() * 60 | 0},.35)`);
      break;
    case 'wood':
      for (let i = 0; i < 4; i++) { line(0, i * 16, 64, i * 16, 'rgba(30,18,8,.8)', 1.2); for (let k = 0; k < 10; k++) line(0, i * 16 + R() * 16, 64, i * 16 + R() * 16, 'rgba(60,36,16,.25)', 0.5); rivet(4, i * 16 + 8); rivet(60, i * 16 + 8); }
      break;
    case 'ceiling':
      for (let i = 0; i <= 2; i++) { rect(i * 32 - 1, 0, 2, 64, 'rgba(50,50,50,.7)'); rect(0, i * 32 - 1, 64, 2, 'rgba(50,50,50,.7)'); }
      for (let i = 0; i < 160; i++) rect(R() * 64, R() * 64, .6, .6, 'rgba(0,0,0,.25)');
      rect(36, 40, 18, 14, 'rgba(90,70,30,.25)'); // water stain
      break;
    case 'light_panel':
      for (let i = 0; i <= 2; i++) { rect(i * 32 - 1, 0, 2, 64, 'rgba(40,40,40,.8)'); rect(0, i * 32 - 1, 64, 2, 'rgba(40,40,40,.8)'); }
      glowRect(6, 10, 20, 44, '#fff3d6'); glowRect(38, 10, 20, 44, '#fff3d6');
      for (let i = 0; i < 5; i++) { rect(6, 14 + i * 9, 20, 1, 'rgba(120,120,110,.6)'); rect(38, 14 + i * 9, 20, 1, 'rgba(120,120,110,.6)'); }
      break;
    case 'server':
      for (let r = 0; r < 8; r++) {
        rect(3, r * 8 + 1, 58, 6.4, 'rgba(60,64,72,.85)'); rect(4, r * 8 + 2, 30, 4.4, 'rgba(10,10,12,.9)');
        for (let k = 0; k < 6; k++) { const on = R() > 0.3; glowRect(38 + k * 3.6, r * 8 + 3, 1.6, 1.6, on ? (R() > 0.85 ? '#ff4b2b' : (R() > 0.5 ? '#38f2ff' : '#48ff7a')) : '#111'); }
        for (let k = 0; k < 10; k++) rect(6 + k * 2.8, r * 8 + 3, 1.2, 2.4, 'rgba(70,74,80,.9)');
      }
      line(1.5, 0, 1.5, 64, 'rgba(120,124,130,.8)', 1.4); line(62.5, 0, 62.5, 64, 'rgba(120,124,130,.8)', 1.4);
      break;
    case 'door': case 'door_red': case 'door_blue': case 'door_yellow': {
      const kc = { door: '#ffb020', door_red: '#ff2d2d', door_blue: '#2d8bff', door_yellow: '#ffd21f' }[id];
      rect(0, 0, 64, 64, 'rgba(0,0,0,.15)'); line(32, 0, 32, 64, 'rgba(0,0,0,.8)', 1.2);
      for (let i = 0; i < 4; i++) { rect(4, 6 + i * 14, 24, 9, 'rgba(0,0,0,.22)'); rect(36, 6 + i * 14, 24, 9, 'rgba(0,0,0,.22)'); }
      c.save(); c.beginPath(); c.rect(0, 56 * u, S, 8 * u); c.clip(); for (let i = -8; i < 72; i += 8) { c.fillStyle = 'rgba(230,170,20,.8)'; c.fillRect(i * u, 56 * u, 4 * u, 8 * u); } c.restore();
      glowRect(28, 4, 8, 3, kc); glowRect(28, 30, 8, 4, kc);
      if (id !== 'door') { glowRect(2, 2, 3, 52, kc); glowRect(59, 2, 3, 52, kc); }
      break;
    }
    case 'sidewalk':
      // Large worn concrete slabs with dark seams, cracks, and oil stains.
      line(0, 0, 64, 0, 'rgba(30,28,24,.8)', 2.2); line(0, 32, 64, 32, 'rgba(30,28,24,.75)', 2.0);
      line(0, 0, 0, 64, 'rgba(30,28,24,.8)', 2.2); line(32, 0, 32, 64, 'rgba(30,28,24,.7)', 1.8);
      line(1, 1, 63, 1, 'rgba(255,255,255,.08)', 0.7); line(1, 33, 63, 33, 'rgba(255,255,255,.06)', 0.6);
      for (let i = 0; i < 5; i++) { let x = 4 + R() * 56, y = 4 + R() * 56; c.strokeStyle = 'rgba(25,22,18,.45)'; c.lineWidth = u * 0.7; c.beginPath(); c.moveTo(x * u, y * u); for (let j = 0; j < 7; j++) { x += rand(-6, 6); y += rand(1, 6); c.lineTo(x * u, y * u); } c.stroke(); }
      for (let i = 0; i < 4; i++) rect(R() * 64, R() * 64, 6 + R() * 10, 3 + R() * 5, 'rgba(20,18,12,.18)');
      for (let i = 0; i < 8; i++) rect(R() * 64, 0, 1 + R(), 64, 'rgba(30,25,20,.07)');
      break;
    case 'curb':
      // Concrete lip: darker gutter at the bottom, worn painted edge, chips.
      rect(0, 40, 64, 24, 'rgba(20,20,18,.35)');
      rect(0, 28, 64, 8, 'rgba(200, 190, 60, .28)');
      line(0, 28, 64, 28, 'rgba(40,36,20,.7)', 1.2);
      line(0, 36, 64, 36, 'rgba(255,255,255,.1)', 0.7);
      line(0, 18, 64, 18, 'rgba(0,0,0,.25)', 1.0);
      for (let i = 0; i < 10; i++) rect(R() * 64, 26 + R() * 10, 2 + R() * 4, 1 + R() * 2, 'rgba(40,40,30,.45)');
      for (let i = 0; i < 6; i++) { let x = R() * 64, y = R() * 28; c.strokeStyle = 'rgba(20,20,18,.4)'; c.lineWidth = u * .5; c.beginPath(); c.moveTo(x * u, y * u); c.lineTo((x + rand(-8, 8)) * u, (y + rand(2, 8)) * u); c.stroke(); }
      break;
    case 'fence': {
      // See-through chain-link with rusted posts and razor wire along the top (alpha-tested).
      c.clearRect(0, 0, S, S);
      const steel = 'rgba(150, 156, 152, 0.95)', rust = 'rgba(120, 70, 36, 0.9)', dark = 'rgba(40, 42, 44, 0.95)';
      // posts
      rect(0, 0, 5, 64, dark); rect(59, 0, 5, 64, dark);
      rect(1, 0, 3, 64, steel); rect(60, 0, 3, 64, steel);
      for (let y = 8; y < 64; y += 16) { rivet(2, y); rivet(61, y); }
      // mid and top rails
      rect(0, 20, 64, 2.2, dark); rect(0, 20.4, 64, 1.2, steel);
      rect(0, 10, 64, 2.4, dark); rect(0, 10.4, 64, 1.2, rust);
      // diamond mesh
      c.strokeStyle = 'rgba(170, 176, 172, 0.92)'; c.lineWidth = Math.max(1, 0.9 * u);
      c.beginPath();
      for (let y = -8; y < 72; y += 8) {
        for (let x = -8; x < 72; x += 8) {
          const odd = ((x + y) / 8) & 1;
          if (odd) continue;
          c.moveTo((x + 4) * u, y * u); c.lineTo((x + 8) * u, (y + 4) * u);
          c.lineTo((x + 4) * u, (y + 8) * u); c.lineTo(x * u, (y + 4) * u); c.closePath();
        }
      }
      c.stroke();
      // razor-wire coils along the top
      c.strokeStyle = 'rgba(190, 196, 188, 0.95)'; c.lineWidth = Math.max(1, 1.1 * u);
      for (let x = 6; x < 58; x += 6) {
        c.beginPath(); c.arc((x + 3) * u, 6 * u, 3.2 * u, 0, 7); c.stroke();
        c.beginPath(); c.moveTo((x + 1) * u, 3 * u); c.lineTo((x + 5) * u, 9 * u); c.stroke();
        c.beginPath(); c.moveTo((x + 5) * u, 3 * u); c.lineTo((x + 1) * u, 9 * u); c.stroke();
      }
      break;
    }
    case 'brick_weathered':
      // Outdoor red brick: irregular mortar, spalled corners, dirt streaks.
      for (let row = 0; row < 8; row++) {
        const off = (row % 2) * 8;
        line(0, row * 8, 64, row * 8, 'rgba(70, 62, 52, .95)', 1.6);
        for (let b = 0; b < 5; b++) {
          const x = (b * 16 + off) % 64;
          line(x, row * 8, x, row * 8 + 8, 'rgba(70, 62, 52, .95)', 1.6);
          const rr = 90 + R() * 70 | 0, gg = 28 + R() * 28 | 0, bb = 22 + R() * 16 | 0;
          rect(x + 1, row * 8 + 1, 14, 6, `rgba(${rr},${gg},${bb},${0.18 + R() * 0.22})`);
          if (R() < 0.2) rect(x + 1, row * 8 + 1, 3 + R() * 5, 2 + R() * 3, 'rgba(90,80,70,.35)'); // spall
        }
      }
      for (let i = 0; i < 7; i++) rect(R() * 64, 0, 1 + R() * 2, 64, 'rgba(20, 24, 16, .14)');
      rect(0, 48, 64, 16, 'rgba(10, 12, 8, .22)');
      break;
    case 'asphalt_lines':
      for (let i = 0; i < 120; i++) rect(R() * 64, R() * 64, 0.8, 0.8, `rgba(${150 + R() * 60 | 0},${150 + R() * 60 | 0},${150 + R() * 60 | 0},.35)`);
      // Worn painted lane / stall lines (faded white and yellow).
      rect(4, 2, 56, 3.2, 'rgba(230, 225, 200, .42)');
      rect(4, 30, 56, 2.4, 'rgba(210, 190, 50, .32)');
      rect(4, 58, 56, 3.2, 'rgba(230, 225, 200, .38)');
      for (let i = 0; i < 8; i++) rect(6 + i * 7, 12, 3, 14, 'rgba(230, 225, 200, .28)'); // stall ticks
      for (let i = 0; i < 18; i++) rect(R() * 64, R() * 64, 2 + R() * 6, 1 + R(), 'rgba(20,20,18,.35)'); // chips in the paint
      for (let i = 0; i < 4; i++) { let x = R() * 64, y = R() * 64; c.strokeStyle = 'rgba(15,15,15,.5)'; c.lineWidth = u * .6; c.beginPath(); c.moveTo(x * u, y * u); for (let j = 0; j < 6; j++) { x += rand(-8, 8); y += rand(2, 8); c.lineTo(x * u, y * u); } c.stroke(); }
      break;
    case 'riveted':
      // Heavy steel bulkhead plates with rows of rivets — industrial corridor walls.
      for (let row = 0; row < 4; row++) for (let col = 0; col < 2; col++) {
        const x = col * 32, y = row * 16;
        rect(x + 1, y + 1, 30, 14, 'rgba(0,0,0,.22)');
        line(x, y, x + 32, y, 'rgba(0,0,0,.7)', 1.4);
        line(x, y, x, y + 16, 'rgba(0,0,0,.7)', 1.4);
        line(x + 1, y + 1, x + 31, y + 1, 'rgba(255,255,255,.16)', 0.7);
        [[4, 4], [16, 4], [28, 4], [4, 12], [16, 12], [28, 12]].forEach(p => rivet(x + p[0], y + p[1]));
      }
      break;
    case 'vent':
      rect(0, 0, 64, 64, 'rgba(0,0,0,.35)');
      line(0, 0, 64, 0, 'rgba(160,164,168,.55)', 2);
      line(0, 63, 64, 63, 'rgba(20,20,22,.8)', 2);
      for (let i = 0; i < 10; i++) {
        rect(3, 4 + i * 6, 58, 3.2, 'rgba(90,96,102,.9)');
        line(3, 4 + i * 6, 61, 4 + i * 6, 'rgba(200,205,210,.28)', 0.7);
        line(3, 7.2 + i * 6, 61, 7.2 + i * 6, 'rgba(0,0,0,.55)', 0.8);
      }
      rivet(3, 3); rivet(61, 3); rivet(3, 61); rivet(61, 61);
      break;
    case 'stained':
      line(0, 32, 64, 32, 'rgba(0,0,0,.3)', 0.8); line(32, 0, 32, 64, 'rgba(0,0,0,.22)', 0.6);
      for (let i = 0; i < 7; i++) { let x = R() * 64, y = R() * 64; c.strokeStyle = 'rgba(20,16,12,.45)'; c.lineWidth = u * .7; c.beginPath(); c.moveTo(x * u, y * u); for (let j = 0; j < 7; j++) { x += rand(-6, 6); y += rand(2, 8); c.lineTo(x * u, y * u); } c.stroke(); }
      for (let i = 0; i < 5; i++) rect(R() * 50, R() * 50, 8 + R() * 16, 6 + R() * 14, 'rgba(30, 22, 10, .28)'); // oil
      for (let i = 0; i < 8; i++) rect(R() * 64, 0, 1 + R() * 2.5, 64, 'rgba(20,16,10,.16)'); // streaks
      break;
    case 'chevron':
      for (let i = -2; i < 10; i++) {
        const y = i * 10;
        c.fillStyle = i % 2 ? 'rgba(220, 190, 30, .85)' : 'rgba(18, 18, 16, .88)';
        c.beginPath(); c.moveTo(0, y * u); c.lineTo(64 * u, (y + 20) * u); c.lineTo(64 * u, (y + 30) * u); c.lineTo(0, (y + 10) * u); c.closePath(); c.fill();
      }
      rect(0, 0, 64, 2, 'rgba(0,0,0,.35)');
      break;
    case 'lab_panel':
      for (let row = 0; row < 4; row++) for (let col = 0; col < 2; col++) {
        const x = col * 32, y = row * 16;
        rect(x + 1, y + 1, 30, 14, 'rgba(255,255,255,.28)');
        line(x, y, x + 32, y, 'rgba(140,148,156,.55)', 0.9);
        line(x, y, x, y + 16, 'rgba(140,148,156,.55)', 0.9);
        line(x + 1, y + 1, x + 31, y + 1, 'rgba(255,255,255,.55)', 0.6);
        rivet(x + 3, y + 3); rivet(x + 29, y + 3); rivet(x + 3, y + 13); rivet(x + 29, y + 13);
      }
      break;
    case 'office_wall': case 'office_dark':
      // Painted wall with a dado rail and faint vertical joins. office_dark gets the shared grime pass.
      line(0, 44, 64, 44, 'rgba(150,148,142,.45)', 1.2);
      rect(0, 45, 64, 19, 'rgba(20,18,16,.06)');
      for (let i = 1; i < 4; i++) line(i * 16, 0, i * 16, 64, 'rgba(130,128,122,.2)', 0.6);
      if (id === 'office_dark') {
        for (let i = 0; i < 14; i++) rect(R() * 64, R() * 64, 2 + R() * 10, 0.8 + R() * 2, 'rgba(20,16,12,.18)'); // scuffs
      }
      break;
    case 'carpet':
      // Commercial carpet squares: tight fibre noise and a faint 16px grid, already a dirty brown-grey.
      for (let i = 0; i <= 4; i++) { line(i * 16, 0, i * 16, 64, 'rgba(30,22,16,.35)', 0.8); line(0, i * 16, 64, i * 16, 'rgba(30,22,16,.35)', 0.8); }
      for (let i = 0; i < 280; i++) rect(R() * 64, R() * 64, 1.2, 0.7, `rgba(${20 + R() * 40 | 0},${12 + R() * 24 | 0},8,${0.08 + R() * 0.16})`);
      rect(R() * 40, R() * 40, 12 + R() * 18, 8 + R() * 14, 'rgba(40,24,16,.12)'); // a worn patch
      break;
    case 'med_wall':
      // Pale clinical wall: large clean tiles above a darker wipe-down dado.
      for (let row = 0; row < 5; row++) {
        const off = (row % 2) * 10;
        line(0, row * 9, 64, row * 9, 'rgba(150,166,176,.45)', 0.8);
        for (let b = 0; b < 5; b++) line((b * 20 + off) % 64, row * 9, (b * 20 + off) % 64, row * 9 + 9, 'rgba(150,166,176,.4)', 0.8);
      }
      rect(0, 46, 64, 18, 'rgba(180, 198, 210, .35)');
      line(0, 46, 64, 46, 'rgba(120,140,155,.5)', 1.2);
      break;
    case 'polished_tile':
      for (let row = 0; row < 4; row++) for (let col = 0; col < 4; col++) {
        const x = col * 16, y = row * 16;
        line(x, y, x + 16, y, 'rgba(90,100,110,.35)', 0.7);
        line(x, y, x, y + 16, 'rgba(90,100,110,.35)', 0.7);
        // soft highlight in the upper-left of each tile so the floor reads as polished
        rect(x + 1, y + 1, 7, 5, 'rgba(255,255,255,.22)');
        rect(x + 2, y + 2, 4, 2.5, 'rgba(255,255,255,.12)');
      }
      break;
    case 'clean_metal':
      for (let i = 0; i < 32; i++) rect(0, i * 2, 64, 1, i % 2 ? 'rgba(255,255,255,.08)' : 'rgba(0,0,0,.06)'); // brushed grain
      for (let i = 0; i <= 2; i++) { line(i * 32, 0, i * 32, 64, 'rgba(80,88,96,.4)', 1.0); line(0, i * 32, 64, i * 32, 'rgba(80,88,96,.35)', 0.8); }
      rivet(4, 4); rivet(32, 4); rivet(60, 4); rivet(4, 60); rivet(32, 60); rivet(60, 60);
      break;
    case 'bright_panel':
      for (let i = 0; i <= 2; i++) { rect(i * 32 - 1, 0, 2, 64, 'rgba(70,76,84,.75)'); rect(0, i * 32 - 1, 64, 2, 'rgba(70,76,84,.75)'); }
      glowRect(5, 5, 22, 22, '#ffffff'); glowRect(37, 5, 22, 22, '#ffffff');
      glowRect(5, 37, 22, 22, '#f4f8ff'); glowRect(37, 37, 22, 22, '#ffffff');
      break;
    case 'marble_shrine': {                                     // 1.5.0: aged temple floor: slabs of differing tone, bold dark veins with fine branches
      for (let sy = 0; sy < 2; sy++) for (let sx = 0; sx < 2; sx++) rect(sx * 32, sy * 32, 32, 32, `rgba(${R() < 0.5 ? '30,20,16' : '255,240,225'},${(0.05 + R() * 0.12).toFixed(2)})`);
      c.lineCap = 'round';
      for (let i = 0; i < 9; i++) {
        let vx = R() * 64, vy = R() * 64; const pts = [[vx, vy]];
        for (let k = 0; k < 8; k++) { vx += (R() - 0.45) * 14; vy += (R() - 0.4) * 12; pts.push([vx, vy]); }
        const draw = (w, col) => { c.strokeStyle = col; c.lineWidth = w * u; c.beginPath(); c.moveTo(pts[0][0] * u, pts[0][1] * u); pts.slice(1).forEach(q => c.lineTo(q[0] * u, q[1] * u)); c.stroke(); };
        draw(2.6 + R() * 2, 'rgba(40,28,24,.28)'); draw(0.7 + R() * 0.9, i % 3 ? 'rgba(34,22,18,.85)' : 'rgba(96,30,22,.7)');   // soft halo + sharp core vein (some blood-red)
        for (let b = 0; b < 3; b++) { const q = pts[1 + ((R() * 6) | 0)]; let bx = q[0], by = q[1]; c.strokeStyle = 'rgba(50,36,30,.55)'; c.lineWidth = 0.45 * u; c.beginPath(); c.moveTo(bx * u, by * u); for (let k = 0; k < 3; k++) { bx += (R() - 0.5) * 9; by += (R() - 0.5) * 9; c.lineTo(bx * u, by * u); } c.stroke(); }
      }
      for (let i = 0; i < 4; i++) { c.strokeStyle = 'rgba(255,246,236,.22)'; c.lineWidth = 0.5 * u; c.beginPath(); let vx = R() * 64, vy = R() * 64; c.moveTo(vx * u, vy * u); for (let k = 0; k < 5; k++) { vx += (R() - 0.5) * 16; vy += (R() - 0.5) * 16; c.lineTo(vx * u, vy * u); } c.stroke(); }
      line(0, 32, 64, 32, 'rgba(10,6,4,.6)', 1.1); line(32, 0, 32, 64, 'rgba(10,6,4,.55)', 1.1); line(0, 0.5, 64, 0.5, 'rgba(10,6,4,.45)', 1); line(0.5, 0, 0.5, 64, 'rgba(10,6,4,.45)', 1);   // slab joints
      break;
    }
    case 'marble': case 'marble_veined': case 'marble_stained': case 'marble_dark': {
      // Veins: a few wandering dark strokes plus faint slab joints. Stained adds rust/blood patches.
      const vein = id === 'marble_dark' ? 'rgba(20,16,14,.55)' : 'rgba(48,42,38,.62)';
      const vein2 = id === 'marble_dark' ? 'rgba(140,130,120,.18)' : 'rgba(168,160,150,.16)';   // 1.5.4: no white vein highlight on the lighter stones
      c.lineCap = 'round';
      for (let i = 0; i < (id === 'marble_veined' ? 14 : 8); i++) {
        c.strokeStyle = i % 2 ? vein2 : vein; c.lineWidth = (0.6 + R() * 1.8) * u;
        c.beginPath();
        let vx = R() * 64, vy = R() * 64; c.moveTo(vx * u, vy * u);
        for (let k = 0; k < 7; k++) { vx += (R() - 0.45) * 18; vy += (R() - 0.4) * 16; c.lineTo(vx * u, vy * u); }
        c.stroke();
      }
      c.strokeStyle = 'rgba(0,0,0,.18)'; c.lineWidth = 0.7 * u;
      line(0, 32, 64, 32, 'rgba(0,0,0,.16)', 0.7); line(32, 0, 32, 64, 'rgba(0,0,0,.12)', 0.6);
      if (id === 'marble_stained') {
        for (let i = 0; i < 10; i++) {
          const sx = R() * 64, sy = R() * 64, rad = 6 + R() * 16;
          const g = c.createRadialGradient(sx * u, sy * u, 0, sx * u, sy * u, rad * u);
          g.addColorStop(0, 'rgba(70,24,16,' + (0.22 + R() * 0.25) + ')'); g.addColorStop(1, 'rgba(70,24,16,0)');
          c.fillStyle = g; c.fillRect((sx - rad) * u, (sy - rad) * u, rad * 2 * u, rad * 2 * u);
        }
      }
      break;
    }
    case 'water':
      for (let i = 0; i < 8; i++) {
        c.strokeStyle = 'rgba(180,220,210,' + (0.08 + (i % 3) * 0.04) + ')'; c.lineWidth = 1 * u;
        c.beginPath(); c.arc((20 + i * 7) * u, (18 + (i % 4) * 10) * u, (8 + i) * u, 0, 6.3); c.stroke();
      }
      break;
  }
  // 3) final grime pass: darken with large-scale noise so nothing looks clean & plastic
  // Clean lab / office / med-bay materials skip this so well-lit rooms stay bright.
  if (!def.clean && TEX_GRIME > 0) {
  const im2 = c.getImageData(0, 0, S, S), e = im2.data;
  for (let i = 0; i < S * S; i++) {
    if (e[i * 4 + 3] < 8) continue;
    const y = (i / S) | 0, k = 1 - (1 - (0.82 + n1[(i + S * 7) % (S * S)] * 0.28 - (y / S) * 0.06)) * TEX_GRIME;
    e[i * 4] *= k; e[i * 4 + 1] *= k; e[i * 4 + 2] *= k;
  }
  c.putImageData(im2, 0, 0);
  }
  return { color: cv, glow };
}

// Normal map from brightness (Sobel filter): bright = raised, dark = sunken.
function normalFromCanvas(cv, strength) {
  const S = cv.width, src = cv.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, S, S).data;
  const h = new Float32Array(S * S);
  for (let i = 0; i < S * S; i++) h[i] = (src[i * 4] * 0.3 + src[i * 4 + 1] * 0.59 + src[i * 4 + 2] * 0.11) / 255;
  const out = document.createElement('canvas'); out.width = out.height = S;
  const oc = out.getContext('2d'), img = oc.createImageData(S, S), d = img.data;
  const at = (x, y) => h[((y + S) % S) * S + ((x + S) % S)];
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const dx = (at(x + 1, y) - at(x - 1, y)) * strength, dy = (at(x, y + 1) - at(x, y - 1)) * strength;
    const len = Math.sqrt(dx * dx + dy * dy + 1), i = (y * S + x) * 4;
    d[i] = (-dx / len * 0.5 + 0.5) * 255; d[i + 1] = (dy / len * 0.5 + 0.5) * 255; d[i + 2] = (1 / len * 0.5 + 0.5) * 255; d[i + 3] = 255;
  }
  oc.putImageData(img, 0, 0);
  return out;
}

const texCache = {}, matCache = {};
// 1.5.2: grime strength for painted textures (1 = as before). Changing it repaints: the caches are cleared.
let TEX_GRIME = 1;
function setTexGrime(k) { k = Math.max(0, Math.min(1, isFinite(k) ? k : 1)); if (k === TEX_GRIME) return; TEX_GRIME = k; for (const c of [texCache, matCache, aoCache]) for (const key of Object.keys(c)) delete c[key]; grimeTexture = null; }
function getTexCanvases(id, size) {
  const key = id + '@' + size;
  if (!texCache[key]) texCache[key] = paintTexture(TEX_DEFS[id] ? id : 'concrete', size);
  return texCache[key];
}
// Small preview images for the editor palette / 2D map
const thumbCache = {};
function getThumb(id, size) {
  size = size || 32; const key = id + ':' + size;
  if (thumbCache[key]) return thumbCache[key];
  const cv = document.createElement('canvas'); cv.width = cv.height = size; const c = cv.getContext('2d');
  if (id === 'sky') { const g = c.createLinearGradient(0, 0, 0, size); g.addColorStop(0, '#0b1a33'); g.addColorStop(1, '#3a4a66'); c.fillStyle = g; c.fillRect(0, 0, size, size); c.fillStyle = '#fff'; for (let i = 0; i < 6; i++) c.fillRect(Math.random() * size, Math.random() * size * .6, 1, 1); }
  else c.drawImage(getTexCanvases(id, 64).color, 0, 0, size, size);
  return (thumbCache[key] = cv);
}
// Turns a canvas into a GPU texture. RepeatWrapping lets one texture tile over big surfaces.
function canvasTex(cv, srgb) {
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  if (srgb) t.encoding = THREE.sRGBEncoding;
  return t;
}
/* Lighting look: dark but readable. Cheap "ambient occlusion" darkens floors/ceilings next to walls
   (a tiny wall-occupancy texture, bilinear-filtered) and the bottom/top of walls, so corners read as shadowed. */
const AO_U = { occ: { value: null }, size: { value: new THREE.Vector2(1, 1) }, wallH: { value: 1.5 } };
function setAoLevel(L) {
  const W = L.w, H = L.h, d = new Uint8Array(W * H * 4);
  for (let i = 0; i < W * H; i++) { const v = L.wall[i] && !L.kind[i] ? 255 : 0; d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v; d[i * 4 + 3] = 255; }
  const t = new THREE.DataTexture(d, W, H, THREE.RGBAFormat); t.magFilter = t.minFilter = THREE.LinearFilter; t.generateMipmaps = false;
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.needsUpdate = true;
  if (AO_U.occ.value) AO_U.occ.value.dispose(); AO_U.occ.value = t; AO_U.size.value.set(W, H); AO_U.wallH.value = L.props.wallH;
}
function aoShader(sh) {
  sh.uniforms.reOcc = AO_U.occ; sh.uniforms.reOccSize = AO_U.size; sh.uniforms.reWallH = AO_U.wallH;
  // 1.6.1: also pass the world-space wall normal (xz) so inner wall-to-wall corners can darken too.
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vReW;\nvarying float vReNy;\nvarying vec2 vReNxz;')
    .replace('#include <project_vertex>', '#include <project_vertex>\nvec4 reWp = vec4(transformed, 1.0);\nvec3 reN = objectNormal;\n#ifdef USE_INSTANCING\nreWp = instanceMatrix * reWp; reN = mat3(instanceMatrix) * reN;\n#endif\nreWp = modelMatrix * reWp; vReW = reWp.xyz; reN = (modelMatrix * vec4(reN, 0.0)).xyz; vReNy = abs(reN.y); vReNxz = reN.xz / max(1e-4, length(reN.xz));');
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D reOcc; uniform vec2 reOccSize; uniform float reWallH; varying vec3 vReW; varying float vReNy; varying vec2 vReNxz;')
    .replace('#include <tonemapping_fragment>', `float reAO = 1.0;
if (vReNy > 0.5) { float o = texture2D(reOcc, vReW.xz / reOccSize).r; reAO = 1.0 - 0.64 * smoothstep(0.0, 0.8, o); }
else {
  // floor-to-wall band (dark at the skirting, gone by ~0.75 m) and ceiling-to-wall band (gone ~0.55 m below the top)
  reAO = mix(0.38, 1.0, smoothstep(0.0, 0.75, vReW.y)) * mix(0.58, 1.0, smoothstep(0.0, 0.55, reWallH - vReW.y));
  // 1.6.1 inner corners: sample the wall map 0.3 m in front of this wall; next to a perpendicular wall the
  // blurred occupancy rises from ~0.2 (open floor) to ~0.6, so the corner fades darker over ~half a metre.
  float oc = texture2D(reOcc, (vReW.xz + vReNxz * 0.3) / reOccSize).r;
  reAO *= mix(1.0, 0.6, smoothstep(0.24, 0.6, oc));
}
gl_FragColor.rgb *= reAO;
#include <tonemapping_fragment>`);
}
// 1.5.4: after ACES, marble cannot leave the shader brighter than mid-grey. Phone Auto often drops the
// post stack, so this ceiling has to live on the material, not in the bloom / grade pass.
function marbleAoShader(sh) {
  aoShader(sh);
  sh.fragmentShader = sh.fragmentShader.replace('#include <dithering_fragment>',
    'gl_FragColor.rgb = min(gl_FragColor.rgb, vec3(0.70));\n#include <dithering_fragment>');
}
// Rim light: a cool fresnel edge so enemies separate from dark walls at any distance.
// 1.6.1: opts.key adds a soft overhead "key light" (diffuse colour lit by how much the surface faces up), and
// opts.spec a fake glint from a light above and in front, so armour plates read as shaped even in dark rooms.
// A few dot products + one pow per pixel; no extra lights, no env maps.
function addRim(m, color, k, o) {
  const key = (o && o.key) || 0, spec = (o && o.spec) || 0;
  m.onBeforeCompile = sh => {
    sh.uniforms.reRim = { value: new THREE.Color(color) }; sh.uniforms.reRimK = { value: k };
    sh.uniforms.reKey = { value: key }; sh.uniforms.reSpec = { value: spec };
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 reRim; uniform float reRimK; uniform float reKey; uniform float reSpec;')
      .replace('#include <tonemapping_fragment>', [
        'vec3 reN = normalize(normal), reV = normalize(vViewPosition);',                       // surface normal, direction to the camera
        'float reF = pow(1.0 - clamp(abs(dot(reN, reV)), 0.0, 1.0), 2.2);',                     // fresnel edge
        'gl_FragColor.rgb += reRim * reF * reRimK;',
        'float reUp = max(dot(reN, normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz)), 0.0);',   // faces the ceiling?
        'gl_FragColor.rgb += diffuseColor.rgb * reUp * reKey;',
        'vec3 reK = normalize((viewMatrix * vec4(0.3, 0.85, 0.42, 0.0)).xyz);',                  // fake key light direction
        'gl_FragColor.rgb += vec3(0.86, 0.92, 1.0) * pow(max(dot(reflect(-reV, reN), reK), 0.0), 18.0) * reSpec;',
        '#include <tonemapping_fragment>'].join('\n'));
  };
  m.customProgramCacheKey = () => 'rim' + k + 'k' + key + 's' + (spec > 0 ? 1 : 0); m.needsUpdate = true; return m;   // spec is a uniform: one program for all
}
function getMaterial(id) {
  const size = Q().tex, key = id + '@' + size;
  if (matCache[key]) return matCache[key];
  const def = TEX_DEFS[id] || TEX_DEFS.concrete, cv = getTexCanvases(id, size);
  const m = new THREE.MeshStandardMaterial({
    map: canvasTex(cv.color, true),
    normalMap: canvasTex(normalFromCanvas(cv.color, def.bump), false),
    roughness: def.rough, metalness: def.metal
  });
  m.normalScale.set(1.18, 1.18);
  const marble = String(id).indexOf('marble') === 0;
  m.onBeforeCompile = marble ? marbleAoShader : aoShader;   // 1.5.4: marble also gets a hard output ceiling (phones with no post stack)
  m.customProgramCacheKey = () => (marble ? 'aoMarble' : 'ao') + (def.alpha ? 'A' : '');   // 1.5.3: a little more bump so walls and floors read as material, not flat paint
  if (def.alpha) { m.alphaTest = 0.5; m.transparent = false; m.side = THREE.DoubleSide; m.depthWrite = true; }
  if (cv.glow) { m.emissiveMap = canvasTex(cv.glow, true); m.emissive = new THREE.Color(0xffffff); m.emissiveIntensity = id === 'bright_panel' ? 0.8 : id === 'light_panel' ? 0.42 : 0.95; }
  m.userData.texId = id;                                         // 1.5.4: Pro's PBR look reads this to swap in a photo map
  return (matCache[key] = m);
}

/* =====================================================================
   GAME DEFINITIONS — tweak these numbers to rebalance the game.
   ===================================================================== */
const ENEMY_DEFS = {
  grunt:  { name: 'Soldier',       hp: 45,  speed: 1.7, range: 9,  dmg: 8,  cd: 1.5, shots: 1, h: 1.0,  r: 0.28, score: 100, proj: 'bolt' },
  drone:  { name: 'Gun Drone',     hp: 25,  speed: 2.6, range: 8,  dmg: 5,  cd: 1.0, shots: 1, h: 0.36, r: 0.22, score: 80,  proj: 'bolt', hover: 0.62 },
  heavy:  { name: 'Heavy Walker',   hp: 120, speed: 1.2, range: 8,  dmg: 6,  cd: 2.0, shots: 3, h: 1.15, r: 0.32, score: 250, proj: 'bolt' },
  turret: { name: 'Sentry Turret', hp: 70,  speed: 0,   range: 12, dmg: 5,  cd: 0.5, shots: 1, h: 0.72, r: 0.3,  score: 150, proj: 'bolt' },
  titan:  { name: 'Titan (Boss)',  hp: 650, speed: 1.0, range: 14, dmg: 22, cd: 1.9, shots: 2, h: 1.3,  r: 0.45, score: 2000, proj: 'rocket' },
  minotaur:{ name: 'Minotaur (Boss)', hp: 900, speed: 1.35, range: 11, dmg: 18, cd: 1.7, shots: 1, h: 2.15, r: 0.5, score: 3500, proj: 'palm', boss: true, melee: 28, meleeR: 1.75, palmSpeed: 7.5, warpCd: 7 }
};
// 1.3.0: def.lift = a full-size enemy that FLOATS this far above the floor (Pro's twin-cannon troopers).
// Unlike def.hover (small drones, centred body), a lifted enemy keeps its full height for hits and aims from its chest.
const liftOf = d => (d && d.lift) || 0;
const WEAPON_DEFS = [
  { id: 'wrench',  name: 'Wrench',          ammo: null,      cd: 0.45, dmg: 30, melee: true, range: 1.15, snd: 'wrench' },
  { id: 'pistol',  name: 'Pulse Cannon',    ammo: null,    cd: 0.13, dmg: 28, pellets: 1, spread: 0.008, auto: true, proj: 'pulse', speed: 22, recoil: 0.14, snd: 'pulse' },
  { id: 'shotgun', name: 'Combat Shotgun',  ammo: 'shells',  cd: 0.85, dmg: 9,  pellets: 8, spread: 0.085, snd: 'shotgun' },
  { id: 'rifle',   name: 'Assault Rifle',     ammo: 'bullets', cd: 0.095,dmg: 10, pellets: 1, spread: 0.03, auto: true, snd: 'rifle' },
  { id: 'plasma',  name: 'Plasma Caster',   ammo: 'cells',   cd: 0.12, dmg: 20, proj: 'plasma', speed: 15, auto: true, snd: 'plasma' },
  { id: 'rocket',  name: 'Rocket Launcher', ammo: 'rockets', cd: 0.9,  dmg: 110, proj: 'rocket', speed: 9, splash: 1.9, snd: 'rocket' },
  // 1.3.0: single-shot disposable-style tube. Faster rocket, bigger blast, corkscrew smoke trail.
  { id: 'law',     name: 'LAW Launcher',    ammo: 'rockets', cd: 1.25, dmg: 150, proj: 'law', speed: 13, splash: 2.4, snd: 'rocket' }
];
const MAG_SIZE = [0, 0, 6, 30, 40, 1, 1], RELOAD_TIME = [0, 0, 1.7, 1.5, 1.4, 1.9, 2.2];
// Grenades: thrown with T (or the NADE touch button), ~2.5 s fuse, bounce off walls and floors.
const GRENADE = { max: 5, start: 2, fuse: 2.5, dmg: 95, rad: 2.3, speed: 7.5 };
const AMMO_MAX = { bullets: 300, shells: 60, cells: 300, rockets: 30 };
const PICKUP_DEFS = {
  health:       { name: 'Stimpack',        give: { hp: 20 } },
  medkit:       { name: 'Medkit',          give: { hp: 50 } },
  armor:        { name: 'Armor Vest',      give: { armor: 50 } },
  armor_heavy:  { name: 'Heavy Armor',     give: { armor: 100 } },
  ammo_bullets: { name: 'Bullet Box',      give: { bullets: 30 } },
  ammo_shells:  { name: 'Shell Box',       give: { shells: 10 } },
  ammo_cells:   { name: 'Energy Cells',    give: { cells: 40 } },
  ammo_rockets: { name: 'Rockets',         give: { rockets: 4 } },
  key_red:      { name: 'Red Keycard',     give: { key: 'red' } },
  key_blue:     { name: 'Blue Keycard',    give: { key: 'blue' } },
  key_yellow:   { name: 'Yellow Keycard',  give: { key: 'yellow' } },
  w_shotgun:    { name: 'Combat Shotgun',  give: { weapon: 2, shells: 8 } },
  w_rifle:      { name: 'Assault Rifle',     give: { weapon: 3, bullets: 40 } },
  w_plasma:     { name: 'Plasma Caster',   give: { weapon: 4, cells: 40 } },
  w_rocket:     { name: 'Rocket Launcher', give: { weapon: 5, rockets: 5 } },
  w_law:        { name: 'LAW Launcher',    give: { weapon: 6, rockets: 3 } },
  grenades:     { name: 'Frag Grenades',   give: { grenades: 2 } },
  chip:         { name: 'Data Chip (secret)', give: { secret: 1 } }
};
const PROP_DEFS = {
  crate:     { name: 'Supply Crate',   solid: 0.32 },
  crate_tall:{ name: 'Crate Stack',    solid: 0.34 },
  barrel:    { name: 'Explosive Barrel', solid: 0.22, hp: 20 },
  pillar:    { name: 'Steel Pillar',   solid: 0.26 },
  desk:      { name: 'Desk',           solid: 0.36 },
  terminal:  { name: 'Terminal',       solid: 0.25 },
  server:    { name: 'Server Rack',    solid: 0.4 },
  pipes:     { name: 'Pipe Cluster',   solid: 0.25 },
  generator: { name: 'Generator',      solid: 0.45 },
  locker:    { name: 'Lockers',        solid: 0.3 },
  lamp:      { name: 'Floor Lamp',     solid: 0.12 },
  cone:      { name: 'Traffic Cone',   solid: 0 },
  debris:    { name: 'Debris',         solid: 0 },
  sandbags:  { name: 'Sandbags',       solid: 0.42 },
  console:   { name: 'Control Console', solid: 0.4 },
  med_cabinet:{ name: 'Med Cabinet',    solid: 0.28 },
  lab_bench: { name: 'Lab Bench',      solid: 0.38 },
  vat:       { name: 'Chem Vat',       solid: 0.36 },
  fan:       { name: 'Industrial Fan', solid: 0.3 },
  extinguisher:{ name: 'Extinguisher', solid: 0.1 },
  vent:      { name: 'Vent Grille',    solid: 0.28 },
  shelves:   { name: 'Metal Shelves',  solid: 0.36 },
  minotaur_statue: { name: 'Minotaur Statue', solid: 0.42 },
  throne:    { name: 'Marble Throne',  solid: 0.48 },
  brazier:   { name: 'Brazier',        solid: 0.16 },
  sigil:     { name: 'Occult Sigil',   solid: 0 }
};
const KEY_COLORS = { red: '#ff2d2d', blue: '#2d8bff', yellow: '#ffd21f' };

/* =====================================================================
   PROCEDURAL 3D MODELS — built from boxes & cylinders, so the game
   works with zero model files. Each model faces +Z with its feet at y=0.
   ===================================================================== */
let grimeTexture = null;
function grime() { if (!grimeTexture) grimeTexture = canvasTex(getTexCanvases('concrete', 128).color, true); return grimeTexture; }
function mat(color, o) {
  o = o || {};
  return new THREE.MeshStandardMaterial({ color, map: o.noMap ? null : grime(), roughness: o.rough !== undefined ? o.rough : 0.7, metalness: o.metal !== undefined ? o.metal : 0.45, flatShading: true, emissive: new THREE.Color(o.emissive || 0) });
}
const glowMat = (color) => new THREE.MeshBasicMaterial({ color });
function box(parent, w, h, d, m, x, y, z) { const me = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); me.position.set(x || 0, y || 0, z || 0); parent.add(me); return me; }
function cyl(parent, rt, rb, h, seg, m, x, y, z) { const me = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), m); me.position.set(x || 0, y || 0, z || 0); parent.add(me); return me; }

function buildScoutMech(hull, dark, glow, heavy) {
  // Two-legged mech with "backwards knee" legs and twin arm cannons.
  const g = new THREE.Group(), legs = [];
  [-1, 1].forEach(side => {
    const hip = new THREE.Group(); hip.position.set(side * 0.13, 0.52, 0); g.add(hip);
    box(hip, 0.09, 0.26, 0.11, hull, 0, -0.12, 0.02).rotation.x = -0.25;
    const knee = new THREE.Group(); knee.position.set(0, -0.24, 0.06); hip.add(knee);
    box(knee, 0.07, 0.26, 0.08, dark, 0, -0.12, -0.03).rotation.x = 0.35;
    box(knee, 0.12, 0.04, 0.2, dark, 0, -0.26, 0.0);
    cyl(hip, 0.055, 0.055, 0.1, 6, dark).rotation.z = Math.PI / 2;
    legs.push(hip);
  });
  box(g, 0.34, 0.1, 0.22, dark, 0, 0.56, 0);
  box(g, 0.42, 0.26, 0.3, hull, 0, 0.72, 0.01).rotation.x = 0.06;
  box(g, 0.3, 0.08, 0.06, dark, 0, 0.66, 0.17);
  const head = box(g, 0.2, 0.11, 0.18, hull, 0, 0.9, 0.06);
  box(head, 0.16, 0.035, 0.02, glow, 0, 0.005, 0.095);
  cyl(g, 0.008, 0.008, 0.16, 4, dark, -0.08, 1.0, -0.02);
  [-1, 1].forEach(side => {
    box(g, 0.12, 0.08, 0.2, hull, side * 0.27, 0.82, 0);
    box(g, 0.08, 0.16, 0.1, dark, side * 0.28, 0.7, 0.02).rotation.x = -0.2;
    cyl(g, 0.035, 0.04, 0.3, 6, dark, side * 0.28, 0.63, 0.17).rotation.x = Math.PI / 2;
    cyl(g, 0.02, 0.02, 0.02, 6, glow, side * 0.28, 0.63, 0.33).rotation.x = Math.PI / 2;
    if (heavy) { box(g, 0.18, 0.14, 0.26, hull, side * 0.3, 0.93, -0.02).rotation.z = side * 0.25; box(g, 0.1, 0.1, 0.1, dark, side * 0.12, 0.92, -0.16); }
  });
  if (heavy) box(g, 0.3, 0.22, 0.14, dark, 0, 0.8, -0.2);
  g.userData.legs = legs;
  return g;
}
function buildDrone(hull, dark, glow) {
  // Hovering sentry: body is centered at y=0, hover height is added in the game loop.
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.IcosahedronGeometry(0.15, 0), hull); body.scale.set(1.15, 0.8, 1.15); g.add(body);
  box(g, 0.2, 0.05, 0.08, dark, 0, -0.01, 0.13);
  const eye = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), glow); eye.position.set(0, 0, 0.17); g.add(eye);
  const rotor = new THREE.Group(); rotor.position.y = 0.06;
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.022, 4, 16), dark); ring.rotation.x = Math.PI / 2; rotor.add(ring);
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; box(rotor, 0.24, 0.02, 0.03, hull, Math.cos(a) * 0.13, 0, Math.sin(a) * 0.13).rotation.y = -a; cyl(rotor, 0.06, 0.06, 0.012, 8, dark, Math.cos(a) * 0.25, 0.03, Math.sin(a) * 0.25); }
  g.add(rotor);
  cyl(g, 0.018, 0.024, 0.2, 6, dark, 0, -0.12, 0.08).rotation.x = Math.PI / 2;
  g.userData.rotor = rotor;
  return g;
}
function buildTitan(hull, dark, glow) {
  const g = new THREE.Group(), legs = [];
  [-1, 1].forEach(side => {
    const hip = new THREE.Group(); hip.position.set(side * 0.22, 0.62, 0); g.add(hip);
    box(hip, 0.16, 0.32, 0.18, hull, 0, -0.14, 0);
    const knee = new THREE.Group(); knee.position.set(0, -0.3, 0.04); hip.add(knee);
    box(knee, 0.13, 0.28, 0.14, dark, 0, -0.12, 0); box(knee, 0.24, 0.07, 0.32, dark, 0, -0.285, 0.03); box(knee, 0.15, 0.1, 0.06, hull, 0, 0, 0.1);
    legs.push(hip);
  });
  box(g, 0.5, 0.14, 0.3, dark, 0, 0.66, 0); box(g, 0.7, 0.36, 0.42, hull, 0, 0.9, 0); box(g, 0.56, 0.12, 0.36, dark, 0, 1.1, -0.02);
  const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.07, 0), glow); core.position.set(0, 0.9, 0.22); g.add(core);
  const head = box(g, 0.22, 0.12, 0.2, hull, 0, 1.2, 0.08); box(head, 0.18, 0.035, 0.02, glow, 0, 0, 0.105);
  [-1, 1].forEach(side => {
    box(g, 0.2, 0.18, 0.3, hull, side * 0.45, 1.05, 0);
    cyl(g, 0.06, 0.07, 0.46, 6, dark, side * 0.45, 1.13, 0.2).rotation.x = Math.PI / 2;
    cyl(g, 0.04, 0.04, 0.02, 6, glow, side * 0.45, 1.13, 0.44).rotation.x = Math.PI / 2;
    box(g, 0.13, 0.36, 0.15, dark, side * 0.44, 0.74, 0.04).rotation.x = -0.15;
    box(g, 0.16, 0.12, 0.2, hull, side * 0.44, 0.54, 0.1);
  });
  g.userData.legs = legs; g.userData.core = core;
  return g;
}
function buildTurret(hull, dark, glow) {
  const g = new THREE.Group();
  cyl(g, 0.3, 0.36, 0.12, 8, dark, 0, 0.06, 0); cyl(g, 0.1, 0.14, 0.36, 8, hull, 0, 0.3, 0);
  const head = new THREE.Group(); head.position.y = 0.55; g.add(head);
  box(head, 0.36, 0.2, 0.3, hull, 0, 0, 0); box(head, 0.3, 0.05, 0.02, glow, 0, 0.04, 0.16);
  [-0.09, 0.09].forEach(x => { cyl(head, 0.03, 0.035, 0.36, 6, dark, x, -0.03, 0.3).rotation.x = Math.PI / 2; });
  box(head, 0.08, 0.1, 0.14, dark, 0.2, 0, -0.04);
  g.userData.head = head;
  return g;
}
function buildEnemyMesh(sub) {
  const pal = { grunt: [0x6b7280, 0x2b2f38, 0xff3b1f], drone: [0x55606e, 0x22262e, 0x38f2ff], heavy: [0x7a2e24, 0x2a1e1c, 0xffaa00], turret: [0x5a6148, 0x24271f, 0xff2222], titan: [0x7a5a3a, 0x2a2420, 0xff6a00] }[sub] || [0x6b7280, 0x2b2f38, 0xff3b1f];
  const hull = mat(pal[0], { metal: 0.55, rough: 0.62, emissive: 0x0d0f14 }), dark = mat(pal[1], { metal: 0.6, rough: 0.6, emissive: 0x060709 }), glow = glowMat(pal[2]);
  let m;
  if (sub === 'drone') m = buildDrone(hull, dark, glow);
  else if (sub === 'titan') m = buildTitan(hull, dark, glow);
  else if (sub === 'minotaur') m = buildMinotaurProc(hull, dark, glow);
  else if (sub === 'turret') m = buildTurret(hull, dark, glow);
  else { m = buildScoutMech(hull, dark, glow, sub === 'heavy'); if (sub === 'heavy') m.scale.setScalar(1.12); }
  const root = new THREE.Group(); root.add(m);
  addRim(hull, 0x9fc4ff, 0.42); addRim(dark, 0x9fc4ff, 0.42);
  root.userData = { proc: m, mats: [hull, dark], glow, phase: Math.random() * 6 };
  return root;
}

function buildMinotaurProc(hull, dark, glow) {
  // Fallback boss / statue body (used if the CC0 GLB is missing). Bull head, horns, hulking frame.
  const g = new THREE.Group(), stone = hull, hide = dark;
  function leg(sx) {
    const lg = new THREE.Group();
    cyl(lg, 0.13, 0.11, 0.5, 6, hide, sx * 0.18, 0.72, 0.02).rotation.x = 0.12;
    cyl(lg, 0.09, 0.08, 0.42, 6, hide, sx * 0.2, 0.34, 0.1);
    box(lg, 0.16, 0.1, 0.2, stone, sx * 0.2, 0.07, 0.12);
    g.add(lg);
  }
  leg(-1); leg(1);
  box(g, 0.62, 0.55, 0.38, stone, 0, 1.22, 0);
  box(g, 0.78, 0.34, 0.42, stone, 0, 1.55, 0.02);
  cyl(g, 0.14, 0.16, 0.22, 6, stone, 0, 1.8, 0.05);
  box(g, 0.44, 0.3, 0.32, hide, 0, 0.95, 0.12);
  [-1, 1].forEach(s => {
    cyl(g, 0.1, 0.09, 0.46, 6, stone, s * 0.48, 1.42, 0.04).rotation.z = s * 0.35;
    cyl(g, 0.08, 0.08, 0.4, 6, stone, s * 0.62, 1.08, 0.06);
    box(g, 0.14, 0.14, 0.14, hide, s * 0.68, 0.86, 0.06);
  });
  const head = new THREE.Group(); head.position.set(0, 1.98, 0.1); g.add(head);
  box(head, 0.34, 0.3, 0.32, stone, 0, 0, 0);
  box(head, 0.24, 0.18, 0.28, stone, 0, -0.04, 0.22);
  box(head, 0.36, 0.08, 0.12, hide, 0, 0.12, 0.12);
  cyl(head, 0.035, 0.035, 0.05, 6, glow, -0.08, 0.04, 0.14).rotation.x = Math.PI / 2;
  cyl(head, 0.035, 0.035, 0.05, 6, glow, 0.08, 0.04, 0.14).rotation.x = Math.PI / 2;
  [-1, 1].forEach(s => {
    const pts = [[s * 0.12, 0.14, 0], [s * 0.32, 0.4, -0.04], [s * 0.28, 0.7, -0.14]];
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1], mid = [(a[0]+b[0])/2, (a[1]+b[1])/2, (a[2]+b[2])/2];
      const len = Math.hypot(b[0]-a[0], b[1]-a[1], b[2]-a[2]);
      const hn = cyl(head, 0.05 * (1 - i * 0.35), 0.07 * (1 - i * 0.25), len, 5, stone, mid[0], mid[1], mid[2]);
      hn.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(b[0]-a[0], b[1]-a[1], b[2]-a[2]).normalize());
    }
  });
  g.userData.legs = [];
  return g;
}

function buildPropMesh(sub) {
  const g = new THREE.Group();
  const wood = mat(0x7a5530, { rough: 0.85, metal: 0 }), steel = mat(0x5b6472, { metal: 0.65, rough: 0.5 }), darkS = mat(0x2a2e35, { metal: 0.6, rough: 0.55 });
  switch (sub) {
    case 'crate': box(g, 0.6, 0.6, 0.6, wood, 0, 0.3, 0); box(g, 0.62, 0.06, 0.62, steel, 0, 0.57, 0); box(g, 0.62, 0.06, 0.62, steel, 0, 0.03, 0); box(g, 0.08, 0.6, 0.62, steel, 0, 0.3, 0); break;
    case 'crate_tall': box(g, 0.64, 0.6, 0.64, wood, 0, 0.3, 0); box(g, 0.5, 0.5, 0.5, mat(0x3f5a2a, { rough: 0.8 }), 0.02, 0.85, 0.02).rotation.y = 0.3; box(g, 0.66, 0.05, 0.66, steel, 0, 0.6, 0); break;
    case 'barrel': { const red = mat(0x8f1d1a, { metal: 0.4, rough: 0.55 }); cyl(g, 0.21, 0.21, 0.62, 12, red, 0, 0.31, 0); cyl(g, 0.215, 0.215, 0.04, 12, steel, 0, 0.2, 0); cyl(g, 0.215, 0.215, 0.04, 12, steel, 0, 0.45, 0); cyl(g, 0.12, 0.12, 0.012, 10, glowMat(0x9dff3a), 0, 0.626, 0); box(g, 0.12, 0.1, 0.01, glowMat(0xffc21a), 0, 0.33, 0.212); break; }
    case 'pillar': cyl(g, 0.2, 0.24, 1.6, 8, steel, 0, 0.8, 0); box(g, 0.54, 0.12, 0.54, darkS, 0, 0.06, 0); box(g, 0.05, 0.6, 0.02, glowMat(0x38bdf8), 0, 0.8, 0.22); break;
    case 'desk': box(g, 0.9, 0.05, 0.5, steel, 0, 0.42, 0); [[-0.4, -0.2], [0.4, -0.2], [-0.4, 0.2], [0.4, 0.2]].forEach(p => box(g, 0.05, 0.42, 0.05, darkS, p[0], 0.21, p[1])); box(g, 0.32, 0.2, 0.03, darkS, 0.1, 0.56, -0.1).rotation.x = -0.2; box(g, 0.28, 0.16, 0.01, glowMat(0x1aa7ff), 0.1, 0.56, -0.08).rotation.x = -0.2; break;
    case 'terminal': box(g, 0.44, 0.9, 0.34, darkS, 0, 0.45, 0); box(g, 0.36, 0.26, 0.02, glowMat(0x22ff99), 0, 0.68, 0.17); box(g, 0.4, 0.06, 0.2, steel, 0, 0.45, 0.22).rotation.x = 0.4; break;
    case 'server': { box(g, 0.7, 1.3, 0.6, darkS, 0, 0.65, 0); for (let i = 0; i < 8; i++) { box(g, 0.6, 0.11, 0.02, steel, 0, 0.18 + i * 0.14, 0.305); box(g, 0.04, 0.03, 0.01, glowMat(i % 3 ? 0x38f2ff : 0x48ff7a), 0.22, 0.18 + i * 0.14, 0.32); } break; }
    case 'pipes': [-0.12, 0.05, 0.16].forEach((x, i) => { cyl(g, 0.06 + i * 0.015, 0.06 + i * 0.015, 1.6, 8, i === 1 ? mat(0x7b4a1e, { metal: 0.5 }) : steel, x, 0.8, (i % 2) * 0.08); }); box(g, 0.4, 0.06, 0.25, darkS, 0, 0.5, 0.04); break;
    case 'generator': box(g, 0.9, 0.6, 0.6, mat(0x5d6a2c, { metal: 0.4, rough: 0.7 }), 0, 0.3, 0); cyl(g, 0.2, 0.2, 0.7, 10, steel, 0, 0.75, 0); box(g, 0.3, 0.12, 0.02, glowMat(0xffb020), 0.2, 0.42, 0.31); box(g, 0.94, 0.05, 0.64, darkS, 0, 0.62, 0); break;
    case 'locker': for (let i = 0; i < 3; i++) { box(g, 0.25, 1.2, 0.4, mat(0x3c4f66, { metal: 0.6 }), -0.27 + i * 0.27, 0.6, 0); box(g, 0.12, 0.02, 0.01, darkS, -0.27 + i * 0.27, 1.05, 0.205); } break;
    case 'lamp': cyl(g, 0.025, 0.035, 1.1, 6, steel, 0, 0.55, 0); box(g, 0.26, 0.04, 0.26, darkS, 0, 0.02, 0); { const b = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), glowMat(0xffd08a)); b.position.y = 1.14; g.add(b); } break;
    case 'cone': { const o = mat(0xff6a00, { metal: 0, rough: 0.6 }); cyl(g, 0.02, 0.12, 0.34, 10, o, 0, 0.19, 0); box(g, 0.28, 0.03, 0.28, o, 0, 0.015, 0); cyl(g, 0.07, 0.085, 0.05, 10, glowMat(0xffffff), 0, 0.22, 0); break; }
    case 'debris': for (let i = 0; i < 6; i++) { const b = box(g, rand(0.08, 0.22), rand(0.04, 0.1), rand(0.08, 0.2), i % 2 ? mat(0x6b6b66, { metal: 0 }) : darkS, rand(-0.3, 0.3), 0.04, rand(-0.3, 0.3)); b.rotation.set(rand(-0.4, 0.4), rand(0, 3), rand(-0.4, 0.4)); } break;
    case 'sandbags': { const s = mat(0x6e6448, { metal: 0, rough: 0.95 }); for (let r = 0; r < 3; r++) for (let i = 0; i < 3; i++) { const b = box(g, 0.32, 0.14, 0.22, s, -0.32 + i * 0.32 + (r % 2) * 0.08, 0.07 + r * 0.14, 0); b.scale.set(1, 1, 1); } break; }
    case 'console': {
      const body = mat(0x2a3038, { metal: 0.55, rough: 0.45 }), pale = mat(0x4a5560, { metal: 0.5, rough: 0.4 });
      box(g, 0.95, 0.08, 0.55, pale, 0, 0.72, 0);
      box(g, 0.9, 0.64, 0.5, body, 0, 0.36, 0);
      box(g, 0.42, 0.28, 0.04, darkS, -0.22, 0.98, -0.08).rotation.x = -0.35;
      box(g, 0.38, 0.24, 0.01, glowMat(0x3ad0ff), -0.22, 0.98, -0.055).rotation.x = -0.35;
      box(g, 0.32, 0.22, 0.04, darkS, 0.24, 0.94, -0.06).rotation.x = -0.3;
      box(g, 0.28, 0.18, 0.01, glowMat(0x7cff6a), 0.24, 0.94, -0.04).rotation.x = -0.3;
      for (let i = 0; i < 6; i++) box(g, 0.05, 0.02, 0.05, i % 2 ? glowMat(0xffb020) : pale, -0.35 + i * 0.12, 0.78, 0.16);
      break;
    }
    case 'med_cabinet': {
      const white = mat(0xd8dee4, { metal: 0.15, rough: 0.35, noMap: true });
      box(g, 0.5, 1.15, 0.32, white, 0, 0.58, 0);
      box(g, 0.44, 0.5, 0.02, mat(0xb8c4cc, { metal: 0.2, rough: 0.25, noMap: true }), 0, 0.82, 0.16);
      box(g, 0.08, 0.02, 0.01, darkS, 0.14, 0.72, 0.17);
      box(g, 0.16, 0.03, 0.02, glowMat(0xff3b3b), 0, 1.08, 0.165); // red cross bar
      box(g, 0.03, 0.16, 0.02, glowMat(0xff3b3b), 0, 1.08, 0.165);
      box(g, 0.44, 0.4, 0.28, mat(0xc8d0d6, { metal: 0.2, rough: 0.4, noMap: true }), 0, 0.28, 0);
      break;
    }
    case 'lab_bench': {
      const top = mat(0xc8c2b6, { metal: 0.05, rough: 0.4, noMap: true }), leg = mat(0x3a4048, { metal: 0.6, rough: 0.4 });
      box(g, 1.05, 0.06, 0.5, mat(0x4a5560, { metal: 0.25, rough: 0.45, noMap: true }), 0, 0.62, 0);
      [[-0.46, -0.2], [0.46, -0.2], [-0.46, 0.2], [0.46, 0.2]].forEach(p => box(g, 0.05, 0.62, 0.05, leg, p[0], 0.31, p[1]));
      box(g, 0.22, 0.18, 0.18, mat(0x8aa0aa, { metal: 0.3, rough: 0.35, noMap: true }), -0.3, 0.76, 0); // sample box
      cyl(g, 0.04, 0.04, 0.16, 8, glowMat(0x7ec8ff), 0.1, 0.76, 0.05); // vial
      box(g, 0.2, 0.14, 0.02, glowMat(0x3ad0ff), 0.34, 0.76, -0.08).rotation.x = -0.2;
      break;
    }
    case 'vat': {
      const tank = mat(0x4a5850, { metal: 0.55, rough: 0.45 }), band = mat(0xc8a020, { metal: 0.3, rough: 0.5 });
      cyl(g, 0.32, 0.32, 0.95, 12, tank, 0, 0.5, 0);
      cyl(g, 0.33, 0.33, 0.08, 12, band, 0, 0.35, 0);
      cyl(g, 0.33, 0.33, 0.08, 12, band, 0, 0.72, 0);
      cyl(g, 0.12, 0.12, 0.08, 8, steel, 0, 1.02, 0);
      cyl(g, 0.04, 0.04, 0.3, 8, steel, 0.28, 1.0, 0).rotation.z = 0.6;
      box(g, 0.08, 0.1, 0.01, glowMat(0x9dff3a), 0, 0.55, 0.33);
      break;
    }
    case 'fan': {
      const cage = mat(0x3e4650, { metal: 0.65, rough: 0.4 });
      box(g, 0.16, 0.7, 0.16, darkS, 0, 0.35, 0);
      cyl(g, 0.34, 0.34, 0.08, 12, cage, 0, 0.85, 0).rotation.x = Math.PI / 2;
      cyl(g, 0.06, 0.06, 0.1, 8, steel, 0, 0.85, 0.02).rotation.x = Math.PI / 2;
      for (let i = 0; i < 4; i++) {
        const b = box(g, 0.08, 0.28, 0.02, steel, 0, 0.85, 0.04);
        b.rotation.z = i * Math.PI / 2; b.position.set(Math.cos(i * Math.PI / 2) * 0.12, 0.85, 0.04);
      }
      break;
    }
    case 'extinguisher': {
      const red = mat(0x9a1c18, { metal: 0.35, rough: 0.45 });
      cyl(g, 0.08, 0.09, 0.48, 10, red, 0, 0.3, 0);
      cyl(g, 0.03, 0.03, 0.12, 8, steel, 0.06, 0.58, 0).rotation.z = 0.7;
      box(g, 0.04, 0.06, 0.04, darkS, 0, 0.56, 0);
      box(g, 0.1, 0.04, 0.02, glowMat(0xffd21f), 0, 0.38, 0.085);
      break;
    }
    case 'vent': {
      box(g, 0.7, 0.45, 0.14, darkS, 0, 0.35, 0);
      for (let i = 0; i < 5; i++) box(g, 0.62, 0.03, 0.04, steel, 0, 0.18 + i * 0.08, 0.06);
      break;
    }
    case 'shelves': {
      box(g, 0.8, 0.05, 0.36, steel, 0, 0.08, 0);
      box(g, 0.8, 0.05, 0.36, steel, 0, 0.4, 0);
      box(g, 0.8, 0.05, 0.36, steel, 0, 0.72, 0);
      box(g, 0.06, 0.76, 0.36, darkS, -0.37, 0.38, 0);
      box(g, 0.06, 0.76, 0.36, darkS, 0.37, 0.38, 0);
      break;
    }
    case 'throne': {
      const mb = mat(0xc8c0b4, { rough: 0.42, metal: 0.05 }), dk = mat(0x5a5248, { rough: 0.55, metal: 0.04 });
      const gd = mat(0xb8963a, { rough: 0.48, metal: 0.82, emissive: 0x2a1c08 });
      box(g, 0.95, 0.16, 0.85, mb, 0, 0.5, 0.05);
      box(g, 0.18, 0.5, 0.18, dk, -0.36, 0.25, -0.3); box(g, 0.18, 0.5, 0.18, dk, 0.36, 0.25, -0.3);
      box(g, 0.18, 0.5, 0.18, dk, -0.36, 0.25, 0.32); box(g, 0.18, 0.5, 0.18, dk, 0.36, 0.25, 0.32);
      box(g, 0.95, 1.15, 0.18, mb, 0, 1.15, -0.34);
      box(g, 0.16, 0.7, 0.16, dk, -0.46, 1.55, -0.34); box(g, 0.16, 0.7, 0.16, dk, 0.46, 1.55, -0.34);
      box(g, 0.12, 0.22, 0.5, mb, -0.5, 0.7, 0.05); box(g, 0.12, 0.22, 0.5, mb, 0.5, 0.7, 0.05);
      box(g, 0.98, 0.035, 0.06, gd, 0, 0.59, 0.46);
      box(g, 0.06, 0.035, 0.85, gd, -0.48, 0.59, 0.05); box(g, 0.06, 0.035, 0.85, gd, 0.48, 0.59, 0.05);
      box(g, 1.0, 0.045, 0.2, gd, 0, 1.75, -0.34);
      box(g, 0.14, 0.035, 0.52, gd, -0.5, 0.82, 0.05); box(g, 0.14, 0.035, 0.52, gd, 0.5, 0.82, 0.05);
      box(g, 0.26, 0.26, 0.03, gd, 0, 1.22, -0.24);
      break;
    }
    case 'brazier': {
      const iron = mat(0x2a2622, { metal: 0.55, rough: 0.5 }), ember = glowMat(0xff5510);
      cyl(g, 0.08, 0.11, 0.55, 7, iron, 0, 0.28, 0);
      cyl(g, 0.2, 0.14, 0.12, 8, iron, 0, 0.6, 0);
      cyl(g, 0.14, 0.14, 0.05, 8, ember, 0, 0.64, 0);
      const fl = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.32, 5), new THREE.MeshBasicMaterial({ color: 0xffa020, transparent: true, opacity: 0.85, depthWrite: false }));
      fl.position.y = 0.84; g.add(fl); g.userData.flame = fl;
      break;
    }
    case 'sigil': {
      const canv = document.createElement('canvas'); canv.width = canv.height = 256;
      const cx = canv.getContext('2d'); cx.clearRect(0, 0, 256, 256);
      cx.strokeStyle = 'rgba(210,160,70,0.95)'; cx.lineWidth = 5; cx.lineJoin = 'miter';
      const mid = 128, r = 100;
      cx.beginPath(); cx.arc(mid, mid, r, 0, 7); cx.stroke();
      cx.beginPath(); cx.arc(mid, mid, r * 0.86, 0, 7); cx.stroke();
      cx.beginPath();
      for (let i = 0; i <= 5; i++) { const a = -Math.PI / 2 + i * 4 * Math.PI / 5; const px = mid + Math.cos(a) * r * 0.78, py = mid + Math.sin(a) * r * 0.78; if (i === 0) cx.moveTo(px, py); else cx.lineTo(px, py); }
      cx.closePath(); cx.stroke();
      const tex = new THREE.CanvasTexture(canv); tex.encoding = THREE.sRGBEncoding;
      const pl = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 1.8), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: 0xffe0a8 }));
      pl.rotation.x = -Math.PI / 2; pl.position.y = 0.02; g.add(pl);
      break;
    }
    case 'minotaur_statue': {
      const st = mat(0x9a9488, { rough: 0.86, metal: 0.08 }), dk = mat(0x4a4440, { rough: 0.9, metal: 0.05 }), gl = glowMat(0x4a1510);
      const body = buildMinotaurProc(st, dk, gl); body.scale.setScalar(1.05); g.add(body);
      box(g, 0.7, 0.16, 0.55, st, 0, 0.08, 0);
      break;
    }
    default: box(g, 0.4, 0.4, 0.4, steel, 0, 0.2, 0);
  }
  return g;
}

function buildWeaponMesh(idx) {
  // First-person weapon, in camera space, barrel pointing down -Z.
  const g = new THREE.Group(), inner = new THREE.Group(); g.add(inner);
  const body = mat(0x272a30, { metal: 0.8, rough: 0.5, emissive: 0x0c0d10 }), dark = mat(0x1b1e24, { metal: 0.6, rough: 0.5, emissive: 0x0a0b0e });
  const acc = glowMat([0xffb020, 0x38bdf8, 0xf97316, 0x22d3ee, 0x7cff4f, 0xff3b30, 0xff7a1a][idx] || 0xffffff);
  let mz = -0.3;
  if (idx === 0) { // wrench
    box(inner, 0.035, 0.035, 0.34, mat(0x8a8f98, { metal: 0.9, rough: 0.3 }), 0, 0, -0.12);
    box(inner, 0.1, 0.03, 0.06, mat(0x8a8f98, { metal: 0.9, rough: 0.3 }), 0, 0, -0.3); box(inner, 0.04, 0.04, 0.12, mat(0xaa2222, { metal: 0.1 }), 0, 0, 0.02); mz = -0.32;
  } else if (idx === 1) { // Pulse Cannon — procedural port of early DYSTOPIA v2 default (commit 16322b7)
    const rust = mat(0x5c4030, { metal: 0.55, rough: 0.55 }), grip = mat(0x1a1510, { metal: 0.3, rough: 0.7 });
    const coilM = glowMat(0xf59e0b), flesh = mat(0x6b3a2a, { metal: 0.1, rough: 0.85 }), bodyP = mat(0x2a241c, { metal: 0.75, rough: 0.38 });
    box(inner, 0.07, 0.084, 0.24, bodyP, 0, 0, -0.02);
    cyl(inner, 0.038, 0.046, 0.24, 12, rust, 0, 0.01, -0.2).rotation.x = Math.PI / 2;
    cyl(inner, 0.015, 0.017, 0.18, 10, bodyP, 0, 0.01, -0.34).rotation.x = Math.PI / 2;
    for (let i = 0; i < 3; i++) {
      const coil = new THREE.Mesh(new THREE.TorusGeometry(0.042, 0.008, 6, 14), coilM);
      coil.position.set(0, 0.01, -0.14 - i * 0.05); inner.add(coil);
      const wrap = new THREE.Mesh(new THREE.TorusGeometry(0.046, 0.004, 4, 10), flesh);
      wrap.position.copy(coil.position); wrap.rotation.z = 0.4; inner.add(wrap);
    }
    box(inner, 0.026, 0.042, 0.034, coilM, 0.044, 0.025, -0.04);
    box(inner, 0.026, 0.042, 0.034, coilM, 0.044, 0.025, -0.09);
    for (let i = 0; i < 4; i++) box(inner, 0.01, 0.017, 0.034, rust, -0.038, 0.034, -0.1 - i * 0.034);
    box(inner, 0.017, 0.013, 0.15, bodyP, 0, 0.058, -0.06);
    cyl(inner, 0.015, 0.015, 0.07, 10, rust, 0, 0.084, -0.02).rotation.x = Math.PI / 2;
    box(inner, 0.03, 0.076, 0.042, grip, 0, -0.067, 0.02).rotation.x = 0.35;
    box(inner, 0.034, 0.042, 0.092, rust, 0, 0, 0.13);
    box(inner, 0.012, 0.008, 0.04, acc, 0, 0.05, -0.08);
    inner.scale.setScalar(0.62); // keep the v2 silhouette, but at a compact first-person size
    mz = -0.27;
  } else if (idx === 2) { // shotgun
    box(inner, 0.07, 0.08, 0.32, body, 0, 0, -0.12); cyl(inner, 0.022, 0.022, 0.36, 8, dark, -0.017, 0.015, -0.38).rotation.x = Math.PI / 2; cyl(inner, 0.022, 0.022, 0.36, 8, dark, 0.017, 0.015, -0.38).rotation.x = Math.PI / 2;
    box(inner, 0.06, 0.05, 0.14, mat(0x5a3a1e, { metal: 0 }), 0, -0.035, -0.34); box(inner, 0.05, 0.13, 0.05, dark, 0, -0.09, -0.02).rotation.x = 0.3; box(inner, 0.072, 0.012, 0.16, acc, 0, 0.044, -0.12); mz = -0.56;
  } else if (idx === 3) { // pulse rifle
    box(inner, 0.06, 0.09, 0.42, body, 0, 0, -0.18); box(inner, 0.05, 0.12, 0.05, dark, 0, -0.09, -0.06).rotation.x = 0.3; box(inner, 0.04, 0.12, 0.06, dark, 0, -0.09, -0.24);
    cyl(inner, 0.016, 0.016, 0.2, 6, dark, 0, 0.005, -0.48).rotation.x = Math.PI / 2; box(inner, 0.03, 0.04, 0.12, dark, 0, 0.065, -0.16); box(inner, 0.062, 0.012, 0.24, acc, 0, 0.047, -0.22); mz = -0.58;
  } else if (idx === 4) { // plasma
    box(inner, 0.09, 0.1, 0.34, body, 0, 0, -0.14); const coil = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.012, 6, 12), acc);
    [-0.2, -0.27, -0.34].forEach(z => { const c2 = coil.clone(); c2.position.z = z; inner.add(c2); }); cyl(inner, 0.025, 0.03, 0.22, 8, dark, 0, 0, -0.32).rotation.x = Math.PI / 2;
    box(inner, 0.05, 0.12, 0.05, dark, 0, -0.09, -0.03).rotation.x = 0.3; mz = -0.46;
  } else if (idx === 5) { // rocket launcher
    cyl(inner, 0.07, 0.07, 0.6, 10, body, 0.02, 0.02, -0.2).rotation.x = Math.PI / 2; cyl(inner, 0.075, 0.075, 0.04, 10, acc, 0.02, 0.02, -0.5).rotation.x = Math.PI / 2;
    box(inner, 0.05, 0.13, 0.05, dark, 0, -0.1, -0.08).rotation.x = 0.3; box(inner, 0.03, 0.05, 0.1, dark, 0.02, 0.1, -0.18); mz = -0.52;
  } else if (idx === 6) { // LAW: olive drab tube with flip-up sight and orange end band
    const olive = mat(0x4a4f2c, { metal: 0.25, rough: 0.75, emissive: 0x0b0c06 });
    cyl(inner, 0.055, 0.055, 0.66, 12, olive, 0.03, 0.02, -0.2).rotation.x = Math.PI / 2;
    cyl(inner, 0.062, 0.062, 0.05, 12, dark, 0.03, 0.02, -0.53).rotation.x = Math.PI / 2;
    cyl(inner, 0.062, 0.062, 0.05, 12, dark, 0.03, 0.02, 0.12).rotation.x = Math.PI / 2;
    cyl(inner, 0.058, 0.058, 0.03, 12, acc, 0.03, 0.02, -0.47).rotation.x = Math.PI / 2;
    box(inner, 0.012, 0.06, 0.012, dark, 0.03, 0.09, -0.36); box(inner, 0.04, 0.012, 0.012, dark, 0.03, 0.115, -0.36);
    box(inner, 0.04, 0.11, 0.045, dark, 0.02, -0.075, -0.1).rotation.x = 0.3; mz = -0.6;
  } else { // custom slot from registerWeapon: a simple glowing rifle
    box(inner, 0.055, 0.07, 0.36, body, 0, 0, -0.14);
    cyl(inner, 0.014, 0.014, 0.22, 8, dark, 0, 0.01, -0.4).rotation.x = Math.PI / 2;
    box(inner, 0.045, 0.11, 0.05, dark, 0, -0.08, -0.02).rotation.x = 0.3;
    box(inner, 0.058, 0.01, 0.2, acc, 0, 0.042, -0.16); mz = -0.5;
  }
  const flash = new THREE.Mesh(new THREE.OctahedronGeometry(0.05, 0), new THREE.MeshBasicMaterial({ color: idx === 4 ? 0x9dff6a : idx === 1 ? 0x7dd3fc : 0xffd27a, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }));
  flash.position.set(0, 0.01, mz - 0.03); flash.scale.set(1, 1, 2.2); flash.visible = false; g.add(flash);
  g.userData = { flash, inner };
  g.scale.setScalar(0.72);
  return g;
}

function buildPickupMesh(sub) {
  const g = new THREE.Group(), inner = new THREE.Group(); inner.position.y = 0.24; g.add(inner);
  const white = mat(0xd9dde2, { metal: 0.1, rough: 0.5 });
  if (sub === 'health' || sub === 'medkit') {
    const s = sub === 'medkit' ? 1.4 : 1;
    box(inner, 0.24 * s, 0.16 * s, 0.16 * s, white); const red = glowMat(0xff2a2a); box(inner, 0.12 * s, 0.04 * s, 0.17 * s, red); box(inner, 0.04 * s, 0.12 * s, 0.17 * s, red);
  } else if (sub.indexOf('armor') === 0) {
    const c = sub === 'armor' ? 0x2f8f3a : 0x2d6cdf; box(inner, 0.3, 0.32, 0.1, mat(c, { metal: 0.5, rough: 0.4 })); box(inner, 0.1, 0.12, 0.12, mat(c, { metal: 0.5 }), -0.15, 0.12, 0); box(inner, 0.1, 0.12, 0.12, mat(c, { metal: 0.5 }), 0.15, 0.12, 0); box(inner, 0.12, 0.04, 0.11, glowMat(0x9dffb0), 0, 0.02, 0);
  } else if (sub === 'pack_med') {                              // 1.3.3 Pack items: rugged field kit, grimy and military, never toy-like
    box(inner, 0.26, 0.16, 0.14, mat(0x3b4030, { metal: 0.2, rough: 0.85 })); box(inner, 0.27, 0.03, 0.15, mat(0x22251c, { rough: 0.9 }), 0, 0.05, 0);
    const red = glowMat(0xd02020); box(inner, 0.1, 0.03, 0.145, red, 0, 0, 0); box(inner, 0.03, 0.1, 0.145, red, 0, 0, 0);
  } else if (sub === 'pack_cell') {
    cyl(inner, 0.065, 0.065, 0.24, 10, mat(0x2a2f36, { metal: 0.8, rough: 0.35 }), 0, 0, 0); [-0.06, 0.06].forEach(y => cyl(inner, 0.068, 0.068, 0.025, 10, glowMat(0x38c8ff), 0, y, 0));
    cyl(inner, 0.03, 0.03, 0.04, 8, mat(0x9aa0a8, { metal: 0.9 }), 0, 0.14, 0);
  } else if (sub === 'pack_ammo') {
    box(inner, 0.28, 0.15, 0.17, mat(0x2c2f26, { metal: 0.5, rough: 0.6 })); box(inner, 0.29, 0.025, 0.18, glowMat(0xffa818), 0, 0.03, 0); box(inner, 0.08, 0.04, 0.05, mat(0x6a6d70, { metal: 0.9 }), 0, 0.095, 0);
  } else if (sub === 'c_rockets') {                             // 1.5.0 cannon ammo: two rockets on a crate (orange = ROCKETS mode)
    box(inner, 0.28, 0.08, 0.18, mat(0x2c2a26, { metal: 0.5, rough: 0.6 }), 0, -0.04, 0);
    [-0.05, 0.05].forEach(z => { cyl(inner, 0.034, 0.034, 0.26, 10, mat(0x55585c, { metal: 0.7, rough: 0.4 }), 0, 0.04, z).rotation.z = Math.PI / 2; cyl(inner, 0.02, 0.034, 0.05, 10, glowMat(0xff6a1a), 0.155, 0.04, z).rotation.z = -Math.PI / 2; });
  } else if (sub === 'c_belt') {                                // .50 cal belt box (amber = .50 CAL mode)
    box(inner, 0.26, 0.15, 0.17, mat(0x3a3f22, { metal: 0.35, rough: 0.7 })); box(inner, 0.27, 0.03, 0.18, glowMat(0xffc21a), 0, 0.03, 0);
    for (let i = 0; i < 6; i++) cyl(inner, 0.012, 0.012, 0.07, 6, mat(0xc89a3c, { metal: 0.9, rough: 0.3 }), -0.1 + i * 0.04, 0.1, 0.05);
  } else if (sub === 'c_cells') {                               // EMP cell canister (violet = EMP mode)
    cyl(inner, 0.07, 0.07, 0.24, 12, mat(0x262a31, { metal: 0.8, rough: 0.35 }), 0, 0, 0); [-0.07, 0, 0.07].forEach(y => cyl(inner, 0.073, 0.073, 0.022, 12, glowMat(0xa48cff), 0, y, 0));
    cyl(inner, 0.03, 0.03, 0.04, 8, mat(0x9aa0a8, { metal: 0.9 }), 0, 0.14, 0);
  } else if (sub.indexOf('ammo_') === 0) {
    const col = { ammo_bullets: 0x4b5d23, ammo_shells: 0x7a2a1a, ammo_cells: 0x1d4f6b, ammo_rockets: 0x5a5a5a }[sub];
    box(inner, 0.26, 0.15, 0.17, mat(col, { metal: 0.3 })); box(inner, 0.27, 0.03, 0.18, glowMat(sub === 'ammo_cells' ? 0x38f2ff : 0xffc21a), 0, 0.03, 0);
  } else if (sub === 'grenades') {
    const gm = mat(0x3d4a26, { metal: 0.3, rough: 0.7 }), pin = mat(0x9aa0a8, { metal: 0.9, rough: 0.3 });
    [[-0.07, 0], [0.07, 0], [0, 0.09]].forEach(o => { const b = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 8), gm); b.scale.y = 1.25; b.position.set(o[0], 0.08, o[1]); inner.add(b); box(inner, 0.02, 0.03, 0.02, pin, o[0], 0.17, o[1]); });
  } else if (sub.indexOf('key_') === 0) {
    const col = new THREE.Color(KEY_COLORS[sub.slice(4)]); box(inner, 0.2, 0.13, 0.02, glowMat(col)); box(inner, 0.06, 0.03, 0.025, glowMat(0x111111), -0.05, 0.03, 0);
  } else if (sub.indexOf('w_') === 0) {
    const idx = { w_shotgun: 2, w_rifle: 3, w_plasma: 4, w_rocket: 5, w_law: 6 }[sub]; const w = buildWeaponMesh(idx); w.scale.setScalar(1.0); w.rotation.y = Math.PI / 2; w.position.x = -0.25; inner.add(w);
  } else {
    inner.add(new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), new THREE.MeshStandardMaterial({ color: 0x22d3ee, emissive: 0x0e7490, roughness: 0.2, metalness: 0.3, flatShading: true })));
  }
  // soft glow disc under every pickup so it reads in the dark
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.16, 0.24, 20), new THREE.MeshBasicMaterial({ color: sub.indexOf('key_') === 0 ? KEY_COLORS[sub.slice(4)] : (sub.indexOf('health') === 0 || sub === 'medkit' ? 0xff4040 : 0xffc21a), transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.01; g.add(ring);
  g.userData.spin = inner;
  return g;
}
function buildExitMesh() {
  const g = new THREE.Group();
  const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.46, 0.05, 20), mat(0x22303a, { metal: 0.7 })); pad.position.y = 0.025; g.add(pad);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.03, 6, 24), glowMat(0x2dffb0)); ring.rotation.x = Math.PI / 2; ring.position.y = 0.06; g.add(ring);
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 1.2, 20, 1, true), new THREE.MeshBasicMaterial({ color: 0x2dffb0, transparent: true, opacity: 0.12, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
  beam.position.y = 0.65; g.add(beam); g.userData.beam = beam;
  return g;
}
function buildLightFixture(color, onCeiling) {
  const g = new THREE.Group();
  const housing = mat(0x23272e, { metal: 0.7 });
  if (onCeiling) { box(g, 0.3, 0.05, 0.12, housing, 0, 0.03, 0); box(g, 0.26, 0.02, 0.08, glowMat(color), 0, 0, 0); cyl(g, 0.006, 0.006, 0.2, 3, housing, 0, 0.12, 0); }
  else { const b = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), glowMat(color)); g.add(b); cyl(g, 0.05, 0.03, 0.05, 8, housing, 0, 0.05, 0); cyl(g, 0.008, 0.008, 1.2, 4, housing, 0, -0.6, 0); }
  return g;
}

/* ---------- Optional GLB models (custom uploads / URLs) ----------
   If a project assigns a model to a "slot" (e.g. enemy_grunt), we load it
   and auto-size it with a bounding box (Box3) so it stands ON the floor:
   position.y = -min.y * scale   (lifts the lowest point to y = 0). */
const glbCache = {};
function loadGlb(src) {
  if (!THREE.GLTFLoader || !src) return Promise.resolve(null);
  if (!glbCache[src]) glbCache[src] = new Promise(res => {
    // Many exported models carry their own sun lights/cameras (Blender exports). Strip them, or every
    // enemy/prop copy adds a bright white light to the level and blows the scene out.
    const strip = g => { const rm = []; g.scene.traverse(o => { if (o.isLight || o.isCamera) rm.push(o); }); rm.forEach(o => o.parent && o.parent.remove(o)); return g; };
    try { new THREE.GLTFLoader().load(src, g => res(strip(g)), undefined, err => { console.warn('RetroEngine: model failed to load', String(src).slice(0, 80), err && err.message); res(null); }); }
    catch (e) { res(null); }
  });
  return glbCache[src];
}
function normalizeModel(scene, height, centered, spec) {
  spec = spec || {};
  const holder = new THREE.Group(), model = cloneSkinned(scene); holder.add(model);
  if (spec.rot) model.rotation.set(spec.rot[0] || 0, spec.rot[1] || 0, spec.rot[2] || 0);
  model.updateMatrixWorld(true);
  const b = new THREE.Box3().setFromObject(model); if (b.isEmpty()) return null;
  const size = b.getSize(new THREE.Vector3()), c = b.getCenter(new THREE.Vector3());
  let s = (spec.h || height) / Math.max(size.y, 1e-4);
  if (spec.maxW) s = Math.min(s, spec.maxW / Math.max(size.x, size.z, 1e-4));
  if (spec.scale) s = spec.scale;
  model.scale.multiplyScalar(s);
  model.position.set(-c.x * s, centered ? -c.y * s : -b.min.y * s + (spec.lift || 0), -c.z * s);
  model.traverse(o => { if (o.isMesh) { o.frustumCulled = false; if (o.material && o.material.map) o.material.map.encoding = THREE.sRGBEncoding; } });
  return holder;
}

/* ---------- Built-in asset pack (CC0 models by Quaternius, see CREDITS.md) ----------
   Rigged characters: a SkinnedMesh bends its vertices with a skeleton of "bones".
   An AnimationClip stores bone keyframes (walk, shoot, die...). An AnimationMixer
   plays clips and cross-fades between them every frame with mixer.update(dt).
   Skinned meshes must be cloned with SkeletonUtils.clone so each enemy gets its
   OWN skeleton (a plain clone would make every copy share one set of bones).
   If a file can't load (offline / opened from file://) the procedural model stays. */
// Music player playlist (assets/music). All CC BY 4.0 — credits are shown in-game and in CREDITS.md.
// 1.3.6: Pro's shuffle (opts.musicShuffle). A track flagged `rare` (Pro: Darcy's three) comes up about once every 4-5 tracks,
// and no track ever plays twice in a row. Each group is dealt from its own shuffled deck, so every track gets a turn.
// The state lives here (not inside play()) so it carries from chapter to chapter.
const MUSIC_MIX = { since: Math.floor(Math.random() * 3), gap: 3 + Math.floor(Math.random() * 2), last: '', bag: { rare: [], main: [] } };
function mixNext(tracks) {
  const M = MUSIC_MIX, rare = tracks.filter(t => t.rare), main = tracks.filter(t => !t.rare);
  const kind = rare.length && (!main.length || M.since >= M.gap) ? 'rare' : 'main', pool = kind === 'rare' ? rare : main;
  let bag = M.bag[kind].filter(id => pool.some(t => t.id === id));
  if (!bag.length) { bag = pool.map(t => t.id); for (let i = bag.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [bag[i], bag[j]] = [bag[j], bag[i]]; } }
  if (bag.length > 1 && bag[0] === M.last) bag.push(bag.shift());           // a fresh deck must not open with the track that just played
  const id = bag.shift(); M.bag[kind] = bag;
  if (kind === 'rare') { M.since = 0; M.gap = 3 + Math.floor(Math.random() * 2); } else M.since++;   // 3 or 4 others between = 1 in 4-5
  return tracks.findIndex(t => t.id === id);
}
const MUSIC_TRACKS = [
  { id: 'metalmania', file: 'assets/music/metalmania.mp3', title: 'Metalmania', artist: 'Kevin MacLeod', genre: 'Metal', license: 'CC BY 4.0', url: 'https://incompetech.com/music/royalty-free/index.html?isrc=USUAN1700023' },
  { id: 'seismic', file: 'assets/music/seismic.mp3', title: 'Seismic', artist: 'Shane Ivers', genre: 'Trap', license: 'CC BY 4.0', url: 'https://www.silvermansound.com/free-music/seismic' },
  { id: 'aggressor', file: 'assets/music/aggressor.mp3', title: 'Aggressor', artist: 'Kevin MacLeod', genre: 'Orchestral metal', license: 'CC BY 4.0', url: 'https://incompetech.com/music/royalty-free/index.html?isrc=USUAN1700051' },
  { id: 'lewis_and_dekalb', file: 'assets/music/lewis_and_dekalb.mp3', title: 'Lewis and Dekalb', artist: 'Kevin MacLeod', genre: 'Trap', license: 'CC BY 4.0', url: 'https://incompetech.com/music/royalty-free/index.html?isrc=USUAN1600027' },
  { id: 'griphop', file: 'assets/music/griphop.mp3', title: 'Griphop', artist: 'Kevin MacLeod', genre: 'Hip-hop', license: 'CC BY 4.0', url: 'https://incompetech.com/music/royalty-free/index.html?isrc=USUAN1100413' },
  { id: 'hitman', file: 'assets/music/hitman.mp3', title: 'Hitman', artist: 'Kevin MacLeod', genre: 'Industrial', license: 'CC BY 4.0', url: 'https://incompetech.com/music/royalty-free/index.html?Search=Hitman' },
  { id: 'volatile_reaction', file: 'assets/music/volatile_reaction.mp3', title: 'Volatile Reaction', artist: 'Kevin MacLeod', genre: 'Industrial rock', license: 'CC BY 4.0', url: 'https://incompetech.com/music/royalty-free/index.html?Search=Volatile+Reaction' },
  { id: 'industrial_revolution', file: 'assets/music/industrial_revolution.mp3', title: 'Industrial Revolution', artist: 'Kevin MacLeod', genre: 'Industrial', license: 'CC BY 4.0', url: 'https://incompetech.com/music/royalty-free/index.html?Search=Industrial+Revolution' },
  { id: 'crypto', file: 'assets/music/crypto.mp3', title: 'Crypto', artist: 'Kevin MacLeod', genre: 'Dark synth', license: 'CC BY 4.0', url: 'https://incompetech.com/music/royalty-free/index.html?Search=Crypto' },
  { id: 'danger_storm', file: 'assets/music/danger_storm.mp3', title: 'Danger Storm', artist: 'Kevin MacLeod', genre: 'Action industrial', license: 'CC BY 4.0', url: 'https://incompetech.com/music/royalty-free/index.html?Search=Danger+Storm' }
];
const LIGHT_PRESETS = {
  gritty:     { name: 'Gritty',         ambient: '#8a93a8', ambientI: 0.55, fogColor: '#0a0d14', fog: 0.045 },
  clean:      { name: 'Clean bright',   ambient: '#b4bec8', ambientI: 0.86, fogColor: '#3a424c', fog: 0.01 },
  lab:        { name: 'White lab',      ambient: '#f0f3f6', ambientI: 1.35, fogColor: '#d5dbe2', fog: 0.002 },
  emergency:  { name: 'Emergency red',  ambient: '#c04a3a', ambientI: 0.72, fogColor: '#1a0606', fog: 0.05 }
};

const HOSTED_BASE = 'https://ddemby424.github.io/dystopia-project-moses/retroengine/';
const ENEMY_CLIPS = { idle: ['Idle_Gun', 'Idle', 'idle'], move: ['Run', 'Walk', 'move', 'Move'], shoot: ['Gun_Shoot', 'Idle_Gun_Shoot', 'Shoot', 'Attack', 'attack'], hit: ['HitRecieve', 'HitReact', 'HitRecieve_1'], death: ['Death', 'Dead', 'die'], roar: ['roar', 'Roar'] };   // 1.3.5: + Pro's Mixamo names (idle / run / attack / roar / die)
const PLAYER_CLIPS = { idle: ['Idle_Gun', 'Idle_Gun_Pointing', 'Idle', 'Idle_Neutral'], move: ['Walk_Holding', 'Run_Holding', 'Walk', 'Run', 'Walk_Tall', 'Run_Tall'], shoot: ['Shoot', 'Gun_Shoot', 'Idle_Gun_Shoot', 'Punch', 'attack'], hit: ['HitRecieve_1', 'HitRecieve', 'HitReact', 'HitRecieve_2'], death: ['Death', 'Dead', 'die'] };
// Third-person roster. GLBs are lazy-loaded in createRemotePlayer (and the picker never prefetches them).
const PLAYER_MODELS = {
  george: { id: 'george', name: 'George', src: 'assets/models/player_george.glb', h: 1.38, tintColor: '#3ec8ff', license: 'CC0 1.0' },
  leela:  { id: 'leela',  name: 'Leela',  src: 'assets/models/player_leela.glb',  h: 1.28, tintColor: '#ff8a28', license: 'CC0 1.0' },
  mike:   { id: 'mike',   name: 'Mike',   src: 'assets/models/player_mike.glb',   h: 1.32, tintColor: '#ff3d55', license: 'CC0 1.0' },
  stan:   { id: 'stan',   name: 'Stan',   src: 'assets/models/player_stan.glb',   h: 1.4,  tintColor: '#c8e222', license: 'CC0 1.0' },
  swat:   { id: 'swat',   name: 'SWAT',   src: 'assets/models/soldier_swat.glb',  h: 1.22, tintColor: '#b57cff', license: 'CC0 1.0' },
  scifi:  { id: 'scifi',  name: 'Sci Fi Character', src: 'assets/models/player_scifi.glb', h: 1.22, tintColor: '#ff4ad6', license: 'CC-BY' },
  // 1.3.3: Sgt. Protagonist's suit in four colours (Pro's multiplayer). pro: true = only listed in Pro's lobby (?mode=pro).
  // suit = the colour of his chevrons / visor glow and a tint over the armour; the modelId itself syncs it over the relay.
  pro_cyan:    { id: 'pro_cyan',    name: 'Pro · Cyan',    src: 'pro/assets/pro_suit.glb', h: 1.38, tintColor: '#19c8ff', suit: '#19c8ff', suitMix: 0.78, thumb: 'pro/assets/thumbs/pro_cyan.webp', pro: true, license: 'Pro suit · DembySoftwareSystems' },
  pro_crimson: { id: 'pro_crimson', name: 'Pro · Crimson', src: 'pro/assets/pro_suit.glb', h: 1.38, tintColor: '#ff2b3a', suit: '#ff2b3a', suitMix: 0.8, thumb: 'pro/assets/thumbs/pro_crimson.webp', pro: true, license: 'Pro suit · DembySoftwareSystems' },
  pro_gold:    { id: 'pro_gold',    name: 'Pro · Gold',    src: 'pro/assets/pro_suit.glb', h: 1.38, tintColor: '#ffb21e', suit: '#ffb21e', suitMix: 0.78, thumb: 'pro/assets/thumbs/pro_gold.webp', pro: true, license: 'Pro suit · DembySoftwareSystems' },
  pro_emerald: { id: 'pro_emerald', name: 'Pro · Emerald', src: 'pro/assets/pro_suit.glb', h: 1.38, tintColor: '#22d46e', suit: '#22d46e', suitMix: 0.75, thumb: 'pro/assets/thumbs/pro_emerald.webp', pro: true, license: 'Pro suit · DembySoftwareSystems' },
  // 2.1: four more suit colours, same Pro suit, so a bigger group can tell players apart.
  pro_violet:  { id: 'pro_violet',  name: 'Pro · Violet',  src: 'pro/assets/pro_suit.glb', h: 1.38, tintColor: '#a56bff', suit: '#a56bff', suitMix: 0.78, thumb: 'pro/assets/thumbs/pro_violet.webp', pro: true, license: 'Pro suit · DembySoftwareSystems' },
  pro_orange:  { id: 'pro_orange',  name: 'Pro · Orange',  src: 'pro/assets/pro_suit.glb', h: 1.38, tintColor: '#ff7a1a', suit: '#ff7a1a', suitMix: 0.78, thumb: 'pro/assets/thumbs/pro_orange.webp', pro: true, license: 'Pro suit · DembySoftwareSystems' },
  pro_cobalt:  { id: 'pro_cobalt',  name: 'Pro · Cobalt',  src: 'pro/assets/pro_suit.glb', h: 1.38, tintColor: '#3d6bff', suit: '#3d6bff', suitMix: 0.78, thumb: 'pro/assets/thumbs/pro_cobalt.webp', pro: true, license: 'Pro suit · DembySoftwareSystems' },
  pro_white:   { id: 'pro_white',   name: 'Pro · White',   src: 'pro/assets/pro_suit.glb', h: 1.38, tintColor: '#e8eef5', suit: '#e8eef5', suitMix: 0.55, thumb: 'pro/assets/thumbs/pro_white.webp', pro: true, license: 'Pro suit · DembySoftwareSystems' },
  // 2.4: unlocked by freeing a prisoner. Same suit, bone tint. Hidden from the picker until the save lists it.
  pro_bone:    { id: 'pro_bone',    name: 'Pro · Bone',    src: 'pro/assets/pro_suit.glb', h: 1.38, tintColor: '#d8cbb0', suit: '#d8cbb0', suitMix: 0.62, thumb: 'pro/assets/thumbs/pro_white.webp', pro: true, locked: true, license: 'Pro suit · DembySoftwareSystems' }
};

const ASSET_PACK = {
  enemy_grunt: { src: 'assets/models/soldier_swat.glb', h: 1.12, tint: 0.72 },
  enemy_drone: { src: 'assets/models/robot_flying_gun.glb', h: 0.46, tint: 0.7 },
  enemy_heavy: { src: 'assets/models/robot_legs_gun.glb', h: 1.3, tint: 0.62 },
  enemy_titan: { src: 'assets/models/robot_large_gun.glb', h: 1.45, tint: 0.55 },
  enemy_minotaur: { src: 'assets/models/minotaur_brazen.glb', h: 2.2, tint: 0.9 },
  prop_minotaur_statue: { src: 'assets/models/minotaur_brazen.glb', h: 1.95, tint: 0.45 },
  weapon_2: { src: 'assets/models/gun_shotgun.glb', len: 0.66 },
  weapon_3: { src: 'assets/models/gun_rifle.glb', len: 0.64 },
  weapon_4: { src: 'assets/models/gun_scifi_rifle.glb', len: 0.58 },
  weapon_5: { src: 'assets/models/gun_rocket.glb', len: 0.5, flip: true, off: [0.06, -0.05, 0.02] },
  // Environment props: Quaternius Sci-Fi Essentials Kit + Modular Sci-Fi MegaKit (Standard), CC0.
  // Procedural buildPropMesh stays visible until the GLB loads (and if it fails).
  prop_crate: { src: 'assets/models/prop_crate.glb', tint: 1, h: 0.7, maxW: 0.85 },
  prop_crate_tall: { src: 'assets/models/prop_crate_tall.glb', tint: 1, h: 1.05, maxW: 1.35 },
  prop_barrel: { src: 'assets/models/prop_barrel.glb', tint: 1, h: 0.75, maxW: 0.55 },
  prop_desk: { src: 'assets/models/prop_desk.glb', tint: 1, h: 0.75, maxW: 1.15 },
  prop_lab_bench: { src: 'assets/models/prop_lab_bench.glb', tint: 1, h: 0.7, maxW: 1.15 },
  prop_locker: { src: 'assets/models/prop_locker.glb', tint: 1, h: 1.4, maxW: 0.7 },
  prop_server: { src: 'assets/models/prop_server.glb', tint: 1, h: 1.4, maxW: 0.95 },
  prop_shelves: { src: 'assets/models/prop_shelves.glb', tint: 1, h: 0.95, maxW: 0.95 },
  prop_pillar: { src: 'assets/models/prop_pillar.glb', tint: 1, h: 1.5, maxW: 0.45 },
  prop_pipes: { src: 'assets/models/prop_pipes.glb', tint: 1, h: 1.5, maxW: 0.55 },
  prop_terminal: { src: 'assets/models/prop_terminal.glb', tint: 1, h: 1.05, maxW: 0.6 },
  prop_console: { src: 'assets/models/prop_console.glb', tint: 1, h: 1.15, maxW: 0.9 },
  prop_vat: { src: 'assets/models/prop_vat.glb', tint: 1, h: 1.0, maxW: 0.65 },
  prop_fan: { src: 'assets/models/prop_fan.glb', tint: 1, h: 0.85, maxW: 0.8 },
  prop_vent: { src: 'assets/models/prop_vent.glb', tint: 1, h: 0.7, maxW: 1.0, rot: [Math.PI / 2, 0, 0] }
};
function cloneSkinned(o) { return (THREE.SkeletonUtils && THREE.SkeletonUtils.clone) ? THREE.SkeletonUtils.clone(o) : o.clone(true); }
function findClip(anims, names) { for (const n of names) { const c = anims.find(a => a.name.split('|').pop().toLowerCase() === n.toLowerCase()); if (c) return c; } return null; }
function playHolderAnim(holder, name, ts) {
  const ud = holder.userData, acts = ud.acts; if (!acts) return;
  if (!acts[name]) name = name === 'death' ? '' : (acts.idle ? 'idle' : (acts.move ? 'move' : ''));
  if (!name || ud.anim === name) { if (name && ts && acts[name]) acts[name].setEffectiveTimeScale(ts); return; }
  const next = acts[name], prev = acts[ud.anim];
  next.reset(); next.setEffectiveWeight(1); next.setEffectiveTimeScale(ts || (name === 'move' ? 1.1 : 1)); next.play();
  if (prev) prev.crossFadeTo(next, name === 'death' ? 0.18 : ud.skinned ? 0.3 : 0.2, false);   // 1.3.5: Mixamo bodies blend a little longer
  ud.anim = name;
}
/* 1.3.5: Pro's Mixamo-rigged GLBs. A point measured on the rest pose (a muzzle, the Minotaur's eyes) is pinned to the
   bone that moves that part of the mesh, so effects ride the skeletal animation instead of floating where the rest
   pose had them. Skinning in three.js: world = boneWorld * boneInverse * bindMatrix * vertex, so a point that moves
   rigidly with bone j keeps local = boneInverse[j] * bindMatrix * vertex. */
function skinnedOf(root) {
  let best = null;
  root.traverse(o => { if (o.isSkinnedMesh && o.skeleton && (!best || o.geometry.attributes.position.count > best.geometry.attributes.position.count)) best = o; });
  return best;
}
const _pinM = new THREE.Matrix4();
function pinToBone(space, p) {
  const sm = skinnedOf(space); if (!sm) return null;
  space.updateMatrixWorld(true);
  const v = p.clone().applyMatrix4(space.matrixWorld).applyMatrix4(_pinM.copy(sm.matrixWorld).invert());   // -> the mesh's own space
  const pos = sm.geometry.attributes.position, si = sm.geometry.attributes.skinIndex, sw = sm.geometry.attributes.skinWeight;
  if (!pos || !si || !sw) return null;
  let bi = -1, bd = Infinity;
  for (let i = 0; i < pos.count; i++) { const dx = pos.getX(i) - v.x, dy = pos.getY(i) - v.y, dz = pos.getZ(i) - v.z, d = dx * dx + dy * dy + dz * dz; if (d < bd) { bd = d; bi = i; } }
  if (bi < 0) return null;
  const ws = [sw.getX(bi), sw.getY(bi), sw.getZ(bi), sw.getW(bi)], js = [si.getX(bi), si.getY(bi), si.getZ(bi), si.getW(bi)];
  const j = js[ws.indexOf(Math.max.apply(null, ws))], bone = sm.skeleton.bones[j];
  if (!bone || !sm.skeleton.boneInverses[j]) return null;
  return { bone, space, local: v.applyMatrix4(sm.bindMatrix).applyMatrix4(sm.skeleton.boneInverses[j]) };
}
function pinNode(space, node) { return node ? { bone: node, space, local: new THREE.Vector3() } : null; }   // a GLB anchor node already rides its bone
function pinnedPoint(pin, out) { out.copy(pin.local).applyMatrix4(pin.bone.matrixWorld); return pin.space.worldToLocal(out); }
function applyTeamTint(root, hex) {
  const team = new THREE.Color(hex || '#ffffff');
  root.traverse(o => {
    if (!o.isMesh || !o.material) return;
    o.material = o.material.clone();
    const m = o.material;
    if (m.color) m.color.lerp(team, 0.32);
    if (m.emissive) m.emissive.copy(team).multiplyScalar(0.08);
    if (m.map) m.map.encoding = THREE.sRGBEncoding;
    o.frustumCulled = false;
  });
}
// 1.3.7: solid, vibrant, reflective suit colours (metallic + clearcoat). No body glow.
// Chevrons stay as painted metal with a faint tint of the suit colour. The lobby
// preview and the in-game avatar both call this, so they always match.
let _suitEnv = null;
function suitEnv() {
  if (_suitEnv) return _suitEnv;
  const c = document.createElement('canvas'); c.width = 128; c.height = 64;
  const g = c.getContext('2d'), sky = g.createLinearGradient(0, 0, 0, 64);
  sky.addColorStop(0, '#8eb4d4'); sky.addColorStop(0.45, '#1a222c'); sky.addColorStop(0.55, '#141414'); sky.addColorStop(1, '#2a261c');
  g.fillStyle = sky; g.fillRect(0, 0, 128, 64);
  g.globalAlpha = 0.55; g.fillStyle = '#e8f4ff'; g.fillRect(8, 6, 22, 5); g.fillRect(70, 10, 16, 3);
  const tex = new THREE.CanvasTexture(c); tex.mapping = THREE.EquirectangularReflectionMapping; tex.encoding = THREE.sRGBEncoding;
  _suitEnv = tex; return tex;
}
let _suitTrim = null;
function suitTrim() {
  if (_suitTrim) return _suitTrim;
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, 256, 256);
  g.strokeStyle = '#4fe8ff'; g.lineWidth = 3;
  for (let i = 16; i < 256; i += 32) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 256); g.stroke(); }
  g.strokeStyle = '#9a6cff'; g.lineWidth = 2;
  for (let i = 24; i < 256; i += 48) { g.beginPath(); g.moveTo(0, i); g.lineTo(256, i); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.encoding = THREE.sRGBEncoding; t.needsUpdate = true;
  _suitTrim = t; return t;
}
function applySuitColor(root, def) {
  const c = new THREE.Color(def.suit || '#19c8ff'), mix = def.suitMix != null ? def.suitMix : 0.78, env = suitEnv();
  root.traverse(o => {
    if (!o.isMesh || !o.material) return;
    const one = m => {
      const glow = /chevron|glow|halo|visor|light|emiss/i.test(m.name || '');
      const phys = new THREE.MeshPhysicalMaterial({
        name: m.name, map: m.map || null, normalMap: m.normalMap || null,
        metalnessMap: m.metalnessMap || null, roughnessMap: m.roughnessMap || null,
        color: glow ? new THREE.Color('#4fe8ff') : new THREE.Color('#3a424c').lerp(c, mix * 0.45), metalness: 0.8, roughness: 0.35,   // 3.0 rc2: dark gunmetal, cyan chevrons
        clearcoat: 0.35, clearcoatRoughness: 0.28, envMap: env, envMapIntensity: 0.9,
        emissive: glow ? new THREE.Color('#4fe8ff') : new THREE.Color('#7a5cff'), emissiveMap: suitTrim(), emissiveIntensity: glow ? 0.85 : 0.2,
        transparent: !!m.transparent, opacity: m.opacity == null ? 1 : m.opacity, side: THREE.DoubleSide
      });
      if (phys.map) phys.map.encoding = THREE.sRGBEncoding;
      return phys;
    };
    o.material = Array.isArray(o.material) ? o.material.map(one) : one(o.material);
    o.frustumCulled = false;
  });
}
/* ---------- 1.3.7: PBR metal maps for the round drones, energy-demon look for lightning soldiers ---------- */
let _metalMaps = null;
function metalMaps(base) {
  if (_metalMaps) return _metalMaps;
  const L = new THREE.TextureLoader(), wrap = t => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1.6, 1.6); return t; };
  const color = wrap(L.load(base + 'pro/assets/tex/metal032_color.jpg')); color.encoding = THREE.sRGBEncoding;
  const rough = wrap(L.load(base + 'pro/assets/tex/metal032_rough.jpg'));
  const metal = wrap(L.load(base + 'pro/assets/tex/metal032_metal.jpg'));
  _metalMaps = { color, rough, metal }; return _metalMaps;
}
function applyMetalMaps(root, base) {
  const maps = metalMaps(base || '');
  root.traverse(o => {
    if (!o.isMesh || !o.material) return;
    const one = m => {
      if (!(m.isMeshStandardMaterial || m.isMeshPhysicalMaterial)) return m;
      m = m.clone();
      m.map = maps.color; m.roughnessMap = maps.rough; m.metalnessMap = maps.metal;
      m.metalness = 1; m.roughness = 1; m.color.set(0xc5cdd4);
      m.envMap = m.envMap || suitEnv(); m.envMapIntensity = 1.2;
      m.needsUpdate = true; return m;
    };
    o.material = Array.isArray(o.material) ? o.material.map(one) : one(o.material);
  });
}
let _energyTime = { value: 0 };
function applyEnergyLook(root, holder) {
  // 1.5.2: deep electric-blue body, white-hot core, blue-white crackle and arcs (was violet; real arcs read blue-white), fresnel rim.
  root.traverse(o => {
    if (!o.isMesh || !o.material) return;
    const one = m => {
      const n = (m.isMeshStandardMaterial || m.isMeshPhysicalMaterial) ? m.clone() : new THREE.MeshStandardMaterial();
      n.map = null; n.normalMap = null; n.roughnessMap = null; n.metalnessMap = null; n.emissiveMap = null;
      n.color = new THREE.Color(0x040a18); n.emissive = new THREE.Color(0x0a2c6e);
      n.emissiveIntensity = 0.55; n.metalness = 0.08; n.roughness = 0.42;
      n.transparent = false; n.opacity = 1;
      n.onBeforeCompile = sh => {
        sh.uniforms.uEnergyT = _energyTime;
        sh.vertexShader = sh.vertexShader
          .replace('#include <common>', '#include <common>\nvarying vec3 vEnergyPos;')
          .replace('#include <fog_vertex>', '#include <fog_vertex>\nvEnergyPos = transformed;');
        sh.fragmentShader = sh.fragmentShader
          .replace('#include <common>', '#include <common>\nuniform float uEnergyT;\nvarying vec3 vEnergyPos;')
          .replace('#include <output_fragment>', [
            '#include <output_fragment>',
            'vec3 eN = normalize(normal), eV = normalize(vViewPosition);',
            'float eNdv = clamp(abs(dot(eN, eV)), 0.0, 1.0);',
            'float eRim = pow(1.0 - eNdv, 2.6);',
            'float eHas = step(0.05, length(vEnergyPos));',
            'float eCore = pow(eNdv, 1.4) * mix(0.2, exp(-length(vEnergyPos.xz) * 7.0), eHas);',
            'float t = uEnergyT;',
            'vec3 p = mix(vViewPosition, vEnergyPos, eHas) * vec3(9.0, 6.0, 9.0);',
            'float a = abs(sin(p.x + sin(p.y * 1.7 + t * 6.3) + t * 4.1));',
            'float b = abs(sin(p.y * 1.35 + sin(p.z * 2.2 - t * 5.2)));',
            'float c = abs(sin((p.x + p.z) * 0.95 + t * 7.4 + sin(p.y * 3.1)));',
            'float eBolt = pow(exp(-a * 18.0), 1.5) + 0.5 * pow(exp(-b * 20.0), 1.5) + 0.35 * pow(exp(-c * 22.0), 1.5);',
            'float eFlick = 0.4 + 0.6 * step(0.42, fract(sin(dot(floor(p + t * 5.0), vec3(12.9, 78.2, 37.1))) * 43758.5));',
            'vec3 eCol = vec3(0.008, 0.022, 0.075);',
            'eCol += eCore * vec3(0.7, 0.86, 1.0) * 0.42;',
            'eCol += min(eBolt, 1.0) * eFlick * mix(vec3(0.3, 0.68, 1.0), vec3(1.0), eFlick * eFlick) * 1.3;',
            'eCol += eRim * vec3(0.3, 0.7, 1.0) * 0.8;',
            'gl_FragColor.rgb = eCol;'
          ].join('\n'));
      };
      n.customProgramCacheKey = () => 'energyDemon152'; n.needsUpdate = true; return n;
    };
    o.material = Array.isArray(o.material) ? o.material.map(one) : one(o.material);
  });
  const light = new THREE.PointLight(0x4aa8ff, 2.4, 5.2, 2); light.position.set(0, 0.7, 0); root.add(light);
  const arcs = [], cols = [0xffffff, 0x8fd0ff, 0x3f9bff];   // 1.5.2: white-hot, ice blue, electric blue (no violet)
  for (let i = 0; i < 12; i++) {
    const pos = new Float32Array(27), geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const line = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: cols[i % 3], transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false }));
    root.add(line);
    // 1.5.2: a soft blue-white glow rides along every arc (Points sharing the arc's own buffer: no extra updates, one draw each)
    const glow = new THREE.Points(geo, new THREE.PointsMaterial({ color: i % 3 === 0 ? 0xcfe9ff : 0x4aa8ff, size: i % 3 === 0 ? 0.09 : 0.16, map: arcGlowTex(), transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true }));
    root.add(glow);
    arcs.push({ geo, pos, line, glow, ph: Math.random() * 6, fork: i >= 8 });
  }
  holder.userData.energy = { light, arcs, t: 0 };
}
let _arcGlow = null;
function arcGlowTex() {                                          // 1.5.2: tiny radial glow for the energy soldiers' arcs (made once)
  if (_arcGlow) return _arcGlow;
  const c = document.createElement('canvas'); c.width = c.height = 32; const x = c.getContext('2d'), g = x.createRadialGradient(16, 16, 0, 16, 16, 16);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.25, 'rgba(160,215,255,0.8)'); g.addColorStop(1, 'rgba(40,110,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 32, 32); _arcGlow = new THREE.CanvasTexture(c); return _arcGlow;
}
function writeEnergyBolt(pos, h0, h1, ph, t, fork) {
  const n = pos.length / 3;
  for (let k = 0; k < n; k++) {
    const u = k / (n - 1), ang = ph + u * (fork ? 5.5 : 3.2) + t * (2.5 + (ph % 2));
    const jag = 0.16 + 0.14 * Math.sin(t * 21 + k * 1.7 + ph);
    const r = (fork ? 0.22 : 0.14) + jag * Math.sin(u * 6.0 + ph);
    // mid-fork: kick a branch off the side after the halfway point
    const kick = fork && u > 0.45 ? (u - 0.45) * 0.45 : 0;
    pos[k * 3]     = Math.sin(ang) * r + Math.cos(ph) * kick;
    pos[k * 3 + 1] = h0 + u * (h1 - h0) + 0.05 * Math.sin(t * 19 + k + ph);
    pos[k * 3 + 2] = Math.cos(ang * 1.25) * r * 0.9 + Math.sin(ph) * kick;
  }
}
function updateEnergy(holder, dt, dead) {
  const fx = holder && holder.userData && holder.userData.energy; if (!fx) return;
  fx.t += dt; _energyTime.value = fx.t;
  const flick = 0.65 + 0.35 * Math.sin(fx.t * 37) + 0.2 * Math.sin(fx.t * 71);
  fx.light.intensity = dead ? 0 : 1.6 + 2.4 * Math.max(0, flick - 0.35);   // 1.5.2: the crackle flickers the floor blue-white
  fx.arcs.forEach((a, i) => {
    if (dead) { a.line.visible = false; if (a.glow) a.glow.visible = false; return; }
    const cycle = (fx.t * (a.fork ? 16 : 11) + a.ph) % 1;
    const on = a.fork ? cycle > 0.62 : cycle > 0.28;
    a.line.visible = on; if (a.glow) a.glow.visible = on; if (!on) return;
    a.line.material.opacity = 0.55 + 0.45 * flick; if (a.glow) a.glow.material.opacity = 0.5 + 0.5 * flick;
    const h0 = a.fork ? 0.2 + (i * 0.11 % 0.55) : 0.04 + ((i * 0.17 + fx.t * 0.35) % 0.28);
    writeEnergyBolt(a.pos, h0, Math.min(1.08, h0 + (a.fork ? 0.5 : 0.9)), a.ph, fx.t, a.fork);
    a.geo.attributes.position.needsUpdate = true;
  });
}

/* ---------- 1.3.0: procedural FX textures (canvas, generated at run time, no downloads) ----------
   Everything here is created ONCE and shared: trail/explosion smoke is one Points buffer per level,
   scorch marks share one geometry + two materials, fireballs come from a fixed pool, rockets and
   grenades share geometries and per-colour materials. Nothing is allocated per puff. */
let _fx = null;
function fxShared() {
  if (_fx) return _fx;
  const add = { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false };
  _fx = {
    plane: new THREE.PlaneGeometry(1, 1),
    scorchFloor: new THREE.MeshBasicMaterial({ map: scorchTexture(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, opacity: 0.85 }),
    scorchWall: new THREE.MeshBasicMaterial({ map: scorchTexture(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, opacity: 0.8 }),
    fbGeo: new THREE.SphereGeometry(0.3, 14, 10), coreGeo: new THREE.SphereGeometry(0.22, 12, 8),
    nadeGeo: new THREE.SphereGeometry(0.055, 10, 8), ledGeo: new THREE.SphereGeometry(0.018, 6, 4), ledMat: new THREE.MeshBasicMaterial({ color: 0xff2a1a }),
    projMats: {}, add
  };
  return _fx;
}
function projMats(color) {
  const F = fxShared(); if (F.projMats[color]) return F.projMats[color];
  const core = new THREE.MeshBasicMaterial(Object.assign({ color, opacity: 0.95 }, F.add)), halo = new THREE.MeshBasicMaterial(Object.assign({ color, opacity: 0.28 }, F.add));
  return (F.projMats[color] = { core, halo });
}
let _puffTex = null, _scorchTex = null;
let _dotTex = null;
function sparkDot() {   // 1.5.0: soft round spark sprite
  if (_dotTex) return _dotTex; const c = document.createElement('canvas'); c.width = c.height = 32; const x = c.getContext('2d');
  const g = x.createRadialGradient(16, 16, 0, 16, 16, 16); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.35, 'rgba(255,255,255,.8)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 32, 32);
  _dotTex = new THREE.CanvasTexture(c); return _dotTex;
}
function puffTexture() {
  if (_puffTex) return _puffTex;
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d');
  const g = x.createRadialGradient(32, 32, 2, 32, 32, 31); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.45, 'rgba(255,255,255,.55)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  x.globalCompositeOperation = 'destination-out';            // a few soft holes so puffs look billowy, not like discs
  for (let i = 0; i < 9; i++) { const a = i * 2.4, r = 10 + (i % 3) * 5; const h = x.createRadialGradient(32 + Math.cos(a) * r, 32 + Math.sin(a) * r, 0, 32 + Math.cos(a) * r, 32 + Math.sin(a) * r, 7); h.addColorStop(0, 'rgba(0,0,0,.35)'); h.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = h; x.fillRect(0, 0, 64, 64); }
  _puffTex = new THREE.CanvasTexture(c); return _puffTex;
}
function scorchTexture() {
  if (_scorchTex) return _scorchTex;
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
  const g = x.createRadialGradient(64, 64, 4, 64, 64, 62); g.addColorStop(0, 'rgba(8,6,4,.95)'); g.addColorStop(0.5, 'rgba(14,10,8,.7)'); g.addColorStop(1, 'rgba(20,16,12,0)');
  x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 26; i++) { const a = i * 0.97, l = 30 + (i * 37 % 28); x.strokeStyle = 'rgba(10,8,6,.35)'; x.lineWidth = 2 + (i % 3); x.beginPath(); x.moveTo(64, 64); x.lineTo(64 + Math.cos(a) * l, 64 + Math.sin(a) * l); x.stroke(); }
  _scorchTex = new THREE.CanvasTexture(c); return _scorchTex;
}

/* ---------- 1.3.0: signs ----------
   Sparse wall signs (sector markers, fire exits, weathered company plates). Placement is
   seeded by the level (name + size), so every client in a room sees the same signs.
   Company names are invented. Textures are drawn on a canvas; nothing is downloaded. */
const SIGN_COMPANIES = [
  ['VANTREL HEAVY INDUSTRIES', 'AUTHORIZED PERSONNEL ONLY'], ['OSKARNE FREIGHT CO.', 'LOADING DOCK 3'], ['HELIX-9 RECLAMATION', 'HAZMAT ZONE \u00b7 MASKS REQUIRED'],
  ['MOREAU & BLACKE CHEMWORKS', 'EST. 2031'], ['ARGENT VALE SMELTING', 'HARD HATS BEYOND THIS POINT'], ['TOLLAN GRID AUTHORITY', 'HIGH VOLTAGE'],
  ['KORVATH DATA SYSTEMS', 'SERVER WING \u00b7 BADGE ACCESS'], ['GREYMARSH PLASTICS', 'SHIFT B ENTRANCE'], ['IRONVEIL SECURITY', 'CHECKPOINT AHEAD']
];
function hashStr(t) { let h = 2166136261; for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
function mulberry(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const _signTex = {};
function signTexture(type, text, sub) {
  const key = type + '|' + text + '|' + (sub || ''); if (_signTex[key]) return _signTex[key];
  const W = 256, H = 128, c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'), rnd = mulberry(hashStr(key));
  const fit = (t, max, px, font) => { let sz = px; do { x.font = font.replace('#', sz); sz -= 2; } while (x.measureText(t).width > max && sz > 10); };
  if (type === 'exit') {
    x.fillStyle = '#0c7a3c'; x.fillRect(0, 0, W, H); x.strokeStyle = '#e8fff0'; x.lineWidth = 6; x.strokeRect(6, 6, W - 12, H - 12);
    x.fillStyle = '#f2fff6'; x.strokeStyle = '#f2fff6'; x.lineCap = 'round'; x.lineWidth = 9;
    x.beginPath(); x.arc(52, 34, 10, 0, 7); x.fill();
    const seg = (a, b, c2, d) => { x.beginPath(); x.moveTo(a, b); x.lineTo(c2, d); x.stroke(); };
    seg(50, 48, 42, 76); seg(48, 54, 66, 62); seg(48, 54, 30, 60); seg(42, 76, 60, 98); seg(42, 76, 28, 92); seg(28, 92, 18, 102);
    x.fillRect(84, 26, 6, 78); x.textBaseline = 'middle'; fit('EXIT', 130, 58, 'bold #px sans-serif'); x.fillText('EXIT', 102, 66);
    x.beginPath(); x.moveTo(236, 66); x.lineTo(218, 52); x.lineTo(218, 80); x.closePath(); x.fill();
  } else if (type === 'sector') {
    x.fillStyle = '#b8931f'; x.fillRect(0, 0, W, H); x.fillStyle = '#161616';
    for (let i = -H; i < W; i += 28) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i + 14, 0); x.lineTo(i + 14 + H, H); x.lineTo(i + H, H); x.closePath(); x.fill(); }
    x.fillStyle = '#1b1d1f'; x.fillRect(14, 16, W - 28, H - 32);
    x.fillStyle = '#e6c84a'; x.textBaseline = 'middle'; fit(text, sub ? 176 : 214, 42, 'bold #px monospace'); x.fillText(text, 26, H / 2 + 2);
    if (sub) { x.beginPath(); const ax = 226, l = sub === 'L' ? -1 : 1; x.moveTo(ax + 14 * l, 64); x.lineTo(ax - 8 * l, 48); x.lineTo(ax - 8 * l, 80); x.closePath(); x.fill(); }
  } else if (type === 'occult') {
    x.fillStyle = '#1a1410'; x.fillRect(0, 0, W, H); x.strokeStyle = '#d4a056'; x.lineWidth = 4; x.strokeRect(8, 8, W - 16, H - 16);
    x.beginPath(); x.arc(64, 64, 36, 0, 7); x.stroke();
    x.beginPath(); for (let i = 0; i <= 5; i++) { const a = -Math.PI / 2 + i * 4 * Math.PI / 5; const px = 64 + Math.cos(a) * 30, py = 64 + Math.sin(a) * 30; if (i === 0) x.moveTo(px, py); else x.lineTo(px, py); } x.stroke();
    x.fillStyle = '#e6c84a'; x.textBaseline = 'middle'; fit(text || 'SHRINE', 120, 22, 'bold #px serif'); x.fillText(text || 'SHRINE', 112, 52);
    fit(sub || '', 120, 13, '#px monospace'); x.fillStyle = '#c9a070'; x.fillText(sub || '', 112, 86);
  } else {
    const pal = [['#b9b2a2', '#2a2622'], ['#34424f', '#d8dde2'], ['#5b2320', '#e9dcc8'], ['#4a4a3c', '#e3dcc2']][Math.floor(rnd() * 4)];
    x.fillStyle = pal[0]; x.fillRect(0, 0, W, H); x.strokeStyle = pal[1]; x.globalAlpha = 0.6; x.lineWidth = 3; x.strokeRect(9, 9, W - 18, H - 18); x.globalAlpha = 1;
    x.fillStyle = pal[1]; x.textBaseline = 'middle'; fit(text, 222, 30, 'bold #px serif'); x.fillText(text, 17, 52);
    fit(sub || '', 222, 15, '#px monospace'); x.globalAlpha = 0.8; x.fillText(sub || '', 18, 90); x.globalAlpha = 1;
    x.fillStyle = 'rgba(0,0,0,.45)'; [[16, 16], [W - 16, 16], [16, H - 16], [W - 16, H - 16]].forEach(b => { x.beginPath(); x.arc(b[0], b[1], 4, 0, 7); x.fill(); });
  }
  // weathering: grime, rust streaks, scratches, uneven fade
  for (let i = 0; i < 70; i++) { x.fillStyle = 'rgba(' + (30 + rnd() * 30 | 0) + ',' + (22 + rnd() * 18 | 0) + ',14,' + (rnd() * 0.18).toFixed(2) + ')'; x.beginPath(); x.arc(rnd() * W, rnd() * H, 1 + rnd() * (type === 'exit' ? 4 : 9), 0, 7); x.fill(); }
  for (let i = 0; i < (type === 'exit' ? 2 : 6); i++) { const sx = rnd() * W, sy = rnd() * H * 0.5, g = x.createLinearGradient(0, sy, 0, sy + 40 + rnd() * 70); g.addColorStop(0, 'rgba(120,62,24,.45)'); g.addColorStop(1, 'rgba(120,62,24,0)'); x.fillStyle = g; x.fillRect(sx, sy, 2 + rnd() * 5, 110); }
  x.strokeStyle = 'rgba(255,255,255,.1)'; x.lineWidth = 1; for (let i = 0; i < 14; i++) { const sx = rnd() * W, sy = rnd() * H; x.beginPath(); x.moveTo(sx, sy); x.lineTo(sx + rnd() * 40 - 20, sy + rnd() * 10 - 5); x.stroke(); }
  const v = x.createRadialGradient(W / 2, H / 2, 30, W / 2, H / 2, W * 0.62); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,' + (type === 'exit' ? 0.25 : 0.5) + ')'); x.fillStyle = v; x.fillRect(0, 0, W, H);
  const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; t.anisotropy = 2; _signTex[key] = t; return t;
}
// Deterministic sign list for a level (also used by tests to compare clients).
function planSigns(L) {
  const rnd = mulberry(hashStr('signs|' + (L.name || '') + '|' + L.w + 'x' + L.h)), W = L.w, H = L.h, cands = [];
  const open = (x, y) => x >= 0 && y >= 0 && x < W && y < H && !L.wall[y * W + x] && !L.kind[y * W + x];
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    if (!cellIsSolidStatic(L, x, y)) continue;
    [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(d => { if (open(x + d[0], y + d[1])) cands.push([x, y, d[0], d[1]]); });
  }
  for (let i = cands.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); const t = cands[i]; cands[i] = cands[j]; cands[j] = t; }
  const want = Math.max(3, Math.min(16, Math.round(cands.length / 120))), out = [];
  for (const c of cands) {
    if (out.length >= want) break;
    if (out.some(o => Math.abs(o.x - c[0]) + Math.abs(o.y - c[1]) < 9)) continue;
    const r = rnd(); let type, text, sub = '';
    const shrine = /shrine/i.test(L.name || '') || !!(L.props && L.props.occult);
    if (shrine && r < 0.45) { type = 'occult'; text = 'SHRINE'; sub = 'THE THRESHOLD'; }
    else if (r < 0.4) { type = 'sector'; text = 'SECTOR ' + (1 + Math.floor(rnd() * 9)) + '-' + 'ABCDEFGH'[Math.floor(rnd() * 8)]; sub = ['', 'L', 'R'][Math.floor(rnd() * 3)]; }
    else if (r < 0.65) { type = 'exit'; text = 'EXIT'; }
    else { type = 'company'; const co = SIGN_COMPANIES[Math.floor(rnd() * SIGN_COMPANIES.length)]; text = co[0]; sub = co[1]; }
    out.push({ x: c[0], y: c[1], dx: c[2], dy: c[3], type, text, sub });
  }
  return out;
}
function placeSigns(L, world) {
  const list = planSigns(L), wallH = (L.props && L.props.wallH) || 1.5;
  const geo = new THREE.PlaneGeometry(1, 0.5);
  list.forEach(sg => {
    const nx = sg.x + sg.dx, ny = sg.y + sg.dy, fh = (L.fh && L.fh[ny * L.w + nx]) || 0;
    const exit = sg.type === 'exit', w = exit ? 0.46 : sg.type === 'sector' ? 0.7 : 0.92;
    const hgt = Math.min(fh + wallH - w * 0.3, fh + (exit ? 1.2 : 0.95));
    const tex = signTexture(sg.type, sg.text, sg.sub);
    const m = new THREE.Mesh(geo, exit ? new THREE.MeshBasicMaterial({ map: tex, color: 0xd8ffe4 }) : new THREE.MeshStandardMaterial({ map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.2, roughness: 0.92, metalness: 0.08, polygonOffset: true, polygonOffsetFactor: -1 }));
    m.scale.set(w, w, 1);
    const off = 0.012, px = sg.dx ? (sg.dx > 0 ? sg.x + 1 + off : sg.x - off) : sg.x + 0.5, pz = sg.dy ? (sg.dy > 0 ? sg.y + 1 + off : sg.y - off) : sg.y + 0.5;
    m.position.set(px, hgt, pz);
    m.rotation.y = sg.dx > 0 ? Math.PI / 2 : sg.dx < 0 ? -Math.PI / 2 : sg.dy > 0 ? 0 : Math.PI;
    m.userData.sign = sg; world.add(m);
    if (exit) {   // soft green glow around fire-exit signs
      const halo = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0x2bff7a, transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false }));
      halo.scale.set(1.6, 1.9, 1); halo.position.z = -0.005; m.add(halo);
    }
  });
  return list;
}


function shrineSymbolTex() {
  const cv = document.createElement('canvas'); cv.width = cv.height = 128;
  const c = cv.getContext('2d');
  c.clearRect(0, 0, 128, 128);
  const stroke = (style, w) => {
    c.strokeStyle = style; c.lineWidth = w; c.lineJoin = 'miter'; c.lineCap = 'round';
    c.beginPath(); c.arc(64, 64, 46, 0, Math.PI * 2); c.stroke();
    c.beginPath(); c.arc(64, 64, 36, 0, Math.PI * 2); c.stroke();
    c.beginPath();
    for (let i = 0; i <= 5; i++) {
      const a = -Math.PI / 2 + i * 4 * Math.PI / 5, px = 64 + Math.cos(a) * 34, py = 64 + Math.sin(a) * 34;
      if (i === 0) c.moveTo(px, py); else c.lineTo(px, py);
    }
    c.closePath(); c.stroke();
    c.beginPath(); c.arc(64, 64, 7, 0, Math.PI * 2); c.stroke();
  };
  stroke('rgba(18,12,8,0.95)', 7);
  stroke('rgba(210,168,78,0.92)', 2.1);
  const tex = new THREE.CanvasTexture(cv);
  tex.encoding = THREE.sRGBEncoding;
  tex.needsUpdate = true;
  return tex;
}

function instancedPoses(geo, material, poses, world) {
  if (!poses.length) return null;
  const mesh = new THREE.InstancedMesh(geo, material, poses.length);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  const sc = new THREE.Vector3(), pos = new THREE.Vector3();
  poses.forEach((p, i) => {
    pos.set(p.x, p.y, p.z);
    e.set(0, p.ry || 0, 0);
    q.setFromEuler(e);
    sc.set(p.sx || 1, p.sy || 1, p.sz || 1);
    m4.compose(pos, q, sc);
    mesh.setMatrixAt(i, m4);
  });
  mesh.instanceMatrix.needsUpdate = true;
  mesh.frustumCulled = false;
  world.add(mesh);
  return mesh;
}

/* 1.4.0 shrine hall: worn gold trim (baseboards, cornices, stair nosing, pool rim)
   and rows of instanced white-marble columns with a carved, faintly glowing sigil.
   Shared geometry + materials; one InstancedMesh per part, so it stays cheap on a phone. */
function placeShrineOrnament(L, world) {
  const shrine = /shrine/i.test(L.name || '') || !!(L.props && L.props.occult);
  if (!shrine) return null;
  const W = L.w, H = L.h, wh = (L.props && L.props.wallH) || 3.6;
  const isWall = (x, y) => x < 0 || y < 0 || x >= W || y >= H || (L.wall[y * W + x] && !L.kind[y * W + x]);
  const fhAt = (x, y) => (x < 0 || y < 0 || x >= W || y >= H || isWall(x, y)) ? 0 : (L.fh[y * W + x] || 0);
  const floorId = (x, y) => (x < 0 || y < 0 || x >= W || y >= H || isWall(x, y)) ? '' : (L.floor[y * W + x] || '');
  const gold = mat(0x9a7a38, { metal: 0.78, rough: 0.58, emissive: 0x120c04 });
  const marble = getMaterial('marble_veined') || mat(0xc8c2b8, { rough: 0.55, metal: 0.08 });
  const darkM = mat(0x8a847a, { rough: 0.62, metal: 0.06, emissive: 0x0a0806 });
  const symTex = shrineSymbolTex();
  const symMat = new THREE.MeshStandardMaterial({
    map: symTex, transparent: true, depthWrite: false, roughness: 0.55, metalness: 0.25,
    emissive: new THREE.Color(0xc49a3a), emissiveMap: symTex, emissiveIntensity: 0.55, side: THREE.DoubleSide
  });
  const trimGeo = new THREE.BoxGeometry(1, 1, 1);
  const shaftGeo = new THREE.CylinderGeometry(0.16, 0.19, 1, 8);
  const capGeo = new THREE.BoxGeometry(0.5, 0.13, 0.5);
  const baseGeo = new THREE.BoxGeometry(0.52, 0.16, 0.52);
  const ringGeo = new THREE.CylinderGeometry(0.22, 0.22, 0.045, 10);
  const symGeo = new THREE.PlaneGeometry(0.38, 0.5);
  const geos = [trimGeo, shaftGeo, capGeo, baseGeo, ringGeo, symGeo];
  const mats = [gold, darkM, symMat];
  const dirs = [[1, 0, 0], [-1, 0, Math.PI], [0, 1, Math.PI / 2], [0, -1, -Math.PI / 2]];
  const baseboards = [], cornices = [], nosings = [], rims = [];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (isWall(x, y)) continue;
    const fid = floorId(x, y), fh = fhAt(x, y);
    for (let d = 0; d < 4; d++) {
      const dx = dirs[d][0], dy = dirs[d][1], ry = dirs[d][2];
      const nx = x + dx, ny = y + dy;
      const cx = x + 0.5 + dx * 0.475, cz = y + 0.5 + dy * 0.475;
      if (isWall(nx, ny)) {
        if (fid !== 'water') {
          baseboards.push({ x: cx, y: fh + 0.04, z: cz, ry: ry, sx: 1.02, sy: 0.075, sz: 0.05 });
          cornices.push({ x: cx, y: Math.max(fh + 1.15, wh - 0.06), z: cz, ry: ry, sx: 1.02, sy: 0.07, sz: 0.055 });
        }
      } else {
        const nfh = fhAt(nx, ny), nwater = floorId(nx, ny) === 'water', iwater = fid === 'water';
        if (!iwater && nwater) {
          rims.push({ x: x + 0.5 + dx * 0.48, y: fh + 0.04, z: y + 0.5 + dy * 0.48, ry: ry, sx: 1.02, sy: 0.06, sz: 0.06 });
        } else if (!iwater && !nwater && fh - nfh >= 0.12) {
          nosings.push({ x: x + 0.5 + dx * 0.49, y: fh + 0.015, z: y + 0.5 + dy * 0.49, ry: ry, sx: 1.0, sy: 0.03, sz: 0.045 });
        }
      }
    }
  }
  const meshes = [
    instancedPoses(trimGeo, gold, baseboards, world),
    instancedPoses(trimGeo, gold, cornices, world),
    instancedPoses(trimGeo, gold, nosings, world),
    instancedPoses(trimGeo, gold, rims, world)
  ];

  const ents = L.ents || [];
  const taken = ents.map(e => ({ x: e.x, y: e.y, r: e.t === 'enemy' ? 0.9 : 0.85 }));
  function canColumn(x, y) {
    const cx = Math.floor(x), cy = Math.floor(y);
    if (cx < 2 || cy < 2 || cx >= W - 2 || cy >= H - 2) return false;
    if (isWall(cx, cy) || isWall(cx - 1, cy) || isWall(cx + 1, cy) || isWall(cx, cy - 1) || isWall(cx, cy + 1)) return false;
    if (floorId(cx, cy) === 'water') return false;
    if (taken.some(e => Math.hypot(e.x - x, e.y - y) < e.r)) return false;
    return true;
  }
  const spots = [];
  function addRow(xs, y0, y1, step) {
    xs.forEach(x => {
      for (let y = y0; y <= y1 + 0.01; y += step) {
        if (canColumn(x, y)) { spots.push({ x, y }); taken.push({ x, y, r: 1.6 }); }
      }
    });
  }
  addRow([27.5, 52.5], 6.5, 16.5, 3);
  addRow([29.5, 50.5], 20.5, 32.5, 4);
  addRow([23.5, 56.5], 38.5, 78.5, 4);

  const SHAFT = 3.15, COL_R = 0.3;
  const shafts = [], bases = [], caps = [], rings = [], symbols = [], columns = [];
  spots.forEach(s => {
    const cx = Math.floor(s.x), cy = Math.floor(s.y);
    const fh = fhAt(cx, cy);
    const mid = fh + 0.16 + SHAFT * 0.5, top = fh + 0.16 + SHAFT;
    shafts.push({ x: s.x, y: mid, z: s.y, sx: 1, sy: SHAFT, sz: 1 });
    bases.push({ x: s.x, y: fh + 0.08, z: s.y });
    caps.push({ x: s.x, y: top + 0.06, z: s.y });
    rings.push({ x: s.x, y: fh + 0.175, z: s.y }, { x: s.x, y: top - 0.02, z: s.y });
    const faceIn = s.x < W * 0.5 ? Math.PI / 2 : -Math.PI / 2;
    symbols.push({ x: s.x + (s.x < W * 0.5 ? 0.2 : -0.2), y: mid + 0.15, z: s.y, ry: faceIn });
    columns.push({ x: s.x, y: s.y, z: fh, r: COL_R });
  });
  meshes.push(
    instancedPoses(shaftGeo, marble, shafts, world),
    instancedPoses(baseGeo, darkM, bases, world),
    instancedPoses(capGeo, marble, caps, world),
    instancedPoses(ringGeo, gold, rings, world),
    instancedPoses(symGeo, symMat, symbols, world)
  );
  return { meshes: meshes.filter(Boolean), geos, mats, tex: symTex, columns, counts: { baseboards: baseboards.length, cornices: cornices.length, nosings: nosings.length, rims: rims.length, columns: columns.length } };
}

function placeWater(L, world) {
  // One instanced, slightly animated plane per water cell. Shared material, disposed with the world.
  const W = L.w, cells = [];
  for (let i = 0; i < L.w * L.h; i++) if ((L.floor[i] || '') === 'water') cells.push(i);
  if (!cells.length) return null;
  const uniforms = { uTime: { value: 0 } };
  const matW = new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: 'varying vec2 vUv; uniform float uTime; void main(){ vUv=uv; vec3 p=position; p.y += sin(uTime*1.4+position.x*8.0+position.z*6.0)*0.012; gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.0); }',
    fragmentShader: 'varying vec2 vUv; uniform float uTime; void main(){ float n=0.5+0.5*sin(vUv.x*18.0+uTime*0.8)+0.5*sin(vUv.y*14.0-uTime*0.6); vec3 col=mix(vec3(0.05,0.10,0.09), vec3(0.16,0.28,0.24), n*0.35); float fres=pow(0.55, 1.2); col += vec3(0.35,0.32,0.24)*fres*0.25; gl_FragColor=vec4(col, 0.55+n*0.08); }'
  });
  const geo = new THREE.PlaneGeometry(1, 1); geo.rotateX(-Math.PI / 2);
  const mesh = new THREE.InstancedMesh(geo, matW, cells.length);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(1, 1, 1), pos = new THREE.Vector3();
  cells.forEach((i, n) => {
    const x = i % W, y = (i / W) | 0, fh = (L.fh[i] || 0) + 0.12;
    pos.set(x + 0.5, fh, y + 0.5); m4.compose(pos, q, sc); mesh.setMatrixAt(n, m4);
  });
  mesh.instanceMatrix.needsUpdate = true; mesh.frustumCulled = false; world.add(mesh);
  return { mesh, uniforms, mat: matW, geo };
}
function placeOccultFloor(L, world) {
  // A large pentagram over the biggest cluster of water cells (the shrine pool).
  const W = L.w, cells = [];
  for (let i = 0; i < L.w * L.h; i++) if ((L.floor[i] || '') === 'water') cells.push(i);
  if (cells.length < 8) return null;
  let sx = 0, sy = 0, minX = 1e9, maxX = 0, minY = 1e9, maxY = 0;
  cells.forEach(i => { const x = i % W, y = (i / W) | 0; sx += x; sy += y; minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y); });
  const cx = sx / cells.length + 0.5, cy = sy / cells.length + 0.5;
  const span = Math.max(maxX - minX, maxY - minY) + 1;
  const fh = (L.fh[cells[0]] || 0) + 0.03;
  const g = buildPropMesh('sigil');
  g.position.set(cx, fh, cy);
  g.scale.setScalar(Math.max(2.2, span * 0.72));
  world.add(g);
  return g;
}

function buildPlayerFallback(def, bodyH) {
  const team = new THREE.Color((def && def.tintColor) || '#8899aa');
  const hull = mat(team.clone().multiplyScalar(0.72).getHex(), { metal: 0.55, rough: 0.45, noMap: true, emissive: 0x0d0f14 });
  const dark = mat(team.clone().multiplyScalar(0.22).getHex(), { metal: 0.65, rough: 0.5, noMap: true, emissive: 0x060709 });
  const glow = glowMat(team.getHex());
  const id = def && def.id;
  let g;
  if (id === 'swat' || id === 'scifi') {
    g = new THREE.Group();
    const h = (def && def.h) || 1.22;
    box(g, 0.28, 0.38, 0.18, hull, 0, 0.85, 0);
    box(g, 0.16, 0.16, 0.16, hull, 0, 1.12, 0.02);
    box(g, 0.12, 0.04, 0.02, glow, 0, 1.13, 0.11);
    box(g, 0.08, 0.32, 0.08, dark, -0.2, 0.82, 0);
    box(g, 0.08, 0.32, 0.08, dark, 0.2, 0.82, 0);
    const legs = [];
    legs.push(box(g, 0.1, 0.4, 0.1, dark, -0.08, 0.22, 0));
    legs.push(box(g, 0.1, 0.4, 0.1, dark, 0.08, 0.22, 0));
    g.userData.legs = legs;
  } else {
    const heavy = id === 'george' || id === 'stan';
    g = heavy ? buildTitan(hull, dark, glow) : buildScoutMech(hull, dark, glow, id === 'mike');
  }
  g.updateMatrixWorld(true);
  const b = new THREE.Box3().setFromObject(g), size = b.getSize(new THREE.Vector3());
  const sc = (bodyH || (def && def.h) || 1.35) / Math.max(size.y, 1e-4);
  g.scale.multiplyScalar(sc);
  g.position.y = -b.min.y * sc;
  return g;
}
let activeSession = null;
function createRemotePlayer(modelId, opts) {
  opts = opts || {};
  const def = PLAYER_MODELS[modelId] || PLAYER_MODELS[S.playerModel] || PLAYER_MODELS.george;
  const sess = opts.session || activeSession;
  const world = opts.world || (sess && sess.world);
  if (!world) throw new Error('DMB Tech 1: createRemotePlayer needs an active play session (or opts.world)');
  const assetBase = opts.assetBase !== undefined ? opts.assetBase : ((sess && sess.assetBase) || '');
  const remotes = (sess && sess.remotes) || null;
  const root = new THREE.Group();
  const fallback = buildPlayerFallback(def, REMOTE_BODY_H);
  root.add(fallback);
  root.userData.proc = fallback;
  root.userData.modelId = def.id;
  world.add(root);
  const rp = {
    id: def.id, name: def.name, mesh: root, x: 0, y: 0, z: 0, yaw: 0, anim: 'idle', ready: null, _phase: 0, _gone: false,
    setPose(x, y, z, yaw, anim) {
      this.x = x; this.y = y; if (z != null) this.z = z;
      if (yaw != null) this.yaw = yaw;
      root.position.set(this.x, this.z, this.y);
      // Model forward is +Z. Player forward on the map is (cos yaw, sin yaw), so rotation.y = atan2(cos, sin).
      root.rotation.y = Math.atan2(Math.cos(this.yaw), Math.sin(this.yaw));
      if (anim) { this.anim = anim; playHolderAnim(root, anim); }
    },
    update(dt) {
      const ud = root.userData;
      if (ud.mixer) ud.mixer.update(dt);
      else if (ud.glb) {                                         // 1.3.3: a model with no clips (Pro's suit): stride bob + sway, idle breathing
        const mv = this.anim === 'move'; this._phase += dt * (mv ? 9 : 1.6);
        const g = ud.glb, by = g.userData.baseY || 0;
        g.position.y = by + (mv ? Math.abs(Math.sin(this._phase)) * 0.05 : Math.sin(this._phase) * 0.008);
        g.rotation.z = mv ? Math.sin(this._phase) * 0.05 : 0; g.rotation.x = mv ? 0.08 : 0;
      }
      else if (ud.proc && ud.proc.userData.legs && this.anim === 'move') {
        this._phase += dt * 8;
        ud.proc.userData.legs.forEach((leg, i) => { leg.rotation.x = Math.sin(this._phase + i * Math.PI) * 0.5; });
      }
    },
    dispose() {
      if (this._gone) return;
      this._gone = true;
      if (root.parent) root.parent.remove(root);
      if (remotes) { const i = remotes.indexOf(this); if (i >= 0) remotes.splice(i, 1); }
      root.traverse(o => { if (o.geometry) o.geometry.dispose(); });
    }
  };
  rp.setPose(opts.x || 0, opts.y || 0, opts.z || 0, opts.yaw || 0, opts.anim || 'idle');
  const load = (opts.assets === false) ? Promise.resolve(null) : loadGlb(assetBase + def.src);
  rp.ready = load.then(gltf => {
    if (!gltf || (sess && sess.destroyed) || rp._gone) return rp;
    const m = normalizeModel(gltf.scene, REMOTE_BODY_H, false, { h: REMOTE_BODY_H }); if (!m) return rp;
    if (def.suit) applySuitColor(m, def); else applyTeamTint(m, def.tintColor);   // 1.3.3: Pro suits keep their own colour scheme
    fallback.visible = false; m.userData.baseY = m.position.y;
    root.add(m);
    root.userData.glb = m;
    // 1.3.7: Pro's Mixamo rifle clips bunch the cannon into the chest and open
    // gaps in the armour. Leave the skeleton in its rest pose and use the
    // procedural breathe / stride already in rp.update (the no-clip path).
    if (gltf.animations && gltf.animations.length && !def.pro) {
      const mixer = new THREE.AnimationMixer(m.children[0]), acts = {};
      Object.keys(PLAYER_CLIPS).forEach(k => { const c = findClip(gltf.animations, PLAYER_CLIPS[k]); if (c) acts[k] = mixer.clipAction(c); });
      if (!acts.idle && !acts.move) acts.move = mixer.clipAction(gltf.animations[0]);
      ['shoot', 'hit', 'death'].forEach(k => { if (acts[k]) { acts[k].setLoop(THREE.LoopOnce, 1); acts[k].clampWhenFinished = true; } });
      root.userData.mixer = mixer; root.userData.acts = acts; root.userData.anim = '';
      playHolderAnim(root, rp.anim || (acts.idle ? 'idle' : 'move'));
    }
    rp.setPose(rp.x, rp.y, rp.z, rp.yaw, rp.anim);
    return rp;
  });
  if (remotes) remotes.push(rp);
  return rp;
}

// 1.3.0 thruster flame for a "jet_anchor" node. World-down, sized in world units (undoes the model's scale).
let jetGeo = null, jetTex = null;
function addJet(anchor, color) {
  if (!jetGeo) { jetGeo = new THREE.ConeGeometry(0.075, 0.42, 10, 1, true); jetGeo.translate(0, -0.21, 0);   // cone hangs down from the nozzle
    const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.3, 'rgba(255,190,120,.8)'); r.addColorStop(1, 'rgba(255,60,20,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64);
    jetTex = new THREE.CanvasTexture(c); }
  const ws = new THREE.Vector3(); anchor.getWorldScale(ws); const inv = 1 / Math.max(ws.y, 1e-4);   // world-unit size no matter how the model was scaled
  const grp = new THREE.Group(); grp.scale.setScalar(inv); grp.userData.s0 = inv;
  const add = { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false };
  const outer = new THREE.Mesh(jetGeo, new THREE.MeshBasicMaterial(Object.assign({ color, opacity: 0.55, side: THREE.DoubleSide }, add)));   // orange-red flame
  const inner = new THREE.Mesh(jetGeo, new THREE.MeshBasicMaterial(Object.assign({ color: 0xfff0c0, opacity: 0.8, side: THREE.DoubleSide }, add)));   // hot core
  inner.scale.set(0.45, 0.65, 0.45);
  const glow = new THREE.Sprite(new THREE.SpriteMaterial(Object.assign({ map: jetTex, color, opacity: 0.9 }, add))); glow.scale.setScalar(0.34);   // bright nozzle bloom
  grp.add(outer, inner, glow); anchor.add(grp);
  return grp;
}
// Gritty pass for bright low-poly assets: darker albedo, rougher/more metallic surfaces.
function grittify(root, tint, metal) {
  const mats = [];
  root.traverse(o => { if (!o.isMesh || !o.material) return; o.material = o.material.clone(); const m = o.material;
    if (m.color) m.color.multiplyScalar(tint || 0.75); if ('roughness' in m) { m.roughness = Math.max(0.55, m.roughness * 0.9); m.metalness = Math.max(metal || 0.3, m.metalness); }
    if (m.emissive && !m.emissiveMap) m.emissive.setRGB(0, 0, 0); mats.push(m); o.castShadow = false; o.frustumCulled = false; });
  return mats;
}
// First-person gun from a static GLB: lay its longest axis along -Z (barrel away from the camera).
function buildGunFromGlb(scene, spec) {
  const obj = new THREE.Group(), model = scene.clone(true), pivot = new THREE.Group(); pivot.add(model); obj.add(pivot);
  let b = new THREE.Box3().setFromObject(model); if (b.isEmpty()) return null;
  let sz = b.getSize(new THREE.Vector3());
  if (sz.x > sz.z) pivot.rotation.y = Math.PI / 2;           // long axis X -> Z
  if (spec.flip) pivot.rotation.y += Math.PI;                // barrel was pointing at the camera
  pivot.updateMatrixWorld(true); b = new THREE.Box3().setFromObject(pivot); sz = b.getSize(new THREE.Vector3());
  const s = spec.len / Math.max(sz.z, 1e-4); pivot.scale.setScalar(s);
  pivot.updateMatrixWorld(true); b = new THREE.Box3().setFromObject(pivot); const c = b.getCenter(new THREE.Vector3());
  const o = spec.off || [0, 0, 0]; pivot.position.set(-c.x + o[0], -c.y + o[1], -c.z - spec.len * 0.22 + o[2]);
  grittify(model, 0.85, 0.55);
  return { obj, muzzleZ: -spec.len * 0.72 - 0.02, muzzleY: (b.max.y - c.y) * 0.4 };
}

/* ---------- In-game UI styles (injected once; shared by playtest and exported games) ---------- */
const GAME_CSS = `
.dfg-root{position:absolute;inset:0;overflow:hidden;background:#000;font-family:'Chakra Petch','Segoe UI',system-ui,sans-serif;color:#e8edf5;user-select:none;-webkit-user-select:none;touch-action:none;-webkit-tap-highlight-color:transparent}
.dfg-root canvas.dfg-view{position:absolute;inset:0;width:100%;height:100%;display:block}
.dfg-boss.dormant{opacity:.62;animation:dfgDorm 2.6s ease-in-out infinite}.dfg-boss.dormant .dfg-boss-name{color:#ff9a70}@keyframes dfgDorm{50%{opacity:.9}}.dfg-boss{position:absolute;left:50%;top:calc(10px + env(safe-area-inset-top,0px));transform:translateX(-50%);width:min(520px,76%);text-align:center;display:none}.dfg-boss-name{font-size:11px;letter-spacing:.22em;color:#f0d0a0;text-shadow:0 1px 6px #000;margin-bottom:4px}.dfg-boss-track{height:10px;border-radius:3px;background:rgba(20,10,8,.75);border:1px solid rgba(220,160,80,.45);overflow:hidden}.dfg-boss-hp{display:block;height:100%;width:100%;background:linear-gradient(90deg,#7a1510,#c43a1a 55%,#e8a030);transform-origin:left center}.dfg-hud{position:absolute;inset:0;pointer-events:none}.dfg-root .dfg-hud,.dfg-root .dfg-touch{top:env(safe-area-inset-top,0px);right:env(safe-area-inset-right,0px);bottom:env(safe-area-inset-bottom,0px);left:env(safe-area-inset-left,0px)}.dfg-root .dfg-topbtns{top:calc(12px + env(safe-area-inset-top,0px));right:calc(154px + env(safe-area-inset-right,0px))}.dfg-root .dfg-menu{padding:env(safe-area-inset-top,0px) env(safe-area-inset-right,0px) env(safe-area-inset-bottom,0px) env(safe-area-inset-left,0px)}.dfg-rot{display:none;margin-top:10px;font-size:12px;color:#ffc21a;opacity:.9}.dfg-root.nogl .dfg-panel{max-width:440px;padding:20px;background:rgba(14,18,26,.92);border-radius:16px}.dfg-root,.dfg-root *{-webkit-touch-callout:none}
.dfg-glass{background:rgba(10,14,22,.62);border:1px solid rgba(255,255,255,.09);border-radius:12px;backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);box-shadow:0 6px 24px rgba(0,0,0,.35)}
.dfg-tl{position:absolute;left:12px;top:10px;padding:8px 12px;max-width:46%}
.dfg-lvl{font-size:13px;font-weight:700;letter-spacing:1.5px;text-transform:uppercase;color:#ffb35c}
.dfg-obj{font-size:12px;opacity:.85;margin-top:2px}
.dfg-mini{pointer-events:auto;cursor:pointer;z-index:6;touch-action:none;position:absolute;right:12px;top:10px;width:132px;height:132px;border-radius:50%;border:2px solid rgba(255,255,255,.14);background:rgba(4,6,10,.65);box-shadow:0 0 0 4px rgba(0,0,0,.25)}
.dfg-topbtns{position:absolute;right:154px;top:12px;display:flex;gap:8px;pointer-events:auto;z-index:7}
.dfg-ibtn{width:40px;height:40px;border-radius:12px;display:flex;align-items:center;justify-content:center;font-size:16px;color:#fff;cursor:pointer;border:1px solid rgba(255,255,255,.12);background:rgba(10,14,22,.6)}
.dfg-ibtn svg{width:18px;height:18px}
.dfg-ibtn.dfg-packbtn{position:relative}.dfg-packn{position:absolute;right:-4px;top:-4px;min-width:16px;height:16px;border-radius:8px;background:#c9a227;color:#111;font:700 10px/16px system-ui,sans-serif;font-style:normal;text-align:center;padding:0 3px}.dfg-packn:empty{display:none}
.dfg-pack{display:flex;flex-direction:column;gap:8px;margin:6px 0 4px;text-align:left}.dfg-pk{display:grid;grid-template-columns:38px 1fr auto auto;align-items:center;gap:10px;padding:8px 10px;border:1px solid rgba(255,255,255,.1);border-radius:10px;background:rgba(0,0,0,.28)}
.dfg-pk-ico{width:34px;height:34px;border-radius:8px;display:flex;align-items:center;justify-content:center;font-style:normal;font-size:18px;background:#1b1e18;border:1px solid rgba(255,255,255,.12)}.dfg-pk-med{color:#e04040}.dfg-pk-cell{color:#5cc8ff}.dfg-pk-ammo{color:#f0a020}
.dfg-pk span{display:flex;flex-direction:column;min-width:0}.dfg-pk b{font-size:14px}.dfg-pk small{font-size:11px;opacity:.65}.dfg-pk em{font-style:normal;font:700 18px ui-monospace,monospace;color:#e8e2d0}.dfg-pk em small{font-size:11px;opacity:.5}
.dfg-pk .dfg-btn{margin:0;min-width:86px;min-height:40px;padding:0 12px}.dfg-pk .dfg-btn[disabled]{opacity:.35;pointer-events:none}.dfg-pk-rebuild{border-color:rgba(92,200,255,.3)}.dfg-pk-tip{font-size:11px;opacity:.6;margin:6px 0}
.dfg-msgs{position:absolute;left:50%;top:18%;transform:translateX(-50%);text-align:center;font-size:15px;font-weight:700;text-shadow:0 2px 6px #000;letter-spacing:.5px}
.dfg-msgs div{animation:dfgfade 3s forwards;margin:4px 0}
@keyframes dfgfade{0%{opacity:0;transform:translateY(6px)}8%{opacity:1;transform:none}80%{opacity:1}100%{opacity:0}}
.dfg-cross{position:absolute;left:50%;top:50%;width:18px;height:18px;margin:-9px 0 0 -9px}
.dfg-cross:before,.dfg-cross:after{content:'';position:absolute;background:rgba(236,228,212,.92);box-shadow:0 0 2px #000}
.dfg-cross:before{left:8px;top:1px;width:1.5px;height:16px;clip-path:polygon(0 0,100% 0,100% 28%,0 28%,0 72%,100% 72%,100% 100%,0 100%)}
.dfg-cross:after{top:8px;left:1px;height:1.5px;width:16px;clip-path:polygon(0 0,28% 0,28% 100%,0 100%,0 0,72% 0,100% 0,100% 100%,72% 100%)}
.dfg-hit{position:absolute;left:50%;top:50%;width:30px;height:30px;margin:-15px 0 0 -15px;opacity:0;transition:opacity .15s;background:
linear-gradient(45deg,transparent 46%,#ff5a3c 46%,#ff5a3c 54%,transparent 54%),linear-gradient(-45deg,transparent 46%,#ff5a3c 46%,#ff5a3c 54%,transparent 54%);-webkit-mask:radial-gradient(circle,transparent 7px,#000 8px);mask:radial-gradient(circle,transparent 7px,#000 8px)}
.dfg-bottom{position:absolute;left:12px;right:12px;bottom:12px;display:flex;justify-content:space-between;align-items:flex-end;gap:10px}
.dfg-stat{padding:8px 12px;min-width:118px}
.dfg-stat .lab{font-size:10px;letter-spacing:1.5px;opacity:.7;text-transform:uppercase}
.dfg-stat .val{font-size:26px;font-weight:700;line-height:1}
.dfg-bar{height:5px;border-radius:3px;background:rgba(255,255,255,.12);margin-top:5px;overflow:hidden}
.dfg-bar i{display:block;height:100%;width:50%;background:linear-gradient(90deg,#ff3b3b,#ff8a3d);transition:width .2s}
.dfg-bar.arm i{background:linear-gradient(90deg,#2d8bff,#2de2ff)}
.dfg-left{display:flex;gap:8px;align-items:flex-end}
.dfg-keys{display:flex;gap:5px;padding:8px}
.dfg-keys b{width:14px;height:20px;border-radius:3px;opacity:.15;border:1px solid rgba(255,255,255,.4)}
.dfg-keys b.on{opacity:1;box-shadow:0 0 10px currentColor}
.dfg-ammo{text-align:right}
.dfg-ammo .wn{font-size:11px;letter-spacing:1.5px;text-transform:uppercase;color:#ffb35c}
.dfg-wslots{display:flex;gap:4px;justify-content:flex-end;margin-top:5px}
.dfg-wslots span{font-size:10px;width:16px;height:16px;border-radius:4px;display:flex;align-items:center;justify-content:center;background:rgba(255,255,255,.06);opacity:.25}
.dfg-wslots span.own{opacity:.75}.dfg-wslots span.cur{background:#ff7a1a;color:#111;opacity:1}
.dfg-vig{position:absolute;inset:0;pointer-events:none;opacity:0;background:radial-gradient(ellipse at center,transparent 45%,rgba(200,0,0,.65) 100%)}
.dfg-pick{position:absolute;inset:0;pointer-events:none;opacity:0;background:rgba(255,210,120,.18)}
.dfg-fps{position:absolute;left:12px;top:64px;font-size:11px;opacity:.7;display:none}
.dfg-big{position:absolute;inset:0;background:rgba(4,6,4,.42);display:none;align-items:center;justify-content:center;pointer-events:none}
.dfg-big canvas{max-width:92%;max-height:86%;image-rendering:pixelated;border-radius:10px;border:1px solid rgba(255,255,255,.15)}
.dfg-menu{position:absolute;inset:0;display:none;align-items:center;justify-content:center;background:radial-gradient(ellipse at center,rgba(10,12,18,.55),rgba(0,0,0,.85));pointer-events:auto;z-index:20}
.dfg-panel{width:min(420px,92vw);max-height:88%;overflow:auto;padding:20px 20px 16px}
.dfg-panel h1{margin:0 0 4px;font-size:26px;letter-spacing:3px;color:#ff8a3d;text-shadow:0 0 18px rgba(255,120,40,.35);font-weight:700}
.dfg-panel h2{margin:0 0 12px;font-size:13px;opacity:.75;font-weight:600;letter-spacing:1px}
.dfg-panel p{font-size:13px;opacity:.85;line-height:1.45;margin:8px 0}
.dfg-btn{display:block;width:100%;margin:8px 0;padding:12px;border-radius:12px;border:1px solid rgba(255,255,255,.12);background:rgba(255,255,255,.06);color:#fff;font:inherit;font-size:14px;font-weight:700;letter-spacing:1px;cursor:pointer;text-transform:uppercase}
.dfg-btn:hover{background:rgba(255,255,255,.12)}
.dfg-tracks{display:flex;flex-direction:column;gap:6px;margin:8px 0;max-height:46vh;overflow:auto}.dfg-trk{display:flex;flex-direction:column;align-items:flex-start;gap:2px;padding:10px 12px;border-radius:12px;border:1px solid rgba(255,255,255,.1);background:rgba(255,255,255,.05);color:#e8edf5;font:inherit;text-align:left;cursor:pointer}.dfg-trk b{font-size:14px}.dfg-trk span{font-size:11px;opacity:.65}.dfg-trk.on{border-color:#ff8a3d;background:rgba(255,138,61,.14)}
.dfg-btn.pri{background:linear-gradient(180deg,#ff8a3d,#e0561a);border-color:#ff9d5c;color:#160800}
.dfg-row{display:flex;align-items:center;justify-content:space-between;gap:10px;margin:9px 0;font-size:13px}
.dfg-row input[type=range]{flex:1;max-width:55%;accent-color:#ff7a1a}
.dfg-row select{background:#121722;color:#fff;border:1px solid rgba(255,255,255,.15);border-radius:8px;padding:6px;font:inherit}
.dfg-panel.dfg-wide{width:min(640px,94vw)}
.dfg-char-label{font-size:12px;letter-spacing:1px;text-transform:uppercase;opacity:.8;margin:10px 0 6px}
.dfg-char-label span{text-transform:none;letter-spacing:0;opacity:.75;margin-left:6px}
.dfg-chars{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin:0 0 12px}
.dfg-char{display:flex;flex-direction:column;align-items:center;gap:4px;padding:10px 6px;border-radius:12px;border:1px solid rgba(255,255,255,.1);background:rgba(255,255,255,.05);color:#e8edf5;cursor:pointer;font:inherit;text-transform:none}
.dfg-char:hover{background:rgba(255,255,255,.1)}
.dfg-char.on{border-color:var(--tint,#ff8a3d);background:rgba(255,138,61,.16);box-shadow:0 0 0 1px var(--tint,#ff8a3d)}
.dfg-char-sw{width:26px;height:26px;border-radius:50%;box-shadow:0 0 0 2px rgba(0,0,0,.4)}
.dfg-char b{font-size:12px;letter-spacing:.03em;text-align:center}
.dfg-char i{font-style:normal;font-size:10px;opacity:.65}

.dfg-stats{display:grid;grid-template-columns:1fr auto;gap:6px 12px;font-size:14px;margin:12px 0}
.dfg-stats b{color:#ffb35c;text-align:right}
.dfg-ctrl{font-size:12px;opacity:.8;display:grid;grid-template-columns:auto 1fr;gap:3px 10px;margin:10px 0}
.dfg-ctrl kbd{background:rgba(255,255,255,.1);border-radius:4px;padding:1px 6px;font-family:inherit}
.dfg-touch{position:absolute;inset:0;display:none;pointer-events:none}
.dfg-touch.on{display:block}
.dfg-zone{position:absolute;top:0;bottom:0;pointer-events:auto}
.dfg-joy{position:absolute;width:120px;height:120px;margin:-60px 0 0 -60px;border-radius:50%;border:2px solid rgba(255,255,255,.22);background:rgba(255,255,255,.06);display:none}
.dfg-joy i{position:absolute;left:50%;top:50%;width:50px;height:50px;margin:-25px 0 0 -25px;border-radius:50%;background:rgba(255,255,255,.45)}
.dfg-tb{position:absolute;border-radius:50%;display:flex;align-items:center;justify-content:center;font-weight:700;font-size:12px;letter-spacing:1px;color:#fff;border:2px solid rgba(255,255,255,.3);background:rgba(12,16,24,.55);pointer-events:auto;backdrop-filter:blur(4px);-webkit-backdrop-filter:blur(4px)}
.dfg-tb.down{background:rgba(255,122,26,.75);color:#120800}
.dfg-tb.fire{width:84px;height:84px;right:22px;bottom:84px;background:rgba(255,90,40,.5);font-size:14px}
.dfg-tb.jump{width:58px;height:58px;right:118px;bottom:40px}
.dfg-tb.use{width:58px;height:58px;right:22px;bottom:180px}
.dfg-tb.swap{width:50px;height:50px;right:124px;bottom:112px;font-size:10px}
.dfg-tb.reload{width:50px;height:50px;right:186px;bottom:112px;font-size:10px}
.dfg-tb.run{width:50px;height:50px;left:22px;bottom:170px;font-size:10px}
.dfg-mini.on{border-color:rgba(140,220,120,.7);box-shadow:0 0 0 4px rgba(0,0,0,.25),0 0 14px rgba(120,220,110,.45)}
.dfg-tb.nade{width:56px;height:56px;right:186px;bottom:40px;font-size:11px;background:rgba(80,100,40,.55)}
.dfg-tb.run.on{background:rgba(45,226,255,.6);color:#001}
.dfg-start-hint{position:absolute;left:0;right:0;bottom:22%;text-align:center;font-size:13px;opacity:.6}
.dfg-root.touch .dfg-bottom{bottom:auto;top:62px;left:12px;right:auto;flex-direction:column;align-items:flex-start;transform:scale(.82);transform-origin:top left}
.dfg-root.touch .dfg-ammo{text-align:left}.dfg-root.touch .dfg-wslots{justify-content:flex-start}@media (max-height:500px) and (max-width:640px){.dfg-root.touch .dfg-bottom{transform:translateX(-50%) scale(.52)!important;left:calc(50% - 44px)!important}}@media (max-height:340px){.dfg-root.touch .dfg-mini{width:70px!important;height:70px!important}.dfg-root.touch .dfg-topbtns{right:calc(90px + env(safe-area-inset-right,0px))!important}}@media (max-height:500px){.dfg-root.touch .dfg-bottom{top:auto;bottom:6px;left:50%;right:auto;flex-direction:row;align-items:flex-end;transform:translateX(-50%) scale(.64);transform-origin:bottom center;flex-wrap:nowrap}.dfg-root.touch .dfg-left{flex-wrap:nowrap}.dfg-root.touch .dfg-mini{width:84px;height:84px}.dfg-root.touch .dfg-topbtns{right:calc(106px + env(safe-area-inset-right,0px));top:calc(8px + env(safe-area-inset-top,0px))}.dfg-root.touch .dfg-tl{transform:scale(.82);transform-origin:top left}.dfg-root.touch .dfg-tb.use{bottom:172px}.dfg-root.touch .dfg-tb.run{bottom:150px}}
@media (max-width:520px){.dfg-mini{width:96px;height:96px}.dfg-topbtns{right:116px}.dfg-root .dfg-topbtns{right:calc(12px + env(safe-area-inset-right,0px));top:calc(114px + env(safe-area-inset-top,0px));flex-direction:column}.dfg-tl{max-width:calc(100% - 300px);min-width:120px}.dfg-tl .dfg-lvl,.dfg-tl>*{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.dfg-lvl{font-size:12px;letter-spacing:1px}.dfg-stat .val{font-size:20px}.dfg-stat{min-width:90px}}
`;
function injectCss() {
  if (document.getElementById('dfg-style')) return;
  const st = document.createElement('style'); st.id = 'dfg-style'; st.textContent = GAME_CSS; document.head.appendChild(st);
}
const ICON = {
  pause: '<svg viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>',
  map: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2zM9 4v14M15 6v14"/></svg>',
  fs: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>',
  light: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.5c.8.8 1 1.5 1 2.5h6c0-1 .2-1.7 1-2.5A6 6 0 0 0 12 3z"/></svg>',
  pack: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M9 6V4.5A1.5 1.5 0 0 1 10.5 3h3A1.5 1.5 0 0 1 15 4.5V6"/><path d="M5 9a3 3 0 0 1 3-3h8a3 3 0 0 1 3 3v10a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2z"/><path d="M5 13h14M10 13v2h4v-2"/></svg>'   // 1.3.3 backpack
};

/* =====================================================================
   LEVEL HELPERS (also used by the editor)
   A level is a grid. Each cell index i = y * w + x has:
     wall[i]  texture id of a solid wall, or ''  (empty = walkable)
     kind[i]  ''  normal | 'door' | 'red' | 'blue' | 'yellow' (locked doors)
     floor[i] floor texture ('' = level default)
     ceil[i]  ceiling texture ('' = default, 'sky' = open air)
     fh[i]    floor height (0 = ground, 0.15 steps = stairs, 0.6 = catwalk)
   ===================================================================== */
const SKIES = {
  night:    { name: 'Night City',   top: '#03050b', mid: '#0c1322', hor: '#3a2c2a', glow: '#ff7a2a', stars: true },
  dusk:     { name: 'Red Dusk',     top: '#140a14', mid: '#3b1620', hor: '#b2492a', glow: '#ff9a40', stars: false },
  overcast: { name: 'Overcast',     top: '#2b3036', mid: '#4a5058', hor: '#6e737a', glow: '#8a8f96', stars: false },
  toxic:    { name: 'Toxic Haze',   top: '#06120a', mid: '#14301a', hor: '#4d6b1e', glow: '#a6ff3a', stars: false },
  void:     { name: 'Black Void',   top: '#000000', mid: '#020203', hor: '#08080a', glow: '#101014', stars: true },
  lab:      { name: 'White Lab',    top: '#e8eef6', mid: '#d4dde8', hor: '#b8c4d0', glow: '#ffffff', stars: false, city: false, ground: '#cfd6de' }
};
// 1.5.0: Pro's shrine sky. Not enumerable, so the editor's sky list (Object.keys(SKIES)) doesn't offer it; SKIES.bloodsky still resolves for a host's lighting.sky.
Object.defineProperty(SKIES, 'bloodsky', { enumerable: false, value: { name: 'Blood Overcast', top: '#120a0b', mid: '#2a1414', hor: '#5a2620', glow: '#ffc8a8', stars: false, city: false, ground: '#170e0d' } });
function defaultProps() {
  return { ambient: '#8a93a8', ambientI: 0.55, sky: 'night', fogColor: '#0a0d14', fog: 0.045, wallH: 1.5, floorTex: 'concrete', ceilTex: 'ceiling', music: true, script: '', par: 180 };
}
function newLevel(name, w, h) {
  w = w || 40; h = h || 32; const n = w * h;
  return { name: name || 'New Level', w, h, wall: new Array(n).fill(''), kind: new Array(n).fill(''), floor: new Array(n).fill(''), ceil: new Array(n).fill(''), fh: new Array(n).fill(0), ents: [], spawn: { x: 2.5, y: 2.5, r: 0 }, props: defaultProps() };
}
// Makes sure any level (old or hand-edited) has every field, so the game never crashes on bad data.
function normalizeLevel(L) {
  L = L || {}; const w = clamp(L.w | 0 || 40, 8, 128), h = clamp(L.h | 0 || 32, 8, 128), n = w * h;
  const arr = (a, def) => { const o = new Array(n); for (let i = 0; i < n; i++) o[i] = (a && a[i] !== undefined && a[i] !== null) ? a[i] : def; return o; };
  const out = { name: L.name || 'Level', w, h, wall: arr(L.wall, ''), kind: arr(L.kind, ''), floor: arr(L.floor, ''), ceil: arr(L.ceil, ''), fh: arr(L.fh, 0).map(v => clamp(+v || 0, 0, 6)), ents: Array.isArray(L.ents) ? L.ents.filter(e => e && isFinite(e.x) && isFinite(e.y)) : [], spawn: Object.assign({ x: 2.5, y: 2.5, r: 0 }, L.spawn || {}), props: Object.assign(defaultProps(), L.props || {}) };
  out.ents.forEach((e, i) => { if (!e.id) e.id = 'e' + Date.now().toString(36) + i; });
  if (Array.isArray(L.spawns) && L.spawns.length) {
    out.spawns = L.spawns.filter(s => s && isFinite(s.x) && isFinite(s.y)).slice(0, 16).map(s => ({ x: +s.x, y: +s.y, r: +s.r || 0 }));
  }
  return out;
}
function cellIsSolidStatic(L, x, y) { if (x < 0 || y < 0 || x >= L.w || y >= L.h) return true; const i = y * L.w + x; return !!L.wall[i] && !L.kind[i]; }
// Checks a level for problems. Returns a list of { level: 'error'|'warn', msg }.
function validateLevel(L) {
  const out = [], W = L.w, H = L.h;
  const sx = Math.floor(L.spawn.x), sy = Math.floor(L.spawn.y);
  if (cellIsSolidStatic(L, sx, sy) || L.kind[sy * W + sx]) out.push({ level: 'error', msg: 'Player start is inside a wall or door.' });
  const exits = L.ents.filter(e => e.t === 'exit');
  if (!exits.length) out.push({ level: 'warn', msg: 'No exit pad — the level can only be finished by a script.' });
  L.ents.forEach(e => { const x = Math.floor(e.x), y = Math.floor(e.y); if (cellIsSolidStatic(L, x, y)) out.push({ level: 'warn', msg: `${e.t} "${e.s || ''}" at ${x},${y} is inside a wall.` }); });
  // Flood fill from the start, picking up keys as we go, to see if the exit is reachable.
  const keys = {}; let changed = true, seen;
  while (changed) {
    changed = false; seen = new Uint8Array(W * H); const q = [sy * W + sx]; seen[q[0]] = 1;
    while (q.length) {
      const c = q.pop(), x = c % W, y = (c / W) | 0;
      [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(d => {
        const nx = x + d[0], ny = y + d[1]; if (nx < 0 || ny < 0 || nx >= W || ny >= H) return;
        const ni = ny * W + nx; if (seen[ni]) return;
        if (L.wall[ni] && !L.kind[ni]) return;
        const k = L.kind[ni]; if (k && k !== 'door' && !keys[k]) return;
        if (L.fh[ni] - L.fh[c] > STEP_H + 0.001) return;
        seen[ni] = 1; q.push(ni);
      });
    }
    L.ents.forEach(e => { if (e.t === 'pickup' && e.s && e.s.indexOf('key_') === 0) { const k = e.s.slice(4); if (!keys[k] && seen[Math.floor(e.y) * W + Math.floor(e.x)]) { keys[k] = 1; changed = true; } } });
  }
  exits.forEach(e => { if (!seen[Math.floor(e.y) * W + Math.floor(e.x)]) out.push({ level: 'error', msg: `Exit at ${Math.floor(e.x)},${Math.floor(e.y)} can't be reached from the start (check walls, keys, stairs).` }); });
  // Open cells touching the map edge let you see "outside" the world.
  let edge = 0; for (let x = 0; x < W; x++) { if (!L.wall[x]) edge++; if (!L.wall[(H - 1) * W + x]) edge++; } for (let y = 0; y < H; y++) { if (!L.wall[y * W]) edge++; if (!L.wall[y * W + W - 1]) edge++; }
  const reachEdge = []; for (let i = 0; i < W * H; i++) { const x = i % W, y = (i / W) | 0; if (seen[i] && (x === 0 || y === 0 || x === W - 1 || y === H - 1)) reachEdge.push(i); }
  if (reachEdge.length) out.push({ level: 'warn', msg: `The player can reach the map edge (${reachEdge.length} cells). Surround the playable area with walls.` });
  const en = L.ents.filter(e => e.t === 'enemy').length; if (!en) out.push({ level: 'warn', msg: 'No enemies placed.' });
  return { issues: out, reachable: seen, keysFound: Object.keys(keys) };
}

/* ---------- Sky dome: a big inside-out sphere with a painted gradient ---------- */
function makeSky(key) {
  const s = SKIES[key] || SKIES.night, cv = document.createElement('canvas'); cv.width = 1024; cv.height = 256;
  const c = cv.getContext('2d'), g = c.createLinearGradient(0, 0, 0, 256);
  if (s.city === false) {
    // Bright lab / daylight dome: pale all the way down, no night city.
    g.addColorStop(0, s.top); g.addColorStop(0.42, s.mid); g.addColorStop(0.52, s.hor);
    g.addColorStop(0.72, s.ground || s.hor); g.addColorStop(1, s.ground || s.hor);
    c.fillStyle = g; c.fillRect(0, 0, 1024, 256);
  } else {
  g.addColorStop(0, s.top); g.addColorStop(0.42, s.mid); g.addColorStop(0.5, s.hor); g.addColorStop(0.56, '#050505'); g.addColorStop(1, '#020202');
  c.fillStyle = g; c.fillRect(0, 0, 1024, 256);
  if (s.stars) { const r = seeded(5); for (let i = 0; i < 500; i++) { c.fillStyle = `rgba(255,255,255,${0.15 + r() * 0.6})`; c.fillRect(r() * 1024, r() * 110, 1, 1); } }
  // distant city skyline silhouette with glowing windows
  const r2 = seeded(11); let x = 0;
  while (x < 1024) { const bw = 8 + r2() * 26, bh = 6 + r2() * 30; c.fillStyle = '#07080b'; c.fillRect(x, 128 - bh, bw, bh + 6); for (let k = 0; k < bw * bh / 30; k++) if (r2() < 0.35) { c.fillStyle = r2() < 0.5 ? s.glow : '#ffe2a0'; c.globalAlpha = 0.25 + r2() * 0.5; c.fillRect(x + 1 + r2() * (bw - 3), 128 - bh + 1 + r2() * (bh - 2), 1.5, 1); c.globalAlpha = 1; } x += bw + r2() * 4; }
  const hg = c.createLinearGradient(0, 100, 0, 135); hg.addColorStop(0, 'rgba(0,0,0,0)'); hg.addColorStop(1, s.glow + '33'); c.fillStyle = hg; c.fillRect(0, 100, 1024, 35);
  }
  const tex = new THREE.CanvasTexture(cv); tex.encoding = THREE.sRGBEncoding;
  const m = new THREE.Mesh(new THREE.SphereGeometry(45, 32, 16), new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, fog: false, depthWrite: false }));
  m.renderOrder = -10;
  return m;
}

/* ---------- Build all static level geometry ----------
   Thousands of identical boxes are drawn with InstancedMesh: ONE draw call
   for every wall that shares a texture. That keeps phones fast. */
// 1.4.0: baked-style ambient occlusion + a grime band where every wall meets the floor (and a soft dark lip under the ceiling).
// Opt-in per game (opts.wallAO); walls only (floors and ceilings keep the shared material). One extra multiply per pixel.
let WALL_AO = 0; const aoCache = {};   // 1.5.2: WALL_AO 2 = 'soft' (lighter base shadow, neutral tint: a cleaner, less grimy look)
function aoWallMat(tex, wh) {
  const soft = WALL_AO === 2, base = getMaterial(tex), key = base.uuid + '|' + wh + '|' + WALL_AO;
  if (aoCache[key]) return aoCache[key];
  const m = base.clone(); m.userData = Object.assign({}, base.userData);
  m.onBeforeCompile = sh => {
    sh.vertexShader = 'varying float vAoY;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n  vAoY = transformed.y + ' + (wh / 2).toFixed(3) + ';');
    sh.fragmentShader = 'varying float vAoY;\n' + sh.fragmentShader.replace('#include <tonemapping_fragment>',
      'float aoK = smoothstep(0.0, 0.42, vAoY);\n  gl_FragColor.rgb *= mix(' + (soft ? '0.62' : '0.4') + ', 1.0, aoK) * mix(' + (soft ? 'vec3(0.86, 0.87, 0.9)' : 'vec3(0.74, 0.66, 0.54)') + ', vec3(1.0), smoothstep(0.0, 0.16, vAoY));\n' +
      '  gl_FragColor.rgb *= 1.0 - 0.32 * smoothstep(' + (wh - 0.16).toFixed(3) + ', ' + wh.toFixed(3) + ', vAoY);\n#include <tonemapping_fragment>');
    if (String(tex).indexOf('marble') === 0) {   // 1.5.4: wall AO replaces the material shader, so the marble ceiling is applied here too
      sh.fragmentShader = sh.fragmentShader.replace('#include <dithering_fragment>',
        'gl_FragColor.rgb = min(gl_FragColor.rgb, vec3(0.70));\n#include <dithering_fragment>');
    }
  };
  m.customProgramCacheKey = () => 'wallAO' + wh.toFixed(3) + (soft ? 's' : '') + (String(tex).indexOf('marble') === 0 ? 'M' : '');
  return (aoCache[key] = m);
}
function buildLevelMeshes(L, group) {
  const W = L.w, H = L.h, wh = L.props.wallH, P = L.props;
  const isWallCell = (x, y) => x < 0 || y < 0 || x >= W || y >= H || (L.wall[y * W + x] && !L.kind[y * W + x]);
  const groups = {}; const add = (k, i) => { (groups[k] = groups[k] || []).push(i); };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x;
    if (L.wall[i] && !L.kind[i]) {
      if (isWallCell(x - 1, y) && isWallCell(x + 1, y) && isWallCell(x, y - 1) && isWallCell(x, y + 1)) continue; // hidden: skip
      add('w|' + L.wall[i], i);
    } else {
      const raw = L.floor[i] || P.floorTex, fh = L.fh[i] || 0, ft = raw === 'water' ? 'marble_stained' : raw;
      add((fh > 0.001 ? 'r|' : 'f|') + ft, i);
      const ct = L.ceil[i] || P.ceilTex; if (ct !== 'sky') add('c|' + ct, i);
    }
  }
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), pos = new THREE.Vector3();
  // Box UVs go 0..1 on every face; scale the side UVs by the height so textures aren't stretched.
  const wallGeo = new THREE.BoxGeometry(1, wh, 1); scaleBoxSideUV(wallGeo, wh);
  const floorGeo = new THREE.PlaneGeometry(1, 1); floorGeo.rotateX(-Math.PI / 2);
  const ceilGeo = new THREE.PlaneGeometry(1, 1); ceilGeo.rotateX(Math.PI / 2);
  const riseGeo = new THREE.BoxGeometry(1, 1, 1); riseGeo.translate(0, 0.5, 0);
  Object.keys(groups).forEach(key => {
    const [type, tex] = key.split('|'), cells = groups[key];
    const geo = type === 'w' ? wallGeo : type === 'f' ? floorGeo : type === 'c' ? ceilGeo : riseGeo;
    const mesh = new THREE.InstancedMesh(geo, type === 'w' && WALL_AO ? aoWallMat(tex, wh) : getMaterial(tex), cells.length);
    cells.forEach((i, n) => {
      const x = i % W, y = (i / W) | 0;
      pos.set(x + 0.5, type === 'w' ? wh / 2 : type === 'c' ? wh : 0, y + 0.5); sc.set(1, type === 'r' ? Math.max(0.02, L.fh[i]) : 1, 1);
      m4.compose(pos, q, sc); mesh.setMatrixAt(n, m4);
    });
    mesh.instanceMatrix.needsUpdate = true;
    group.add(mesh);
  });
}
function scaleBoxSideUV(geo, h) {
  const uv = geo.attributes.uv, nrm = geo.attributes.normal;
  for (let i = 0; i < uv.count; i++) if (Math.abs(nrm.getY(i)) < 0.5) uv.setY(i, uv.getY(i) * h);
  uv.needsUpdate = true;
}

/* =====================================================================
   THE GAME.  play(container, project, options) starts a game inside any
   element. Returns a handle with destroy(). Used by the editor's
   Playtest button AND by exported standalone games.
   ===================================================================== */
/* ---------- 1.4.0 post-process stack (opt-in: opts.post) ----------
   The scene renders into an 8-bit sRGB target (ACES tone mapping is still the renderer's), then:
   bright pass -> two quarter-res blur passes (bloom on emissives, muzzle flashes, energy shots) ->
   one composite pass: bloom add, colour grade (tint / lift / gain / saturation / contrast), vignette, light film grain and a
   touch of chromatic aberration at the edges. About 4 cheap passes; off on the Low quality tier. */
function makePost(renderer) {
  const V = new THREE.Vector2(), mk = (w, h) => new THREE.WebGLRenderTarget(w, h, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, format: THREE.RGBAFormat, depthBuffer: false, stencilBuffer: false });
  const main = new THREE.WebGLRenderTarget(1, 1, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, format: THREE.RGBAFormat });
  main.texture.encoding = THREE.sRGBEncoding;
  const A = mk(1, 1), B = mk(1, 1);
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), scene = new THREE.Scene();
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const VS = 'varying vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }';
  const quad = new THREE.Mesh(geo); quad.frustumCulled = false; scene.add(quad);
  const bright = new THREE.ShaderMaterial({ uniforms: { t: { value: null }, th: { value: 0.72 } }, vertexShader: VS, depthTest: false, depthWrite: false,
    fragmentShader: 'uniform sampler2D t; uniform float th; varying vec2 vUv; void main() { vec3 c = texture2D(t, vUv).rgb; float l = max(c.r, max(c.g, c.b)); gl_FragColor = vec4(c * smoothstep(th, th + 0.22, l), 1.0); }' });
  const blur = new THREE.ShaderMaterial({ uniforms: { t: { value: null }, d: { value: new THREE.Vector2() } }, vertexShader: VS, depthTest: false, depthWrite: false,
    fragmentShader: 'uniform sampler2D t; uniform vec2 d; varying vec2 vUv; void main() { vec3 c = texture2D(t, vUv).rgb * 0.227;' +
      ' c += (texture2D(t, vUv + d * 1.385).rgb + texture2D(t, vUv - d * 1.385).rgb) * 0.316; c += (texture2D(t, vUv + d * 3.231).rgb + texture2D(t, vUv - d * 3.231).rgb) * 0.070; gl_FragColor = vec4(c, 1.0); }' });
  const comp = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, vertexShader: VS,
    uniforms: { t: { value: main.texture }, tb: { value: A.texture }, bloom: { value: 0.85 }, tint: { value: new THREE.Vector3(1, 1, 1) }, lift: { value: new THREE.Vector3(0, 0, 0) },
      gain: { value: 1 }, sat: { value: 1 }, con: { value: 1 }, gam: { value: 1 }, hi: { value: 0 }, vig: { value: 0.45 }, grain: { value: 0.035 }, ca: { value: 0.006 }, time: { value: 0 }, res: { value: new THREE.Vector2(1, 1) }, flash: { value: new THREE.Vector3(0, 0, 0) } },
    fragmentShader: `uniform sampler2D t, tb; uniform float bloom, gain, sat, con, vig, grain, ca, time, gam, hi; uniform vec3 tint, lift, flash; uniform vec2 res; varying vec2 vUv;
      void main() {
        vec2 d = vUv - 0.5; float r2 = dot(d, d);
        vec3 c = vec3(texture2D(t, vUv - d * ca * r2 * 4.0).r, texture2D(t, vUv).g, texture2D(t, vUv + d * ca * r2 * 4.0).b);
        c += texture2D(tb, vUv).rgb * bloom;
        float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
        c = mix(vec3(l), c, sat);
        c = (c - 0.5) * con + 0.5;
        c = pow(max(c, 0.0), vec3(gam));                                    // 1.5.0: shadow depth (gam > 1 deepens the darks, whites stay put)
        c = c / (1.0 + hi * max(c - 0.75, 0.0));                             // 1.5.0: highlight roll-off (bright marble keeps its veins)
        c = c * tint * gain + lift * (1.0 - c);
        c *= 1.0 - vig * smoothstep(0.08, 0.5, r2);
        c += flash;
        float n = fract(sin(dot(floor(vUv * res) + fract(time) * 97.0, vec2(12.9898, 78.233))) * 43758.5453);
        c += (n - 0.5) * grain;
        gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
      }` });
  let w = 0, h = 0;
  function pass(mat, target) { quad.material = mat; renderer.setRenderTarget(target); renderer.render(scene, cam); }
  return {
    comp: comp.uniforms,
    setGrade(g) {
      g = g || {}; const U = comp.uniforms, hx = (v, def) => { const c = new THREE.Color(v || def); return new THREE.Vector3(c.r, c.g, c.b); };
      U.tint.value.copy(hx(g.tint, '#ffffff')); U.lift.value.copy(hx(g.lift, '#000000')).multiplyScalar(g.liftK != null ? +g.liftK : 0.04);
      U.gain.value = g.gain != null ? +g.gain : 1; U.sat.value = g.sat != null ? +g.sat : 1; U.con.value = g.con != null ? +g.con : 1.06;
      U.gam.value = g.gam != null ? +g.gam : 1; U.hi.value = g.hi != null ? +g.hi : 0; U.vig.value = g.vig != null ? +g.vig : 0.45; U.bloom.value = g.bloom != null ? +g.bloom : 0.85; bright.uniforms.th.value = g.th != null ? +g.th : 0.72;
      U.grain.value = g.grain != null ? +g.grain : 0.035; U.ca.value = g.ca != null ? +g.ca : 0.006;   // 1.5.2: a host can calm the film grain and edge fringing (Pro's cleaner look)
    },
    begin() {
      renderer.getDrawingBufferSize(V);
      if (V.x !== w || V.y !== h) { w = V.x; h = V.y; main.setSize(w, h); const qw = Math.max(1, w >> 2), qh = Math.max(1, h >> 2); A.setSize(qw, qh); B.setSize(qw, qh); comp.uniforms.res.value.set(w, h); }
      renderer.setRenderTarget(main);
    },
    end(time) {
      bright.uniforms.t.value = main.texture; pass(bright, A);
      for (let k = 0; k < 2; k++) {
        blur.uniforms.t.value = A.texture; blur.uniforms.d.value.set((k + 1) / A.width, 0); pass(blur, B);
        blur.uniforms.t.value = B.texture; blur.uniforms.d.value.set(0, (k + 1) / A.height); pass(blur, A);
      }
      comp.uniforms.time.value = time; pass(comp, null);
    },
    dispose() { [main, A, B].forEach(r => r.dispose()); [bright, blur, comp].forEach(m => m.dispose()); geo.dispose(); }
  };
}

function play(container, project, opts) {
  opts = opts || {};
  injectCss();
  const levels = (project.levels || []).map(normalizeLevel);
  if (!levels.length) levels.push(newLevel());
  const models = project.models || {};
  // Asset pack lives next to the page (assets/...). Exported games get an absolute base URL.
  // file:// pages can't fetch local files, so fall back to the hosted copy of the asset pack.
  const assetBase = opts.assetBase !== undefined ? opts.assetBase : (project.assetBase || (location.protocol === 'file:' ? HOSTED_BASE : ''));
  const usePack = opts.assets !== false && project.useAssetPack !== false && !!THREE.GLTFLoader;
  let POST = null;                                               // 1.4.0 post stack (built on first use)
  WALL_AO = opts.wallAO === 'soft' ? 2 : (opts.wallAO ? 1 : 0); // 1.4.0: wall-base AO + grime for this game's levels (1.5.2: 'soft' = cleaner)
  setTexGrime(opts.grime != null ? +opts.grime : 1);             // 1.5.2: a host can lighten the painted grime on every texture (Pro: cleaner sci-fi)
  const DIFF = { easy: { hp: 0.75, dmg: 0.55, cd: 1.35, speed: 0.9, react: 1.5, flank: 0.15 }, normal: { hp: 1, dmg: 1, cd: 1, speed: 1, react: 1, flank: 0.4 }, hard: { hp: 1.3, dmg: 1.45, cd: 0.72, speed: 1.15, react: 0.6, flank: 0.65 } };
  // 1.3.4: opts.toughness = a host's own difficulty on top of the player's setting (Pro uses it; the editor passes none).
  //   { hp, dmg, cd, speed, react, flank: multipliers (flank adds), perChapter: { hp, dmg, cd, ... } added per chapter index, bossHp: boss HP multiplier instead of hp }
  let curLevel = 0; const _dc = {};
  let FIXI = (opts.lighting && opts.lighting.fixtures) || 1, FIXR = (opts.lighting && opts.lighting.fixtureRange) || 1;   // 1.3.4: room fixtures
  const diff = () => {
    const b = DIFF[S.difficulty] || DIFF.normal, T = opts.toughness; if (!T) return b;
    const key = S.difficulty + '|' + curLevel; if (_dc[key]) return _dc[key];
    const P = T.perChapter || {}, k = curLevel, f = n => (T[n] == null ? 1 : T[n]) + (P[n] || 0) * k;
    const d = { hp: b.hp * f('hp'), dmg: b.dmg * f('dmg'), cd: b.cd * Math.max(0.35, f('cd')), speed: b.speed * f('speed'), react: b.react * Math.max(0.2, f('react')),
      flank: Math.min(0.95, b.flank + (T.flank || 0) + (P.flank || 0) * k), bossHp: b.hp * (T.bossHp == null ? f('hp') : T.bossHp),
      bossDmg: b.dmg * (T.bossDmg == null ? f('dmg') : T.bossDmg) };   // 1.4.0: a boss can skip the per-chapter damage ramp
    return (_dc[key] = d);
  };
  const hpMul = def => (def && def.boss ? (diff().bossHp || diff().hp) : diff().hp);
  // 1.4.0 boss rules (all opt-in through the enemy def, so stock bosses are unchanged):
  //   phases [0.66, 0.33] = three phases by HP; phase 2 unlocks the charge + slam rings, phase 3 the fireball fan and a faster cadence;
  //   each phase change forces a long 'exposed' stagger (phaseStagger s) and can drop pickups (phaseDrop, phaseDropN);
  //   staggerT / staggerCool = how long a reel lasts and the minimum gap between reels; exposedMul = damage taken while reeling.
  const bdm = e => (e && e.def && e.def.boss ? (diff().bossDmg || diff().dmg) : diff().dmg);
  const bossPh = e => { const P = e.def.phases; if (!P) return 0; const f = e.hp / (e.maxHp || e.def.hp); return f > P[0] ? 1 : f > P[1] ? 2 : 3; };
  const phOk = (e, n) => !e.def.phases || bossPh(e) >= n;   // a boss can keep its own HP (Pro: the Minotaur's 4x is in his stats)
  /* ---------- music player: streams tracks from assets/music, synth ambient as fallback ---------- */
  const TP = { audio: null, i: opts.musicShuffle ? Math.max(0, mixNext(MUSIC_TRACKS)) : Math.floor(Math.random() * MUSIC_TRACKS.length), cur: null, failed: false, pick: null };
  function music(on) {
    const want = !!on && !!G && G.L.props.music !== false;
    // a track picked in the music player wins; else the boss track once you've met a boss (1.3.2); else the level's own
    const tr = TP.pick !== null ? TP.pick : (G && G.bossMet && G.L.props.bossTrack) || (G && G.L.props.track) || '';
    const useTracks = want && usePack && tr !== 'synth' && MUSIC_TRACKS.length > 0 && !TP.failed;
    if (!useTracks) { if (TP.audio) TP.audio.pause(); Sound.music(want); return; }
    Sound.music(false);
    if (!TP.audio) {
      TP.audio = new Audio(); TP.audio.preload = 'auto';
      TP.audio.addEventListener('ended', () => nextTrack(1));
      TP.audio.addEventListener('error', () => { TP.failed = true; TP.cur = null; if (state === 'playing') Sound.music(true); });
    }
    const fixed = MUSIC_TRACKS.findIndex(t => t.id === tr);
    if (fixed >= 0 && TP.cur !== MUSIC_TRACKS[fixed].id) loadTrack(fixed); else if (!TP.cur) loadTrack(TP.i);
    TP.audio.volume = clamp(S.volume * S.music, 0, 1); const pr = TP.audio.play(); if (pr && pr.catch) pr.catch(() => {});
  }
  // 1.3.2: fade the current track out (~0.5 s), run then() (which switches track), then fade the new one in (~0.8 s).
  // iOS ignores audio.volume, so there it is simply an instant switch.
  function fadeMusic(then) {
    clearInterval(TP.fadeI);
    const a = TP.audio;
    if (!a || a.paused || TP.failed) { then(); return; }         // nothing playing: just switch
    const v0 = a.volume; let k = 0;
    TP.fadeI = setInterval(() => {
      if (destroyed) { clearInterval(TP.fadeI); return; }
      k += 0.1; a.volume = clamp(v0 * (1 - k), 0, 1);          // 10 steps x 50 ms down
      if (k < 1) return;
      clearInterval(TP.fadeI); then();                           // switch while silent
      const v1 = a.volume; a.volume = 0; let u = 0;
      TP.fadeI = setInterval(() => {
        if (destroyed) { clearInterval(TP.fadeI); return; }
        u += 0.0625; a.volume = clamp(v1 * u, 0, 1);             // 16 steps x 50 ms up
        if (u >= 1) clearInterval(TP.fadeI);
      }, 50);
    }, 50);
  }
  // 1.3.2: the first time you meet a boss (def.bossMusic or def.boss), the level's bossTrack takes over.
  function meetBoss(e) {
    if (!G || G.bossMet || !G.L.props.bossTrack) return;        // once per run, and only on levels that set a bossTrack
    G.bossMet = true;
    const t = MUSIC_TRACKS.find(x => x.id === G.L.props.bossTrack);
    fire('track', { id: G.L.props.bossTrack, title: t ? t.title : G.L.props.bossTrack, artist: t ? t.artist : '', boss: true, sub: e.sub });
    if (!opts.onEvent && t) msg('♪ ' + t.title + (t.artist ? ' — ' + t.artist : ''));   // hosts (Pro) show their own toast
    if (TP.pick === null && state === 'playing') fadeMusic(() => music(true));   // a hand-picked track keeps playing
  }
  function loadTrack(i) { TP.i = (i + MUSIC_TRACKS.length) % MUSIC_TRACKS.length; const t = MUSIC_TRACKS[TP.i]; TP.cur = t.id; MUSIC_MIX.last = t.id; if (t.rare) MUSIC_MIX.since = 0; TP.audio.src = assetBase + t.file; }
  function nextTrack(d) { if (!TP.audio || TP.failed) return; loadTrack(opts.musicShuffle && d > 0 ? mixNext(MUSIC_TRACKS) : TP.i + d);   // 1.3.6: Next / track end = the shuffle; Previous steps back through the list
    TP.pick = TP.pick === 'synth' ? null : TP.pick !== null ? MUSIC_TRACKS[TP.i].id : null; const pr = TP.audio.play(); if (pr && pr.catch) pr.catch(() => {}); }
  function slotSrc(slot) { if (models[slot]) return typeof models[slot] === 'object' ? Object.assign({}, models[slot]) : { src: models[slot] }; const p = usePack && ASSET_PACK[slot]; return p ? Object.assign({}, p, { src: assetBase + p.src }) : null; }
  const isTouch = ('ontouchstart' in window) || navigator.maxTouchPoints > 0;
  const remotes = [];
  const session = { get world() { return G && G.world; }, get scene() { return G && G.scene; }, get assetBase() { return assetBase; }, get destroyed() { return destroyed; }, remotes };
  activeSession = session;

  /* ---------- DOM ---------- */
  const root = el('div', 'dfg-root' + (isTouch ? ' touch' : ''));
  container.appendChild(root);
  let renderer = null;
  if (hasWebGL()) { try { renderer = new THREE.WebGLRenderer({ antialias: Q().aa, powerPreference: 'high-performance' }); } catch (e) { renderer = null; } }
  if (!renderer) {   // no WebGL at all (blocked, very old phone, or GPU blocklisted): explain instead of a blank screen
    root.classList.add('nogl');
    root.innerHTML = `<div class="dfg-menu" style="display:flex"><div class="dfg-panel"><h1>3D NOT AVAILABLE</h1><h2>This browser could not start WebGL</h2><p style="font-size:13px;line-height:1.5;opacity:.85">${opts.gameName ? esc0(opts.gameName) + ' (DMB Tech 1)' : 'RetroEngine'} needs WebGL to draw the 3D game. Try: update your browser, open this page in Chrome, Safari, Firefox or Samsung Internet instead of an in-app browser, turn off battery saver or "lite" mode, and enable hardware acceleration.${opts.gameName ? '' : ' The level editor still works.'}</p>${opts.onQuit ? `<button class="dfg-btn pri" data-a="quit">${esc0(opts.quitLabel || 'Back to editor')}</button>` : ''}</div></div>`;
    const qb = root.querySelector('[data-a="quit"]'); if (qb) qb.addEventListener('click', () => opts.onQuit());
    return { nogl: true, game: null, state: 'nogl', destroy() { root.remove(); } };
  }
  let dynScale = 1, adT = 0, adN = 0;  // live resolution scale for quality 'auto'
  renderer.outputEncoding = THREE.sRGBEncoding;            // correct gamma for colors
  renderer.toneMapping = THREE.ACESFilmicToneMapping;       // film-like contrast, nice highlights
  renderer.toneMappingExposure = 1.0;          // ACES filmic; lights are capped below so nothing clips to white
  renderer.autoClear = false;
  renderer.domElement.className = 'dfg-view';
  root.appendChild(renderer.domElement);
  const hud = el('div', 'dfg-hud', `
    <div class="dfg-tl dfg-glass"><div class="dfg-lvl"></div><div class="dfg-obj"></div></div>
    <div class="dfg-msgs"></div><div class="dfg-boss" hidden><div class="dfg-boss-name">MINOTAUR</div><div class="dfg-boss-track"><i class="dfg-boss-hp"></i></div></div><div class="dfg-cross"></div><div class="dfg-hit"></div>
    <div class="dfg-bottom">
      <div class="dfg-left">
        <div class="dfg-stat dfg-glass"><div class="lab">Health</div><div class="val hp">100</div><div class="dfg-bar"><i class="hpb"></i></div></div>
        <div class="dfg-stat dfg-glass"><div class="lab">Armor</div><div class="val ar">0</div><div class="dfg-bar arm"><i class="arb"></i></div></div>
        <div class="dfg-keys dfg-glass"><b style="color:${KEY_COLORS.red};background:${KEY_COLORS.red}"></b><b style="color:${KEY_COLORS.blue};background:${KEY_COLORS.blue}"></b><b style="color:${KEY_COLORS.yellow};background:${KEY_COLORS.yellow}"></b></div>
      </div>
      <div class="dfg-stat dfg-glass dfg-ammo"><div class="wn"></div><div class="val am">--</div><div class="dfg-wslots"></div></div>
    </div>
    <div class="dfg-vig"></div><div class="dfg-pick"></div><div class="dfg-fps"></div>`);
  root.appendChild(hud);
  const topBtns = el('div', 'dfg-topbtns', `${opts.pack && opts.pack.inventory !== false ? `<div class="dfg-ibtn dfg-packbtn" data-b="pack" title="Pack (I / B)" role="button" aria-label="Open your Pack">${ICON.pack}<i class="dfg-packn"></i></div>` : ''}<div class="dfg-ibtn" data-b="light" title="Flashlight (F)">${ICON.light}</div>${FS.ok() ? `<div class="dfg-ibtn" data-b="fs" title="Full screen">${ICON.fs}</div>` : ''}<div class="dfg-ibtn" data-b="pause" title="Pause (Esc)">${ICON.pause}</div>`);
  root.appendChild(topBtns);
  // 1.3.2: the minimap IS the map button (tap / click it to open the full map, tap again to close). It sits outside the
  // HUD layer (which ignores pointers) and above the touch zones, so the tap reaches it on phones too.
  const miniCv = el('canvas', 'dfg-mini'); miniCv.width = miniCv.height = 132; miniCv.title = 'Map (M)';
  miniCv.setAttribute('role', 'button'); miniCv.setAttribute('aria-label', 'Open the map');
  const bigMap = el('div', 'dfg-big', '<canvas></canvas>'); root.appendChild(bigMap);
  const touch = el('div', 'dfg-touch' + (isTouch ? ' on' : ''), `
    <div class="dfg-zone" data-z="move" style="left:0;width:45%"></div><div class="dfg-zone" data-z="look" style="left:45%;right:0"></div>
    <div class="dfg-joy"><i></i></div>
    <div class="dfg-tb run" data-t="run">RUN</div><div class="dfg-tb fire" data-t="fire">FIRE</div><div class="dfg-tb jump" data-t="jump">JUMP</div><div class="dfg-tb use" data-t="use">USE</div><div class="dfg-tb swap" data-t="swap">SWAP</div><div class="dfg-tb reload" data-t="reload">RLD</div><div class="dfg-tb nade" data-t="nade">NADE</div>`);
  root.appendChild(touch);
  root.appendChild(miniCv);                                    // after the touch layer, so it is on top of it
  miniCv.addEventListener('pointerdown', ev => { ev.preventDefault(); ev.stopPropagation(); });   // never starts a look-drag
  miniCv.addEventListener('click', ev => { ev.stopPropagation(); if (G && state === 'playing') showBigMap(bigMap.style.display !== 'flex'); });
  const menu = el('div', 'dfg-menu'); root.appendChild(menu);
  const $ = s => root.querySelector(s);
  const H_ = { lvl: $('.dfg-lvl'), obj: $('.dfg-obj'), msgs: $('.dfg-msgs'), hit: $('.dfg-hit'), hp: $('.hp'), ar: $('.ar'), hpb: $('.hpb'), arb: $('.arb'), keys: root.querySelectorAll('.dfg-keys b'), wn: $('.wn'), am: $('.am'), ws: $('.dfg-wslots'), vig: $('.dfg-vig'), pick: $('.dfg-pick'), fps: $('.dfg-fps'), mini: $('.dfg-mini'), boss: $('.dfg-boss'), bossHp: $('.dfg-boss-hp'), bossName: $('.dfg-boss-name'), packN: root.querySelector('.dfg-packn') };
  H_.ws.innerHTML = WEAPON_DEFS.map((w, i) => `<span>${i + 1}</span>`).join('');
  if (isTouch) touch.querySelectorAll('.dfg-tb').forEach(b => { b.style.transform = `scale(${S.touchScale})`; });

  /* ---------- 3D scene objects that live for the whole session ---------- */
  const camera = new THREE.PerspectiveCamera(S.fov, 1, 0.03, 90);
  camera.rotation.order = 'YXZ';        // yaw first, then pitch (FPS style, no roll)
  const wScene = new THREE.Scene();      // separate mini-scene for the gun so it never clips into walls
  const wCam = new THREE.PerspectiveCamera(58, 1, 0.02, 5);   // 3.0 rc2: slightly tighter lens and near plane so the cannon arm does not clip
  wScene.add(new THREE.HemisphereLight(0xb8c4d8, 0x2a2622, 0.55));
  const wSun = new THREE.DirectionalLight(0xffffff, 0.6); wSun.position.set(0.5, 1, 0.6); wScene.add(wSun);
  const wMuzzle = new THREE.PointLight(0xffc070, 0, 2); wMuzzle.position.set(0.1, 0, -0.6); wScene.add(wMuzzle);
  const CAN = opts.cannon ? cannonModes(opts.cannon) : null;    // 1.5.0: Pro's single arm cannon with four modes
  const vmI = () => (CAN ? CAN[0].w : G.cur);                  // the one view model every mode uses
  const modeI = () => (CAN ? Math.max(0, CAN.findIndex(m => m.w === G.cur)) : -1);
  const wGlow = new THREE.PointLight(0x4fe8ff, 0, 0.9); wGlow.position.set(0.15, -0.1, -0.5); wScene.add(wGlow);
  const weaponMeshes = WEAPON_DEFS.map((w, i) => { const m = buildWeaponMesh(i); m.visible = false; wScene.add(m); return m; });
  weaponMeshes.forEach((wm, i) => { const spec = slotSrc('weapon_' + i); if (!spec) return;
    loadGlb(spec.src).then(gltf => { if (!gltf || destroyed) return; const gun = buildGunFromGlb(gltf.scene, Object.assign({ len: 0.5 }, spec)); if (!gun) return;
      wm.userData.inner.visible = false; wm.add(gun.obj); wm.userData.flash.position.set(0, gun.muzzleY, gun.muzzleZ); wm.userData.glb = gun.obj;
      if (opts.ringShots && i === 1) {                          // Pro's cannon: the coils glow when it fires
        gun.obj.traverse(o => { if (o.isMesh && o.material) { const mats = Array.isArray(o.material) ? o.material : [o.material]; mats.forEach(m => { m.side = THREE.DoubleSide; }); if (o.geometry && o.geometry.computeVertexNormals) o.geometry.computeVertexNormals(); } });
        const mats = []; gun.obj.traverse(o => { if (o.isMesh && o.material && o.material.emissive) mats.push(o.material); }); wm.userData.glowMats = mats;
        const fl = wm.userData.flash; fl.geometry = new THREE.TorusGeometry(0.05, 0.012, 6, 16);  // muzzle flash becomes a ring too
      } }); });
  // Ejected shell casings: a small pool of meshes animated in camera space (cheap, never clip walls).
  const shellGeo = new THREE.CylinderGeometry(0.006, 0.006, 0.022, 6), brass = new THREE.MeshStandardMaterial({ color: 0xc89a3c, metalness: 0.9, roughness: 0.3 }), redShell = new THREE.MeshStandardMaterial({ color: 0x8a1d14, metalness: 0.2, roughness: 0.6 });
  const shells = []; for (let i = 0; i < 14; i++) { const m = new THREE.Mesh(shellGeo, brass); m.visible = false; wScene.add(m); shells.push({ m, v: new THREE.Vector3(), life: 0 }); }
  let shellI = 0;
  // 1.3.2: which hand holds the current weapon. opts.offHand = the main-hand slot (Pro: 1, his right-arm cannon); any other
  // weapon is drawn mirrored on the left. Without opts.offHand everything stays right-handed (editor games are unchanged).
  const handSide = () => (CAN ? 1 : opts.offHand != null && G && G.cur !== opts.offHand ? -1 : 1);
  function ejectShell(big) { const sh = shells[shellI++ % shells.length]; sh.m.material = big ? redShell : brass; sh.m.scale.setScalar(big ? 1.6 : 1);
    const sd = handSide(); sh.m.position.set(0.17 * sd, -0.1, -0.42); sh.v.set(rand(0.5, 0.9) * sd, rand(0.7, 1.1), rand(0.05, 0.25));   // 1.3.2: ejects to the gun's side
    sh.life = 0.7; sh.m.visible = true; sh.m.rotation.set(rand(0, 3), rand(0, 3), rand(0, 3)); }
  function updateShells(dt) { shells.forEach(sh => { if (sh.life <= 0) return; sh.life -= dt; sh.v.y -= 3.2 * dt; sh.m.position.addScaledVector(sh.v, dt); sh.m.rotation.x += dt * 14; sh.m.rotation.z += dt * 9; if (sh.life <= 0) sh.m.visible = false; }); }

  let G = null;        // current level's game state (rebuilt on every level load)
  let state = 'menu';  // 'menu' | 'playing' | 'paused' | 'dead' | 'won'
  let raf = 0, last = performance.now(), fpsAcc = 0, fpsN = 0, destroyed = false;
  const carry = { hp: 100, armor: 0, ammo: { bullets: 50, shells: 0, cells: 0, rockets: 0 }, owned: [true, true, false, false, false, false, false], cur: 1, nades: GRENADE.start };
  const input = { keys: {}, mdx: 0, mdy: 0, fire: false, joyX: 0, joyY: 0, run: false, autoRun: false, dragLook: false, touchAim: false };
  let lookTouch = null, moveTouch = null, fireTouch = null;

  /* ---------- level loading ---------- */
  function loadLevel(index, keepInventory) {
    curLevel = index | 0;                                         // 1.3.4: toughness ramps per chapter
    if (opts.perLevel) {                                          // 1.4.0: a host's per-level lighting + colour grade, also when "Next level" keeps the same run
      const o = opts.perLevel(curLevel) || {};
      if (o.lighting !== undefined) { opts.lighting = o.lighting; FIXI = (opts.lighting && opts.lighting.fixtures) || 1; FIXR = (opts.lighting && opts.lighting.fixtureRange) || 1; }
      if (o.grade !== undefined && opts.post) { opts.post.grade = o.grade; if (POST) POST.setGrade(o.grade); }
    }
    if (G) disposeLevel();
    const L = levels[clamp(index, 0, levels.length - 1)], W = L.w, Hh = L.h, P = L.props;
    const scene = new THREE.Scene();
    const LXo = opts.lighting || {}, fogC = new THREE.Color(P.fogColor);   // 1.3.4: lighting.fog thins the fog (see further), fogLift lifts its colour a touch
    if (LXo.fogLift) fogC.lerp(new THREE.Color(P.ambient || '#808080'), Math.min(0.6, +LXo.fogLift));
    if (LXo.fogTint) fogC.lerp(new THREE.Color(LXo.fogTint), Math.min(1, LXo.fogTintK != null ? +LXo.fogTintK : 0.6));   // 1.4.0: per-chapter fog colour
    scene.fog = new THREE.FogExp2(fogC, P.fog * (LXo.fog != null ? +LXo.fog : 1));
    scene.background = fogC.clone();
    const world = new THREE.Group(); scene.add(world);
    buildLevelMeshes(L, world);
    const skyKey = LXo.sky && SKIES[LXo.sky] ? LXo.sky : P.sky;   // 1.5.0: a host can swap the sky dome (Pro's shrine: blood overcast)
    const sky = makeSky(skyKey); scene.add(sky);
    // Lights: soft "ambient" sky/ground light + a pool of point lights moved to the lights nearest you.
    setAoLevel(L);
    const amb = new THREE.Color(LXo.ambientColor || P.ambient).convertSRGBToLinear();   // editor colors are sRGB; lights work in linear
    const preset = LXo.preset || P.lightPreset || '';
    // 1.5.3: lab fill used to stay on whenever the .retro sky was "lab", even after a host swapped the sky.
    // The Marble Shrine map is a lab preset, so phones (no post stack) still blew the marble out to white.
    const lab = LXo.lab != null ? !!LXo.lab : ((preset === 'lab') || skyKey === 'lab');
    const LX = opts.lighting || {}, lx = (k, d) => (LX[k] == null ? d : +LX[k]);   // 1.3.4: a host's brighter lighting (Pro); none = as before
    const hemiGround = LXo.ground != null ? +LXo.ground : Math.min(1, (P.hemiGround != null ? +P.hemiGround : (lab ? 0.78 : preset === 'clean' ? 0.42 : 0.3)) + lx('bounce', 0));   // ground colour = the bounce off floors and walls
    const hemiCap = lab ? 2.2 : preset === 'clean' ? 1.25 : 1.2;
    const hemiI = (P.hemiI != null ? +P.hemiI : Math.min(P.ambientI, hemiCap) * (lab ? 1.85 : 1.75)) * lx('ambient', 1);
    const hemi = new THREE.HemisphereLight(amb, amb.clone().multiplyScalar(hemiGround), hemiI); scene.add(hemi);
    const moonI = (P.sunI != null ? +P.sunI : (lab ? 0.95 : preset === 'clean' ? 0.28 : 0.25)) * lx('sun', 1);
    const moon = new THREE.DirectionalLight(new THREE.Color(LXo.sunColor || (SKIES[skyKey] ? SKIES[skyKey].glow : '#ffffff')), moonI);
    moon.position.set(lab ? 0.15 : -0.4, lab ? 1.2 : 1, lab ? -0.55 : 0.3); if (Array.isArray(LXo.sunDir)) moon.position.set(+LXo.sunDir[0], +LXo.sunDir[1], +LXo.sunDir[2]); scene.add(moon);   // 1.5.0: lighting.sunDir = a raking key light
    const pool = []; for (let i = 0; i < Q().lights; i++) { const pl = new THREE.PointLight(0xffffff, 0, 6, 2); scene.add(pl); pool.push(pl); }
    const bodyCol = preset === 'emergency' ? 0xff4030 : (lab ? 0xf4f6fa : (preset === 'clean' ? 0xd0d8e4 : 0xc8d4ff));
    const bodyI = (lab ? 0.55 : (preset === 'clean' ? 0.28 : (preset === 'emergency' ? 0.4 : 0.22))) * lx('body', 1);
    const bodyLight = new THREE.PointLight(bodyCol, bodyI, (lab ? 8 : (preset === 'clean' ? 5 : 3)) * lx('bodyRange', 1), 2); scene.add(bodyLight);     // keeps your surroundings readable
    renderer.toneMappingExposure = (P.exposure != null ? +P.exposure : 1.0) * lx('exposure', 1);
    // 1.5.3: Low / Auto-shed quality has no highlight roll-off, so a host can pull exposure down a notch (Pro's shrine).
    if (LXo.lowExposure != null && (Q() === QUALITY.low || postShed)) renderer.toneMappingExposure *= +LXo.lowExposure;
    // 1.5.4: any marble level gets a hard exposure + light cap on EVERY quality tier, including phone Auto with no post stack.
    const marbleHere = (() => { const hit = t => t && String(t).indexOf('marble') === 0; if (hit(P.floorTex) || hit(P.ceilTex)) return true; for (let i = 0; i < W * Hh; i++) if (hit(L.wall[i]) || hit(L.floor[i]) || hit(L.ceil[i])) return true; return false; })();
    const marbleLevel = marbleHere || !!LXo.marbleCap;
    if (marbleLevel) {
      renderer.toneMapping = THREE.ACESFilmicToneMapping;   // 1.5.4: keep ACES even if a phone path dropped post
      FIXI = Math.min(FIXI, LXo.marbleFixtures != null ? +LXo.marbleFixtures : 0.72);
      hemi.intensity = Math.min(hemi.intensity, LXo.marbleAmbient != null ? +LXo.marbleAmbient : 0.55);
      moon.intensity = Math.min(moon.intensity, LXo.marbleSun != null ? +LXo.marbleSun : 0.42);
      bodyLight.intensity = Math.min(bodyLight.intensity, 0.28);
    }
    if (LX.glow != null) world.traverse(o => { const ms = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : []; ms.forEach(mm => {   // glowing accents (panels, strips, signs) burn brighter
      if (!mm || !mm.emissive || !(mm.emissiveIntensity > 0)) return; if (mm.userData.ei0 == null) mm.userData.ei0 = mm.emissiveIntensity; mm.emissiveIntensity = mm.userData.ei0 * +LX.glow; }); });
    const muzzle = new THREE.PointLight(0xffb060, 0, 2.4, 2); scene.add(muzzle);
    const fxLight = new THREE.PointLight(0xff8a30, 0, 7, 2); scene.add(fxLight);
    const flash = new THREE.SpotLight(0xfff1d6, 0, 14, 0.42, 0.45, 1.4); scene.add(flash); scene.add(flash.target);
    // 1.6.1 travelling light: NO extra light. The explosion light (fxLight) is idle most of the time, so while it is
    // idle it follows the nearest glowing shot, or the nearest thruster (every extra light costs every pixel on a phone).
    const g = {
      L, index, W, H: Hh, scene, world, sky, pool, bodyLight, muzzle, fxLight, flash, flashOn: false,
      px: L.spawn.x, py: L.spawn.y, pz: L.fh[Math.floor(L.spawn.y) * W + Math.floor(L.spawn.x)] || 0, vz: 0, onGround: true,
      yaw: L.spawn.r || 0, pitch: 0, vx: 0, vy: 0, bob: 0, stepT: 0,
      hp: 100, armor: 0, ammo: { bullets: 50, shells: 0, cells: 0, rockets: 0 }, owned: [true, true, false, false, false, false, false], cur: 1, nades: GRENADE.start, nadeCd: 0, grenades: [], shake: 0, scorches: [], puffs: null, fxBooms: [], signs: [], cd: 0, switchT: 0, recoil: 0, mag: MAG_SIZE.slice(), reloadT: 0, reloadMax: 1,
      keys: {}, doors: new Map(), enemies: [], pickups: [], props: [], lights: [], exits: [], projectiles: [], particles: null, fireballs: [], fbPool: [],
      kills: 0, totalEnemies: 0, secrets: 0, totalSecrets: 0, items: 0, totalItems: 0, time: 0, flow: null, flowCell: -1, flowT: 0, combat: opts.multiplayer ? false : true,
      dmgFlash: 0, pickFlash: 0, hitT: 0, msgs: [], scriptH: {}, lightT: 0, noise: null,
      playerModel: S.playerModel || 'george',
      points: 0, pack: { med: 0, cell: 0, ammo: 0 }, graceT: 0, lastHurt: -99, regenOn: false, rebuildT: 0, rebuildTo: 0   // 1.3.3 survival layer
    };
    G = g;
    if (marbleLevel) { G.marbleHere = true; refreshMarbleExposure(); }   // 1.5.4: cap after G exists so Auto can re-apply it when the post stack sheds
    if (opts.spawnPoint && isFinite(opts.spawnPoint.x) && isFinite(opts.spawnPoint.y)) {
      const s = opts.spawnPoint;
      g.px = +s.x; g.py = +s.y; g.yaw = +s.r || 0;
      g.pz = (L.fh && L.fh[(Math.floor(s.y) * W) + Math.floor(s.x)]) || 0;
      g.vx = 0; g.vy = 0; g.vz = 0; g.onGround = true;
    } else if (opts.spawnIndex != null) {
      const pads = (L.spawns && L.spawns.length) ? L.spawns : (L.spawn ? [L.spawn] : []);
      if (pads.length) {
        const s = pads[((opts.spawnIndex % pads.length) + pads.length) % pads.length];
        if (s) {
          g.px = s.x; g.py = s.y; g.yaw = s.r || 0;
          g.pz = (L.fh && L.fh[(Math.floor(s.y) * W) + Math.floor(s.x)]) || 0;
          g.vx = 0; g.vy = 0; g.vz = 0; g.onGround = true;
        }
      }
    }
    if (keepInventory && carry.mag) g.mag = carry.mag.slice();
    if (keepInventory && carry.pack) { g.pack = Object.assign({}, carry.pack); g.points = carry.points || 0; }   // 1.3.3: points and the Pack carry into the next chapter
    if (keepInventory) { g.nades = carry.nades == null ? GRENADE.start : carry.nades; g.hp = carry.hp; g.armor = carry.armor; g.ammo = Object.assign({}, carry.ammo); g.owned = carry.owned.slice(); g.cur = carry.cur; }
    if (CAN) {                                                     // 1.5.0: only the cannon's modes are owned (no wrench, no other guns)
      g.owned = WEAPON_DEFS.map((w, i) => CAN.some(m => m.w === i)); if (!CAN.some(m => m.w === g.cur)) g.cur = CAN[0].w;
      if (!keepInventory) Object.assign(g.ammo, (opts.cannon && opts.cannon.start) || { bullets: 150, rockets: 4, cells: 20 });
      g.heat = 0; g.overT = 0; g.heatT = 9; g.empT = 0;
    }
    // Doors: separate meshes so they can slide up into the ceiling.
    for (let i = 0; i < W * Hh; i++) {
      const k = L.kind[i]; if (!k) continue;
      const x = i % W, y = (i / W) | 0;
      const horiz = cellIsSolidStatic(L, x - 1, y) || cellIsSolidStatic(L, x + 1, y);  // walls left/right => door spans X
      const tex = k === 'door' ? (L.wall[i] && TEX_DEFS[L.wall[i]] && TEX_DEFS[L.wall[i]].door ? L.wall[i] : 'door') : 'door_' + k;
      const geo = new THREE.BoxGeometry(horiz ? 1 : 0.2, P.wallH, horiz ? 0.2 : 1); scaleBoxSideUV(geo, P.wallH);
      const mesh = new THREE.Mesh(geo, getMaterial(tex)); mesh.position.set(x + 0.5, P.wallH / 2, y + 0.5); world.add(mesh);
      g.doors.set(i, { i, x, y, key: k === 'door' ? '' : k, open: 0, target: 0, timer: 0, mesh });
    }
    // Entities
    L.ents.forEach(e => {
      const fh = L.fh[Math.floor(e.y) * W + Math.floor(e.x)] || 0;
      if (e.t === 'enemy') {
        if (opts.skipEnemies && e.s !== 'minotaur') return;  // MP omits minions; the shrine boss still spawns (host-driven)
        const def = ENEMY_DEFS[e.s] || ENEMY_DEFS.grunt, mesh = buildEnemyMesh(e.s);
        if (opts.lively) mesh.rotation.order = 'YXZ';               // 1.3.3: yaw first, so banking / pitch happen in the body's own frame
        mesh.position.set(e.x, fh + (def.hover || 0) + liftOf(def), e.y); world.add(mesh);
        const seated = def.boss === true;
        const en = { sub: e.s in ENEMY_DEFS ? e.s : 'grunt', def, x: e.x, y: e.y, z: fh, hp: def.hp * hpMul(def), state: seated ? 'seated' : 'idle', t: 0, cd: rand(0.5, 1.5), ang: e.r || 0, mesh, moving: false, deadT: 0, flashT: 0, strafe: Math.random() < 0.5 ? 1 : -1, strafeT: rand(0.8, 2), flank: def.speed > 0 && e.s !== 'titan' && e.s !== 'minotaur' && Math.random() < diff().flank ? (Math.random() < 0.5 ? 1 : -1) : 0, coverT: 0, hurtT: 0, warpCd: 2, fade: 1, maxHp: def.hp * hpMul(def) };
        g.enemies.push(en); attachModel(mesh, 'enemy_' + en.sub, def.h, !!def.hover);
        // 1.6.2: an enemy placed on a raised floor under a low ceiling is shrunk to fit (never below 70%), so heads don't poke through.
        const mh = ((ASSET_PACK['enemy_' + en.sub] && ASSET_PACK['enemy_' + en.sub].h) || def.h) * (def.hover ? 0.5 : 1);   // model height above the mesh origin (hover models are centred)
        const room = P.wallH - 0.06 - fh - (def.hover || 0) - liftOf(def);                          // clear height above its feet, with a small gap
        if ((L.ceil[Math.floor(e.y) * W + Math.floor(e.x)] || P.ceilTex) !== 'sky' && mh > room) mesh.scale.setScalar(Math.max(0.7, room / mh));
        en.shadow = contactShadow(def); en.shadow.position.set(e.x, fh + 0.012, e.y); world.add(en.shadow);   // 1.6.1 contact shadow
      } else if (e.t === 'pickup') {
        const sub = CAN && CANNON_PICK[e.s] ? CANNON_PICK[e.s] : e.s;   // 1.5.0: guns in the map become cannon ammo
        const mesh = buildPickupMesh(sub); mesh.position.set(e.x, fh, e.y); world.add(mesh);
        g.pickups.push({ sub, x: e.x, y: e.y, z: fh, mesh, taken: false });
        if (e.s === 'chip') g.totalSecrets++; else g.totalItems++;
      } else if (e.t === 'prop') {
        const def = PROP_DEFS[e.s] || PROP_DEFS.crate, mesh = buildPropMesh(e.s); mesh.position.set(e.x, fh, e.y); mesh.rotation.y = e.r || 0; world.add(mesh);
        g.props.push({ sub: e.s, x: e.x, y: e.y, z: fh, r: def.solid, hp: def.hp || 0, mesh, dead: false });
        attachModel(mesh, 'prop_' + e.s, mesh ? new THREE.Box3().setFromObject(mesh).getSize(new THREE.Vector3()).y : 0.6, false);
      } else if (e.t === 'light') {
        const ci = Math.floor(e.y) * W + Math.floor(e.x), sky = (L.ceil[ci] || P.ceilTex) === 'sky';
        const h = e.h !== undefined ? +e.h : (sky ? 1.2 : P.wallH - 0.06);
        const fx = buildLightFixture(new THREE.Color(e.color || '#ffd9a0'), !sky && e.h === undefined); fx.position.set(e.x, fh + h, e.y); world.add(fx);
        g.lights.push({ x: e.x, y: e.y, z: fh + h - 0.1, color: new THREE.Color(e.color || '#ffd9a0').convertSRGBToLinear(), radius: +e.radius || 6, intensity: e.intensity !== undefined ? +e.intensity : 1.4, flicker: !!e.flicker, seed: Math.random() * 100 });
      } else if (e.t === 'exit') {
        const mesh = buildExitMesh(); mesh.position.set(e.x, fh, e.y); world.add(mesh); g.exits.push({ x: e.x, y: e.y, mesh });
      }
    });
    g.totalEnemies = g.enemies.length;
    stageSafeSpawn(g, L);                                        // 1.3.3: nobody can see (or shoot) you at the start
    // Particle system: one Points object, re-used for sparks / smoke / explosions.
    const NP = 500, pgeo = new THREE.BufferGeometry();
    pgeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(NP * 6), 3));   // 1.5.0: two vertices per spark (head + tail)
    pgeo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(NP * 6), 3));
    const pts = new THREE.LineSegments(pgeo, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));   /* 1.5.0: thin fading streaks, never flat squares */
    pts.frustumCulled = false; scene.add(pts);
    g.particles = { pts, list: [], N: NP };
    g.puffs = makePuffs(scene);
    if (P.signs !== false) g.signs = placeSigns(L, world);
    g.water = placeWater(L, world);
    g.occultFloor = placeOccultFloor(L, world);
    g.shrineOrn = placeShrineOrnament(L, world);
    if (g.shrineOrn && g.shrineOrn.columns) {
      g.shrineOrn.columns.forEach(c => g.props.push({ sub: 'marble_column', x: c.x, y: c.y, z: c.z, r: c.r, hp: 0, mesh: null, dead: false }));
    }
    buildMinimapBase();
    runScript();
    fire('start');
    if (g.graceT > 0) { const d = { t: g.graceT, moved: g.safeMoved, stuck: g.safeStuck }; fire('ready', d); }
    H_.lvl.textContent = L.name;
    music(state === 'playing');
  }
  function disposeLevel() {
    renderer.toneMappingExposure = 1.0;
    remotes.slice().forEach(r => { try { r.dispose(); } catch (e) {} });
    G.scene.traverse(o => { if (o.geometry) o.geometry.dispose(); });
    G.projectiles.forEach(p => p.mesh && G.scene.remove(p.mesh));
    // per-level FX materials (shared FX geometry/materials live for the whole session)
    if (G.puffs) { G.puffs.smoke.pts.material.dispose(); G.puffs.fire.pts.material.dispose(); }
    if (G.water) { G.water.mat.dispose(); G.water.geo.dispose(); }
    if (G.shrineOrn) {
      (G.shrineOrn.mats || []).forEach(m => m && m.dispose && m.dispose());
      (G.shrineOrn.geos || []).forEach(g => g && g.dispose && g.dispose());
      if (G.shrineOrn.tex && G.shrineOrn.tex.dispose) G.shrineOrn.tex.dispose();
    }
    (G.fbPool || []).forEach(f => f.mesh.material.dispose());
    G.enemies.forEach(e => { if (e.shadow) e.shadow.material.dispose(); });
    (G.gunFx || []).forEach(m => m.dispose()); (G.tracers || []).forEach(t => t.mesh.material.dispose());   // 1.3.2 muzzle sprites + tracers
    (G.beams || []).forEach(b => [b.core, b.glow, b.halo].concat(b.forks ? b.forks.flatMap(f => [f.core, f.glow]) : []).forEach(m => { if (m) { m.geometry.dispose(); m.material.dispose(); } }));   // 1.3.2 beams + 1.3.3 bolt forks/halo
    (G.arcs || []).forEach(a => { a.mesh.geometry.dispose(); a.mesh.material.dispose(); });   // 1.3.3 crackle arcs
    (G.waves || []).forEach(w => w.mesh.material.dispose());     // 1.3.2 shockwaves still on the floor   // 1.6.1 contact-shadow materials (geometry + texture are shared)
    G.scene.traverse(o => { if (o.userData && o.userData.sign) { o.material.dispose(); o.children.forEach(c => c.material && c.material.dispose()); } });
    G = null;
  }
  // Swap a procedural model for a custom GLB if the project assigns one to this slot.
  function attachModel(holder, slot, height, centered) {
    const spec = slotSrc(slot); if (!spec) return;
    loadGlb(spec.src).then(gltf => {
      if (!gltf || destroyed) return;
      const m = normalizeModel(gltf.scene, spec.h || height || 1, centered, spec); if (!m) return;
      const mats = grittify(m, spec.tint || 1, 0.3);
      // Enemies: cool fresnel rim + soft top key light + a fake overhead glint so metal plates catch light.
      const rimC = spec.rim ? new THREE.Color(spec.rim).getHex() : 0x9fc4ff, rimK = spec.rimK != null ? spec.rimK : 0.42;   // 1.3.5: a boss can carry a warm rim
      if (/^enemy_/.test(slot)) mats.forEach(mm => { if (mm.isMeshStandardMaterial || mm.isMeshPhysicalMaterial) {
        addRim(mm, rimC, rimK, spec.crisp ? { key: 0.05, spec: 0.12 } : { key: 0.22, spec: 0.32 * Math.min(1, 0.4 + mm.metalness) });   // shinier = more glint (1.3.5: a crisp boss keeps his blacks)
      } });
      if (spec.crisp) mats.forEach(mm => { mm.fog = false; mm.needsUpdate = true; });   // 1.3.5: no haze on him: dark armour stays dark down a long bright hall
      if (slot === 'enemy_ddrone' || slot === 'enemy_drone') applyMetalMaps(m, assetBase);  // 1.3.7: scratched-steel PBR on the round bots
      if (slot === 'enemy_grunt' && ENEMY_DEFS.grunt && (ENEMY_DEFS.grunt.proj === 'zap' || ENEMY_DEFS.grunt.energy)) applyEnergyLook(m, holder);
      if (holder.userData.proc) holder.userData.proc.visible = false; else holder.children.forEach(c => { c.visible = false; });
      holder.add(m); holder.userData.glb = m; holder.userData.glbMats = mats;
      holder.userData.glbH = spec.h || height || 1;               // 1.3.2: model height, so gunAnim's muzzle point scales with it
      // 1.3.0: a node named "jet_anchor" in the GLB gets a glowing propulsion flame pointing down (cheap: 2 additive meshes).
      m.updateMatrixWorld(true); const jets = [];
      m.traverse(o => { if (o.name === 'jet_anchor') jets.push(addJet(o, spec.jetColor || 0xff5a2a)); });
      if (jets.length) holder.userData.jets = jets;
      if (gltf.animations && gltf.animations.length) {
        const mixer = new THREE.AnimationMixer(m.children[0]), acts = {};
        Object.keys(ENEMY_CLIPS).forEach(k => { const c = findClip(gltf.animations, ENEMY_CLIPS[k]); if (c) acts[k] = mixer.clipAction(c); });
        if (!acts.idle && !acts.move) acts.move = mixer.clipAction(gltf.animations.find(a => /walk|run|move/i.test(a.name)) || gltf.animations[0]);
        ['shoot', 'hit', 'death', 'roar'].forEach(k => { if (acts[k]) { acts[k].setLoop(THREE.LoopOnce, 1); acts[k].clampWhenFinished = true; } });
        holder.userData.mixer = mixer; holder.userData.acts = acts; holder.userData.anim = '';
        holder.userData.skinned = !!skinnedOf(m);                 // 1.3.5: a real skeleton: the procedural body sway steps back
        playAnim(holder, acts.idle ? 'idle' : 'move');
        const a0 = acts[holder.userData.anim]; if (a0 && holder.userData.skinned) a0.time = Math.random() * a0.getClip().duration;   // nobody breathes in step
      }
    });
  }
  // Cross-fade to a named animation (idle / move / shoot / hit / death) if the model has it.
  function playAnim(holder, name) { playHolderAnim(holder, name); }

  /* ---------- level scripting: tiny event API for custom logic ---------- */
  function runScript() {
    const src = G.L.props.script; G.scriptH = {};
    if (!src || !src.trim()) return;
    const api = {
      on: (ev, fn) => { (G.scriptH[ev] = G.scriptH[ev] || []).push(fn); },
      message: (t) => msg(String(t)),
      get player() { return { x: G.px, y: G.py, hp: G.hp, armor: G.armor, keys: Object.keys(G.keys) }; },
      heal: n => { G.hp = clamp(G.hp + (+n || 0), 0, 200); },
      giveArmor: n => { G.armor = clamp(G.armor + (+n || 0), 0, 200); },
      giveAmmo: (type, n) => { if (type in G.ammo) G.ammo[type] = Math.min(AMMO_MAX[type], G.ammo[type] + (+n || 0)); },
      openDoor: (x, y) => { const d = G.doors.get((y | 0) * G.W + (x | 0)); if (d) openDoor(d, true); },
      enemiesLeft: () => G.enemies.filter(e => e.state !== 'dead').length,
      kills: () => G.kills, time: () => G.time,
      win: () => levelComplete(), sound: n => Sound.play(n)
    };
    G.scriptApi = api;
    try { new Function('api', src)(api); } catch (e) { msg('Script error: ' + e.message); console.warn('DMB Tech 1 script error', e); }
  }
  function fire(ev, arg) { const hs = G && G.scriptH[ev]; if (hs) hs.forEach(f => { try { f(arg); } catch (e) { msg('Script error: ' + e.message); } }); if (opts.onEvent) { try { opts.onEvent(ev, arg); } catch (e) {} } }

  function msg(t) { const d = el('div'); d.textContent = t; H_.msgs.appendChild(d);
    const later = () => { if (destroyed) return; if (state === 'playing') setTimeout(() => d.remove(), 3000); else setTimeout(later, 250); }; later();   // messages wait until the menu is gone
    while (H_.msgs.children.length > 4) H_.msgs.firstChild.remove(); }

  /* =====================================================================
     COLLISION & GRID QUERIES (2D: x/y on the map, z = height)
     ===================================================================== */
  function solid(cx, cy) {
    if (cx < 0 || cy < 0 || cx >= G.W || cy >= G.H) return true;
    const i = cy * G.W + cx;
    if (!G.L.wall[i] && !G.L.kind[i]) return false;
    const d = G.doors.get(i); if (d) return d.open < 0.75;
    return true;
  }
  const fhAt = (cx, cy) => (cx < 0 || cy < 0 || cx >= G.W || cy >= G.H) ? 0 : (G.L.fh[cy * G.W + cx] || 0);
  // Is a circle of radius r at (x,y) with feet at z blocked by walls, high ledges or solid props?
  function blocked(x, y, z, r, ignoreHeight, self) {
    for (let cy = Math.floor(y - r); cy <= Math.floor(y + r); cy++) for (let cx = Math.floor(x - r); cx <= Math.floor(x + r); cx++) {
      if (solid(cx, cy)) return true;
      if (!ignoreHeight && fhAt(cx, cy) - z > STEP_H) return true;
    }
    for (const p of G.props) if (!p.dead && p.r > 0 && Math.abs(p.x - x) < p.r + r && Math.abs(p.y - y) < p.r + r) { if (!ignoreHeight || z < p.z + 0.6) return true; }
    if (self !== G) { const dx = G.px - x, dy = G.py - y; if (dx * dx + dy * dy < (r + PLAYER_R) * (r + PLAYER_R)) return true; }
    return false;
  }
  function groundAt(x, y, r) {
    let g = 0;
    for (let cy = Math.floor(y - r); cy <= Math.floor(y + r); cy++) for (let cx = Math.floor(x - r); cx <= Math.floor(x + r); cx++) if (!solid(cx, cy)) g = Math.max(g, fhAt(cx, cy));
    return g;
  }
  // Walk along a ray through the grid until we hit a solid cell (DDA algorithm). Returns the distance.
  function rayDist(ox, oy, dx, dy, max) {
    let mx = Math.floor(ox), my = Math.floor(oy);
    const ddx = Math.abs(1 / (dx || 1e-9)), ddy = Math.abs(1 / (dy || 1e-9)), sx = dx < 0 ? -1 : 1, sy = dy < 0 ? -1 : 1;
    let tx = (dx < 0 ? ox - mx : mx + 1 - ox) * ddx, ty = (dy < 0 ? oy - my : my + 1 - oy) * ddy, t = 0;
    while (t < max) {
      if (tx < ty) { t = tx; tx += ddx; mx += sx; } else { t = ty; ty += ddy; my += sy; }
      if (solid(mx, my)) return t;
    }
    return max;
  }
  function los(x1, y1, x2, y2) { const dx = x2 - x1, dy = y2 - y1, d = Math.hypot(dx, dy); if (d < 0.01) return true; return rayDist(x1, y1, dx / d, dy / d, d) >= d - 0.05; }

  /* ---------- doors ---------- */
  function openDoor(d, force) {
    if (d.key && !G.keys[d.key] && !force) { if (d.msgT === undefined || G.time - d.msgT > 1.2) { msg(`You need the ${d.key.toUpperCase()} keycard`); Sound.play('locked'); d.msgT = G.time; } return false; }
    if (d.target < 1) { d.target = 1; Sound.play('door', distVol(d.x + 0.5, d.y + 0.5)); fire('door', { x: d.x, y: d.y }); if (d.key) d.key = ''; }
    d.timer = 4;
    return true;
  }
  function updateDoors(dt) {
    G.doors.forEach(d => {
      if (d.target > 0) { d.timer -= dt; const occupied = (Math.floor(G.px) === d.x && Math.floor(G.py) === d.y) || G.enemies.some(e => e.state !== 'dead' && Math.floor(e.x) === d.x && Math.floor(e.y) === d.y); if (d.timer <= 0 && !occupied) { d.target = 0; Sound.play('door', distVol(d.x + 0.5, d.y + 0.5) * 0.7); } }
      d.open = clamp(d.open + (d.target ? 1 : -1) * dt * 1.6, 0, 1);
      d.mesh.position.y = G.L.props.wallH / 2 + d.open * G.L.props.wallH * 0.96;
    });
  }
  const distVol = (x, y) => clamp(1 - Math.hypot(x - G.px, y - G.py) / 16, 0, 1);

  /* =====================================================================
     PLAYER
     ===================================================================== */
  function updatePlayer(dt) {
    const k = input.keys;
    // Look: mouse / touch deltas are accumulated between frames
    const sens = 0.0022 * S.sens; // default S.sens is 1.25 so turning is quicker than the old 1.0 default
    G.yaw += input.mdx * sens; G.pitch = clamp(G.pitch - input.mdy * sens * (S.invertY ? -1 : 1), -1.35, 1.35);
    input.mdx = input.mdy = 0;
    if (opts.lookAdd) { try { const add = opts.lookAdd(dt); if (add && Number.isFinite(add.yaw) && Number.isFinite(add.pitch)) { G.yaw += add.yaw; G.pitch = clamp(G.pitch + add.pitch, -1.35, 1.35); } } catch (e) {} }   // 3.0 rc2: gyro fine aim; a gyro error is ignored and touch look continues
    if (k.ArrowLeft) G.yaw -= 2.8 * dt; if (k.ArrowRight) G.yaw += 2.8 * dt;
    // Move: forward = (cos yaw, sin yaw) on the map, right = (-sin yaw, cos yaw)
    let f = (k.KeyW || k.ArrowUp ? 1 : 0) - (k.KeyS || k.ArrowDown ? 1 : 0) - input.joyY;
    let s = (k.KeyD ? 1 : 0) - (k.KeyA ? 1 : 0) + input.joyX;
    const len = Math.hypot(f, s); if (len > 1) { f /= len; s /= len; }
    const running = k.ShiftLeft || k.ShiftRight || input.run || input.autoRun;
    const sp = 3.1 * (running ? 1.6 : 1);
    const cy = Math.cos(G.yaw), sy = Math.sin(G.yaw);
    const tvx = (cy * f - sy * s) * sp, tvy = (sy * f + cy * s) * sp;
    // Same lerp as before, but snappier (was 14 ground / 3 air) so starts, stops and strafes with less stiffness.
    const a = 1 - Math.exp(-dt * (G.onGround ? 28 : 8));
    G.vx = lerp(G.vx, tvx, a); G.vy = lerp(G.vy, tvy, a);
    // 1.3.0: thruster dash (only when a host calls handle.dash()): a 0.18 s burst along the stick, or forward
    G.dashCd = Math.max(0, (G.dashCd || 0) - dt);
    if (G.dashReq) {
      G.dashReq = false;
      if (G.dashCd <= 0) {
        const l = Math.hypot(f, s), df = l > 0.1 ? f / l : 1, ds = l > 0.1 ? s / l : 0;   // which way to burst
        G.dashVX = (cy * df - sy * ds) * DASH.speed; G.dashVY = (sy * df + cy * ds) * DASH.speed;
        G.dashT = DASH.time; G.dashCd = DASH.cd; fire('dash', { df, ds });
      }
    }
    if (G.dashT > 0) { G.dashT -= dt; G.vx = G.dashVX; G.vy = G.dashVY; }   // hold the burst speed
    const nx = G.px + G.vx * dt, ny = G.py + G.vy * dt;
    if (!blocked(nx, G.py, G.pz, PLAYER_R, false, G)) G.px = nx; else bumpDoor(nx, G.py);
    if (!blocked(G.px, ny, G.pz, PLAYER_R, false, G)) G.py = ny; else bumpDoor(G.px, ny);
    // Gravity / jumping / stairs
    const ground = groundAt(G.px, G.py, PLAYER_R * 0.7);
    if ((k.Space || input.jump) && G.onGround) { G.vz = 3.6; G.onGround = false; Sound.play('jump'); }
    input.jump = false;
    if (G.pz < ground) { G.pz = Math.min(ground, G.pz + dt * 4); G.vz = 0; G.onGround = true; }   // step up smoothly
    else { G.vz -= GRAV * dt; G.pz += G.vz * dt; if (G.pz <= ground) { if (G.vz < -4) Sound.play('step', 1); G.pz = ground; G.vz = 0; G.onGround = true; } else G.onGround = G.pz - ground < 0.01; }
    // Head bob & footsteps
    const speed = Math.hypot(G.vx, G.vy);
    if (G.onGround && speed > 0.5) { G.bob += dt * speed * 3.2; G.stepT -= dt * speed; if (G.stepT <= 0) { G.stepT = 1.25; Sound.play('step'); } }
    // Use key / button
    if (input.use) { input.use = false; useFront(); }
    // pickups & exits
    for (const p of G.pickups) if (!p.taken && Math.abs(p.x - G.px) < 0.45 && Math.abs(p.y - G.py) < 0.45 && Math.abs(p.z - G.pz) < 0.6) tryPickup(p);
    // A living boss (seated, rising, or in combat) keeps the exit sealed. Maps with no boss are unchanged.
    // 1.2.3: a host page can add its own goal through opts.exitGate (see exitSealed below).
    for (const e of G.exits) if (Math.hypot(e.x - G.px, e.y - G.py) < 0.42) {
      const seal = exitSealed();                     // '' = open, otherwise the reason it is sealed
      if (seal) {
        if (!G.exitLockT || G.time - G.exitLockT > 3) { G.exitLockT = G.time; msg(seal); }
        continue;
      }
      levelComplete(); return;
    }
    // weapons
    G.cd -= dt; G.switchT = Math.max(0, G.switchT - dt); G.recoil = Math.max(0, G.recoil - dt * 6);
    const w = WEAPON_DEFS[G.cur];
    if (input.reload) { input.reload = false; startReload(); }
    if (G.reloadT > 0) { G.reloadT -= dt; if (G.reloadT <= 0) { G.reloadT = 0; G.mag[G.cur] = Math.min(MAG_SIZE[G.cur], G.ammo[w.ammo] || 0); Sound.play('reload2'); } }
    else if (w.ammo && !w.noMag && G.mag[G.cur] <= 0 && G.ammo[w.ammo] > 0 && G.cd <= 0) startReload();
    if (CAN) {                                                     // 1.5.0: .50 cal heat + overheat lock, EMP charge-up
      G.heatT += dt; const hs = w.heat || (CAN[3] && WEAPON_DEFS[CAN[3].w].heat);
      if (G.overT > 0) { G.overT -= dt; G.heat = hs ? clamp(G.overT / hs.lock, 0, 1) : 0; if (G.overT <= 0) { G.overT = 0; G.heat = 0; Sound.play('vent'); fire('vented'); } }
      else if (hs && G.heatT > 0.18) G.heat = Math.max(0, G.heat - dt * hs.cool);
      if (G.empT > 0) { G.empT -= dt; if (G.empT <= 0) empBlast(G.empSpec); }
    }
    // quick taps/clicks can start and end inside one frame on a slow phone: a latched tap still fires (buffered ~0.35 s)
    const tapped = input.fireTap && performance.now() - input.fireTap < 350;
    if ((input.fire || input.mouseFire || tapped) && G.switchT <= 0 && G.cd <= 0 && G.reloadT <= 0) { shoot(); input.fireTap = 0; if (!w.auto) { input.mouseFire = false; } }
  }
  function bumpDoor(x, y) {
    const cx = Math.floor(x + Math.sign(x - G.px) * PLAYER_R), cy = Math.floor(y + Math.sign(y - G.py) * PLAYER_R);
    const d = G.doors.get(cy * G.W + cx) || G.doors.get(Math.floor(y) * G.W + Math.floor(x)); if (d && d.target < 1) openDoor(d);
  }
  function useFront() {
    const fx = G.px + Math.cos(G.yaw) * 0.9, fy = G.py + Math.sin(G.yaw) * 0.9;
    const d = G.doors.get(Math.floor(fy) * G.W + Math.floor(fx)); if (d) { openDoor(d); return; }
    fire('use', { x: Math.floor(fx), y: Math.floor(fy) });
  }
  function tryPickup(p) {
    const def = PICKUP_DEFS[p.sub]; if (!def) return; const gv = def.give; let used = false;
    if (gv.pack) { if (!packAdd(gv.pack)) { if (PACK_ITEMS[gv.pack] && PACK_ITEMS[gv.pack].use()) used = true; else return; } else used = true; }   // 1.3.3: into the Pack (full: use it now if it helps)
    else if (INV && p.sub === 'medkit' && G.hp >= 100 && packAdd('med')) used = true;   // 1.3.3: a medkit you don't need right now is kept for later
    else if (INV && gv.armor && G.armor >= (gv.armor > 50 ? 200 : 100) && packAdd('cell')) used = true;   // and spare armor becomes a repair cell
    if (gv.hp) { if (G.hp < 100 || p.sub === 'medkit' && G.hp < 100) { G.hp = Math.min(100, G.hp + gv.hp); used = true; } }
    if (gv.armor) { if (G.armor < (gv.armor > 50 ? 200 : 100)) { G.armor = Math.min(gv.armor > 50 ? 200 : 100, G.armor + gv.armor); used = true; } }
    ['bullets', 'shells', 'cells', 'rockets'].forEach(t => { if (gv[t] && G.ammo[t] < AMMO_MAX[t]) { G.ammo[t] = Math.min(AMMO_MAX[t], G.ammo[t] + gv[t]); used = true; } });
    if (gv.grenades) { if (G.nades < GRENADE.max) { G.nades = Math.min(GRENADE.max, G.nades + gv.grenades); used = true; } }
    if (gv.weapon !== undefined) { if (!G.owned[gv.weapon]) { G.owned[gv.weapon] = true; selectWeapon(gv.weapon); } used = true; }
    if (gv.key) { G.keys[gv.key] = true; used = true; }
    if (gv.secret) { G.secrets++; used = true; msg('SECRET FOUND!'); }
    if (!used) return;
    p.taken = true; p.mesh.visible = false; if (!gv.secret && !p.reward) G.items++;
    if (PK) addPoints(gv.key ? PK.pickupPts * 2 : gv.secret ? PK.pickupPts * 10 : PK.pickupPts, 'Pickup', p.x, p.y, p.z + 0.3);   // 1.3.3
    if (!gv.pack) msg(def.name); G.pickFlash = 0.25;
    Sound.play(gv.key ? 'key' : gv.weapon !== undefined ? 'weapon' : 'pickup');
    fire('pickup', p.sub);
  }
  function selectWeapon(i) {
    if (i === G.cur || !G.owned[i]) return;
    if (CAN) { G.cur = i; G.switchT = 0.34; G.cd = Math.max(G.cd, 0.22); G.reloadT = 0; Sound.play('clack'); fire('mode', { i: modeI(), id: CAN[modeI()].id }); return; }   // 1.5.0: click-clack + reconfigure
    G.cur = i; G.switchT = 0.3; G.cd = Math.max(G.cd, 0.25); G.reloadT = 0; Sound.play('ui');
  }
  // Reload: refill the magazine from reserve ammo (ammo counts every round you carry, mag the loaded ones).
  function startReload() {
    const i = G.cur, w = WEAPON_DEFS[i]; if (!w.ammo || w.noMag || G.reloadT > 0 || G.switchT > 0) return;
    if (G.mag[i] >= Math.min(MAG_SIZE[i], G.ammo[w.ammo])) return;
    G.reloadT = G.reloadMax = RELOAD_TIME[i]; Sound.play('reload');
  }
  function cycleWeapon(dir) {
    if (CAN) { const n = CAN.length, c = modeI(); for (let k = 1; k <= n; k++) { const m = CAN[(c + dir * k + n * 4) % n]; if (hasAmmo(m.w)) { selectWeapon(m.w); return; } } return; }
    for (let n = 1; n <= WEAPON_DEFS.length; n++) { const i = (G.cur + dir * n + WEAPON_DEFS.length * 2) % WEAPON_DEFS.length; if (G.owned[i] && hasAmmo(i)) { selectWeapon(i); return; } }
  }
  const hasAmmo = i => { const w = WEAPON_DEFS[i]; return !w.ammo || G.ammo[w.ammo] >= (w.cost || 1); };
  function selectMode(k) { if (CAN && CAN[k]) selectWeapon(CAN[k].w); }

  /* ---------- shooting ---------- */
  // Shot magnetism from early DYSTOPIA v2 (combat.js, commit 16322b7): snap the shot toward the
  // nearest unblocked enemy already inside a tight cone (0.05 * strength rad, ~2.3° at 0.80).
  function aimAssistDir(dx, dy, dz, eyeZ) {
    G.lastAimAssist = false;
    const assist = S.aimAssist || 0;
    if (assist <= 0) return null;
    const touch = !!(lookTouch || fireTouch || moveTouch || input.touchAim);
    if (!touch && !S.aimAssistMouse) return null;
    let best = null, bestAng = 0.08 * assist; // light cone (~3.7° at the 0.80 default)
    G.enemies.forEach(e => {
      if (e.state === 'dead') return;
      const tx = e.x - G.px, ty = e.y - G.py, tz = (e.z + (e.def.hover || 0) + liftOf(e.def) + e.def.h * 0.55) - eyeZ;
      const L = Math.hypot(tx, ty, tz);
      if (L < 0.4 || L > 28) return;
      const nx = tx / L, ny = ty / L, nz = tz / L;
      const ang = Math.acos(Math.max(-1, Math.min(1, nx * dx + ny * dy + nz * dz)));
      if (ang < bestAng && los(G.px, G.py, e.x, e.y)) { bestAng = ang; best = { x: nx, y: ny, z: nz }; }
    });
    if (best) G.lastAimAssist = true;
    return best;
  }
  function shoot() {
    if (G.graceT > 0) endGrace();                                // 1.3.3: firing ends the get-ready window
    const w = WEAPON_DEFS[G.cur];
    if (CAN && w.heat && G.overT > 0) { Sound.play('empty'); G.cd = 0.25; return; }   // 1.5.0: overheated .50 cal is locked until it vents
    if (CAN && w.ammo && G.ammo[w.ammo] < (w.cost || 1)) { Sound.play('empty'); G.cd = 0.35; input.mouseFire = false; msg('NO ' + CAN[modeI()].label + ' AMMO — PULSE MODE'); fire('noammo', CAN[modeI()].id); selectWeapon(CAN[0].w); return; }
    if (w.ammo && G.ammo[w.ammo] <= 0) { Sound.play('empty'); G.cd = 0.3; input.mouseFire = false; for (let i = WEAPON_DEFS.length - 1; i >= 0; i--) if (G.owned[i] && hasAmmo(i) && i !== G.cur) { selectWeapon(i); break; } return; }
    if (w.ammo && !w.noMag) { const i = G.cur; if (G.mag[i] > G.ammo[w.ammo]) G.mag[i] = G.ammo[w.ammo]; if (G.reloadT > 0) return; if (G.mag[i] <= 0) { startReload(); return; } G.mag[i]--; }
    if (w.ammo) G.ammo[w.ammo] -= (w.cost || 1);
    if (w.heat) { G.heat = (G.heat || 0) + w.heat.per; G.heatT = 0; if (G.heat >= 1) { G.heat = 1; G.overT = w.heat.lock; Sound.play('overheat'); fire('overheat'); msg('OVERHEAT — VENTING'); } }
    G.cd = w.cd; G.recoil = 1; Sound.play(w.snd);
    fire('shot', G.cur);                                        // 1.3.0: hosts can add their own fire sound / kick
    const aimPitch = G.pitch;   // aim with the pitch before this shot's kick
    { const kick = w.kick != null ? w.kick : [0, 0.014, 0.035, 0.007, 0.006, 0.045, 0.06][G.cur] || 0; G.pitch = Math.min(1.4, G.pitch + kick * rand(0.8, 1.2)); G.yaw += kick * rand(-0.3, 0.3); G.kickT = 1; }
    if (w.ammo === 'bullets' || w.ammo === 'shells') ejectShell(w.ammo === 'shells');
    { const fl = weaponMeshes[vmI()].userData.flash, r = rand(0.8, 1.35) * (CAN && CAN[modeI()].id !== 'pulse' ? 0.6 : 1); fl.rotation.z = rand(0, Math.PI); fl.scale.set(r * 1.3, r * 1.3, 2.4 * r);
      if (CAN && fl.material && fl.material.color) { if (fl.userData.c0 == null) fl.userData.c0 = fl.material.color.getHex(); fl.material.color.setHex(CAN[modeI()].id === 'pulse' ? fl.userData.c0 : CAN[modeI()].color); }   // 1.5.0: the muzzle ring takes the mode colour (and is smaller off Pulse), never a white hoop
    }
    const eyeZ = G.pz + EYE;
    if (!w.melee) { wMuzzle.intensity = 0.45; weaponMeshes[vmI()].userData.flash.visible = true; makeNoise(10); }
    wMuzzle.color.setHex(CAN ? CAN[modeI()].color : opts.ringShots && G.cur === 1 ? 0x4fe8ff : 0xffc070);   // ring cannon lights its barrel cyan (1.5.0: each mode its own colour)
    if (!w.melee) {                                              // 1.6.1: the shot also flashes the room in front of you
      const ringGun = opts.ringShots && (G.cur === 1 || !!CAN);
      G.muzzle.color.setHex(CAN ? CAN[modeI()].color : ringGun ? 0x4fe8ff : 0xffb060); G.muzzle.distance = ringGun ? 5.0 : 3.8;
      G.muzzle.intensity = ringGun ? 3.1 : 2.0;   // 1.5.3: a sharper, shorter muzzle pop
      if (ringGun) wMuzzle.intensity = 0.9;                      // and lights the cannon itself brighter
    }
    const cyaw = Math.cos(G.yaw), syaw = Math.sin(G.yaw);
    if (w.emp) { G.empT = w.emp.charge || 0.3; G.empSpec = w.emp; return; }   // 1.5.0: EMP charges for a beat, then blasts (empBlast)
    if (w.melee) {
      let best = null, bd = w.range;
      G.enemies.forEach(e => { if (e.state === 'dead') return; const dx = e.x - G.px, dy = e.y - G.py, d = Math.hypot(dx, dy); if (d < bd + e.def.r && (dx * cyaw + dy * syaw) / d > 0.6) { best = e; bd = d; } });
      if (best) { damageEnemy(best, w.dmg, true); Sound.play('hit'); }
      else { const wd = rayDist(G.px, G.py, cyaw, syaw, w.range); if (wd < w.range) sparks(G.px + cyaw * wd, eyeZ - 0.1, G.py + syaw * wd, 8, 0xffd080); }
      G.props.forEach(p => { if (p.hp && !p.dead && Math.hypot(p.x - G.px, p.y - G.py) < w.range + 0.2) damageProp(p, w.dmg); });
      return;
    }
    if (w.proj) {
      const cp = Math.cos(aimPitch);
      let pdx = cyaw * cp, pdy = syaw * cp, pdz = Math.sin(aimPitch);
      const aa = aimAssistDir(pdx, pdy, pdz, eyeZ);
      if (aa) { pdx = aa.x; pdy = aa.y; pdz = aa.z; }
      if (w.spread) {
        const sa = (Math.random() - 0.5) * 2 * w.spread, sp = (Math.random() - 0.5) * 2 * w.spread;
        const cy2 = Math.cos(Math.atan2(pdy, pdx) + sa), sy2 = Math.sin(Math.atan2(pdy, pdx) + sa);
        const cp2 = Math.cos(Math.asin(Math.max(-1, Math.min(1, pdz))) + sp), sp2 = Math.sin(Math.asin(Math.max(-1, Math.min(1, pdz))) + sp);
        pdx = cy2 * cp2; pdy = sy2 * cp2; pdz = sp2;
      }
      // Start ahead of the viewmodel / near plane so the pulse halo isn't a screen-filling box on the gun.
      spawnProj('player', w.proj, G.px + cyaw * 0.85, G.py + syaw * 0.85, eyeZ - 0.05, pdx, pdy, pdz, w.speed, w.dmg, (w.splash || 0) * (G.ionRad > 1 ? G.ionRad : 1));   // 3.0 rc2: burst widens rocket splash; damage is doubled later in damageEnemy
      if (w.splash) fire('proj', { kind: w.proj, x: G.px + cyaw * 0.85, y: G.py + syaw * 0.85, z: eyeZ - 0.05, dx: pdx, dy: pdy, dz: pdz });
      return;
    }
    let anyHit = false;
    let hyaw = G.yaw, hpt = G.pitch;
    let hx = G.px, hy = G.py, hz = eyeZ;                           // 3.0 rc2: last hitscan impact, used if the burst adds splash
    { const cp = Math.cos(G.pitch), aa = aimAssistDir(cyaw * cp, syaw * cp, Math.sin(G.pitch), eyeZ);
      if (aa) { hyaw = Math.atan2(aa.y, aa.x); hpt = Math.asin(Math.max(-1, Math.min(1, aa.z))); } }
    for (let n = 0; n < (w.pellets || 1); n++) {
      const a = hyaw + rand(-w.spread, w.spread), pt = hpt + rand(-w.spread, w.spread) * 0.6;
      const dx = Math.cos(a), dy = Math.sin(a), tp = Math.tan(pt);
      const wd = rayDist(G.px, G.py, dx, dy, 40);
      let best = null, bt = wd;
      const test = (o, r, z0, z1) => { const rx = o.x - G.px, ry = o.y - G.py, t = rx * dx + ry * dy; if (t <= 0 || t >= bt) return false; const perp = Math.abs(rx * dy - ry * dx); if (perp > r) return false; const z = eyeZ + tp * t; if (z < z0 || z > z1) return false; bt = t; return true; };
      G.enemies.forEach(e => { if (e.state === 'dead') return; const base = e.z + (e.def.hover || 0) - (e.def.hover ? 0.22 : 0) + liftOf(e.def); if (test(e, e.def.r, base, base + (e.def.hover ? 0.44 : e.def.h))) best = e; });
      G.props.forEach(p => { if (!p.dead && p.r > 0 && test(p, p.r, p.z, p.z + 1)) best = p; });
      hx = G.px + dx * bt; hy = G.py + dy * bt; hz = eyeZ + tp * bt;   // remember this pellet's impact for burst splash
      if (best && best.def) { const am = w.armorMul && armoured(best) ? w.armorMul : 1; damageEnemy(best, w.dmg * am, true); anyHit = true; sparks(hx, hz, hy, am > 1 ? 9 : 5, am > 1 ? 0xffd25a : 0xff5a2a); }
      else if (best) { if (best.hp) damageProp(best, w.dmg); sparks(hx, hz, hy, 4, 0xffd080); }
      else { sparks(hx - dx * 0.02, clamp(hz, 0.02, G.L.props.wallH), hy - dy * 0.02, 6, 0xffd080); smoke(hx - dx * 0.05, hz, hy - dy * 0.05, 2);
        fire('impact', { x: hx, y: hy, z: clamp(hz, 0.02, G.L.props.wallH), nx: -dx, ny: -dy, tex: (G.L.wall[Math.floor(hy) * G.W + Math.floor(hx)] || 'concrete'), wall: true }); }   // 1.5.4: hosts can add material debris
    }
    if (anyHit) { G.hitT = 0.12; Sound.play('hit'); }
    if (G.ionSplash > 0 && anyHit) {                               // 3.0 rc2: during the burst, Pulse and .50 cal get a small splash
      const rad = G.ionSplash * (G.ionRad > 1 ? G.ionRad : 1);     // radius follows the same +300% burst multiplier
      explode(hx, hy, hz, (G.ionSplashDmg || 8), rad, 'player', 'ion');   // hx/hy/hz are the last pellet impact; damageEnemy applies the burst multiplier
    }
  }
  // Visual + audio only: another client's shot, already simulated on their side.
  // Does not spend our ammo or damage local enemies.
  function playRemoteShot(shot) {
    if (!G || !shot) return;
    const x = Number(shot.x) || 0, y = Number(shot.y) || 0;
    const z = shot.z != null ? Number(shot.z) : 0;
    const yaw = Number(shot.yaw) || 0;
    const w = WEAPON_DEFS[shot.weapon] || WEAPON_DEFS[1];
    Sound.play(w.snd || 'pulse', distVol(x, y));
    let best = null, bd = 1.25;
    remotes.forEach(r => {
      if (!r || r._gone) return;
      const d = Math.hypot((r.x || 0) - x, (r.y || 0) - y);
      if (d < bd) { bd = d; best = r; }
    });
    if (best && typeof best.setPose === 'function') best.setPose(best.x, best.y, best.z, yaw, 'shoot');
    const eyeZ = z + EYE, dx = Math.cos(yaw), dy = Math.sin(yaw);
    const mx = x + dx * 0.55, my = y + dy * 0.55, mz = eyeZ;
    if (G.fxLight) { G.fxLight.position.set(mx, mz, my); G.fxLight.intensity = Math.max(G.fxLight.intensity || 0, 2.4); G.fxLight.color.setHex(0xff8a30); G.fxLight.distance = 7; G.fxTravelOn = false; }   // 1.6.1: warm flash again, takes the light back from the travel glow
    if (G.muzzle) { G.muzzle.position.set(mx, mz, my); G.muzzle.intensity = Math.max(G.muzzle.intensity || 0, 0.8); }
    const reach = w.melee ? (w.range || 1.15) : 40;
    const wd = rayDist(x, y, dx, dy, reach);
    if (w.melee) {
      sparks(x + dx * wd, eyeZ - 0.1, y + dy * wd, 8, 0xffd080);
    } else {
      const tint = w.proj ? 0x88ddff : 0xffe080;
      for (let s = 0.5; s < Math.min(wd, 10); s += 1.1) sparks(x + dx * s, eyeZ, y + dy * s, 1, tint);
      sparks(x + dx * wd, clamp(eyeZ, 0.02, (G.L.props && G.L.props.wallH) || 1.5), y + dy * wd, 6, 0xffd080);
      smoke(x + dx * wd, eyeZ, y + dy * wd, 2);
    }
    G.lastRemoteShot = { x, y, z, yaw, weapon: shot.weapon, t: G.time };
    try {
      window.__mpRemoteShots = window.__mpRemoteShots || [];
      window.__mpRemoteShots.push({ x, y, z, yaw, weapon: shot.weapon, id: shot.id });
    } catch (e) { /* ignore */ }
  }
  // 1.5.0: EMP: a cone blast in front of the cannon. Machines (drones, lightning soldiers, turrets) are stunned and take real damage;
  // flesh barely notices. opts.cannon.emp maps an enemy id to 0..1 (default: drones / turrets 1, anything else 0.15).
  const empK = e => { const m = (opts.cannon && opts.cannon.emp) || {}; if (m[e.sub] != null) return m[e.sub]; return e.def.hover || !e.def.speed ? 1 : 0.15; };
  const armoured = e => { const m = (opts.cannon && opts.cannon.armor) || {}; return !!(m[e.sub] != null ? m[e.sub] : e.def.hp >= 150); };
  function empBlast(sp) {
    if (!G || !sp) return;
    const cy = Math.cos(G.yaw), sy = Math.sin(G.yaw), ez = G.pz + EYE - 0.2, cc = Math.cos(sp.cone);
    Sound.play('empfire'); G.recoil = 1; G.shake = Math.max(G.shake, 0.35); fire('emp', { x: G.px, y: G.py });
    shockRing(G.px + cy * 0.9, G.py + sy * 0.9, ez, sp.range * 0.9, 0x6a4cff, 0.42, true);
    G.fxLight.position.set(G.px + cy * 1.5, ez + 0.2, G.py + sy * 1.5); G.fxLight.color.setHex(0x9a84ff); G.fxLight.intensity = 3; G.fxLight.distance = 9; G.fxTravelOn = false;
    for (let k = 1; k < 7; k++) { const a = G.yaw + rand(-sp.cone, sp.cone), d = k * sp.range / 7; sparks(G.px + Math.cos(a) * d, ez + rand(-0.3, 0.4), G.py + Math.sin(a) * d, 3, 0xc6b8ff); }
    let n = 0;
    G.enemies.forEach(e => {
      if (e.state === 'dead') return; const dx = e.x - G.px, dy = e.y - G.py, d = Math.hypot(dx, dy);
      const ionR = G.ionRad > 1 ? G.ionRad : 1;                     // 3.0 rc2: burst stretches the EMP cone range
      if (d > sp.range * ionR || (d > 1.2 && (dx * cy + dy * sy) / d < cc) || !los(G.px, G.py, e.x, e.y)) return;
      const k = empK(e); damageEnemy(e, sp.dmg * k + 3, true);
      // 2.2: EMP never touches remote players. Co-op teammates stay up; versus EMP still only hits machines.
      sparks(e.x, e.z + (e.def.hover || 0) + liftOf(e.def) + e.def.h * 0.6, e.y, 16, 0xc6b8ff);
      if (k >= 0.5 && !e.def.boss && e.hp > 0) { e.stunT = sp.stun * k; if (e.state === 'attack' || e.state === 'idle') e.state = 'chase'; e.bl = undefined; n++; }
    });
    G.props.forEach(p => { if (!p.dead && p.hp && Math.hypot(p.x - G.px, p.y - G.py) < sp.range * 0.6) damageProp(p, 20); });
    if (n) fire('stun', { n });
  }
  // 1.5.0 tactics (opts.tactics, Pro): soldiers take cover after firing and peek out, pair up to flank, lob a grenade at a
  // player who camps, fall back when badly hurt and shout call-outs; drones strafe; heavy hits stagger. All scaled by difficulty.
  const TAC = opts.tactics ? Object.assign({ cover: [0.2, 0.35, 0.5], camp: [9, 6, 4.5], nadeCd: [16, 10, 7], nadeDmg: 32, retreat: 0.3, barkGap: 3.2 }, opts.tactics === true ? {} : opts.tactics) : null;
  const dIx = () => (S.difficulty === 'easy' ? 0 : S.difficulty === 'hard' ? 2 : 1);
  const isSoldier = e => !!(TAC && e.def && !e.def.boss && !e.def.hover && e.def.speed > 0 && e.sub !== 'titan');
  const BARKS = { cover: ['COVER!', 'MOVING TO COVER', 'GET DOWN!'], flank: ['FLANK HIM!', 'GO WIDE — I GOT HIS FRONT', 'PINCH HIM!'], nade: ['GRENADE OUT!', 'FRAG OUT!', 'SMOKE HIM OUT!'], retreat: ['FALL BACK!', "I'M HIT — FALLING BACK", 'NEED A MEDIC!'], spot: ['CONTACT!', 'THERE HE IS!', 'TARGET SIGHTED'], peek: ['WHERE IS HE?', 'CHECK THE CORNER'] };
  function bark(e, kind) {
    if (!TAC || !G || (G.barkT || 0) > G.time) return;
    if (Math.hypot(e.x - G.px, e.y - G.py) > 15) return;
    const L = BARKS[kind]; if (!L) return; G.barkT = G.time + TAC.barkGap; G.lastBark = { kind, sub: e.sub, t: G.time };
    fire('bark', { kind, text: L[(Math.random() * L.length) | 0], sub: e.sub, x: e.x, y: e.y });
  }
  function pairFlank(e) {
    if (!isSoldier(e) || e.paired) return;
    let best = null, bd = 7;
    for (const o of G.enemies) { if (o === e || o.paired || !isSoldier(o) || o.state === 'dead') continue; const d = Math.hypot(o.x - e.x, o.y - e.y); if (d < bd) { bd = d; best = o; } }
    if (!best || Math.random() > 0.35 + 0.25 * dIx()) return;
    const side = Math.random() < 0.5 ? 1 : -1; e.flank = side; best.flank = -side; e.paired = best.paired = true; e.buddy = best; best.buddy = e;
    if (best.state === 'idle') best.alertT = rand(0.2, 0.5);
    bark(e, 'flank');
  }
  function enemyNade(e) {                                         // a lobbed frag that lands where you stand (≈1 s flight, 1.5 s on the floor to run)
    const ox = e.x, oy = e.y, oz = e.z + e.def.h * 0.8 + liftOf(e.def), T = 1.0, tx = G.px + G.vx * 0.3, ty = G.py + G.vy * 0.3;
    const vx = (tx - ox) / T, vy = (ty - oy) / T, vz = (G.pz + 0.06 - oz + 0.5 * GRAV * T * T) / T;
    const gr = spawnGrenade('enemy', ox, oy, oz, vx, vy, vz); gr.dmg = TAC.nadeDmg * diff().dmg;
    Sound.play('wrench', distVol(ox, oy) * 0.7); bark(e, 'nade'); G.lastNade = { sub: e.sub, t: G.time };
  }
  function updateTactics(dt) {                                    // once per frame: is the player camping?
    if (!TAC || !G) return;
    if (!G.campA || Math.hypot(G.px - G.campA.x, G.py - G.campA.y) > 1.6) { G.campA = { x: G.px, y: G.py }; G.campT = 0; } else G.campT = (G.campT || 0) + dt;
    G.eNadeCd = Math.max(0, (G.eNadeCd || 0) - dt);
    if (G.campT > TAC.camp[dIx()] && G.eNadeCd <= 0 && G.graceT <= 0 && G.combat !== false) {   // 1.5.1: co-op: not before the room's FIGHT!
      let best = null, bd = 11.5;
      for (const e of G.enemies) { if (e.state === 'dead' || !isSoldier(e) || e.stunT > 0 || e.state === 'idle') continue; const d = Math.hypot(e.x - G.px, e.y - G.py); if (d > 3.2 && d < bd && los(e.x, e.y, G.px, G.py)) { bd = d; best = e; } }
      if (best) { enemyNade(best); G.eNadeCd = TAC.nadeCd[dIx()]; G.campT = 0; }
    }
  }
  // 1.5.0 mid-chapter checkpoints (opts.checkpoints): saved at 40% and 75% of the chapter's kills and when you meet the boss.
  // Dying offers "Retry from checkpoint": the chapter reloads with the fallen still down, pickups still taken, your keys,
  // ammo and score as they were, and at least 50 health. Restarting the chapter clears it.
  let CP = null;
  function saveCp(why) {
    CP = { index: G.index, why, px: G.px, py: G.py, pz: G.pz, yaw: G.yaw, hp: Math.max(G.hp, 50), armor: G.armor, ammo: Object.assign({}, G.ammo), nades: G.nades, owned: G.owned.slice(), cur: G.cur,
      keys: Object.assign({}, G.keys), dead: G.enemies.map((e, i) => (e.state === 'dead' ? i : -1)).filter(i => i >= 0), taken: G.pickups.map((p, i) => (p.taken && !p.reward ? i : -1)).filter(i => i >= 0),
      points: G.points || 0, kills: G.kills, items: G.items, secrets: G.secrets, time: G.time, mag: G.mag.slice(), cpK: G.cpK || 0, n: (CP && CP.index === G.index ? CP.n : 0) + 1 };
    msg(why === 'boss' ? 'CHECKPOINT — BOSS' : 'CHECKPOINT'); Sound.play('pickup'); fire('checkpoint', { n: CP.n, why });
  }
  function cpCheck() {
    if (!opts.checkpoints || !G || state !== 'playing' || G.hp <= 0 || opts.multiplayer) return;
    const marks = (opts.checkpoints && opts.checkpoints.at) || [0.4, 0.75], tot = G.totalEnemies || 0; G.cpK = G.cpK || 0;
    if (G.cpK < marks.length && tot >= 5 && G.kills >= Math.ceil(tot * marks[G.cpK]) && G.kills < tot) { G.cpK++; saveCp('kills'); return; }
    if (!G.cpBoss && !(CP && CP.index === G.index && CP.why === 'boss')) { const b = G.enemies.find(e => e.def && e.def.boss && e.state !== 'dead'); if (b && b.state !== 'seated' && b.state !== 'idle') { G.cpBoss = true; saveCp('boss'); } }   // the boss wakes: save before the fight
  }
  function loadCp() {
    const c = CP; if (!c) return false;
    loadLevel(c.index, c.index > 0);
    Object.assign(G, { px: c.px, py: c.py, pz: c.pz, yaw: c.yaw, pitch: 0, vx: 0, vy: 0, vz: 0, hp: c.hp, armor: c.armor, ammo: Object.assign({}, c.ammo), nades: c.nades, owned: c.owned.slice(), cur: c.cur,
      keys: Object.assign({}, c.keys), points: c.points, kills: c.kills, items: c.items, secrets: c.secrets, time: c.time, mag: c.mag.slice(), cpK: c.cpK, heat: 0, overT: 0, empT: 0 });
    c.dead.forEach(i => { const e = G.enemies[i]; if (!e) return; e.state = 'dead'; e.hp = 0; e.deadT = 99; e.mesh.visible = false; if (e.shadow) e.shadow.visible = false; });
    c.taken.forEach(i => { const p = G.pickups[i]; if (p) { p.taken = true; p.mesh.visible = false; } });
    G.graceT = Math.max(G.graceT || 0, 2); G.fromCp = c.n; fire('checkpoint_load', { n: c.n, why: c.why });
    return true;
  }
  function makeNoise(r) { G.enemies.forEach(e => { if (e.state === 'idle') { const d = Math.hypot(e.x - G.px, e.y - G.py); if (d < r * 0.6 || (d < r && los(e.x, e.y, G.px, G.py))) alert(e); } }); }
  function alert(e) {
    if (e.state !== 'idle') return; e.state = 'chase'; e.cd = rand(0.4, 1.0) * diff().react; e.reactT = 0.42 * diff().react; Sound.play('alert', distVol(e.x, e.y) * 0.8);   // 1.5.3: short aim delay after the first sighting
    if (TAC) { pairFlank(e); bark(e, 'spot'); }
    // radio call-out: idle allies that can see or hear this one join the fight
    G.enemies.forEach(o => { if (o !== e && o.state === 'idle') { const d = Math.hypot(o.x - e.x, o.y - e.y); if (d < 4 || (d < 9 && los(o.x, o.y, e.x, e.y))) { o.alertT = rand(0.2, 0.7); } } });
  }
  // Cover: a nearby open cell the enemy can walk to in a straight line but the player can't see.
  function findCover(e, R) {
    const cx = Math.floor(e.x), cy = Math.floor(e.y), Rc = Math.ceil(R || 4), Rm = (R || 4) + 0.5; let best = null, bd = 1e9;
    for (let y = cy - Rc; y <= cy + Rc; y++) for (let x = cx - Rc; x <= cx + Rc; x++) {
      if (x < 1 || y < 1 || x >= G.W - 1 || y >= G.H - 1 || cellIsSolidStatic(G.L, x, y) || G.doors.get(y * G.W + x)) continue;
      const px = x + 0.5, py = y + 0.5, d = Math.hypot(px - e.x, py - e.y);
      if (d < 1 || d > Rm || d >= bd || !los(e.x, e.y, px, py)) continue;
      // must be properly hidden: from the spot itself and a body-width around it (not just a pixel-perfect corner)
      if ([[0, 0], [0.3, 0], [-0.3, 0], [0, 0.3], [0, -0.3]].some(o => los(px + o[0], py + o[1], G.px, G.py))) continue;
      if (Math.abs(groundAt(px, py, 0.1) - e.z) > 0.2) continue;
      best = { x: px, y: py }; bd = d;
    }
    return best;
  }

  function damageEnemy(e, dmg, byPlayer, fromPeer) {
    if (e.state === 'dead') return;
    if (byPlayer && !fromPeer && G && G.ionDmg > 1) dmg *= G.ionDmg;   // 3.0 rc2: Ion Wave Burst doubles the player's own hits; co-op echoes already carry the boosted number
    // 1.3.3 co-op (opts.coop): every client runs the same enemies; your hits go to the room so your partner's copy takes them too
    if (opts.coop && byPlayer && !fromPeer && dmg > 0) fire('ehit', { i: G.enemies.indexOf(e), dmg: Math.round(dmg * 10) / 10, x: e.x, y: e.y, z: e.z });
    if (e.state === 'stagger' && e.def.exposedMul) dmg *= e.def.exposedMul;   // 1.4.0: the weak-point window
    e.hp -= dmg; e.flashT = 0.1; e.hurtT = (e.hurtT || 0) + dmg;
    if (animOf(e)) e.flinchT = 1;                                // 1.3.2: gunners jolt back when hit (1.3.3: every animated enemy)
    if (TAC && byPlayer && !e.def.boss && e.hp > 0 && e.def.speed > 0 && dmg >= Math.max(30, (e.maxHp || e.def.hp) * 0.28) && e.state !== 'pain') {   // 1.5.0: a heavy hit staggers (knocked back a step, attack cancelled)
      const kx = e.x - G.px, ky = e.y - G.py, kl = Math.hypot(kx, ky) || 1; e.state = 'pain'; e.t = 0.42; e.kbT = 0.2; e.kbX = kx / kl * 1.6; e.kbY = ky / kl * 1.6; e.bl = undefined; e.cd = Math.max(e.cd, 0.5); e.staggers = (e.staggers || 0) + 1;
    }
    if (byPlayer && (e.def.bossMusic || e.def.boss)) meetBoss(e);   // 1.3.2: shooting a boss counts as meeting it
    // 1.3.0: hosts hear about the player's hits (hitmarkers, kill streaks); the engine itself doesn't use it
    if (byPlayer) fire('hit', { sub: e.sub, x: e.x, y: e.y, z: e.z + liftOf(e.def) + (e.def.hover || 0) + (e.def.hover ? 0 : e.def.h * 0.6), dmg, kill: e.hp <= 0, boss: !!(e.def && e.def.boss), floor: e.z });
    if (e.def.boss && e.def.stagger && e.hp > 0 && (e.state === 'chase' || e.state === 'attack' || e.state === 'charge')) {   // 1.3.4: heavy hits make the boss reel
      e.stagAcc = (e.stagAcc || 0) + dmg;
      if (e.stagAcc >= (e.maxHp || e.def.hp) * e.def.stagger && !(e.stagCool > 0)) { e.stagAcc = 0; e.state = 'stagger'; e.t = e.t0 = e.def.staggerT || 0.62; e.stagCool = (e.def.staggerCool || 0) + e.t0; e.moving = false; Sound.play('pain', distVol(e.x, e.y)); fire('boss_stagger', { x: e.x, y: e.y, z: e.z, t: e.t0 }); }
    }
    if (e.def.phases && e.hp > 0 && e.state !== 'warping' && e.state !== 'seated' && e.state !== 'idle') {   // 1.4.0: phase change = long exposed reel + pickups
      const ph = bossPh(e);
      if (ph > (e.ph || 1)) {
        e.ph = ph; e.state = 'stagger'; e.t = e.t0 = e.def.phaseStagger || 2.2; e.stagAcc = 0; e.stagCool = e.t0 + 1; e.moving = false; e.chargeCd = Math.max(e.chargeCd || 0, 2.5);
        Sound.play('alert', distVol(e.x, e.y)); G.shake = Math.max(G.shake || 0, 0.5);
        fire('boss_phase', { phase: ph, x: e.x, y: e.y, z: e.z, t: e.t0 });
        if (e.def.phaseDrop && PICKUP_DEFS[e.def.phaseDrop]) for (let k = 0; k < (e.def.phaseDropN || 1); k++) { const d = pickWarpNear(G.px, G.py, 2.4); handle.spawnPickup(e.def.phaseDrop, d.x, d.y, d.z); }
      }
    }
    if (e.state === 'idle') alert(e);
    if (e.hp <= 0) {
      e.state = 'dead'; e.deadT = 0; G.kills++; Sound.play('edie', distVol(e.x, e.y));
      if (animOf(e)) gunRest(e);                                 // 1.3.2: the death tip-over starts from a clean pose
      sparks(e.x, e.z + e.def.h * 0.6, e.y, 30, 0xff8030); smoke(e.x, e.z + 0.5, e.y, 8);
      if (e.sub === 'titan') explode(e.x, e.y, e.z + 0.8, 0, 2.5, 'enemy');
      if (e.mesh.userData.glow) e.mesh.userData.glow.color.set(0x222222);
      fire('kill', e.sub);
      if (PK) { addPoints(Math.round(e.def.score || 100), e.def.boss ? 'Boss down' : 'Kill', e.x, e.y, e.z + e.def.h * 0.8); dropLoot(e); }
      if (CAN && !opts.multiplayer) {                              // 1.5.0: the fallen feed the cannon's modes (machines drop EMP cells)
        const r = Math.random(), big = e.def.boss || e.def.bossMusic;
        const sub = big ? 'c_rockets' : (e.def.hover || !e.def.speed) ? (r < 0.3 ? 'c_cells' : null) : r < 0.2 ? 'ammo_bullets' : r < 0.27 ? 'c_rockets' : r < 0.31 ? 'c_cells' : null;
        if (sub) spawnLoot(sub, e.x, e.y, e.z);
      }   // 1.3.3: points by tier + Pack drops
      if (G.kills === G.totalEnemies && G.totalEnemies > 0) {
        if (e.def && e.def.boss) { msg('THE MINOTAUR FALLS — the shrine is quiet'); fire('boss_die', e); }
        else msg('AREA CLEAR — all hostiles down');
      }
    } else if (!e.def.boss && e.sub !== 'titan' && e.sub !== 'turret' && Math.random() < 0.35) { e.state = 'pain'; e.t = 0.22; Sound.play('pain', distVol(e.x, e.y) * 0.6); }
  }
  function damageProp(p, dmg) {
    p.hp -= dmg; if (p.hp > 0 || p.dead) return;
    p.dead = true; p.mesh.visible = false;
    if (/crate/.test(p.sub)) {                                   // 1.3.3: a breakable crate (a game gives crates hp) splinters, no blast, and may hold a Pack item
      sparks(p.x, p.z + 0.35, p.y, 18, 0xc89a5a); smoke(p.x, p.z + 0.3, p.y, 5); Sound.play('explode', distVol(p.x, p.y) * 0.35);
      if (INV && Math.random() < 0.6) spawnLoot('pack_' + ['med', 'cell', 'ammo'][Math.floor(Math.random() * 3)], p.x, p.y, p.z);
      return;
    }
    setTimeout(() => G && explode(p.x, p.y, p.z + 0.35, 70, 1.8, 'barrel'), 60);   // barrels blow up
  }
  /* ---------- 1.3.3: survival layer (opts.pack): points, regenerating health, suit rebuild, and a Pack ----------
     Opt-in: without opts.pack the editor's games play exactly as before. The Pack holds Med Packs, Suit Repair Cells
     and Ammo Packs (picked up, or dropped by enemies and crates; a game registers the pack_* pickups it wants). */
  const PK = opts.pack ? Object.assign({ regenDelay: 4.5, regenRate: 7, regenCap: 70, pickupPts: 25, clearPts: 1000, rebuildCost: 600, rebuildArmor: 35, suitMax: 100, inventory: true, regen: true }, opts.pack === true ? {} : opts.pack) : null;
  const INV = !!(PK && PK.inventory !== false);                     // pack: { inventory: false } = points only, no Pack / rebuild / drops
  const REGEN = !!(PK && PK.regen !== false);                      // pack: { regen: false } = no health regeneration
  const PACK_ITEMS = {   // id: name, how many fit, what it does, and using it (returns false when it would be wasted)
    med:  { name: 'Med Pack',         max: 4, desc: '+40 health',               icon: '✚', use: () => { if (G.hp >= 100) return false; G.hp = Math.min(100, G.hp + 40); Sound.play('pickup'); return true; } },
    cell: { name: 'Suit Repair Cell', max: 3, desc: 'Rebuild the suit: +50 armor', icon: '⛨', use: () => rebuildSuit(50) },
    ammo: { name: 'Ammo Pack',        max: 3, desc: 'Refills every weapon + 1 frag', icon: '▤', use: () => {
      let used = false; const add = { bullets: 60, shells: 12, cells: 50, rockets: 3 };
      for (const t in add) if (G.ammo[t] < AMMO_MAX[t]) { G.ammo[t] = Math.min(AMMO_MAX[t], G.ammo[t] + add[t]); used = true; }
      if (G.nades < GRENADE.max) { G.nades++; used = true; }
      if (used) Sound.play('weapon'); return used; } }
  };
  function addPoints(n, why, x, y, z) {                          // score: kills (by tier), pickups, chapter clears; spent on suit rebuilds
    if (!PK || !G || !n) return;
    G.points = Math.max(0, (G.points || 0) + n);
    fire('points', { n, why, total: G.points, x, y, z });
  }
  function packAdd(id) {                                         // a picked-up item goes into the Pack (false = full)
    const it = PACK_ITEMS[id]; if (!INV || !it) return false;
    const n = G.pack[id] || 0; if (n >= it.max) return false;
    G.pack[id] = n + 1; msg(it.name + ' → Pack (' + (n + 1) + '/' + it.max + ')');
    packEvent('add', id); return true;
  }
  function packUse(id) {                                         // use one item from the Pack
    const it = PACK_ITEMS[id]; if (!INV || !it || !G || G.hp <= 0) return false;
    if (!(G.pack[id] > 0)) { msg('No ' + it.name + ' in your Pack'); return false; }
    if (!it.use()) { msg(id === 'med' ? 'Health is already full' : id === 'cell' ? 'Suit is already at full armor' : 'Ammo is already full'); return false; }
    G.pack[id]--; packEvent('use', id); return true;
  }
  function packEvent(what, id) { const d = { what, id, pack: Object.assign({}, G.pack) }; fire('pack', d); if (state !== 'playing' && menu.dataset.kind === 'pack') showMenu('pack'); }
  function rebuildSuit(n) {                                      // armor rebuilds smoothly over ~1.2 s (an animated HUD fill), capped at the suit's max
    if (G.armor >= PK.suitMax - 0.5) return false;
    G.rebuildTo = Math.min(PK.suitMax, Math.max(G.armor, G.rebuildT > 0 ? G.rebuildTo : G.armor) + n); G.rebuildT = 1.2;
    Sound.play('rebuild'); msg('SUIT REBUILDING…');
    const d = { to: Math.round(G.rebuildTo) }; fire('suit', d); return true;
  }
  function suitRebuild() {                                       // the Rebuild Suit action: a repair cell, or points when you have none
    if (!INV || !G) return false;
    if (G.pack.cell > 0) return packUse('cell');
    if ((G.points || 0) < PK.rebuildCost) { msg('Rebuild needs a Suit Repair Cell or ' + PK.rebuildCost + ' points'); return false; }
    if (!rebuildSuit(PK.rebuildArmor)) { msg('Suit is already at full armor'); return false; }
    addPoints(-PK.rebuildCost, 'Suit rebuild'); packEvent('rebuild', 'points'); return true;
  }
  function dropLoot(e) {                                         // enemies sometimes drop Pack items; bosses always drop a full kit
    if (!INV || !PICKUP_DEFS.pack_med) return;
    const boss = e.def.boss || e.def.bossMusic, ids = [];
    if (boss) ids.push('med', 'cell', 'ammo');
    else { const r = Math.random(); if (r < 0.22) ids.push('med'); else if (r < 0.36) ids.push('cell'); else if (r < 0.48) ids.push('ammo'); }
    ids.forEach((id, i) => { const a = i * 2.1 + rand(0, 1); spawnLoot('pack_' + id, e.x + (ids.length > 1 ? Math.cos(a) * 0.45 : 0), e.y + (ids.length > 1 ? Math.sin(a) * 0.45 : 0), e.z); });
  }
  function spawnLoot(sub, x, y, z) {
    if (!PICKUP_DEFS[sub] || cellIsSolidStatic(G.L, Math.floor(x), Math.floor(y))) return null;
    const m = buildPickupMesh(sub); m.position.set(x, z, y); G.world.add(m);
    const p = { sub, x, y, z, mesh: m, taken: false, reward: true }; G.pickups.push(p); return p;   // reward: not counted in the items total
  }
  function updateSurvival(dt) {
    if (G.graceT > 0) { G.graceT -= dt; if (G.graceT <= 0) endGrace(); }   // the "get ready" window counts down
    if (!PK) return;
    const since = G.time - (G.lastHurt == null ? -99 : G.lastHurt);
    const on = REGEN && since > PK.regenDelay && G.hp > 0 && G.hp < PK.regenCap;   // out of the fight for a few seconds: health creeps back up to the cap
    if (on) G.hp = Math.min(PK.regenCap, G.hp + PK.regenRate * dt);
    if (on !== !!G.regenOn) { G.regenOn = on; const d = { on, hp: G.hp }; fire('regen', d); }
    if (G.rebuildT > 0) {                                        // suit rebuild in progress: armor fills toward its target
      G.rebuildT -= dt; G.armor = Math.min(G.rebuildTo, G.armor + Math.max(dt * 25, (G.rebuildTo - G.armor) * Math.min(1, dt * 3)));
      if (G.rebuildT <= 0) { G.armor = Math.max(G.armor, G.rebuildTo); msg('SUIT REBUILT — armor ' + Math.round(G.armor)); }
    }
  }
  function endGrace() { if (!G || G.graceT == null) return; const was = G.graceT; G.graceT = 0; if (was !== 0 || !G.graceDone) { G.graceDone = true; msg('GO!'); fire('ready', { t: 0 }); } }
  /* 1.3.3: safe "get ready" staging (opts.safeSpawn = { grace }). Nobody may be able to see the spawn point when a chapter
     starts: an enemy that can is moved a short walk away (same floor, through open cells only, never through a door)
     to the nearest spot out of sight. Then a short grace window: enemies stay unaware and you can't be hurt, until it
     runs out or you fire. */
  function openNear(L, x, y) { let n = 0; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (!cellIsSolidStatic(L, x + dx, y + dy) && !L.kind[(y + dy) * L.w + x + dx]) n++; return n; }
  function stageSafeSpawn(g, L) {
    const SS = opts.safeSpawn; if (!SS || opts.multiplayer) return;
    const W = g.W, Hh = g.H, sx = g.px, sy = g.py;
    const seen = (x, y) => [[0, 0], [0.4, 0], [-0.4, 0], [0, 0.4], [0, -0.4]].some(([ox, oy]) => Math.hypot(x - sx - ox, y - sy - oy) < 22 && los(sx + ox, sy + oy, x, y));
    let moved = 0, stuck = 0;
    for (const e of g.enemies) {
      if (e.def.boss || e.state === 'seated' || !seen(e.x, e.y)) continue;
      const c0 = Math.floor(e.x), r0 = Math.floor(e.y), fh0 = L.fh[r0 * W + c0] || 0;
      const q = [[c0, r0]], seenC = new Set([r0 * W + c0]); let dest = null;
      while (q.length && !dest) {                                // breadth-first: the nearest open cell out of sight
        const [cx, cy] = q.shift();
        for (const [ddx, ddy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nx = cx + ddx, ny = cy + ddy, i = ny * W + nx;
          if (nx < 1 || ny < 1 || nx >= W - 1 || ny >= Hh - 1 || seenC.has(i) || Math.abs(nx - c0) > 22 || Math.abs(ny - r0) > 22) continue;
          seenC.add(i);
          if (cellIsSolidStatic(L, nx, ny)) continue;              // the search walks through doors and over ledges (a closed room still finds the next one)...
          q.push([nx, ny]);
          if (L.kind[i] || openNear(L, nx, ny) < 3) continue;     // ...but only lands on open floor, never in a door or a wall nook
          const x = nx + 0.5, y = ny + 0.5;
          if (Math.hypot(x - sx, y - sy) >= 6 && !seen(x, y) && !g.enemies.some(o => o !== e && Math.hypot(o.x - x, o.y - y) < 0.9)) { dest = { x, y, fh: L.fh[i] || 0 }; break; }
        }
      }
      if (!dest) { stuck++; e.cd = Math.max(e.cd || 0, (SS.grace != null ? SS.grace : 4) + 1.5); continue; }   // nowhere to hide it: it holds fire until well after GO
      e.x = dest.x; e.y = dest.y; e.z = dest.fh; e.ang = Math.atan2(sy - e.y, sx - e.x);   // waits facing roughly your way, around the corner
      e.mesh.position.set(e.x, e.z + (e.def.hover || 0) + liftOf(e.def), e.y); if (e.shadow) e.shadow.position.set(e.x, e.z + 0.012, e.y);
      moved++; void fh0;
    }
    g.graceT = SS.grace != null ? SS.grace : 4; g.safeMoved = moved; g.safeStuck = stuck;
  }
  function damagePlayer(dmg, fromX, fromY) {
    if (G.graceT > 0) return;                                    // 1.3.3: get-ready window: nothing can hurt you yet
    if (opts.coop && G.combat === false) return;                 // 1.3.3 co-op: no enemy damage until the room's FIGHT!
    buzz(dmg >= 25 ? 60 : 25); G.hurtFx = Math.min(1, (G.hurtFx || 0) + dmg / 30);   // 1.4.0: post-stack red pulse
    if (state !== 'playing') return;
    G.lastHurt = G.time;                                         // 1.3.3: regen waits this long after the last hit
    if (G.ionShield > 0 && dmg > 0) {                              // 3.0 rc2: ion shield absorbs before armour and health
      const soak = Math.min(G.ionShield, dmg);                     // only as much as the layer still holds
      G.ionShield -= soak; dmg -= soak; G.ionShieldHit = G.time;    // a hit counts as "used", so the unused-decay timer restarts
    }
    if (dmg <= 0) { fire('hurt', { dmg: 0, fromX, fromY, shield: true }); return; }   // fully soaked: no health loss
    if (G.armor > 0) { const absorb = Math.min(G.armor, dmg * 0.4); G.armor -= absorb; dmg -= absorb; }
    G.hp -= dmg; G.dmgFlash = Math.min(1, G.dmgFlash + 0.2 + dmg / 90);   /* 1.5.0: a lighter flash so the scene stays readable */ Sound.play('hurt');
    fire('hurt', { dmg, fromX, fromY });                        // 1.3.0: hosts can show where the hit came from
    if (G.hp <= 0) { G.hp = 0; playerDie(); }
  }
  // owner: 'player' | 'enemy' | 'barrel' | 'remote' (another player's blast, effects only).
  // src (multiplayer tag): 'r' rocket, 'g' grenade, 'b' barrel.
  function explode(x, y, z, dmg, rad, owner, src) {
    Sound.play('explode', distVol(x, y));
    const big = rad >= 1.7;
    const FX = opts.fx15 !== false;
    sparks(x, z, y, FX ? (big ? 40 : 28) : (big ? 90 : 60), 0xff9030); smoke(x, z, y, 10);
    G.fxLight.position.set(x, z + 0.25, y); G.fxLight.intensity = big ? 7 : 4; G.fxLight.distance = Math.max(7, rad * 4.5);
    G.fxLight.color.setHex(0xff8a30); G.fxTravelOn = false;   // 1.6.1: explosions are always warm and take the light back from the travel glow
    fireball(false, x, z, y, rad); fireball(true, x, z + 0.05, y, rad * 0.45);
    if (opts.fx15 !== false) {                                   // 1.5.0: fire sprite, floor shockwave, debris, a white-hot first flash
      fireSprite(x, y, z, rad); const fz = fhAt(Math.floor(x), Math.floor(y));
      shockRing(x, y, Math.min(z, fz + 0.06), rad * 1.9, 0xff7a2a, 0.7, false); shockRing(x, y, z, rad * (z - fz > 0.25 ? 1.4 : 1.1), 0xff5a1a, 0.45, true);   // plus a camera-facing ring: the blast wave reads from any angle
      debris(x, y, z, big ? 10 : 6, rad); G.fxLight.intensity = big ? 3.5 : 2.4; G.fxLight.color.setHex(0xff6a28);   // warm, capped: lights the room, never bleaches it
      for (let i = 0; i < (big ? 18 : 10); i++) { const a = rand(0, 6.283), sp = rand(2, 5); addParticle(x, z + 0.1, y, Math.cos(a) * sp, rand(1, 4), Math.sin(a) * sp, rand(0.6, 1.2), new THREE.Color(0xff8a2a), 6); }
    }
    // Rolling fire, then a slow column of dark smoke that hangs in the air.
    if (FX) {                                                    // 1.5.0: fewer, deeper fire puffs (additive layers stacked to white) and thick dark smoke
      for (let i = 0; i < 8; i++) { const a = rand(0, 6.283), sp = rand(0.6, 2.2) * rad / 2; addPuff(x, z + rand(0, 0.3), y, Math.cos(a) * sp, rand(0.2, 1.4), Math.sin(a) * sp, rand(0.35, 0.6), 0.4 * rad, 1.1 * rad, 1, rand(0.2, 0.3), 0.04, 0.4, 2.8, 0, true); }
      for (let i = 0; i < 20; i++) { const a = rand(0, 6.283), sp = rand(0.2, 1.1) * rad / 2; addPuff(x + rand(-.2, .2), z + rand(0, 0.4), y + rand(-.2, .2), Math.cos(a) * sp, rand(0.25, 0.9), Math.sin(a) * sp, rand(3, 4.8), 0.45 * rad, 2 * rad, 0.06, 0.055, 0.05, 0.85, 1.4, 0.18, false); }
    } else {
    for (let i = 0; i < 12; i++) { const a = rand(0, 6.283), sp = rand(0.6, 2.2) * rad / 2; addPuff(x, z + rand(0, 0.3), y, Math.cos(a) * sp, rand(0.2, 1.4), Math.sin(a) * sp, rand(0.35, 0.65), 0.45 * rad, 1.25 * rad, 1, rand(0.45, 0.7), 0.15, 0.95, 2.8, 0, true); }
    for (let i = 0; i < 16; i++) { const a = rand(0, 6.283), sp = rand(0.2, 1.1) * rad / 2; addPuff(x + rand(-.2, .2), z + rand(0, 0.4), y + rand(-.2, .2), Math.cos(a) * sp, rand(0.25, 0.9), Math.sin(a) * sp, rand(2.6, 4.2), 0.4 * rad, 1.9 * rad, 0.11, 0.1, 0.09, 0.7, 1.4, 0.18, false); }
    }
    scorch(x, y, z, rad);
    { const pd = Math.hypot(G.px - x, G.py - y), reach = rad * 3.5; if (pd < reach) G.shake = Math.max(G.shake, (1 - pd / reach) * Math.min(1.2, rad / 1.8)); }
    G.fxBooms.push({ x, y, z, t: G.time, owner, src: src || "" }); if (G.fxBooms.length > 12) G.fxBooms.shift();
    if (owner === 'player' || owner === 'barrel') fire('boom', { x, y, z, dmg, rad, owner, src: src || (owner === 'barrel' ? 'b' : 'r') });
    if (!dmg || owner === 'remote') return;
    if (!(opts.multiplayer && owner === 'enemy')) G.enemies.forEach(e => { if (e.state === 'dead') return; const d = Math.hypot(e.x - x, e.y - y); if (d < rad && los(x, y, e.x, e.y)) damageEnemy(e, dmg * (1 - d / rad * 0.6), owner === 'player'); });
    if (!(opts.multiplayer && owner === 'enemy')) G.props.forEach(p => { if (!p.dead && p.hp) { const d = Math.hypot(p.x - x, p.y - y); if (d < rad && los(x, y, p.x, p.y)) damageProp(p, dmg); } });   // 1.5.1: co-op: an enemy frag hurts only you (enemies and barrels stay in sync across the room)
    const pd = Math.hypot(G.px - x, G.py - y); if (pd < rad && Math.abs(G.pz + 0.4 - z) < rad && los(x, y, G.px, G.py)) damagePlayer(dmg * (1 - pd / rad * 0.7) * (owner === 'player' ? 0.5 : 1), x, y);
  }

  /* ---------- projectiles ---------- */
  const projGeo = new THREE.SphereGeometry(0.05, 12, 10);
  function scaleProjMesh(mesh, baseScale, x, y, z) {
    const dist = Math.hypot(x - G.px, y - G.py, z - (G.pz + EYE));
    const vis = Math.min(1, Math.max(0, (dist - 0.85) / 1.35));
    mesh.visible = vis > 0.02;
    mesh.scale.setScalar((baseScale || 1) * (vis > 0.02 ? Math.max(vis, 0.15) : 0.15));
  }
  // 1.2.3 ring shots (opts.ringShots, used by the Pro campaign): the player's Pulse Cannon fires glowing
  // cyan energy rings. Only the look changes; speed, damage and hits are the same pulse bolt.
  let ringGeo = null;                                          // one shared low-poly torus (6 x 18 = 216 triangles)
  /* ---------- 1.6.1: cheap modern lighting ----------
     - enemy lighting lives in addRim(): rim + top key light + a fake glint (no env maps: those halved the
       frame rate in testing, and phones pay the same per-pixel cost).
     - contact shadows: one soft radial "blob" texture on a flat quad under each enemy (no shadow maps).
     - travelling light: the (usually idle) explosion light follows the nearest glowing shot, or the nearest
       thruster. No light is added, so it costs nothing per pixel and never triggers a shader recompile. */
  /* ---------- 1.3.2: procedural shooting animation for unrigged gunner GLBs (Pro's Warden + Ballisticus sentinels) ----------
     def.gunAnim = { muzzle: [x, y, z] (rifle tip as a fraction of model height, from the feet centre, model facing +Z),
                     lean (windup brace, radians), kick (recoil tilt, radians), glow (muzzle size multiplier) }.
     Windup: the attack's own delay (e.t0) leans the body forward while a charge glows at the rifle tip.
     Fire: the body jolts back, a fiery flash sprite + the explosion light pop at the tip, and a tracer streaks out.
     Idle: slow breathing and weight shift. Hit: a quick flinch. All of it moves ud.glb only (2 sprites per gunner). */
  let glowTex = null, flashTex = null;
  function gunTextures() {                                       // made once: a soft round glow and a six-spike flash
    const mk = draw => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); draw(x); return new THREE.CanvasTexture(c); };
    glowTex = mk(x => { const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
      g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.25, 'rgba(255,255,255,0.75)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = g; x.fillRect(0, 0, 64, 64); });
    flashTex = mk(x => { x.translate(32, 32); x.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 6; i++) {                              // six tapered spikes
        x.rotate(Math.PI / 3); x.beginPath(); x.moveTo(-3.5, 0); x.lineTo(0, -31 + (i % 2) * 9); x.lineTo(3.5, 0); x.closePath();
        x.fillStyle = 'rgba(255,255,255,0.85)'; x.fill(); }
      const g = x.createRadialGradient(0, 0, 0, 0, 0, 20); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = g; x.fillRect(-32, -32, 64, 64); });
  }
  // 1.3.3: the animated body = the GLB, or the built-in procedural model while there is none (e.g. the stock turret)
  function bodyOf(ud) { return ud.glb || (opts.lively ? ud.proc : null); }
  function gunFx(ud, ga) {                                       // the two muzzle sprites, children of the model so they lean with it
    const body = bodyOf(ud);
    if (ud.gunFx && ud.gunFx.body === body) return ud.gunFx;
    if (ud.gunFx) { ud.gunFx.glow.visible = ud.gunFx.flash.visible = false; }   // the GLB replaced the stand-in: new sprites on the new body
    if (!glowTex) gunTextures();
    const sprite = (tex, col) => { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color: col, transparent: true, opacity: 0,
      blending: THREE.AdditiveBlending, depthWrite: false })); sp.visible = false; sp.renderOrder = 3; return sp; };
    const H = ud.glbH || 1;
    const glow = sprite(glowTex, ga.color || 0xff8a30), flash = sprite(flashTex, ga.flash || 0xffa040);   // orange charge, fiery flash (1.3.3: blue for lightning, red for lasers)
    const tip = Array.isArray(ga.muzzle) ? new THREE.Vector3(ga.muzzle[0] * H, ga.muzzle[1] * H, ga.muzzle[2] * H + 0.03)   // just past the barrel end
      : autoMuzzle(body, ga.my != null ? ga.my : 0.56);         // 1.3.3: no hand-measured muzzle: the front of the body at gun height
    glow.position.copy(tip); flash.position.copy(tip); body.add(glow); body.add(flash);
    (G.gunFx = G.gunFx || []).push(glow.material, flash.material);   // disposed with the level
    // 1.3.5: on a skinned model the muzzle rides its bone (the GLB's own muzzle_anchor if it has one)
    const pin = ud.skinned ? (pinNode(body, body.getObjectByName('muzzle_anchor')) || pinToBone(body, tip)) : null;
    return (ud.gunFx = { glow, flash, tip, H, body, pin });
  }
  function tipOf(fx, out) { return fx.pin ? pinnedPoint(fx.pin, out) : out.copy(fx.tip); }   // the muzzle now, in the body's space
  // 1.3.3: a muzzle point for any model: the front face of its solid body box, at height fraction my (in ud.glb's own space).
  function autoMuzzle(glb, my) {
    const box = new THREE.Box3(), inv = new THREE.Matrix4(), mtx = new THREE.Matrix4();
    glb.updateMatrixWorld(true); inv.copy(glb.matrixWorld).invert();          // world -> glb space
    glb.traverse(o => {
      if (!o.isMesh || !o.geometry || (o.material && o.material.blending === THREE.AdditiveBlending)) return;   // skip glows / thruster flames
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      box.union(o.geometry.boundingBox.clone().applyMatrix4(mtx.multiplyMatrices(inv, o.matrixWorld)));
    });
    if (box.isEmpty()) return new THREE.Vector3(0, 0.6, 0.3);
    return new THREE.Vector3((box.min.x + box.max.x) / 2, lerp(box.min.y, box.max.y, my), box.max.z + 0.02);   // models face +Z
  }
  const _tip = new THREE.Vector3();
  function gunFire(e) {                                          // called on the shot frame; returns the rifle tip in game coords
    const ud = e.mesh.userData, ga = animOf(e), body = bodyOf(ud); if (!body || !ga) return null;
    const fx = gunFx(ud, ga);
    e.recoilT = 1; fx.flash.material.rotation = Math.random() * Math.PI;   // fresh flash angle every shot
    if (ud.skinned && ud.acts && ud.acts.shoot && ud.anim === 'shoot' && !e.def.boss) ud.acts.shoot.reset().play();   // 1.3.5: every shot of a burst kicks the rifle clip again
    e.mesh.updateMatrixWorld(true); tipOf(fx, _tip); body.localToWorld(_tip);   // three.js: x, height, y
    const p = { x: _tip.x, y: _tip.z, z: _tip.y };
    if (cellIsSolidStatic(G.L, Math.floor(p.x), Math.floor(p.y))) { p.x = e.x; p.y = e.y; }   // rifle poking into a wall: fire from the body
    if (G.fxLight) {                                             // the idle explosion light becomes the muzzle flash (no extra light)
      G.fxLight.position.set(p.x, p.z, p.y); G.fxLight.color.setHex(ga.flash || 0xffa040); G.fxLight.distance = 5;
      G.fxLight.intensity = Math.max(G.fxLight.intensity, 4); G.fxTravelOn = false;
    }
    sparks(p.x, p.z, p.y, 7, ga.spark || 0xffc060);             // hot sparks spray from the barrel
    if (ga.tracer !== false && !isBeam(e.def.proj)) tracer(p.x, p.z, p.y, G.px, G.pz + 0.45, G.py);   // a bright streak toward you (beams are their own streak)
    return p;
  }
  // Tracers: a small pool of thin additive streaks (4 meshes, reused), each lives ~0.1 s.
  const tracerGeo = new THREE.BoxGeometry(0.022, 0.022, 1).translate(0, 0, 0.5);   // 1 m long, starts at its origin
  function tracer(x, h, y, tx, th, ty) {
    if (!G.tracers) G.tracers = [];
    let t = G.tracers.find(o => o.life <= 0);
    if (!t && G.tracers.length < 4) { t = { mesh: new THREE.Mesh(tracerGeo, new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })), life: 0 }; G.world.add(t.mesh); G.tracers.push(t); }
    if (!t) t = G.tracers[0];                                    // all busy: reuse the oldest
    t.mesh.position.set(x, h, y); t.mesh.lookAt(tx, th, ty);
    t.mesh.scale.set(1, 1, Math.min(1.6, Math.hypot(tx - x, th - h, ty - y))); t.life = 0.1; t.mesh.visible = true;
  }
  function updateTracers(dt) {
    if (!G.tracers) return;
    for (const t of G.tracers) { if (t.life <= 0) continue; t.life -= dt; t.mesh.material.opacity = Math.max(0, t.life / 0.1); t.mesh.translateZ(dt * 9); if (t.life <= 0) t.mesh.visible = false; }
  }
  /* ---------- 1.3.3: every enemy moves like it is alive (Darcy: "no cardboard cutouts") ----------
     bodyPose runs every frame for every living enemy that has a model. Everything moves ud.glb only, as offsets from
     its rest pose, so the AI, hitboxes and skinned walk cycles are untouched:
       locomotion  soldiers: stride bob + hip sway + lean into the run; walkers: heavy stomp dip + chassis roll/yaw;
                   hover units bank and pitch on the holder instead (see the movement code in updateEnemies)
       idle        breathing, weight shift, and a slow look-around while on watch
       firing      windup (lean / squat / torso twist / barrel raise) with a charge glow at the muzzle, then the shot:
                   recoil kick + push-back + flash sprite + muzzle light, then recovery; a flinch when hit
     def.gunAnim tunes a model by hand (sentinel, Warden); opts.lively gives every other enemy a default by type. */
  const ANIM_STYLE = {   // lean: windup pitch (+ = toward you), kick: recoil pitch, jolt: recoil push-back (x model height), squat, twist (torso), bob/sway/stride: gait
    rifle:  { lean: 0.12,  kick: 0.25, jolt: 0.09,  squat: 0.025, twist: 0.10, bob: 0.022, sway: 0.035, stride: 7.5 },
    hover:  { lean: 0.22,  kick: 0.30, jolt: 0.12,  squat: 0,     twist: 0,    bob: 0,     sway: 0,     stride: 0 },
    walker: { lean: 0.06,  kick: 0.16, jolt: 0.07,  squat: 0.05,  twist: 0.22, bob: 0.035, sway: 0.05,  stride: 4.6 },
    turret: { lean: -0.08, kick: 0.12, jolt: 0.14,  squat: 0.02,  twist: 0,    bob: 0,     sway: 0,     stride: 0 },
    beast:  { lean: 0.2,   kick: 0.14, jolt: -0.12, squat: 0.04,  twist: 0.18, bob: 0.03,  sway: 0.04,  stride: 3.6 }   // jolt < 0: lunges forward
  };
  // The animation settings for an enemy: its own def.gunAnim, or (opts.lively) a default picked from what it is.
  function animOf(e) {
    const d = e.def; if (d.gunAnim) return d.gunAnim;
    if (!opts.lively) return null;
    if (!d._ga) {                                                // made once per enemy type
      const style = d.boss ? 'beast' : (d.hover || d.lift) ? 'hover' : !d.speed ? 'turret' : (e.sub === 'heavy' || e.sub === 'titan') ? 'walker' : 'rifle';
      const col = d.proj === 'zap' ? [0x6ab8ff, 0xa8dcff, 0x9fd4ff] : d.proj === 'laser' ? [0xff4020, 0xff7a40, 0xff7040] : d.proj === 'redring' ? [0xff2a3a, 0xff6070, 0xff8090] : [0xff8a30, 0xffa040, 0xffc060];
      d._ga = { style, muzzle: 'auto', my: style === 'hover' ? 0.5 : style === 'beast' ? 0.62 : 0.58, color: col[0], flash: col[1], spark: col[2], tracer: false, glow: style === 'walker' || style === 'beast' ? 1.4 : 1 };
    }
    return d._ga;
  }
  function bodyPose(e, ud, ga, dt, time) {
    const g = bodyOf(ud); if (!g) return;
    if (!g.userData.rest) g.userData.rest = { p: g.position.clone(), r: g.rotation.clone(), s: g.scale.clone() };   // the model's own rest transform
    const R = ud.rest = g.userData.rest, H = ud.glbH || 1, style = ga.style || 'rifle', A = ANIM_STYLE[style] || ANIM_STYLE.rifle;
    const lean = ga.lean != null ? ga.lean : A.lean, kick = ga.kick != null ? ga.kick : A.kick, jolt = ga.jolt != null ? ga.jolt : A.jolt;
    const w = e.state === 'attack' && e.t0 ? clamp(1 - e.t / e.t0, 0, 1) : 0;   // windup 0 -> 1
    const wE = w * w * (3 - 2 * w);                              // eased brace
    e.recoilT = Math.max(0, (e.recoilT || 0) - dt * 4);          // recoil lasts ~0.25 s
    e.flinchT = Math.max(0, (e.flinchT || 0) - dt * 6);          // flinch ~0.17 s
    const k = Math.pow(e.recoilT, 1.6), f = e.flinchT * e.flinchT;   // sharp peak, smooth recovery
    // gait, driven by how fast the body really moves (ud.spd, from the smoothed position)
    const spdK = opts.lively ? clamp((ud.spd || 0) / Math.max(0.3, e.def.speed || 1), 0, 1.3) : 0;
    ud.stride = (ud.stride || 0) + dt * A.stride * spdK;
    const st = ud.stride, skel = ud.skinned ? 0 : ud.acts && ud.acts.move ? 0.35 : 1;   // 1.3.5: a Mixamo run already bounces the whole body   // a skinned walk cycle already swings the legs: less bounce on top
    let y = 0, z = 0, rx = 0, ry = 0, rz = 0;
    if (A.stride) {
      if (style === 'walker' || style === 'beast') {             // heavy feet: a sharp dip as each foot plants, the chassis rolls side to side
        const plant = Math.pow(1 - Math.abs(Math.sin(st)), 3);
        y -= A.bob * H * plant * spdK * skel; rz += Math.sin(st) * A.sway * spdK; ry += Math.sin(st) * 0.03 * spdK;
      } else {                                                   // soldiers: bounce on each step, hips sway, lean into the run
        y += Math.abs(Math.sin(st)) * A.bob * H * spdK * skel; rz += Math.sin(st) * A.sway * spdK * skel; rx += 0.06 * Math.min(1, spdK);
      }
    }
    // idle life: breathing + weight shift, and a slow look-around while nobody has spotted you
    const br = Math.sin(time * 1.9 + ud.phase), calm = 1 - Math.min(1, spdK);
    rx += 0.012 * br; rz += 0.022 * Math.sin(time * 0.7 + ud.phase * 0.5) * calm;
    if (opts.lively && e.state === 'idle' && style !== 'turret') ry += 0.3 * Math.sin(time * 0.45 + ud.phase) * Math.sin(time * 0.17 + ud.phase * 1.3);
    if (opts.lively && e.state === 'idle' && style === 'turret') ry += 0.25 * Math.sin(time * 0.6 + ud.phase);   // sentry sweep
    // firing: windup brace, then the kick; a hit makes it flinch
    const side = e.strafe || 1;
    rx += lean * wE - kick * k - 0.2 * f;
    ry += A.twist * (0.6 * wE - k) * side;                       // torso twists into the shot, snaps back with the recoil
    y -= A.squat * H * wE;
    z += (0.03 * wE - jolt * k - 0.05 * f) * H;
    rz += 0.05 * f * (ud.phase % 2 > 1 ? 1 : -1);
    if (ud.skinned) { rx *= 0.3; ry *= 0.3; rz *= 0.3; y *= 0.3; z *= 0.4; }   // 1.3.5: the skeleton breathes, aims and recoils on its own: only a light touch on top
    g.position.set(R.p.x, R.p.y + y, R.p.z + z);
    g.rotation.set(R.r.x + rx, R.r.y + ry, R.r.z + rz);
    const bs = ud.skinned ? 0 : style === 'turret' ? 0.3 : 1;     // machines barely breathe (1.3.5: skinned chests breathe in the idle clip)
    g.scale.set(R.s.x * (1 - 0.005 * br * bs), R.s.y * (1 + 0.012 * br * bs * (0.4 + 0.6 * calm)), R.s.z * (1 - 0.005 * br * bs));   // chest rises and falls
    if (w > 0 || e.recoilT > 0 || ud.gunFx) {
      const fx = gunFx(ud, ga), gm = ga.glow || 1;
      if (fx.pin && (w > 0 || e.recoilT > 0)) { pinnedPoint(fx.pin, fx.glow.position); fx.flash.position.copy(fx.glow.position); }   // 1.3.5: rides the gun arm
      const flick = 0.85 + Math.sin(time * 47) * 0.15;
      const hot = Math.max(w, e.recoilT * 0.8);                  // charge builds at the tip, the barrel stays hot after the shot
      fx.glow.visible = hot > 0.02; fx.glow.material.opacity = hot * flick;
      fx.glow.scale.setScalar((0.06 + 0.16 * Math.max(wE, e.recoilT)) * H * gm * flick);
      const fl = e.recoilT > 0.4 ? (e.recoilT - 0.4) / 0.6 : 0;   // the flash burns for the first ~0.15 s
      fx.flash.visible = fl > 0; fx.flash.material.opacity = Math.min(1, fl * 1.4);
      fx.flash.scale.setScalar((0.3 + 0.25 * fl) * H * gm);
      if (w > 0.25 && e.def.proj === 'zap' && Math.random() < dt * 22) {   // lightning soldiers crackle at the muzzle while charging
        e.mesh.updateMatrixWorld(true); tipOf(fx, _tip); fx.body.localToWorld(_tip); crackle(_tip.x, _tip.y, _tip.z, 1, 0.09 + 0.1 * w);
      }
    }
    if (ud.energy) updateEnergy(e.mesh, dt, e.state === 'dead');          // 1.3.7: body arcs + point light on energy demons
  }
  /* ---------- 1.3.4: the boss's dramatic layer (on top of bodyPose): glowing eyes + chest flare, a deep rear-back roar
     before every attack, a cleave lunge, a head-down charge, a reel on heavy hits, and a long collapse when he dies. ---------- */
  const ease = w => w * w * (3 - 2 * w);
  function bossFx(e, ud) {
    const body = bodyOf(ud); if (!body) return null;
    if (ud.bossFx && ud.bossFx.body === body) return ud.bossFx;
    if (!glowTex) gunTextures();
    const H = ud.glbH || 1, mk = (col, sc) => { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: col, transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending, depthWrite: false }));
      sp.renderOrder = 3; sp.scale.setScalar(sc * H); body.add(sp); (G.gunFx = G.gunFx || []).push(sp.material); return sp; };
    const head = autoMuzzle(body, 0.86), chestP = autoMuzzle(body, 0.6);
    const eyes = [-1, 1].map(sd => { const sp = mk(0xff3a14, 0.07); sp.position.set(head.x + sd * 0.05 * H, head.y, head.z + 0.01 * H); return sp; });
    const chest = mk(0xff6a1e, 0.22); chest.position.copy(chestP);
    // 1.3.5: on the rigged Minotaur the eyes ride his head bone and the chest flare his upper spine
    const pins = ud.skinned ? eyes.concat([chest]).map(sp => pinToBone(body, sp.position)) : null;
    return (ud.bossFx = { body, eyes, chest, H, pins });
  }
  function bossFxFollow(fx) { if (fx && fx.pins) fx.eyes.concat([fx.chest]).forEach((sp, i) => { if (fx.pins[i]) pinnedPoint(fx.pins[i], sp.position); }); }
  // 1.3.5: dormant on his throne: slow-pulsing ember eyes so you spot him from the far end of the hall
  function bossDormant(e, ud, time) {
    const fx = bossFx(e, ud); if (!fx) return;
    bossFxFollow(fx);
    const p = 0.5 + 0.5 * Math.sin(time * 1.7);
    fx.eyes.forEach(sp => { sp.visible = true; sp.material.opacity = 0.55 + 0.4 * p; sp.scale.setScalar((0.1 + 0.07 * p) * fx.H); });
    fx.chest.visible = true; fx.chest.material.opacity = 0.12 + 0.18 * p; fx.chest.scale.setScalar((0.2 + 0.08 * p) * fx.H);
    ud.bossGlow = 0.4 + p;                                        // test hook
  }
  function bossPose(e, ud, dt, time) {
    const g = bodyOf(ud); if (!g || !g.userData.rest) return;
    const H = ud.glbH || 1, fx = bossFx(e, ud);
    e.lungeT = Math.max(0, (e.lungeT || 0) - dt * 2.4); const l = Math.pow(e.lungeT, 1.5);
    let rx = 0, ry = 0, rz = 0, y = 0, z = 0, glow = 0.45 + 0.15 * Math.sin(time * 3.1), chest = 0.15;
    const w = e.t0 ? clamp(1 - e.t / e.t0, 0, 1) : 0, wE = ease(w);
    if (e.state === 'attack' && e.attackKind === 'melee') { rx -= 0.62 * wE; y += 0.09 * H * wE; ry += 0.32 * wE; glow += 1.1 * wE; chest += 0.6 * wE; }   // rears up, axe arm back
    else if (e.state === 'attack') { rx -= 0.26 * wE; z -= 0.05 * H * wE; glow += 0.9 * wE; chest += 1.3 * wE; }                                        // draws the fireball into his chest
    else if (e.state === 'charge' && e.phase === 'wind') { rx -= 0.34 * wE; y += 0.05 * H * wE; rz += 0.05 * Math.sin(time * 38) * wE; glow += 1.5 * wE; chest += 0.9 * wE; }   // the roar: rear back and shudder
    else if (e.state === 'charge') { rx += 0.42; z += 0.06 * H; rz += 0.07 * Math.sin(time * 16); glow = 1.7; chest = 0.8; }                            // head down, horns first
    else if (e.state === 'stagger') { const s = e.t0 ? clamp(e.t / e.t0, 0, 1) : 0; rx -= 0.34 * Math.sin(s * Math.PI); rz += 0.14 * Math.sin(time * 24) * s; y -= 0.05 * H * s; z -= 0.08 * H * s; glow = 0.25; if (e.def.exposedMul) chest = 1.5 + 0.5 * Math.sin(time * 14); }   // 1.4.0: the exposed core blazes
    if (l > 0) {                                                   // the release: a lunge forward (slam: deeper, with a twist back through the cleave)
      const big = e.lungeKind === 'slam' ? 1 : e.lungeKind === 'stop' ? 0.7 : 0.45;
      rx += 0.6 * l * big; z += 0.34 * H * l * big; y -= 0.07 * H * l * big; ry -= (e.lungeKind === 'slam' ? 0.45 : 0) * l; glow += 0.8 * l; chest += (e.lungeKind === 'palm' ? 1.4 : 0.5) * l;
    }
    if (e.flashT > 0) glow += 0.6;
    if (ud.skinned) { rx *= 0.3; ry *= 0.3; rz *= 0.3; y *= 0.35; z *= 0.5; }   // 1.3.5: the Mixamo roar / swipe / run carry the drama; the whole-body tilt only accents it
    g.rotation.x += rx; g.rotation.y += ry; g.rotation.z += rz; g.position.y += y; g.position.z += z;
    bossFxFollow(fx);
    if (fx) {
      const fl = 0.9 + 0.1 * Math.sin(time * 41);
      fx.eyes.forEach(sp => { sp.visible = true; sp.material.opacity = Math.min(1, 0.35 + glow * 0.45) * fl; sp.scale.setScalar((0.08 + 0.07 * Math.min(2, glow)) * fx.H); });
      fx.chest.visible = chest > 0.05; fx.chest.material.opacity = Math.min(1, chest * 0.6) * fl; fx.chest.scale.setScalar((0.16 + 0.22 * Math.min(1.5, chest)) * fx.H);
    }
    ud.bossGlow = glow;                                           // test hook
  }
  function bossDeath(e, ud, dt) {                                 // 2.6 s: reels back, knees buckle, crashes forward; eyes go dark
    const g = ud.glb, R = g.userData.rest || { p: g.position.clone(), r: g.rotation.clone(), s: g.scale.clone() }, m = e.mesh, H = ud.glbH || 1;
    const t0 = e.deadT; e.deadT += dt; const t = e.deadT;
    let rx = 0, y = 0, z = 0, rz = 0;
    if (t < 0.6) { const k = ease(t / 0.6); rx = -0.32 * k; rz = 0.06 * Math.sin(t * 30) * (1 - k); }
    else if (t < 1.3) { const k = ease((t - 0.6) / 0.7); rx = -0.32 + 0.4 * k; y = -0.22 * H * k; rz = 0.1 * k; }
    else { const k = Math.min(1, (t - 1.3) / 0.9), f = k * k; rx = 0.08 + 1.42 * f; y = -0.22 * H - 0.12 * H * f; z = 0.25 * H * f; rz = 0.1 + 0.12 * f; }
    if (ud.skinned && ud.acts && ud.acts.death) { rx = 0; y = 0; z = 0; rz = 0; }   // 1.3.5: the Mutant Dying clip does the whole collapse
    g.position.set(R.p.x, R.p.y + y, R.p.z + z); g.rotation.set(R.r.x + rx, R.r.y, R.r.z + rz);
    if (ud.bossFx) bossFxFollow(ud.bossFx);
    if (t0 < 2.2 && t >= 2.2) {                                    // the impact
      G.shake = Math.max(G.shake || 0, Math.max(0, 1 - Math.hypot(G.px - e.x, G.py - e.y) * 0.06)); Sound.play('quake', distVol(e.x, e.y));
      smoke(e.x + Math.cos(e.ang) * 1.2, e.z + 0.2, e.y + Math.sin(e.ang) * 1.2, 14); sparks(e.x, e.z + 0.3, e.y, 26, 0xff8030);
      startQuake({ x: e.x, y: e.y, z: e.z, state: 'fx' }, { radius: 3.2, speed: 4, dmg: 0, charge: 0.02, color: 0xffa060 });   // a dust ring, harmless
    }
    if (ud.bossFx) { const k = clamp(1 - t / 2.2, 0, 1); ud.bossFx.eyes.forEach(sp => { sp.material.opacity = 0.9 * k; sp.visible = k > 0.01; }); ud.bossFx.chest.visible = false; }
    if (t > 2.6 && ud.mats) ud.mats.forEach(mm => mm.color && mm.color.lerp(_dark, dt * 1.5));
    m.position.set(e.x, e.z, e.y);
  }
  const _dark = new THREE.Color(0x1a1a1a);
  const gunPose = bodyPose;                                      // 1.3.2 name (the Warden and sentinels): same function
  function gunRest(e) {                                          // death: back to the rest pose, hide the muzzle sprites
    const ud = e.mesh.userData, b = bodyOf(ud); if (!b) return;
    const R = b.userData.rest;
    if (R) { b.position.copy(R.p); b.scale.copy(R.s); b.rotation.z = R.r.z; b.rotation.y = R.r.y; }
    else if (b === ud.glb) { b.position.set(0, 0, 0); b.scale.set(1, 1, 1); b.rotation.z = 0; }
    if (ud.gunFx) { ud.gunFx.glow.visible = false; ud.gunFx.flash.visible = false; }
  }
  /* ---------- 1.3.2: beam attacks (def.proj 'zap' = blue lightning, 'laser' = crisp turret laser) ----------
     The enemy locks its aim when the windup starts; the beam fires at a point 60% of the way from that lock to where
     you are now, so strafing dodges it. The beam stops at walls and hurts you if it passes through your body.
     Drawn as camera-facing ribbons (a bright core + a wide soft glow), rebuilt each frame (lightning re-jags). */
  const BEAM = {
    zap:   { core: 0xc4e4ff, glow: 0x2f74ff, halo: 0x2250ff, wCore: 0.022, wGlow: 0.075, wHalo: 0.24, life: 0.28, jag: 0.09, n: 17, spark: 0x7cc8ff, light: 0x4aa8ff, snd: 'zap', bolt: true },   // 1.3.3: a real forked bolt
    laser: { core: 0xfff0dc, glow: 0xff2a10, wCore: 0.016, wGlow: 0.075, life: 0.12, jag: 0, n: 2, spark: 0xff7040, light: 0xff4020, snd: 'laser' }
  };
  const isBeam = k => !!BEAM[k];
  function ribbon(n, color, opacity) {                           // a strip of n points (2 verts each), additive
    const g = new THREE.BufferGeometry(), idx = [];
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 6), 3));
    for (let i = 0; i < n - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    g.setIndex(idx);
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    m.frustumCulled = false; m.renderOrder = 4; return m;
  }
  const _bA = new THREE.Vector3(), _bB = new THREE.Vector3(), _bS = new THREE.Vector3(), _bV = new THREE.Vector3();
  function layRibbon(mesh, pts, w) {                             // pts are three.js points; widen each one sideways to the camera
    const pos = mesh.geometry.attributes.position, n = pts.length;
    for (let i = 0; i < n; i++) {
      _bA.copy(pts[Math.max(0, i - 1)]); _bB.copy(pts[Math.min(n - 1, i + 1)]);
      _bS.subVectors(_bB, _bA); _bV.subVectors(camera.position, pts[i]); _bS.cross(_bV).normalize().multiplyScalar(w * 0.5);
      pos.setXYZ(i * 2, pts[i].x + _bS.x, pts[i].y + _bS.y, pts[i].z + _bS.z); pos.setXYZ(i * 2 + 1, pts[i].x - _bS.x, pts[i].y - _bS.y, pts[i].z - _bS.z);
    }
    pos.needsUpdate = true;
  }
  function fireBeam(e, kind, ox, oy, oz) {                       // ox, oy = map position, oz = height of the muzzle
    const B = BEAM[kind], a = e.aim || { x: G.px, y: G.py, z: G.pz + 0.45 };
    const tx = a.x + (G.px - a.x) * 0.6, ty = a.y + (G.py - a.y) * 0.6, tz = a.z + (G.pz + 0.45 - a.z) * 0.6;
    let dx = tx - ox, dy = ty - oy, dz = tz - oz; const L = Math.hypot(dx, dy, dz) || 1; dx /= L; dy /= L; dz /= L;
    let ex = ox, ey = oy, ez = oz, hitP = false;
    for (let t = 0; t < 18; t += 0.08) {                         // march to the first wall / floor / ceiling
      const x = ox + dx * t, y = oy + dy * t, z = oz + dz * t, cx = Math.floor(x), cy = Math.floor(y);
      const zMax = (G.L.ceil[cy * G.W + cx] || G.L.props.ceilTex) === 'sky' ? 12 : G.L.props.wallH;
      if (solid(cx, cy) || z < fhAt(cx, cy) || z > zMax) break;
      ex = x; ey = y; ez = z;
      if (Math.hypot(G.px - x, G.py - y) < PLAYER_R + 0.1 && z > G.pz - 0.05 && z < G.pz + 0.85) { hitP = true; break; }   // through your body
    }
    if (hitP) damagePlayer(e.def.dmg * diff().dmg, e.x, e.y);
    const pool = (G.beams = G.beams || []);                      // lightning and lasers keep their own pooled meshes (a bolt has forks and a halo)
    let b = pool.find(o => o.life <= 0 && !!o.halo === !!B.bolt) || pool.find(o => !!o.halo === !!B.bolt && pool.length >= 8);
    if (!b) { b = B.bolt ? newBolt() : { core: ribbon(16, 0xffffff, 1), glow: ribbon(16, 0xffffff, 0.5), life: 0 }; pool.push(b); }
    if (!b.core.parent) [b.halo, b.glow, b.core].concat(b.forks ? b.forks.flatMap(f => [f.glow, f.core]) : []).forEach(o => o && G.world.add(o));
    b.kind = kind; b.B = B; b.life = B.life; b.o = [ox, oz, oy]; b.e = [ex, ez, ey]; b.jagT = 0; b.pts = null;
    b.core.material.color.setHex(B.core); b.glow.material.color.setHex(B.glow); b.core.visible = b.glow.visible = true;
    if (B.bolt) { b.halo.material.color.setHex(B.halo); b.halo.visible = true; crackle(ox, oz, oy, 3, 0.16); crackle(ex, ez, ey, Math.hypot(ex - G.px, ey - G.py) > 1.1 ? 4 : 1, 0.2); }   // spark arcs at the muzzle and the impact
    if (Math.hypot(ex - G.px, ey - G.py) > 1.1) sparks(ex, ez, ey, B.bolt ? 12 : 6, B.spark);   // impact sparks (not on your own face: the hit flash shows that)
    if (G.fxLight) { G.fxLight.position.set(ox, oz, oy); G.fxLight.color.setHex(B.light); G.fxLight.distance = 5; G.fxLight.intensity = Math.max(G.fxLight.intensity, 2.6); G.fxTravelOn = false; }
    Sound.play(B.snd, distVol(e.x, e.y));
    fire('beam', { kind, sub: e.sub, hit: hitP, from: [ox, oy, oz], to: [ex, ey, ez] });
    return hitP;
  }
  /* 1.3.3 lightning: a forked, zig-zag bolt. The main channel is a midpoint-displaced polyline (17 points), drawn three
     times: a white-blue core, an electric-blue glow and a wide faint halo. Two or three forks split off it. Every ~30 ms
     the whole bolt re-strikes in a new shape and its brightness flickers, and short spark arcs crackle at both ends. */
  function newBolt() {
    const forks = [0, 1, 2].map(() => ({ core: ribbon(9, 0xeef8ff, 1), glow: ribbon(9, 0x3d9bff, 0.5), pts: Array.from({ length: 9 }, () => new THREE.Vector3()) }));
    return { core: ribbon(17, 0xffffff, 1), glow: ribbon(17, 0xffffff, 0.5), halo: ribbon(17, 0xffffff, 0.2), forks, life: 0 };
  }
  const _bu = new THREE.Vector3(), _bw = new THREE.Vector3(), _bd = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0);
  const _ou = new Float32Array(33), _ow = new Float32Array(33);
  // Fill pts (n = 2^k + 1 points) with a jagged line from a to b: each halving adds a random sideways kick, smaller each level.
  function boltPath(pts, n, ax, ay, az, bx, by, bz, amp) {
    _bd.set(bx - ax, by - ay, bz - az); const L = _bd.length() || 1; _bd.multiplyScalar(1 / L);
    _bu.crossVectors(_bd, _up); if (_bu.lengthSq() < 1e-4) _bu.set(1, 0, 0); _bu.normalize(); _bw.crossVectors(_bd, _bu);   // two sideways axes
    _ou[0] = _ow[0] = _ou[n - 1] = _ow[n - 1] = 0;                 // the ends stay pinned to the muzzle and the impact
    for (let step = n - 1, a = amp; step > 1; step >>= 1, a *= 0.55) {
      const h = step >> 1;
      for (let i = h; i < n - 1; i += step) { _ou[i] = (_ou[i - h] + _ou[i + h]) / 2 + rand(-a, a); _ow[i] = (_ow[i - h] + _ow[i + h]) / 2 + rand(-a, a); }
    }
    for (let i = 0; i < n; i++) { const t = i / (n - 1);
      pts[i].set(ax + (bx - ax) * t + _bu.x * _ou[i] + _bw.x * _ow[i], ay + (by - ay) * t + _bu.y * _ou[i] + _bw.y * _ow[i], az + (bz - az) * t + _bu.z * _ou[i] + _bw.z * _ow[i]); }
    return L;
  }
  function updateBolt(b, dt, k) {
    const B = b.B; b.jagT -= dt;
    if (!b.pts || b.jagT <= 0) {                                 // re-strike: new shape, new forks, new brightness
      b.jagT = 0.03; b.pts = b.pts || Array.from({ length: 17 }, () => new THREE.Vector3());
      const [x0, y0, z0] = b.o, [x1, y1, z1] = b.e, L = Math.hypot(x1 - x0, y1 - y0, z1 - z0);
      boltPath(b.pts, 17, x0, y0, z0, x1, y1, z1, Math.min(0.42, L * 0.11));
      b.flick = rand(0.55, 1);                                   // strobe
      b.forks.forEach((f, fi) => {
        f.on = fi < 2 || Math.random() < 0.5; if (!f.on) return;
        const j = 3 + Math.floor(Math.random() * 10), p = b.pts[j], q = b.pts[j + 2];   // split off somewhere along the bolt
        const len = Math.min(1.1, L * rand(0.12, 0.26));
        _bd.subVectors(q, p).normalize().add(new THREE.Vector3(rand(-0.9, 0.9), rand(-0.6, 0.6), rand(-0.9, 0.9))).normalize();
        boltPath(f.pts, 9, p.x, p.y, p.z, p.x + _bd.x * len, p.y + _bd.y * len, p.z + _bd.z * len, len * 0.16);
      });
      if (Math.random() < 0.35) crackle(x0, y0, z0, 1, 0.14);    // the muzzle keeps spitting arcs
      if (G.fxLight) G.fxLight.intensity = Math.max(G.fxLight.intensity, 2.6 * b.flick * k);   // the room flickers blue with it
    }
    const fk = b.flick || 1;
    layRibbon(b.core, b.pts, B.wCore * rand(0.7, 1.3)); layRibbon(b.glow, b.pts, B.wGlow * rand(0.85, 1.15)); layRibbon(b.halo, b.pts, B.wHalo);
    b.core.material.opacity = Math.min(1, k * 1.8) * fk; b.glow.material.opacity = 0.8 * k * fk; b.halo.material.opacity = 0.18 * k * fk;
    b.forks.forEach(f => {
      f.core.visible = f.glow.visible = !!f.on && k > 0.05; if (!f.on) return;
      layRibbon(f.core, f.pts, B.wCore * 0.7); layRibbon(f.glow, f.pts, B.wGlow * 0.7);
      f.core.material.opacity = Math.min(1, k * 1.5) * fk * 0.9; f.glow.material.opacity = 0.6 * k * fk;
    });
  }
  // Short electric arcs (pool of 10 four-point ribbons, ~70 ms each): at a muzzle while it charges, and at both ends of a bolt.
  function crackle(x, h, y, n, len) {
    if (!G || !G.world) return;
    G.arcs = G.arcs || [];
    for (let c = 0; c < n; c++) {
      let a = G.arcs.find(o => o.life <= 0);
      if (!a && G.arcs.length < 10) { a = { mesh: ribbon(4, 0xbfe4ff, 1), pts: Array.from({ length: 4 }, () => new THREE.Vector3()), life: 0 }; G.world.add(a.mesh); G.arcs.push(a); }
      if (!a) return;
      const d = new THREE.Vector3(rand(-1, 1), rand(-0.7, 1), rand(-1, 1)).normalize().multiplyScalar(len * rand(0.6, 1.2));
      a.pts[0].set(x, h, y);
      for (let i = 1; i < 4; i++) a.pts[i].set(x + d.x * i / 3 + rand(-0.03, 0.03), h + d.y * i / 3 + rand(-0.03, 0.03), y + d.z * i / 3 + rand(-0.03, 0.03));
      layRibbon(a.mesh, a.pts, 0.014); a.life = a.max = rand(0.05, 0.09); a.mesh.visible = true; a.mesh.material.opacity = 1;
    }
  }
  function updateArcs(dt) {
    if (!G.arcs) return;
    for (const a of G.arcs) { if (a.life <= 0) continue; a.life -= dt; a.mesh.material.opacity = Math.max(0, a.life / a.max); if (a.life <= 0) a.mesh.visible = false; }
  }
  function updateBeams(dt) {
    updateArcs(dt);
    if (!G.beams) return;
    for (const b of G.beams) {
      if (b.life <= 0) continue;
      if (b.halo) {                                              // 1.3.3 lightning bolt
        b.life -= dt; const k = Math.max(0, b.life / b.B.life);
        if (b.life <= 0) { b.core.visible = b.glow.visible = b.halo.visible = false; b.forks.forEach(f => { f.core.visible = f.glow.visible = false; }); continue; }
        updateBolt(b, dt, k); continue;
      }
      b.life -= dt; const k = Math.max(0, b.life / b.B.life);
      if (b.life <= 0) { b.core.visible = b.glow.visible = false; continue; }
      b.jagT -= dt;
      if (!b.pts || (b.B.jag && b.jagT <= 0)) {                  // lightning re-jags ~30 times a second
        b.jagT = 0.033; const n = b.B.n, pts = b.pts || Array.from({ length: 16 }, () => new THREE.Vector3());
        const [x0, y0, z0] = b.o, [x1, y1, z1] = b.e;
        for (let i = 0; i < 16; i++) {
          const t = Math.min(1, i / (n - 1)), j = (i === 0 || t >= 1) ? 0 : b.B.jag;   // ends stay pinned
          pts[i].set(x0 + (x1 - x0) * t + rand(-j, j), y0 + (y1 - y0) * t + rand(-j, j), z0 + (z1 - z0) * t + rand(-j, j));
        }
        b.pts = pts;
      }
      layRibbon(b.core, b.pts, b.B.wCore * (0.7 + 0.6 * Math.random() * (b.B.jag ? 1 : 0.2)));
      layRibbon(b.glow, b.pts, b.B.wGlow);
      b.core.material.opacity = Math.min(1, k * 1.6); b.glow.material.opacity = 0.55 * k;
    }
  }

  /* ---------- 1.3.2: radial floor shockwave (def.shockwave = { every: [min, max] s, radius, speed, dmg, charge, color }) ----------
     Now and then a walker that can see you charges for a moment (a pulsing glow under it), then slams out a
     glowing ripple ring that races across the floor. Standing in the ring as it passes hurts; jump over it,
     dash through it, or be out of range. Walls block it (no line of sight = no hit). */
  let waveTex = null;
  function waveTexture() {                                       // a bright band at the rim with two fainter ripples inside
    const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
    const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
    [[0, 0], [0.5, 0], [0.58, 0.28], [0.64, 0], [0.74, 0], [0.8, 0.42], [0.86, 0.08], [0.9, 0.95], [0.95, 0.6], [1, 0]].forEach(([o, a]) => g.addColorStop(o, 'rgba(255,255,255,' + a + ')'));
    x.fillStyle = g; x.fillRect(0, 0, 128, 128); waveTex = new THREE.CanvasTexture(c);
  }
  function startQuake(e, sw) {
    if (!waveTex) waveTexture();
    const mat = new THREE.MeshBasicMaterial({ map: waveTex, color: sw.color || 0xffa040, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false,
      polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 });
    const m = new THREE.Mesh(shadowGeo, mat); m.renderOrder = 2; m.position.set(e.x, e.z + 0.02, e.y); G.world.add(m);
    (G.waves = G.waves || []).push({ e, x: e.x, y: e.y, z: e.z, r: 0, max: sw.radius || 3.4, speed: sw.speed || 3.2, dmg: sw.dmg || 14, charge: sw.charge || 0.55, t: 0, hit: false, mesh: m });
  }
  function updateQuakes(e, sw, dt, see, dist) {                   // per walker: decide when to slam
    if (e.qT == null) e.qT = rand(2, 5);
    if (G.waves && G.waves.some(w => w.e === e && w.t < w.charge)) return;   // already charging
    e.qT -= dt;
    if (e.qT <= 0 && see && dist < (sw.radius || 3.4) + 1.5) { startQuake(e, sw); e.qT = rand((sw.every || [4, 8])[0], (sw.every || [4, 8])[1]); }
  }
  function updateWaves(dt) {
    if (!G.waves) return;
    for (let i = G.waves.length - 1; i >= 0; i--) {
      const w = G.waves[i], m = w.mesh; w.t += dt;
      if (w.t < w.charge) {                                      // charging: a pulsing glow under the walker
        if (w.e.state === 'dead') w.t = 99;
        w.x = w.e.x; w.y = w.e.y; w.z = w.e.z; m.position.set(w.x, w.z + 0.02, w.y);
        const k = w.t / w.charge; m.scale.setScalar(0.6 + 0.5 * k + Math.sin(w.t * 40) * 0.06); m.material.opacity = 0.35 + 0.6 * k;
        if (w.t + dt >= w.charge && w.e.state !== 'dead') { Sound.play('quake', distVol(w.x, w.y)); G.shake = Math.max(G.shake || 0, Math.max(0, 0.5 - Math.hypot(G.px - w.x, G.py - w.y) * 0.08)); fire('quake', { x: w.x, y: w.y, sub: w.e.sub }); }
        continue;
      }
      if (w.t > 50) { G.world.remove(m); m.material.dispose(); G.waves.splice(i, 1); continue; }   // walker died while charging
      w.r += w.speed * dt; const k = w.r / w.max;
      m.scale.setScalar(Math.max(0.01, w.r * 2 / 0.9)); m.material.opacity = Math.max(0, 1 - k * k) * 0.95;   // band sits at 90% of the texture radius
      const d = Math.hypot(G.px - w.x, G.py - w.y);
      if (!w.hit && Math.abs(d - w.r) < 0.32 && state === 'playing') {   // the ring is passing under you
        const grounded = G.onGround && Math.abs(G.pz - w.z) < 0.3, dashing = G.dashT > 0;
        if (grounded && !dashing && w.dmg > 0 && los(w.x, w.y, G.px, G.py)) { w.hit = true; damagePlayer(w.dmg * bdm(w.e), w.x, w.y); fire('quakeHit', { dmg: w.dmg }); }
        else if (d < w.r) w.hit = true;                           // cleared it (jumped / dashed): it can't hit you on the way out
      }
      if (w.r >= w.max) { G.world.remove(m); m.material.dispose(); G.waves.splice(i, 1); }
    }
  }
  let shadowTex = null;
  const shadowGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);   // flat on the floor, 1 x 1 m before scaling
  function contactShadow(def) {                                  // a soft dark disc that follows one enemy
    if (!shadowTex) {
      const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d');
      const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
      g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(0.45, 'rgba(0,0,0,0.7)'); g.addColorStop(1, 'rgba(0,0,0,0)');
      x.fillStyle = g; x.fillRect(0, 0, 64, 64); shadowTex = new THREE.CanvasTexture(c);
    }
    const floats = !!(def.hover || def.lift);                    // drones + twin-cannon troopers: softer, wider, fainter
    const mat = new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: floats ? 0.5 : 0.86,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });   // never z-fights with the floor
    const m = new THREE.Mesh(shadowGeo, mat); m.renderOrder = 1; m.frustumCulled = true;
    m.userData.size = (def.r || 0.3) * (floats ? 3.8 : 3.2) * (def.boss ? 1.25 : 1); m.userData.base = mat.opacity; m.userData.floats = floats;
    m.scale.setScalar(m.userData.size);
    return m;
  }
  function updateContactShadows() {                              // every frame: follow the body, fade with height and death
    for (const e of G.enemies) {
      const sh = e.shadow; if (!sh) continue;
      const m = e.mesh, ud = sh.userData;
      const floor = fhAt(Math.floor(m.position.x), Math.floor(m.position.z));
      const up = Math.max(0, m.position.y - floor - (ud.floats ? 0 : 0.0));   // how high the body is above the floor
      let k = Math.max(0.25, 1 - up / 3.2);                      // higher = fainter
      if (e.state === 'dead') k *= Math.max(0, 1 - Math.max(0, e.deadT - 1.2) / 1.5);   // corpses lose it after ~3 s
      sh.visible = m.visible !== false && k > 0.02 && (e.fade == null || e.fade > 0.05);
      sh.position.set(m.position.x, floor + 0.012, m.position.z);
      sh.scale.setScalar(ud.size * (1 + up * 0.22));            // and a little wider/softer
      sh.material.opacity = ud.base * k * (e.fade != null ? e.fade : 1);
    }
  }
  const FX_KINDS = { pulse: 1, redring: 1, plasma: 1, rocket: 1, law: 1, palm: 1 };   // shots that glow enough to light walls
  function updateLightFx(dt) {
    const T = G.fxLight;
    if (T.intensity <= 1.25 || G.fxTravelOn) {                  // idle, or already ours (explosions set 4–7 and take over)
      G.fxTravelOn = false;
      let shot = null, sd = 400;                                 // nearest glowing shot within 20 m
      for (const p of G.projectiles) {
        if (!FX_KINDS[p.kind] || !p.mesh) continue;
        const d = (p.x - G.px) * (p.x - G.px) + (p.y - G.py) * (p.y - G.py); if (d < sd) { sd = d; shot = p; }
      }
      if (shot) {                                                // the shot carries its colour down the corridor
        T.position.copy(shot.mesh.position); T.color.setHex(shot.color || 0x4fe8ff); T.distance = 3.2;
        T.intensity = 1.2; G.fxTravelOn = true;
      } else {                                                   // otherwise: the nearest living thruster flickers on the floor
        let best = null, bd = 144;
        for (const e of G.enemies) {
          if (e.state === 'dead' || !e.mesh.userData.jets) continue;
          const d = (e.x - G.px) * (e.x - G.px) + (e.y - G.py) * (e.y - G.py); if (d < bd) { bd = d; best = e; }
        }
        if (best) {
          best.mesh.userData.jets[0].getWorldPosition(T.position); T.position.y -= 0.25; T.color.setHex(0xff6a2a); T.distance = 2.8;
          T.intensity = 0.9 + Math.sin(G.time * 31) * 0.12 + Math.sin(G.time * 17.3) * 0.1; G.fxTravelOn = true;
        }                                                        // nothing to follow: the normal fade below takes it to 0
      }
    }
    G.muzzle.intensity = Math.max(0, G.muzzle.intensity - dt * 18);   // 1.5.3: muzzle flash fades a bit faster so it reads as a snap, not a blob
  }
  function spawnProj(owner, kind, x, y, z, dx, dy, dz, speed, dmg, splash) {
    const ring = (!!opts.ringShots && owner === 'player' && kind === 'pulse') || kind === 'redring';   // Pro's cyan rings, or a trooper's crimson ring
    if (ring && !ringGeo) ringGeo = new THREE.TorusGeometry(0.07, 0.014, 6, 18);  // made once, reused by every ring
    const color = kind === 'redring' ? 0xff2436 : ring ? 0x4fe8ff : kind === 'plasma' ? 0x7cff4f : kind === 'bullet' ? 0xffc23a : kind === 'pulse' ? 0x38bdf8 : kind === 'rocket' ? 0xffa040 : kind === 'palm' ? 0xffcc55 : 0xff3b1f;
    const fxR = kind === 'rocket' && opts.fx15 !== false;   // 1.5.0: a deep orange rocket head (the pale one bloomed to a white ball)
    const pm = projMats(fxR ? 0xff5a14 : color); if (fxR) { pm.core.opacity = 0.7; pm.halo.opacity = 0.14; }
    const mesh = new THREE.Mesh(ring ? ringGeo : projGeo, pm.core);
    const baseScale = kind === 'bullet' ? 0.8 : kind === 'rocket' ? (fxR ? 1.1 : 1.6) : kind === 'palm' ? 2.1 : kind === 'plasma' ? 1.3 : kind === 'pulse' ? 1.15 : 1.1;
    mesh.userData.baseScale = baseScale;
    mesh.scale.setScalar(baseScale);
    const halo = new THREE.Mesh(ring ? ringGeo : projGeo, pm.halo); halo.scale.setScalar(ring ? 1.35 : kind === 'pulse' ? 1.7 : 2.6); mesh.add(halo);
    mesh.position.set(x, z, y);
    if (ring) { mesh.lookAt(x + dx, z + dz, y + dy); mesh.userData.ring = true; }  // face the ring along its flight path (world is x, z-up, y)
    // Keep the mesh small near the camera so an additive halo (player pulse or incoming bolt)
    // doesn't read as a white cube on the first-person gun.
    scaleProjMesh(mesh, baseScale, x, y, z);
    G.scene.add(mesh);
    G.projectiles.push({ owner, kind, x, y, z, vx: dx * speed, vy: dy * speed, vz: dz * speed, dmg, splash, mesh, life: 5, baseScale, color });   // colour: 1.6.1 travelling light
  }
  function updateProjectiles(dt) {
    for (let i = G.projectiles.length - 1; i >= 0; i--) {
      const p = G.projectiles[i]; let hit = false;
      const steps = Math.max(3, Math.ceil(Math.hypot(p.vx, p.vy, p.vz) * dt / 0.12)); // sub-steps so fast shots don't skip thin targets
      for (let s = 0; s < steps && !hit; s++) {
        p.x += p.vx * dt / steps; p.y += p.vy * dt / steps; p.z += p.vz * dt / steps;
        const cx = Math.floor(p.x), cy = Math.floor(p.y);
        const ct = (G.L.ceil[cy * G.W + cx] || G.L.props.ceilTex); const zMax = ct === 'sky' ? 12 : G.L.props.wallH;
        if (solid(cx, cy) || p.z < fhAt(cx, cy) || p.z > zMax) hit = true;
        if (p.owner === 'player') {
          for (const e of G.enemies) { if (e.state === 'dead') continue; const base = e.z + (e.def.hover ? e.def.hover - 0.22 : 0) + liftOf(e.def), top = base + (e.def.hover ? 0.44 : e.def.h); if (Math.hypot(e.x - p.x, e.y - p.y) < e.def.r + 0.06 && p.z > base && p.z < top) { if (!p.splash) damageEnemy(e, p.dmg, true); hit = true; break; } }
          for (const pr of G.props) if (!pr.dead && pr.r > 0 && Math.abs(pr.x - p.x) < pr.r && Math.abs(pr.y - p.y) < pr.r && p.z < pr.z + 1) { if (pr.hp && !p.splash) damageProp(pr, p.dmg); hit = true; }
          // 1.3.0: rockets hit other players' bodies too (the blast sends the damage)
          if (p.splash && remoteBodyAt(p.x, p.y, p.z, 0.08)) hit = true;   // rocket body hit; co-op damage is refused on the boom path
        } else if (Math.hypot(G.px - p.x, G.py - p.y) < PLAYER_R + 0.08 && p.z > G.pz - 0.05 && p.z < G.pz + 0.8) { if (p.owner !== 'remote' && !p.splash) damagePlayer(p.dmg, p.x, p.y); if (p.owner !== 'remote' || p.splash) hit = true; }
      }
      p.life -= dt;
      if (p.kind === 'rocket' || p.kind === 'law') rocketTrail(p, dt);
      if (hit || p.life <= 0) {
        if (p.splash) explode(p.x - p.vx * 0.01, p.y - p.vy * 0.01, p.z, p.owner === 'remote' ? 0 : p.dmg, p.splash, p.owner, 'r');
        else { sparks(p.x, p.z, p.y, 8, p.kind === 'plasma' ? 0x7cff4f : 0xff6a30);
          fire('impact', { x: p.x, y: p.y, z: p.z, nx: 0, ny: 1, tex: (G.L.wall[Math.floor(p.y) * G.W + Math.floor(p.x)] || G.L.props.floorTex || 'concrete'), wall: true }); }
        G.scene.remove(p.mesh); G.projectiles.splice(i, 1); continue;
      }
      if (p.vis) p.mesh.position.set(p.vis.x, p.vis.z, p.vis.y); else p.mesh.position.set(p.x, p.z, p.y);
      scaleProjMesh(p.mesh, p.baseScale || p.mesh.userData.baseScale || 1, p.x, p.y, p.z);
    }
    updateGrenades(dt);
    updateContactShadows(); updateLightFx(dt); updateTracers(dt); updateBeams(dt); updateWaves(dt);   // 1.6.1 (+ 1.3.2 tracers, beams, waves): runs wherever the game logic steps
  }
  /* ---------- 1.3.0: sidewinder rocket trail ----------
     The rocket's drawn position corkscrews around its true flight line (hits still use the
     true line). Smoke puffs are dropped every few cm of travel, so a long hallway gets one
     continuous spiral that grows, drifts and fades over ~3.5 s. */
  function rocketTrail(p, dt) {
    const law = p.kind === 'law';
    if (p.seed == null) { p.seed = Math.random() * 6.283; p.t = 0; p.emit = 0; p.last = null; }
    p.t += dt;
    const sp = Math.hypot(p.vx, p.vy, p.vz) || 1, dx = p.vx / sp, dy = p.vy / sp, dz = p.vz / sp;
    // basis around the flight line (map x,y + height z)
    let ux = -dy, uy = dx, uz = 0; const ul = Math.hypot(ux, uy) || 1; ux /= ul; uy /= ul;
    const vx = uy * dz - uz * dy, vy = uz * dx - ux * dz, vz = ux * dy - uy * dx;
    const r = (law ? 0.085 : 0.06) * Math.min(1, p.t * 5) * (1 + 0.4 * Math.sin(p.t * 7.3 + p.seed * 2));
    const a = p.t * (law ? 17 : 12) + p.seed, ca = Math.cos(a) * r, sa = Math.sin(a) * r;
    const vis = { x: p.x + ux * ca + vx * sa, y: p.y + uy * ca + vy * sa, z: p.z + uz * ca + vz * sa };
    const last = p.last || vis;
    p.emit += sp * dt;
    const step = 0.09;
    while (p.emit >= step) {
      p.emit -= step; const f = 1 - p.emit / (sp * dt || 1);
      const ex = last.x + (vis.x - last.x) * f, ey = last.y + (vis.y - last.y) * f, ez = last.z + (vis.z - last.z) * f;
      { const c = opts.fx15 !== false ? rand(0.16, 0.24) : rand(0.36, 0.5); addPuff(ex, ez, ey, rand(-0.06, 0.06), rand(0.02, 0.12), rand(-0.06, 0.06), rand(3.0, 4.2), 0.12, law ? 0.9 : 0.75, c, c * 0.97, c * 0.92, 0.58, 0.9, 0.05, false); }
    }
    // flame glow at the nozzle
    if (opts.fx15 !== false) addPuff(vis.x - dx * 0.12, vis.z - dz * 0.12, vis.y - dy * 0.12, 0, 0, 0, 0.09, law ? 0.26 : 0.2, 0.06, 1, 0.38, 0.08, 0.6, 0, 0, true);   // 1.5.0: a smaller orange nozzle flame, not a white ball
    else addPuff(vis.x - dx * 0.12, vis.z - dz * 0.12, vis.y - dy * 0.12, 0, 0, 0, 0.09, law ? 0.34 : 0.26, 0.08, 1, 0.62, 0.2, 1, 0, 0, true);
    if (Math.random() < 0.35) sparks(vis.x - dx * 0.15, vis.z - dz * 0.15, vis.y - dy * 0.15, 1, 0xffa040);
    if (p.mesh.children[0]) p.mesh.children[0].scale.setScalar((law ? 3.4 : 2.8) * (opts.fx15 !== false ? 0.6 : 1) * (0.85 + Math.random() * 0.3));
    p.vis = vis; p.last = vis;
  }
  /* ---------- 1.3.0: soft smoke / fire puffs (one draw call, sized points) ---------- */
  const PUFF_N = 1400;     // long hallway trails need room for ~4 s of puffs
  function makePuffs(scene) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(PUFF_N * 3), 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(new Float32Array(PUFF_N), 1));
    geo.setAttribute('aCol', new THREE.BufferAttribute(new Float32Array(PUFF_N * 4), 4));
    const mk = (additive) => new THREE.ShaderMaterial({
      uniforms: { uTex: { value: puffTexture() }, uScale: { value: 400 }, uMaxPx: { value: 256 }, fogColor: { value: new THREE.Color(scene.fog ? scene.fog.color : 0x000000) }, fogDensity: { value: scene.fog ? scene.fog.density : 0 } },
      vertexShader: 'attribute float aSize; attribute vec4 aCol; varying vec4 vCol; varying float vFog; uniform float uScale; uniform float uMaxPx; uniform float fogDensity;\n' +
        'void main(){ vCol = aCol; vec4 mv = modelViewMatrix * vec4(position, 1.0); float d = max(0.05, -mv.z); vCol.a *= smoothstep(0.3, 1.3, d); gl_PointSize = vCol.a < 0.004 ? 0.0 : min(uMaxPx, aSize * uScale / d); gl_Position = projectionMatrix * mv; vFog = 1.0 - exp(-fogDensity * fogDensity * d * d); }',
      fragmentShader: 'uniform sampler2D uTex; uniform vec3 fogColor; varying vec4 vCol; varying float vFog;\n' +
        'void main(){ vec4 t = texture2D(uTex, gl_PointCoord); float a = vCol.a * t.a; if (a < 0.01) discard; gl_FragColor = vec4(mix(vCol.rgb, fogColor, vFog), a * (1.0 - vFog * 0.6)); }',
      transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending
    });
    const smokePts = new THREE.Points(geo, mk(false)); smokePts.frustumCulled = false; scene.add(smokePts);
    const geo2 = geo.clone(); const firePts = new THREE.Points(geo2, mk(true)); firePts.frustumCulled = false; firePts.renderOrder = 2; scene.add(firePts);
    return { smoke: { pts: smokePts, list: [] }, fire: { pts: firePts, list: [] } };
  }
  // fire=true puffs are additive (flame, glow); others are normal-blended smoke.
  function addPuff(x, z, y, vx, vz, vy, life, s0, s1, r, g, b, a, drag, rise, fireP) {
    if (!G || !G.puffs) return;
    const P = fireP ? G.puffs.fire : G.puffs.smoke, cap = fireP ? 260 : PUFF_N;
    if (P.list.length >= cap) P.list.shift();
    P.list.push({ x, y, z, vx, vy, vz, life, max: life, s0, s1, r, g, b, a, drag: drag || 0, rise: rise || 0 });
  }
  function updatePuffs(dt) {
    if (!G.puffs) return;
    const scale = renderer.domElement.height / (2 * Math.tan(camera.fov * Math.PI / 360));
    [G.puffs.smoke, G.puffs.fire].forEach(P => {
      const geo = P.pts.geometry, pos = geo.attributes.position, sz = geo.attributes.aSize, col = geo.attributes.aCol;
      P.pts.material.uniforms.uScale.value = scale;
      // cap on-screen puff size (fill-rate guard for phones and software GL); near-camera puffs fade out in the shader
      P.pts.material.uniforms.uMaxPx.value = Math.max(48, renderer.domElement.height * 0.3);
      let n = 0;
      for (let i = P.list.length - 1; i >= 0; i--) { const q = P.list[i]; q.life -= dt; if (q.life <= 0) { P.list.splice(i, 1); continue; }
        const k = Math.exp(-q.drag * dt); q.vx *= k; q.vy *= k; q.vz = q.vz * k + q.rise * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; }
      for (const q of P.list) {
        const age = 1 - q.life / q.max;                       // 0 → 1
        const fade = age < 0.08 ? age / 0.08 : Math.pow(1 - age, 1.6);
        pos.setXYZ(n, q.x, q.z, q.y); sz.setX(n, q.s0 + (q.s1 - q.s0) * Math.sqrt(age));
        const dark = q.s1 > q.s0 && q.r > 0.9 ? 1 - age * 0.7 : 1;   // fire cools to dark red
        col.setXYZW(n, q.r * dark, q.g * dark * dark, q.b * dark, q.a * fade); n++;
        if (n >= PUFF_N) break;
      }
      geo.setDrawRange(0, n); pos.needsUpdate = sz.needsUpdate = col.needsUpdate = true;
    });
  }
  /* ---------- 1.3.0: scorch marks (small pool, floor only) ---------- */
  // Scorch marks: at most SCORCH_MAX meshes per level; past that the oldest one is moved (no new objects).
  const SCORCH_MAX = 20;
  function scorchMesh(wall) {
    const F = fxShared(); let m;
    if (G.scorches.length >= SCORCH_MAX) { m = G.scorches.shift(); m.material = wall ? F.scorchWall : F.scorchFloor; }
    else { m = new THREE.Mesh(F.plane, wall ? F.scorchWall : F.scorchFloor); G.scene.add(m); }
    m.rotation.set(0, 0, 0); G.scorches.push(m); return m;
  }
  function scorch(x, y, z, rad) {
    const cx = Math.floor(x), cy = Math.floor(y); if (solid(cx, cy)) return;
    const fh = fhAt(cx, cy);
    // Blast against a wall: burn mark on the wall face it hit.
    const faces = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(d => solid(Math.floor(x + d[0] * 0.35), Math.floor(y + d[1] * 0.35)));
    if (faces.length) {
      const d = faces[0], wm = scorchMesh(true);
      const wx = d[0] ? (d[0] > 0 ? Math.floor(x + 0.35) - 0.006 : Math.floor(x - 0.35) + 1.006) : x, wy = d[1] ? (d[1] > 0 ? Math.floor(y + 0.35) - 0.006 : Math.floor(y - 0.35) + 1.006) : y;
      wm.rotation.y = d[0] ? -d[0] * Math.PI / 2 : (d[1] > 0 ? Math.PI : 0); wm.rotation.z = Math.random() * 6.28; wm.scale.setScalar(rad * 0.75);
      wm.position.set(wx, Math.max(fh + rad * 0.3, Math.min(z, G.L.props.wallH - rad * 0.3)), wy);
    }
    if (z - fh > 0.75) return;
    const m = scorchMesh(false);
    m.rotation.x = -Math.PI / 2; m.rotation.z = Math.random() * 6.28; m.scale.setScalar(rad * 1.1); m.position.set(x, fh + 0.012, y);
  }
  /* ---------- 1.3.0: grenades ---------- */
  function throwGrenade() {
    if (!G || state !== 'playing' || G.nades <= 0 || G.nadeCd > 0 || G.hp <= 0) return false;
    G.nades--; G.nadeCd = 0.7;
    const cp = Math.cos(G.pitch), cyaw = Math.cos(G.yaw), syaw = Math.sin(G.yaw);
    const x = G.px + cyaw * 0.35, y = G.py + syaw * 0.35, z = G.pz + EYE - 0.1;
    const vx = cyaw * cp * GRENADE.speed + G.vx * 0.5, vy = syaw * cp * GRENADE.speed + G.vy * 0.5, vz = 2.2 + Math.sin(G.pitch) * GRENADE.speed;
    spawnGrenade('player', x, y, z, vx, vy, vz);
    Sound.play('wrench', 0.6);
    fire('grenade', { x, y, z, vx, vy, vz });
    return true;
  }
  function spawnGrenade(owner, x, y, z, vx, vy, vz) {
    const g = new THREE.Group();
    const F = fxShared();
    const body = new THREE.Mesh(F.nadeGeo, mat(0x3d4a26, { metal: 0.3, rough: 0.7 })); body.scale.y = 1.25; g.add(body);
    const led = new THREE.Mesh(F.ledGeo, F.ledMat); led.position.y = 0.07; g.add(led);
    g.position.set(x, z, y); G.scene.add(g);
    // hard cap on live grenades: the oldest one goes off now instead of piling up
    while (G.grenades.length >= 16) { const o = G.grenades.shift(); G.scene.remove(o.mesh); explode(o.x, o.y, o.z + 0.1, o.owner === 'remote' ? 0 : GRENADE.dmg, GRENADE.rad, o.owner, 'g'); }
    const gr = { owner, x, y, z, vx, vy, vz, fuse: GRENADE.fuse + (owner === 'remote' ? 0.15 : 0), mesh: g, led, bounces: 0 };
    G.grenades.push(gr); return gr;
  }
  // Is a remote player's body at this map point? (for rockets and grenades)
  function remoteBodyAt(x, y, z, pad) {
    for (const r of remotes) { if (!r || r._gone || !r.mesh || !r.mesh.visible) continue; const rz = r.z || 0;
      if (Math.hypot((r.x || 0) - x, (r.y || 0) - y) < PLAYER_R + pad && z > rz - 0.05 && z < rz + 0.85) return r; }
    return null;
  }
  // Fireball pool: at most FB_MAX of each kind at once (oldest is recycled); meshes + materials made once per level.
  const FB_MAX = 10;
  function fireball(core, x, z, y, rad) {
    const F = fxShared(); let f = G.fbPool.find(f => !f.on && f.core === core);
    if (!f && G.fbPool.filter(f => f.core === core).length < FB_MAX) {
      const m = new THREE.Mesh(core ? F.coreGeo : F.fbGeo, new THREE.MeshBasicMaterial(Object.assign({ color: opts.fx15 !== false ? (core ? 0xff5a12 : 0xa8280a) : (core ? 0xfff0c0 : 0xffa040), opacity: 1 }, F.add)));
      m.visible = false; G.scene.add(m); f = { mesh: m, core, on: false, t: 0, rad: 1, t0: 0 }; G.fbPool.push(f);
    }
    if (!f) f = G.fbPool.filter(f => f.core === core).sort((a, b) => a.t0 - b.t0)[0];
    f.on = true; f.t = 0; f.rad = rad; f.t0 = G.time; f.mesh.visible = true; f.mesh.position.set(x, z, y); f.mesh.scale.setScalar(1);
    f.mesh.material.opacity = opts.fx15 !== false ? (core ? 0.4 : 0.35) : (core ? 1 : 0.9);
  }
  // 1.5.0 effects: expanding shockwave ring, tumbling debris chunks and a fire sprite (all pooled; procedural textures, no downloads).
  const RING_GEO = new THREE.RingGeometry(0.62, 1, 48), CHUNK_GEO = new THREE.BoxGeometry(1, 1, 1);
  function shockRing(x, y, z, rad, color, dur, vertical) {
    G.rings = G.rings || []; let r = G.rings.find(q => !q.on);
    if (!r) { if (G.rings.length >= 8) r = G.rings.slice().sort((a, b) => a.t0 - b.t0)[0]; else { const m = new THREE.Mesh(RING_GEO, new THREE.MeshBasicMaterial({ color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); G.scene.add(m); r = { mesh: m }; G.rings.push(r); } }
    r.on = true; r.t = 0; r.t0 = G.time; r.dur = dur; r.rad = rad; r.mesh.visible = true; r.mesh.material.color.setHex(color); r.mesh.position.set(x, z, y);
    if (vertical) r.mesh.rotation.set(0, Math.PI / 2 - G.yaw, 0); else r.mesh.rotation.set(-Math.PI / 2, 0, 0);
    r.mesh.scale.setScalar(0.1);
  }
  function debris(x, y, z, n, rad) {
    G.debris = G.debris || [];
    if (!G.debrisMat) G.debrisMat = [new THREE.MeshBasicMaterial({ color: 0x15120f, fog: true }), new THREE.MeshBasicMaterial({ color: 0x221c17, fog: true }), new THREE.MeshBasicMaterial({ color: 0x7a2a0c, fog: true })];   // unlit: never flare white in the blast light
    for (let i = 0; i < n; i++) {
      let d = G.debris.find(q => !q.on);
      if (!d) { if (G.debris.length >= 36) d = G.debris.slice().sort((a, b) => a.t0 - b.t0)[0]; else { const m = new THREE.Mesh(CHUNK_GEO, G.debrisMat[i % 3]); G.scene.add(m); d = { mesh: m }; G.debris.push(d); } }
      const a = rand(0, 6.283), sp = rand(1.5, 4.2) * Math.min(1.4, rad / 1.6), sz = rand(0.018, 0.05);
      Object.assign(d, { on: true, t0: G.time, life: rand(1.6, 2.6), x, y, z: z + 0.1, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, vz: rand(2.2, 5), rx: rand(-12, 12), ry: rand(-12, 12), sz, hot: i % 3 === 2 });
      d.mesh.visible = true; d.mesh.scale.set(sz, sz * rand(0.5, 1), sz * rand(0.7, 1.6));
    }
  }
  let _fireTex = null;
  function fireTex() {
    if (_fireTex) return _fireTex;
    const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
    for (let i = 0; i < 70; i++) { const a = rand(0, 6.283), r = Math.pow(Math.random(), 0.7) * 40, cx = 64 + Math.cos(a) * r, cy = 64 + Math.sin(a) * r, rr = rand(10, 28);
      const g = x.createRadialGradient(cx, cy, 0, cx, cy, rr); const h = 1 - r / 48;
      g.addColorStop(0, `rgba(255,${(110 + 70 * h) | 0},${(30 * h) | 0},${(0.3 + 0.35 * h).toFixed(2)})`); g.addColorStop(0.5, `rgba(220,${(50 + 50 * h) | 0},10,${(0.2 * h + 0.06).toFixed(2)})`); g.addColorStop(1, 'rgba(90,10,0,0)');   // orange core, red edge: never white
      x.fillStyle = g; x.fillRect(0, 0, 128, 128); }
    _fireTex = new THREE.CanvasTexture(c); return _fireTex;
  }
  function fireSprite(x, y, z, rad) {
    G.fsp = G.fsp || []; let f = G.fsp.find(q => !q.on);
    if (!f) { if (G.fsp.length >= 6) f = G.fsp.slice().sort((a, b) => a.t0 - b.t0)[0]; else { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: fireTex(), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); G.scene.add(sp); f = { sp }; G.fsp.push(f); } }
    f.on = true; f.t = 0; f.t0 = G.time; f.rad = rad; f.sp.visible = true; f.sp.position.set(x, z + 0.15, y); f.sp.material.rotation = rand(0, 6.283); f.sp.scale.setScalar(rad * 0.6);
  }
  function updateFx15(dt) {
    if (G.rings) for (const r of G.rings) if (r.on) { r.t += dt; const k = r.t / r.dur; if (k >= 1) { r.on = false; r.mesh.visible = false; continue; } const e = 1 - Math.pow(1 - k, 3); r.mesh.scale.setScalar(r.rad * (0.2 + 0.8 * e)); r.mesh.material.opacity = (1 - k) * (1 - k) * 0.6; }
    if (G.fsp) for (const f of G.fsp) if (f.on) { f.t += dt; const k = f.t / 0.55; if (k >= 1) { f.on = false; f.sp.visible = false; continue; } f.sp.scale.setScalar(f.rad * (0.6 + 1.5 * (1 - Math.pow(1 - k, 2)))); f.sp.material.opacity = 0.45 * (1 - k * k); f.sp.position.y += dt * 0.5; }
    if (G.debris) for (const d of G.debris) if (d.on) {
      const age = G.time - d.t0; if (age > d.life) { d.on = false; d.mesh.visible = false; continue; }
      d.vz -= 9.8 * dt; let nx = d.x + d.vx * dt, ny = d.y + d.vy * dt;
      if (solid(Math.floor(nx), Math.floor(d.y))) { d.vx *= -0.4; nx = d.x; } if (solid(Math.floor(d.x), Math.floor(ny))) { d.vy *= -0.4; ny = d.y; }
      d.x = nx; d.y = ny; d.z += d.vz * dt; const gz = fhAt(Math.floor(d.x), Math.floor(d.y)) + d.sz * 0.5;
      if (d.z < gz) { d.z = gz; if (d.vz < -1) { d.vz *= -0.35; d.vx *= 0.6; d.vy *= 0.6; d.rx *= 0.5; d.ry *= 0.5; } else { d.vz = 0; d.vx *= 0.85; d.vy *= 0.85; d.rx *= 0.8; d.ry *= 0.8; } }
      d.mesh.position.set(d.x, d.z, d.y); d.mesh.rotation.x += d.rx * dt; d.mesh.rotation.y += d.ry * dt;
      const fade = d.life - age < 0.4 ? (d.life - age) / 0.4 : 1; d.mesh.scale.y = d.sz * fade;
      if (d.hot && age < 0.9 && Math.random() < dt * 14) addParticle(d.x, d.z, d.y, 0, 0.3, 0, 0.3, new THREE.Color(0xff7a20), 0);   // smouldering chunks trail embers
    }
  }
  function updateGrenades(dt) {
    if (G.nadeCd > 0) G.nadeCd -= dt;
    for (let i = G.grenades.length - 1; i >= 0; i--) {
      const q = G.grenades[i]; q.fuse -= dt;
      const steps = 3, h = dt / steps;
      for (let s = 0; s < steps; s++) {
        q.vz -= GRAV * h;
        const nx = q.x + q.vx * h, ny = q.y + q.vy * h;
        const blockedAt = (x, y) => solid(Math.floor(x), Math.floor(y)) || fhAt(Math.floor(x), Math.floor(y)) - q.z > 0.12;
        if (blockedAt(nx + Math.sign(q.vx) * 0.05, q.y)) { q.vx = -q.vx * 0.5; q.bounces++; if (Math.abs(q.vx) > 0.8) Sound.play('step', distVol(q.x, q.y) * 0.6); } else q.x = nx;
        if (blockedAt(q.x, ny + Math.sign(q.vy) * 0.05)) { q.vy = -q.vy * 0.5; q.bounces++; if (Math.abs(q.vy) > 0.8) Sound.play('step', distVol(q.x, q.y) * 0.6); } else q.y = ny;
        // bounce off player bodies (other players for my grenades, me for theirs)
        const body = q.owner === 'remote' ? (Math.hypot(G.px - q.x, G.py - q.y) < PLAYER_R + 0.06 && q.z > G.pz - 0.05 && q.z < G.pz + 0.85 ? { x: G.px, y: G.py } : null) : remoteBodyAt(q.x, q.y, q.z, 0.06);
        if (body && !q.hitBody) { const bx = q.x - body.x, by = q.y - body.y, bl = Math.hypot(bx, by) || 1, dot = (q.vx * bx + q.vy * by) / bl;
          if (dot < 0) { q.vx = (q.vx - 2 * dot * bx / bl) * 0.35; q.vy = (q.vy - 2 * dot * by / bl) * 0.35; q.bounces++; q.hitBody = 0.25; } }
        if (q.hitBody) { q.hitBody -= h; if (q.hitBody <= 0) q.hitBody = 0; }
        const ground = fhAt(Math.floor(q.x), Math.floor(q.y));
        q.z += q.vz * h;
        if (q.z < ground + 0.055) {
          q.z = ground + 0.055;
          if (q.vz < -1.2) { q.vz = -q.vz * 0.42; q.vx *= 0.75; q.vy *= 0.75; q.bounces++; Sound.play('step', distVol(q.x, q.y) * 0.5); }
          else { q.vz = 0; const f = Math.exp(-4 * h); q.vx *= f; q.vy *= f; }
        }
        const top = G.L.props.wallH - 0.06; if (q.z > top) { q.z = top; q.vz = -Math.abs(q.vz) * 0.4; }
      }
      q.mesh.position.set(q.x, q.z, q.y); q.mesh.rotation.x += Math.hypot(q.vx, q.vy) * dt * 3;
      q.led.visible = (q.fuse * (q.fuse < 1 ? 8 : 3)) % 1 > 0.5;
      if (q.fuse <= 0) {
        G.scene.remove(q.mesh); G.grenades.splice(i, 1);
        explode(q.x, q.y, q.z + 0.1, q.owner === 'remote' ? 0 : q.dmg != null ? q.dmg : GRENADE.dmg, GRENADE.rad, q.owner, 'g');
      }
    }
  }
  /* ---------- 1.3.0: another player's rocket / grenade / blast (multiplayer, effects only) ---------- */
  function remoteFx(m) {
    if (!G || !m) return;
    if (m.t === 'p') {
      if (m.kind === 'palm') {
        spawnProj('remote', 'palm', m.x, m.y, m.z, m.dx, m.dy, m.dz, 7.5, 0, 0);
        Sound.play('bolt', distVol(m.x, m.y));
      } else {
        const w = WEAPON_DEFS.find(d => d.proj === m.kind && d.splash); if (!w) return;
        spawnProj('remote', m.kind, m.x, m.y, m.z, m.dx, m.dy, m.dz, w.speed, 0, w.splash);
        Sound.play('rocket', distVol(m.x, m.y));
      }
    } else if (m.t === 'w' || m.t === 'u' || m.t === 's') {
      applyBossFx(m);
    } else if (m.t === 'g') {
      spawnGrenade('remote', m.x, m.y, m.z, m.vx, m.vy, m.vz);
    } else if (m.t === 'b') {
      if (m.src === 'b') { const pr = G.props.find(p => p.hp && !p.dead && Math.hypot(p.x - m.x, p.y - m.y) < 0.7); if (pr) { pr.dead = true; pr.mesh.visible = false; } }
      // drop our own copy of their rocket / grenade near the blast
      for (let i = G.projectiles.length - 1; i >= 0; i--) { const p = G.projectiles[i]; if (p.owner === 'remote' && Math.hypot(p.x - m.x, p.y - m.y) < 1.6) { G.scene.remove(p.mesh); G.projectiles.splice(i, 1); } }
      for (let i = G.grenades.length - 1; i >= 0; i--) { const q = G.grenades[i]; if (q.owner === 'remote' && Math.hypot(q.x - m.x, q.y - m.y) < 1.6) { G.scene.remove(q.mesh); G.grenades.splice(i, 1); } }
      const dup = G.fxBooms.some(b => G.time - b.t < 1.2 && Math.hypot(b.x - m.x, b.y - m.y) < 2.2);
      if (!dup) explode(m.x, m.y, m.z, 0, m.rad || 2, 'remote', m.src);
    }
  }
  /* ---------- particles ---------- */
  function sparks(x, z, y, n, color) { const c = new THREE.Color(color); for (let i = 0; i < n; i++) addParticle(x, z, y, rand(-2.6, 2.6), rand(0.4, 3.1), rand(-2.6, 2.6), rand(0.12, 0.38), c, 11); }   // 1.5.3: thinner, faster impact sparks
  function smoke(x, z, y, n) { const c = new THREE.Color(0x30302c); for (let i = 0; i < n; i++) addParticle(x + rand(-.1, .1), z, y + rand(-.1, .1), rand(-.3, .3), rand(0.2, 0.8), rand(-.3, .3), rand(0.6, 1.4), c, -0.5); }
  function addParticle(x, z, y, vx, vz, vy, life, color, grav) { const P = G.particles; if (P.list.length >= P.N) P.list.shift(); P.list.push({ x, y, z, vx, vy, vz, life, max: life, color, grav }); }
  function updateParticles(dt) {
    const P = G.particles, pos = P.pts.geometry.attributes.position, col = P.pts.geometry.attributes.color;
    let n = 0;
    for (let i = P.list.length - 1; i >= 0; i--) { const p = P.list[i]; p.life -= dt; if (p.life <= 0) { P.list.splice(i, 1); continue; } p.vz -= p.grav * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; if (p.z < 0) { p.z = 0; p.vz *= -0.3; } }
    const cxp = camera.position.x, cyp = camera.position.y, czp = camera.position.z;   // 1.5.0: sparks right at the lens would draw as big flat squares: hide those
    for (const p of P.list) { const k = p.life / p.max; const ddx = p.x - cxp, ddy = p.z - cyp, ddz = p.y - czp;
      if (ddx * ddx + ddy * ddy + ddz * ddz < 0.81 || p.color.r + p.color.g + p.color.b < 0.4) continue;   // at the lens, or dark smoke motes (invisible when additive)
      const sp = Math.hypot(p.vx, p.vy, p.vz) || 1, L = Math.min(0.14, 0.02 + sp * 0.025) * (0.4 + 0.6 * k);   // faster = longer streak, shrinking as it dies
      pos.setXYZ(n, p.x, p.z, p.y); col.setXYZ(n, p.color.r * k, p.color.g * k, p.color.b * k); n++;
      pos.setXYZ(n, p.x - p.vx / sp * L, p.z - p.vz / sp * L, p.y - p.vy / sp * L); col.setXYZ(n, p.color.r * k * 0.15, p.color.g * k * 0.1, p.color.b * k * 0.05); n++; }
    P.pts.geometry.setDrawRange(0, n); pos.needsUpdate = true; col.needsUpdate = true;
    for (let i = G.fireballs.length - 1; i >= 0; i--) { const f = G.fireballs[i]; f.t += dt; f.mesh.scale.setScalar(1 + f.t * f.rad * 5); f.mesh.material.opacity = Math.max(0, 0.9 - f.t * 2.4); if (f.t > 0.4) { G.scene.remove(f.mesh); f.mesh.geometry.dispose(); f.mesh.material.dispose(); G.fireballs.splice(i, 1); } }
    for (const f of G.fbPool) if (f.on) { f.t += dt; f.mesh.scale.setScalar(1 + f.t * f.rad * 5); f.mesh.material.opacity = Math.max(0, (opts.fx15 !== false ? (f.core ? 0.4 : 0.35) : (f.core ? 1 : 0.9)) - f.t * 2.4); if (f.t > 0.4) { f.on = false; f.mesh.visible = false; } }
    G.fxLight.intensity = Math.max(0, G.fxLight.intensity - dt * 10);
    updateFx15(dt);
    updatePuffs(dt);
    if (G.water && G.water.uniforms) G.water.uniforms.uTime.value = G.time;
  }

  /* =====================================================================
     ENEMY AI:  idle -> (sees/hears you) -> chase -> attack -> chase ...
                 pain = short stagger when hit, dead = falls over.
     Path finding uses a "flow field": a breadth-first search from the
     player's cell gives every cell its walking distance to you; enemies
     simply step to the neighbor cell with a smaller number.
     ===================================================================== */
  function updateFlow(dt) {
    G.flowT -= dt; const pc = Math.floor(G.py) * G.W + Math.floor(G.px);
    if (G.flow && pc === G.flowCell && G.flowT > 0) return;
    G.flowT = 0.5; G.flowCell = pc;
    const W = G.W, n = W * G.H, dist = G.flow || new Int32Array(n); dist.fill(-1); dist[pc] = 0;
    const q = new Int32Array(n); let h = 0, t = 0; q[t++] = pc;
    while (h < t) {
      const c = q[h++], x = c % W, y = (c / W) | 0;
      for (let d = 0; d < 4; d++) {
        const nx = x + (d === 0 ? 1 : d === 1 ? -1 : 0), ny = y + (d === 2 ? 1 : d === 3 ? -1 : 0);
        if (nx < 0 || ny < 0 || nx >= W || ny >= G.H) continue; const ni = ny * W + nx; if (dist[ni] >= 0) continue;
        if (G.L.wall[ni] && !G.L.kind[ni]) continue; const door = G.doors.get(ni); if (door && door.key) continue;
        if ((G.L.fh[c] || 0) - (G.L.fh[ni] || 0) > STEP_H) continue; // enemy would have to climb from ni up to c
        dist[ni] = dist[c] + 1; q[t++] = ni;
      }
    }
    G.flow = dist;
  }
  function minionsLeft() { return G.enemies.some(o => (!o.def || !o.def.boss) && o.state !== 'dead'); }
  function nearestTarget(ex, ey) {
    let best = { x: G.px, y: G.py, z: G.pz, dist: Math.hypot(G.px - ex, G.py - ey), local: true, id: null };
    if (typeof opts.getPeers === 'function') {
      (opts.getPeers() || []).forEach(p => {
        if (!p || !p.id) return;
        const d = Math.hypot((p.x || 0) - ex, (p.y || 0) - ey);
        if (d < best.dist) best = { x: p.x, y: p.y, z: p.z || 0, dist: d, local: false, id: p.id };
      });
    }
    return best;
  }
  function pickWarpNear(tx, ty, around) {
    const W = G.W, H = G.H, r = around || 3.2;
    for (let k = 0; k < 14; k++) {
      const a = Math.random() * Math.PI * 2, d = 1.6 + Math.random() * r;
      const x = tx + Math.cos(a) * d, y = ty + Math.sin(a) * d;
      const cx = Math.floor(x), cy = Math.floor(y);
      if (cx < 1 || cy < 1 || cx >= W - 1 || cy >= H - 1) continue;
      if (G.L.wall[cy * W + cx] && !G.L.kind[cy * W + cx]) continue;
      if (Math.abs((G.L.fh[cy * W + cx] || 0) - (G.L.fh[Math.floor(ty) * W + Math.floor(tx)] || 0)) > STEP_H * 2) continue;
      if (Math.hypot(x - tx, y - ty) < 1.2) continue;
      return { x: cx + 0.5, y: cy + 0.5, z: G.L.fh[cy * W + cx] || 0 };
    }
    return { x: tx + 1.4, y: ty, z: groundAt(tx, ty, 0.1) };
  }
  function showWarpTelegraph(x, y, z) {
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.35, 0.7, 24), new THREE.MeshBasicMaterial({ color: 0xffc060, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
    ring.rotation.x = -Math.PI / 2; ring.position.set(x, z + 0.05, y); G.scene.add(ring);
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.18, 2.4, 8, 1, true), new THREE.MeshBasicMaterial({ color: 0xffaa33, transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
    pillar.position.set(x, z + 1.2, y); G.scene.add(pillar);
    G.bossFx = G.bossFx || []; G.bossFx.push({ mesh: ring, t: 0, life: 0.85 }, { mesh: pillar, t: 0, life: 0.85 });
  }
  function updateBossFx(dt) {
    if (!G.bossFx) return;
    for (let i = G.bossFx.length - 1; i >= 0; i--) {
      const f = G.bossFx[i]; f.t += dt; const k = 1 - f.t / f.life;
      if (f.mesh.material) f.mesh.material.opacity = Math.max(0, k * 0.8);
      if (f.t >= f.life) { G.scene.remove(f.mesh); if (f.mesh.geometry) f.mesh.geometry.dispose(); if (f.mesh.material) f.mesh.material.dispose(); G.bossFx.splice(i, 1); }
    }
  }
  function setBossFade(e, a) {
    e.fade = a;
    const vis = a > 0.04;
    e.mesh.visible = vis || e.state === 'warping';
    e.mesh.traverse(o => { if (o.material) { const mats = Array.isArray(o.material) ? o.material : [o.material]; mats.forEach(mm => { if (mm) { mm.transparent = true; mm.opacity = a; mm.depthWrite = a > 0.8; } }); } });
  }
  function applyBossFx(m) {
    const boss = G.enemies.find(e => e.def && e.def.boss);
    if (!boss) return;
    if (m.t === 'u' && (boss.state === 'seated' || boss.state === 'idle')) { boss.state = 'rising'; boss.t = 0; msg('THE MINOTAUR AWAKENS'); }
    if (m.t === 'w') {
      showWarpTelegraph(m.tx, m.ty, m.tz);
      boss.state = 'warping'; boss.t = 0; boss.warpTo = { x: m.tx, y: m.ty, z: m.tz };
    }
    if (m.t === 's' && boss.state !== 'rising') {
      boss.x = m.x; boss.y = m.y; if (m.hp != null && opts.multiplayer && !opts.driveBoss) boss.hp = m.hp;
      if (m.yaw != null) boss.ang = m.yaw;
      if (m.state && boss.state !== 'dead' && m.state !== 'seated') boss.state = m.state;
    }
  }
  function wakeBoss(e, why) {
    if (e.state !== 'seated') return;
    e.state = 'rising'; e.t = 0; e.wokeBy = why; msg('THE MINOTAUR AWAKENS');
    Sound.play('alert', distVol(e.x, e.y)); G.shake = Math.max(G.shake || 0, 0.35);
    fire('boss_rise', { x: e.x, y: e.y, z: e.z, why });
    meetBoss(e);                                                  // the boss track starts with his roar
  }
  function updateMinotaur(e, dt, time) {
    const def = e.def, m = e.mesh, drive = !opts.multiplayer || opts.driveBoss;
    e.flashT = Math.max(0, e.flashT - dt); e.cd -= dt; if (e.warpCd > 0) e.warpCd -= dt;
    updateBossFx(dt);
    if (e.state === 'seated') {
      m.position.set(e.x, e.z, e.y);
      m.rotation.x = m.userData.skinned ? 0 : 0.18;
      if (opts.lively && m.userData.glb) bossDormant(e, m.userData, time);
      // 1.3.5: he wakes when you come within def.wakeR (~25 m) of the throne, climb onto his dais, hurt him, or clear the hall
      const near = Math.hypot(G.px - e.x, G.py - e.y), dais = near < (def.daisR || 5) && G.pz > e.z - 0.12;
      const why = near < (def.wakeR || 14) ? 'near' : dais ? 'dais' : e.hurtT > 0 ? 'hurt' : !minionsLeft() ? 'clear' : '';
      if (drive && G.combat !== false && why) wakeBoss(e, why);
      return;
    }
    if (e.state === 'rising') {
      e.t += dt; const k = Math.min(1, e.t / 2.15);
      m.rotation.x = m.userData.skinned ? 0 : 0.18 * (1 - k);
      if (opts.lively && m.userData.glb) { bossDormant(e, m.userData, time * 3); const tg = nearestTarget(e.x, e.y); e.ang = Math.atan2(tg.y - e.y, tg.x - e.x); }   // eyes flare as he roars and turns to you
      const want = Math.atan2(Math.cos(e.ang), Math.sin(e.ang)); let dA = want - m.rotation.y; while (dA > Math.PI) dA -= Math.PI * 2; while (dA < -Math.PI) dA += Math.PI * 2; m.rotation.y += dA * Math.min(1, dt * 3);
      m.position.set(e.x, e.z + 0.15 * Math.sin(k * Math.PI), e.y);
      if (k >= 1) { e.state = 'chase'; e.cd = 0.6; e.warpCd = 3; e.chargeCd = 2.5; }
      return;
    }
    if (e.state === 'warping') {
      e.t += dt;
      if (e.t < 0.35) setBossFade(e, 1 - e.t / 0.35);
      else if (e.t < 0.4 && e.warpTo) { e.x = e.warpTo.x; e.y = e.warpTo.y; e.z = e.warpTo.z || groundAt(e.x, e.y, 0.1); }
      else if (e.t < 0.85) setBossFade(e, (e.t - 0.4) / 0.45);
      else { setBossFade(e, 1); e.state = 'chase'; e.cd = 0.35; e.warpTo = null; }
      m.position.set(e.x, e.z, e.y);
      return;
    }
    const tgt = nearestTarget(e.x, e.y);
    const dx = tgt.x - e.x, dy = tgt.y - e.y, dist = tgt.dist, see = dist < 22 && (tgt.local ? los(e.x, e.y, tgt.x, tgt.y) : true);
    e.ang = Math.atan2(dy, dx);
    if (!drive) {
      const gz = groundAt(e.x, e.y, 0.1); e.z = lerp(e.z, gz, Math.min(1, dt * 10));
      m.position.set(e.x, e.z, e.y);
      const want = Math.atan2(Math.cos(e.ang), Math.sin(e.ang));
      let dAng = want - m.rotation.y; while (dAng > Math.PI) dAng -= Math.PI * 2; while (dAng < -Math.PI) dAng += Math.PI * 2;
      m.rotation.y += dAng * Math.min(1, dt * 10);
      return;
    }
    if (e.chargeCd != null) e.chargeCd -= dt;
    if (e.stagCool > 0) e.stagCool -= dt;
    if (e.state === 'stagger') {                                  // 1.3.4: reeling from a heavy hit: no attacks for a moment
      e.t -= dt; e.moving = false; if (e.t <= 0) { e.state = 'chase'; e.cd = Math.max(e.cd, 0.2); }
    } else if (e.state === 'charge') {                            // 1.3.4: roar, then a head-down bull rush
      const C = def.charge || {}; e.t -= dt;
      if (e.phase === 'wind') {
        e.moving = false;
        if (e.t <= 0) { e.phase = 'rush'; e.t = C.dur || 1.0; e.cdir = Math.atan2(dy, dx); Sound.play('quake', distVol(e.x, e.y)); fire('boss_charge', { x: e.x, y: e.y, z: e.z }); }
      } else {
        let da = Math.atan2(dy, dx) - e.cdir; while (da > Math.PI) da -= Math.PI * 2; while (da < -Math.PI) da += Math.PI * 2;
        e.cdir += clamp(da, -dt * (C.turn || 0.9), dt * (C.turn || 0.9)); e.ang = e.cdir;   // a little homing, easy to sidestep late
        const sp = def.speed * diff().speed * (C.speed || 3.2) * dt, nx = e.x + Math.cos(e.cdir) * sp, ny = e.y + Math.sin(e.cdir) * sp;
        let wall = false;
        if (!blocked(nx, e.y, e.z, def.r * 0.85, false, e)) e.x = nx; else wall = true;
        if (!blocked(e.x, ny, e.z, def.r * 0.85, false, e)) e.y = ny; else wall = true;
        e.moving = true; e.rushK = C.speed || 3.2;
        if (Math.random() < dt * 14) smoke(e.x, e.z + 0.1, e.y, 1);
        const reach = Math.hypot(tgt.x - e.x, tgt.y - e.y);
        if (!e.chHit && reach < def.r + 0.8 && Math.abs((tgt.z || 0) - e.z) < 1.2) {
          e.chHit = true; const dmg = (C.dmg || 30) * bdm(e);
          if (tgt.local) { damagePlayer(dmg, e.x, e.y); G.vx += Math.cos(e.cdir) * 7; G.vy += Math.sin(e.cdir) * 7; G.shake = Math.max(G.shake || 0, 0.9); }
          else fire('boss_hit', { targetId: tgt.id, dmg: Math.round(dmg) });
        }
        if (wall || e.t <= 0 || e.chHit) {
          e.state = 'chase'; e.phase = null; e.rushK = 0; e.cd = def.cd * diff().cd * 0.6; e.lungeT = 1; e.lungeKind = 'stop';
          e.chargeCd = rand((C.every || [6, 9])[0], (C.every || [6, 9])[1]);
          if (wall) { sparks(e.x + Math.cos(e.cdir) * 0.6, e.z + def.h * 0.5, e.y + Math.sin(e.cdir) * 0.6, 24, 0xffb060); G.shake = Math.max(G.shake || 0, Math.max(0, 0.7 - dist * 0.06)); Sound.play('quake', distVol(e.x, e.y)); }
        }
      }
    } else if (e.state === 'attack') {
      e.t -= dt;
      if (e.t <= 0) {
        if (e.attackKind === 'melee') {
          if (dist <= def.meleeR + 0.35) {
            const dmg = def.melee * bdm(e);
            if (tgt.local) damagePlayer(dmg, e.x, e.y);
            else fire('boss_hit', { targetId: tgt.id, dmg: Math.round(dmg) });
          }
          e.lungeT = 1; e.lungeKind = 'slam';                       // 1.3.4: the cleave lands: lunge, and the floor ripples out
          if (def.slam && phOk(e, 2)) { startQuake(e, Object.assign({ charge: 0.05, color: 0xff5a1e }, def.slam)); G.shake = Math.max(G.shake || 0, Math.max(0, 0.8 - dist * 0.07)); }
        } else {
          const mz = e.z + def.h * 0.62, tz = tgt.z + 0.5, d3 = Math.max(0.2, Math.hypot(dx, dy, tz - mz));
          const ox = e.x + Math.cos(e.ang) * 0.7, oy = e.y + Math.sin(e.ang) * 0.7;
          const vx = dx / d3, vy = dy / d3, vz = (tz - mz) / d3, sp = def.palmSpeed || 7.5;
          spawnProj('enemy', 'palm', ox, oy, mz, vx, vy, vz, sp, def.dmg * bdm(e), 0);
          if (def.enrage && (def.phases ? bossPh(e) >= 3 : e.hp < (e.maxHp || def.hp) * def.enrage)) [-0.24, 0.24].forEach(a => {   // 1.3.4: enraged (low HP): a fan of three fireballs
            const c = Math.cos(a), s2 = Math.sin(a); spawnProj('enemy', 'palm', ox, oy, mz, vx * c - vy * s2, vx * s2 + vy * c, vz, sp, def.dmg * bdm(e) * 0.7, 0); });
          e.lungeT = 0.7; e.lungeKind = 'palm';
          if (animOf(e)) gunFire(e);                               // 1.3.3: the palm blast flashes at his chest and kicks him back
          fire('proj', { kind: 'palm', x: ox, y: oy, z: mz, dx: vx, dy: vy, dz: vz });
          Sound.play('bolt', distVol(e.x, e.y));
        }
        e.state = 'chase'; e.cd = def.cd * diff().cd * rand(0.85, 1.2) * (def.phases ? [1, 1, 0.92, 0.82][bossPh(e)] : 1);
      }
    } else {
      // chase / combat
      if (see && dist <= def.meleeR && e.cd <= 0) { e.state = 'attack'; e.attackKind = 'melee'; e.t = e.t0 = def.meleeWindup || 0.38; e.moving = false; fire('boss_windup', { kind: 'melee' }); }
      else if (def.charge && phOk(e, 2) && see && e.cd <= 0 && (e.chargeCd || 0) <= 0 && dist > 3.0 && dist < (def.charge.range || 12)) {   // 1.3.4: a roar, then the bull rush
        e.state = 'charge'; e.phase = 'wind'; e.t = e.t0 = def.charge.windup || 0.8; e.chHit = false; e.moving = false; Sound.play('alert', distVol(e.x, e.y)); fire('boss_roar', { x: e.x, y: e.y, z: e.z }); }   // t0: windup length for the 1.3.3 pose
      else if (see && dist < def.range && e.cd <= 0) { e.state = 'attack'; e.attackKind = 'palm'; e.t = e.t0 = def.windup || 0.42; e.moving = false; fire('boss_windup', { kind: 'palm' }); }
      else if (e.warpCd <= 0 && dist > 2.2) {
        const dest = pickWarpNear(tgt.x, tgt.y, 3.4);
        showWarpTelegraph(dest.x, dest.y, dest.z + 0.02);
        e.state = 'warping'; e.t = 0; e.warpTo = dest; e.warpCd = (def.warpCd || 7) * rand(0.85, 1.15);
        fire('boss_warp', { x: e.x, y: e.y, z: e.z, tx: dest.x, ty: dest.y, tz: dest.z });
      } else if (def.speed > 0 && dist > (def.closeR || 1.5)) {   // 1.6.2: closeR = how near he walks up (a taller boss stops further out so he stays in frame)
        const mx = dx, my = dy, ml = Math.hypot(mx, my) || 1, sp = def.speed * diff().speed * dt;
        const nx = e.x + mx / ml * sp, ny = e.y + my / ml * sp;
        if (!blocked(nx, e.y, e.z, def.r * 0.85, false, e)) e.x = nx;
        if (!blocked(e.x, ny, e.z, def.r * 0.85, false, e)) e.y = ny;
        e.moving = true;
      }
    }
    const gz = groundAt(e.x, e.y, 0.1); e.z = lerp(e.z, gz, Math.min(1, dt * 10));
    m.position.set(e.x, e.z, e.y);
    const want = Math.atan2(Math.cos(e.ang), Math.sin(e.ang));
    let dAng = want - m.rotation.y; while (dAng > Math.PI) dAng -= Math.PI * 2; while (dAng < -Math.PI) dAng += Math.PI * 2;
    m.rotation.y += dAng * Math.min(1, dt * 10);
    e.poseT = (e.poseT || 0) - dt;
    if (e.poseT <= 0) { e.poseT = 0.28; fire('boss_pose', { x: e.x, y: e.y, z: e.z, hp: e.hp, yaw: e.ang, state: e.state }); }
    const ud = m.userData;
    if (e.attackKind === 'melee' && e.state === 'attack' && e.t <= dt * 1.5 && animOf(e)) e.recoilT = Math.max(e.recoilT || 0, 0.7);   // 1.3.3: the swing lands
    ud.spd = e.moving ? def.speed * diff().speed * (e.state === 'charge' && e.rushK ? Math.min(1.8, e.rushK * 0.55) : 1) : lerp(ud.spd || 0, 0, Math.min(1, dt * 6));   // his gait follows his walk (a charge gallops)
    const ga = animOf(e); if (ga && ud.glb) { bodyPose(e, ud, ga, dt, time); if (opts.lively) bossPose(e, ud, dt, time); }   // 1.3.3 stomp + lean; 1.3.4 roar / cleave / charge / stagger
    if (ud.glbMats) ud.glbMats.forEach(mm => mm.emissive && mm.emissive.setRGB(e.flashT > 0 ? 0.55 : 0, e.flashT > 0 ? 0.28 : 0, e.flashT > 0 ? 0.12 : 0));
  }
  // 1.3.6: def.patrol = length of one leg (map units). He walks that far along his facing (or until something is in the way),
  // pauses, turns round and walks it back. Alerting him (see / hear / get shot) ends the patrol for good.
  function patrolStep(e, def, dt) {
    const P = e.pat || (e.pat = { a: e.ang, x0: e.x, y0: e.y, wait: 0.6 + Math.random() * 1.6 });
    if (P.wait > 0) { P.wait -= dt; return; }
    const hx = Math.cos(P.a), hy = Math.sin(P.a), sp = (def.patrolSpeed || 0.5) * dt;
    e.ang = P.a;
    if (Math.hypot(e.x - P.x0, e.y - P.y0) >= def.patrol || blocked(e.x + hx * 0.55, e.y + hy * 0.55, e.z, def.r * 0.8, false, e)) {
      P.a += Math.PI; P.x0 = e.x; P.y0 = e.y; P.wait = 1 + Math.random() * 1.4; return;   // end of the beat: stop, look around, turn
    }
    const nx = e.x + hx * sp, ny = e.y + hy * sp;
    if (!blocked(nx, e.y, e.z, def.r * 0.8, false, e)) e.x = nx;
    if (!blocked(e.x, ny, e.z, def.r * 0.8, false, e)) e.y = ny;
    e.moving = true;
  }
  function updateEnemies(dt, time) {
    updateFlow(dt);
    for (const e of G.enemies) {
      const m = e.mesh, ud = m.userData, def = e.def;
      if (ud.acts) {
        let an = e.state === 'dead' ? 'death' : e.state === 'attack' ? 'shoot' : e.state === 'pain' ? 'hit' : e.moving ? 'move' : 'idle', ts = 0;
        if (def.boss && e.state !== 'dead') {                      // 1.3.5: the Minotaur's Mixamo set: roar to wake and before a charge, swipe to attack
          if (e.state === 'rising' || (e.state === 'charge' && e.phase === 'wind')) { an = 'roar'; ts = e.state === 'rising' ? 1.25 : 2.4; }
          else if (e.state === 'charge') { an = 'move'; ts = 1.45; }
          else if (e.state === 'attack') { an = 'shoot'; ts = e.attackKind === 'melee' ? 1.75 : 2.1; }
          else if (e.state === 'stagger') an = 'hit';
          else if (e.state === 'seated') an = 'idle';
        } else if (ud.skinned && an === 'move') { if (def.lift || def.hover) an = 'idle'; else ts = e.state === 'idle' && def.patrol ? 0.5 : 0.85; }   // 1.3.6: a patrolling guard strolls   // hover troopers keep aiming while their jets carry them
        else if (ud.skinned && an === 'shoot') ts = 1.2;
        playHolderAnim(m, an, ts);
        // animation LOD (phones): skinning is CPU work, so far/idle enemies update less often and corpses freeze
        const d2 = (e.x - G.px) * (e.x - G.px) + (e.y - G.py) * (e.y - G.py);
        ud.animAcc = (ud.animAcc || 0) + dt;
        const every = e.state === 'dead' && e.deadT > (ud.skinned ? 5 : 2.5) ? 1e9 : d2 > 400 && e.state === 'idle' ? 0.25 : d2 > 144 ? 0.033 : 0;
        const pace = opts.lively && e.moving ? clamp((ud.spd || 0) / Math.max(0.3, def.speed || 1), 0.5, 1.25) : 1;   // 1.3.3: walk cycle speed follows the real speed (no foot sliding)
        if (ud.animAcc >= every) { ud.mixer.update(ud.animAcc * pace); ud.animAcc = 0; }
      }
      else if (ud.mixer) ud.mixer.update(dt * (e.moving ? 1 : 0.3));
      if (e.alertT > 0) { e.alertT -= dt; if (e.alertT <= 0) alert(e); }
      if (def.boss && e.state !== 'dead') { updateMinotaur(e, dt, time); continue; }
      if (e.state === 'dead' && def.boss && opts.lively && ud.glb) { bossDeath(e, ud, dt); continue; }   // 1.3.4: the Minotaur's long collapse
      if (e.state === 'dead') {   // death animation: tip over and sink a little
        e.deadT += dt; const k = Math.min(1, e.deadT / 0.6);
        if (def.hover) { m.position.y = Math.max(e.z + 0.1, e.z + def.hover - e.deadT * 2.5); m.rotation.z = k * 1.2; }
        else if (def.lift) { m.position.y = Math.max(e.z, e.z + def.lift - e.deadT * 1.8); m.rotation.x = ud.skinned && ud.acts.death ? 0 : -k * 1.2; if (ud.jets) ud.jets.forEach(j => { j.visible = false; }); }  // thruster dies, it drops
        else { ud.proc.rotation.x = -k * 1.35 * (e.sub === 'turret' ? 0.3 : 1); m.position.y = e.z - k * 0.05; if (ud.glb && !(ud.acts && ud.acts.death)) ud.glb.rotation.x = -k * 1.35; }
        ud.mats.forEach(mm => mm.color.lerp(new THREE.Color(0x1a1a1a), dt * 1.5));
        continue;
      }
      if (e.stunT > 0) {                                           // 1.5.0: EMP-stunned: no moving, no shooting, sparking and flickering
        e.stunT -= dt; e.moving = false; e.cd = Math.max(e.cd, 0.5); const fl = Math.random() < 0.5;
        ud.mats.forEach(mm => mm.emissive.setRGB(fl ? 0.25 : 0.04, fl ? 0.2 : 0.04, fl ? 0.65 : 0.14));
        if (ud.glbMats) ud.glbMats.forEach(mm => mm.emissive && mm.emissive.setRGB(fl ? 0.22 : 0, fl ? 0.18 : 0, fl ? 0.6 : 0.06));
        if (Math.random() < dt * 9) sparks(e.x + rand(-0.2, 0.2), e.z + (def.hover || 0) + liftOf(def) + def.h * rand(0.3, 0.9), e.y + rand(-0.2, 0.2), 3, 0xc6b8ff);
        if (def.hover) m.position.y = lerp(m.position.y, e.z + 0.22, Math.min(1, dt * 3));   // drones sag toward the floor
        m.rotation.z = Math.sin(time * 37) * 0.07;
        if (e.stunT <= 0) { e.stunT = 0; m.rotation.z = 0; if (e.state === 'attack' || e.state === 'idle') e.state = 'chase'; }
        continue;
      }
      const dx = G.px - e.x, dy = G.py - e.y, dist = Math.hypot(dx, dy);
      // 1.5.3: see further, and ranged enemies open fire as soon as they have line of sight inside engage range.
      // Melee-only types still close in. Reaction time stays difficulty-scaled so Easy is not a laser ambush.
      const see = dist < 26 && los(e.x, e.y, G.px, G.py);
      const meleeOnly = !!(def.melee && !(def.range > 2.5));
      const fireR = meleeOnly ? (def.meleeR || 1.6) : Math.max(def.range || 8, 16);
      if (e.reactT > 0) e.reactT -= dt;
      if (def.bossMusic && !G.bossMet && see && dist < def.range + 2) meetBoss(e);   // 1.3.2: boss spotted you -> boss music
      if (def.shockwave && e.state !== 'idle') updateQuakes(e, def.shockwave, dt, see, dist);   // 1.3.2: walkers slam a floor wave now and then
      e.flashT = Math.max(0, e.flashT - dt); e.cd -= dt; e.moving = false;
      if (e.state === 'idle' && def.patrol && def.speed > 0 && G.graceT <= 0) patrolStep(e, def, dt);   // 1.3.6: guards walk a beat until they spot you
      if (e.state === 'idle') { if (G.graceT > 0) { /* 1.3.3: get-ready window: nobody notices you yet */ } else if ((dist < 2.5 + (input.run ? 2.5 : 0) && Math.hypot(G.vx, G.vy) > 1.1 && los(e.x, e.y, G.px, G.py) || dist < 1.5) || see && (dist < 8 || ((dx * Math.cos(e.ang) + dy * Math.sin(e.ang)) / dist > -0.2 && dist < 22))) alert(e); }
      else if (e.state === 'pain') { e.t -= dt; if (e.kbT > 0) { e.kbT -= dt; const nx = e.x + e.kbX * dt, ny = e.y + e.kbY * dt; if (!blocked(nx, e.y, e.z, def.r * 0.8, !!def.hover, e)) e.x = nx; if (!blocked(e.x, ny, e.z, def.r * 0.8, !!def.hover, e)) e.y = ny; } if (e.t <= 0) e.state = 'chase'; }
      else if (e.state === 'retreat') {                            // 1.5.0: back away from the player (no cover nearby)
        e.retT -= dt; const sp = def.speed * diff().speed * 1.1 * dt, ax = -dx / (dist || 1), ay = -dy / (dist || 1); e.ang = Math.atan2(dy, dx);
        const nx = e.x + ax * sp, ny = e.y + ay * sp; let mv = false; if (!blocked(nx, e.y, e.z, def.r * 0.8, false, e)) { e.x = nx; mv = true; } if (!blocked(e.x, ny, e.z, def.r * 0.8, false, e)) { e.y = ny; mv = true; }
        e.moving = mv; if (e.retT <= 0 || !mv) { e.state = 'chase'; e.cd = Math.min(e.cd, 0.4); }
      }
      else if (e.state === 'cover') {   // run to cover, wait, then pop out and fight again
        e.coverT -= dt; const cx = e.cover.x - e.x, cy = e.cover.y - e.y, cl = Math.hypot(cx, cy);
        if (cl > 0.15 && def.speed > 0) { const sp = def.speed * diff().speed * 1.25 * dt, fly = !!def.hover; e.ang = Math.atan2(cy, cx);
          const nx = e.x + cx / cl * Math.min(sp, cl), ny = e.y + cy / cl * Math.min(sp, cl); if (!blocked(nx, e.y, e.z, def.r * 0.8, fly, e)) e.x = nx; if (!blocked(e.x, ny, e.z, def.r * 0.8, fly, e)) e.y = ny; e.moving = true; }
        else if (see) e.ang = Math.atan2(dy, dx);
        if (see && cl <= 0.15 && e.coverT > 0 && !e.recover) { const c = findCover(e); e.recover = true; if (c) { e.cover = c; continue; } }   // spot got flanked: one retry
        if (e.coverT <= 0 || (see && cl <= 0.15)) { e.state = 'chase'; e.recover = false; e.cd = Math.min(e.cd, e.peek ? 0.15 : 0.3); if (e.peek && !see && Math.random() < 0.3) bark(e, 'peek'); e.peek = false; }
      }
      else if (e.state === 'attack') {
        e.t -= dt; e.ang = Math.atan2(dy, dx);
        if (opts.lively && def.speed > 0 && dist > 0.01) {        // 1.3.3: mobile enemies keep sidestepping while they wind up (never a frozen cutout)
          const sp = def.speed * diff().speed * (TAC && def.hover ? 0.75 : 0.35) * dt, px = -dy / dist * e.strafe, py = dx / dist * e.strafe, fly = !!(def.hover || def.lift);
          let mv = false; const nx = e.x + px * sp, ny = e.y + py * sp;
          if (!blocked(nx, e.y, e.z, def.r * 0.8, fly, e)) { e.x = nx; mv = true; } if (!blocked(e.x, ny, e.z, def.r * 0.8, fly, e)) { e.y = ny; mv = true; }
          if (!mv) e.strafe = -e.strafe; e.moving = mv;
        }
        if (e.t <= 0) {
          let mz = e.z + (def.hover || def.h * 0.62) + liftOf(def);   // lifted troopers shoot from chest height
          const mp = animOf(e) ? gunFire(e) : null;               // 1.3.2: gunners fire from their rifle tip (+ flash, recoil, tracer); 1.3.3: every enemy
          if (mp) mz = mp.z;
          if (isBeam(def.proj)) {                                   // 1.3.2: lightning / laser beam from the gun, then the normal cooldown
            const a = Math.atan2(dy, dx); fireBeam(e, def.proj, mp ? mp.x : e.x + Math.cos(a) * 0.3, mp ? mp.y : e.y + Math.sin(a) * 0.3, mz);
          } else for (let s = 0; s < def.shots; s++) {
            const ox = mp ? mp.x : e.x, oy = mp ? mp.y : e.y, ddx = G.px - ox, ddy = G.py - oy, dd = Math.hypot(ddx, ddy) || 1;   // aim from where the shot starts
            const tz = G.pz + 0.45, d3 = Math.hypot(ddx, ddy, tz - mz), sp = (def.proj === 'rocket' ? 5.5 : 6.5) * ((opts.toughness && opts.toughness.projSpeed) || 1);
            const spr = def.shots > 1 ? (s - (def.shots - 1) / 2) * 0.12 : rand(-0.04, 0.04), a = Math.atan2(ddy, ddx) + spr;
            const off = e.sub === 'titan' ? (s ? 0.45 : -0.45) : 0;
            const fwd = mp ? 0 : 0.35;                                // the rifle tip is already in front of the body
            spawnProj('enemy', def.proj, ox + Math.cos(a) * fwd - Math.sin(a) * off, oy + Math.sin(a) * fwd + Math.cos(a) * off, mz + (e.sub === 'titan' ? 0.4 : 0), Math.cos(a) * dd / d3, Math.sin(a) * dd / d3, (tz - mz) / d3, sp, def.dmg * diff().dmg, def.proj === 'rocket' ? 1.4 : 0);
          }
          if (!isBeam(def.proj)) Sound.play(def.sfx || (def.proj === 'rocket' ? 'rocket' : 'bolt'), distVol(e.x, e.y));   // beams play their own zap / zip
          if (def.burst && e.bl === undefined) e.bl = def.burst - 1;   // 1.3.6: semi-auto burst: the first shot sets the count, the rest follow after burstGap
          else if (def.burst) e.bl--;
          if (def.burst && e.bl > 0) { e.t = def.burstGap || 0.15; e.t0 = e.t; }   // stay in 'attack': aimed at you, the fire clip re-kicks each shot
          else { e.bl = undefined; e.cd = def.cd * diff().cd * rand(0.8, 1.3); e.state = 'chase';
            if (TAC) G.tacShots = (G.tacShots || 0) + 1;
            if (isSoldier(e) && Math.random() < TAC.cover[dIx()]) { const c = findCover(e, 7); if (c) { e.state = 'cover'; e.recover = false; e.cover = c; e.coverT = rand(1.1, 2.0); e.peek = true; bark(e, 'cover'); } else { e.dodgeT = 0.6; e.strafe = -e.strafe; e.strafeT = 0.9; } } }   // open ground: a quick sidestep sprint instead   // 1.5.0: shoot, then duck back out of sight and peek again
        }
      } else if (e.state === 'chase') {
        if (see) e.ang = Math.atan2(dy, dx);
        if (e.dodgeT > 0) e.dodgeT -= dt;
        if (isSoldier(e) && !e.retreated && e.hp < (e.maxHp || def.hp) * TAC.retreat) {   // 1.5.0: badly hurt soldiers fall back, then fight from there
          e.retreated = true; const c = findCover(e, 8); bark(e, 'retreat');
          if (c) { e.state = 'cover'; e.recover = true; e.cover = c; e.coverT = rand(2.2, 3.2); }
          else { e.state = 'retreat'; e.retT = rand(1.4, 2.0); }
        }
        // badly hurt (or just took a big hit on Hard) -> look for cover
        if (def.speed > 0 && e.sub !== 'titan' && e.hurtT > def.hp * hpMul(def) * (S.difficulty === 'hard' ? 0.25 : 0.4)) { e.hurtT = 0; const c = findCover(e); if (c) { e.state = 'cover'; e.recover = false; e.cover = c; e.coverT = rand(1.4, 2.6); } }
        e.strafeT -= dt; if (e.strafeT <= 0) { if (!e.flank) e.strafe = -e.strafe; e.strafeT = rand(0.7, 1.8); }
        if (e.flank && e.strafe !== e.flank && e.strafeT > 0.3) e.strafe = e.flank;
        if (see && dist < fireR && e.cd <= 0 && !(e.reactT > 0)) { e.state = 'attack'; e.bl = undefined; e.t = def.windup || (def.proj === 'rocket' ? 0.6 : 0.4); e.t0 = e.t;   // 1.5.3: fire at engage range, after the reaction delay
           e.aim = { x: G.px, y: G.py, z: G.pz + 0.45 }; }   // t0: windup length (gunAnim); aim: beam lock
        else if (def.speed > 0 && see && dist < fireR && e.sub !== 'titan') {
          // in range but reloading: strafe sideways (and keep a little distance) instead of standing still
          const px = -dy / dist, py = dx / dist, back = dist < 2.5 ? -0.7 : e.flank ? (dist > 3.5 ? 0.3 : 0) : dist > def.range * 0.7 ? 0.5 : 0, dr = (TAC && def.hover ? 1.7 : 1) * (e.dodgeT > 0 ? 2.2 : 1);   // 1.5.0: drones strafe fast; a dodging soldier sprints sideways
          const mx = px * e.strafe + dx / dist * back, my = py * e.strafe + dy / dist * back, ml = Math.hypot(mx, my) || 1, sp = def.speed * diff().speed * 0.7 * dr * dt, fly = !!def.hover;
          const nx = e.x + mx / ml * sp, ny = e.y + my / ml * sp; let moved = false;
          if (!blocked(nx, e.y, e.z, def.r * 0.8, fly, e)) { e.x = nx; moved = true; } if (!blocked(e.x, ny, e.z, def.r * 0.8, fly, e)) { e.y = ny; moved = true; }
          if (!moved) { e.strafe = -e.strafe; e.strafeT = 0.6; } e.moving = moved;   // blocked: flankers swap sides for a moment
        }
        else if (def.speed > 0 && dist > (see ? 1.6 : 0.6)) {
          let tx = G.px, ty = G.py;
          // flankers swing wide to come at the player from the side
          let flanking = false;
          if (e.flank && see && dist > 3.5) { const fx = tx - dy / dist * e.flank * 2.2, fy = ty + dx / dist * e.flank * 2.2; if (!cellIsSolidStatic(G.L, Math.floor(fx), Math.floor(fy)) && los(e.x, e.y, fx, fy)) { tx = fx; ty = fy; flanking = true; } }
          if (!flanking && !(see && dist < 5)) {        // follow the flow field around walls
            const cx = Math.floor(e.x), cy = Math.floor(e.y), here = G.flow[cy * G.W + cx];
            let best = here < 0 ? 1e9 : here, bx = -1, by = -1;
            [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(d => { const nx = cx + d[0], ny = cy + d[1]; if (nx < 0 || ny < 0 || nx >= G.W || ny >= G.H) return; const v = G.flow[ny * G.W + nx]; if (v >= 0 && v < best) { best = v; bx = nx; by = ny; } });
            if (bx >= 0) { tx = bx + 0.5; ty = by + 0.5; const door = G.doors.get(by * G.W + bx); if (door && !door.key && door.target < 1) openDoor(door); }
            else if (!see) { tx = e.x; ty = e.y; }
          }
          const mx = tx - e.x, my = ty - e.y, ml = Math.hypot(mx, my);
          if (ml > 0.01) {
            const sp = def.speed * diff().speed * dt, nx = e.x + mx / ml * sp, ny = e.y + my / ml * sp;
            if (!see) e.ang = Math.atan2(my, mx);
            const fly = !!def.hover;
            if (!blocked(nx, e.y, e.z, def.r * 0.8, fly, e)) e.x = nx;
            if (!blocked(e.x, ny, e.z, def.r * 0.8, fly, e)) e.y = ny;
            e.moving = true;
          }
          // keep enemies from stacking inside each other
          for (const o of G.enemies) if (o !== e && o.state !== 'dead') { const ox = e.x - o.x, oy = e.y - o.y, od = Math.hypot(ox, oy), min = def.r + o.def.r; if (od > 0.001 && od < min) { const push = (min - od) * 0.5; const px = e.x + ox / od * push, py = e.y + oy / od * push; if (!blocked(px, py, e.z, def.r * 0.8, !!def.hover, e)) { e.x = px; e.y = py; } } }
        }
      }
      // 1.3.3: a chaser that has not moved for a moment (no path, wall in the way) wanders off in a new direction instead of standing there
      if (opts.lively && def.speed > 0 && e.state === 'chase') {
        if (e.wanderT > 0) {
          e.wanderT -= dt; const sp = def.speed * diff().speed * 0.6 * dt, fly = !!(def.hover || def.lift), nx = e.x + Math.cos(e.wanderA) * sp, ny = e.y + Math.sin(e.wanderA) * sp;
          let mv = false; if (!blocked(nx, e.y, e.z, def.r * 0.8, fly, e)) { e.x = nx; mv = true; } if (!blocked(e.x, ny, e.z, def.r * 0.8, fly, e)) { e.y = ny; mv = true; }
          if (!mv) e.wanderA += 1.9; else { e.moving = true; if (!see) e.ang = e.wanderA; }
        } else if (!e.moving && !(see && dist < 1.8)) { e.stuckT = (e.stuckT || 0) + dt; if (e.stuckT > 0.45) { e.stuckT = 0; e.wanderA = see ? Math.atan2(dy, dx) + (Math.random() < 0.5 ? 1.2 : -1.2) : rand(0, 6.283); e.wanderT = rand(0.6, 1.1); } }
        else e.stuckT = 0;
      }
      // ground the enemy on the floor (or hover height for drones)
      const gz = groundAt(e.x, e.y, 0.1); e.z = lerp(e.z, gz, Math.min(1, dt * 10));
      const bob = def.bob != null ? def.bob : 0.06;                    // 1.3.0: per-enemy bob height
      // 1.3.3: the body follows the AI position through a short smoothing, so strafe flips and wall slides don't jitter (teleports snap)
      if (ud.sx == null || !opts.lively || Math.hypot(e.x - ud.sx, e.y - ud.sy) > 1.2) { ud.sx = e.x; ud.sy = e.y; ud.vx = ud.vy = 0; }
      const kS = 1 - Math.exp(-dt * 12), osx = ud.sx, osy = ud.sy;
      ud.sx += (e.x - ud.sx) * kS; ud.sy += (e.y - ud.sy) * kS;
      ud.vx = lerp(ud.vx || 0, (ud.sx - osx) / Math.max(dt, 1e-3), kS); ud.vy = lerp(ud.vy || 0, (ud.sy - osy) / Math.max(dt, 1e-3), kS);
      ud.spd = Math.hypot(ud.vx, ud.vy);                                // real speed: drives the gait and the walk-cycle pace
      m.position.set(ud.sx, e.z + (def.hover ? def.hover + Math.sin(time * 2.2 + ud.phase) * bob : 0) + (def.lift ? def.lift + Math.sin(time * 1.7 + ud.phase) * (def.bob != null ? def.bob : 0.07) : 0), ud.sy);
      if (opts.lively && (def.hover || def.lift)) {                     // hover units bank into sideways motion and pitch with speed
        const ca = Math.cos(e.ang), sa = Math.sin(e.ang), top = Math.max(0.5, def.speed || 1);
        const fwd = ud.vx * ca + ud.vy * sa, sideV = -ud.vx * sa + ud.vy * ca, kb = Math.min(1, dt * 5);
        ud.bankZ = lerp(ud.bankZ || 0, clamp(sideV / top, -1, 1) * 0.32, kb); ud.bankX = lerp(ud.bankX || 0, clamp(fwd / top, -1, 1) * 0.22, kb);
        m.rotation.z = ud.bankZ + Math.sin(time * 1.3 + ud.phase) * 0.03; m.rotation.x = ud.bankX;   // plus a slight drift so it never hangs dead still
      }
      if (ud.jets) ud.jets.forEach((j, i) => { const f = 0.85 + Math.sin(time * 43 + i * 2.1) * 0.12 + Math.sin(time * 17 + i) * 0.08;  // thruster flicker
        j.scale.set(j.userData.s0 * (0.9 + f * 0.1), j.userData.s0 * f * (e.moving ? 1.25 : 1), j.userData.s0 * (0.9 + f * 0.1)); });
      // face the direction we are looking: model faces +Z, so rotation.y = atan2(dirX, dirZ)
      const want = Math.atan2(Math.cos(e.ang), Math.sin(e.ang));
      let dAng = want - m.rotation.y; while (dAng > Math.PI) dAng -= Math.PI * 2; while (dAng < -Math.PI) dAng += Math.PI * 2;
      if (opts.lively) { const tr = (def.turn || 6.5) * dt; m.rotation.y += clamp(dAng * Math.min(1, dt * 8), -tr, tr); }   // 1.3.3: eased turn with a top turn rate (no snapping)
      else m.rotation.y += dAng * Math.min(1, dt * 10);
      const ga = animOf(e);
      if (ga && bodyOf(ud)) bodyPose(e, ud, ga, dt, time);          // 1.3.2: windup / recoil / breathing / flinch; 1.3.3: + gait and idle life, every enemy
      // animation
      ud.phase += dt * (e.moving ? def.speed * 5 : 1);
      if (ud.proc.userData.legs) ud.proc.userData.legs.forEach((leg, i) => { leg.rotation.x = e.moving ? Math.sin(ud.phase + i * Math.PI) * 0.5 : 0; });
      if (ud.proc.userData.rotor) ud.proc.userData.rotor.rotation.y += dt * 18;
      if (ud.proc.userData.core) ud.proc.userData.core.rotation.y += dt * 3;
      if (!e.moving && !def.hover && !(ga && bodyOf(ud) === ud.proc)) ud.proc.position.y = Math.sin(time * 1.6 + ud.phase) * 0.006;
      const charge = e.state === 'attack' ? 0.6 + Math.sin(time * 40) * 0.4 : 0;
      ud.mats.forEach(mm => mm.emissive.setRGB(e.flashT > 0 ? 0.9 : charge * 0.35, e.flashT > 0 ? 0.9 : charge * 0.08, e.flashT > 0 ? 0.9 : 0));
      const gl = 0.75 + Math.sin(time * 5 + ud.phase) * 0.25;           // models with a glow map (red visor/coils) keep it lit and pulsing
      // 1.3.3: winding up, the armour flares with the charge colour (blue lightning, red laser, orange shells)
      const fw = opts.lively && e.state === 'attack' && e.t0 ? clamp(1 - e.t / e.t0, 0, 1) * (ud.skinned ? 0.16 : 0.42) : 0, fc = fw ? (ga && ga.color) || 0xff8a30 : 0;
      const fr = ((fc >> 16) & 255) / 255 * fw, fg = ((fc >> 8) & 255) / 255 * fw, fb = (fc & 255) / 255 * fw;
      if (ud.glbMats) ud.glbMats.forEach(mm => mm.emissive && (mm.emissiveMap && !(e.flashT > 0) ? mm.emissive.setRGB(gl + fr, gl + fg, gl + fb) : mm.emissive.setRGB(e.flashT > 0 ? 0.55 : fr, e.flashT > 0 ? 0.35 : fg, e.flashT > 0 ? 0.3 : fb)));
    }
  }

  /* ---------- dynamic lights: give the light pool to the lights closest to you ---------- */
  function updateLights(dt, time) {
    G.lightT -= dt;
    if (G.lightT <= 0) {
      G.lightT = 0.25;
      G.activeLights = G.lights.map(l => ({ l, d: Math.hypot(l.x - G.px, l.y - G.py) - l.radius * 0.5 })).sort((a, b) => a.d - b.d).slice(0, G.pool.length).map(o => o.l);
    }
    const act = G.activeLights || [];
    G.pool.forEach((pl, i) => {
      const l = act[i];
      if (!l) { pl.intensity = 0; return; }
      pl.position.set(l.x, l.z, l.y); pl.color.copy(l.color); pl.distance = l.radius * FIXR;
      let k = Math.min(Math.min(l.intensity, 2.2) * 1.45 * FIXI, (opts.lighting && opts.lighting.fixtureMax) || 99);   // 1.5.2: lighting.fixtureMax caps the brightest fixtures only (Pro's shrine marble)   // (1.3.4: opts.lighting.fixtures / fixtureRange)   // capped: close-up walls never blow out to white
      if (opts.lighting && (opts.lighting.marbleCap || opts.lighting.fixtureMax != null)) k = Math.min(k, opts.lighting.fixtureMax != null ? +opts.lighting.fixtureMax : 1.15);
      if (l.flicker) { const f = Math.sin(time * 13 + l.seed) * Math.sin(time * 7.3 + l.seed * 2); k *= f > 0.75 ? 0.25 : 0.85 + f * 0.15; }
      pl.intensity = k;
    });
    G.bodyLight.position.set(G.px, G.pz + 0.9, G.py);
    { const md = 1.8, cp = Math.cos(G.pitch); G.muzzle.position.set(G.px + Math.cos(G.yaw) * cp * md, G.pz + EYE + Math.sin(G.pitch) * md, G.py + Math.sin(G.yaw) * cp * md); }
    wMuzzle.intensity = Math.max(0, wMuzzle.intensity - dt * 30);   // (world muzzle light fades in updateLightFx, 1.6.1)
    G.flash.intensity = G.flashOn ? 2.2 : 0;
  }

  /* =====================================================================
     RENDER, HUD, MENUS, INPUT, MAIN LOOP
     ===================================================================== */
  function resize() {
    const w = Math.max(1, root.clientWidth), h = Math.max(1, root.clientHeight);
    renderer.setPixelRatio(Math.max(0.35, Math.min(window.devicePixelRatio || 1, Q().ratio) * (S.quality === 'auto' ? dynScale : 1)));
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.fov = S.fov; camera.updateProjectionMatrix();
    wCam.aspect = w / h; wCam.updateProjectionMatrix();
  }
  const ro = window.ResizeObserver ? new ResizeObserver(resize) : null;
  if (ro) ro.observe(root); window.addEventListener('resize', resize);
  // phones: the address bar and rotation change the viewport after the event fires, so resize again a bit later
  const onOrient = () => { resize(); setTimeout(resize, 250); setTimeout(resize, 700); if (state === 'menu' || state === 'paused') refreshPortraitTip(); };
  window.addEventListener('orientationchange', onOrient);
  if (window.visualViewport) window.visualViewport.addEventListener('resize', onOrient);
  const refreshPortraitTip = () => { const t = menu.querySelector('.dfg-rot'); if (t) t.style.display = isTouch && window.innerHeight > window.innerWidth * 1.1 ? 'block' : 'none'; };
  // block iOS pinch / double-tap zoom on the game (Safari ignores user-scalable=no)
  ['gesturestart', 'gesturechange', 'dblclick'].forEach(e => root.addEventListener(e, ev => ev.preventDefault(), { passive: false }));
  renderer.domElement.addEventListener('webglcontextlost', ev => { ev.preventDefault(); if (destroyed || !G) return; if (state === 'playing') pause(); msg('Graphics were reset by the phone, tap Resume'); });

  function render(time, dt) {
    dt = dt || 0.016;
    if (!G) return;
    // camera: map (x,y) + height -> three (x, height, y)
    const bob = S.bob && G.onGround ? Math.sin(G.bob) * 0.025 * Math.min(1, Math.hypot(G.vx, G.vy) / 3) : 0;
    const deadDrop = state === 'dead' ? -0.45 : 0;
    camera.position.set(G.px, G.pz + EYE + bob + deadDrop, G.py);
    camera.rotation.set(G.pitch, -G.yaw - Math.PI / 2, state === 'dead' ? 0.4 : 0);
    if (G.shake > 0.001) {   // 1.3.0: blast shake, decays in about half a second
      const k = G.shake * G.shake * (S.bob === false ? 0.4 : 1);
      camera.position.x += rand(-1, 1) * 0.07 * k; camera.position.y += rand(-1, 1) * 0.05 * k; camera.position.z += rand(-1, 1) * 0.07 * k;
      camera.rotation.z += rand(-1, 1) * 0.035 * k;
      G.shake = Math.max(0, G.shake - dt * 2.2);
    }
    G.sky.position.copy(camera.position);
    // flashlight follows the view
    G.flash.position.copy(camera.position);
    const fwd = new THREE.Vector3(0, 0, -1).applyEuler(camera.rotation);
    G.flash.target.position.copy(camera.position).add(fwd);
    // spinning pickups, exit beam
    G.pickups.forEach(p => { if (!p.taken) { p.mesh.userData.spin.rotation.y = time * 1.8; p.mesh.userData.spin.position.y = 0.24 + Math.sin(time * 2.5 + p.x) * 0.04; } });
    G.exits.forEach(e => { const beam = e.mesh && e.mesh.userData.beam; if (beam) beam.material.opacity = exitSealed() ? 0.03 : (0.1 + Math.sin(time * 3) * 0.05); });
    // first-person weapon: bob, recoil, raise/lower when switching
    weaponMeshes.forEach((m, i) => { m.visible = i === vmI() && state !== 'dead'; });
    const wm = weaponMeshes[vmI()];
    // weapon sway: the gun lags slightly behind where you look, then settles (feels heavy)
    if (G.prevYaw === undefined) { G.prevYaw = G.yaw; G.prevPitch = G.pitch; G.swX = 0; G.swY = 0; }
    let dYaw = G.yaw - G.prevYaw; if (dYaw > Math.PI) dYaw -= Math.PI * 2; if (dYaw < -Math.PI) dYaw += Math.PI * 2;
    const k = Math.min(1, dt * 9); G.swX += (clamp(-dYaw * 1.6, -0.05, 0.05) - G.swX) * k; G.swY += (clamp((G.pitch - G.prevPitch) * 1.6, -0.04, 0.04) - G.swY) * k;
    G.prevYaw = G.yaw; G.prevPitch = G.pitch;
    const sway = Math.sin(G.bob * 0.5) * 0.012 + G.swX, lift = Math.abs(Math.cos(G.bob * 0.5)) * 0.01 - G.swY;
    const side = handSide();                                       // 1.3.2: -1 = left hand (Pro's other weapons), 1 = right
    wm.scale.x = side * Math.abs(wm.scale.z);                      // mirror the model, keeping its size (three.js flips the face winding itself)
    const tall = wCam.aspect < 0.85;                               // 3.0 rc2: portrait phones crop a wide gun, so pull the cannon inward
    wm.position.set(side * ((tall ? 0.02 : 0.16) + (side < 0 ? G.switchT * 0.9 : 0)) + sway, (CAN ? (tall ? -0.30 : -0.18) : -0.15) - lift - G.switchT * 0.8 - G.recoil * 0.01, (CAN ? (tall ? -0.30 : -0.40) : -0.36) + G.recoil * 0.05);   // portrait: keep the cannon arm inside the narrow view
    wm.rotation.set(G.recoil * 0.12 + (G.cur === 0 && G.recoil > 0 ? G.recoil * -0.9 : 0) + G.swY * 2, G.swX * 3, -G.swX * 2);
    if (CAN) {                                                     // 1.5.0: reconfigure: the cannon rolls a half-turn and settles with a click (less dip than a gun swap)
      wm.position.y += G.switchT * 0.55;
      if (G.switchT > 0) { const k = 1 - G.switchT / 0.34; wm.rotation.z += Math.sin(k * Math.PI) * 1.35; wm.rotation.x -= Math.sin(k * Math.PI) * 0.25; }
      if (G.overT > 0 && CAN[modeI()].id === 'cal50') { wm.rotation.z += Math.sin(time * 40) * 0.02; wm.position.y -= 0.02; }
      const md = CAN[modeI()], c = new THREE.Color(md.id === 'cal50' ? 0xffffff : md.color), heat = md.id === 'cal50' ? (G.heat || 0) : 0;   // 3.0 rc2: .50 cal barrel lights read white
      if (heat > 0.05) c.lerp(new THREE.Color(0xff2a10), heat);
      wGlow.color.copy(c); wGlow.intensity = (0.12 + G.recoil * 0.25 + (G.empT > 0 ? 0.6 : 0)) * (G.switchT > 0 ? 0.4 : 1);
      if (!wm.userData.modeRings) {                              // two glowing collar rings near the muzzle carry the mode colour
        const rm = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.95, depthWrite: false }), fl = wm.userData.flash; wm.userData.modeRings = [];
        [0.05, 0.1].forEach((dz, k) => { const r = new THREE.Mesh(new THREE.TorusGeometry(k ? 0.036 : 0.03, 0.0055, 6, 20), rm); r.position.set(fl.position.x, fl.position.y, fl.position.z + dz); wm.add(r); wm.userData.modeRings.push(r); });
        wm.userData.modeRingMat = rm;
      }
      { const fl = wm.userData.flash; wm.userData.modeRings.forEach((r, k) => r.position.set(fl.position.x, fl.position.y, fl.position.z + (k ? 0.1 : 0.05))); }
      wm.userData.modeRingMat.color.copy(c).multiplyScalar(0.75 + 0.25 * Math.sin(time * 6) + G.recoil * 0.3 + (G.empT > 0 ? 0.8 : 0)); wGlow.position.set(0.14, -0.12, -0.52);
      wm.userData.modeCol = c;
    }
    const rl = G.reloadT > 0 ? Math.sin(Math.PI * (1 - G.reloadT / G.reloadMax)) : 0;   // dip + tilt while reloading
    if (rl) { wm.position.y -= rl * 0.13; wm.rotation.x -= rl * 0.35; wm.rotation.z = rl * 0.6 * side; }
    updateShells(dt);
    if (wm.userData.flash.visible && G.recoil < 0.7) wm.userData.flash.visible = false;
    if (wm.userData.glowMats) { if (CAN && wm.userData.modeCol) { const mc = wm.userData.modeCol, gk = 0.22 + 0.1 * Math.sin(time * 6) + G.recoil * 0.45 + (G.empT > 0 ? 0.35 : 0); wm.userData.glowMats.forEach(m => { m.emissive.copy(mc); if (m.emissiveIntensity != null) m.emissiveIntensity = gk; else m.emissive.multiplyScalar(gk); }); }   // 3.0 rc2: barrel lights pulse and brighten on fire, colour follows the mode
      else { const gk = G.recoil * 0.2; wm.userData.glowMats.forEach(m => m.emissive.setRGB(0.1 * gk, 0.6 * gk, 0.8 * gk)); } }  // cyan glow fades with the recoil
    wMuzzle.position.set(0.16 * side, -0.12, -0.7);
    const PF = postOn();
    if (PF) PF.begin();
    renderer.clear();
    renderer.render(G.scene, camera);
    renderer.clearDepth();
    renderer.render(wScene, wCam);
    if (PF) { const hk = Math.max(0, Math.min(1, G.hurtFx || 0)); PF.comp.flash.value.set((opts.cannon ? 0.1 : 0.22) * hk, 0, 0); G.hurtFx = Math.max(0, hk - dt * 3); PF.end(time); }
  }
  // 1.4.0 post stack: on for Medium / High when the host asks for it (opts.post), never on Low. Grade comes from opts.post.grade.
  let postShed = false;   // 1.5.1: Auto quality drops the post stack when even the lowest render scale can't hold the frame rate
  function refreshMarbleExposure() {
    // 1.5.4: Auto can shed the post stack after the chapter has already loaded. Re-apply the marble exposure cap then,
    // including a tighter Low / shed cap, so a phone that drops post cannot keep the brighter Medium exposure.
    const LXo = opts.lighting || {}, P = (G && G.L && G.L.props) || {};
    const lx = (k, d) => (LXo[k] == null ? d : +LXo[k]);
    let e = (P.exposure != null ? +P.exposure : 1.0) * lx('exposure', 1);
    if (LXo.lowExposure != null && (Q() === QUALITY.low || postShed)) e *= +LXo.lowExposure;
    if ((G && G.marbleHere) || LXo.marbleCap) {
      e = Math.min(e, LXo.marbleExposure != null ? +LXo.marbleExposure : 0.70);
      if (Q() === QUALITY.low || postShed) e = Math.min(e, LXo.marbleLowExposure != null ? +LXo.marbleLowExposure : 0.62);
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
    }
    renderer.toneMappingExposure = e;
  }
  function postOn() {
    if (!opts.post || Q() === QUALITY.low || postShed) return null;
    if (!POST) { try { POST = makePost(renderer); POST.setGrade(opts.post.grade); } catch (e) { opts.post = null; return null; } }
    if (opts.lighting && (opts.lighting.marbleCap || opts.lighting.fixtureMax != null)) {
      POST.comp.bloom.value = Math.min(POST.comp.bloom.value, 0.08);   // 1.5.4: bloom never lifts marble back to white
      POST.comp.gain.value = Math.min(POST.comp.gain.value, 1.0);
      POST.comp.hi.value = Math.max(POST.comp.hi.value, 0.55);         // extra highlight roll-off when the post stack is on
    }
    return POST;
  }

  /* ---------- HUD ---------- */
  const hudCache = {};
  const setT = (k, node, v) => { if (hudCache[k] !== v) { hudCache[k] = v; node.textContent = v; } };
  function updateHud(dt) {
    setT('hp', H_.hp, Math.ceil(G.hp)); setT('ar', H_.ar, Math.ceil(G.armor));
    H_.hpb.style.width = clamp(G.hp, 0, 100) + '%'; H_.arb.style.width = clamp(G.armor / 2, 0, 100) + '%';
    const w = WEAPON_DEFS[G.cur]; setT('wn', H_.wn, w.name + (G.reloadT > 0 ? ' · RELOADING' : '')); setT('am', H_.am, (w.ammo ? Math.min(G.mag[G.cur], G.ammo[w.ammo]) + ' / ' + Math.max(0, G.ammo[w.ammo] - Math.min(G.mag[G.cur], G.ammo[w.ammo])) : '∞') + '  \u25c6' + G.nades);
    const ws = G.owned.map((o, i) => (o ? 'own' : '') + (i === G.cur ? ' cur' : '')).join(',');
    if (hudCache.ws !== ws) { hudCache.ws = ws; [...H_.ws.children].forEach((s, i) => { s.className = (G.owned[i] ? 'own' : '') + (i === G.cur ? ' cur' : ''); }); }
    ['red', 'blue', 'yellow'].forEach((k, i) => H_.keys[i].classList.toggle('on', !!G.keys[k]));
    const left = G.enemies.filter(e => e.state !== 'dead').length;
    setT('obj', H_.obj, `Hostiles ${left}/${G.totalEnemies}` + (G.totalSecrets ? ` · Secrets ${G.secrets}/${G.totalSecrets}` : '') + ` · ${fmtTime(G.time)}`);
    const boss = G.enemies.find(e => e.def && e.def.boss);
    if (H_.boss) {
      // 1.3.5: the bar is up from the start: dimmed "DORMANT" while he sits on his throne, full colour once he wakes
      const show = !!(boss && boss.state !== 'dead' || boss && boss.deadT < 2), dorm = !!(boss && boss.state === 'seated');
      H_.boss.style.display = show ? 'block' : 'none';
      if (hudCache.bossDorm !== dorm) { hudCache.bossDorm = dorm; H_.boss.classList.toggle('dormant', dorm); if (H_.bossName) H_.bossName.textContent = dorm ? 'MINOTAUR · DORMANT ON HIS THRONE' : 'MINOTAUR'; }
      if (show && H_.bossHp) H_.bossHp.style.transform = 'scaleX(' + Math.max(0, boss.hp / (boss.maxHp || boss.def.hp)) + ')';
    }
    G.dmgFlash = Math.max(0, G.dmgFlash - dt * 1.5); H_.vig.style.opacity = Math.max(G.dmgFlash * (opts.cannon ? 0.5 : 1), G.hp < 25 ? 0.35 + Math.sin(G.time * 5) * 0.1 : 0);
    G.pickFlash = Math.max(0, G.pickFlash - dt); H_.pick.style.opacity = G.pickFlash * 3;
    G.hitT = Math.max(0, G.hitT - dt); H_.hit.style.opacity = G.hitT > 0 ? 1 : 0;
    if (INV && H_.packN) { const n = (G.pack.med || 0) + (G.pack.cell || 0) + (G.pack.ammo || 0); setT('packn', H_.packN, n ? String(n) : ''); }   // 1.3.3: items in the Pack
    drawMinimap();
    if (bigMap.style.display === 'flex' && (bigMapT += dt) > 0.1) { bigMapT = 0; drawBigMap(); }
  }
  const fmtTime = t => Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0');
  let miniBase = null;
  function buildMinimapBase() {
    const L = G.L, s = 4; miniBase = document.createElement('canvas'); miniBase.width = L.w * s; miniBase.height = L.h * s;
    const c = miniBase.getContext('2d'); c.fillStyle = 'rgba(20,26,36,.9)'; c.fillRect(0, 0, miniBase.width, miniBase.height);
    for (let i = 0; i < L.w * L.h; i++) { const x = i % L.w, y = (i / L.w) | 0; if (L.kind[i]) { c.fillStyle = L.kind[i] === 'door' ? '#d08a30' : KEY_COLORS[L.kind[i]]; c.fillRect(x * s, y * s, s, s); } else if (L.wall[i]) { c.fillStyle = '#8a96aa'; c.fillRect(x * s, y * s, s, s); } else if (L.fh[i] > 0) { c.fillStyle = `rgba(120,140,170,${0.15 + L.fh[i] * 0.4})`; c.fillRect(x * s, y * s, s, s); } }
    G.exits.forEach(e => { c.fillStyle = '#2dffb0'; c.fillRect(e.x * s - 3, e.y * s - 3, 6, 6); });
  }
  function drawMinimap() {
    const c = H_.mini.getContext('2d'), R = 66, sc = 6;   // 6 px per cell, about 22 cells across
    c.clearRect(0, 0, 132, 132); c.save(); c.beginPath(); c.arc(R, R, R, 0, 7); c.clip();
    c.translate(R, R); c.rotate(-G.yaw - Math.PI / 2); c.scale(sc / 4, sc / 4); c.translate(-G.px * 4, -G.py * 4);
    c.drawImage(miniBase, 0, 0);
    c.fillStyle = '#ff3b30'; G.enemies.forEach(e => { if (e.state !== 'dead' && (e.state !== 'idle' || Math.hypot(e.x - G.px, e.y - G.py) < 8)) { c.beginPath(); c.arc(e.x * 4, e.y * 4, 2.6, 0, 7); c.fill(); } });
    c.fillStyle = '#ffc21a'; G.pickups.forEach(p => { if (!p.taken) c.fillRect(p.x * 4 - 1.2, p.y * 4 - 1.2, 2.4, 2.4); });
    c.restore();
    c.fillStyle = '#fff'; c.beginPath(); c.moveTo(R, R - 7); c.lineTo(R - 5, R + 5); c.lineTo(R + 5, R + 5); c.fill();
  }
  // Automap (M / Tab / MAP button): translucent, redrawn live while open, the game keeps running.
  let bigMapT = 0;
  function showBigMap(on) {
    bigMap.style.display = on ? 'flex' : 'none';
    miniCv.classList.toggle('on', !!on); miniCv.setAttribute('aria-label', on ? 'Close the map' : 'Open the map');   // 1.3.2: the minimap is the button
    if (on) drawBigMap();
  }
  function drawBigMap() {
    if (!G || !miniBase) return;
    const cv = bigMap.querySelector('canvas'), s = Math.max(3, Math.floor(Math.min(root.clientWidth * 0.94 / G.W, root.clientHeight * 0.8 / G.H)));
    if (cv.width !== G.W * s || cv.height !== G.H * s) { cv.width = G.W * s; cv.height = G.H * s; }
    const c = cv.getContext('2d'); c.imageSmoothingEnabled = false;
    c.fillStyle = 'rgba(6,10,6,.86)'; c.fillRect(0, 0, cv.width, cv.height);
    c.globalAlpha = 0.9; c.drawImage(miniBase, 0, 0, cv.width, cv.height); c.globalAlpha = 1;
    c.fillStyle = 'rgba(60,110,50,.18)'; c.globalCompositeOperation = 'multiply'; c.fillRect(0, 0, cv.width, cv.height); c.globalCompositeOperation = 'source-over';
    c.fillStyle = 'rgba(0,0,0,.22)'; for (let yy = 0; yy < cv.height; yy += 3) c.fillRect(0, yy, cv.width, 1);   // scanlines
    // other players (multiplayer)
    remotes.forEach(r => { if (!r.mesh || !r.mesh.visible) return; const d = PLAYER_MODELS[r.id]; c.fillStyle = (d && d.tintColor) || '#ff4ad6'; c.strokeStyle = '#000'; c.lineWidth = 2;
      c.beginPath(); c.arc(r.x * s, r.y * s, Math.max(3, s * 0.55), 0, 7); c.fill(); c.stroke();
      c.beginPath(); c.moveTo(r.x * s, r.y * s); c.lineTo((r.x + Math.cos(r.yaw) * 1.2) * s, (r.y + Math.sin(r.yaw) * 1.2) * s); c.strokeStyle = c.fillStyle; c.stroke(); });
    // you: arrow
    const px = G.px * s, py = G.py * s, a = G.yaw, L = Math.max(7, s * 1.3);
    c.fillStyle = '#ffb02e'; c.strokeStyle = '#000'; c.lineWidth = 2; c.beginPath();
    c.moveTo(px + Math.cos(a) * L, py + Math.sin(a) * L); c.lineTo(px + Math.cos(a + 2.5) * L * 0.65, py + Math.sin(a + 2.5) * L * 0.65); c.lineTo(px + Math.cos(a - 2.5) * L * 0.65, py + Math.sin(a - 2.5) * L * 0.65); c.closePath(); c.fill(); c.stroke();
    c.font = 'bold ' + Math.max(10, Math.min(16, s * 2)) + 'px monospace'; c.fillStyle = 'rgba(170,220,150,.85)'; c.fillText('AUTOMAP \u00b7 ' + G.L.name.toUpperCase(), 8, 16);
  }

  /* ---------- menus ---------- */
  function characterPickerHtml() {
    const proGame = opts.gameName === 'Pro';
    const cur = PLAYER_MODELS[S.playerModel] ? S.playerModel : (proGame ? 'pro_cyan' : 'george');
    return '<div class="dfg-char-label">' + (proGame ? 'Suit colour' : 'Player model') + ' <span>how others see you · models load when used</span></div><div class="dfg-chars">' +
      Object.keys(PLAYER_MODELS).filter(id => { const d = PLAYER_MODELS[id]; if (d.locked && id !== cur && !(opts.suitUnlocks && opts.suitUnlocks.indexOf(id) >= 0)) return false; return proGame ? !!d.pro : (!d.pro || id === cur); }).map(id => {   // 2.1: Pro settings offer the suit colours, not the old arena mechs. 2.4: locked colours stay hidden until a rescue unlocks them
        const d = PLAYER_MODELS[id];
        return `<button type="button" class="dfg-char${id === cur ? ' on' : ''}" style="--tint:${d.tintColor}" data-a="pickchar" data-id="${id}"><span class="dfg-char-sw" style="background:${d.tintColor}"></span><b>${esc(d.name)}</b><i>${esc(d.license || 'CC0 1.0')}</i></button>`;
      }).join('') + '</div>';
  }
  function showMenu(kind) {

    menu.style.display = kind ? 'flex' : 'none';
    if (!kind) return;
    const L = G.L; let h = '';
    const ctrl = isTouch ? `<div class="dfg-ctrl"><span>Left side</span><span>drag to move</span><span>Right side</span><span>drag to look</span><span>FIRE</span><span>hold to shoot (drag to aim)</span><span>USE</span><span>open doors</span></div>`
      : `<div class="dfg-ctrl"><kbd>WASD</kbd><span>move · <kbd>Shift</kbd> run · <kbd>Space</kbd> jump</span><kbd>Mouse</kbd><span>look · click to shoot</span><kbd>E</kbd><span>use / open doors</span>${CAN ? '<kbd>1-4</kbd><span>cannon mode · wheel to cycle</span>' : '<kbd>1-6</kbd><span>weapons · wheel / Q to cycle</span>'}<kbd>F</kbd><span>flashlight · <kbd>M</kbd> map · <kbd>Esc</kbd> pause</span></div>`;
    if (kind === 'title') {
      h = `<h1>${esc(project.name || opts.gameName || 'RetroEngine')}</h1><h2>${levels.length} level${levels.length > 1 ? 's' : ''} · ${opts.gameName ? 'built with DMB Tech 1 and RetroEngine' : 'made with RetroEngine'}</h2>
        <button class="dfg-btn pri" data-a="start0">Start campaign</button>
        ${levels.length > 1 ? `<div class="dfg-row"><span>Level</span><select data-s="lvl">${levels.map((l, i) => `<option value="${i}">${i + 1}. ${esc(l.name)}</option>`).join('')}</select></div><button class="dfg-btn" data-a="startSel">Play selected level</button>` : ''}
        ${characterPickerHtml()}${opts.onMultiplayer ? '<button class="dfg-btn" data-a="multiplayer">Multiplayer</button>' : ''}<button class="dfg-btn" data-a="settings">Settings</button>${ctrl}`;
    } else if (kind === 'start') {
      h = `<h1>${esc(L.name)}</h1><h2>Level ${G.index + 1} of ${levels.length}</h2>${characterPickerHtml()}${ctrl}<button class="dfg-btn pri" data-a="go">${isTouch ? 'Tap' : 'Click'} to start</button>${opts.onMultiplayer ? '<button class="dfg-btn" data-a="multiplayer">Multiplayer</button>' : ''}${opts.onQuit ? `<button class="dfg-btn" data-a="quit">${esc(opts.quitLabel || 'Back to editor')}</button>` : ''}`;
    } else if (kind === 'pause') {
      h = `<h1>PAUSED</h1><h2>${esc(L.name)}</h2><button class="dfg-btn pri" data-a="resume">Resume</button>${INV ? '<button class="dfg-btn" data-a="pack">Pack</button>' : ''}${(opts.pauseExtras || []).map(x => `<button class="dfg-btn${x.cls ? ' ' + esc(x.cls) : ''}" data-a="ext" data-x="${esc(x.id)}">${esc(x.label)}</button>`).join('')}<button class="dfg-btn" data-a="restart">Restart level</button><button class="dfg-btn" data-a="settings">Settings</button><button class="dfg-btn" data-a="musicui">Music player</button><button class="dfg-btn" data-a="quit">${opts.quitLabel || (opts.onQuit ? 'Back to editor' : 'Quit to title')}</button>`;
    } else if (kind === 'music') {
      const curId = TP.pick === 'synth' || TP.failed || !usePack ? 'synth' : TP.cur;
      h = `<h1>MUSIC</h1><h2>${TP.failed || !usePack ? 'Tracks unavailable offline — using synth' : 'Tap a track to play it'}</h2><div class="dfg-tracks">` +
        MUSIC_TRACKS.map((t, i) => `<button class="dfg-trk${curId === t.id ? ' on' : ''}" data-a="track" data-i="${i}"><b>${esc(t.title)}</b><span>${esc(t.artist)} · ${esc(t.genre)} · ${esc(t.license)}</span></button>`).join('') +
        `<button class="dfg-trk${curId === 'synth' ? ' on' : ''}" data-a="track" data-i="-1"><b>Synth ambient</b><span>${opts.gameName ? 'DMB Tech 1' : 'RetroEngine'} generative music · built in</span></button></div>` +
        // 1.6.2: a game with its own tracks (Pro) sets opts.musicNote for this footer; the editor keeps its CC BY credit line
        `<p style="font-size:11px;opacity:.6;line-height:1.5">${esc(opts.musicNote || 'Music licensed under Creative Commons Attribution 4.0 (creativecommons.org/licenses/by/4.0). Kevin MacLeod — incompetech.com · Shane Ivers — silvermansound.com')}</p><button class="dfg-btn pri" data-a="back">Back</button>`;
    } else if (kind === 'pack' && INV) {                          // 1.3.3: the Pack: stored items + Rebuild Suit, big phone-sized buttons
      const row = id => { const it = PACK_ITEMS[id], n = G.pack[id] || 0;
        return `<div class="dfg-pk"><i class="dfg-pk-ico dfg-pk-${id}">${it.icon}</i><span><b>${esc(it.name)}</b><small>${esc(it.desc)}</small></span><em>${n}<small>/${it.max}</small></em><button class="dfg-btn${n ? ' pri' : ''}" data-a="packuse" data-i="${id}"${n ? '' : ' disabled'}>Use</button></div>`; };
      const cells = G.pack.cell || 0, canPts = (G.points || 0) >= PK.rebuildCost;
      h = `<h1>PACK</h1><h2>Points ${(G.points || 0).toLocaleString()} · Health ${Math.ceil(G.hp)} · Armor ${Math.ceil(G.armor)}${G.regenOn ? ' · regenerating' : ''}</h2><div class="dfg-pack">${['med', 'cell', 'ammo'].map(row).join('')}
        <div class="dfg-pk dfg-pk-rebuild"><i class="dfg-pk-ico dfg-pk-cell">⛨</i><span><b>Rebuild Suit</b><small>${cells ? 'Uses 1 Suit Repair Cell: +50 armor' : 'No cells: spend ' + PK.rebuildCost + ' points for +' + PK.rebuildArmor + ' armor'}</small></span><em>${Math.ceil(G.armor)}<small>/${PK.suitMax}</small></em><button class="dfg-btn${cells || canPts ? ' pri' : ''}" data-a="rebuild"${cells || canPts ? '' : ' disabled'}>Rebuild</button></div></div>
        <p class="dfg-pk-tip">${isTouch ? 'Enemies and crates drop Pack items. Health regenerates to ' + PK.regenCap + ' after ' + PK.regenDelay + ' s out of the fight.' : '<kbd>I</kbd>/<kbd>B</kbd> Pack · <kbd>H</kbd> Med Pack · <kbd>X</kbd> Rebuild Suit · health regenerates to ' + PK.regenCap + ' after ' + PK.regenDelay + ' s out of the fight'}</p>
        <button class="dfg-btn" data-a="packclose">${menuBack === 'pause' && packFromPause ? 'Back' : 'Back to the fight'}</button>`;
    } else if (kind === 'settings') {
      const r = (k, lab, min, max, step) => `<div class="dfg-row"><span>${lab}</span><input type="range" data-k="${k}" min="${min}" max="${max}" step="${step}" value="${S[k]}"></div>`;
      const c = (k, lab) => `<div class="dfg-row"><span>${lab}</span><input type="checkbox" data-k="${k}" ${S[k] ? 'checked' : ''}></div>`;
      h = `<h1>SETTINGS</h1><h2>Saved on this device</h2>${r('sens', 'Look sensitivity', 0.2, 3, 0.05)}${r('fov', 'Field of view', 60, 100, 1)}${r('volume', 'Master volume', 0, 1, 0.05)}${r('sfx', 'Effects volume', 0, 1, 0.05)}${r('music', 'Music volume', 0, 1, 0.05)}${isTouch ? r('touchScale', 'Touch button size', 0.7, 1.4, 0.05) : ''}
        <div class="dfg-row"><span>Graphics quality</span><select data-k="quality"><option value="auto">Auto (adapts to device)</option><option value="low">Low (fastest)</option><option value="medium">Medium</option><option value="high">High</option></select></div>
        <div class="dfg-row"><span>Difficulty</span><select data-k="difficulty"><option value="easy">Easy</option><option value="normal">Normal</option><option value="hard">Hard</option></select></div>
        ${c('invertY', 'Invert look up/down')}${c('bob', 'Head bob')}${c('showFps', 'Show FPS')}${isTouch && navigator.vibrate ? c('haptics', 'Vibrate on hits') : ''}
        ${characterPickerHtml()}
        <p style="font-size:11px;opacity:.6">Quality changes to lights & textures apply on the next level load. Player models load only when a third-person / remote player uses them.</p><button class="dfg-btn pri" data-a="back">Back</button>`;
    } else if (kind === 'dead') {
      h = `<h1 style="color:#ff3b30">YOU DIED</h1><h2>${esc(L.name)}</h2>${stats()}${opts.multiplayer ? '<button class="dfg-btn pri" data-a="respawn">Respawn</button>' : (CP && CP.index === G.index ? '<button class="dfg-btn pri" data-a="cp">Retry from checkpoint</button><button class="dfg-btn" data-a="restart">Restart chapter</button>' : '<button class="dfg-btn pri" data-a="restart">Try again</button>')}<button class="dfg-btn" data-a="quit">${opts.quitLabel || (opts.onQuit ? 'Back to editor' : 'Quit to title')}</button>`;
    } else if (kind === 'won') {
      const lastOne = G.index >= levels.length - 1;
      h = `<h1 style="color:#2dffb0">${lastOne ? 'CAMPAIGN COMPLETE' : 'LEVEL COMPLETE'}</h1><h2>${esc(L.name)}</h2>${stats()}${lastOne ? '' : '<button class="dfg-btn pri" data-a="next">Next level</button>'}<button class="dfg-btn${lastOne ? ' pri' : ''}" data-a="restart">Replay level</button><button class="dfg-btn" data-a="quit">${opts.quitLabel || (opts.onQuit ? 'Back to editor' : 'Quit to title')}</button>`;
    }
    if (isTouch && (kind === 'start' || kind === 'title' || kind === 'pause')) h += `<div class="dfg-rot">Tip: turn your phone sideways for the best view</div>${FS.ok() && !FS.el() ? '<button class="dfg-btn" data-a="fs">Full screen</button>' : ''}`;
    const wide = (kind === 'start' || kind === 'title' || kind === 'settings');
    menu.innerHTML = `<div class="dfg-panel dfg-glass${wide ? ' dfg-wide' : ''}">${h}</div>`; refreshPortraitTip();
    menu.dataset.kind = kind;
    const q = menu.querySelector('[data-k="quality"]'); if (q) q.value = S.quality;
  }
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  function stats() { return `<div class="dfg-stats"><span>Time</span><b>${fmtTime(G.time)}</b><span>Kills</span><b>${G.kills} / ${G.totalEnemies}</b><span>Items</span><b>${G.items} / ${G.totalItems}</b><span>Secrets</span><b>${G.secrets} / ${G.totalSecrets}</b>${PK ? `${G.clearBonus ? `<span>Clear bonus</span><b>+${G.clearBonus.toLocaleString()}</b>` : ''}<span>Points</span><b>${(G.points || 0).toLocaleString()}</b>` : ''}</div>`; }   // 1.3.3: points on the summary
  let menuBack = 'pause', packFromPause = false;
  // 1.3.3: open / close the Pack (pauses the game while it is open; a phone needs both hands for the buttons)
  function openPack() { if (!INV || !G) return; if (state === 'paused' && menu.dataset.kind === 'pack') { if (packFromPause) { packFromPause = false; showMenu('pause'); } else begin(); return; } if (state !== 'playing') return; pause(); packFromPause = false; showMenu('pack'); }
  menu.addEventListener('click', ev => {
    const b = ev.target.closest('[data-a]'); if (!b) return; Sound.init(); Sound.play('ui');
    const a = b.dataset.a;
    if (a === 'fs') { toggleFullscreen(); b.remove(); return; }
    if (a === 'go' || a === 'resume') begin();
    else if (a === 'pack') { packFromPause = true; menuBack = 'pause'; showMenu('pack'); }   // 1.3.3: Pack from the pause menu
    else if (a === 'packuse') { packUse(b.dataset.i); showMenu('pack'); }
    else if (a === 'rebuild') { suitRebuild(); showMenu('pack'); }
    else if (a === 'packclose') { if (packFromPause) { packFromPause = false; showMenu('pause'); } else begin(); }
    else if (a === 'ext') { if (opts.onMenu) opts.onMenu(b.dataset.x); }      // 1.3.3: host buttons on the pause menu (Pro: Download / Install App)
    else if (a === 'start0') { loadLevel(0, false); begin(); }
    else if (a === 'startSel') { loadLevel(+menu.querySelector('[data-s="lvl"]').value, false); begin(); }
    else if (a === 'respawn') { respawn(); }
    else if (a === 'restart') { if (opts.multiplayer) { respawn(); } else { CP = null; loadLevel(G.index, G.index > 0); begin(); } }
    else if (a === 'cp') { if (loadCp()) begin(); else { loadLevel(G.index, G.index > 0); begin(); } }   // 1.5.0
    else if (a === 'next') { CP = null; saveCarry(); loadLevel(G.index + 1, true); begin(); }
    else if (a === 'settings') { menuBack = menu.dataset.kind; showMenu('settings'); }
    else if (a === 'back') { music(false); showMenu(menuBack); }
    else if (a === 'musicui') { menuBack = menu.dataset.kind; showMenu('music'); }
    else if (a === 'track') { const i = +b.dataset.i; TP.pick = i < 0 ? 'synth' : MUSIC_TRACKS[i].id; Sound.init(); if (i >= 0 && TP.audio) TP.cur = null; music(true); showMenu('music'); }
    else if (a === 'multiplayer') { if (opts.onMultiplayer) opts.onMultiplayer(); }
    else if (a === 'pickchar') {
      const id = b.dataset.id;
      if (PLAYER_MODELS[id]) { S.playerModel = id; saveSettings(); if (G) G.playerModel = id; }
      menu.querySelectorAll('.dfg-char').forEach(el => el.classList.toggle('on', el === b));
    }
    else if (a === 'quit') { if (opts.onQuit) opts.onQuit(); else { state = 'menu'; music(false); showMenu('title'); } }
  });
  menu.addEventListener('input', ev => {
    const k = ev.target.dataset.k; if (!k) return;
    S[k] = ev.target.type === 'checkbox' ? ev.target.checked : ev.target.tagName === 'SELECT' ? ev.target.value : +ev.target.value;
    saveSettings(); Sound.applyVolume(); if (TP.audio) TP.audio.volume = clamp(S.volume * S.music, 0, 1); resize(); H_.fps.style.display = S.showFps ? 'block' : 'none';
    if (k === 'touchScale') touch.querySelectorAll('.dfg-tb').forEach(b => { b.style.transform = `scale(${S.touchScale})`; });
  });
  function saveCarry() { carry.pack = Object.assign({}, G.pack); carry.points = G.points || 0; carry.hp = Math.max(G.hp, 50); carry.armor = G.armor; carry.ammo = Object.assign({}, G.ammo); carry.owned = G.owned.slice(); carry.cur = G.cur; carry.mag = G.mag.slice(); }

  function begin() {
    Sound.init(); state = 'playing'; showMenu(null); last = performance.now();
    music(true);
    if (!isTouch) lockPointer();
  }
  function pause() { if (state !== 'playing') return; state = 'paused'; showMenu('pause'); input.fire = input.mouseFire = false; input.fireTap = 0; music(false); if (document.pointerLockElement) document.exitPointerLock(); }
  function playerDie() { state = 'dead'; music(false); input.fire = input.mouseFire = false; setTimeout(() => { if (state === 'dead' && !destroyed) { showMenu('dead'); if (document.pointerLockElement) document.exitPointerLock(); } }, 1200); }
  // 1.5.3: multiplayer death must not reload the chapter. Reloading put you back at the start pad, wiped remotes,
  // and desynced the co-op fight. Respawn keeps the match and, in co-op, drops you next to a living teammate.
  function openCell(x, y) {
    const cx = Math.floor(x), cy = Math.floor(y);
    if (!G || cx < 1 || cy < 1 || cx >= G.W - 1 || cy >= G.H - 1) return false;
    const i = cy * G.W + cx;
    return !(G.L.wall[i] && !G.L.kind[i]);
  }
  function respawn() {
    if (!G || !opts.multiplayer) return false;
    let x = G.px, y = G.py, yaw = G.yaw;
    const mates = [];
    const addMate = (p) => {
      if (!p || p.live === false) return;
      const px = +p.x, py = +p.y;
      if (!isFinite(px) || !isFinite(py) || (Math.abs(px) + Math.abs(py) < 0.2)) return;   // 0,0 is the join pose, inside the corner wall
      mates.push({ x: px, y: py, yaw: p.yaw || 0 });
    };
    if (typeof opts.getPeers === 'function') (opts.getPeers() || []).forEach(addMate);
    remotes.forEach(r => { if (r && !r._gone) addMate(r); });   // drawn remote bodies, if the relay pose is late
    if (opts.coop && mates.length) {
      mates.sort((a, b) => Math.hypot(a.x - G.px, a.y - G.py) - Math.hypot(b.x - G.px, b.y - G.py));
      const m = mates[0];
      const tries = [[1.25, 0], [-1.25, 0], [0, 1.25], [0, -1.25], [1.1, 1.1], [-1.1, 1.1], [1.1, -1.1], [-1.1, -1.1], [0, 0]];
      let placed = false;
      for (let i = 0; i < tries.length; i++) {
        const nx = (m.x || 0) + tries[i][0], ny = (m.y || 0) + tries[i][1];
        if (openCell(nx, ny)) { x = nx; y = ny; yaw = m.yaw || yaw; placed = true; break; }
      }
      if (!placed && openCell(m.x, m.y)) { x = m.x; y = m.y; }
    } else if (opts.spawnIndex != null) {
      const pads = (G.L.spawns && G.L.spawns.length) ? G.L.spawns : (G.L.spawn ? [G.L.spawn] : []);
      const s = pads.length ? pads[((opts.spawnIndex % pads.length) + pads.length) % pads.length] : null;
      if (s) { x = s.x; y = s.y; yaw = s.r || 0; }
    }
    G.px = x; G.py = y; G.yaw = yaw; G.pitch = 0;
    G.pz = (G.L.fh && G.L.fh[Math.floor(y) * G.W + Math.floor(x)]) || 0;
    G.vx = 0; G.vy = 0; G.vz = 0; G.onGround = true;
    G.hp = 100; G.graceT = Math.max(G.graceT || 0, 2); G.dead = false;
    fire('respawn', { x, y, coop: !!opts.coop });
    begin();
    return true;
  }
  function bossAlive() { return !!(G && G.enemies.some(e => e.def && e.def.boss && e.state !== 'dead')); }
  // Why the exit pads are sealed right now ('' means open).
  function exitSealed() {
    if (bossAlive()) return 'THE EXIT IS SEALED — the minotaur still lives';   // 1.4.2 rule, always first
    if (opts.exitGate) { try { return opts.exitGate(G) || ''; } catch (e) { return ''; } }  // host goal, e.g. the Pro campaign
    return '';                                                                  // no goal: open (every older map)
  }
  function levelComplete() {
    if (state !== 'playing') return;
    if (PK) { G.clearBonus = Math.round(PK.clearPts * (1 + 0.25 * G.index) + Math.max(0, 300 - G.time) * 3); addPoints(G.clearBonus, 'Chapter clear'); }   // 1.3.3: bigger for later chapters, plus a speed bonus
    state = 'won'; Sound.play('win'); music(false); fire('exit');
    input.fire = input.mouseFire = false; if (document.pointerLockElement) document.exitPointerLock();
    showMenu('won'); if (opts.onEvent) opts.onEvent('won', G.index);
  }
  function lockPointer() { try { const p = renderer.domElement.requestPointerLock && renderer.domElement.requestPointerLock(); if (p && p.catch) p.catch(() => {}); } catch (e) {} }

  /* ---------- keyboard & mouse ---------- */
  const onKey = ev => {
    const down = ev.type === 'keydown';
    if (ev.target && /INPUT|SELECT|TEXTAREA/.test(ev.target.tagName)) return;
    input.keys[ev.code] = down;
    if (!down || !G) return;
    if (ev.code === 'KeyE') input.use = true;
    if (ev.code === 'KeyR') input.reload = true;           // latch taps so a quick press is never missed
    if (ev.code === 'Space') input.jump = true;
    if (ev.code === 'Escape' || ev.code === 'KeyP') { if (state === 'playing') pause(); else if (state === 'paused' && ev.code === 'KeyP') begin(); }
    if (INV && (ev.code === 'KeyI' || ev.code === 'KeyB')) { openPack(); return; }   // 1.3.3: I / B toggles the Pack
    if (INV && state === 'playing' && ev.code === 'KeyH') packUse('med');          // quick Med Pack
    if (INV && state === 'playing' && ev.code === 'KeyX') suitRebuild();           // quick suit rebuild
    if (state !== 'playing') return;
    if (/^Digit[1-7]$/.test(ev.code)) { if (CAN) selectMode(+ev.code.slice(5) - 1); else selectWeapon(+ev.code.slice(5) - 1); }
    if (ev.code === 'KeyT') throwGrenade();
    if (ev.code === 'KeyQ' && !CAN) cycleWeapon(1);
    if (ev.code === 'KeyF') { G.flashOn = !G.flashOn; Sound.play('ui'); }
    if (ev.code === 'KeyM' || ev.code === 'Tab') { showBigMap(bigMap.style.display !== 'flex'); ev.preventDefault(); }
    if (['Space', 'ArrowUp', 'ArrowDown'].includes(ev.code)) ev.preventDefault();
  };
  window.addEventListener('keydown', onKey); window.addEventListener('keyup', onKey);
  const cv = renderer.domElement;
  let dragging = false, lx = 0, ly = 0;
  cv.addEventListener('mousedown', ev => {
    if (state !== 'playing') return;
    if (!document.pointerLockElement) lockPointer();
    if (ev.button === 0) { input.mouseFire = true; input.fireTap = performance.now(); }
    dragging = true; lx = ev.clientX; ly = ev.clientY;
  });
  const onMove = ev => {
    if (state !== 'playing') return;
    if (document.pointerLockElement === cv) { input.mdx += ev.movementX || 0; input.mdy += ev.movementY || 0; }
    else if (dragging) { input.mdx += ev.clientX - lx; input.mdy += ev.clientY - ly; lx = ev.clientX; ly = ev.clientY; } // fallback: drag to look
  };
  const onUp = () => { input.mouseFire = false; dragging = false; };
  window.addEventListener('mousemove', onMove); window.addEventListener('mouseup', onUp);
  cv.addEventListener('wheel', ev => { if (state === 'playing') { cycleWeapon(ev.deltaY > 0 ? 1 : -1); ev.preventDefault(); } }, { passive: false });
  // opts.noUnlockPause (multiplayer): letting go of the mouse doesn't pause; a network match can't pause anyway.
  const onLockChange = () => { if (!document.pointerLockElement && state === 'playing' && !isTouch && lockedOnce && !opts.noUnlockPause) pause(); if (document.pointerLockElement) lockedOnce = true; };
  let lockedOnce = false;
  document.addEventListener('pointerlockchange', onLockChange);
  topBtns.addEventListener('click', ev => { const b = ev.target.closest('[data-b]'); if (!b || !G) return; const k = b.dataset.b; if (k === 'pause') { if (state === 'playing') pause(); } else if (k === 'pack') openPack(); else if (k === 'light') G.flashOn = !G.flashOn; else if (k === 'fs') toggleFullscreen(); });
  // Full screen hides the phone's address bar. On Android also try to lock landscape (ignored where unsupported).
  function toggleFullscreen() {
    if (!FS.ok()) return false;
    if (FS.el()) { FS.exit(); return true; }
    FS.enter(container);
    if (isTouch) setTimeout(() => { try { const o = screen.orientation; if (o && o.lock) o.lock('landscape').catch(() => {}); } catch (e) {} }, 200);
    return true;
  }
  // (the automap no longer swallows clicks/touches; close it with M, Tab or the MAP button)

  /* ---------- touch controls: floating joystick (left), drag-to-look (right), buttons ---------- */
  const joy = touch.querySelector('.dfg-joy'), knob = joy.querySelector('i');
  function tStart(ev) {
    if (state !== 'playing') return;
    input.touchAim = true;
    for (const t of ev.changedTouches) {
      const tgt = document.elementFromPoint(t.clientX, t.clientY) || t.target;
      const btn = tgt.closest && tgt.closest('.dfg-tb');
      if (btn) {
        const k = btn.dataset.t; btn.classList.add('down');
        if (k === 'fire') { input.fire = true; input.fireTap = performance.now(); fireTouch = { id: t.identifier, x: t.clientX, y: t.clientY, btn }; }
        else if (k === 'jump') input.jump = true; else if (k === 'use') input.use = true; else if (k === 'swap') { if (CAN && opts.cannon.radial) fire('selector', { open: true }); else cycleWeapon(1); } else if (k === 'reload') input.reload = true; else if (k === 'nade') throwGrenade();
        else if (k === 'run') { input.run = !input.run; btn.classList.toggle('on', input.run); }
        if (k !== 'fire') setTimeout(() => btn.classList.remove('down'), 120);
        continue;
      }
      const zone = tgt.closest && tgt.closest('.dfg-zone');
      if (zone && zone.dataset.z === 'move' && !moveTouch) { const r = root.getBoundingClientRect(); moveTouch = { id: t.identifier, ox: t.clientX, oy: t.clientY }; joy.style.display = 'block'; joy.style.left = (t.clientX - r.left) + 'px'; joy.style.top = (t.clientY - r.top) + 'px'; knob.style.transform = ''; }
      else if (zone && !lookTouch) lookTouch = { id: t.identifier, x: t.clientX, y: t.clientY };
    }
    ev.preventDefault();
  }
  function tMove(ev) {
    for (const t of ev.changedTouches) {
      if (moveTouch && t.identifier === moveTouch.id) {
        let dx = t.clientX - moveTouch.ox, dy = t.clientY - moveTouch.oy;
        const d = Math.hypot(dx, dy), max = 56, dead = 8;
        if (d < dead) { input.joyX = input.joyY = 0; input.autoRun = false; knob.style.transform = ''; }
        else {
          if (d > max) { dx = dx / d * max; dy = dy / d * max; }
          input.joyX = dx / max; input.joyY = dy / max; knob.style.transform = `translate(${dx}px,${dy}px)`;
          input.autoRun = !input.run && input.joyY < -0.72;
        }
      } else if (lookTouch && t.identifier === lookTouch.id) { input.mdx += (t.clientX - lookTouch.x) * 2.0; input.mdy += (t.clientY - lookTouch.y) * 2.0; lookTouch.x = t.clientX; lookTouch.y = t.clientY; }
      else if (fireTouch && t.identifier === fireTouch.id) { input.mdx += (t.clientX - fireTouch.x) * 2.0; input.mdy += (t.clientY - fireTouch.y) * 2.0; fireTouch.x = t.clientX; fireTouch.y = t.clientY; }
    }
    ev.preventDefault();
  }
  function tEnd(ev) {
    for (const t of ev.changedTouches) {
      if (moveTouch && t.identifier === moveTouch.id) { moveTouch = null; input.joyX = input.joyY = 0; input.autoRun = false; joy.style.display = 'none'; }
      if (lookTouch && t.identifier === lookTouch.id) lookTouch = null;
      if (fireTouch && t.identifier === fireTouch.id) { input.fire = false; fireTouch.btn.classList.remove('down'); fireTouch = null; }
    }
  }
  touch.addEventListener('touchstart', tStart, { passive: false }); touch.addEventListener('touchmove', tMove, { passive: false });
  touch.addEventListener('touchend', tEnd); touch.addEventListener('touchcancel', tEnd);
  const onVis = () => { if (document.hidden) pause(); };
  document.addEventListener('visibilitychange', onVis);

  /* ---------- main loop ---------- */
  let adLast = performance.now();
  function frame(now) {
    if (destroyed) return;
    raf = requestAnimationFrame(frame);
    let dt = Math.max(0, Math.min(0.05, (now - last) / 1000)); last = now;
    if (G && G.hitStop > 0) { G.hitStop -= dt; dt *= 0.08; }        // 1.4.0: hit-stop, a few frames of near-freeze on a big hit   // 1.3.4: never negative (begin() stamps last after this frame started: slow phones got an orange / red haze)
    const time = now / 1000;
    if (G && state === 'playing') {
      G.time += dt;
      updatePlayer(dt); updateSurvival(dt);                       // 1.3.3: grace window, regen, suit rebuild
      if (state === 'playing') { updateDoors(dt); updateEnemies(dt, time); updateTactics(dt); cpCheck(); updateProjectiles(dt); fire('tick', dt); }
    } else if (G && state === 'dead') { updateEnemies(dt, time); updateProjectiles(dt); }
    // Paused / dead / on a menu: game logic stops, but multiplayer must keep
    // sending our pose and drawing the other players (1.2.6 host fix).
    if (G && state !== 'playing' && opts.onEvent) { try { opts.onEvent('idle', dt); } catch (e) {} }
    if (G) { remotes.forEach(r => r.update(dt)); updateParticles(dt); updateLights(dt, time); updateHud(dt); render(time, dt); }
    if (S.quality === 'auto' && state === 'playing') {
      adT += (now - adLast) / 1000; adN++;
      if (adT >= 2) { const f = adN / adT, o = dynScale;
        if (f < 45) dynScale = Math.max(0.5, dynScale - (f < 30 ? 0.2 : 0.1)); else if (f > 57) dynScale = Math.min(1, dynScale + 0.05);
        if (dynScale <= 0.5 && f < 30 && opts.post && !postShed) { postShed = true; refreshMarbleExposure(); }   // 1.5.1; 1.5.4 re-cap marble when post drops
        if (o !== dynScale) resize(); adT = adN = 0; }
    } else adT = adN = 0;
    adLast = now;
    fpsAcc += dt; fpsN++; if (fpsAcc > 0.5) { H_.fps.textContent = Math.round(fpsN / fpsAcc) + ' FPS'; fpsAcc = 0; fpsN = 0; }
  }

  /* ---------- start ---------- */
  resize();
  H_.fps.style.display = S.showFps ? 'block' : 'none';
  loadLevel(opts.level || 0, false);
  if (opts.title) { state = 'menu'; showMenu('title'); } else showMenu('start');
  if (opts.autoPlay) begin();
  raf = requestAnimationFrame(frame);

  const handle = {
    get game() { return G; }, get state() { return state; }, camera, renderer,
    // 1.3.0 host hooks: dash, a reward pickup at a spot (mesh optional; needs userData.spin), and a spark burst
    dash() { if (!G || state !== 'playing' || (G.dashCd || 0) > 0) return false; G.dashReq = true; return true; },
    spawnPickup(sub, x, y, z, mesh) {
      if (!G || !PICKUP_DEFS[sub]) return null;
      const m = mesh || buildPickupMesh(sub); m.position.set(x, z, y); G.world.add(m);
      const p = { sub, x, y, z, mesh: m, taken: false, reward: true };   // reward: not counted in the items total
      G.pickups.push(p); return p;
    },
    packUse: id => packUse(id), packAdd: id => packAdd(id), suitRebuild: () => suitRebuild(), openPack: () => openPack(), addPoints: (n, why) => addPoints(n, why),   // 1.3.3 survival layer
    endGrace: () => endGrace(),
    damagePlayer: (dmg, x, y) => { if (G && dmg > 0) damagePlayer(dmg, x, y); },   // 1.3.3: multiplayer hits from another player / the host's boss (was missing, so PvP hits never landed)
    checkpoint: { save: why => G && saveCp(why || 'manual'), load: () => loadCp(), get: () => CP, restore: c => { if (!c) return false; CP = c; return loadCp(); } },   // 1.5.0; 1.5.4 restore = Pro save slots
    cannon: CAN ? { modes: CAN, index: () => modeI(), select: k => selectMode(k), cycle: d => cycleWeapon(d || 1) } : null,   // 1.5.0
    explodeAt: (x, y, z, rad) => { if (G) explode(x, y, z, 0, rad || 1.9, 'remote'); },
    sparks: (x, y, z, n, color) => sparks(x, z, y, n, color), begin, pause, loadLevel, selectWeapon, shoot: () => shoot(), startReload: () => startReload(), weaponMeshes, music: TP, get dynScale() { return dynScale; }, set dynScale(v) { dynScale = v; resize(); }, toggleFullscreen, damagePlayer, levelComplete,
    createRemotePlayer(modelId, o) { return createRemotePlayer(modelId, Object.assign({}, o, { session })); },
    playRemoteShot(shot) { return playRemoteShot(shot); },
    lineClear(x1, y1, x2, y2) { return !!G && los(x1, y1, x2, y2); },
    remoteFx(m) { return remoteFx(m); }, setCombat(on) { if (G) G.combat = !!on; },
    coopHit(i, dmg) { const e = G && G.enemies[i | 0]; if (!e || e.state === 'dead' || !(dmg > 0)) return false; damageEnemy(e, dmg, false, true); return true; },   // 1.3.3: partner's hit on enemy i
    respawn() { return respawn(); },   // 1.5.3: multiplayer death comes back into the same match
    throwGrenade: () => throwGrenade(), explode: (x, y, z, dmg, rad, owner, src) => explode(x, y, z, dmg, rad, owner, src),
    spawnGrenade: (o, x, y, z, vx, vy, vz) => spawnGrenade(o, x, y, z, vx, vy, vz), showBigMap: on => showBigMap(on), get bigMapOpen() { return bigMap.style.display === 'flex'; },
    destroy() {
      destroyed = true; if (activeSession === session) activeSession = null; remotes.slice().forEach(r => { try { r.dispose(); } catch (e) {} }); cancelAnimationFrame(raf); clearInterval(TP.fadeI); Sound.music(false); if (TP.audio) { TP.audio.pause(); TP.audio.removeAttribute('src'); }
      window.removeEventListener('keydown', onKey); window.removeEventListener('keyup', onKey); window.removeEventListener('mousemove', onMove); window.removeEventListener('mouseup', onUp);
      window.removeEventListener('resize', resize); window.removeEventListener('orientationchange', onOrient); if (window.visualViewport) window.visualViewport.removeEventListener('resize', onOrient); if (FS.el()) FS.exit(); document.removeEventListener('pointerlockchange', onLockChange); document.removeEventListener('visibilitychange', onVis);
      if (ro) ro.disconnect(); if (document.pointerLockElement) document.exitPointerLock();
      if (G) disposeLevel(); if (POST) { POST.dispose(); POST = null; } renderer.dispose(); try { renderer.forceContextLoss(); } catch (e) {}
      root.remove();
    }
  };
  // test hook: step the AI deterministically (the game itself never calls this)
  window.RETROENGINE_DEBUG = { handle, THREE, input, los: (a, b, c, d) => los(a, b, c, d), findCover: (e, R) => findCover(e, R), damageEnemy: (e, d, byPlayer) => damageEnemy(e, d, byPlayer), remotes: () => remotes.slice(), diff: () => diff(),
    step(dt, n) { for (let i = 0; i < (n || 1); i++) { G.time += dt; updateEnemies(dt, G.time); updateProjectiles(dt); updateDoors(dt); } },
    fxStep(dt, n) { for (let i = 0; i < (n || 1); i++) updateParticles(dt); },   // 1.5.0 QA: advance effects only (explosion stills)
    findBoss: () => G && G.enemies.find(e => e.def && e.def.boss), bossAlive: () => bossAlive(), exitUnlocked: () => !exitSealed(),
    musicTrack: () => TP.cur,   // 1.3.0 test hook: id of the music track loaded right now
    killMinions() { if (!G) return 0; let n = 0; G.enemies.forEach(e => { if ((!e.def || !e.def.boss) && e.state !== 'dead') { damageEnemy(e, 9999); n++; } }); return n; },
    awakenBoss() { if (G) G.combat = true; const b = G && G.enemies.find(e => e.def && e.def.boss); if (b && b.state === 'seated') { b.state = 'rising'; b.t = 0; msg('THE MINOTAUR AWAKENS'); } return b; },
    setPlayer(x, y, z, yaw) { if (!G) return; G.px = x; G.py = y; if (z != null) G.pz = z; if (yaw != null) G.yaw = yaw; },
    shedPost() {   // 1.5.4 QA: drop the post stack the way phone Auto does when the frame rate falls, then re-cap marble exposure
      postShed = true; refreshMarbleExposure();
      return { postShed, exposure: renderer.toneMappingExposure, tone: renderer.toneMapping, post: !(!opts.post || Q() === QUALITY.low || postShed) };
    },
    postState() { return { postShed, quality: S.quality, autoTier: AUTO_TIER, exposure: renderer.toneMappingExposure, tone: renderer.toneMapping, post: !(!opts.post || Q() === QUALITY.low || postShed), marble: !!(G && G.marbleHere), pr: renderer.getPixelRatio() }; },
    forceWarp() { const b = G && G.enemies.find(e => e.def && e.def.boss); if (!b) return null; const dest = pickWarpNear(G.px, G.py, 2.5); showWarpTelegraph(dest.x, dest.y, dest.z + 0.02); b.state = 'warping'; b.t = 0; b.warpTo = dest; return dest; },
    forcePalm() { const b = G && G.enemies.find(e => e.def && e.def.boss); if (!b) return; const mz = b.z + b.def.h * 0.62, dx = G.px - b.x, dy = G.py - b.y, tz = G.pz + 0.45, d3 = Math.max(0.2, Math.hypot(dx, dy, tz - mz)); spawnProj('enemy', 'palm', b.x, b.y, mz, dx / d3, dy / d3, (tz - mz) / d3, 7.5, 0, 0); }
  };
  return handle;
}


/* Exported game boot: full-screen title menu. */
function boot(project) {
  document.body.style.margin = '0';
  const host = document.createElement('div'); host.style.cssText = 'position:fixed;inset:0';
  document.body.appendChild(host);
  if (!THREE) { host.innerHTML = '<p style="color:#fff;font:16px sans-serif;padding:20px">Could not load Three.js from the internet. Connect once and reload.</p>'; return; }
  return play(host, project, { title: true });
}

/* ---------- .retro pack / unpack (no editor dependency) ---------- */
const RETRO_FORMAT = 'retroengine-level', RETRO_VERSION = 1;
const GRID_KEYS = ['wall', 'kind', 'floor', 'ceil', 'fh'];
function rle(a) { const o = []; for (let i = 0; i < a.length;) { let j = i; while (j < a.length && a[j] === a[i]) j++; o.push(j - i === 1 ? [a[i]] : [a[i], j - i]); i = j; } return o; }
function unrle(r, n) { const o = []; if (!Array.isArray(r)) throw new Error('grid data damaged'); for (const run of r) { const c = Math.min(n, (run && run[1]) | 0 || 1); for (let k = 0; k < c; k++) o.push(run[0]); if (o.length > n) break; } if (o.length !== n) throw new Error('grid size mismatch'); return o; }
const MODEL_SRC_OK = v => /^https?:\/\/[^\s"'<>]+$/i.test(v) || /^data:(model\/gltf-binary|application\/octet-stream)?;base64,[A-Za-z0-9+/=]+$/.test(v);
function packLevel(lv, models) {
  const L = JSON.parse(JSON.stringify(lv)), grid = {};
  GRID_KEYS.forEach(k => { grid[k] = rle(L[k] || []); delete L[k]; });
  L.ents = (L.ents || []).map(e => { const c = Object.assign({}, e); delete c.id; return c; });
  if (L.props) delete L.props.scriptPending;
  const out = { format: RETRO_FORMAT, version: RETRO_VERSION, app: 'DMB Tech 1 ' + VERSION, level: L, grid };
  if (models && typeof models === 'object' && Object.keys(models).length) out.assets = { models };
  return out;
}
function unpackLevel(o) {
  if (!o || typeof o !== 'object') throw new Error('not a DMB Tech 1 level');
  if (Array.isArray(o.levels)) return { project: { name: o.name || 'Untitled', levels: o.levels.map(normalizeLevel), models: Object.assign({}, o.models || {}) } };
  if (o.format !== RETRO_FORMAT) throw new Error('not a DMB Tech 1 level file');
  if ((o.version | 0) > RETRO_VERSION) throw new Error('made with a newer DMB Tech 1 (format v' + o.version + ')');
  const L = Object.assign({}, o.level || {}), w = L.w | 0, h = L.h | 0;
  if (w < 8 || h < 8 || w > 128 || h > 128) throw new Error('level size must be 8–128 cells');
  GRID_KEYS.forEach(k => { if (o.grid && o.grid[k]) L[k] = unrle(o.grid[k], w * h); });
  const T = ['enemy', 'pickup', 'prop', 'light', 'exit'];
  L.ents = (Array.isArray(L.ents) ? L.ents : []).filter(e => e && T.includes(e.t) && isFinite(e.x) && isFinite(e.y) && e.x >= 0 && e.y >= 0 && e.x <= w && e.y <= h).slice(0, 3000);
  const lv = normalizeLevel(L), models = {}, am = (o.assets && o.assets.models) || {};
  Object.keys(am).forEach(k => { if (/^(enemy|prop)_[a-z_]+$/.test(k) && MODEL_SRC_OK(String(am[k]))) models[k] = String(am[k]); });
  return { level: lv, models };
}

function registerWeapon(def) {
  if (!def || typeof def !== 'object') throw new Error('weapon def required');
  const w = {
    id: def.id || ('w' + WEAPON_DEFS.length),
    name: def.name || def.id || 'Custom',
    ammo: def.ammo === undefined ? null : def.ammo,
    cd: def.cd == null ? 0.2 : +def.cd,
    dmg: def.dmg == null ? 12 : +def.dmg,
    pellets: def.pellets == null ? 1 : +def.pellets,
    spread: def.spread == null ? 0.02 : +def.spread,
    auto: !!def.auto,
    recoil: def.recoil == null ? 0.1 : +def.recoil,
    snd: def.snd || 'shoot'
  };
  if (def.proj) w.proj = def.proj;
  if (def.speed != null) w.speed = +def.speed;
  if (def.splash != null) w.splash = +def.splash;
  if (def.melee) { w.melee = true; w.range = def.range == null ? 1.15 : +def.range; }
  const i = WEAPON_DEFS.findIndex(x => x.id === w.id);
  if (i >= 0) { WEAPON_DEFS[i] = Object.assign({}, WEAPON_DEFS[i], w); return i; }
  WEAPON_DEFS.push(w);
  MAG_SIZE.push(def.mag == null ? 0 : +def.mag);
  RELOAD_TIME.push(def.reload == null ? 0 : +def.reload);
  return WEAPON_DEFS.length - 1;
}
// 1.5.0: ONE arm cannon with a mode selector (opts.cannon, Pro). One view model, four fire modes, each with its own colour.
// Modes are ordinary weapon entries (registered once) so co-op shots, hit events and the HUD keep working; G.owned holds only them.
const CANNON_MODES = [
  { id: 'pulse',   label: 'PULSE',   color: 0x4fe8ff, css: '#4fe8ff', base: 'pistol' },
  { id: 'rockets', label: 'ROCKETS', color: 0xff6a1a, css: '#ff6a1a', def: { id: 'c_rockets', name: 'Rockets', ammo: 'rockets', cd: 0.8, dmg: 110, proj: 'rocket', speed: 10, splash: 2.1, snd: 'rocket', recoil: 0.3 }, x: { noMag: true, kick: 0.05 } },
  { id: 'emp',     label: 'EMP',     color: 0xa48cff, css: '#a48cff', def: { id: 'c_emp', name: 'EMP', ammo: 'cells', cd: 1.1, dmg: 0, snd: 'empcharge' }, x: { noMag: true, cost: 10, kick: 0.03, emp: { range: 8.5, cone: 0.62, dmg: 40, stun: 3.6, charge: 0.3 } } },
  { id: 'cal50',   label: '.50 CAL', color: 0xffc21a, css: '#ffc21a', def: { id: 'c_cal50', name: '.50 Cal', ammo: 'bullets', cd: 0.072, dmg: 12, pellets: 1, spread: 0.026, auto: true, snd: 'cal50', recoil: 0.12 }, x: { noMag: true, kick: 0.009, armorMul: 1.9, heat: { per: 0.03, cool: 0.6, lock: 2.2 } } }
];
// Old gun / ammo pickups in the maps feed the cannon's modes instead (no floating guns in a cannon game).
const CANNON_PICK = { w_shotgun: 'c_rockets', ammo_shells: 'c_rockets', w_rocket: 'c_rockets', w_law: 'c_rockets', w_rifle: 'c_belt', w_plasma: 'c_cells', ammo_cells: 'c_cells' };
function cannonModes(spec) {
  PICKUP_DEFS.c_rockets = PICKUP_DEFS.c_rockets || { name: 'Rockets +2', give: { rockets: 2 } };
  PICKUP_DEFS.c_belt = PICKUP_DEFS.c_belt || { name: '.50 Cal belt +60', give: { bullets: 60 } };
  PICKUP_DEFS.c_cells = PICKUP_DEFS.c_cells || { name: 'EMP cells +20', give: { cells: 20 } };
  return CANNON_MODES.map(m => {
    let w = m.base ? WEAPON_DEFS.findIndex(d => d.id === m.base) : registerWeapon(m.def);
    if (m.x) Object.assign(WEAPON_DEFS[w], m.x);
    const o = Object.assign({}, m, { w }); if (spec && spec.modes && spec.modes[m.id]) Object.assign(WEAPON_DEFS[w], spec.modes[m.id]);
    return o;
  });
}
// 1.3.0: thruster dash tuning (used only when a host calls handle.dash())
const DASH = { speed: 10.5, time: 0.18, cd: 0.9 };
function registerEnemy(def) {
  if (!def || !def.id) throw new Error('enemy def needs an id');
  ENEMY_DEFS[def.id] = Object.assign({}, ENEMY_DEFS[def.id] || {}, def);
  return def.id;
}

return {
  VERSION, HOSTED_BASE, MUSIC_TRACKS, LIGHT_PRESETS, ASSET_PACK, PLAYER_MODELS, PLAYER_CLIPS, createRemotePlayer, applySuitColor, play, boot, Sound, S, saveSettings, planSigns, GRENADE,
  TEX_DEFS, WALL_TEXTURES, FLOOR_TEXTURES, CEIL_TEXTURES, SKIES, ENEMY_DEFS, WEAPON_DEFS, PICKUP_DEFS, PROP_DEFS, KEY_COLORS, THREE, DASH, MAG_SIZE,
  getThumb, newLevel, normalizeLevel, validateLevel, defaultProps, STEP_H,
  packLevel, unpackLevel, registerWeapon, registerEnemy, RETRO_FORMAT, GRID_KEYS, rle, unrle
};
} /* end of DFRuntime */


/* ---------- public factory for third-party pages ---------- */
function resolveTarget(target) {
  const el = typeof target === 'string' ? document.querySelector(target) : target;
  if (!el) throw new Error('DMB Tech 1: container not found');
  if (el.tagName === 'CANVAS') {
    const wrap = document.createElement('div');
    wrap.style.cssText = 'position:relative;width:100%;height:100%;';
    el.replaceWith(wrap);
    el.style.display = 'none';
    wrap.appendChild(el);
    return wrap;
  }
  return el;
}

export function createEngine(target, options) {
  options = options || {};
  const runtime = createRuntime();
  if (options.settings) Object.assign(runtime.S, options.settings);
  ['sens', 'aimAssist', 'aimAssistMouse', 'volume', 'fov', 'invertY', 'difficulty', 'quality', 'showFps', 'playerModel'].forEach(k => {
    if (options[k] !== undefined) runtime.S[k] = options[k];
  });
  const container = resolveTarget(target);
  const listeners = Object.create(null);
  let handle = null;
  let emitReady = false;
  const queuedEvents = [];

  function emit(ev, arg) {
    // play() fires 'start' before it returns the handle. Queue host listeners until loadMap assigns it
    // so engine.game / engine.api are available. Map scripts still run immediately inside the runtime.
    if (!emitReady) { queuedEvents.push([ev, arg]); return; }
    const hs = listeners[ev];
    if (!hs) return;
    hs.slice().forEach(fn => { try { fn(arg); } catch (e) { console.warn('DMB Tech 1 listener', e); } });
  }
  function flushEvents() {
    emitReady = true;
    while (queuedEvents.length) {
      const rec = queuedEvents.shift();
      emit(rec[0], rec[1]);
    }
  }
  function toProject(data) {
    if (!data || typeof data !== 'object') throw new Error('DMB Tech 1: unrecognized map');
    if (Array.isArray(data.levels)) {
      return { name: data.name || 'Untitled', levels: data.levels, models: data.models || {}, useAssetPack: data.useAssetPack, assetBase: data.assetBase };
    }
    if (data.format === 'retroengine-level' || (data.level && data.grid)) {
      const u = runtime.unpackLevel(data);
      return { name: (u.level && u.level.name) || 'Untitled', levels: [u.level], models: u.models || {} };
    }
    if (data.w && data.h) return { name: data.name || 'Untitled', levels: [data], models: {} };
    throw new Error('DMB Tech 1: unrecognized map');
  }

  const engine = {
    VERSION,
    get runtime() { return runtime; },
    get handle() { return handle; },
    get game() { return handle && handle.game; },
    get state() { return handle ? handle.state : 'idle'; },
    get api() { return handle && handle.game && handle.game.scriptApi; },
    async loadMap(src) {
      if (handle) { try { handle.destroy(); } catch (e) {} handle = null; }
      let data = src;
      if (typeof src === 'string') {
        const t = src.trim();
        if (t.charAt(0) === '{' || t.charAt(0) === '[') data = JSON.parse(t);
        else {
          const res = await fetch(src);
          if (!res.ok) throw new Error('DMB Tech 1: could not load map ' + src + ' (' + res.status + ')');
          data = await res.json();
        }
      }
      const project = toProject(data);
      const playOpts = {
        assets: options.assets,
        assetBase: options.assetBase,
        autoPlay: false,
        onEvent: (ev, arg) => emit(ev, arg)
      };
      handle = runtime.play(container, project, playOpts);
      flushEvents();
      if (options.autoPlay) engine.start();
      return engine;
    },
    start() {
      if (!handle || handle.nogl) throw new Error('DMB Tech 1: load a map first');
      if (handle.begin) handle.begin();
      return engine;
    },
    pause() { if (handle && handle.pause) handle.pause(); return engine; },
    resume() { if (handle && handle.begin) handle.begin(); return engine; },
    stop() { if (handle) { try { handle.destroy(); } catch (e) {} handle = null; } return engine; },
    dispose() { return engine.stop(); },
    on(ev, fn) {
      if (typeof fn !== 'function') throw new Error('DMB Tech 1: on() needs a function');
      (listeners[ev] = listeners[ev] || []).push(fn);
      return () => { listeners[ev] = (listeners[ev] || []).filter(f => f !== fn); };
    },
    setOption(key, value) {
      if (key && typeof key === 'object') Object.keys(key).forEach(k => { runtime.S[k] = key[k]; });
      else runtime.S[key] = value;
      if (runtime.saveSettings) runtime.saveSettings();
      return engine;
    },
    registerWeapon(def) { return runtime.registerWeapon(def); },
    registerEnemy(def) { return runtime.registerEnemy(def); },
    createRemotePlayer(modelId, opts) { return runtime.createRemotePlayer(modelId, opts); },
    get PLAYER_MODELS() { return runtime.PLAYER_MODELS; },
    shoot() { if (handle && handle.shoot) handle.shoot(); },
    packLevel(level, models) { return runtime.packLevel(level, models); },
    unpackLevel(obj) { return runtime.unpackLevel(obj); }
  };
  return engine;
}

export const DMBTech1 = { VERSION, createEngine, createRuntime };
export default DMBTech1;
