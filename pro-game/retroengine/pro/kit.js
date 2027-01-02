/* kit.js — Pro 2.3 wall kit (Pro's page only).
   Instanced trim, pipes, cables, vents and a few crates so the box walls read as a built facility.
   Nothing here is solid: collision, pathing and the .retro layout stay exactly as they were.
   Counts drop on Low / phone Auto. Placement is seeded by the chapter slug so co-op clients match. */
import * as THREE from 'three';

function hashStr(t) { let h = 2166136261; for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
function mulberry(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

const placed = new WeakSet();

function addInstanced(group, geo, mat, list) {
  if (!list.length) return null;
  const mesh = new THREE.InstancedMesh(geo, mat, list.length);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3();
  list.forEach((it, i) => {
    p.set(it.x, it.y, it.z); s.set(it.sx, it.sy, it.sz);
    q.setFromEuler(new THREE.Euler(it.rx || 0, it.ry || 0, it.rz || 0));
    m4.compose(p, q, s); mesh.setMatrixAt(i, m4);
  });
  mesh.instanceMatrix.needsUpdate = true;
  mesh.userData.kit = true; mesh.castShadow = false; mesh.receiveShadow = true;
  group.add(mesh); return mesh;
}

function dressKit(handle, slug, low) {
  const g = handle && handle.game; if (!g || !g.L || !g.world || placed.has(g.world)) return;
  placed.add(g.world);
  const L = g.L, W = L.w, H = L.h, wallH = (L.props && L.props.wallH) || 1.5;
  const rnd = mulberry(hashStr('kit|' + (slug || L.name || '') + '|' + W + 'x' + H));
  const open = (x, y) => x >= 0 && y >= 0 && x < W && y < H && !L.wall[y * W + x] && !L.kind[y * W + x];
  const faces = [];
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    if (!(L.wall[y * W + x] && !L.kind[y * W + x])) continue;
    [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(d => { if (open(x + d[0], y + d[1])) faces.push([x, y, d[0], d[1]]); });
  }
  for (let i = faces.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); const t = faces[i]; faces[i] = faces[j]; faces[j] = t; }

  const trimN = Math.min(low ? 18 : 56, faces.length);
  const pipeN = Math.min(low ? 8 : 28, faces.length);
  const ventN = Math.min(low ? 4 : 14, faces.length);
  const crateN = low ? 4 : 10;

  const trimMat = new THREE.MeshStandardMaterial({ color: 0x3a3834, roughness: 0.72, metalness: 0.35 });
  const pipeMat = new THREE.MeshStandardMaterial({ color: 0x6a5848, roughness: 0.48, metalness: 0.7 });
  const ventMat = new THREE.MeshStandardMaterial({ color: 0x2a2c30, roughness: 0.55, metalness: 0.65 });
  const crateMat = new THREE.MeshStandardMaterial({ color: 0x6a5438, roughness: 0.82, metalness: 0.08 });
  const cableMat = new THREE.MeshStandardMaterial({ color: 0x1a1814, roughness: 0.9, metalness: 0.1 });

  const trim = [], pipes = [], vents = [], cables = [], crates = [];
  for (let i = 0; i < trimN; i++) {
    const [x, y, dx, dy] = faces[i];
    const nx = x + dx, ny = y + dy, fh = (L.fh && L.fh[ny * W + nx]) || 0;
    const px = dx ? (dx > 0 ? x + 1.02 : x - 0.02) : x + 0.5;
    const pz = dy ? (dy > 0 ? y + 1.02 : y - 0.02) : y + 0.5;
    trim.push({ x: px, y: fh + 0.06, z: pz, sx: dx ? 0.04 : 0.96, sy: 0.08, sz: dy ? 0.04 : 0.96, ry: 0 });
  }
  for (let i = 0; i < pipeN; i++) {
    const [x, y, dx, dy] = faces[(i * 3 + 5) % faces.length];
    const nx = x + dx, ny = y + dy, fh = (L.fh && L.fh[ny * W + nx]) || 0;
    const px = dx ? (dx > 0 ? x + 1.06 : x - 0.06) : x + 0.5;
    const pz = dy ? (dy > 0 ? y + 1.06 : y - 0.06) : y + 0.5;
    pipes.push({ x: px, y: fh + wallH * 0.78, z: pz, sx: dx ? 0.05 : 0.9, sy: 0.05, sz: dy ? 0.05 : 0.9 });
    if (!low) cables.push({ x: px, y: fh + wallH * 0.62, z: pz, sx: dx ? 0.02 : 0.7, sy: 0.02, sz: dy ? 0.02 : 0.7 });
  }
  for (let i = 0; i < ventN; i++) {
    const [x, y, dx, dy] = faces[(i * 5 + 2) % faces.length];
    const nx = x + dx, ny = y + dy, fh = (L.fh && L.fh[ny * W + nx]) || 0;
    const px = dx ? (dx > 0 ? x + 1.03 : x - 0.03) : x + 0.5;
    const pz = dy ? (dy > 0 ? y + 1.03 : y - 0.03) : y + 0.5;
    vents.push({ x: px, y: fh + wallH * 0.55, z: pz, sx: dx ? 0.03 : 0.28, sy: 0.22, sz: dy ? 0.03 : 0.28 });
  }
  // Visual-only clutter along walls. Impact FX can knock these; they never block a corridor.
  for (let i = 0; i < crateN; i++) {
    const [x, y, dx, dy] = faces[(i * 7 + 1) % faces.length];
    const nx = x + dx, ny = y + dy; if (!open(nx, ny)) continue;
    const fh = (L.fh && L.fh[ny * W + nx]) || 0;
    const px = nx + 0.5 - dx * 0.28, pz = ny + 0.5 - dy * 0.28;
    crates.push({ x: px, y: fh + 0.12, z: pz, sx: 0.22, sy: 0.22, sz: 0.22, ry: rnd() * 1.2 });
  }

  addInstanced(g.world, new THREE.BoxGeometry(1, 1, 1), trimMat, trim);
  addInstanced(g.world, new THREE.BoxGeometry(1, 1, 1), pipeMat, pipes);
  addInstanced(g.world, new THREE.BoxGeometry(1, 1, 1), ventMat, vents);
  addInstanced(g.world, new THREE.BoxGeometry(1, 1, 1), cableMat, cables);
  const crateMesh = addInstanced(g.world, new THREE.BoxGeometry(1, 1, 1), crateMat, crates);
  g.kitCrates = crates.map((c, i) => ({ i, x: c.x, y: c.z, z: c.y, mesh: crateMesh, sx: c.sx }));
}

export function installKit() {
  return {
    tick(handle, slug, low) { try { dressKit(handle, slug, !!low); } catch (e) { /* kit must never break a chapter */ } }
  };
}
