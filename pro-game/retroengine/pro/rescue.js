/* rescue.js — Pro 3.0 medical prisoners, glass cells, lock-back, signage, therapy wards.
   2.4 required every prisoner freed before the exit opens. That rule stays.
   3.0 rebuilds the figures (prisoner.js), replaces bar cages with glass rooms that
   visibly lock and unlock, and lets the player LOCK a cell again. A locked cell
   stays locked until the biometric scanner is used again.
   White / bright lab and marble rooms stay bright on purpose. They are re-themed
   as Light Desensitization Therapy wards: signage, clinical fixtures, a flavor line.
   Versus rooms skip this layer. Co-op syncs badge / unlock / free / lock on fx:r. */
import * as THREE from 'three';
import { makePrisoner, animatePrisoner, variantOf, preloadPrisoners } from './prisoner.js?v=3.0.0-rc2';

const LV_NAME = ['', 'STAFF', 'SECURITY', 'BOSS PRINT'];
const USE_R = 2.35, BADGE_R = 0.55;                           // 3.0: glass cells sit a step back; USE still reaches the scanner

let cfg = null, saveApi = null, mpSend = null;
let cur = null;                                               // live chapter state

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

/* ---------- canvas signs (original, drawn at run time) ---------- */
function signTex(lines, opts) {
  opts = opts || {};
  const c = document.createElement('canvas'); c.width = 512; c.height = opts.tall ? 256 : 160;
  const x = c.getContext('2d');
  x.fillStyle = opts.bg || '#d8e0e4'; x.fillRect(0, 0, c.width, c.height);
  x.strokeStyle = opts.border || '#1a3038'; x.lineWidth = 10; x.strokeRect(8, 8, c.width - 16, c.height - 16);
  x.fillStyle = opts.fg || '#102028'; x.textAlign = 'center'; x.textBaseline = 'middle';
  (lines || []).forEach((ln, i) => {
    x.font = (i === 0 ? '800 42px' : '700 28px') + ' sans-serif';
    x.fillText(ln, c.width / 2, (opts.tall ? 70 : 55) + i * 48);
  });
  if (opts.hazard) {                                          // biohazard-style trefoil, original drawing
    x.fillStyle = '#c9a000'; x.beginPath(); x.arc(48, 40, 22, 0, 7); x.fill();
    x.fillStyle = '#1a1408'; x.beginPath(); x.arc(48, 40, 8, 0, 7); x.fill();
  }
  const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; t.needsUpdate = true;
  return t;
}
function makeSign(lines, w, h, opts) {
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(w, h),
    new THREE.MeshBasicMaterial({ map: signTex(lines, opts), transparent: false, side: THREE.FrontSide })
  );
  return m;
}

/* ---------- glass cell with a sliding door and a lock lamp ---------- */
function makeCell(faceYaw, num) {
  const root = new THREE.Group();
  const steel = new THREE.MeshStandardMaterial({ color: '#8a949c', roughness: 0.35, metalness: 0.55 });
  const glass = new THREE.MeshStandardMaterial({ color: '#7aa0aa', roughness: 0.12, metalness: 0.2, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false });
  const frame = new THREE.BoxGeometry(0.06, 1.35, 0.06);
  [[-0.55, -0.55], [0.55, -0.55], [-0.55, 0.55], [0.55, 0.55]].forEach(([x, z]) => {
    const p = new THREE.Mesh(frame, steel); p.position.set(x, 0.68, z); root.add(p);
  });
  // three glass walls; the +Z face is the door
  const wallG = new THREE.PlaneGeometry(1.04, 1.22);
  const back = new THREE.Mesh(wallG, glass); back.position.set(0, 0.68, -0.55); root.add(back);
  const left = new THREE.Mesh(wallG, glass); left.position.set(-0.55, 0.68, 0); left.rotation.y = Math.PI / 2; root.add(left);
  const right = new THREE.Mesh(wallG, glass); right.position.set(0.55, 0.68, 0); right.rotation.y = Math.PI / 2; root.add(right);
  const door = new THREE.Group(); door.userData.door = true;
  const pane = new THREE.Mesh(new THREE.PlaneGeometry(1.02, 1.22), glass.clone()); pane.position.set(0, 0.68, 0); door.add(pane);
  const rail = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.05, 0.05), steel); rail.position.set(0, 1.32, 0); door.add(rail);
  door.position.set(0, 0, 0.55); root.add(door);
  // lock lamp: red = locked, green = open
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), new THREE.MeshStandardMaterial({ color: '#c81a1a', emissive: '#ff2a2a', emissiveIntensity: 0.9 }));
  lamp.position.set(0.48, 1.28, 0.55); root.add(lamp);
  // biometric terminal beside the door
  const scan = new THREE.Group();
  const box = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.32, 0.08), new THREE.MeshStandardMaterial({ color: '#1a1c1e', roughness: 0.35, metalness: 0.4 }));
  const pad = new THREE.Mesh(new THREE.CircleGeometry(0.07, 12), new THREE.MeshStandardMaterial({ color: '#c81a1a', emissive: '#ff2a2a', emissiveIntensity: 0.7, roughness: 0.35 }));
  pad.position.set(0, 0.02, 0.045);
  scan.add(box, pad); scan.position.set(0.72, 0.9, 0.58);
  scan.userData.pad = pad; root.add(scan);
  const plate = makeSign(['CELL ' + String(num).padStart(2, '0')], 0.42, 0.14, { bg: '#102028', fg: '#e8f4f8', border: '#4fe8ff' });
  plate.position.set(0, 1.42, 0.56); root.add(plate);
  root.rotation.y = faceYaw;
  root.userData.door = door; root.userData.scan = scan; root.userData.lamp = lamp;
  return root;
}

function makeBadge(lv) {
  const col = lv >= 3 ? '#c8141e' : lv === 2 ? '#f2a900' : '#c4baa8';
  const m = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.02, 0.32), new THREE.MeshStandardMaterial({ color: col, roughness: 0.45, metalness: 0.2, emissive: col, emissiveIntensity: 0.18 }));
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
  rescues[cur.slug] = {
    n: cur.freed.size, ids: Array.from(cur.freed), total: cur.cells.length,
    unlocked: Array.from(cur.unlocked), locked: cur.cells.filter(c => !c.unlocked).map(c => c.id)
  };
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
  } else if (r.kind === 'mode') {
    const t = r.ammo || 'cells', n = r.n || 20;
    G.ammo[t] = (G.ammo[t] || 0) + n;
    line += ' · ' + (r.label || 'CANNON MODE AMMO');
  }
  toast(line);
}

function setDoor(cell, open) {
  cell.unlocked = !!open;
  if (cell.mesh && cell.mesh.userData.door) {
    // slide the glass door sideways when open so the lock state is obvious
    cell.mesh.userData.door.position.x = open ? 0.85 : 0;
  }
  const pad = cell.mesh && cell.mesh.userData.scan && cell.mesh.userData.scan.userData.pad;
  if (pad && pad.material) { pad.material.color.set(open ? '#1a8a3a' : '#8a1a1a'); pad.material.emissive.set(open ? '#0a4a18' : '#5a0808'); }
  const lamp = cell.mesh && cell.mesh.userData.lamp;
  if (lamp && lamp.material) { lamp.material.color.set(open ? '#1ad06a' : '#c81a1a'); lamp.material.emissive.set(open ? '#0aff6a' : '#ff2a2a'); }
}

function unlockCell(cell, remote) {
  if (!cur || !cell) return;
  setDoor(cell, true); cur.unlocked.add(cell.id);
  if (cell.prisoner && !cell.freed) cell.prisoner.userData.mode = cell.variant.idle;
  if (!remote) { toast('CELL OPEN · ' + LV_NAME[cell.need] + ' ACCEPTED'); send('unlock', cell.id, cell.need, cell.x, cell.y); }
  persist();
}

function lockCell(cell, remote) {
  if (!cur || !cell || !cell.unlocked) return;
  setDoor(cell, false); cur.unlocked.delete(cell.id);
  // put the prisoner back in the room if they are still nearby
  if (cell.prisoner) {
    cell.prisoner.visible = true;
    cell.prisoner.position.set(0, 0, 0);
    cell.prisoner.userData.mode = 'locked';
    cell.prisoner.userData.freeT = 0;
    if (cell.mesh && cell.prisoner.parent !== cell.mesh) cell.mesh.add(cell.prisoner);
  }
  if (!remote) { toast('CELL LOCKED · BIOMETRIC REQUIRED TO OPEN'); send('lock', cell.id, 0, cell.x, cell.y); }
  persist();
}

function freeCell(cell, G, handle, remote) {
  if (!cur || !cell || cell.freed) return;
  if (!cell.unlocked) return;
  cell.freed = true; cur.freed.add(cell.id);
  if (cell.prisoner) {
    cell.prisoner.userData.freeT = 0.01;
    cell.prisoner.userData.mode = cell.variant.follow ? 'follow' : 'escape';
    // leave the cell group so they can walk the floor
    if (cell.mesh && cell.prisoner.parent === cell.mesh) {
      const wp = new THREE.Vector3(); cell.prisoner.getWorldPosition(wp);
      cell.mesh.remove(cell.prisoner); cur.world.add(cell.prisoner);
      cell.prisoner.position.copy(wp);
    }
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

function disposeCur() {
  if (!cur) return;
  cur.cells.forEach(c => {
    if (c.prisoner && c.prisoner.parent) c.prisoner.parent.remove(c.prisoner);
    if (c.mesh && c.mesh.parent) c.mesh.parent.remove(c.mesh);
  });
  cur.badges.forEach(b => { if (b.mesh && b.mesh.parent) b.mesh.parent.remove(b.mesh); });
  (cur.decor || []).forEach(m => { if (m.parent) m.parent.remove(m); });
  cur = null; prompt(''); remind('');
}

/* ---------- wall signs and painted floor arrows pointing at the cell block ---------- */
function wallFace(G, x, y) {
  const W = G.W, cx = Math.floor(x), cy = Math.floor(y);
  const solid = (nx, ny) => nx < 0 || ny < 0 || nx >= W || ny >= G.H || (G.L.wall[ny * W + nx] && !G.L.kind[ny * W + nx]);
  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  const hit = dirs.find(([dx, dy]) => solid(cx + dx, cy + dy));
  return hit || [0, -1];
}
function dressChapter(G, cells) {
  const decor = [];
  cells.forEach((c, i) => {
    const z = floorZ(G, c.x, c.y);
    const [dx, dy] = wallFace(G, c.x, c.y);
    const sign = makeSign(['CELL ' + String(i + 1).padStart(2, '0'), 'CELL BLOCK'], 0.7, 0.28, { bg: '#dfe8ea', fg: '#102028', border: '#8a1a1a', hazard: true });
    sign.position.set(c.x + dx * 0.48, z + 1.28, c.y + dy * 0.48);
    sign.rotation.y = Math.atan2(-dx, -dy);                   // readable face toward the corridor
    decor.push(sign); G.world.add(sign);
  });
  if (!cells.length) return decor;
  const cx = cells.reduce((a, c) => a + c.x, 0) / cells.length;
  const cy = cells.reduce((a, c) => a + c.y, 0) / cells.length;
  const z = floorZ(G, cx, cy);
  const block = makeSign(['CELL BLOCK', 'AUTHORIZED STAFF'], 1.6, 0.5, { bg: '#dfe8ea', fg: '#102028', border: '#8a1a1a', hazard: true });
  block.position.set(cx, z + 1.45, cy); block.rotation.y = Math.PI; decor.push(block); G.world.add(block);
  const warn = makeSign(['BIOHAZARD', 'MEDICAL EXPERIMENT'], 1.3, 0.42, { bg: '#f2d24a', fg: '#1a1408', border: '#1a1408', hazard: true });
  warn.position.set(cx + 0.9, z + 1.2, cy + 0.2); warn.rotation.y = Math.PI / 2; decor.push(warn); G.world.add(warn);
  const arrow = makeSign(['→ CELLS'], 0.9, 0.28, { bg: '#1a3038', fg: '#f2a900', border: '#f2a900' });
  arrow.position.set(cx - 0.9, z + 1.15, cy); arrow.rotation.y = -Math.PI / 2; decor.push(arrow); G.world.add(arrow);
  const paint = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.35), new THREE.MeshBasicMaterial({ map: signTex(['▲ CELLS'], { bg: '#c9a000', fg: '#1a1408', border: '#1a1408' }) }));
  paint.rotation.x = -Math.PI / 2; paint.position.set(cx, z + 0.03, cy + 1.1); decor.push(paint); G.world.add(paint);
  window.PRO_SIGN_POS = { x: cx, y: cy };
  return decor;
}

/* ---------- Light Desensitization Therapy: bright rooms stay bright ---------- */
const BRIGHT = { lab_panel: 1, med_wall: 1, marble: 1, marble_veined: 1, marble_stained: 1, marble_dark: 1, marble_shrine: 1, polished_tile: 1, bright_panel: 1, office_wall: 1 };
function wardSpots(G) {
  const L = G.L, W = G.W, spots = [];
  if (!L) return spots;
  for (let y = 2; y < G.H - 2; y += 6) {
    for (let x = 2; x < W - 2; x += 6) {
      const i = y * W + x;
      if (L.wall[i] && !L.kind[i]) continue;
      const hit = BRIGHT[L.wall[i]] || BRIGHT[L.floor[i]] || BRIGHT[L.ceil[i]] || BRIGHT[L.props && L.props.floorTex];
      // also treat a walkable cell whose neighbours are marble / lab
      let near = hit;
      if (!near) {
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const j = (y + dy) * W + (x + dx);
          if (BRIGHT[L.wall[j]] || BRIGHT[L.floor[j]]) { near = true; break; }
        }
      }
      if (near) spots.push({ x: x + 0.5, y: y + 0.5 });
    }
  }
  window.PRO_WARD_SPOTS = spots.slice(0, 8);
  return spots.slice(0, 8);
}
function dressWards(G) {
  const decor = [], spots = wardSpots(G);
  spots.forEach((p, n) => {
    const z = floorZ(G, p.x, p.y);
    const sign = makeSign(['LIGHT DESENSITIZATION', 'THERAPY WARD'], 1.5, 0.46, { bg: '#f4f7f8', fg: '#1a3040', border: '#4aa0b8' });
    sign.position.set(p.x, z + 1.38, p.y); sign.rotation.y = Math.PI; decor.push(sign); G.world.add(sign);
    // clinical fixtures: exam table + IV pole + overhead lamp (visual only, not solid)
    const table = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.08, 1.3), new THREE.MeshStandardMaterial({ color: '#e8eef0', roughness: 0.4 }));
    table.position.set(p.x + 0.8, z + 0.42, p.y); decor.push(table); G.world.add(table);
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.4, 8), new THREE.MeshStandardMaterial({ color: '#9aa4aa', metalness: 0.5, roughness: 0.3 }));
    leg.position.set(p.x + 0.8, z + 0.2, p.y); decor.push(leg); G.world.add(leg);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 1.1, 6), new THREE.MeshStandardMaterial({ color: '#c0c8cc', metalness: 0.6, roughness: 0.25 }));
    pole.position.set(p.x + 1.15, z + 0.55, p.y + 0.3); decor.push(pole); G.world.add(pole);
    const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.06, 10), new THREE.MeshStandardMaterial({ color: '#f8fcff', emissive: '#d0e8f0', emissiveIntensity: 0.35 }));
    lamp.position.set(p.x + 0.8, z + 1.35, p.y); decor.push(lamp); G.world.add(lamp);
  });
  return { decor, spots };
}

function spawnChapter(handle, slug, saved) {
  disposeCur();
  const G = handle && handle.game, ch = chapterOf(slug);
  if (!G || !G.world || !ch) return;
  const versus = !!(handle._rescueVersus);
  if (versus) { window.PRO_RESCUE = { on: false, versus: true }; return; }
  cur = { slug, handle, G, world: G.world, cells: [], badges: [], freed: new Set(), unlocked: new Set(), clearance: 0, unlocks: new Set(), hpCap: 100, hintT: 0, decor: [], wards: [], wardTold: false };
  (ch.cells || []).forEach((spec, i) => {
    const yaw = faceOpen(G, spec.x, spec.y), z = floorZ(G, spec.x, spec.y);
    const mesh = makeCell(yaw, i + 1); mesh.position.set(spec.x, z, spec.y); G.world.add(mesh);
    const variant = variantOf(spec.id, i);
    const prisoner = makePrisoner(variant); prisoner.position.set(0, 0, 0); mesh.add(prisoner);
    cur.cells.push({ id: spec.id, x: spec.x, y: spec.y, need: spec.need || 1, pts: spec.pts || 250, reward: spec.reward || null, line: spec.line, mesh, prisoner, variant, unlocked: false, freed: false });
  });
  (ch.badges || []).forEach(spec => {
    const z = floorZ(G, spec.x, spec.y);
    const mesh = makeBadge(spec.lv || 1); mesh.position.set(spec.x, z + 0.28, spec.y); G.world.add(mesh);
    cur.badges.push({ id: spec.id, x: spec.x, y: spec.y, lv: spec.lv || 1, mesh, taken: false });
  });
  cur.decor = dressChapter(G, cur.cells);
  const wards = dressWards(G); cur.decor = cur.decor.concat(wards.decor); cur.wards = wards.spots;
  if (saved) {
    cur.clearance = Math.max(0, saved.clearance | 0);
    cur.hpCap = Math.max(100, saved.hpCap | 0 || 100);
    (saved.unlocks || []).forEach(u => cur.unlocks.add(u));
    const rec = saved.rescues && saved.rescues[slug];
    if (rec) {
      (rec.unlocked || []).forEach(id => { const c = cur.cells.find(x => x.id === id); if (c) { setDoor(c, true); cur.unlocked.add(id); } });
      (rec.ids || []).forEach(id => {
        const c = cur.cells.find(x => x.id === id); if (!c) return;
        c.freed = true; cur.freed.add(id);
        if (c.prisoner) c.prisoner.visible = false;
        if ((rec.locked || []).indexOf(id) >= 0) setDoor(c, false);
        else { setDoor(c, true); cur.unlocked.add(id); }
      });
      (rec.locked || []).forEach(id => { const c = cur.cells.find(x => x.id === id); if (c && !c.unlocked) setDoor(c, false); });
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
  if (!best.freed) { freeCell(best, G, handle, false); return; }
  // already freed and door open: USE locks the cell again
  lockCell(best, false);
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
    if (!c.prisoner || !c.prisoner.visible) return;
    const mode = c.prisoner.userData.mode || (c.unlocked ? c.variant.idle : 'locked');
    if (!c.freed) {
      animatePrisoner(c.prisoner, dt, { mode: c.unlocked ? mode : (c.variant.idle), homeX: 0, homeZ: 0 });
      return;
    }
    // freed: follow the player or walk toward the nearest exit
    animatePrisoner(c.prisoner, dt, { mode: c.prisoner.userData.mode });
    let tx = G.px, ty = G.py;
    if (c.prisoner.userData.mode === 'escape' && G.exits && G.exits[0]) { tx = G.exits[0].x; ty = G.exits[0].y; }
    const dx = tx - c.prisoner.position.x, dz = ty - c.prisoner.position.z, dist = Math.hypot(dx, dz);
    if (c.prisoner.userData.mode === 'follow' && dist < 1.3) return; // stay a step behind
    if (dist > 0.15) {
      const sp = 0.55 * dt;
      c.prisoner.position.x += dx / dist * sp;
      c.prisoner.position.z += dz / dist * sp;
      c.prisoner.rotation.y = Math.atan2(dx, dz);
      c.prisoner.position.y = floorZ(G, c.prisoner.position.x, c.prisoner.position.z);
    }
  });
}

function nearExit(G) {
  return (G.exits || []).some(e => Math.hypot(e.x - G.px, e.y - G.py) < 2.4);
}

function updatePrompt(G) {
  if (!cur) { prompt(''); return; }
  let best = null, bd = USE_R;
  cur.cells.forEach(c => { const d = Math.hypot(c.x - G.px, c.y - G.py); if (d < bd) { bd = d; best = c; } });
  if (!best) { prompt(''); return; }
  if (!best.unlocked) prompt(cur.clearance >= best.need ? 'USE · SCAN ' + LV_NAME[best.need] + ' BADGE' : 'BIOMETRIC LOCK · NEED ' + LV_NAME[best.need] + ' CLEARANCE');
  else if (!best.freed) prompt('USE · FREE PRISONER');
  else prompt('USE · LOCK CELL');
}

function tickWard(G) {
  if (!cur || !cur.wards || cur.wardTold) return;
  if (cur.wards.some(p => Math.hypot(p.x - G.px, p.y - G.py) < 3.2)) {
    cur.wardTold = true;
    toast('LIGHT DESENSITIZATION THERAPY · THE BRIGHTNESS IS THE TREATMENT');
  }
}

export function installRescue(opts) {
  cfg = opts.cfg; saveApi = opts.save;
  mpSend = opts.sendFx || null;
  preloadPrisoners();                                         // warm the four CC0 prisoner GLBs before the first cell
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
        tickBadges(G); tickCells(G, 0.016); updatePrompt(G); tickWard(G);
        const left = cur.cells.length - cur.freed.size;
        if (left > 0 && nearExit(G)) {
          remind('EXIT LOCKED · FREE THE PRISONERS ' + cur.freed.size + '/' + cur.cells.length);
          if (!cur.hintT || G.time - cur.hintT > 4) { cur.hintT = G.time; toast('Find the remaining prisoners. Clearance badges are marked on the map.'); }
        } else remind(left > 0 ? 'PRISONERS ' + cur.freed.size + '/' + cur.cells.length : '');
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
        const c = cur.cells.find(x => x.id === fx.rid); if (c) { setDoor(c, true); cur.unlocked.add(c.id); freeCell(c, cur.G, cur.handle, true); }
      } else if (fx.act === 'lock') {
        const c = cur.cells.find(x => x.id === fx.rid); if (c) lockCell(c, true);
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
      G.px = x + dx * 2.15; G.py = y + dy * 2.15; G.yaw = Math.atan2(y - G.py, x - G.px);
    },
    grant(lv) { grantClearance(lv || 1, 'QA'); }
  };
  window.PRO_RESCUE_API = api;
  return api;
}
