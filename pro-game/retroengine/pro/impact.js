/* impact.js — Pro 2.3 hit feedback (Pro's page only).
   Client-side cosmetic: material-aware debris, dust, fading bullet holes, blast chunks, and
   knockable visual crates. Nothing here is sent over the relay, so co-op / versus stay in sync.
   Pools have hard caps per quality tier so a phone Auto / Low run stays playable. */
import * as THREE from 'three';

const MAT = {
  concrete: { kind: 'concrete', color: 0x8a8680, dust: 0x9a9488, hole: 0x2a2824 },
  brick:    { kind: 'brick',    color: 0x8a5040, dust: 0x8a7060, hole: 0x2a1810 },
  metal:    { kind: 'metal',    color: 0xc8c0b0, dust: 0x6a6860, hole: 0x1a1c1e },
  steel:    { kind: 'metal',    color: 0xd0d4d8, dust: 0x707478, hole: 0x141618 },
  marble:   { kind: 'marble',   color: 0xc8c0b8, dust: 0x8a8480, hole: 0x2a2420 },
  marble_pale: { kind: 'marble', color: 0xd8d0c8, dust: 0x9a948c, hole: 0x2a2420 },
  tile:     { kind: 'tile',     color: 0xb0b4b8, dust: 0x8a8c90, hole: 0x222426 },
  asphalt:  { kind: 'asphalt',  color: 0x3a3a3c, dust: 0x4a4a4c, hole: 0x121214 },
  wood:     { kind: 'wood',     color: 0x8a6840, dust: 0x6a5438, hole: 0x2a1c10 }
};
const FAM = {
  concrete: 'concrete', concrete_dark: 'concrete', stained: 'concrete', sidewalk: 'concrete', curb: 'concrete', ceiling: 'concrete',
  brick: 'brick', brick_weathered: 'brick',
  rust: 'metal', metal_panel: 'metal', riveted: 'metal', grate: 'metal', plate: 'metal', vent: 'metal',
  clean_metal: 'steel', lab_panel: 'steel', med_wall: 'steel',
  marble: 'marble_pale', marble_veined: 'marble_pale', marble_stained: 'marble', marble_dark: 'marble', marble_shrine: 'marble',
  tile: 'tile', tile_dark: 'tile', polished_tile: 'tile',
  asphalt: 'asphalt', asphalt_lines: 'asphalt',
  wood: 'wood', office_wall: 'wood', office_dark: 'wood', carpet: 'wood'
};

function caps(low) {
  return low
    ? { debris: 12, decal: 8, dust: 10, knock: 6 }
    : { debris: 48, decal: 28, dust: 28, knock: 14 };
}

function wallTex(L, x, y) {
  const cx = Math.floor(x), cy = Math.floor(y);
  if (!L || cx < 0 || cy < 0 || cx >= L.w || cy >= L.h) return 'concrete';
  const i = cy * L.w + cx;
  if (L.wall[i] && !L.kind[i]) return L.wall[i] || 'concrete';
  // hit a floor / nearby wall: sample the four neighbours
  const n = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  for (const d of n) {
    const xx = cx + d[0], yy = cy + d[1];
    if (xx < 0 || yy < 0 || xx >= L.w || yy >= L.h) continue;
    const j = yy * L.w + xx;
    if (L.wall[j] && !L.kind[j]) return L.wall[j] || 'concrete';
  }
  return (L.floor && L.floor[i]) || (L.props && L.props.floorTex) || 'concrete';
}

function matOf(tex) { return MAT[FAM[tex] || 'concrete'] || MAT.concrete; }

let HOLE = null;
function holeTex() {
  if (HOLE) return HOLE;
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(32, 32, 2, 32, 32, 28);
  g.addColorStop(0, 'rgba(8,6,4,0.95)'); g.addColorStop(0.35, 'rgba(20,16,12,0.7)'); g.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  HOLE = new THREE.CanvasTexture(c); return HOLE;
}

export function installImpact() {
  let bound = null, low = false, CAP = caps(false);
  const debris = [], decals = [], dust = [], knocks = [];
  const chunkGeo = new THREE.BoxGeometry(1, 1, 1);
  const sparkGeo = new THREE.BoxGeometry(1, 0.15, 0.15);
  const shardGeo = new THREE.TetrahedronGeometry(0.5, 0);
  const splinterGeo = new THREE.BoxGeometry(1.6, 0.18, 0.22);

  function recycle(list, cap, make) {
    let o = list.find(q => !q.on);
    if (!o) {
      if (list.length >= cap) o = list.slice().sort((a, b) => a.t0 - b.t0)[0];
      else { o = make(); list.push(o); }
    }
    return o;
  }

  function spawnDebris(scene, x, y, z, mat, n, blast) {
    const geo = mat.kind === 'metal' ? sparkGeo : mat.kind === 'marble' || mat.kind === 'tile' ? shardGeo : mat.kind === 'wood' ? splinterGeo : chunkGeo;
    for (let i = 0; i < n; i++) {
      const d = recycle(debris, CAP.debris, () => {
        const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: mat.color, roughness: 0.7, metalness: mat.kind === 'metal' ? 0.8 : 0.05 }));
        m.visible = false; scene.add(m); return { mesh: m, on: false, t0: 0 };
      });
      d.mesh.geometry = geo;
      d.mesh.material.color.setHex(mat.color);
      d.mesh.material.metalness = mat.kind === 'metal' ? 0.85 : 0.06;
      const a = Math.random() * 6.283, sp = (blast ? 2.4 : 1.1) + Math.random() * (blast ? 3.2 : 1.6);
      const sz = mat.kind === 'metal' ? 0.018 + Math.random() * 0.02 : 0.025 + Math.random() * 0.04;
      Object.assign(d, { on: true, t0: performance.now() / 1000, life: blast ? 1.8 + Math.random() : 1.1 + Math.random() * 0.6,
        x, y, z, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, vz: (blast ? 2.2 : 1.2) + Math.random() * 2.4,
        rx: (Math.random() - 0.5) * 14, ry: (Math.random() - 0.5) * 14, sz });
      d.mesh.visible = true; d.mesh.scale.set(sz, sz * (mat.kind === 'wood' ? 0.4 : 0.8), sz);
    }
  }

  function spawnDust(scene, x, y, z, mat, n) {
    for (let i = 0; i < n; i++) {
      const d = recycle(dust, CAP.dust, () => {
        const m = new THREE.Mesh(new THREE.SphereGeometry(0.08, 6, 5), new THREE.MeshBasicMaterial({ color: mat.dust, transparent: true, opacity: 0.45, depthWrite: false }));
        m.visible = false; scene.add(m); return { mesh: m, on: false, t0: 0 };
      });
      d.mesh.material.color.setHex(mat.dust);
      Object.assign(d, { on: true, t0: performance.now() / 1000, life: 0.55 + Math.random() * 0.4, x: x + (Math.random() - 0.5) * 0.08, y: y + (Math.random() - 0.5) * 0.08, z, vz: 0.25 + Math.random() * 0.3 });
      d.mesh.visible = true; d.mesh.scale.setScalar(0.6);
    }
  }

  function spawnDecal(scene, x, y, z, nx, ny, mat, scorch) {
    const d = recycle(decals, CAP.decal, () => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: holeTex(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, color: 0xffffff }));
      m.visible = false; scene.add(m); return { mesh: m, on: false, t0: 0 };
    });
    const s = scorch ? 0.42 : 0.11;
    d.mesh.material.color.setHex(scorch ? 0x1a100c : mat.hole);
    d.mesh.material.opacity = scorch ? 0.75 : 0.9;
    d.mesh.position.set(x + nx * 0.02, z, y + ny * 0.02);
    d.mesh.rotation.set(0, Math.atan2(nx, ny), 0);
    d.mesh.scale.set(s, s, 1);
    Object.assign(d, { on: true, t0: performance.now() / 1000, life: scorch ? 14 : 9 });
    d.mesh.visible = true;
  }

  function knockNear(g, x, y, force) {
    const list = g.kitCrates || [];
    let n = 0;
    for (const c of list) {
      if (n >= CAP.knock) break;
      const dx = c.x - x, dy = c.y - y, d = Math.hypot(dx, dy);
      if (d > 1.4 || d < 0.01) continue;
      c.vx = (c.vx || 0) + dx / d * force;
      c.vy = (c.vy || 0) + dy / d * force;
      c.vz = (c.vz || 0) + force * 0.6;
      c.live = true; n++;
    }
    // Map props stay where the chapter placed them (collision unchanged). A hit crate still throws splinters.
    (g.props || []).forEach(p => {
      if (!p || p.dead || !p.mesh) return;
      if (Math.hypot(p.x - x, p.y - y) > 1.1) return;
      if (/crate|barrel|cone|lamp|extinguisher/.test(p.sub || '')) {
        p.mesh.rotation.z += (Math.random() - 0.5) * 0.15;
        p.mesh.rotation.x += (Math.random() - 0.5) * 0.1;
      }
    });
  }

  function onImpact(handle, a) {
    const g = handle && handle.game; if (!g || !a) return;
    const tex = a.tex || wallTex(g.L, a.x, a.y);
    const mat = matOf(tex);
    const scene = g.scene;
    const blast = !!a.blast;
    const n = low ? (blast ? 4 : 2) : (blast ? 10 : 5);
    spawnDebris(scene, a.x, a.y, a.z, mat, n, blast);
    spawnDust(scene, a.x, a.y, a.z, mat, low ? 2 : 4);
    if (a.wall !== false) spawnDecal(scene, a.x, a.y, a.z, a.nx || 0, a.ny || 1, mat, blast);
    knockNear(g, a.x, a.y, blast ? 2.4 : 0.9);
    if (blast && g.shake != null) g.shake = Math.max(g.shake, 0.35);
  }

  function step(handle, dt) {
    const g = handle && handle.game; if (!g) return;
    const now = performance.now() / 1000;
    const L = g.L;
    debris.forEach(d => {
      if (!d.on) return;
      const age = now - d.t0; if (age > d.life) { d.on = false; d.mesh.visible = false; return; }
      d.vz -= 9.5 * dt; d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt;
      const fh = 0.02;
      if (d.z < fh) { d.z = fh; if (d.vz < -0.8) { d.vz *= -0.32; d.vx *= 0.55; d.vy *= 0.55; } else { d.vz = 0; d.vx *= 0.8; d.vy *= 0.8; } }
      d.mesh.position.set(d.x, d.z, d.y);
      d.mesh.rotation.x += d.rx * dt; d.mesh.rotation.y += d.ry * dt;
    });
    dust.forEach(d => {
      if (!d.on) return;
      const age = now - d.t0, k = age / d.life; if (k >= 1) { d.on = false; d.mesh.visible = false; return; }
      d.z += d.vz * dt; d.mesh.position.set(d.x, d.z, d.y);
      d.mesh.scale.setScalar(0.6 + k * 1.8); d.mesh.material.opacity = 0.4 * (1 - k);
    });
    decals.forEach(d => {
      if (!d.on) return;
      const age = now - d.t0; if (age > d.life) { d.on = false; d.mesh.visible = false; return; }
      if (age > d.life - 2) d.mesh.material.opacity = Math.max(0, (d.life - age) / 2) * 0.85;
    });
    (g.kitCrates || []).forEach(c => {
      if (!c.live || !c.mesh) return;
      c.vz = (c.vz || 0) - 9.5 * dt;
      c.x += (c.vx || 0) * dt; c.y += (c.vy || 0) * dt; c.z += (c.vz || 0) * dt;
      if (c.z < 0.12) { c.z = 0.12; c.vz *= -0.25; c.vx *= 0.6; c.vy *= 0.6; }
      c.vx *= 0.98; c.vy *= 0.98;
      const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(c.x, c.z, c.y), s = new THREE.Vector3(c.sx, c.sx, c.sx);
      m4.compose(p, q, s); c.mesh.setMatrixAt(c.i, m4); c.mesh.instanceMatrix.needsUpdate = true;
      if (Math.hypot(c.vx || 0, c.vy || 0) < 0.05 && Math.abs(c.vz || 0) < 0.05) c.live = false;
    });
    void L;
  }

  return {
    bind(handle, isLow) {
      bound = handle; low = !!isLow; CAP = caps(low);
    },
    event(ev, arg, handle) {
      const h = handle || bound;
      if (ev === 'impact') onImpact(h, arg);
      else if (ev === 'boom' && arg) onImpact(h, { x: arg.x, y: arg.y, z: arg.z || 0.3, blast: true, wall: true, tex: wallTex(h && h.game && h.game.L, arg.x, arg.y) });
      else if (ev === 'emp' && arg) onImpact(h, { x: arg.x, y: arg.y, z: 0.5, blast: true, wall: false, tex: 'metal' });
    },
    tick(handle, dt) { try { step(handle, dt || 0.016); } catch (e) { /* impact must never break a chapter */ } }
  };
}
