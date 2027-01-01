// Shared Pro-suit look for the splash/story viewer and in-game / lobby avatars.
// 1.6.7: solid, vibrant, reflective metal (clearcoat PBR) instead of a body glow.
// The Mixamo rifle-aim idle bunches the cannon into the chest and opens gaps in
// the armour, so callers should leave that clip off and stand in the rest pose
// (the procedural breathe/stride in the engine already covers motion).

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

// def: { suit: '#19c8ff', suitMix: 0.78 }. mix is how hard the armour is tinted (1 = solid colour).
export function dressSuit(THREE, root, def, env) {
  const c = new THREE.Color((def && def.suit) || '#19c8ff');
  const mix = def && def.suitMix != null ? def.suitMix : 0.78;
  root.traverse(o => {
    if (!o.isMesh || !o.material) return;
    const one = m => {
      const glow = /chevron|glow|halo|visor|light|emiss/i.test(m.name || '');
      const col = glow ? c.clone() : (m.color ? m.color.clone().lerp(c, mix) : c.clone());
      const phys = new THREE.MeshPhysicalMaterial({
        name: m.name,
        map: m.map || null,
        normalMap: m.normalMap || null,
        metalnessMap: m.metalnessMap || null,
        roughnessMap: m.roughnessMap || null,
        color: col,
        metalness: glow ? 0.65 : 0.88,
        roughness: glow ? 0.3 : 0.2,
        clearcoat: 0.8,
        clearcoatRoughness: 0.16,
        envMap: env || m.envMap || null,
        envMapIntensity: 1.15,
        emissive: glow ? c.clone() : new THREE.Color(0x000000),
        emissiveIntensity: glow ? 0.18 : 0,
        transparent: !!m.transparent,
        opacity: m.opacity == null ? 1 : m.opacity,
        side: m.side,
        depthWrite: m.depthWrite !== false
      });
      if (phys.map) phys.map.encoding = THREE.sRGBEncoding;
      phys.toneMapped = true;
      return phys;
    };
    o.material = Array.isArray(o.material) ? o.material.map(one) : one(o.material);
    o.frustumCulled = false;
  });
}

export const PRO_CYAN = { suit: '#19c8ff', suitMix: 0.78 };
