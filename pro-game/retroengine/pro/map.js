/* map.js — Pro 3.0 map markers and a toggleable legend (Pro's page only).
   The engine already paints walls, a player arrow and crude pickup / enemy dots.
   This layer draws clear icons on the minimap and the automap:
     player, teammates, enemies that have been seen, exit (sealed or open),
     prisoner cells (locked or freed), biometric terminals + clearance,
     badges / keycards, pickups, stairs between floors.
   Press L, or tap LEGEND, to show or hide the panel. Versus still shows players. */
import * as THREE from 'three';

const KEY = 'pro.map.legend';                                 // remembered per device
let legendOn = true;
try { legendOn = localStorage.getItem(KEY) !== '0'; } catch (e) {}
// small screens: start collapsed so the legend never covers a cell
try { if (window.matchMedia && matchMedia('(max-width: 640px)').matches && localStorage.getItem(KEY) == null) legendOn = false; } catch (e) {}

let panel = null, btn = null, handle = null, seen = new Set();

function el(tag, cls, html) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (html) n.innerHTML = html;
  return n;
}

function ensureUi() {
  if (btn) return;
  btn = el('button', 'pr-legend-btn', 'LEGEND');
  btn.type = 'button';
  btn.title = 'Map legend (L)';
  btn.addEventListener('click', ev => { ev.stopPropagation(); toggleLegend(); });
  document.body.appendChild(btn);

  panel = el('aside', 'pr-legend');
  panel.setAttribute('aria-label', 'Map legend');
  panel.innerHTML = '<header><b>MAP LEGEND</b><button type="button" class="pr-legend-x" aria-label="Hide legend">×</button></header>'
    + '<ul>'
    + row('#4fe8ff', '▲', 'You')
    + row('#ff4ad6', '●', 'Teammate')
    + row('#ff3b30', '◆', 'Enemy seen')
    + row('#2dffb0', '▣', 'Exit open')
    + row('#ff6a3a', '▣', 'Exit sealed')
    + row('#f2a900', '▦', 'Cell locked')
    + row('#7dffa0', '▦', 'Cell freed')
    + row('#7ad0ff', '✚', 'Biometric terminal')
    + row('#ece4d4', '▭', 'Badge / keycard')
    + row('#ffc21a', '●', 'Pickup')
    + row('#c8b48a', '≡', 'Stairs')
    + '</ul>'
    + '<p>L toggles this panel. M opens the automap.</p>';
  panel.querySelector('.pr-legend-x').addEventListener('click', () => toggleLegend(false));
  document.body.appendChild(panel);
  applyLegend();
}

function row(color, glyph, label) {
  return '<li><i style="color:' + color + '">' + glyph + '</i><span>' + label + '</span></li>';
}

function applyLegend() {
  if (!panel) return;
  panel.classList.toggle('on', !!legendOn);
  if (btn) btn.classList.toggle('on', !!legendOn);
  try { localStorage.setItem(KEY, legendOn ? '1' : '0'); } catch (e) {}
  window.PRO_MAP_LEGEND = !!legendOn;
}

function toggleLegend(force) {
  legendOn = force == null ? !legendOn : !!force;
  applyLegend();
}

function onKey(e) {
  if (e.repeat) return;
  if (e.code === 'KeyL' && handle && handle.state === 'playing') { toggleLegend(); e.preventDefault(); }
}

// An enemy counts as "seen" once it has left idle, taken a shot, or stood in line of sight nearby.
function markSeen(G, h) {
  (G.enemies || []).forEach((e, i) => {
    if (!e || e.state === 'dead') return;
    const close = Math.hypot(e.x - G.px, e.y - G.py) < 10;
    let los = false;
    if (close && h && h.lineClear) { try { los = !!h.lineClear(G.px, G.py, e.x, e.y); } catch (err) { los = close; } }
    if (e.state !== 'idle' || los || close && e.state !== 'idle') seen.add(i);
    if (los) seen.add(i);
  });
}

function stairsOf(G) {
  const L = G.L, W = G.W, out = [];
  if (!L || !L.fh) return out;
  for (let y = 1; y < G.H - 1; y++) {
    for (let x = 1; x < W - 1; x++) {
      const i = y * W + x;
      if (L.wall[i] && !L.kind[i]) continue;
      const h0 = L.fh[i] || 0;
      const d = Math.abs((L.fh[i - 1] || 0) - h0) + Math.abs((L.fh[i + 1] || 0) - h0)
        + Math.abs((L.fh[i - W] || 0) - h0) + Math.abs((L.fh[i + W] || 0) - h0);
      if (d >= 0.14 && d < 1.2) out.push({ x: x + 0.5, y: y + 0.5 }); // skip huge shrine cliffs; those are floors, not steps
    }
  }
  // Thin the list so a long stair does not become a solid bar of icons.
  return out.filter((_, n) => n % 3 === 0).slice(0, 40);
}

function icon(c, x, y, kind, color, s) {
  c.save();
  c.translate(x, y);
  c.fillStyle = color; c.strokeStyle = '#05070a'; c.lineWidth = Math.max(1, s * 0.12);
  if (kind === 'you') {
    c.beginPath(); c.moveTo(0, -s); c.lineTo(-s * 0.7, s * 0.7); c.lineTo(s * 0.7, s * 0.7); c.closePath(); c.fill(); c.stroke();
  } else if (kind === 'mate') {
    c.beginPath(); c.arc(0, 0, s * 0.7, 0, 7); c.fill(); c.stroke();
  } else if (kind === 'enemy') {
    c.beginPath(); c.moveTo(0, -s); c.lineTo(s, 0); c.lineTo(0, s); c.lineTo(-s, 0); c.closePath(); c.fill(); c.stroke();
  } else if (kind === 'exit') {
    c.fillRect(-s * 0.7, -s * 0.7, s * 1.4, s * 1.4); c.strokeRect(-s * 0.7, -s * 0.7, s * 1.4, s * 1.4);
  } else if (kind === 'cell') {
    c.strokeStyle = color; c.lineWidth = Math.max(1.4, s * 0.18);
    c.strokeRect(-s * 0.7, -s * 0.7, s * 1.4, s * 1.4);
    c.beginPath(); c.moveTo(-s * 0.35, -s * 0.7); c.lineTo(-s * 0.35, s * 0.7); c.moveTo(0, -s * 0.7); c.lineTo(0, s * 0.7); c.moveTo(s * 0.35, -s * 0.7); c.lineTo(s * 0.35, s * 0.7); c.stroke();
  } else if (kind === 'bio') {
    c.beginPath(); c.arc(0, 0, s * 0.65, 0, 7); c.fill(); c.stroke();
    c.fillStyle = '#041014'; c.font = 'bold ' + Math.max(8, s) + 'px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(String(color.lv || ''), 0, 0.5);
  } else if (kind === 'badge') {
    c.fillRect(-s * 0.7, -s * 0.45, s * 1.4, s * 0.9); c.strokeRect(-s * 0.7, -s * 0.45, s * 1.4, s * 0.9);
  } else if (kind === 'pick') {
    c.beginPath(); c.arc(0, 0, s * 0.45, 0, 7); c.fill();
  } else if (kind === 'stair') {
    c.strokeStyle = color; c.lineWidth = Math.max(1.2, s * 0.16);
    c.beginPath(); c.moveTo(-s, s * 0.4); c.lineTo(-s * 0.3, s * 0.4); c.lineTo(-s * 0.3, 0); c.lineTo(s * 0.3, 0); c.lineTo(s * 0.3, -s * 0.4); c.lineTo(s, -s * 0.4); c.stroke();
  }
  c.restore();
}

function drawOnMini(G, h) {
  const cv = document.querySelector('.dfg-mini'); if (!cv || !G) return;
  const c = cv.getContext('2d'), R = cv.width / 2, sc = 6;
  c.save(); c.beginPath(); c.arc(R, R, R - 1, 0, 7); c.clip();
  c.translate(R, R); c.rotate(-G.yaw - Math.PI / 2); c.scale(sc / 4, sc / 4); c.translate(-G.px * 4, -G.py * 4);
  paintWorld(c, G, h, 4, 3.2);
  c.restore();
}

function drawOnBig(G, h) {
  const box = document.querySelector('.dfg-big'); if (!box || box.style.display === 'none' || !G) return;
  const cv = box.querySelector('canvas'); if (!cv) return;
  const s = cv.width / G.W, c = cv.getContext('2d');
  paintWorld(c, G, h, s, Math.max(4, s * 0.55));
}

function paintWorld(c, G, h, scale, size) {
  const sealed = !!(h && h.exitUnlocked && !h.exitUnlocked());
  stairsOf(G).forEach(p => icon(c, p.x * scale, p.y * scale, 'stair', '#c8b48a', size * 0.7));
  (G.pickups || []).forEach(p => {
    if (p.taken) return;
    const key = String(p.sub || '').indexOf('key_') === 0;
    icon(c, p.x * scale, p.y * scale, key ? 'badge' : 'pick', key ? '#ece4d4' : '#ffc21a', size);
  });
  (G.enemies || []).forEach((e, i) => {
    if (!e || e.state === 'dead' || !seen.has(i)) return;
    icon(c, e.x * scale, e.y * scale, 'enemy', '#ff3b30', size);
  });
  (G.exits || []).forEach(e => icon(c, e.x * scale, e.y * scale, 'exit', sealed ? '#ff6a3a' : '#2dffb0', size));
  const rs = window.PRO_RESCUE;
  if (rs && rs.on) {
    (rs.cells || []).forEach(cell => {
      icon(c, cell.x * scale, cell.y * scale, 'cell', cell.freed && cell.unlocked ? '#7dffa0' : '#f2a900', size);
      const col = { lv: cell.need || 1 };
      icon(c, (cell.x + 0.35) * scale, (cell.y + 0.35) * scale, 'bio', col, size * 0.85);
    });
    (rs.badges || []).forEach(b => { if (!b.taken) icon(c, b.x * scale, b.y * scale, 'badge', '#ece4d4', size); });
  }
  // Teammates: the engine stores remote players on the play handle.
  // Teammates live on the engine debug hook (the play handle does not expose the remote list).
  const remotes = (window.RETROENGINE_DEBUG && window.RETROENGINE_DEBUG.remotes && window.RETROENGINE_DEBUG.remotes()) || [];
  remotes.forEach(r => {
    if (!r || r.x == null) return;
    icon(c, r.x * scale, r.y * scale, 'mate', '#ff4ad6', size);
  });
  icon(c, G.px * scale, G.py * scale, 'you', '#4fe8ff', size * 1.05);
}

export function installMap() {
  ensureUi();
  window.addEventListener('keydown', onKey);
  const api = {
    bind(h) { handle = h; seen = new Set(); ensureUi(); applyLegend(); },
    tick(h) {
      handle = h || handle;
      const G = handle && handle.game; if (!G) return;
      markSeen(G, handle);
      drawOnMini(G, handle);
      drawOnBig(G, handle);
      const playing = handle.state === 'playing';
      if (btn) btn.style.display = playing ? 'block' : 'none';
      if (panel) panel.style.display = playing && legendOn ? 'block' : (playing ? 'none' : 'none');
      if (panel && playing) panel.classList.toggle('on', !!legendOn);
    },
    stop() { handle = null; seen = new Set(); if (btn) btn.style.display = 'none'; if (panel) panel.classList.remove('on'); },
    toggle: toggleLegend,
    stairsOf
  };
  window.PRO_MAP_API = api;
  return api;
}

// Silence unused import if a bundler ever tree-shakes; THREE is reserved for a future 3D compass rose.
void THREE;
