/* rescue.js — Pro 2.4 medical prisoners (Pro's page only).
   Pandemonium holds test subjects in locked cells off the main path. Freeing every prisoner in the
   chapter is required: the exit stays sealed until the last one is out. Each cell has a biometric
   scanner. STAFF, SECURITY and BOSS PRINT clearance open higher locks. Every clearance a chapter
   needs is placed as a guaranteed pickup in that chapter (enemy drops and boss prints are extras),
   so a floor cannot become unwinnable in single player or co-op.
   Prisoners are one simple procedural figure: hospital gown, surgical mask, no face detail, re-tinted
   per subject. Cells and scanners are visual only, so map collision stays as drawn.
   Versus rooms skip the whole layer. Co-op syncs badge, unlock and free over the existing fx shot tags. */
import * as THREE from 'three';

const LV_NAME = ['', 'STAFF', 'SECURITY', 'BOSS PRINT'];
const TINTS = ['#6e6758', '#5c6a60', '#6a5c48', '#6a5850', '#546068'];   // gown tints, same mesh; dark enough to read on white lab walls
const USE_R = 1.55, BADGE_R = 0.55;

let cfg = null, saveApi = null, mpSend = null;
let cur = null;   // live chapter state

function slugOf(i) { const lv = cfg && cfg.levels[i]; return lv ? String(lv.file || '').replace(/\.retro$/, '') : ''; }
function chapterOf(slug) { return (cfg && cfg.rescue && cfg.rescue.chapters && cfg.rescue.chapters[slug]) || null; }
function floorZ(G, x, y) {
  const W = G.W, cx = Math.max(0, Math.min(W - 1, Math.floor(x))), cy = Math.max(0, Math.min(G.H - 1, Math.floor(y)));
  return (G.L.fh[cy * W + cx] || 0);
}
function toast(text) {
  let el = document.getElementById('pr-toast');
  if (!el) { el = document.createElement('div'); el.id = 'pr-toast'; document.body.appendChild(el); }
  el.textContent = text; el.classList.add('on');
  clearTimeout(el._t); el._t = setTimeout(() => el.classList.remove('on'), 2800);
  window.PRO_RESCUE_TOAST = text;
}
function prompt(text) {
  let el = document.getElementById('pr-prompt');
  if (!el) { el = document.createElement('div'); el.id = 'pr-prompt'; document.body.appendChild(el); }
  if (!text) { el.classList.remove('on'); el.textContent = ''; return; }
  el.textContent = text; el.classList.add('on');
  window.PRO_RESCUE_PROMPT = text;
}
function remind(text) {
  let el = document.getElementById('pr-remind');
  if (!el) { el = document.createElement('div'); el.id = 'pr-remind'; document.body.appendChild(el); }
  if (!text) { el.classList.remove('on'); return; }
  el.textContent = text; el.classList.add('on');
}

/* ---------- one gowned, masked figure (shared geos, tinted per prisoner) ---------- */
const GEO = {};
function geos() {
  if (GEO.body) return GEO;
  GEO.body = new THREE.CylinderGeometry(0.16, 0.2, 0.72, 8);
  GEO.skirt = new THREE.CylinderGeometry(0.2, 0.24, 0.38, 8);
  GEO.head = new THREE.SphereGeometry(0.11, 8, 6);
  GEO.mask = new THREE.BoxGeometry(0.16, 0.08, 0.1);
  GEO.strap = new THREE.BoxGeometry(0.18, 0.015, 0.02);
  GEO.arm = new THREE.CylinderGeometry(0.035, 0.04, 0.38, 6);
  GEO.leg = new THREE.CylinderGeometry(0.045, 0.05, 0.36, 6);
  GEO.badge = new THREE.BoxGeometry(0.22, 0.02, 0.32);
  GEO.post = new THREE.BoxGeometry(0.06, 1.15, 0.06);
  GEO.bar = new THREE.BoxGeometry(0.04, 1.05, 0.04);
  GEO.scan = new THREE.BoxGeometry(0.22, 0.28, 0.06);
  GEO.pad = new THREE.CircleGeometry(0.07, 10);
  return GEO;
}
function mat(color, rough) { return new THREE.MeshStandardMaterial({ color, roughness: rough == null ? 0.78 : rough, metalness: 0.04 }); }
function flat(color) { return new THREE.MeshBasicMaterial({ color }); }   // prisoners stay readable in blown-out lab light

function makePrisoner(tint) {
  const g = geos(), root = new THREE.Group();
  const gown = flat(tint), skin = flat('#6a5a4c'), maskM = flat('#d5dde2'), dark = flat('#1c1a18');
  const body = new THREE.Mesh(g.body, gown); body.position.y = 0.78;
  const skirt = new THREE.Mesh(g.skirt, gown); skirt.position.y = 0.38;
  const head = new THREE.Mesh(g.head, skin); head.position.y = 1.22;
  const mask = new THREE.Mesh(g.mask, maskM); mask.position.set(0, 1.18, 0.07);
  const strap = new THREE.Mesh(g.strap, dark); strap.position.set(0, 1.22, 0.1);
  const armL = new THREE.Mesh(g.arm, gown); armL.position.set(-0.2, 0.78, 0); armL.rotation.z = 0.18;
  const armR = new THREE.Mesh(g.arm, gown); armR.position.set(0.2, 0.78, 0); armR.rotation.z = -0.18;
  const legL = new THREE.Mesh(g.leg, dark); legL.position.set(-0.07, 0.18, 0);
  const legR = new THREE.Mesh(g.leg, dark); legR.position.set(0.07, 0.18, 0);
  root.add(body, skirt, head, mask, strap, armL, armR, legL, legR);
  root.userData.bob = Math.random() * 6;
  root.scale.set(1.25, 1.25, 1.25);
  return root;
}

function makeCell(faceYaw) {
  const g = geos(), root = new THREE.Group();
  const steel = mat('#6a7076', 0.38), rust = mat('#8a6a48', 0.5);
  [[-0.42, -0.42], [0.42, -0.42], [-0.42, 0.42], [0.42, 0.42]].forEach(([x, z]) => {
    const p = new THREE.Mesh(g.post, steel); p.position.set(x, 0.58, z); root.add(p);
  });
  for (let i = -1; i <= 1; i++) {
    const b1 = new THREE.Mesh(g.bar, rust); b1.position.set(i * 0.2, 0.55, -0.42); root.add(b1);
    const b2 = new THREE.Mesh(g.bar, rust); b2.position.set(-0.42, 0.55, i * 0.2); root.add(b2);
    const b3 = new THREE.Mesh(g.bar, rust); b3.position.set(0.42, 0.55, i * 0.2); root.add(b3);
  }
  const door = new THREE.Group(); door.userData.door = true;
  for (let i = -1; i <= 1; i++) { const b = new THREE.Mesh(g.bar, steel); b.position.set(i * 0.2, 0.55, 0.42); door.add(b); }
  root.add(door);
  const scan = new THREE.Group();
  const box = new THREE.Mesh(g.scan, mat('#1a1c1e', 0.35));
  const pad = new THREE.Mesh(g.pad, new THREE.MeshStandardMaterial({ color: '#c81a1a', emissive: '#ff2a2a', emissiveIntensity: 0.7, roughness: 0.35 }));
  pad.rotation.x = -Math.PI / 2; pad.position.set(0, 0.02, 0.04);
  scan.add(box, pad); scan.position.set(0.55, 0.85, 0.55);
  scan.userData.pad = pad;
  root.add(scan);
  root.rotation.y = faceYaw;
  root.userData.door = door; root.userData.scan = scan;
  return root;
}

function makeBadge(lv) {
  const g = geos();
  const col = lv >= 3 ? '#c8141e' : lv === 2 ? '#f2a900' : '#c4baa8';
  const m = new THREE.Mesh(g.badge, new THREE.MeshStandardMaterial({ color: col, roughness: 0.45, metalness: 0.2, emissive: col, emissiveIntensity: 0.18 }));
  m.rotation.x = -Math.PI / 2;
  const spin = new THREE.Group(); spin.add(m); spin.userData.spin = m;
  return spin;
}

function faceOpen(G, x, y) {
  const W = G.W, cx = Math.floor(x), cy = Math.floor(y);
  const open = (nx, ny) => nx >= 0 && ny >= 0 && nx < W && ny < G.H && !G.L.wall[ny * W + nx] && !G.L.kind[ny * W + nx];
  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  const hit = dirs.find(([dx, dy]) => open(cx + dx, cy + dy)) || [0, 1];
  return Math.atan2(hit[0], hit[1]);
}

function send(act, id, n, x, y) {
  if (!mpSend) return;
  try { mpSend({ t: 'r', act, rid: id || '', n: n || 0, x: x || 0, y: y || 0, z: 0 }); } catch (e) {}
}

function persist() {
  if (!saveApi || !cur) return;
  const s = saveApi.load() || {};
  const rescues = Object.assign({}, s.rescues || {});
  rescues[cur.slug] = { n: cur.freed.size, ids: Array.from(cur.freed), total: cur.cells.length, unlocked: Array.from(cur.unlocked) };
  saveApi.write({ rescues, clearance: cur.clearance, unlocks: Array.from(cur.unlocks), hpCap: cur.hpCap });
}

function grantClearance(lv, why) {
  if (!cur || lv <= cur.clearance) return;
  cur.clearance = lv;
  toast((why || 'CLEARANCE') + ' · ' + LV_NAME[lv]);
  persist();
}

function applyReward(G, handle, cell) {
  const r = cell.reward || {};
  if (handle && handle.addPoints) handle.addPoints(cell.pts || 250, 'Prisoner freed');
  else G.points = (G.points || 0) + (cell.pts || 250);
  let line = 'PRISONER FREED · +' + (cell.pts || 250);
  if (r.kind === 'ammo') {
    const t = r.ammo || 'rockets', n = r.n || 4;
    G.ammo[t] = (G.ammo[t] || 0) + n;
    line += ' · ' + (r.label || (t.toUpperCase() + ' +' + n));
  } else if (r.kind === 'hp') {
    cur.hpCap = Math.max(cur.hpCap, 100) + (r.n || 10);
    G.hpCap = cur.hpCap;
    G.hp = Math.min(cur.hpCap, (G.hp || 0) + (r.n || 10));
    line += ' · HEALTH CAPACITY ' + cur.hpCap;
  } else if (r.kind === 'suit') {
    cur.unlocks.add(r.suit || 'pro_bone');
    line += ' · SUIT COLOUR ' + String(r.suit || 'pro_bone').replace('pro_', '').toUpperCase();
    try {
      if (window.PRO_CAMPAIGN && window.PRO_CAMPAIGN.handle) { /* suit applied from save on next menu */ }
    } catch (e) {}
  } else if (r.kind === 'mode') {
    const t = r.ammo || 'cells', n = r.n || 20;
    G.ammo[t] = (G.ammo[t] || 0) + n;
    line += ' · ' + (r.label || 'CANNON MODE AMMO');
  }
  toast(line);
}

function setDoor(cell, open) {
  cell.unlocked = !!open;
  if (cell.mesh && cell.mesh.userData.door) cell.mesh.userData.door.rotation.y = open ? -1.35 : 0;
  const pad = cell.mesh && cell.mesh.userData.scan && cell.mesh.userData.scan.userData.pad;
  if (pad && pad.material) { pad.material.color.set(open ? '#1a8a3a' : '#8a1a1a'); pad.material.emissive.set(open ? '#0a4a18' : '#5a0808'); }
}

function unlockCell(cell, remote) {
  if (!cur || !cell || cell.unlocked) return;
  setDoor(cell, true); cur.unlocked.add(cell.id);
  if (!remote) { toast('CELL OPEN · ' + LV_NAME[cell.need] + ' ACCEPTED'); send('unlock', cell.id, cell.need, cell.x, cell.y); }
  persist();
}

function freeCell(cell, G, handle, remote) {
  if (!cur || !cell || cell.freed) return;
  if (!cell.unlocked) return;
  cell.freed = true; cur.freed.add(cell.id);
  if (cell.prisoner) {
    cell.prisoner.userData.freeT = 0.01;
    cell.line = cell.line || 'Thank you. Get the others out.';
  }
  applyReward(G, handle, cell);
  if (!remote) send('free', cell.id, 0, cell.x, cell.y);
  persist();
  window.PRO_RESCUE = apiState();
}

function nearestNeed(G) {
  if (!cur) return null;
  let best = null, bd = 1e9;
  cur.cells.forEach(c => {
    if (c.freed) return;
    const d = Math.hypot(c.x - G.px, c.y - G.py);
    if (d < bd) { bd = d; best = c; }
  });
  if (!best) return null;
  const need = best.need > cur.clearance;
  if (need) {
    const b = cur.badges.find(x => !x.taken && x.lv <= best.need && x.lv > cur.clearance) || cur.badges.find(x => !x.taken);
    if (b) return { x: b.x, y: b.y, label: LV_NAME[b.lv] + ' BADGE' };
  }
  return { x: best.x, y: best.y, label: 'PRISONER ' + cur.freed.size + '/' + cur.cells.length };
}

function apiState() {
  if (!cur) return { on: false, freed: 0, total: 0, clearance: 0 };
  return {
    on: true, slug: cur.slug, freed: cur.freed.size, total: cur.cells.length, clearance: cur.clearance,
    cells: cur.cells.map(c => ({ id: c.id, x: c.x, y: c.y, need: c.need, unlocked: !!c.unlocked, freed: !!c.freed })),
    badges: cur.badges.map(b => ({ id: b.id, x: b.x, y: b.y, lv: b.lv, taken: !!b.taken })),
    prompt: window.PRO_RESCUE_PROMPT || '', toast: window.PRO_RESCUE_TOAST || ''
  };
}

function drawMini(G) {
  const cv = document.querySelector('.dfg-mini'); if (!cv || !cur) return;
  const c = cv.getContext('2d'), R = 66, sc = 6;
  c.save(); c.beginPath(); c.arc(R, R, R, 0, 7); c.clip();
  c.translate(R, R); c.rotate(-G.yaw - Math.PI / 2); c.scale(sc / 4, sc / 4); c.translate(-G.px * 4, -G.py * 4);
  cur.cells.forEach(cell => {
    if (cell.freed) return;
    c.fillStyle = cell.unlocked ? '#7dffa0' : '#f2a900';
    c.beginPath(); c.arc(cell.x * 4, cell.y * 4, 3.1, 0, 7); c.fill();
  });
  cur.badges.forEach(b => { if (!b.taken) { c.fillStyle = '#ece4d4'; c.fillRect(b.x * 4 - 1.4, b.y * 4 - 1.4, 2.8, 2.8); } });
  c.restore();
}

function drawBig(G) {
  const box = document.querySelector('.dfg-big'); if (!box || box.style.display === 'none' || !cur) return;
  const cv = box.querySelector('canvas'); if (!cv) return;
  const s = cv.width / G.W, c = cv.getContext('2d');
  cur.cells.forEach(cell => {
    if (cell.freed) return;
    c.fillStyle = cell.unlocked ? '#7dffa0' : '#f2a900';
    c.beginPath(); c.arc(cell.x * s, cell.y * s, Math.max(3, s * 0.45), 0, 7); c.fill();
  });
}

function disposeCur() {
  if (!cur) return;
  cur.cells.forEach(c => { if (c.mesh && c.mesh.parent) c.mesh.parent.remove(c.mesh); });
  cur.badges.forEach(b => { if (b.mesh && b.mesh.parent) b.mesh.parent.remove(b.mesh); });
  cur = null; prompt(''); remind('');
}

function spawnChapter(handle, slug, saved) {
  disposeCur();
  const G = handle && handle.game, ch = chapterOf(slug);
  if (!G || !G.world || !ch) return;
  const versus = !!(handle._rescueVersus);
  if (versus) { window.PRO_RESCUE = { on: false, versus: true }; return; }
  cur = { slug, handle, G, world: G.world, cells: [], badges: [], freed: new Set(), unlocked: new Set(), clearance: 0, unlocks: new Set(), hpCap: 100, hintT: 0 };
  (ch.cells || []).forEach((spec, i) => {
    const yaw = faceOpen(G, spec.x, spec.y), z = floorZ(G, spec.x, spec.y);
    const mesh = makeCell(yaw); mesh.position.set(spec.x, z, spec.y); G.world.add(mesh);
    const prisoner = makePrisoner(TINTS[i % TINTS.length]); prisoner.position.set(0, 0, 0); mesh.add(prisoner);
    cur.cells.push({ id: spec.id, x: spec.x, y: spec.y, need: spec.need || 1, pts: spec.pts || 250, reward: spec.reward || null, line: spec.line, mesh, prisoner, unlocked: false, freed: false });
  });
  (ch.badges || []).forEach(spec => {
    const z = floorZ(G, spec.x, spec.y);
    const mesh = makeBadge(spec.lv || 1); mesh.position.set(spec.x, z + 0.28, spec.y); G.world.add(mesh);
    cur.badges.push({ id: spec.id, x: spec.x, y: spec.y, lv: spec.lv || 1, mesh, taken: false });
  });
  if (saved) {
    cur.clearance = Math.max(0, saved.clearance | 0);
    cur.hpCap = Math.max(100, saved.hpCap | 0 || 100);
    (saved.unlocks || []).forEach(u => cur.unlocks.add(u));
    const rec = saved.rescues && saved.rescues[slug];
    if (rec) {
      (rec.unlocked || []).forEach(id => { const c = cur.cells.find(x => x.id === id); if (c) setDoor(c, true); cur.unlocked.add(id); });
      (rec.ids || []).forEach(id => {
        const c = cur.cells.find(x => x.id === id); if (!c) return;
        setDoor(c, true); c.freed = true; cur.freed.add(id);
        if (c.prisoner) c.prisoner.visible = false;
      });
    }
  }
  G.hpCap = cur.hpCap;
  if (cur.hpCap > 100 && G.hp < cur.hpCap && saved && saved.hp) G.hp = Math.min(cur.hpCap, Math.max(G.hp, saved.hp));
  window.PRO_RESCUE = apiState();
}

function tryUse(G, handle) {
  if (!cur) return;
  let best = null, bd = USE_R;
  cur.cells.forEach(c => { const d = Math.hypot(c.x - G.px, c.y - G.py); if (d < bd) { bd = d; best = c; } });
  if (!best) return;
  if (!best.unlocked) {
    if (cur.clearance >= best.need) unlockCell(best, false);
    else toast('BIOMETRIC LOCK · ' + LV_NAME[best.need] + ' CLEARANCE REQUIRED');
    return;
  }
  if (!best.freed) freeCell(best, G, handle, false);
}

function tickBadges(G) {
  cur.badges.forEach(b => {
    if (b.taken) return;
    if (b.mesh) { b.mesh.rotation.y += 0.03; b.mesh.position.y = floorZ(G, b.x, b.y) + 0.28 + Math.sin(G.time * 2.4) * 0.04; }
    if (Math.hypot(b.x - G.px, b.y - G.py) < BADGE_R) {
      b.taken = true; if (b.mesh) b.mesh.visible = false;
      grantClearance(b.lv, b.lv >= 3 ? 'BOSS PRINT' : 'ID BADGE');
      send('badge', b.id, b.lv, b.x, b.y);
    }
  });
}

function tickCells(G, dt) {
  cur.cells.forEach(c => {
    if (c.prisoner && c.prisoner.visible) {
      c.prisoner.userData.bob += dt;
      c.prisoner.position.y = Math.sin(c.prisoner.userData.bob * 1.6) * 0.015;
      if (c.prisoner.userData.freeT) {
        c.prisoner.userData.freeT += dt;
        c.prisoner.position.z += dt * 0.55;
        c.prisoner.rotation.y = Math.PI;
        if (c.prisoner.userData.freeT > 1.4) c.prisoner.visible = false;
      }
    }
  });
}

function nearExit(G) {
  return (G.exits || []).some(e => Math.hypot(e.x - G.px, e.y - G.py) < 2.4);
}

function updatePrompt(G) {
  if (!cur) { prompt(''); return; }
  let best = null, bd = USE_R;
  cur.cells.forEach(c => { if (c.freed) return; const d = Math.hypot(c.x - G.px, c.y - G.py); if (d < bd) { bd = d; best = c; } });
  if (!best) { prompt(''); return; }
  if (!best.unlocked) prompt(cur.clearance >= best.need ? 'USE · SCAN ' + LV_NAME[best.need] + ' BADGE' : 'BIOMETRIC LOCK · NEED ' + LV_NAME[best.need] + ' CLEARANCE');
  else prompt('USE · FREE PRISONER');
}

export function installRescue(opts) {
  cfg = opts.cfg; saveApi = opts.save;
  mpSend = opts.sendFx || null;
  if (opts.RT && opts.RT.PLAYER_MODELS && !opts.RT.PLAYER_MODELS.pro_bone) {
    opts.RT.PLAYER_MODELS.pro_bone = { id: 'pro_bone', name: 'Pro · Bone', src: 'pro/assets/pro_suit.glb', h: 1.38, tintColor: '#d8cbb0', suit: '#d8cbb0', suitMix: 0.62, thumb: 'pro/assets/thumbs/pro_white.webp', pro: true, license: 'Pro suit · DembySoftwareSystems' };
  }

  const api = {
    prepare(run) { api._run = run || {}; },
    bind(handle, run) {
      if (!handle) return;
      const r = run || api._run || {};
      handle._rescueVersus = !!r.versus;
      handle._rescueCoop = !!r.coop;
      const slug = slugOf(handle.game ? handle.game.index : 0);
      spawnChapter(handle, slug, r.saved);
    },
    event(ev, arg, handle) {
      if (!handle || handle._rescueVersus) return;
      if (ev === 'start' && handle.game) {
        if (api._run && api._run.versus) { handle._rescueVersus = true; disposeCur(); window.PRO_RESCUE = { on: false, versus: true }; return; }
        spawnChapter(handle, slugOf(handle.game.index), saveApi && saveApi.load());
      }
      if (ev === 'use' && handle.game) tryUse(handle.game, handle);
      if (ev === 'kill' && cur) {
        const sub = String(arg || '');
        if (/warden|titan|minotaur/.test(sub)) grantClearance(3, 'BOSS PRINT');
        else if (/guard|trooper|grunt/.test(sub) && cur.clearance < 2) {
          // drops are extras; guaranteed badges already sit in the chapter
          if (!cur.dropN) cur.dropN = 0; cur.dropN++;
          if (cur.dropN === 1 && cur.clearance < 1) grantClearance(1, 'DROPPED ID');
          else if (cur.dropN >= 2) grantClearance(2, 'DROPPED ID');
        }
      }
    },
    tick(handle) {
      try {
        if (!handle || !handle.game || handle._rescueVersus) return;
        const G = handle.game;
        if (!cur || cur.world !== G.world) spawnChapter(handle, slugOf(G.index), saveApi && saveApi.load());
        if (!cur) return;
        tickBadges(G); tickCells(G, 0.016); updatePrompt(G);
        const left = cur.cells.length - cur.freed.size;
        if (left > 0 && nearExit(G)) {
          remind('EXIT LOCKED · FREE THE PRISONERS ' + cur.freed.size + '/' + cur.cells.length);
          if (!cur.hintT || G.time - cur.hintT > 4) { cur.hintT = G.time; toast('Find the remaining prisoners. Clearance badges are marked on the map.'); }
        } else remind(left > 0 ? 'PRISONERS ' + cur.freed.size + '/' + cur.cells.length : '');
        drawMini(G); drawBig(G);
        if (G.hpCap && G.hpCap > 100) {
          const bar = document.querySelector('.pj-bar.hp i'), num = document.querySelector('.pj-bar.hp b');
          if (bar) bar.style.width = Math.max(0, Math.min(100, G.hp / G.hpCap * 100)) + '%';
          if (num) num.textContent = String(Math.ceil(Math.max(0, G.hp)));
        }
        window.PRO_RESCUE = apiState();
      } catch (e) { window.PRO_RESCUE_ERR = String(e && e.stack || e); }
    },
    remote(fx) {
      if (!cur || !fx || fx.t !== 'r') return;
      if (fx.act === 'badge') {
        const b = cur.badges.find(x => x.id === fx.rid); if (b) { b.taken = true; if (b.mesh) b.mesh.visible = false; }
        grantClearance(fx.n | 0, 'TEAM CLEARANCE');
      } else if (fx.act === 'unlock') {
        const c = cur.cells.find(x => x.id === fx.rid); if (c) unlockCell(c, true);
      } else if (fx.act === 'free') {
        const c = cur.cells.find(x => x.id === fx.rid); if (c) { setDoor(c, true); freeCell(c, cur.G, cur.handle, true); }
      }
    },
    gate(G) {
      if (!cur || !G) return '';
      const left = cur.cells.length - cur.freed.size;
      return left > 0 ? 'EXIT SEALED — free the prisoners ' + cur.freed.size + '/' + cur.cells.length : '';
    },
    objective(G) { return nearestNeed(G); },
    counts(slug) {
      const ch = chapterOf(slug); const total = ch && ch.cells ? ch.cells.length : 0;
      const s = saveApi && saveApi.load(); const rec = s && s.rescues && s.rescues[slug];
      return { n: rec ? rec.n || 0 : 0, total };
    },
    chapterCounts(index, G) {
      if (cur && G && cur.slug === slugOf(G.index)) return { n: cur.freed.size, total: cur.cells.length };
      return api.counts(slugOf(index));
    },
    stop() { disposeCur(); },
    setSend(fn) { mpSend = fn; },
    lookAt(G, x, y) {
      if (!G) return;
      const yaw = faceOpen(G, x, y);
      const dx = Math.sin(yaw), dy = Math.cos(yaw);
      G.px = x + dx * 1.35; G.py = y + dy * 1.35; G.yaw = Math.atan2(y - G.py, x - G.px);
    }
  };
  window.PRO_RESCUE_API = api;
  return api;
}
