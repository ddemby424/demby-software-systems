/* dress.js — Pro 2.2 wall dressing, richer in 2.3 (Pro's page only).
   Procedural posters, surveillance notices and resistance graffiti, drawn on one canvas atlas.
   2.3 paints a figure, a stamp and a torn edge so the sheets read as printed propaganda, not captions.
   Nothing is downloaded. Every slogan is fictional Pandemonium Inc. / in-world resistance text:
   no real politicians, parties or brands.
   Placement is seeded by the chapter slug so co-op clients see the same walls.
   Phone budget: one atlas, MeshBasic planes, no extra lights. Low quality draws fewer decals. */
import * as THREE from 'three';

const ATLAS = 1024;                                              // 2.3: one 1024 atlas, 4x4 cells of 256 px
const CELL = 256;

// Fictional in-world copy. Keep it short so it stays readable on a phone.
const ART = [
  { kind: 'poster', bg: '#1a120c', fg: '#f2a900', title: 'PANDEMONIUM', sub: 'COMPLIANCE IS CARE' },
  { kind: 'poster', bg: '#14181c', fg: '#ece4d4', title: 'SEED PROGRAM', sub: 'YOUR MIND. OUR FUTURE.' },
  { kind: 'poster', bg: '#2a1010', fg: '#ffb4a8', title: 'SMILE', sub: 'YOU ARE BEING KEPT SAFE' },
  { kind: 'notice', bg: '#d8d0c0', fg: '#1a120c', title: 'NOTICE', sub: 'REPORT DISSENT' },
  { kind: 'notice', bg: '#cfc6b4', fg: '#3a1010', title: 'CURFEW', sub: 'LIGHTS OUT 21:00' },
  { kind: 'poster', bg: '#101418', fg: '#7ad0ff', title: 'ANTILEGEND', sub: 'SEES. KNOWS. KEEPS.' },
  { kind: 'poster', bg: '#1c1810', fg: '#f2a900', title: 'WORK', sub: 'IS WORSHIP' },
  { kind: 'notice', bg: '#e4dcc8', fg: '#201810', title: 'BADGE', sub: 'SHOW IT. ALWAYS.' },
  { kind: 'graffiti', bg: 'rgba(0,0,0,0)', fg: '#ff3a2a', title: 'THEY LIED', sub: '' },
  { kind: 'graffiti', bg: 'rgba(0,0,0,0)', fg: '#f2a900', title: 'NO GODS', sub: 'NO CHIPS' },
  { kind: 'graffiti', bg: 'rgba(0,0,0,0)', fg: '#ece4d4', title: 'FREE THE', sub: 'DONORS' },
  { kind: 'graffiti', bg: 'rgba(0,0,0,0)', fg: '#ff6a3a', title: 'RUN', sub: '' },
  { kind: 'poster', bg: '#181410', fg: '#ece4d4', title: 'OBEY', sub: 'THE SHIFT IS FOREVER' },
  { kind: 'notice', bg: '#d2c8b4', fg: '#1a120c', title: 'CAMERAS', sub: 'THIS HALL IS WATCHED' },
  { kind: 'graffiti', bg: 'rgba(0,0,0,0)', fg: '#c8141e', title: 'NOT TODAY', sub: '' },
  { kind: 'poster', bg: '#201410', fg: '#ffc23d', title: 'DONOR WING', sub: 'AUTHORIZED ONLY' }
];

function hashStr(t) { let h = 2166136261; for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
function mulberry(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

let ATLAS_TEX = null;
function atlasTexture() {
  if (ATLAS_TEX) return ATLAS_TEX;
  const c = document.createElement('canvas'); c.width = c.height = ATLAS;
  const x = c.getContext('2d');
  x.clearRect(0, 0, ATLAS, ATLAS);
  ART.forEach((a, i) => {
    const col = i % 4, row = (i / 4) | 0, ox = col * CELL, oy = row * CELL;
    x.save(); x.beginPath(); x.rect(ox, oy, CELL, CELL); x.clip();
    if (a.kind !== 'graffiti') {
      x.fillStyle = a.bg; x.fillRect(ox + 10, oy + 12, CELL - 20, CELL - 24);
      x.strokeStyle = a.fg; x.globalAlpha = 0.75; x.lineWidth = 5; x.strokeRect(ox + 16, oy + 18, CELL - 32, CELL - 36); x.globalAlpha = 1;
      // printed figure: a faceless bust under a watching eye, so the sheet reads as propaganda
      x.fillStyle = a.fg; x.globalAlpha = 0.22;
      x.beginPath(); x.arc(ox + CELL / 2, oy + 78, 22, 0, 6.3); x.fill();
      x.fillRect(ox + CELL / 2 - 28, oy + 100, 56, 36);
      x.globalAlpha = 0.85; x.beginPath(); x.ellipse(ox + CELL / 2, oy + 52, 16, 8, 0, 0, 6.3); x.stroke();
      x.beginPath(); x.arc(ox + CELL / 2, oy + 52, 3.5, 0, 6.3); x.fill();
      x.globalAlpha = 1;
      x.fillStyle = a.fg; x.globalAlpha = 0.18; x.fillRect(ox + 18, oy + CELL - 48, CELL - 36, 18); x.globalAlpha = 1;
    } else {
      // spray bloom behind the letters
      x.fillStyle = a.fg; x.globalAlpha = 0.12;
      x.beginPath(); x.ellipse(ox + CELL / 2, oy + CELL / 2, 90, 48, -0.3, 0, 6.3); x.fill();
      x.globalAlpha = 1;
    }
    x.fillStyle = a.fg; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.font = (a.kind === 'graffiti' ? '700 42px sans-serif' : '800 28px sans-serif');
    x.fillText(a.title, ox + CELL / 2, oy + (a.kind === 'graffiti' ? (a.sub ? 112 : 128) : (a.sub ? 168 : 188)), CELL - 36);
    if (a.sub) { x.font = '600 18px sans-serif'; x.globalAlpha = 0.92; x.fillText(a.sub, ox + CELL / 2, oy + (a.kind === 'graffiti' ? 156 : 200), CELL - 40); x.globalAlpha = 1; }
    if (a.kind === 'notice') { x.strokeStyle = '#8a1010'; x.lineWidth = 4; x.globalAlpha = 0.7; x.strokeRect(ox + 150, oy + 28, 78, 28); x.fillStyle = '#8a1010'; x.font = '800 14px sans-serif'; x.fillText('FILED', ox + 189, oy + 43); x.globalAlpha = 1; }
    // cheap wear so the print sits in the world
    for (let k = 0; k < 28; k++) { x.fillStyle = 'rgba(0,0,0,' + (0.04 + (k % 5) * 0.02) + ')'; x.fillRect(ox + (k * 17) % CELL, oy + (k * 29) % CELL, 14, 3); }
    x.restore();
  });
  const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; t.anisotropy = 2; t.needsUpdate = true;
  ATLAS_TEX = t; return t;
}

function uvFor(i) {
  const col = i % 4, row = (i / 4) | 0;
  return { u0: col / 4, v0: 1 - (row + 1) / 4, u1: (col + 1) / 4, v1: 1 - row / 4 };
}

function densityOf(slug) {
  // Lab, Lobby, Yard and Drains get the most dressing, as Darcy asked.
  if (/site12|lab|lobby|yard|drain/i.test(slug || '')) return 1.8;
  if (/shrine|catacomb/i.test(slug || '')) return 0.45;
  return 0.7;
}

function plan(L, slug, low) {
  const rnd = mulberry(hashStr('dress|' + (slug || L.name || '') + '|' + L.w + 'x' + L.h));
  const W = L.w, H = L.h, cands = [];
  const open = (x, y) => x >= 0 && y >= 0 && x < W && y < H && !L.wall[y * W + x] && !L.kind[y * W + x];
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    if (!(L.wall[y * W + x] && !L.kind[y * W + x])) continue;
    [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(d => { if (open(x + d[0], y + d[1])) cands.push([x, y, d[0], d[1]]); });
  }
  for (let i = cands.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); const t = cands[i]; cands[i] = cands[j]; cands[j] = t; }
  const want = Math.max(8, Math.min(low ? 12 : 28, Math.round(cands.length / 42 * densityOf(slug))));
  const out = [];
  for (const c of cands) {
    if (out.length >= want) break;
    if (out.some(o => Math.abs(o.x - c[0]) + Math.abs(o.y - c[1]) < 4)) continue;
    const art = Math.floor(rnd() * ART.length);
    out.push({ x: c[0], y: c[1], dx: c[2], dy: c[3], art, graffiti: ART[art].kind === 'graffiti' });
  }
  return out;
}

const placed = new WeakSet();
function dressLevel(handle, slug) {
  const g = handle && handle.game; if (!g || !g.L || !g.world || placed.has(g.world)) return;
  placed.add(g.world);
  const low = !!(handle.renderer && handle.renderer.getPixelRatio && handle.renderer.getPixelRatio() < 0.7);
  const list = plan(g.L, slug, low);
  const tex = atlasTexture();
  const wallH = (g.L.props && g.L.props.wallH) || 1.5;
  list.forEach(d => {
    const uv = uvFor(d.art);
    const geo = new THREE.PlaneGeometry(d.graffiti ? 0.72 : 0.58, d.graffiti ? 0.42 : 0.58);
    const uvs = geo.attributes.uv;
    uvs.setXY(0, uv.u0, uv.v1); uvs.setXY(1, uv.u1, uv.v1); uvs.setXY(2, uv.u0, uv.v0); uvs.setXY(3, uv.u1, uv.v0);
    const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, side: THREE.FrontSide });
    const m = new THREE.Mesh(geo, mat);
    const nx = d.x + d.dx, ny = d.y + d.dy, fh = (g.L.fh && g.L.fh[ny * g.L.w + nx]) || 0;
    const off = 0.018;
    const px = d.dx ? (d.dx > 0 ? d.x + 1 + off : d.x - off) : d.x + 0.5;
    const pz = d.dy ? (d.dy > 0 ? d.y + 1 + off : d.y - off) : d.y + 0.5;
    m.position.set(px, fh + Math.min(wallH * 0.62, 1.15), pz);
    m.rotation.y = d.dx > 0 ? Math.PI / 2 : d.dx < 0 ? -Math.PI / 2 : d.dy > 0 ? 0 : Math.PI;
    m.userData.dress = d; g.world.add(m);
  });
  // A few non-solid floor scraps so rooms feel used. They never block a corridor.
  const rnd = mulberry(hashStr('clutter|' + (slug || '')));
  const scraps = low ? 4 : 8;
  for (let i = 0; i < scraps; i++) {
    const x = 2 + rnd() * (g.L.w - 4), y = 2 + rnd() * (g.L.h - 4);
    const cx = Math.floor(x), cy = Math.floor(y);
    if (g.L.wall[cy * g.L.w + cx] && !g.L.kind[cy * g.L.w + cx]) continue;
    const fh = (g.L.fh && g.L.fh[cy * g.L.w + cx]) || 0;
    const paper = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.16), new THREE.MeshBasicMaterial({ color: 0xcfc6b4, transparent: true, opacity: 0.85, depthWrite: false }));
    paper.rotation.x = -Math.PI / 2; paper.rotation.z = rnd() * 6; paper.position.set(x, fh + 0.015, y);
    g.world.add(paper);
  }
}

export function installDress() {
  return {
    tick(handle, slug) { try { dressLevel(handle, slug); } catch (e) { /* dressing must never break a chapter */ } }
  };
}
