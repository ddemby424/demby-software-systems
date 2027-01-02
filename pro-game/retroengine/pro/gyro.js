// gyro.js — Pro 3.0.0-rc2 Gyro Aim. Loaded only after the Options toggle is turned on.
// Every setup step and every sensor event is wrapped so a failure cannot break the game.
// Missing or NaN sensor data turns gyro off. Touch look keeps working either way.

const KEY = 'retroengine.pro.gyro.v1';                         // per-device settings, separate from campaign saves

export function readGyroSettings() {                           // safe to call without starting the sensors
  const d = { on: false, sens: 1, invertY: false, fireOnly: false }; // OFF by default on every device
  try {                                                        // storage can throw in private mode
    const s = JSON.parse(localStorage.getItem(KEY) || '{}');   // saved fields
    d.on = !!s.on;                                             // only an explicit true turns it on
    if (s.sens != null) d.sens = Math.max(0.2, Math.min(2.5, +s.sens || 1)); // clamp
    d.invertY = !!s.invertY;                                   // gyro pitch invert
    d.fireOnly = !!s.fireOnly;                                 // aim only while firing
  } catch (e) {}                                               // keep defaults
  return d;                                                    // copy for Options
}

export function writeGyroSettings(s) {                         // persist without touching sensors
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) {} // ignore quota / private mode
}

export function installGyro(hooks) {                           // called only when the player enables gyro
  const fail = (why) => {                                      // one exit path for every failure
    try { stop(); } catch (e) {}                               // drop listeners even if stop throws
    try { writeGyroSettings(Object.assign(readGyroSettings(), { on: false })); } catch (e) {} // remember OFF
    try { if (hooks && hooks.onFail) hooks.onFail(why || 'Gyro unavailable'); } catch (e) {} // note, never throw
  };

  let st = readGyroSettings();                                 // live settings
  let listening = false;                                       // motion listener attached
  let fireHeld = false;                                        // FIRE is down
  let yawS = 0, pitchS = 0;                                    // smoothed rates
  let rate = null;                                             // last good rotation rate
  let sawSample = false;                                       // at least one finite gyro sample
  let watch = 0;                                               // timer that notices a missing sensor

  function finiteRate(r) {                                     // sensor data must be real numbers
    return r && Number.isFinite(r.alpha) && Number.isFinite(r.beta) && Number.isFinite(r.gamma);
  }

  function onMotion(ev) {                                      // gyroscope event
    try {                                                      // a bad event must not reach the game loop
      const r = ev && ev.rotationRate;                         // degrees/sec
      if (!r) return;                                          // this event has no gyro field; wait for a later one
      if (!finiteRate(r)) { fail('Gyro unavailable'); return; } // NaN or missing axis: shut gyro off
      rate = { alpha: r.alpha, beta: r.beta, gamma: r.gamma }; // keep a finite sample
      sawSample = true;                                        // sensor is alive
    } catch (e) { fail('Gyro unavailable'); }                  // any handler error disables gyro
  }

  function screenAngle() {                                     // folded, unfolded, portrait, landscape
    try {
      if (screen.orientation && Number.isFinite(screen.orientation.angle)) return screen.orientation.angle;
      if (Number.isFinite(window.orientation)) return window.orientation;
    } catch (e) {}                                             // orientation APIs can throw
    return 0;                                                  // assume portrait
  }

  function mapRates() {                                        // device axes to screen yaw/pitch
    const ang = ((screenAngle() % 360) + 360) % 360;           // normalize
    const a = rate.alpha, b = rate.beta, g = rate.gamma;       // finite sample
    if (ang === 90) return { yaw: b, pitch: -g };              // landscape
    if (ang === 270) return { yaw: -b, pitch: g };             // other landscape
    if (ang === 180) return { yaw: -g, pitch: -b };            // upside-down portrait
    return { yaw: g, pitch: b };                               // portrait, including a folded cover screen
  }

  function dead(v) {                                           // small deadzone kills jitter
    const d = 1.4;                                             // degrees/sec
    if (!Number.isFinite(v) || Math.abs(v) < d) return 0;      // ignore noise and bad numbers
    return v > 0 ? v - d : v + d;                              // ease out of the deadzone
  }

  function onOrient() {                                        // fold or rotate: drop leftover spin
    try { yawS = 0; pitchS = 0; rate = null; } catch (e) { fail('Gyro unavailable'); }
  }

  function onFireDown(ev) {                                    // FIRE only; the move stick is ignored
    try {
      const t = ev && ev.target;                               // pressed element
      if (t && t.closest && t.closest('.dfg-tb.fire')) fireHeld = true; // touch FIRE
    } catch (e) {}                                             // never break input
  }
  function onFireUp() { fireHeld = false; }                    // release

  function stop() {                                            // detach everything this module added
    if (watch) { clearTimeout(watch); watch = 0; }             // cancel the missing-sensor timer
    if (listening) {                                           // motion listener
      window.removeEventListener('devicemotion', onMotion);    // gyro
      listening = false;
    }
    window.removeEventListener('orientationchange', onOrient); // rotation
    window.removeEventListener('pointerdown', onFireDown, true); // fire tracking
    window.removeEventListener('pointerup', onFireUp, true);
    window.removeEventListener('pointercancel', onFireUp, true);
    rate = null; yawS = 0; pitchS = 0; sawSample = false;      // clear state
  }

  async function enable() {                                    // start sensors after the toggle
    try {                                                      // setup must not throw into the menu
      st = readGyroSettings();                                 // latest Options values
      st.on = true;                                            // this call means the player asked for gyro
      writeGyroSettings(st);                                   // save ON only after we attempt start
      const DM = window.DeviceMotionEvent;                     // sensor constructor
      if (!DM) { fail('Gyro unavailable'); return false; }     // no motion API
      if (typeof DM.requestPermission === 'function') {        // iOS permission, from the Options tap
        const ans = await DM.requestPermission();              // may reject
        if (ans !== 'granted') { fail('Gyro unavailable'); return false; }
      }
      window.addEventListener('devicemotion', onMotion);       // handler is internally try/caught
      listening = true;                                        // remember to remove it
      window.addEventListener('orientationchange', onOrient);  // fold / rotate
      window.addEventListener('pointerdown', onFireDown, true); // fire-only option
      window.addEventListener('pointerup', onFireUp, true);
      window.addEventListener('pointercancel', onFireUp, true);
      watch = setTimeout(() => {                               // give the sensor a moment
        try { if (!sawSample) fail('Gyro unavailable'); }      // no finite sample: gyro off, touch continues
        catch (e) { fail('Gyro unavailable'); }
      }, 2500);
      return true;                                             // started; samples may still arrive
    } catch (e) { fail('Gyro unavailable'); return false; }    // setup failed
  }

  function lookAdd(dt) {                                       // fine aim added after touch look
    try {                                                      // never throw into the engine frame
      if (!st.on || !rate) return null;                        // off, or no sample yet: touch only
      if (st.fireOnly && !fireHeld) return null;               // optional gate
      const m = mapRates();                                    // screen-correct rates
      if (!Number.isFinite(m.yaw) || !Number.isFinite(m.pitch)) { fail('Gyro unavailable'); return null; }
      const step = Math.max(0.001, Math.min(0.05, dt || 0.016)); // clamp frame time
      yawS += (dead(m.yaw) - yawS) * 0.22;                     // smooth
      pitchS += (dead(m.pitch) - pitchS) * 0.22;               // smooth
      const sens = 0.012 * (st.sens || 1);                     // small, so it cannot fight the look drag
      let yaw = yawS * step * sens;                            // radians this frame
      let pitch = -pitchS * step * sens;                       // tilt
      if (st.invertY) pitch = -pitch;                          // Options
      if (!Number.isFinite(yaw) || !Number.isFinite(pitch)) { fail('Gyro unavailable'); return null; }
      return { yaw, pitch };                                   // engine adds these
    } catch (e) { fail('Gyro unavailable'); return null; }     // frame continues on touch
  }

  function set(partial) {                                      // Options sliders while gyro is running
    try {
      st = Object.assign(readGyroSettings(), partial || {}, { on: true }); // keep it on
      st.sens = Math.max(0.2, Math.min(2.5, +st.sens || 1));  // clamp
      writeGyroSettings(st);                                   // per device
    } catch (e) { fail('Gyro unavailable'); }
  }

  function recenter() {                                        // Re-center button
    try { yawS = 0; pitchS = 0; } catch (e) { fail('Gyro unavailable'); }
  }

  function disable() {                                         // toggle off
    try { stop(); writeGyroSettings(Object.assign(readGyroSettings(), { on: false })); } catch (e) {}
  }

  const api = { enable, disable, lookAdd, set, recenter, stop }; // loader API
  window.PRO_GYRO = api;                                     // Options re-center and live sensitivity
  return api;
}
