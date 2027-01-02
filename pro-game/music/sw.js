/* Pro Music service worker: cache the shell so the player opens offline after the first visit.
   User tracks live in IndexedDB, not in this cache. Built-in MP3s are cached as they play. */
const VER = 'pro-music-1';
const SHELL = [
  './', 'index.html', 'app.js', 'player.js', 'music.css', 'manifest.webmanifest',
  'vendor/Tone.js', 'assets/icon-192.png', 'assets/icon-512.png',
  'fonts/Orbitron-Variable.ttf', 'fonts/OFL-Orbitron.txt',
  '../retroengine/pro/assets/pro_splash.webp'
];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(VER).then(c => Promise.all(SHELL.map(u => c.add(u).catch(() => {})))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== VER).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET') return;
  e.respondWith(fetch(r).then(res => {
    if (res && res.status === 200) { const c = res.clone(); caches.open(VER).then(s => s.put(r, c)).catch(() => {}); }
    return res;
  }).catch(() => caches.match(r).then(m => m || caches.match('index.html'))));
});
