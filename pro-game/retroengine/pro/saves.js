/* saves.js — Pro 2.3 campaign save slots.
   Three slots in localStorage. The old single save (retroengine.pro.campaign.v2) moves into Slot 1
   the first time 2.3 boots, so nobody loses a run. Each slot keeps chapter progress, cleared chapters,
   the latest checkpoint, score, ammo, keys, difficulty and suit colour. */
const SLOTS_KEY = 'retroengine.pro.slots.v1';
const ACTIVE_KEY = 'retroengine.pro.slot.active';
const LEGACY_KEY = 'retroengine.pro.campaign.v2';

function emptySlot() {
  return { version: 4, slug: '', done: false, cleared: [], farthest: 0, grades: {},
    mp: { players: 8, mode: 'coop', slug: '' }, checkpoint: null,
    score: 0, ammo: null, keys: {}, hp: 100, armor: 0,
    difficulty: 'normal', suit: 'pro_cyan', playTime: 0, savedAt: 0, thumb: '',
    rescues: {}, clearance: 0, unlocks: [], hpCap: 100, secrets: {} };
}

function readAll() {
  try { const s = JSON.parse(localStorage.getItem(SLOTS_KEY) || 'null'); if (s && Array.isArray(s.slots)) return s; } catch (e) {}
  return { slots: [null, null, null] };
}
function writeAll(data) { try { localStorage.setItem(SLOTS_KEY, JSON.stringify(data)); } catch (e) {} }

export function activeIndex() {
  const n = parseInt(localStorage.getItem(ACTIVE_KEY) || '0', 10);
  return n >= 0 && n <= 2 ? n : 0;
}
export function setActive(i) { try { localStorage.setItem(ACTIVE_KEY, String(Math.max(0, Math.min(2, i | 0)))); } catch (e) {} }

export function migrateLegacy() {
  const data = readAll();
  if (data.slots.some(Boolean)) return data;
  try {
    const old = JSON.parse(localStorage.getItem(LEGACY_KEY) || 'null');
    if (old && (old.slug || old.level != null)) {
      const slot = emptySlot();
      slot.slug = old.slug || '';
      slot.done = !!old.done;
      slot.cleared = Array.isArray(old.cleared) ? old.cleared.slice() : [];
      slot.farthest = Number(old.farthest) || 0;
      slot.grades = old.grades && typeof old.grades === 'object' ? old.grades : {};
      slot.mp = old.mp && typeof old.mp === 'object' ? old.mp : slot.mp;
      slot.savedAt = Date.now();
      data.slots[0] = slot;
      writeAll(data);
    }
  } catch (e) {}
  return data;
}

export function listSlots() { return migrateLegacy().slots.map((s, i) => s ? Object.assign({ i }, s) : { i, empty: true }); }
export function readSlot(i) { const s = migrateLegacy().slots[i | 0]; return s ? Object.assign(emptySlot(), s) : null; }
export function writeSlot(i, patch) {
  const data = migrateLegacy();
  const cur = Object.assign(emptySlot(), data.slots[i | 0] || {}, patch || {});
  cur.savedAt = Date.now();
  data.slots[i | 0] = cur;
  writeAll(data);
  return cur;
}
export function deleteSlot(i) {
  const data = migrateLegacy();
  data.slots[i | 0] = null;
  writeAll(data);
}
export function slotUsed(i) { return !!migrateLegacy().slots[i | 0]; }

export function captureRun(handle, extra) {
  const g = handle && handle.game; if (!g) return extra || {};
  const cp = handle.checkpoint && handle.checkpoint.get && handle.checkpoint.get();
  return Object.assign({
    score: g.points || 0,
    ammo: Object.assign({}, g.ammo),
    keys: Object.assign({}, g.keys),
    hp: g.hp, armor: g.armor,
    playTime: g.time || 0,
    checkpoint: cp ? JSON.parse(JSON.stringify(cp)) : null
  }, extra || {});
}

export function thumbFromCanvas(canvas) {
  try {
    if (!canvas) return '';
    const c = document.createElement('canvas'); c.width = 160; c.height = 90;
    c.getContext('2d').drawImage(canvas, 0, 0, 160, 90);
    return c.toDataURL('image/jpeg', 0.55);
  } catch (e) { return ''; }
}
