/* app.js — standalone Pro Music PWA. Uses the same player.js as the in-game overlay. */
(function () {
  const TRACKS = [
    { id: 'seismic', title: 'Seismic', artist: 'Shane Ivers', url: '../retroengine/assets/music/seismic.mp3' },
    { id: 'lewis_and_dekalb', title: 'Lewis and Dekalb', artist: 'Kevin MacLeod', url: '../retroengine/assets/music/lewis_and_dekalb.mp3' },
    { id: 'griphop', title: 'Griphop', artist: 'Kevin MacLeod', url: '../retroengine/assets/music/griphop.mp3' },
    { id: 'hitman', title: 'Hitman', artist: 'Kevin MacLeod', url: '../retroengine/assets/music/hitman.mp3' },
    { id: 'volatile_reaction', title: 'Volatile Reaction', artist: 'Kevin MacLeod', url: '../retroengine/assets/music/volatile_reaction.mp3' },
    { id: 'industrial_revolution', title: 'Industrial Revolution', artist: 'Kevin MacLeod', url: '../retroengine/assets/music/industrial_revolution.mp3' },
    { id: 'danger_storm', title: 'Danger Storm', artist: 'Kevin MacLeod', url: '../retroengine/assets/music/danger_storm.mp3' },
    { id: 'pyro', title: 'Pyro', artist: 'cinameng', url: '../retroengine/pro/assets/music/pyro.mp3' },
    { id: 'endochde', title: 'endochde', artist: 'cinameng', url: '../retroengine/pro/assets/music/endochde.mp3' },
    { id: 'corrupt_data_stream', title: 'Corrupt Data Stream', artist: 'Tsorthan Grove', url: '../retroengine/pro/assets/music/corrupt_data_stream.mp3' },
    { id: 'bass_angel', title: 'Bass Angel', artist: 'Darcy D. Demby', url: '../retroengine/pro/assets/music/bass_angel.mp3' },
    { id: 'old_school_flavor', title: 'Old School Flavor', artist: 'Darcy D. Demby', url: '../retroengine/pro/assets/music/old_school_flavor.mp3' },
    { id: 'jungle_slap', title: 'Jungle Slap', artist: 'Darcy D. Demby', url: '../retroengine/pro/assets/music/jungle_slap.mp3' }
  ];

  async function boot() {
    const idle = document.getElementById('idle');
    const start = document.getElementById('start');
    start.addEventListener('click', async () => {
      start.disabled = true; start.textContent = 'Starting…';
      try {
        const api = await createProMusic({ mode: 'app', tracks: TRACKS, toneSrc: 'vendor/Tone.js', root: document.body });
        idle.style.display = 'none';
        api.open();
        window.PRO_MUSIC_READY = true;
      } catch (e) {
        start.disabled = false; start.textContent = 'Open player';
        alert('Pro Music could not start: ' + e.message);
      }
    });
  }

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('sw.js', { scope: './', updateViaCache: 'none' }).catch(() => {});
    });
  }
  boot();
})();
