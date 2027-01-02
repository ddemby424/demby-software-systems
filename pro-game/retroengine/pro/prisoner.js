/* prisoner.js — Pro 3.0.0-rc2 medical prisoners.
   Real rigged humans: Quaternius Ultimate Modular Men / Women (CC0).
   Clothes are recoloured to pale blue/green hospital-gown fabric. Runtime adds
   a surgical mask, wristband ID, paper slippers (already on the mesh) and
   electrode patches. Four variants: two male, two female, different skin/body.
   Animations reuse the pack clips (Idle / Walk) plus bone offsets for cower,
   bang-on-glass, follow and escape. Materials stay matte; emissive is capped
   so bright labs do not wash the gowns out. A fresnel rim keeps the silhouette
   readable. If a GLB fails, a simple fallback figure is used so a chapter never
   breaks. Shared loader cache; each prisoner is a SkeletonUtils clone. */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { SkeletonUtils } from 'three/addons/utils/SkeletonUtils.js';
const cloneSkinned = src => SkeletonUtils.clone(src);          // r128 exports the class, not a named clone()

const FILES = {                                               // one GLB per variant
  male_a: 'assets/prisoners/male_a.glb',
  male_b: 'assets/prisoners/male_b.glb',
  female_a: 'assets/prisoners/female_a.glb',
  female_b: 'assets/prisoners/female_b.glb'
};
const ORDER = ['male_a', 'female_a', 'male_b', 'female_b'];
const IDLES = ['cower', 'pace', 'bang'];
const SKINS = ['#c4a07a', '#8d5a3c', '#e0c0a0', '#6b4330'];

const CACHE = {};                                             // url -> Promise<gltf>
const LOADER = new GLTFLoader();

function hashId(id) {
  let h = 2166136261;
  const s = String(id || '');
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

export function variantOf(id, index) {
  const h = hashId(id) + (index | 0) * 17;
  const key = ORDER[(h + (index | 0)) % ORDER.length];
  return {
    key,
    src: FILES[key],
    skin: SKINS[(h >>> 3) % SKINS.length],
    idle: IDLES[(h >>> 9) % IDLES.length],
    height: 0.96 + ((h >>> 12) % 7) * 0.012,                  // slight size variation
    follow: ((h >>> 4) & 1) === 0,
    tag: 'D-' + String(100 + ((h >>> 5) % 800))
  };
}

function loadGltf(url) {
  if (!CACHE[url]) {
    CACHE[url] = new Promise((resolve, reject) => {
      LOADER.load(url, resolve, undefined, reject);
    });
  }
  return CACHE[url];
}

export function preloadPrisoners() {
  return Promise.all(Object.keys(FILES).map(k => loadGltf(FILES[k]).catch(() => null)));
}

// Cap shine so a bright lab cannot blow the gown to white.
function dressMaterials(root) {
  root.traverse(o => {
    if (!o.isMesh || !o.material) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    mats.forEach(m => {
      if (!m) return;
      m.roughness = Math.max(m.roughness == null ? 0.78 : m.roughness, 0.72);
      m.metalness = Math.min(m.metalness || 0, 0.04);
      if (m.emissive) m.emissive.set('#000000');
      m.emissiveIntensity = 0;
      m.envMapIntensity = 0.35;
      // subtle rim: fresnel lift on the silhouette, not a glow
      if (!m.userData.rim) {
        m.userData.rim = true;
        m.onBeforeCompile = sh => {
          sh.fragmentShader = sh.fragmentShader.replace(
            '#include <dithering_fragment>',
            'float rim = pow(1.0 - max(dot(normalize(vNormal), normalize(vViewPosition)), 0.0), 2.4);\n' +
            'gl_FragColor.rgb += vec3(0.18, 0.28, 0.32) * rim * 0.55;\n' +
            '#include <dithering_fragment>'
          );
        };
      }
      m.needsUpdate = true;
    });
  });
}

function addAccessories(root, variant, model) {
  const maskM = new THREE.MeshStandardMaterial({ color: '#e8eef2', roughness: 0.86, metalness: 0, emissive: '#000000', emissiveIntensity: 0 });
  const bandM = new THREE.MeshStandardMaterial({ color: '#f2f4f0', roughness: 0.7, metalness: 0.05 });
  const inkM = new THREE.MeshStandardMaterial({ color: '#1a3038', roughness: 0.6 });
  const padM = new THREE.MeshStandardMaterial({ color: '#d8c8a0', roughness: 0.55, metalness: 0.1, side: THREE.DoubleSide });
  const host = model || root;
  const head = findBone(host, ['Head']) || host;
  const wrist = findBone(host, ['Wrist.L', 'LowerArm.L']) || host;
  const mask = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.1, 0.06), maskM);
  mask.position.set(0, 0.02, 0.12);
  const loopL = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.007, 6, 10), maskM);
  loopL.position.set(-0.1, 0.03, 0.04); loopL.rotation.y = Math.PI / 2;
  const loopR = loopL.clone(); loopR.position.x = 0.1;
  const elL = new THREE.Mesh(new THREE.CircleGeometry(0.028, 8), padM);
  elL.position.set(-0.07, 0.1, 0.1);
  const elR = elL.clone(); elR.position.x = 0.07;
  head.add(mask, loopL, loopR, elL, elR);
  const band = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.03, 0.08), bandM);
  const tag = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.032, 0.012), inkM);
  tag.position.z = 0.04;
  const armPad = new THREE.Mesh(new THREE.CircleGeometry(0.026, 8), padM);
  armPad.position.set(0, 0.08, 0.05);
  wrist.add(band, tag, armPad);
  root.userData.tag = variant.tag;
}

function findBone(root, names) {
  let hit = null;
  root.traverse(o => { if (!hit && o.isBone && names.indexOf(o.name) >= 0) hit = o; });
  return hit;
}

function fallbackFigure(variant) {
  const g = new THREE.Group();
  const gown = new THREE.MeshStandardMaterial({ color: '#7aa8b0', roughness: 0.82, metalness: 0.02 });
  const skin = new THREE.MeshStandardMaterial({ color: variant.skin || '#c4a07a', roughness: 0.7 });
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.7, 8), gown); body.position.y = 0.7; // r128 has no CapsuleGeometry
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), skin); head.position.y = 1.22;
  g.add(body, head);
  addAccessories(g, variant, g);
  return g;
}

export function makePrisoner(variant) {
  const v = variant || variantOf('x', 0);
  const root = new THREE.Group();
  root.name = 'prisoner';
  root.userData.variant = v;
  root.userData.t = Math.random() * 8;
  root.userData.mode = v.idle;
  root.userData.ready = false;
  const hold = fallbackFigure(v);                             // visible until the GLB arrives
  root.add(hold);
  root.userData.hold = hold;

  loadGltf(v.src).then(gltf => {
    if (!gltf) return;
    const model = cloneSkinned(gltf.scene);
    dressMaterials(model);
    // pack is ~1.8 m; game units want ~1.0 so they fit the cell
    const s = 0.54 * (v.height || 1);
    model.scale.setScalar(s);
    model.position.y = 0;
    if (root.userData.hold) { root.remove(root.userData.hold); root.userData.hold = null; }
    root.add(model);
    addAccessories(root, v, model);
    const mixer = new THREE.AnimationMixer(model);
    const clips = {};
    (gltf.animations || []).forEach(c => { clips[c.name] = c; });
    root.userData.model = model;
    root.userData.mixer = mixer;
    root.userData.clips = clips;
    root.userData.armL = findBone(model, ['UpperArm.L', 'Shoulder.L']);
    root.userData.armR = findBone(model, ['UpperArm.R', 'Shoulder.R']);
    root.userData.ready = true;
    playClip(root, 'Idle_Neutral');
  }).catch(() => { /* fallback stays */ });

  return root;
}

function playClip(root, name) {
  const mixer = root.userData.mixer, clips = root.userData.clips || {};
  if (!mixer) return;
  const clip = clips[name] || clips.Idle || clips.Idle_Neutral;
  if (!clip) return;
  if (root.userData.clipName === name) return;
  mixer.stopAllAction();
  const act = mixer.clipAction(clip);
  act.reset().fadeIn(0.18).play();
  root.userData.clipName = name;
}

export function animatePrisoner(root, dt, ctx) {
  if (!root) return;
  root.userData.t = (root.userData.t || 0) + dt;
  const t = root.userData.t;
  const mode = (ctx && ctx.mode) || root.userData.mode || 'cower';
  if (root.userData.mixer) root.userData.mixer.update(dt);

  const walking = mode === 'pace' || mode === 'follow' || mode === 'escape';
  playClip(root, walking ? 'Walk' : 'Idle_Neutral');

  const armL = root.userData.armL, armR = root.userData.armR;
  if (armL) armL.rotation.x = 0;
  if (armR) armR.rotation.x = 0;

  if (mode === 'cower') {
    root.rotation.x = 0.12;
    if (armL) armL.rotation.x = -1.05;
    if (armR) armR.rotation.x = -1.05;
    root.position.y = Math.sin(t * 6) * 0.004;
  } else if (mode === 'bang') {
    root.rotation.x = 0;
    const hit = Math.max(0, Math.sin(t * 5.2));
    if (armL) armL.rotation.x = -1.25 - hit * 0.4;
    if (armR) armR.rotation.x = -1.25 - hit * 0.4;
  } else if (mode === 'pace') {
    root.rotation.x = 0;
    const span = 0.22, u = (Math.sin(t * 0.7) + 1) * 0.5;
    const dir = Math.cos(t * 0.7) >= 0 ? 1 : -1;
    if (ctx && ctx.homeZ != null) root.position.z = ctx.homeZ + (u - 0.5) * span * 2;
    root.rotation.y = dir > 0 ? 0 : Math.PI;
  } else {
    root.rotation.x = 0;
  }
}
