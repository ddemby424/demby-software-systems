/* install.js — 1.6.1 (1.6.3: always-visible button + install sheet + offline status; 1.6.4: live version check + Update now): "Play Online" or "Download / Install App" for Pro.
   - Registers sw.js (a tiny network-first service worker) so Chrome / Edge / Samsung Internet treat Pro as
     an installable app and fire `beforeinstallprompt`.
   - Catches that event early, so the Install button can open the browser's own one-tap install dialog.
   - Where the browser never fires it (Safari / iOS, Firefox, or a prompt that was dismissed), the button shows
     a short two-line tip with the exact steps for that browser instead.
   - Already running as an installed app? The button is not shown at all. */
let deferred = null;                                               // the saved beforeinstallprompt event
const listeners = new Set();                                       // title card re-renders when install state changes

export function initInstall() {
  window.addEventListener('beforeinstallprompt', e => {            // Chrome/Edge/Android: install is possible
    e.preventDefault();                                            // keep the mini-infobar away; we have our own button
    deferred = e; listeners.forEach(f => f());
  });
  window.addEventListener('appinstalled', () => {                  // installed (from our button or the browser menu)
    deferred = null; try { localStorage.setItem('pro.installed', '1'); } catch (e) {}
    listeners.forEach(f => f());
  });
  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {   // file:// pages cannot have one
    window.addEventListener('load', () => { navigator.serviceWorker.register('sw.js?v=' + APP_VERSION, { scope: './', updateViaCache: 'none' }).catch(() => {}); });   // 2.3: cache-bust the worker itself so an installed Fold app picks up the new build
  }
}
export function onInstallChange(f) { listeners.add(f); return () => listeners.delete(f); }

// True when Pro is already running as an installed app (home-screen icon / desktop window).
export function isInstalled() {
  return ['standalone', 'fullscreen', 'minimal-ui'].some(m => window.matchMedia && matchMedia('(display-mode: ' + m + ')').matches)
    || navigator.standalone === true;                              // iOS Safari's own flag
}
export function canPrompt() { return !!deferred; }                 // one-tap install dialog is ready

// Exact steps for browsers that do not offer the one-tap dialog. Two short lines.
export function installSteps() {
  const ua = navigator.userAgent || '';
  const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);   // iPadOS says "Mac"
  if (ios) return ['On iPhone / iPad (Safari): tap Share ⬆︎', 'then “Add to Home Screen”.'];
  if (/SamsungBrowser/.test(ua)) return ['Samsung Internet: tap the menu ≡', 'then “Add page to” → “Home screen”.'];
  if (/Firefox|FxiOS/.test(ua)) return ['Firefox cannot install web apps:', 'open this page in Chrome or Edge, then Install.'];
  if (/Android/.test(ua)) return ['Chrome on Android: tap the menu ⋮', 'then “Install app” (or “Add to Home screen”).'];
  if (/Safari/.test(ua) && !/Chrome|Chromium|Edg/.test(ua)) return ['Safari on Mac: File menu', 'then “Add to Dock…”.'];
  return ['Chrome / Edge: the install icon in the address bar,', 'or menu ⋮ → “Install Pro”.'];
}

// Open the browser's install dialog. Resolves 'accepted', 'dismissed', or 'unavailable' (show the steps).
export async function promptInstall() {
  if (!deferred) return 'unavailable';
  const e = deferred; deferred = null;                             // the event can only be used once
  try { await e.prompt(); const c = await e.userChoice; listeners.forEach(f => f()); return c && c.outcome === 'accepted' ? 'accepted' : 'dismissed'; }
  catch (err) { return 'unavailable'; }
}

// 1.6.3: ask the service worker how much of Pro is saved for offline play.
// Resolves { sw: 'none' | 'starting' | 'on', files, core, maps } ('none' = this browser or file:// has no service worker).
export function offlineStatus() {
  if (!('serviceWorker' in navigator) || !/^https?:$/.test(location.protocol)) return Promise.resolve({ sw: 'none', files: 0, core: false, maps: 0 });
  const ctl = navigator.serviceWorker.controller;
  if (!ctl) return Promise.resolve({ sw: 'starting', files: 0, core: false, maps: 0 });   // registered, takes over after the first load
  return new Promise(res => {
    const done = d => { navigator.serviceWorker.removeEventListener('message', on); res(d); };
    const on = ev => { if (ev.data && ev.data.type === 'status') done({ sw: 'on', files: ev.data.files, core: !!ev.data.core, maps: ev.data.maps || 0 }); };
    navigator.serviceWorker.addEventListener('message', on);
    ctl.postMessage({ type: 'status' });
    setTimeout(() => done({ sw: 'on', files: 0, core: false, maps: 0 }), 1500);   // no answer: say "on" without numbers
  });
}

// 1.6.4: the version of the code that is running right now (this file is loaded with the same ?v= as the rest of Pro).
export const APP_VERSION = '3.0.0-rc1';
function cmpVer(a, b) {                                            // '1.6.10' > '1.6.9'
  const x = String(a).split('.').map(n => parseInt(n, 10) || 0), y = String(b).split('.').map(n => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(x.length, y.length); i++) { const d = (x[i] || 0) - (y[i] || 0); if (d) return d > 0 ? 1 : -1; }
  return 0;
}
// Fetch the deployed version.json fresh (cache-busted, never from any cache) and ask the service worker to look for a
// new sw.js too. Resolves { state: 'current' | 'update' | 'offline', running, latest, engine, notes }.
export async function checkLatest() {
  let reg = null;
  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
    try { reg = await navigator.serviceWorker.getRegistration(); if (reg) reg.update().catch(() => {}); } catch (e) { reg = null; }
  }
  try {
    const r = await fetch('version.json?t=' + Date.now(), { cache: 'no-store' });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const j = await r.json(), latest = String(j.version || '');
    const newer = cmpVer(latest, APP_VERSION) > 0;
    return { state: newer ? 'update' : 'current', running: APP_VERSION, latest, engine: j.engine || '', notes: j.notes || '', sw: !!reg };
  } catch (e) {
    return { state: 'offline', running: APP_VERSION, latest: '', engine: '', notes: '', sw: !!reg };
  }
}
// Update now: let a waiting new service worker take over, drop every older Pro cache, and reload the newest build
// (?v=<latest> on the page URL also skips the browser's own HTTP cache of index.html).
export async function updateNow(latest) {
  const want = latest || String(Date.now());
  try {
    const reg = 'serviceWorker' in navigator ? await navigator.serviceWorker.getRegistration() : null;
    if (reg) { await reg.update().catch(() => {}); const w = reg.waiting || reg.installing; if (w) w.postMessage({ type: 'skipWaiting' }); }
  } catch (e) {}
  try { if (window.caches) { const keys = await caches.keys(); await Promise.all(keys.filter(k => /^pro-/.test(k) && !k.endsWith('-' + want)).map(k => caches.delete(k))); } } catch (e) {}
  const u = new URL(location.href); u.searchParams.set('v', want);
  window.PRO_UPDATE_RELOAD = u.href;                               // test hook
  location.replace(u.href);
}

// Test hook: lets the automated checks fake a beforeinstallprompt event.
window.PRO_INSTALL = { get deferred() { return deferred; }, set deferred(v) { deferred = v; listeners.forEach(f => f()); }, installSteps, isInstalled, offlineStatus, checkLatest, updateNow, APP_VERSION };
