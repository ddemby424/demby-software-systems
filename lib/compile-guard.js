'use strict';

/*
 * Limits and checks for POST /compile.
 * The sketch is one .ino file. Includes may name a header, not a path,
 * so the preprocessor cannot be aimed at /etc or at this repository.
 */

const DEFAULTS = {
  maxSketch: 50000,
  maxPerWindow: 8,
  windowMs: 10 * 60 * 1000,
  maxConcurrent: 2,
  timeoutMs: 60000
};

function sketchError(code, maxSketch) {
  if (typeof code !== 'string' || !code.trim()) return 'No code provided.';
  if (code.length > maxSketch) return 'Sketch is too long.';
  const includes = code.match(/#\s*include\b[^\n]*/g) || [];
  for (let i = 0; i < includes.length; i++) {
    const line = includes[i];
    const angle = /#\s*include\s*<([^>\n]*)>/.exec(line);
    const quote = /#\s*include\s*"([^"\n]*)"/.exec(line);
    const quoted = angle || quote;
    if (!quoted) return 'That include path is not allowed.';
    const name = quoted[1];
    if (!name || /[/\\]|\.\./.test(name)) return 'That include path is not allowed.';
  }
  return null;
}

function redactOutput(text, secrets) {
  let out = String(text || '');
  (secrets || []).forEach(function (secret) {
    if (secret) out = out.split(secret).join('[build]');
  });
  out = out.replace(/(?:\/[\w.+@-]+){2,}/g, '[path]');
  out = out.replace(/[A-Za-z]:\\[^\s'"]+/g, '[path]');
  if (out.length > 8000) out = out.slice(0, 8000) + '\n[truncated]';
  return out;
}

function clientIp(req) {
  const fwd = req.headers && req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd) return fwd.split(',')[0].trim();
  if (req.ip) return req.ip;
  const sock = req.socket || req.connection;
  return (sock && sock.remoteAddress) || 'unknown';
}

function createCompileGuard(options) {
  const opt = Object.assign({}, DEFAULTS, options || {});
  const hits = new Map();
  let active = 0;

  function allow(ip, now) {
    now = now || Date.now();
    const prev = hits.get(ip) || [];
    const fresh = prev.filter(function (t) { return now - t < opt.windowMs; });
    if (fresh.length >= opt.maxPerWindow) {
      hits.set(ip, fresh);
      return false;
    }
    fresh.push(now);
    hits.set(ip, fresh);
    return true;
  }

  function tryStart() {
    if (active >= opt.maxConcurrent) return false;
    active += 1;
    return true;
  }

  function finish() {
    active = Math.max(0, active - 1);
  }

  return {
    options: opt,
    sketchError: function (code) { return sketchError(code, opt.maxSketch); },
    allow: allow,
    tryStart: tryStart,
    finish: finish,
    active: function () { return active; }
  };
}

module.exports = {
  DEFAULTS,
  sketchError,
  redactOutput,
  clientIp,
  createCompileGuard
};
