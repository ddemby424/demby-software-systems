// Shared Pro-suit look for the splash/story viewer and in-game / lobby avatars.
// 1.6.7: solid, vibrant, reflective metal (clearcoat PBR) instead of a body glow.
// The Mixamo rifle-aim idle bunches the cannon into the chest and opens gaps in
// the armour, so callers should leave that clip off and stand in the rest pose
// (the procedural breathe/stride in the engine already covers motion).
// 3.0.0-rc2: dark gunmetal PBR, cyan/violet seam trim, cyan sergeant chevrons.
// Meshes stay the same files. Only materials, a canvas trim map, and runtime caps change.

const ENV_PX = 64;

export function makeSuitEnv(THREE) {
  const c = document.createElement('canvas'); c.width = ENV_PX * 2; c.height = ENV_PX;
  const g = c.getContext('2d');
  const sky = g.createLinearGradient(0, 0, 0, ENV_PX);
  sky.addColorStop(0, '#8eb4d4'); sky.addColorStop(0.45, '#1a222c'); sky.addColorStop(0.55, '#141414'); sky.addColorStop(1, '#2a261c');
  g.fillStyle = sky; g.fillRect(0, 0, ENV_PX * 2, ENV_PX);
  // a few bright streaks so the clearcoat has something to catch
  g.globalAlpha = 0.55; g.fillStyle = '#e8f4ff'; g.fillRect(8, 6, 22, 5); g.fillRect(70, 10, 16, 3);
  g.fillStyle = '#ffd8a0'; g.globalAlpha = 0.35; g.fillRect(40, 44, 28, 4);
  const t = new THREE.CanvasTexture(c);
  t.mapping = THREE.EquirectangularReflectionMapping;
  t.encoding = THREE.sRGBEncoding;
  t.needsUpdate = true;
  return t;
}

// Procedural seam map: cyan lines, violet cross-seams, light scuffs. Used as emissiveMap.
let TRIM = null;
export function trimMap(THREE) {
  if (TRIM) return TRIM;
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, 256, 256);
  g.strokeStyle = '#4fe8ff'; g.lineWidth = 3; g.globalAlpha = 0.95;
  for (let i = 16; i < 256; i += 32) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 256); g.stroke(); }
  g.strokeStyle = '#9a6cff'; g.lineWidth = 2;
  for (let i = 24; i < 256; i += 48) { g.beginPath(); g.moveTo(0, i); g.lineTo(256, i); g.stroke(); }
  g.globalAlpha = 0.25; g.fillStyle = '#c8d0d4';
  for (let i = 0; i < 40; i++) g.fillRect((i * 37) % 256, (i * 53) % 256, 10, 2); // scuffs
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.encoding = THREE.sRGBEncoding;
  t.needsUpdate = true;
  TRIM = t;
  return t;
}

function chevronMap(THREE) {
  const c = document.createElement('canvas'); c.width = 64; c.height = 64;
  const g = c.getContext('2d');
  g.clearRect(0, 0, 64, 64);
  g.strokeStyle = '#4fe8ff'; g.lineWidth = 5; g.lineCap = 'square';
  g.beginPath(); g.moveTo(10, 40); g.lineTo(32, 18); g.lineTo(54, 40); g.stroke();
  g.beginPath(); g.moveTo(10, 52); g.lineTo(32, 30); g.lineTo(54, 52); g.stroke();
  const t = new THREE.CanvasTexture(c); t.needsUpdate = true;
  return t;
}

// def: { suit: '#19c8ff', suitMix: 0.78 }. mix is kept so colour variants still read.
export function dressSuit(THREE, root, def, env) {
  const tint = new THREE.Color((def && def.suit) || '#19c8ff');
  const mix = def && def.suitMix != null ? def.suitMix : 0.35; // gunmetal first; tint is a light wash
  const trim = trimMap(THREE);
  const chev = chevronMap(THREE);
  root.traverse(o => {
    if (!o.isMesh || !o.material) return;
    const one = m => {
      const glow = /chevron|glow|halo|visor|light|emiss/i.test(m.name || '') || /chevron/i.test(o.name || '');
      const gun = new THREE.Color('#3a424c').lerp(tint, mix * 0.45);
      const phys = new THREE.MeshPhysicalMaterial({
        name: m.name,
        map: m.map || null,
        normalMap: m.normalMap || null,
        color: glow ? new THREE.Color('#4fe8ff') : gun,
        metalness: 0.8,
        roughness: 0.35,
        clearcoat: 0.35,
        clearcoatRoughness: 0.28,
        envMap: env || m.envMap || null,
        envMapIntensity: 0.9,
        emissive: glow ? new THREE.Color('#4fe8ff') : new THREE.Color('#4fe8ff'),
        emissiveMap: glow ? chev : trim,
        emissiveIntensity: glow ? 0.85 : 0.22,
        transparent: !!m.transparent,
        opacity: m.opacity == null ? 1 : m.opacity,
        side: THREE.DoubleSide,
        depthWrite: m.depthWrite !== false
      });
      if (phys.map) phys.map.encoding = THREE.sRGBEncoding;
      phys.toneMapped = true;
      return phys;
    };
    o.material = Array.isArray(o.material) ? o.material.map(one) : one(o.material);
    o.frustumCulled = false;
    if (o.geometry && o.geometry.computeVertexNormals) o.geometry.computeVertexNormals();
  });
}

// First-person arm cannon: close the hollow shell, darken the bore, gunmetal + trim.
export function dressCannon(THREE, root) {
  if (!root || root.userData.proDressed) return root;
  root.userData.proDressed = true;
  const trim = trimMap(THREE);
  const glowMats = [];
  root.traverse(o => {
    if (!o.isMesh || !o.material) return;
    if (o.geometry) {
      if (o.geometry.computeVertexNormals) o.geometry.computeVertexNormals();
    }
    const src = Array.isArray(o.material) ? o.material : [o.material];
    const next = src.map(m => {
      const phys = new THREE.MeshStandardMaterial({
        name: m.name,
        map: m.map || null,
        color: new THREE.Color('#3a424c'),
        metalness: 0.8,
        roughness: 0.35,
        emissive: new THREE.Color('#4fe8ff'),
        emissiveMap: trim,
        emissiveIntensity: 0.28,
        side: THREE.DoubleSide,
        depthWrite: true
      });
      if (phys.map) phys.map.encoding = THREE.sRGBEncoding;
      glowMats.push(phys);
      return phys;
    });
    o.material = Array.isArray(o.material) ? next : next[0];
    o.frustumCulled = false;
  });
  root.userData.glowMats = glowMats;

  // Cap the open wrist and the barrel bore so the FPS camera cannot see through the arm.
  root.updateMatrixWorld(true);
  const box = new THREE.Box3();
  root.traverse(o => {
    if (!o.isMesh || !o.geometry) return;
    o.geometry.computeBoundingBox();
    const b = o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld);
    box.union(b);
  });
  if (!box.isEmpty()) {
    const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
    const local = box.clone().applyMatrix4(inv);
    const size = local.getSize(new THREE.Vector3());
    const mid = local.getCenter(new THREE.Vector3());
    const dark = new THREE.MeshStandardMaterial({ color: '#12161a', metalness: 0.4, roughness: 0.7, side: THREE.DoubleSide });
    const boreR = Math.max(0.012, Math.min(size.x, size.y) * 0.16);
    const bore = new THREE.Mesh(new THREE.CylinderGeometry(boreR, boreR, size.z * 0.62, 12, 1, true), dark);
    bore.rotation.x = Math.PI / 2;
    bore.position.set(mid.x, mid.y, mid.z - size.z * 0.08);
    const wristR = Math.max(0.035, Math.min(size.x, size.y) * 0.46); // wide enough to seal the open wrist the FPS camera sees
    const wrist = new THREE.Mesh(new THREE.CylinderGeometry(wristR, wristR * 0.92, Math.max(0.02, size.z * 0.08), 16), dark); // solid plug, not a flat disc that can vanish edge-on
    wrist.rotation.x = Math.PI / 2;                               // cylinder axis along the barrel
    wrist.position.set(mid.x, mid.y, local.max.z - size.z * 0.03); // camera-facing end of the arm
    const muzzle = new THREE.Mesh(new THREE.CylinderGeometry(Math.max(0.018, boreR * 1.2), Math.max(0.018, boreR * 1.2), Math.max(0.016, size.z * 0.05), 16), dark); // dark bore cap
    muzzle.rotation.x = Math.PI / 2;
    muzzle.position.set(mid.x, mid.y, local.min.z + size.z * 0.03);
    root.add(bore, wrist, muzzle);
    root.userData.barrelLight = muzzle;
  }
  return root;
}

export const MODE_LIGHT = { pulse: '#4fe8ff', rockets: '#ff6a1a', emp: '#9a6cff', cal50: '#ffffff' };

export function pulseCannon(root, modeId, firing, time) {
  if (!root || !root.userData.glowMats) return;
  const hex = MODE_LIGHT[modeId] || MODE_LIGHT.pulse;
  const pulse = 0.22 + 0.12 * Math.sin((time || 0) * 6) + (firing ? 0.55 : 0);
  root.userData.glowMats.forEach(m => {
    m.emissive.set(hex);
    m.emissiveIntensity = pulse;
  });
}

export const PRO_CYAN = { suit: '#19c8ff', suitMix: 0.35 };
