// PRO 2.0 front end: title, main menu, chapter select, briefings, options, access codes, results, ending and credits.
// Art direction: Pandemonium Inc. corporate horror. Near-black, bone white, hazard amber, one blood-red accent.
// Fonts (SIL OFL, self-hosted in assets/fonts): Big Shoulders Display for display type, IBM Plex Mono for text.
// Everything here is plain DOM + CSS; the hero is the live 3D suit (viewer.js) standing in a lit CSS set.
import { mountPro } from './viewer.js?v=3.0.0-rc2';

const ICON = {   // one consistent 24px line-icon set (2px stroke, square caps)
  play: '<path d="M7 4l12 8-12 8z"/>',
  cont: '<path d="M5 4l9 8-9 8M14 4l6 8-6 8"/>',
  grid: '<path d="M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z"/>',
  users: '<path d="M9 11a4 4 0 100-8 4 4 0 000 8zM2 21v-1a6 6 0 0112 0v1M16 3.5a4 4 0 010 7.5M22 21v-1a6 6 0 00-4-5.6"/>',
  gear: '<path d="M12 15a3 3 0 100-6 3 3 0 000 6z"/><path d="M19 12l2-1-1-3-2 .3-1.3-1.3.3-2-3-1-1 2h-2l-1-2-3 1 .3 2L6 7.3 4 7 3 10l2 1v2l-2 1 1 3 2-.3 1.3 1.3-.3 2 3 1 1-2h2l1 2 3-1-.3-2 1.3-1.3 2 .3 1-3-2-1z"/>',
  key: '<path d="M14 10a4 4 0 11-1.2-2.8L21 15v3h-3v-2h-2v-2h-2"/>',
  down: '<path d="M12 3v12M6 10l6 6 6-6M4 21h16"/>',
  info: '<path d="M12 2a10 10 0 100 20 10 10 0 000-20zM12 11v6M12 7v.5"/>',
  back: '<path d="M15 4l-8 8 8 8"/>',
  lock: '<path d="M6 11h12v10H6zM8 11V7a4 4 0 018 0v4"/>',
  check: '<path d="M4 12l5 5L20 6"/>',
  suit: '<path d="M8 3h8l2 5-3 2v11H9V10L6 8z"/>',
  film: '<path d="M3 5h18v14H3zM7 5v14M17 5v14M3 9h4M3 15h4M17 9h4M17 15h4"/>'
};
const ico = (n, cls) => `<svg class="fr-ico${cls ? ' ' + cls : ''}" viewBox="0 0 24 24" aria-hidden="true">${ICON[n] || ''}</svg>`;
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const MODE_SVG = {   // 2.0 r2: the arm cannon's mode icons (same set as the HUD)
  pulse: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="2.6"/><circle cx="12" cy="12" r="6.4"/><circle cx="12" cy="12" r="10" opacity=".45"/></svg>',
  rockets: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M12 2.5c2.6 2.4 3.8 6 3.8 10l-3.8 3-3.8-3c0-4 1.2-7.6 3.8-10z"/><path d="M8.2 12.5 5.5 16.5h3.2M15.8 12.5l2.7 4h-3.2M10.5 18.5 12 21.5l1.5-3"/></svg>',
  emp: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M13.5 2 5 13.2h6.2L10 22l9-11.6h-6.3z"/></svg>',
  cal50: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M9.2 21.5V10c0-4.2 1.4-6.8 2.8-8 1.4 1.2 2.8 3.8 2.8 8v11.5z"/><path d="M9.2 15.5h5.6M9.2 18.5h5.6"/></svg>'
};
const pad2 = n => String(n).padStart(2, '0');
const clean = n => String(n || '').replace(/^\d+ · /, '');
const fmtT = s => { s = Math.max(0, Math.round(s || 0)); return Math.floor(s / 60) + ':' + pad2(s % 60); };
// Where each chapter sits in the building (one line of flavour per chapter tile).
const PLACE = ['SUBLEVEL 9 · R&D', 'SUBLEVEL 8 · HOLDING', 'SUBLEVEL 7 · OUTFLOW', 'PLANT 4 · ASSEMBLY', 'HQ ROOF · PAD 2', 'CATACOMBS · RELAY', 'TOWER · GROUND', 'TOWER · FLOOR 31', 'TOWER · FLOOR 66', 'BELOW EVERYTHING'];

/* ---- tactile UI sounds: synthesised (Web Audio), no files ---- */
function makeUiSfx(RT) {
  let ctx = null, out = null;
  const vol = () => { const S = RT.S || {}; return (S.volume == null ? 0.8 : S.volume) * (S.sfx == null ? 0.9 : S.sfx); };
  function ok() {
    if (!ctx) { const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return false; try { ctx = new AC(); out = ctx.createGain(); out.connect(ctx.destination); } catch (e) { return false; } }
    if (ctx.state === 'suspended') ctx.resume();
    out.gain.value = 0.5 * vol(); return true;
  }
  function blip(f0, f1, dur, type, g, delay) {
    const t = ctx.currentTime + (delay || 0), o = ctx.createOscillator(), a = ctx.createGain();
    o.type = type || 'square'; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    a.gain.setValueAtTime(0.0001, t); a.gain.exponentialRampToValueAtTime(g, t + 0.004); a.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(a); a.connect(out); o.start(t); o.stop(t + dur + 0.02);
  }
  function click(g) {                                           // a short band-passed noise tick: relay contact
    const t = ctx.currentTime, n = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.03), ctx.sampleRate), d = n.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 6);
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), a = ctx.createGain();
    s.buffer = n; f.type = 'bandpass'; f.frequency.value = 3200; f.Q.value = 1.2; a.gain.value = g;
    s.connect(f); f.connect(a); a.connect(out); s.start(t);
  }
  return {
    hover() { if (ok()) { click(0.35); blip(1900, 1700, 0.03, 'square', 0.025); } },
    press() { if (ok()) { click(0.8); blip(140, 48, 0.16, 'sine', 0.5); blip(880, 660, 0.05, 'square', 0.05); } },
    back() { if (ok()) { click(0.5); blip(520, 260, 0.09, 'triangle', 0.12); } },
    deny() { if (ok()) { blip(110, 90, 0.18, 'sawtooth', 0.12); blip(116, 96, 0.18, 'sawtooth', 0.1, 0.02); } },
    stamp() { if (ok()) { click(1); blip(90, 30, 0.35, 'sine', 0.7); } },
    unlock() { if (ok()) { [523, 659, 784, 1046].forEach((f, i) => blip(f, f, 0.12, 'square', 0.05, i * 0.07)); } }
  };
}

/* ---- film grain texture (generated once) ---- */
function grainUrl() {
  try {
    const c = document.createElement('canvas'); c.width = c.height = 160; const x = c.getContext('2d'), im = x.createImageData(160, 160);
    for (let i = 0; i < im.data.length; i += 4) { const v = Math.random() * 255; im.data[i] = im.data[i + 1] = im.data[i + 2] = v; im.data[i + 3] = Math.random() * 46; }
    x.putImageData(im, 0, 0); return c.toDataURL('image/png');
  } catch (e) { return ''; }
}

// GRADE: kills (50%), accuracy (30%), health kept (20%). S 90+, A 78+, B 62+, C 45+, D below.
export function gradeOf(r) {
  const killP = r.total ? Math.min(1, r.kills / r.total) : 1, acc = r.shots ? Math.min(1, r.hitShots / r.shots) : 0.6, hp = Math.max(0, Math.min(1, (r.hp || 0) / 100));
  const p = 100 * (killP * 0.5 + acc * 0.3 + hp * 0.2);
  return { pts: Math.round(p), letter: p >= 90 ? 'S' : p >= 78 ? 'A' : p >= 62 ? 'B' : p >= 45 ? 'C' : 'D', acc: Math.round(acc * 100) };
}
const GRADE_RANK = { S: 5, A: 4, B: 3, C: 2, D: 1 };

export function installFront(o) {
  // o: { RT, cfg(), save(), write(s), slugOf(i), isInstalled(), act: { deploy(i), cont(i), openMP(), install(), trySkip(code, el), preview() } }
  const RT = o.RT, sfx = makeUiSfx(RT), S = RT.S;
  document.body.classList.add('pro2');
  const grain = grainUrl(); if (grain) document.documentElement.style.setProperty('--grain', `url(${grain})`);
  const root = document.createElement('div'); root.id = 'front'; root.className = 'fr';
  root.innerHTML = `
    <div class="fr-set" aria-hidden="true"><div class="fr-wall"></div><div class="fr-shaft"></div><div class="fr-strobe"></div><div class="fr-floor"></div><div class="fr-haz"></div><div class="fr-word">PANDEMONIUM</div></div>
    <div class="fr-stage"><canvas class="fr-hero"></canvas><div class="fr-hero-tag"><b>SGT. PROTAGONIST</b><span>ASSET FILE · STATUS: LOOSE</span></div></div>
    <div class="fr-fx" aria-hidden="true"><i class="fr-grain"></i><i class="fr-scan"></i><i class="fr-vig"></i></div>
    <header class="fr-top"><span class="fr-corp">${ico('suit')}PANDEMONIUM INC.</span><span class="fr-file">INTERNAL INCIDENT FILE</span><span class="fr-rec"><i></i>REC</span></header>
    <section class="fr-panel" role="dialog" aria-live="polite"></section>
    <footer class="fr-foot"><span class="fr-badge">BUILT WITH <b>DMB TECH 1</b> AND RETROENGINE</span><span class="fr-ver"></span><span class="fr-by">DARCY D. DEMBY · DEMBYSOFTWARESYSTEMS</span></footer>`;
  document.body.appendChild(root);
  const panel = root.querySelector('.fr-panel'), canvas = root.querySelector('.fr-hero');
  root.querySelector('.fr-ver').textContent = 'v' + (o.version || '2.1.0');
  let viewer = null, screen = '', heroTimer = 0;
  function hero(on) {
    if (on && !viewer) { viewer = mountPro(canvas, { spin: 0.16, mood: 'pro2' }); viewer.ready.then(ok => root.classList.toggle('live', !!ok)); }
    if (!on && viewer) { viewer.dispose(); viewer = null; root.classList.remove('live'); }
  }
  // sounds on every interactive element (delegated)
  let lastHover = null;
  root.addEventListener('pointerover', ev => { const b = ev.target.closest('button, .fr-seg label, input[type=range]'); if (b && b !== lastHover && !b.disabled && ev.pointerType === 'mouse') { lastHover = b; sfx.hover(); } });
  root.addEventListener('focusin', ev => { if (ev.target.matches('button')) sfx.hover(); });
  root.addEventListener('click', ev => {
    const b = ev.target.closest('button'); if (!b || !root.contains(b)) return;
    if (b.classList.contains('locked')) { sfx.deny(); b.classList.remove('shake'); void b.offsetWidth; b.classList.add('shake'); return; }
    if (b.dataset.back != null) sfx.back(); else sfx.press();
  }, true);

  function show(name, html, opts) {
    opts = opts || {};
    screen = name; root.dataset.screen = name;
    root.classList.add('on'); root.classList.toggle('wide', !!opts.wide); root.classList.toggle('red', !!opts.red);
    panel.classList.remove('in'); panel.innerHTML = html; void panel.offsetWidth; panel.classList.add('in');
    hero(opts.hero !== false);
    const f = panel.querySelector('[autofocus]') || panel.querySelector('.fr-item.pri, .fr-btn.pri');
    if (f && matchMedia('(pointer: fine)').matches) try { f.focus({ preventScroll: true }); } catch (e) {}
    window.PRO_UI_SCREEN = name;                                   // test hook
  }
  function hide() { root.classList.remove('on'); root.dataset.screen = ''; screen = ''; hero(false); window.PRO_UI_SCREEN = ''; }
  function on(sel, fn) { panel.querySelectorAll(sel).forEach(el => el.addEventListener('click', ev => fn(el, ev))); }
  const item = (id, n, label, sub, icon, pri, extra) => `<button class="fr-item${pri ? ' pri' : ''}" data-go="${id}"${extra || ''}><i class="fr-n">${n}</i>${ico(icon)}<b>${esc(label)}</b>${sub ? `<small>${esc(sub)}</small>` : ''}<em>${ico('play', 'fr-arrow')}</em></button>`;
  const backBtn = (label) => `<button class="fr-btn ghost" data-back>${ico('back')}${esc(label || 'Back')}</button>`;
  const kicker = (t, red) => `<div class="fr-kick${red ? ' red' : ''}"><i></i>${esc(t)}</div>`;

  /* ---------- MAIN MENU ---------- */
  function main() {
    const cfg = o.cfg(), s = o.save(), L = cfg.levels, at = Math.max(0, Math.min(L.length - 1, s.level | 0));
    const resume = (at > 0 || (s.cleared && s.cleared.length)) && !s.done;
    let n = 1; const N = () => pad2(n++);
    const items = [];
    if (resume) items.push(item('cont', N(), 'Continue', 'Pick a save slot', 'cont', true));
    items.push(item('new', N(), 'New Game', 'Pick a save slot · Chapter 01', 'play', !resume));
    items.push(item('chapters', N(), 'Chapters', (s.cleared || []).length + ' / ' + L.length + ' cleared', 'grid'));
    items.push(item('mp', N(), 'Multiplayer', 'Co-op or versus · 1–8 players', 'users'));
    items.push(item('options', N(), 'Options', 'Difficulty · audio · controls · graphics', 'gear'));
    items.push(item('scores', N(), 'High Scores', 'Best runs on this device', 'check'));
    if (s.done) items.push(item('ending', N(), 'The Broadcast', 'Replay the ending', 'film'));
    items.push(item('credits', N(), 'Credits', '', 'info'));
    show('main', `
      <div class="fr-title">
        ${kicker('CLASSIFIED · ASSET RECOVERY IN PROGRESS')}
        <h1 class="fr-logo" data-text="PRO">PRO</h1>
        <div class="fr-tag"><span>SGT. PROTAGONIST</span> IS GETTING OUT.</div>
      </div>
      <nav class="fr-menu">${items.join('')}</nav>
      <div class="fr-aux">
        <button class="fr-chip" data-go="install">${ico('down')}${o.isInstalled() ? 'Installed · offline' : 'Install app'}</button>
        <button class="fr-chip" data-go="codes">${ico('key')}Access terminal</button>
        <button class="fr-chip" data-go="suit">${ico('suit')}Inspect suit</button>
      </div>`);
    on('[data-go]', el => {
      const g = el.dataset.go;
      if (g === 'cont') slots('cont');
      else if (g === 'new') slots('new');
      else if (g === 'chapters') chapters();
      else if (g === 'mp') { hide(); o.act.openMP(); }
      else if (g === 'options') options(main);
      else if (g === 'scores') scores();
      else if (g === 'ending') o.act.ending();
      else if (g === 'credits') credits(main);
      else if (g === 'install') o.act.install();
      else if (g === 'codes') codes();
      else if (g === 'suit') o.act.preview();
    });
  }

  /* ---------- 2.3 SAVE SLOTS (New Game / Continue pick one of three) ---------- */
  function fmtWhen(t) {
    if (!t) return '—';
    try { return new Date(t).toLocaleString([], { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }); } catch (e) { return '—'; }
  }
  function fmtPlay(s) { s = Math.max(0, Math.round(s || 0)); return Math.floor(s / 60) + ':' + pad2(s % 60); }
  function slots(mode) {
    const cfg = o.cfg(), L = cfg.levels, list = (o.slots && o.slots.list()) || [];
    const tiles = [0, 1, 2].map(i => {
      const s = list[i] || { empty: true };
      if (s.empty || !s.slug) {
        return `<button class="fr-slot empty" data-slot="${i}" data-mode="${mode}"><i class="fr-chn">${pad2(i + 1)}</i><b>Empty slot</b><small>No run saved</small></button>`;
      }
      const idx = Math.max(0, L.findIndex(lv => (lv.file || '').replace(/\.retro$/, '') === s.slug));
      const name = clean((L[idx] && L[idx].name) || s.slug);
      const thumb = s.thumb ? `<img class="fr-slot-thumb" src="${esc(s.thumb)}" alt="">` : `<i class="fr-slot-ph"></i>`;
      return `<div class="fr-slot" data-slot="${i}">
        ${thumb}
        <div class="fr-slot-body"><i class="fr-chn">${pad2(i + 1)}</i><b>${esc(name)}</b>
          <small>CH ${pad2(idx + 1)} · ${(s.cleared || []).length} cleared · score ${(s.score || 0).toLocaleString()}</small>
          <small>Play ${fmtPlay(s.playTime)} · ${esc(fmtWhen(s.savedAt))}</small>
          <small>${esc((s.difficulty || 'normal').toUpperCase())} · ${esc((s.suit || 'pro_cyan').replace('pro_', ''))}</small></div>
        <div class="fr-slot-act">
          <button class="fr-btn pri" data-use="${i}" data-mode="${mode}">${mode === 'new' ? 'Overwrite' : 'Load'}</button>
          <button class="fr-btn ghost" data-del="${i}">Delete</button>
        </div></div>`;
    }).join('');
    show('slots', `
      <div class="fr-head">${kicker(mode === 'new' ? 'NEW FILE' : 'CONTINUE FILE')}<h2>Save slots</h2>
        <p class="fr-sub">Three campaign files. Overwrite and delete ask first. The old single save lives in Slot 1.</p></div>
      <div class="fr-slots">${tiles}</div>
      <div class="fr-row">${backBtn()}</div>`, { wide: true });
    on('[data-back]', () => main());
    on('.fr-slot.empty', el => {
      const i = +el.dataset.slot;
      if (o.slots) o.slots.pick(i, 'new');
    });
    on('[data-use]', el => {
      const i = +el.dataset.use, m = el.dataset.mode;
      if (m === 'new') {
        if (!confirm('Overwrite Slot ' + (i + 1) + '? This run will be replaced.')) return;
        if (o.slots) o.slots.pick(i, 'new');
      } else if (o.slots) o.slots.pick(i, 'cont');
    });
    on('[data-del]', el => {
      const i = +el.dataset.del;
      if (!confirm('Delete Slot ' + (i + 1) + '? This cannot be undone.')) return;
      if (o.slots) o.slots.remove(i);
      slots(mode);
    });
  }

  /* ---------- CHAPTER SELECT (locked past your farthest chapter; codes unlock) ---------- */
  function chapters() {
    const cfg = o.cfg(), s = o.save(), L = cfg.levels, grades = s.grades || {};
    const open = Math.max(s.farthest || 0, s.level || 0);
    const allOpen = !!(s.secrets && s.secrets.unlockAllFloors);   // 2.4: ACCESS TERMINAL unlock, saved per slot
    const tiles = L.map((lv, k) => {
      const slug = o.slugOf(k), done = (s.cleared || []).indexOf(slug) >= 0, locked = !allOpen && k > open && !done, g = grades[slug];
      const st = done ? `${ico('check')}CLEARED${g ? ' · GRADE ' + g : ''}` : locked ? `${ico('lock')}LOCKED` : k === open ? 'NEXT UP' : 'OPEN';
      const slugR = String(lv.file || '').replace(/\.retro$/, ''), chR = cfg.rescue && cfg.rescue.chapters && cfg.rescue.chapters[slugR];
      const totR = chR && chR.cells ? chR.cells.length : 0, recR = (s.rescues && s.rescues[slugR]) || {}, nR = recR.n || 0;
      const pr = totR ? ` · Prisoners ${nR}/${totR}` : '';
      return `<button class="fr-ch${done ? ' done' : ''}${locked ? ' locked' : ''}${k === 9 ? ' boss' : ''}" data-ch="${k}" ${locked ? 'aria-disabled="true"' : ''}>
        <i class="fr-chn">${pad2(k + 1)}</i><b>${esc(clean(lv.name))}</b><small>${PLACE[k] || ''}</small><span class="fr-chs">${st}${pr}</span>${g ? `<em class="fr-g g${g}">${g}</em>` : ''}</button>`;
    }).join('');
    show('chapters', `
      <div class="fr-head">${kicker('FLOOR PLAN · ESCAPE ROUTE')}<h2>Chapters</h2><p class="fr-sub">${(s.cleared || []).length} of ${L.length} cleared. Locked floors open as you get there, or with an access code.</p></div>
      <div class="fr-chgrid">${tiles}</div>
      <div class="fr-row">${backBtn()}</div>`, { wide: true });
    on('[data-ch]', el => { if (!el.classList.contains('locked')) brief(+el.dataset.ch); });
    on('[data-back]', () => main());
  }

  /* ---------- BRIEFING ---------- */
  function objectiveOf(lv) {
    const g = lv.goal || {};
    if (g.type === 'kill' && g.enemy === 'warden') return 'Kill the Warden, then reach the exit lift.';
    if (g.type === 'kill' && g.enemy === 'guard') return 'Take down every security guard on the floor, then exit.';
    if (g.type === 'kill') return 'Destroy the twin-cannon troopers guarding the relay, then exit.';
    if (g.type === 'key') return 'Find the red keycard, then reach the sealed exit.';
    if (g.type === 'boss') return 'Kill the Minotaur. Hit the glowing core on his chest when he staggers.';
    return 'Reach the exit.';
  }
  function prisonerLine(lv, i) {
    const slug = String(lv.file || '').replace(/\.retro$/, '');
    const ch = o.cfg().rescue && o.cfg().rescue.chapters && o.cfg().rescue.chapters[slug];
    const total = ch && ch.cells ? ch.cells.length : 0;
    if (!total) return '';
    const s = o.save(), rec = s.rescues && s.rescues[slug];
    const n = rec ? rec.n || 0 : 0;
    return 'Free the prisoners ' + n + '/' + total + ', then reach the exit.';
  }
  function diffSeg() {
    const d = S.difficulty || 'normal';
    return `<div class="fr-seg" role="radiogroup" aria-label="Difficulty">${[['easy', 'Easy', 'Forgiving'], ['normal', 'Normal', 'As designed'], ['hard', 'Hard', 'Brutal']].map(([v, l, sub]) =>
      `<label class="${d === v ? 'on' : ''}"><input type="radio" name="fr-diff" value="${v}" ${d === v ? 'checked' : ''}><b>${l}</b><small>${sub}</small></label>`).join('')}</div>`;
  }
  function bindDiff() {
    panel.querySelectorAll('input[name=fr-diff]').forEach(r => r.addEventListener('change', () => {
      S.difficulty = r.value; RT.saveSettings(); sfx.press();
      panel.querySelectorAll('input[name=fr-diff]').forEach(x => x.parentNode.classList.toggle('on', x.checked));
    }));
  }
  function brief(i) {
    const cfg = o.cfg(), L = cfg.levels, lv = L[i], touch = matchMedia('(pointer: coarse)').matches;
    const tut = i === 0 ? `<div class="fr-tut"><b>FIELD MANUAL</b>${touch
      ? '<span>Left thumb</span><em>move</em><span>Right thumb</span><em>look · aim</em><span>FIRE</span><em>hold to shoot</em><span>MODE</span><em>cannon selector</em><span>DASH</span><em>burst past fire</em><span>USE</span><em>doors · scanners · prisoners</em>'
      : '<span>WASD</span><em>move</em><span>Mouse</span><em>look · click to fire</em><span>1–4 · wheel</span><em>cannon mode</em><span>Shift / Q</span><em>dash</em><span>E</span><em>doors · scanners · prisoners</em>'}</div>
      <div class="fr-modes"><b>ARM CANNON · ONE GUN, FOUR MODES</b>${[['pulse', '#4fe8ff', 'PULSE', 'endless · reliable'], ['rockets', '#ff6a1a', 'ROCKETS', 'splash · rocket ammo'], ['emp', '#a48cff', 'EMP', 'stuns machines · cells'], ['cal50', '#ffc21a', '.50 CAL', 'shreds armour · overheats']]
        .map(m => `<div style="--c:${m[1]}"><i>${MODE_SVG[m[0]]}</i><span>${m[2]}</span><em>${m[3]}</em></div>`).join('')}</div>
      <p class="fr-note">Health does not come back on its own. Pick up med kits and orbs from the fallen. The orange arrow always points to your objective.</p>` : '';
    show('brief', `
      <div class="fr-head">${kicker('CHAPTER ' + pad2(i + 1) + ' / ' + pad2(L.length) + ' · ' + (PLACE[i] || ''), i === 9)}
        <h2 class="fr-big">${esc(clean(lv.name))}</h2></div>
      <p class="fr-brief">${esc(String(lv.brief || '').replace(/^"|"$/g, ''))}</p>
      <div class="fr-obj"><b>OBJECTIVE</b><span>${esc(objectiveOf(lv))}${prisonerLine(lv, i) ? ' ' + esc(prisonerLine(lv, i)) : ''}</span></div>
      ${tut}
      <div class="fr-lab">DIFFICULTY</div>${diffSeg()}
      <div class="fr-row"><button class="fr-btn pri" data-go="deploy" autofocus>${ico('play')}Deploy</button>${backBtn()}</div>`, { wide: false });
    bindDiff();
    on('[data-go=deploy]', () => { hide(); o.act.deploy(i); });
    on('[data-back]', () => main());
  }

  /* ---------- OPTIONS ---------- */
  function options(back) {
    const seg = (k, opts) => `<div class="fr-seg sm" data-k="${k}">${opts.map(([v, l]) => `<label class="${String(S[k]) === String(v) ? 'on' : ''}"><input type="radio" name="fr-${k}" value="${v}" ${String(S[k]) === String(v) ? 'checked' : ''}><b>${l}</b></label>`).join('')}</div>`;
    const rng = (k, lab, min, max, step, fmt) => `<div class="fr-opt"><span>${lab}</span><input type="range" data-k="${k}" min="${min}" max="${max}" step="${step}" value="${S[k]}"><output>${fmt(S[k])}</output></div>`;
    const tog = (k, lab, sub) => `<div class="fr-opt"><span>${lab}${sub ? `<small>${sub}</small>` : ''}</span><button class="fr-tog${S[k] ? ' on' : ''}" data-tog="${k}" role="switch" aria-checked="${!!S[k]}"><i></i></button></div>`;
    const pct = v => Math.round(v * 100) + '%';
    if (!S.quality || ['auto', 'low', 'high'].indexOf(S.quality) < 0) { if (S.quality === 'medium') S.quality = 'auto'; }
    show('options', `
      <div class="fr-head">${kicker('PERSONNEL SETTINGS')}<h2>Options</h2></div>
      <div class="fr-opts">
        <div class="fr-grp"><h3>Game</h3>
          <div class="fr-opt col"><span>Difficulty</span>${seg('difficulty', [['easy', 'Easy'], ['normal', 'Normal'], ['hard', 'Hard']])}</div>
          ${tog('aimAssist', 'Aim assist', 'Touch only')}
        </div>
        <div class="fr-grp"><h3>Audio</h3>
          ${rng('volume', 'Master', 0, 1, 0.05, pct)}${rng('music', 'Music', 0, 1, 0.05, pct)}${rng('sfx', 'Effects', 0, 1, 0.05, pct)}
          <div class="fr-opt"><span>Pro Music<small>Playlist, EQ, PRO BASS. Your files stay in this browser.</small></span><button class="fr-btn" data-go="promusic" type="button">Music</button></div>
        </div>
        <div class="fr-grp"><h3>Controls</h3>
          ${rng('sens', 'Look sensitivity', 0.3, 3, 0.05, v => (+v).toFixed(2) + '×')}
          ${tog('invertY', 'Invert look')}
          ${tog('bob', 'Head bob & screen shake')}
          ${rng('touchScale', 'Touch button size', 0.7, 1.4, 0.05, pct)}
          <div class="fr-opt col"><span>Touch layout</span>${seg('touchLayout', [['std', 'Standard'], ['lefty', 'Left-handed']])}</div>
          <div class="fr-opt"><span>Gyro Aim<small>Off by default. Fine aim on top of touch look.</small></span><button class="fr-tog" data-gyro="on" role="switch" aria-checked="false"><i></i></button></div>
          <div class="fr-opt"><span>Gyro sensitivity</span><input type="range" data-gyro="sens" min="0.2" max="2.5" step="0.05" value="1"><output>1.00×</output></div>
          <div class="fr-opt"><span>Invert gyro Y</span><button class="fr-tog" data-gyro="invertY" role="switch" aria-checked="false"><i></i></button></div>
          <div class="fr-opt"><span>Gyro only while firing</span><button class="fr-tog" data-gyro="fireOnly" role="switch" aria-checked="false"><i></i></button></div>
          <div class="fr-opt"><span>Re-center gyro</span><button class="fr-btn" type="button" data-gyro="recenter">Re-center</button></div>
          <p class="fr-note" data-gyro-note hidden>Gyro unavailable</p>
        </div>
        <div class="fr-grp"><h3>Graphics</h3>
          <div class="fr-opt col"><span>Quality<small>Auto picks for your device. Low = fastest, no post effects.</small></span>${seg('quality', [['auto', 'Auto'], ['low', 'Low'], ['high', 'High']])}</div>
          ${tog('showFps', 'Show frame rate')}
        </div>
      </div>
      <div class="fr-row">${backBtn('Done')}</div>`, { wide: true });
    if (S.touchLayout == null) S.touchLayout = 'std';
    panel.querySelectorAll('.fr-seg[data-k] input').forEach(r => r.addEventListener('change', () => {
      const k = r.closest('.fr-seg').dataset.k; S[k] = r.value; RT.saveSettings(); sfx.press();
      r.closest('.fr-seg').querySelectorAll('label').forEach(l => l.classList.toggle('on', l.querySelector('input').checked));
      if (o.onSetting) o.onSetting(k, S[k]);
    }));
    const fill = r => r.style.setProperty('--p', (100 * (r.value - r.min) / (r.max - r.min)).toFixed(1) + '%');
    panel.querySelectorAll('input[type=range]').forEach(fill);
    panel.querySelectorAll('input[type=range]').forEach(r => r.addEventListener('input', () => {
      if (r.dataset.gyro) return;                              // gyro sensitivity is saved separately
      fill(r);
      const k = r.dataset.k; S[k] = +r.value; RT.saveSettings();
      r.nextElementSibling.textContent = k === 'sens' ? (+r.value).toFixed(2) + '×' : pct(+r.value);
      if (o.onSetting) o.onSetting(k, S[k]);
    }));
    panel.querySelectorAll('[data-tog]').forEach(b => b.addEventListener('click', () => {
      const k = b.dataset.tog; S[k] = k === 'aimAssist' ? (S[k] ? 0 : 0.8) : !S[k]; RT.saveSettings();
      b.classList.toggle('on', !!S[k]); b.setAttribute('aria-checked', String(!!S[k])); if (o.onSetting) o.onSetting(k, S[k]);
    }));
    on('[data-go=promusic]', () => { if (o.act && o.act.music) o.act.music(); });
    bindGyroOptions();                                         // gyro controls do not use the engine settings object
    on('[data-back]', () => (back || main)());
  }
  function gyroPrefs() {                                       // read per-device gyro settings without loading the sensor module
    try { return Object.assign({ on: false, sens: 1, invertY: false, fireOnly: false }, JSON.parse(localStorage.getItem('retroengine.pro.gyro.v1') || '{}')); }
    catch (e) { return { on: false, sens: 1, invertY: false, fireOnly: false }; }
  }
  function saveGyroPrefs(p) {                                  // write per-device gyro settings
    try { localStorage.setItem('retroengine.pro.gyro.v1', JSON.stringify(p)); } catch (e) {}
  }
  function bindGyroOptions() {                                 // wire the Options gyro controls
    const p = gyroPrefs();                                     // current device settings; on stays false unless saved true
    p.on = !!p.on;
    const onBtn = panel.querySelector('[data-gyro=on]');
    const sens = panel.querySelector('[data-gyro=sens]');
    const inv = panel.querySelector('[data-gyro=invertY]');
    const fire = panel.querySelector('[data-gyro=fireOnly]');
    const note = panel.querySelector('[data-gyro-note]');
    const paint = () => {                                      // reflect state on the toggles
      if (onBtn) { onBtn.classList.toggle('on', !!p.on); onBtn.setAttribute('aria-checked', String(!!p.on)); }
      if (inv) { inv.classList.toggle('on', !!p.invertY); inv.setAttribute('aria-checked', String(!!p.invertY)); }
      if (fire) { fire.classList.toggle('on', !!p.fireOnly); fire.setAttribute('aria-checked', String(!!p.fireOnly)); }
      if (sens) { sens.value = p.sens; sens.nextElementSibling.textContent = (+p.sens).toFixed(2) + '×'; }
    };
    paint();
    if (onBtn) onBtn.addEventListener('click', async () => {   // toggle is the only way gyro starts
      p.on = !p.on; saveGyroPrefs(p); paint();
      try {
        if (p.on && o.act && o.act.gyroEnable) {               // load the gyro module only now
          const ok = await o.act.gyroEnable();
          if (!ok) { p.on = false; saveGyroPrefs(p); paint(); if (note) note.hidden = false; }
        } else if (!p.on && o.act && o.act.gyroOff) o.act.gyroOff(''); // turning off is quiet; empty note is hidden below
        if (!p.on && note) note.hidden = true;
        if (!p.on) { const n = document.getElementById('gyro-note'); if (n) n.hidden = true; }
      } catch (e) { p.on = false; saveGyroPrefs(p); paint(); if (note) { note.hidden = false; note.textContent = 'Gyro unavailable'; } }
    });
    if (sens) sens.addEventListener('input', () => { p.sens = +sens.value; saveGyroPrefs(p); paint(); if (window.PRO_GYRO && window.PRO_GYRO.set) try { window.PRO_GYRO.set({ sens: p.sens }); } catch (e) {} });
    if (inv) inv.addEventListener('click', () => { p.invertY = !p.invertY; saveGyroPrefs(p); paint(); try { if (window.PRO_GYRO && window.PRO_GYRO.set) window.PRO_GYRO.set({ invertY: p.invertY }); } catch (e) {} });
    if (fire) fire.addEventListener('click', () => { p.fireOnly = !p.fireOnly; saveGyroPrefs(p); paint(); try { if (window.PRO_GYRO && window.PRO_GYRO.set) window.PRO_GYRO.set({ fireOnly: p.fireOnly }); } catch (e) {} });
    const rc = panel.querySelector('[data-gyro=recenter]');
    if (rc) rc.addEventListener('click', () => { try { if (window.PRO_GYRO && window.PRO_GYRO.recenter) window.PRO_GYRO.recenter(); } catch (e) {} });
  }
  function scores() {                                          // High Scores screen
    const api = o.act && o.act.scores && o.act.scores();       // local score book
    const slot = (o.act && o.act.slot) ? o.act.slot() : 0;     // active save slot
    const data = api ? api.table(slot) : { slot: {}, top: [] };
    const s = data.slot || {};
    const rows = (data.top || []).map((r, i) => `<tr><td>${i + 1}</td><td>${esc(r.name)}</td><td>${(r.score || 0).toLocaleString()}</td><td>${esc(r.date || '')}</td><td class="vio">${esc(r.difficulty || '')}</td></tr>`).join('') || '<tr><td colspan="5">No scores yet.</td></tr>';
    const ch = Object.keys(s.chapterScore || {}).map(k => `<tr><td>${esc(k)}</td><td>${(s.chapterScore[k] || 0).toLocaleString()}</td><td>${s.chapterTime && s.chapterTime[k] != null ? fmtT(s.chapterTime[k]) : '—'}</td><td>${s.prisoners && s.prisoners[k] != null ? s.prisoners[k] : '—'}</td></tr>`).join('') || '<tr><td colspan="4">No chapter records on this slot.</td></tr>';
    show('scores', `
      <div class="fr-head">${kicker('LOCAL RECORDS')}<h2>High Scores</h2><p class="fr-sub">Saved on this device only.</p></div>
      <div class="fr-scores">
        <h3>Top 10</h3>
        <table><thead><tr><th>#</th><th>Name</th><th>Score</th><th>Date</th><th>Difficulty</th></tr></thead><tbody>${rows}</tbody></table>
        <h3>Slot ${slot + 1}</h3>
        <p>Best campaign score: <b>${(s.campaign || 0).toLocaleString()}</b></p>
        <table><thead><tr><th>Chapter</th><th>Best score</th><th>Best time</th><th>Prisoners</th></tr></thead><tbody>${ch}</tbody></table>
      </div>
      <div class="fr-row">${backBtn()}</div>`, { wide: true, hero: false });
    on('[data-back]', () => main());
  }

  /* ---------- ACCESS TERMINAL (2.4 secret codes + the old chapter skip codes; no hints, no codes on screen) ---------- */
  function codes() {
    const s = o.save(), secrets = s.secrets || {};
    const rows = (o.act.secretList && o.act.secretList()) || [];
    const opts = rows.map(r => {
      const on = !!secrets[r.effect];
      return `<div class="fr-opt"><span>${esc(r.label)}<small>${on ? 'Unlocked on this save slot' : 'Locked'}</small></span>
        <button class="fr-tog${on ? ' on' : ''}" data-secret="${esc(r.effect)}" role="switch" aria-checked="${on}" ${on ? '' : 'disabled'}><i></i></button></div>`;
    }).join('');
    show('codes', `
      <div class="fr-head">${kicker('PANDEMONIUM INC. · FACILITY TERMINAL')}<h2>Access terminal</h2>
        <p class="fr-sub">Authorised personnel only. Enter a clearance code. Codes are never displayed.</p></div>
      <div class="fr-term crt"><span class="fr-prompt">&gt;</span><input id="pro-code" type="password" maxlength="16" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Access code" placeholder="····"><button class="fr-btn pri" data-go="code">Enter</button></div>
      <div class="pro-code-msg fr-msg" aria-live="polite"></div>
      <div class="fr-term-opts"><b>UNLOCKED OPTIONS</b>${opts || '<p class="fr-note">No options on file.</p>'}</div>
      <div class="fr-row">${backBtn()}</div>`, { wide: false });
    const inp = panel.querySelector('#pro-code'), msg = panel.querySelector('.fr-msg');
    const run = async () => {
      const okk = await o.act.trySkip(inp.value, msg);
      if (!okk) { sfx.deny(); panel.querySelector('.fr-term').classList.remove('shake'); void panel.offsetWidth; panel.querySelector('.fr-term').classList.add('shake'); msg.textContent = 'ACCESS DENIED'; }
      else { sfx.unlock(); if (okk && okk.secret) { codes(); const m = panel.querySelector('.fr-msg'); if (m) { m.style.color = '#f2a900'; m.textContent = 'ACCESS GRANTED · ' + (okk.label || 'UNLOCKED'); } } }
    };
    on('[data-go=code]', run);
    inp.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); run(); } });
    panel.querySelectorAll('[data-secret]').forEach(b => b.addEventListener('click', () => {
      if (b.disabled) return;
      o.act.setSecret(b.dataset.secret, false); sfx.press(); codes();
    }));
    try { inp.focus({ preventScroll: true }); } catch (e) {}
    on('[data-back]', () => main());
  }

  /* ---------- RESULTS (end of a chapter) ---------- */
  function results(r) {
    // r: { index, name, nextName, nextBrief, after, time, kills, total, shots, hitShots, score, hp, best }
    const g = gradeOf(r);
    show('results', `
      <div class="fr-head">${kicker('CHAPTER ' + pad2(r.index + 1) + ' CLEARED')}<h2 class="fr-big">${esc(clean(r.name))}</h2></div>
      <div class="fr-res">
        <div class="fr-stamp g${g.letter}" aria-label="Grade ${g.letter}"><small>GRADE</small><b>${g.letter}</b></div>
        <dl class="fr-stats">
          <dt>Time</dt><dd>${fmtT(r.time)}</dd>
          <dt>Kills</dt><dd>${r.kills} / ${r.total}</dd>
          <dt>Accuracy</dt><dd>${r.shots ? g.acc + '%' : '—'}</dd>
          <dt>Score</dt><dd>${(r.score || 0).toLocaleString()}</dd>
          <dt>Prisoners</dt><dd>${(r.prisonersN || 0)} / ${(r.prisonersT || 0)}</dd>
          <dt>Best</dt><dd>${esc(r.best || g.letter)}</dd>
        </dl>
      </div>
      ${r.after ? `<p class="fr-brief">${esc(String(r.after).replace(/^"|"$/g, ''))}</p>` : ''}
      ${r.nextName ? `<div class="fr-obj"><b>NEXT · ${esc(clean(r.nextName).toUpperCase())}</b><span>${esc(String(r.nextBrief || '').replace(/^"|"$/g, '').split('. ').slice(0, 2).join('. '))}${/\.$/.test(r.nextBrief || '') ? '' : '.'}</span></div>` : ''}
      ${r.high ? `<div class="fr-hi"><b>NEW HIGH SCORE</b><label>Name <input id="fr-hi-name" maxlength="12" minlength="3" placeholder="ABC" autocomplete="off"></label><button class="fr-btn pri" type="button" data-hi>Save</button><small>3–12 characters</small></div>` : ''}
      <div class="fr-row"><button class="fr-btn pri" data-go="next" autofocus>${ico('cont')}${r.nextName ? 'Continue' : 'Finish'}</button><button class="fr-btn ghost" data-go="title">${ico('back')}Quit to title</button></div>`, { hero: false });
    setTimeout(() => { const st = panel.querySelector('.fr-stamp'); if (st) { st.classList.add('hit'); sfx.stamp(); } }, 420);
    on('[data-hi]', () => {                                    // save initials on this device
      const inp = panel.querySelector('#fr-hi-name');
      const name = inp ? inp.value.trim() : '';
      if (name.length < 3 || name.length > 12) { if (inp) inp.focus(); return; }
      if (r.scores && r.high) r.scores.addTop({ name, score: r.high.score, difficulty: r.high.difficulty, kind: r.high.kind });
      const box = panel.querySelector('.fr-hi'); if (box) box.innerHTML = '<b>NEW HIGH SCORE</b><span>Saved on this device.</span>';
    });
    on('[data-go=next]', () => { hide(); r.onNext(); });
    on('[data-go=title]', () => { r.onTitle(); });
    window.PRO_RESULTS = Object.assign({}, r, { grade: g });           // test hook
    return g;
  }

  /* ---------- ENDING + CREDITS ---------- */
  function ending(e, stats, after, high) {
    show('ending', `
      <div class="fr-head">${kicker(e.kicker, true)}<h2 class="fr-big red">${esc(e.title)}</h2></div>
      <div class="fr-cast">${(e.lines || []).map((t, i) => `<p style="animation-delay:${0.4 + i * 1.1}s">${esc(t)}</p>`).join('')}</div>
      ${stats ? `<dl class="fr-stats inline">${stats.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl>` : ''}
      ${high ? `<div class="fr-hi"><b>NEW HIGH SCORE</b><label>Name <input id="fr-hi-name" maxlength="12" minlength="3" placeholder="ABC" autocomplete="off"></label><button class="fr-btn pri" type="button" data-hi>Save</button><small>3–12 characters</small></div>` : ''}
      <div class="fr-row"><button class="fr-btn pri" data-go="credits" autofocus>${ico('film')}Roll credits</button><button class="fr-btn ghost" data-go="title">${ico('back')}Title</button></div>`, { red: true });
    on('[data-hi]', () => {
      const inp = panel.querySelector('#fr-hi-name');
      const name = inp ? inp.value.trim() : '';
      if (!high || name.length < 3 || name.length > 12) { if (inp) inp.focus(); return; }
      if (high.scores) high.scores.addTop({ name, score: high.score, difficulty: high.difficulty, kind: 'campaign' });
      const box = panel.querySelector('.fr-hi'); if (box) box.innerHTML = '<b>NEW HIGH SCORE</b><span>Saved on this device.</span>';
    });
    on('[data-go=credits]', () => credits(after || main, true));
    on('[data-go=title]', () => (after || main)());
  }
  function credits(back, roll) {
    const cfg = o.cfg(), c = cfg.credits || {}, sup = cfg.support || {};
    const tracks = ((cfg.music && cfg.music.tracks) || []).map(t => `<li><b>${esc(t.title)}</b><span>${esc(t.artist)} · ${esc(t.license)}</span></li>`).join('');
    const sec = (h, list) => `<section><h4>${esc(h)}</h4><ul>${list.map(([a, b]) => `<li><b>${esc(a)}</b>${b ? `<span>${esc(b)}</span>` : ''}</li>`).join('')}</ul></section>`;
    const supportOn = sup.enabled === true && /^https:\/\//.test(sup.url || '');
    show('credits', `
      <div class="fr-head">${kicker('END OF FILE')}<h2>Credits</h2></div>
      <div class="fr-roll${roll ? ' rolling' : ''}"><div class="fr-roll-in">
        <section class="fr-roll-top"><b class="fr-roll-logo">PRO</b><span>A DembySoftwareSystems game</span></section>
        ${sec('Created by', c.created || [['Darcy D. Demby', 'Chief Software Architect, DembySoftwareSystems']])}
        ${sec('Engine', c.engine || [['DMB Tech 1', 'with the RetroEngine toolset']])}
        ${(c.sections || []).map(s => sec(s.h, s.items)).join('')}
        <section><h4>Music</h4><ul>${tracks}</ul></section>
        <section class="fr-roll-end"><b>Thank you for playing.</b><span>Pandemonium Inc. is fictional. Any resemblance to a real corporation is a warning.</span></section>
      </div></div>
      <div class="fr-row">${supportOn ? `<a class="fr-btn pri" href="${esc(sup.url)}" target="_blank" rel="noopener" data-support>${esc(sup.label || 'Support the developer')}</a>` : ''}${backBtn('Back')}</div>`, { wide: true, hero: false });
    on('[data-back]', () => (back || main)());
  }

  return { main, chapters, brief, options, codes, results, ending, credits, scores, hide, slots, sfx, get screen() { return screen; }, root };
}
