/* look.js — Pro 2.3 modern visual rebuild (Pro's page only).
   Real PBR maps on the structural surfaces, a PMREM environment for reflections, High-only
   sun shadows, and a few cheap light shafts. Gameplay, maps and collision stay untouched.
   Quality picks the mip: Low / phone Auto load 256 colour+normal; High loads 1024 with AO.
   Textures lazy-load per chapter: only the families that chapter's walls and floors use. */
import * as THREE from 'three';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';

const FAM = {   // engine texture id -> PBR family. Painted signs, hazard stripes, doors and water stay procedural.
  concrete: 'concrete', concrete_dark: 'concrete', stained: 'concrete', sidewalk: 'concrete', curb: 'concrete', ceiling: 'concrete',
  brick: 'brick', brick_weathered: 'brick',
  rust: 'metal', metal_panel: 'metal', riveted: 'metal', grate: 'metal', plate: 'metal', vent: 'metal',
  clean_metal: 'steel', lab_panel: 'steel', med_wall: 'steel',
  marble: 'marble', marble_veined: 'marble', marble_stained: 'marble', marble_dark: 'marble', marble_shrine: 'marble',
  tile: 'tile', tile_dark: 'tile', polished_tile: 'tile',
  asphalt: 'asphalt', asphalt_lines: 'asphalt',
  wood: 'wood', office_wall: 'wood', office_dark: 'wood', carpet: 'wood'
};
const TINT = {   // keep Pandemonium's grimy corporate palette; the photo maps are a bit clean on their own
  concrete: 0x8a8680, brick: 0x9a7060, metal: 0xb0b4b8, steel: 0xc8d0d4,
  marble: 0xffffff, marble_pale: 0xffffff, tile: 0x9aa0a4, asphalt: 0x6a6a6c, wood: 0x8a7060
};

const loader = new THREE.TextureLoader();
const cache = {};                                                // url -> texture
const famReady = {};                                             // family|tier -> maps
let ENV = null, ENV_TIER = '', pmrem = null;

function qualityTier(handle) {
  const q = (handle && handle.renderer && handle.renderer.getPixelRatio) ? handle.renderer.getPixelRatio() : 1;
  // Pixel ratio tracks the live quality tier (Low 0.6, Medium 1.0, High 1.75). Auto on a phone sits near Low.
  if (q < 0.75) return 'lo';
  if (q < 1.35) return 'md';
  return 'hi';
}

function loadTex(url, srgb) {
  if (cache[url]) return cache[url];
  const t = loader.load(url);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  if (srgb) t.encoding = THREE.sRGBEncoding;
  cache[url] = t; return t;
}

function mapsFor(fam, tier) {
  const key = fam + '|' + tier, base = 'assets/pbr/' + fam;
  if (famReady[key]) return famReady[key];
  const m = {
    color: loadTex(base + '_color_' + tier + '.webp', true),
    n: loadTex(base + '_n_' + tier + '.webp', false)
  };
  if (tier !== 'lo' || fam === 'marble' || fam === 'marble_pale') m.r = loadTex(base + '_r_' + tier + '.webp', false);   // 2.3: Low marble keeps a roughness map so Auto-shed stone stays matte
  if (tier === 'hi') {
    m.ao = loadTex(base + '_ao_' + tier + '.webp', false);
    if (fam === 'metal' || fam === 'steel') m.metal = loadTex(base + '_m_' + tier + '.webp', false);
  }
  famReady[key] = m; return m;
}

function canvasEnv(slug) {
  // Cheap equirect for Low / phone: a sodium-to-ink sky so metal still catches a reflection.
  const c = document.createElement('canvas'); c.width = 256; c.height = 128;
  const g = c.getContext('2d'), sky = g.createLinearGradient(0, 0, 0, 128);
  const shrine = /shrine/i.test(slug || ''), drains = /drain/i.test(slug || ''), yard = /yard|helipad|roof/i.test(slug || '');
  if (shrine) { sky.addColorStop(0, '#4a2018'); sky.addColorStop(0.5, '#1a0c0a'); sky.addColorStop(1, '#0a0606'); }
  else if (drains) { sky.addColorStop(0, '#1a2820'); sky.addColorStop(0.5, '#0c1410'); sky.addColorStop(1, '#080a08'); }
  else if (yard) { sky.addColorStop(0, '#3a2a18'); sky.addColorStop(0.5, '#141210'); sky.addColorStop(1, '#080706'); }
  else { sky.addColorStop(0, '#2a3848'); sky.addColorStop(0.45, '#12161c'); sky.addColorStop(1, '#0a0c10'); }
  g.fillStyle = sky; g.fillRect(0, 0, 256, 128);
  g.globalAlpha = 0.45; g.fillStyle = '#ffe2b0'; g.fillRect(30, 18, 40, 6); g.fillRect(160, 28, 28, 4);
  const t = new THREE.CanvasTexture(c); t.mapping = THREE.EquirectangularReflectionMapping; t.encoding = THREE.sRGBEncoding;
  return t;
}

function ensureEnv(handle, slug, tier) {
  if (ENV && ENV_TIER === tier + '|' + (slug || '')) return ENV;
  const renderer = handle.renderer; if (!renderer) return null;
  if (!pmrem) pmrem = new THREE.PMREMGenerator(renderer);
  const apply = (tex) => {
    tex.mapping = THREE.EquirectangularReflectionMapping;
    const rt = pmrem.fromEquirectangular(tex);
    ENV = rt.texture; ENV_TIER = tier + '|' + (slug || '');
    return ENV;
  };
  if (tier === 'hi') {
    // First frame uses the canvas env; the HDRI swaps in when it arrives. Low / phone never fetch the 1.7 MB file.
    new RGBELoader().load('assets/pbr/env_shop_1k.hdr', t => { apply(t); if (handle.game && handle.game.scene) handle.game.scene.environment = ENV; }, undefined, () => {});
    return apply(canvasEnv(slug));
  }
  return apply(canvasEnv(slug));
}

function ensureUv2(geo) {
  if (!geo || geo.attributes.uv2 || !geo.attributes.uv) return;
  geo.setAttribute('uv2', geo.attributes.uv);
}

function upgradeMat(mat, fam, tier, env) {
  if (!mat || !mat.isMeshStandardMaterial || mat.userData.pbr === fam + tier) return mat;
  const maps = mapsFor(fam, tier);
  mat.map = maps.color;
  mat.normalMap = maps.n;
  mat.normalScale.set(tier === 'lo' ? 0.7 : 1.05, tier === 'lo' ? 0.7 : 1.05);
  if (maps.r) { mat.roughnessMap = maps.r; mat.roughness = 1; }
  if (maps.ao) { mat.aoMap = maps.ao; mat.aoMapIntensity = 0.85; }
  if (maps.metal) { mat.metalnessMap = maps.metal; mat.metalness = 1; }
  if (fam === 'marble' || fam === 'marble_pale') {
    mat.color.setHex(tier === 'lo' ? 0x7c7872 : 0xffffff);   // Low / Auto-shed has no AO, so pull the albedo down a notch
    mat.roughness = Math.max(mat.roughness || 0, 0.82); mat.metalness = 0.02;   // 2.3: matte mid-grey stone, no pale sheen
    ceilingMarble(mat);
  } else if (TINT[fam] != null) mat.color.setHex(TINT[fam]);
  if (env) { mat.envMap = env; mat.envMapIntensity = fam === 'metal' || fam === 'steel' ? 0.85 : fam.indexOf('marble') === 0 ? 0.12 : 0.28; }
  mat.userData.pbr = fam + tier;
  mat.needsUpdate = true;
  return mat;
}

function ceilingMarble(mat) {
  // Keep the engine's marble output ceiling after a PBR swap or a shrine tint clone.
  if (!mat || mat.userData.marbleCeil) return;
  mat.userData.marbleCeil = 1;
  const prev = mat.onBeforeCompile, prevKey = mat.customProgramCacheKey;
  mat.onBeforeCompile = (sh, renderer) => {
    if (prev) prev(sh, renderer);
    if (sh.fragmentShader.indexOf('marbleCeil') < 0) {
      sh.fragmentShader = sh.fragmentShader.replace('#include <dithering_fragment>',
        'gl_FragColor.rgb = min(gl_FragColor.rgb, vec3(0.70)); // marbleCeil\n#include <dithering_fragment>');
    }
  };
  mat.customProgramCacheKey = () => ((prevKey && prevKey.call(mat)) || '') + '|marbleCeil';
}

function familiesIn(L) {
  const need = new Set();
  const add = id => { const f = FAM[id]; if (f) need.add(f); };
  if (!L) return need;
  (L.wall || []).forEach(add); (L.floor || []).forEach(add); (L.ceil || []).forEach(add);
  if (L.props) { add(L.props.floorTex); add(L.props.ceilTex); }
  return need;
}

const done = new WeakSet();
function applyLook(handle, slug) {
  const g = handle && handle.game; if (!g || !g.world || !g.L || done.has(g.world)) return;
  const tier = qualityTier(handle);
  const need = familiesIn(g.L);
  need.forEach(f => mapsFor(f, tier));                           // start the downloads for this chapter only
  const env = ensureEnv(handle, slug, tier);
  g.world.traverse(o => {
    if (!o.isMesh || !o.material) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    mats.forEach(m => {
      const id = m.userData && m.userData.texId;
      const fam = id && FAM[id];
      if (!fam || !need.has(fam)) return;
      if (o.geometry) ensureUv2(o.geometry);
      upgradeMat(m, fam, tier, env);
    });
    if (tier === 'hi') { o.receiveShadow = true; if (o.isInstancedMesh) o.castShadow = true; }
  });
  if (g.scene && env) g.scene.environment = env;
  // High: the chapter sun casts a short shadow. Phones skip this; Auto still has its frame-rate drop.
  const marbleLevel = [...need].some(f => f === 'marble' || f === 'marble_pale');
  if (tier === 'hi' && handle.renderer && !marbleLevel) {   // 2.3: High shadows on marble crushed the shrine to black
    handle.renderer.shadowMap.enabled = true;
    handle.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    g.scene.traverse(o => {
      if (o.isDirectionalLight) {
        o.castShadow = true; o.shadow.mapSize.set(1024, 1024);
        o.shadow.camera.near = 0.5; o.shadow.camera.far = 28;
        o.shadow.camera.left = o.shadow.camera.bottom = -12; o.shadow.camera.right = o.shadow.camera.top = 12;
        o.shadow.bias = -0.002;
      }
    });
  }
  addShafts(g, slug, tier);
  done.add(g.world);
}

function addShafts(g, slug, tier) {
  if (tier === 'lo') return;                                     // phones keep the cheaper fog only
  const outdoor = /yard|helipad|site12|lab/i.test(slug || '');
  const n = outdoor ? 4 : 2;
  const col = /shrine/i.test(slug || '') ? 0xff6a3a : /drain/i.test(slug || '') ? 0x6aaa78 : 0xffc878;
  for (let i = 0; i < n; i++) {
    const geo = new THREE.ConeGeometry(0.55, 2.4, 10, 1, true);
    const mat = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.045, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending });
    const m = new THREE.Mesh(geo, mat);
    const x = g.px + (i - n / 2) * 3.2, y = g.py + 2.4;
    m.position.set(x, (g.L.props.wallH || 1.6) * 0.55, y);
    m.userData.shaft = true; g.world.add(m);
  }
}

export function installLook() {
  return {
    tick(handle, slug) { try { applyLook(handle, slug); } catch (e) { /* look must never break a chapter */ } },
    tier: qualityTier
  };
}
