/* prisoner.js — Pro 3.0 medical prisoners (procedural, low-poly, readable).
   Darcy did not like the 2.4 cylinder figures. These stay low-detail on purpose:
   hospital gowns and surgical masks hide faces, so we do not need eyes, teeth or hair cards.
   Each prisoner is a small rig of boxes and capsules with proper human proportions
   (head, neck, chest, pelvis, upper/lower arms, hands, thighs, calves, feet).
   Colour, height and idle (cower / pace / bang on the glass) vary per subject.
   Freed prisoners either follow the player or walk toward the exit.
   No third-party mesh is required; a missing GLB cannot break a chapter. */
import * as THREE from 'three';

// Shared geometry so eight prisoners do not allocate eight copies of every limb.
const GEO = {};
function geos() {
  if (GEO.head) return GEO;                                   // build once
  GEO.head = new THREE.SphereGeometry(0.11, 10, 8);            // skull, slightly taller than wide after scale
  GEO.neck = new THREE.CylinderGeometry(0.04, 0.045, 0.08, 8);
  GEO.chest = new THREE.BoxGeometry(0.30, 0.28, 0.16);         // ribcage under the gown
  GEO.pelvis = new THREE.BoxGeometry(0.26, 0.13, 0.15);
  GEO.gown = new THREE.CylinderGeometry(0.17, 0.23, 0.50, 10, 1, true); // open hospital gown skirt
  GEO.sleeve = new THREE.CylinderGeometry(0.045, 0.05, 0.16, 8);
  GEO.upper = new THREE.CylinderGeometry(0.038, 0.042, 0.22, 8);
  GEO.lower = new THREE.CylinderGeometry(0.032, 0.036, 0.2, 8);
  GEO.hand = new THREE.BoxGeometry(0.05, 0.07, 0.03);
  GEO.thigh = new THREE.CylinderGeometry(0.05, 0.055, 0.26, 8);
  GEO.calf = new THREE.CylinderGeometry(0.04, 0.045, 0.24, 8);
  GEO.foot = new THREE.BoxGeometry(0.07, 0.04, 0.14);
  GEO.mask = new THREE.BoxGeometry(0.17, 0.10, 0.07);         // surgical mask covering nose and mouth
  GEO.loop = new THREE.TorusGeometry(0.045, 0.006, 6, 10);     // ear loop
  GEO.cap = new THREE.SphereGeometry(0.108, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.45); // hair / cap
  GEO.band = new THREE.BoxGeometry(0.26, 0.03, 0.16);         // gown tie at the waist
  return GEO;
}

// Lambert-like Standard materials: readable in bright lab light without glowing.
function cloth(color) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.82, metalness: 0.02 });
}
function skinMat(color) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.7, metalness: 0.0 });
}

// Palettes: gown tints, skin tones, hair. Index comes from the cell id hash so co-op clients match.
export const GOWNS = ['#6f8f86', '#6a7f96', '#8a7560', '#7a6878', '#5f7a72', '#7a7058'];
export const SKINS = ['#c4a07a', '#8d5a3c', '#e0c0a0', '#6b4330', '#d2b090', '#a06a48'];
export const HAIRS = ['#1a1410', '#3a2a1c', '#6a5438', '#2a2420', '#8a7a60'];
export const IDLES = ['cower', 'pace', 'bang'];

function hashId(id) {
  let h = 2166136261;                                         // FNV-1a so the same cell always gets the same look
  const s = String(id || '');
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

export function variantOf(id, index) {
  const h = hashId(id) + (index | 0) * 17;
  return {
    gown: GOWNS[h % GOWNS.length],
    skin: SKINS[(h >>> 3) % SKINS.length],
    hair: HAIRS[(h >>> 6) % HAIRS.length],
    idle: IDLES[(h >>> 9) % IDLES.length],
    height: 0.92 + ((h >>> 12) % 9) * 0.018,                  // 0.92 .. 1.06, still shorter than Pro in armour
    bulk: 0.94 + ((h >>> 16) % 7) * 0.02,                     // slight width variation
    follow: ((h >>> 4) & 1) === 0                             // half follow, half walk for the exit
  };
}

// Build one prisoner. Root origin is at the feet so we can stand them on the cell floor.
export function makePrisoner(variant) {
  const v = variant || variantOf('x', 0);
  const g = geos();
  const gown = cloth(v.gown), skin = skinMat(v.skin), hair = cloth(v.hair);
  const maskM = cloth('#f2f6f8'), dark = cloth('#2a2826'), slip = cloth('#3a3834');
  const root = new THREE.Group();
  root.name = 'prisoner';

  // Hip pivot: walk cycle and cower both rotate here.
  const hips = new THREE.Group(); hips.position.y = 0.52; root.add(hips);

  const pelvis = new THREE.Mesh(g.pelvis, gown); pelvis.position.y = 0.02; hips.add(pelvis);
  const gownMesh = new THREE.Mesh(g.gown, gown); gownMesh.position.y = -0.18; hips.add(gownMesh);
  const band = new THREE.Mesh(g.band, cloth('#9aa8a0')); band.position.y = 0.08; hips.add(band);

  const chest = new THREE.Group(); chest.position.y = 0.2; hips.add(chest);
  const chestMesh = new THREE.Mesh(g.chest, gown); chest.add(chestMesh);
  const sleeveL = new THREE.Mesh(g.sleeve, gown); sleeveL.position.set(-0.16, 0.04, 0); chest.add(sleeveL);
  const sleeveR = new THREE.Mesh(g.sleeve, gown); sleeveR.position.set(0.16, 0.04, 0); chest.add(sleeveR);

  const neck = new THREE.Mesh(g.neck, skin); neck.position.y = 0.18; chest.add(neck);
  const headG = new THREE.Group(); headG.position.y = 0.28; chest.add(headG);
  const head = new THREE.Mesh(g.head, skin); head.scale.set(0.92, 1.08, 0.95); headG.add(head);
  const cap = new THREE.Mesh(g.cap, hair); cap.position.y = 0.02; headG.add(cap);
  const mask = new THREE.Mesh(g.mask, maskM); mask.position.set(0, -0.02, 0.08); headG.add(mask);
  const loopL = new THREE.Mesh(g.loop, maskM); loopL.position.set(-0.08, -0.01, 0.02); loopL.rotation.y = Math.PI / 2; headG.add(loopL);
  const loopR = new THREE.Mesh(g.loop, maskM); loopR.position.set(0.08, -0.01, 0.02); loopR.rotation.y = Math.PI / 2; headG.add(loopR);

  // Arms: shoulder -> elbow -> hand. Named so the animator can find them.
  function arm(side) {
    const sh = new THREE.Group(); sh.position.set(side * 0.18, 0.08, 0); chest.add(sh);
    const up = new THREE.Mesh(g.upper, skin); up.position.y = -0.11; sh.add(up);
    const el = new THREE.Group(); el.position.y = -0.22; sh.add(el);
    const lo = new THREE.Mesh(g.lower, skin); lo.position.y = -0.1; el.add(lo);
    const hd = new THREE.Mesh(g.hand, skin); hd.position.y = -0.22; el.add(hd);
    return { sh, el };
  }
  const armL = arm(-1), armR = arm(1);

  function leg(side) {
    const hp = new THREE.Group(); hp.position.set(side * 0.07, -0.04, 0); hips.add(hp);
    const th = new THREE.Mesh(g.thigh, slip); th.position.y = -0.13; hp.add(th);
    const kn = new THREE.Group(); kn.position.y = -0.26; hp.add(kn);
    const cf = new THREE.Mesh(g.calf, slip); cf.position.y = -0.12; kn.add(cf);
    const ft = new THREE.Mesh(g.foot, dark); ft.position.set(0, -0.26, 0.03); kn.add(ft);
    return { hp, kn };
  }
  const legL = leg(-1), legR = leg(1);

  root.scale.set(v.bulk, v.height, v.bulk);
  root.userData.rig = { hips, chest, headG, armL, armR, legL, legR };
  root.userData.variant = v;
  root.userData.t = Math.random() * 8;                        // desync idle so a row of cells is not a chorus line
  root.userData.mode = v.idle;                                // cower | pace | bang | follow | escape | locked
  return root;
}

// Pose helpers: reset then apply the current mode. dt is seconds.
export function animatePrisoner(root, dt, ctx) {
  if (!root || !root.userData.rig) return;
  const r = root.userData.rig, v = root.userData.variant || {};
  root.userData.t += dt;
  const t = root.userData.t;
  const mode = (ctx && ctx.mode) || root.userData.mode || v.idle || 'cower';

  // Rest pose first so leftover rotations never stack.
  r.hips.rotation.set(0, 0, 0); r.hips.position.y = 0.52;
  r.chest.rotation.set(0, 0, 0); r.headG.rotation.set(0, 0, 0);
  r.armL.sh.rotation.set(0, 0, 0.12); r.armR.sh.rotation.set(0, 0, -0.12);
  r.armL.el.rotation.set(0, 0, 0); r.armR.el.rotation.set(0, 0, 0);
  r.legL.hp.rotation.set(0, 0, 0); r.legR.hp.rotation.set(0, 0, 0);
  r.legL.kn.rotation.set(0, 0, 0); r.legR.kn.rotation.set(0, 0, 0);
  root.position.x = ctx && ctx.homeX != null ? ctx.homeX : root.position.x;
  root.position.z = ctx && ctx.homeZ != null ? ctx.homeZ : root.position.z;

  if (mode === 'cower') {
    // Crouch, arms up, small shiver. Reads as frightened even with a mask.
    r.hips.position.y = 0.4 + Math.sin(t * 7) * 0.006;
    r.chest.rotation.x = 0.28;
    r.headG.rotation.x = 0.18;
    r.armL.sh.rotation.x = -1.15; r.armR.sh.rotation.x = -1.15;
    r.armL.el.rotation.x = -0.7; r.armR.el.rotation.x = -0.7;
    r.legL.hp.rotation.x = -0.55; r.legR.hp.rotation.x = -0.55;
    r.legL.kn.rotation.x = 0.9; r.legR.kn.rotation.x = 0.9;
  } else if (mode === 'pace') {
    // Walk a short line inside the cell and turn at each end.
    const span = 0.22, u = (Math.sin(t * 0.7) + 1) * 0.5;
    const dir = Math.cos(t * 0.7) >= 0 ? 1 : -1;
    root.position.z = (ctx && ctx.homeZ != null ? ctx.homeZ : 0) + (u - 0.5) * span * 2;
    root.rotation.y = dir > 0 ? 0 : Math.PI;
    const swing = Math.sin(t * 6);
    r.legL.hp.rotation.x = swing * 0.45; r.legR.hp.rotation.x = -swing * 0.45;
    r.armL.sh.rotation.x = -swing * 0.35; r.armR.sh.rotation.x = swing * 0.35;
    r.hips.position.y = 0.52 + Math.abs(swing) * 0.012;
  } else if (mode === 'bang') {
    // Face the glass and hit it on a beat.
    root.rotation.y = 0;
    const hit = Math.max(0, Math.sin(t * 5.2));
    r.armL.sh.rotation.x = -1.3 - hit * 0.35; r.armR.sh.rotation.x = -1.3 - hit * 0.35;
    r.armL.el.rotation.x = -0.2; r.armR.el.rotation.x = -0.2;
    r.chest.rotation.x = 0.08 + hit * 0.1;
    r.hips.position.y = 0.52 + hit * 0.01;
  } else if (mode === 'follow' || mode === 'escape') {
    // Freed: walk cycle. rescue.js moves the world position; we only swing limbs.
    const swing = Math.sin(t * 7);
    r.legL.hp.rotation.x = swing * 0.5; r.legR.hp.rotation.x = -swing * 0.5;
    r.armL.sh.rotation.x = -swing * 0.4; r.armR.sh.rotation.x = swing * 0.4;
    r.hips.position.y = 0.52 + Math.abs(swing) * 0.015;
    r.chest.rotation.x = 0.04;
  } else if (mode === 'locked') {
    // Locked back in: stand still, small breath, facing the door.
    r.chest.rotation.x = Math.sin(t * 1.4) * 0.03;
    r.hips.position.y = 0.52 + Math.sin(t * 1.4) * 0.006;
  }
}
