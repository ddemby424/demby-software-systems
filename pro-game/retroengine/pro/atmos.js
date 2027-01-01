/* atmos.js — Pro 2.1 atmosphere layer (Pro's page only; the DMB Tech 1 engine and the editor are untouched).
   1. Server-room alarm: step into a server room and a red beacon on the ceiling spins, its beam sweeping the walls,
      a quiet two-tone siren runs and the facility PA says "Warning. Intruder detected in the server room."
      Guards nearby are alerted. Clear the room (no living enemies close by) and the PA says "Server room secure.
      Alarm reset."; the beacon stops. Each server room trips once per chapter run.
   2. Searchlights: outdoor chapters get tall lamps over the walls whose beams sweep the ground. Each beam is a soft
      light cone plus a bright pool on the floor (cheap: no extra light); the two lamps nearest you also cast real light.
   Phone budget: at most 3 extra lights per chapter (1 alarm spot + 2 searchlight spots), none on the Low quality
   setting, all created when the chapter starts (so no shader rebuild mid-fight). Settings live in campaign.json
   (each chapter's "atmos": { "alarm": true, "searchlights": 3 }). */
import * as THREE from 'three';

const PA = { intruder: 'assets/vo/pa_intruder.mp3', clear: 'assets/vo/pa_clear.mp3' };   // Piper TTS, voice "kristin" (public-domain LibriVox data); see CREDITS
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

// Shared look for every light shaft: additive, fades along its length and toward the silhouette edge.
function shaftMat(color, opacity) {
  return new THREE.ShaderMaterial({
    uniforms: { color: { value: new THREE.Color(color) }, opacity: { value: opacity } },
    vertexShader: 'varying float vL; varying vec3 vN, vV; void main() { vL = -position.y; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }',
    fragmentShader: 'uniform vec3 color; uniform float opacity; varying float vL; varying vec3 vN, vV; void main() { float edge = pow(abs(dot(normalize(vN), normalize(vV))), 1.6); float along = (1.0 - smoothstep(0.15, 1.0, vL)) * smoothstep(0.0, 0.06, vL); gl_FragColor = vec4(color * opacity * edge * along, 1.0); }',
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide
  });
}
function poolMat(color, opacity) {                                // a round, soft bright spot on the floor
  return new THREE.ShaderMaterial({
    uniforms: { color: { value: new THREE.Color(color) }, opacity: { value: opacity } },
    vertexShader: 'varying vec2 vU; void main() { vU = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform vec3 color; uniform float opacity; varying vec2 vU; void main() { float r = length(vU); float k = (1.0 - smoothstep(0.35, 1.0, r)); gl_FragColor = vec4(color * opacity * k, 1.0); }',
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending
  });
}
let CONE = null, DISC = null;
function coneGeo() { if (!CONE) { CONE = new THREE.ConeGeometry(1, 1, 22, 1, true); CONE.translate(0, -0.5, 0); } return CONE; }   // apex at 0, base at y = -1
function discGeo() { if (!DISC) { DISC = new THREE.PlaneGeometry(2, 2); DISC.rotateX(-Math.PI / 2); } return DISC; }
const DOWN = new THREE.Vector3(0, -1, 0), V = new THREE.Vector3(), Q = new THREE.Quaternion();
function aimCone(mesh, from, to, angle) {                        // stretch the unit cone from the lamp to where it lands
  V.subVectors(to, from); const len = Math.max(0.1, V.length()); V.divideScalar(len);
  Q.setFromUnitVectors(DOWN, V); mesh.quaternion.copy(Q); mesh.position.copy(from);
  const r = Math.tan(angle) * len; mesh.scale.set(r, len, r); return r;
}

/* ---------- map reading: where the server rooms and the open-sky ground are ---------- */
function serverZones(L) {
  const W = L.w, H = L.h, open = k => !L.wall[k];               // a door (wall + kind) closes a room off
  const seeds = [];
  for (let k = 0; k < W * H; k++) if (L.wall[k] === 'server' && !L.kind[k]) {
    const x = k % W, y = (k / W) | 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + dx, ny = y + dy; if (nx >= 0 && ny >= 0 && nx < W && ny < H && open(ny * W + nx)) seeds.push([nx, ny]); }
  }
  L.ents.forEach(e => { if (e.t === 'prop' && /server/.test(e.s || '')) seeds.push([Math.floor(e.x), Math.floor(e.y)]); });
  const clusters = [];                                          // racks within 6 cells of each other are one room
  seeds.forEach(s => { const c = clusters.find(c => c.some(p => Math.abs(p[0] - s[0]) + Math.abs(p[1] - s[1]) <= 6)); if (c) c.push(s); else clusters.push([s]); });
  return clusters.map(c => {
    const seen = new Map(), q = [];                               // flood the room from its racks, at most 7 steps out
    c.forEach(([x, y]) => { const k = y * W + x; if (open(k) && !seen.has(k)) { seen.set(k, 0); q.push(k); } });
    while (q.length) { const k = q.shift(), d = seen.get(k); if (d >= 7) continue; const x = k % W, y = (k / W) | 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + dx, ny = y + dy, nk = ny * W + nx; if (nx < 0 || ny < 0 || nx >= W || ny >= H || seen.has(nk) || !open(nk)) continue; seen.set(nk, d + 1); q.push(nk); } }
    let sx = 0, sy = 0; c.forEach(p => { sx += p[0] + 0.5; sy += p[1] + 0.5; });
    let cx = sx / c.length, cy = sy / c.length, best = null, bd = 1e9;   // the beacon hangs over the open cell nearest the racks' middle
    seen.forEach((d, k) => { const x = k % W + 0.5, y = ((k / W) | 0) + 0.5, dd = (x - cx) ** 2 + (y - cy) ** 2; if (dd < bd) { bd = dd; best = [x, y]; } });
    return best ? { cells: new Set(seen.keys()), x: best[0], y: best[1], tripped: false } : null;
  }).filter(z => z && z.cells.size >= 4);
}
function towerSpots(L, n) {
  const W = L.w, H = L.h, P = L.props || {};
  const sky = k => !L.wall[k] && (L.ceil[k] || P.ceilTex) === 'sky';
  const cand = [];
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { const k = y * W + x; if (!sky(k)) continue;
    const nearWall = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => L.wall[(y + dy) * W + x + dx]);
    if (!nearWall) continue;
    let area = 0, ax = 0, ay = 0;                                 // how much open sky the lamp can sweep around it
    for (let v = -6; v <= 6; v++) for (let u = -6; u <= 6; u++) { const xx = x + u, yy = y + v; if (xx < 0 || yy < 0 || xx >= W || yy >= H || u * u + v * v > 36) continue; if (sky(yy * W + xx)) { area++; ax += xx + 0.5; ay += yy + 0.5; } }
    if (area > 40) cand.push({ x: x + 0.5, y: y + 0.5, area, ax: ax / area, ay: ay / area }); }
  if (!cand.length) return [];
  cand.sort((a, b) => b.area - a.area);
  const out = [cand[0]];                                        // spread them out: each next lamp is the one farthest from the rest
  while (out.length < n) { let best = null, bd = 0;
    for (const c of cand) { const d = Math.min(...out.map(o => Math.hypot(o.x - c.x, o.y - c.y))) * Math.sqrt(c.area); if (d > bd) { bd = d; best = c; } }
    if (!best || Math.min(...out.map(o => Math.hypot(o.x - best.x, o.y - best.y))) < 8) break; out.push(best); }
  return out;
}

export function installAtmos(RT) {
  let cur = null, lastTick = 0, audio = null;
  const vol = () => clamp((RT.S.volume != null ? RT.S.volume : 0.8) * (RT.S.sfx != null ? RT.S.sfx : 0.9), 0, 1);
  const voice = {};
  function say(id) { try { const a = voice[id] || (voice[id] = new Audio(new URL(PA[id], import.meta.url).href)); a.currentTime = 0; a.volume = vol(); const p = a.play(); if (p && p.catch) p.catch(() => {}); (window.PRO_ATMOS_LOG = window.PRO_ATMOS_LOG || []).push(id); } catch (e) {} }
  // A soft two-tone siren (Web Audio, made on the spot; silent unless an alarm is on).
  function siren() {
    if (audio) return audio;
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null;
    try { const ctx = new AC(), g = ctx.createGain(), o = ctx.createOscillator(), lfo = ctx.createOscillator(), lg = ctx.createGain(), f = ctx.createBiquadFilter();
      o.type = 'triangle'; o.frequency.value = 740; lfo.type = 'square'; lfo.frequency.value = 1.1; lg.gain.value = 150; lfo.connect(lg); lg.connect(o.frequency);
      f.type = 'lowpass'; f.frequency.value = 1800; o.connect(f); f.connect(g); g.gain.value = 0; g.connect(ctx.destination); o.start(); lfo.start();
      audio = { ctx, g }; } catch (e) { audio = null; }
    return audio;
  }
  function sirenGain(k) { const a = audio; if (!a) return; try { a.g.gain.setTargetAtTime(k, a.ctx.currentTime, 0.12); } catch (e) {} }
  setInterval(() => { if (audio && performance.now() - lastTick > 400) sirenGain(0); }, 300);   // paused, quit or chapter over: silence

  function build(g, cfg) {
    const L = g.L, scene = g.scene, wh = (L.props && L.props.wallH) || 1.6, low = RT.S.quality === 'low';
    const st = { scene, zones: [], lamps: [], spots: [], alarm: null, t: 0, assignT: 0 };
    if (cfg.alarm) {
      st.zones = serverZones(L);
      if (st.zones.length) {                                     // one beacon, moved to whichever room trips
        const grp = new THREE.Group(); grp.visible = false; scene.add(grp);
        const dome = new THREE.Mesh(new THREE.SphereGeometry(0.06, 12, 8), new THREE.MeshBasicMaterial({ color: 0xc81008 })); grp.add(dome);
        const spin = new THREE.Group(); grp.add(spin);
        const beamMat = shaftMat(0xff2412, 0.55);
        for (const s of [1, -1]) { const b = new THREE.Mesh(coneGeo(), beamMat); b.quaternion.setFromUnitVectors(DOWN, new THREE.Vector3(s, -0.18, 0).normalize()); b.scale.set(0.9, 3.4, 0.9); spin.add(b); }
        let spot = null;
        if (!low) { spot = new THREE.SpotLight(0xff2a1a, 0, 11, 0.62, 0.45, 1.2); scene.add(spot); scene.add(spot.target); }
        st.alarm = { grp, spin, spot, beamMat, zone: null, on: false, t: 0, hadFoes: false, wh };
      }
    }
    const n = cfg.searchlights | 0;
    if (n > 0) {
      const spots = towerSpots(L, n), coneM = shaftMat(0xfff1d6, 0.34), poolM = poolMat(0xfff4e0, 0.55);
      const housingM = new THREE.MeshStandardMaterial({ color: 0x2a2f36, metalness: 0.7, roughness: 0.4 }), lensM = new THREE.MeshBasicMaterial({ color: 0xfff6e6 });
      spots.forEach((s, i) => {
        const h = wh + 0.7, fh = (L.fh && L.fh[Math.floor(s.y) * L.w + Math.floor(s.x)]) || 0, from = new THREE.Vector3(s.x, fh + h, s.y);
        const head = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 0.22, 12), housingM); head.position.copy(from); scene.add(head);
        const lens = new THREE.Mesh(new THREE.CircleGeometry(0.11, 12), lensM); head.add(lens); lens.position.y = -0.112; lens.rotation.x = Math.PI / 2;
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.05, h, 6), housingM); pole.position.set(s.x, fh + h / 2, s.y); scene.add(pole);
        const cone = new THREE.Mesh(coneGeo(), coneM); cone.frustumCulled = false; scene.add(cone);
        const pool = new THREE.Mesh(discGeo(), poolM); scene.add(pool);
        const ang = Math.atan2(s.ay - s.y, s.ax - s.x);
        st.lamps.push({ s, from, head, cone, pool, fh, ph: i * 2.1, ang, cx: s.ax, cy: s.ay, to: new THREE.Vector3() });
      });
      if (!low) for (let i = 0; i < Math.min(2, st.lamps.length); i++) { const sp = new THREE.SpotLight(0xfff0d8, 0, 14, 0.3, 0.55, 1); scene.add(sp); scene.add(sp.target); st.spots.push(sp); }
    }
    window.PRO_ATMOS = { zones: st.zones.map(z => ({ x: z.x, y: z.y, cells: z.cells.size })), lamps: st.lamps.map(l => ({ x: l.s.x, y: l.s.y })), lights: (st.alarm && st.alarm.spot ? 1 : 0) + st.spots.length };   // test hook
    return st;
  }

  function trip(st, z, g) {
    const A = st.alarm; if (!A || A.on) return;
    z.tripped = true; A.zone = z; A.on = true; A.t = 0;
    A.grp.position.set(z.x, A.wh - 0.08, z.y); A.grp.visible = true;
    if (A.spot) A.spot.position.set(z.x, A.wh - 0.12, z.y);
    const foes = g.enemies.filter(e => e.state !== 'dead' && e.hp > 0 && !e.def.boss && Math.hypot(e.x - z.x, e.y - z.y) < 10);
    A.hadFoes = foes.length > 0;
    if (g.combat !== false) foes.forEach(e => { if (e.state === 'idle') { e.state = 'chase'; e.cd = Math.max(e.cd || 0, 0.8); } });   // the alarm wakes the guards
    say('intruder'); const s = siren(); if (s && s.ctx.state === 'suspended') s.ctx.resume().catch(() => {});
    window.PRO_ALARM = { on: true, x: z.x, y: z.y, foes: foes.length };
  }
  function stopAlarm(st, cleared) {
    const A = st && st.alarm; if (!A || !A.on) return;
    A.on = false; A.grp.visible = false; if (A.spot) A.spot.intensity = 0; sirenGain(0);
    if (cleared && A.hadFoes) say('clear');
    window.PRO_ALARM = { on: false, cleared: !!cleared };
    st.zones.forEach(z => { if (!z.tripped && Math.hypot(z.x - A.zone.x, z.y - A.zone.y) < 30) z.tripped = true; });   // one alarm per server wing (the Lab's racks span several rooms)
  }

  function tick(handle, cfgOf, dt) { try { tickIn(handle, cfgOf, dt); } catch (e) { window.PRO_ATMOS_ERR = String(e && e.stack || e); } }   // never let the layer break the game
  function tickIn(handle, cfgOf, dt) {
    const g = handle && handle.game; if (!g || !g.scene) return;
    lastTick = performance.now();
    if (!cur || cur.scene !== g.scene) { if (cur) stopAlarm(cur, false); cur = build(g, cfgOf(g.index) || {}); }
    const st = cur; st.t += dt; window.PRO_ATMOS_T = st.t;
    if (st.alarm) {
      const A = st.alarm, pk = Math.floor(g.py) * g.L.w + Math.floor(g.px);
      if (!A.on) { const z = st.zones.find(z => !z.tripped && z.cells.has(pk)); if (z) trip(st, z, g); }
      if (A.on) {
        A.t += dt; A.spin.rotation.y += dt * 4.2;               // about 40 turns a minute, like a real beacon
        const a = A.spin.rotation.y;
        if (A.spot) { A.spot.intensity = 7; A.spot.target.position.set(A.zone.x + Math.cos(-a) * 4, A.wh * 0.35, A.zone.y + Math.sin(-a) * 4); }
        A.beamMat.uniforms.opacity.value = 0.42 + 0.12 * Math.sin(st.t * 9);
        sirenGain(0.045 * vol());
        const left = g.enemies.some(e => e.state !== 'dead' && e.hp > 0 && !e.def.boss && Math.hypot(e.x - A.zone.x, e.y - A.zone.y) < 10);
        if ((A.t > 5 && !left && A.hadFoes) || (A.t > 12 && !A.hadFoes) || A.t > 45) stopAlarm(st, !left);
      }
    }
    if (st.lamps.length) {
      st.lamps.forEach(l => {                                    // slow figure-eight sweep over the ground in front of each lamp
        const t = st.t * 0.32 + l.ph, ca = Math.cos(l.ang), sa = Math.sin(l.ang);
        const u = Math.sin(t) * 3.6, v = Math.sin(t * 1.7) * 1.4;
        l.to.set(l.cx + ca * v - sa * u, l.fh, l.cy + sa * v + ca * u);
        const r = aimCone(l.cone, l.from, l.to, 0.17);
        l.pool.position.set(l.to.x, l.fh + 0.025, l.to.z); l.pool.scale.set(r * 1.15, 1, r * 1.15);
        l.head.lookAt(l.to); l.head.rotateX(Math.PI / 2);
      });
      st.assignT -= dt;
      if (st.spots.length && st.assignT <= 0) { st.assignT = 0.5; st.near = st.lamps.slice().sort((a, b) => Math.hypot(a.s.x - g.px, a.s.y - g.py) - Math.hypot(b.s.x - g.px, b.s.y - g.py)).slice(0, st.spots.length); }
      (st.spots || []).forEach((sp, i) => { const l = st.near && st.near[i]; if (!l) { sp.intensity = 0; return; } sp.position.copy(l.from); sp.target.position.copy(l.to); sp.distance = l.from.distanceTo(l.to) * 1.7; sp.intensity = 9; });
    }
  }
  return { tick, stop: () => { if (cur) stopAlarm(cur, false); sirenGain(0); } };
}
