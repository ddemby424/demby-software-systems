// ion.js — Pro 3.0.0-rc2 Ion Wave Burst and Emergency Ion Wave Shield.
// Numbers live in campaign.json "ionWave" so they stay easy to tune.
// Meters are per player, reset at every chapter start, and are never written to the save.
// Deathmatch leaves both powers off (campaign.json ionWave.deathmatch false).
// Co-op keeps them on and sends a small FX packet so teammates see the burst and the shield.

export function installIon(RT) {                               // RT is the DMB Tech 1 runtime (THREE, nothing else required)
  const THREE = RT.THREE;                                      // same Three.js r128 the engine already loaded
  let H = null;                                                // current play handle
  let cfg = null;                                              // ionWave block from campaign.json
  let root = null;                                             // engine root that owns the HUD
  let ui = null;                                               // meter and button nodes
  let sendFx = null;                                           // co-op sender, set by pro.js
  let versus = false;                                          // true in deathmatch: powers stay off
  let audio = null;                                            // lazy AudioContext for the whoosh and the hum
  const st = {                                                 // live meter state for this chapter only
    burst: 0,                                                  // 0..1 Ion Wave Burst charge
    shield: 0,                                                 // 0..1 Emergency Ion Wave Shield charge
    burstT: 0,                                                 // seconds of burst remaining
    shieldHp: 0,                                               // current ion shield points
    shieldAge: 0,                                              // seconds since the shield was last used or raised
    padBurst: false,                                           // gamepad burst button was down last frame
    padShield: false                                           // gamepad shield button was down last frame
  };

  function num(k, d) { return cfg && cfg[k] != null ? +cfg[k] : d; }   // read a tunable, else the documented default

  function ac() {                                              // create the audio context on the first activation
    if (!audio) audio = new (window.AudioContext || window.webkitAudioContext)();
    if (audio.state === 'suspended') audio.resume();           // browsers start audio suspended until a gesture
    return audio;
  }

  function tone(freq, dur, type, gain, slide) {                // one cheap oscillator, no audio files
    try {
      const a = ac(), o = a.createOscillator(), g = a.createGain();
      o.type = type || 'sine';                                 // sine for the hum, saw for the whoosh body
      o.frequency.setValueAtTime(freq, a.currentTime);         // start pitch
      if (slide) o.frequency.exponentialRampToValueAtTime(slide, a.currentTime + dur); // drop or rise
      g.gain.setValueAtTime(gain || 0.08, a.currentTime);      // quiet enough to sit under the gun
      g.gain.exponentialRampToValueAtTime(0.001, a.currentTime + dur); // fade out
      o.connect(g); g.connect(a.destination);                  // straight to the speakers
      o.start(); o.stop(a.currentTime + dur);                  // self-stopping
    } catch (e) {}                                             // audio is optional; the powers still work
  }

  function build(host) {                                       // HUD meters, countdown, edge glow, touch buttons
    const el = document.createElement('div');                  // overlay sibling of the juice HUD
    el.className = 'ion';                                      // styled in pro.css
    el.innerHTML =                                             // compact cyan / violet meters
      '<div class="ion-meters">' +
        '<div class="ion-m burst"><small>ION WAVE</small><i><b></b></i><em></em></div>' +
        '<div class="ion-m shield"><small>ION SHIELD</small><i><b></b></i><em></em></div>' +
      '</div>' +
      '<div class="ion-count" hidden></div>' +                 // 10 s burst countdown
      '<div class="ion-edge"></div>' +                         // screen-edge glow while the burst is up
      '<div class="ion-hex"></div>' +                          // hex bubble flash for the shield
      '<div class="ion-shieldbar" hidden><i></i></div>' +      // shield layer drawn over the health bar
      '<button type="button" class="ion-btn burst" aria-label="Ion Wave Burst">WAVE</button>' +
      '<button type="button" class="ion-btn shield" aria-label="Emergency Ion Wave Shield">SHIELD</button>';
    host.appendChild(el);                                      // inside the game root so pause covers it
    const q = s => el.querySelector(s);                        // tiny selector
    q('.ion-btn.burst').addEventListener('pointerdown', ev => { ev.preventDefault(); ev.stopPropagation(); activateBurst(); }); // touch burst
    q('.ion-btn.shield').addEventListener('pointerdown', ev => { ev.preventDefault(); ev.stopPropagation(); activateShield(); }); // touch shield
    return {                                                   // cached nodes
      el, burstFill: q('.ion-m.burst b'), shieldFill: q('.ion-m.shield b'),
      burstLab: q('.ion-m.burst em'), shieldLab: q('.ion-m.shield em'),
      burstBox: q('.ion-m.burst'), shieldBox: q('.ion-m.shield'),
      count: q('.ion-count'), edge: q('.ion-edge'), hex: q('.ion-hex'),
      bar: q('.ion-shieldbar'), barI: q('.ion-shieldbar i')
    };
  }

  function resetMeters() {                                     // chapter start: empty meters, no leftover burst or shield
    st.burst = 0; st.shield = 0; st.burstT = 0; st.shieldHp = 0; st.shieldAge = 0;
    const G = H && H.game;                                     // engine state, if a run is live
    if (G) { G.ionDmg = 1; G.ionRad = 1; G.ionSplash = 0; G.ionSplashDmg = 0; G.ionShield = 0; G.ionBurstT = 0; }
  }

  function aura(on) {                                          // crackling cyan-violet rings on the FPS cannon
    const wm = H && H.weaponMeshes && H.weaponMeshes[1];       // Pro's one view model
    if (!wm) return;                                           // gun not ready yet
    if (!wm.userData.ionAura) {                                // build the aura once
      const g = new THREE.Group();                             // holds the crackle rings
      const mat = new THREE.MeshBasicMaterial({ color: 0x7af0ff, transparent: true, opacity: 0.0, depthWrite: false });
      for (let i = 0; i < 3; i++) {                            // three rings along the barrel
        const r = new THREE.Mesh(new THREE.TorusGeometry(0.045 + i * 0.012, 0.004, 6, 18), mat.clone());
        r.position.z = -0.08 - i * 0.07;                       // toward the muzzle
        r.userData.violet = i === 1;                           // middle ring reads violet
        g.add(r);
      }
      wm.add(g);                                               // rides the view model
      wm.userData.ionAura = g;                                 // remember it
    }
    const g = wm.userData.ionAura;                             // the ring group
    g.visible = !!on;                                          // hidden when the burst ends
    if (!on) return;                                           // nothing to animate
    const t = (H.game && H.game.time) || 0;                    // game clock
    g.children.forEach((r, i) => {                             // crackle each ring
      r.material.opacity = 0.35 + 0.45 * Math.abs(Math.sin(t * 14 + i)); // flicker
      r.material.color.set(r.userData.violet ? 0x9a6cff : 0x4fe8ff); // cyan / violet
      r.rotation.z = t * (2 + i);                              // slow spin
    });
  }

  function activateBurst() {                                   // spend a full burst meter
    if (versus || !H || H.state !== 'playing') return false;   // off in deathmatch, menus, and death
    if (st.burst < 1 || st.burstT > 0) return false;           // must be full, and not already bursting
    const G = H.game; if (!G) return false;                    // no run
    st.burst = 0;                                              // meter resets on activation
    st.burstT = num('burstDuration', 10);                      // 10 s, from campaign.json
    G.ionBurstT = st.burstT;                                   // engine can read the timer
    G.ionDmg = num('burstDamageMul', 2);                       // +100% damage
    G.ionRad = num('burstRadiusMul', 4);                       // +300% radius
    G.ionSplash = num('burstSplashRad', 0.55);                 // Pulse and .50 cal gain a small splash
    G.ionSplashDmg = num('burstSplashDmg', 8);                 // splash damage before the 2x multiplier
    tone(70, 0.55, 'sawtooth', 0.12, 36);                      // bass whoosh
    tone(180, 0.35, 'sine', 0.05, 90);                         // higher crackle on top
    if (ui) { ui.edge.classList.add('on'); ui.count.hidden = false; } // glow and countdown
    aura(true);                                                // cannon aura
    if (H.sparks) H.sparks(G.px, G.py, (G.pz || 0) + 0.4, 28, 0x7af0ff); // shock sparks at the player
    if (sendFx) sendFx({ t: 'ionb', x: G.px, y: G.py, z: G.pz || 0 }); // teammates see the burst
    return true;
  }

  function endBurst() {                                        // timer ran out
    st.burstT = 0;                                             // countdown done
    const G = H && H.game;                                     // engine state
    if (G) { G.ionDmg = 1; G.ionRad = 1; G.ionSplash = 0; G.ionSplashDmg = 0; G.ionBurstT = 0; } // back to normal cannon
    if (ui) { ui.edge.classList.remove('on'); ui.count.hidden = true; } // hide glow and countdown
    aura(false);                                               // drop the aura
  }

  function activateShield() {                                  // spend a full shield meter
    if (versus || !H || H.state !== 'playing') return false;   // off in deathmatch
    if (st.shield < 1) return false;                           // must be full
    const G = H.game; if (!G) return false;                    // no run
    const max = num('maxHealth', 100);                         // Pro's max health
    st.shield = 0;                                             // meter resets
    G.hp = Math.min(max, (G.hp || 0) + max * num('shieldHealFrac', 0.15)); // restore 15% max health
    st.shieldHp = max * num('shieldFrac', 0.15);                // 15% of max as a shield layer
    st.shieldAge = 0;                                          // unused timer starts now
    G.ionShield = st.shieldHp;                                 // engine absorbs with this
    G.ionShieldHit = G.time;                                   // treat activation as the last use
    tone(220, 0.7, 'sine', 0.07, 330);                         // shield hum
    tone(440, 0.4, 'triangle', 0.04, 520);                     // brighter overtone
    if (ui) { ui.hex.classList.remove('flash'); void ui.hex.offsetWidth; ui.hex.classList.add('flash'); } // hex bubble flash
    if (sendFx) sendFx({ t: 'ions', x: G.px, y: G.py, z: G.pz || 0 }); // teammates see the shield
    return true;
  }

  function onKey(ev) {                                         // desktop keys
    if (ev.repeat || !H || H.state !== 'playing') return;      // ignore repeats and menus
    if (ev.target && /INPUT|TEXTAREA/.test(ev.target.tagName)) return; // don't steal chat typing
    if (ev.code === (cfg && cfg.burstKey || 'KeyQ')) activateBurst(); // Q: Ion Wave Burst
    if (ev.code === (cfg && cfg.shieldKey || 'KeyC')) activateShield(); // C: shield. E is USE, F is the flashlight
  }

  function pollPad() {                                         // gamepad, only if the browser exposes one
    const pads = navigator.getGamepads ? navigator.getGamepads() : []; // no library
    const p = pads && pads[0];                                 // first pad
    if (!p) return;                                            // nothing connected
    const bB = !!(p.buttons[num('burstPad', 3)] && p.buttons[num('burstPad', 3)].pressed); // default Y / button 3
    const bS = !!(p.buttons[num('shieldPad', 2)] && p.buttons[num('shieldPad', 2)].pressed); // default X / button 2
    if (bB && !st.padBurst) activateBurst();                   // rising edge only
    if (bS && !st.padShield) activateShield();                 // rising edge only
    st.padBurst = bB; st.padShield = bS;                       // remember for the next frame
  }

  function paint() {                                           // HUD meters, READY pulse, shield bar, countdown
    if (!ui) return;                                           // not built
    ui.el.hidden = !!versus;                                   // deathmatch hides the whole overlay
    if (versus) return;                                        // nothing else to draw
    ui.burstFill.style.width = Math.round(st.burst * 100) + '%'; // burst fill
    ui.shieldFill.style.width = Math.round(st.shield * 100) + '%'; // shield fill
    const bReady = st.burst >= 1 && st.burstT <= 0;            // full and idle
    const sReady = st.shield >= 1;                             // full
    ui.burstBox.classList.toggle('ready', bReady);             // glow + READY pulse
    ui.shieldBox.classList.toggle('ready', sReady);            // glow + READY pulse
    ui.burstLab.textContent = st.burstT > 0 ? '' : (bReady ? 'READY' : Math.round(st.burst * 100) + '%');
    ui.shieldLab.textContent = sReady ? 'READY' : Math.round(st.shield * 100) + '%';
    ui.count.hidden = !(st.burstT > 0);                        // countdown only while bursting
    ui.count.textContent = st.burstT > 0 ? ('ION WAVE ' + st.burstT.toFixed(1)) : ''; // 10 s clock
    const maxS = num('maxHealth', 100) * num('shieldFrac', 0.15); // full shield layer
    ui.bar.hidden = !(st.shieldHp > 0);                        // bar only while the layer remains
    ui.barI.style.width = Math.max(0, Math.min(100, (st.shieldHp / maxS) * 100)) + '%'; // remaining layer
  }

  function tick(dt) {                                          // called from the campaign tick
    if (!H || !H.game) return;                                 // no run
    const G = H.game;                                          // live state
    if (versus) { paint(); return; }                           // deathmatch: powers stay off
    if (H.state === 'playing' && st.burstT <= 0) {             // charge only while playing and not bursting
      st.burst = Math.min(1, st.burst + dt / Math.max(1, num('burstChargeSec', 90))); // full in 90 s
    }
    if (H.state === 'playing') {                               // shield charges during play even if a layer is up
      st.shield = Math.min(1, st.shield + dt / Math.max(1, num('shieldChargeSec', 60))); // full in 60 s
    }
    if (st.burstT > 0) {                                       // burst countdown
      st.burstT -= dt;                                         // spend time
      G.ionBurstT = Math.max(0, st.burstT);                    // keep the engine timer in sync
      aura(true);                                              // keep the crackle alive
      if (st.burstT <= 0) endBurst();                          // 10 s are up, meter already reset
    }
    st.shieldHp = G.ionShield || 0;                            // engine may have soaked damage
    if (st.shieldHp > 0) {                                     // layer is up
      if (G.ionShieldHit != null && G.time - G.ionShieldHit < 0.05) st.shieldAge = 0; // a fresh hit counts as use
      else st.shieldAge += dt;                                 // otherwise the unused timer runs
      if (st.shieldAge > num('shieldHoldSec', 15)) {           // unused for 15 s: decay
        const drain = (num('maxHealth', 100) * num('shieldFrac', 0.15)) / Math.max(0.2, num('shieldDecaySec', 2.5));
        st.shieldHp = Math.max(0, st.shieldHp - drain * dt);   // drain over shieldDecaySec
        G.ionShield = st.shieldHp;                             // engine sees the smaller layer
      }
    }
    pollPad();                                                 // gamepad edges
    paint();                                                   // HUD
  }

  function onHit(arg) {                                        // kills and boss hits feed the burst meter
    if (versus || !arg || st.burstT > 0) return;               // no charge during the burst itself
    if (arg.kill) st.burst = Math.min(1, st.burst + num('burstKillBonus', 0.02)); // +2% per kill
    else if (arg.boss) st.burst = Math.min(1, st.burst + num('burstBossHitBonus', 0.04)); // boss hits add a bit more
  }

  function bind(handle, host, options) {                       // start of a chapter, single player or multiplayer
    H = handle;                                                // this run
    root = host;                                               // HUD parent
    versus = !!(options && options.versus);                    // deathmatch flag
    cfg = (options && options.cfg) || cfg;                     // tunables
    if (root && (!ui || !ui.el.isConnected || ui.el.parentNode !== root)) ui = build(root); // rebuild if the chapter made a new game root
    resetMeters();                                             // never carry meters across chapters
    paint();                                                   // show empty meters
  }

  function remote(fx) {                                        // teammate activated a power: FX only, no local meter change
    if (!H || !fx) return;                                     // nothing to show
    if (fx.t === 'ionb' && H.sparks) H.sparks(fx.x, fx.y, (fx.z || 0) + 0.5, 22, 0x9a6cff); // violet burst sparks
    if (fx.t === 'ions' && H.sparks) H.sparks(fx.x, fx.y, (fx.z || 0) + 0.6, 16, 0x4fe8ff); // cyan shield sparks
  }

  window.addEventListener('keydown', onKey);                   // Q and C
  window.PRO_ION = {                                           // co-op receiver and screenshot hook
    remote,                                                    // teammate FX
    debugFill(b, s) { st.burst = b; st.shield = s; paint(); }, // QA only: show meters mid-charge
    activateBurst, activateShield,                             // QA only: fire the powers without waiting 90 s
    state: () => ({ burst: st.burst, shield: st.shield, burstT: st.burstT, shieldHp: st.shieldHp })
  };

  return { bind, tick, onHit, setSend(fn) { sendFx = fn; }, reset: resetMeters }; // campaign API
}
