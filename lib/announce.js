'use strict';

/*
 * Site announcement API.
 * Public read:  GET /api/announce
 * Admin:        /admin/announce, plus login / post / clear under /api/announce
 * The password is ADMIN_PASSWORD. It is compared by hashing both sides and
 * using crypto.timingSafeEqual, and it is never written to disk or logs.
 */

const crypto = require('crypto');
const path = require('path');
const { createStoreFromEnv } = require('./announce-store');

const PUBLIC_CACHE_SECONDS = 15;
const TEXT_MAX = 280;
const LABEL_MAX = 40;
const HREF_MAX = 500;
const PASSWORD_MAX = 256;
const TOKEN_TTL_MS = 12 * 60 * 60 * 1000;
const WINDOW_MS = 15 * 60 * 1000;
const LOGIN_LIMIT = 15;
const LOGIN_GLOBAL_LIMIT = 60;
const WRITE_LIMIT = 30;
const SESSION_LIMIT = 120;

const STYLES = ['info', 'warning', 'success'];

function passwordsMatch(input, expected) {
  const left = typeof input === 'string' ? input : '';
  const right = typeof expected === 'string' ? expected : '';
  const ha = crypto.createHash('sha256').update(left, 'utf8').digest();
  const hb = crypto.createHash('sha256').update(right, 'utf8').digest();
  const equal = crypto.timingSafeEqual(ha, hb);
  return equal && typeof input === 'string' && typeof expected === 'string' && expected.length > 0;
}

function signToken(password, exp) {
  const payload = Buffer.from(JSON.stringify({ v: 1, exp: exp })).toString('base64url');
  const sig = crypto.createHmac('sha256', password).update(payload).digest('base64url');
  return payload + '.' + sig;
}

function verifyToken(token, password, now) {
  const parts = typeof token === 'string' ? token.split('.') : [];
  const payload = parts.length === 2 ? parts[0] : 'invalid';
  const sig = parts.length === 2 ? parts[1] : '';
  const expected = crypto.createHmac('sha256', password).update(payload).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  const signatureOk = a.length === b.length && crypto.timingSafeEqual(a, b);
  if (!signatureOk) return false;
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    return !!(data && data.v === 1 && typeof data.exp === 'number' && data.exp > now);
  } catch (e) {
    return false;
  }
}

function normalizeText(input, max, emptyError, htmlError, longError) {
  if (typeof input !== 'string') return { error: emptyError };
  let text = input.replace(/[\u0000-\u001F\u007F]/g, ' ');
  text = text.replace(/[\u200B-\u200D\uFEFF\u202A-\u202E\u2066-\u2069]/g, '');
  text = text.replace(/[ \t\f\v]+/g, ' ').trim();
  if (/[<>]/.test(text)) return { error: htmlError };
  if (!text) return { error: emptyError };
  if (Array.from(text).length > max) return { error: longError };
  return { text: text };
}

function normalizeHref(input) {
  if (input == null || input === '') return { href: '' };
  if (typeof input !== 'string') return { error: 'The link must be an http or https URL.' };
  const raw = input.trim();
  if (!raw) return { href: '' };
  if (raw.length > HREF_MAX || /[\s<>\\]/.test(raw)) {
    return { error: 'The link must be an http or https URL.' };
  }
  let parsed;
  try {
    parsed = new URL(raw);
  } catch (e) {
    return { error: 'The link must be an http or https URL.' };
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { error: 'The link must be an http or https URL.' };
  }
  if (parsed.username || parsed.password) {
    return { error: 'The link must be an http or https URL.' };
  }
  return { href: parsed.href };
}

function validateAnnouncement(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return { ok: false, error: 'Send a JSON object.' };
  }
  const text = normalizeText(
    input.text,
    TEXT_MAX,
    'Write a message first.',
    'HTML is not allowed in the announcement.',
    'The message is too long (280 characters max).'
  );
  if (text.error) return { ok: false, error: text.error };

  const href = normalizeHref(input.href);
  if (href.error) return { ok: false, error: href.error };

  let linkLabel = '';
  if (typeof input.linkLabel === 'string' && input.linkLabel.trim()) {
    const label = normalizeText(
      input.linkLabel,
      LABEL_MAX,
      'Write link text, or leave it blank.',
      'HTML is not allowed in the link text.',
      'The link text is too long (40 characters max).'
    );
    if (label.error) return { ok: false, error: label.error };
    linkLabel = label.text;
  } else if (input.linkLabel != null && input.linkLabel !== '' && typeof input.linkLabel !== 'string') {
    return { ok: false, error: 'The link text must be plain text.' };
  }
  if (linkLabel && !href.href) {
    return { ok: false, error: 'Add a link URL, or clear the link text.' };
  }
  if (!href.href) linkLabel = '';

  let style = 'info';
  if (input.style != null && input.style !== '') {
    style = String(input.style).trim().toLowerCase();
    if (!STYLES.includes(style)) {
      return { ok: false, error: 'Style must be info, warning, or success.' };
    }
  }

  return {
    ok: true,
    value: {
      text: text.text,
      href: href.href,
      linkLabel: linkLabel,
      style: style
    }
  };
}

function presentStored(raw) {
  if (raw == null) return null;
  if (typeof raw !== 'object' || Array.isArray(raw)) return null;
  const checked = validateAnnouncement({
    text: raw.text,
    href: raw.href || '',
    linkLabel: raw.linkLabel || '',
    style: raw.style
  });
  if (!checked.ok) return null;
  const id = typeof raw.id === 'string' && /^[A-Za-z0-9_-]{8,80}$/.test(raw.id)
    ? raw.id
    : crypto.createHash('sha256')
      .update(checked.value.text + '\n' + checked.value.href + '\n' + checked.value.style)
      .digest('base64url')
      .slice(0, 16);
  let updatedAt = '1970-01-01T00:00:00.000Z';
  if (typeof raw.updatedAt === 'string' && !Number.isNaN(Date.parse(raw.updatedAt))) {
    updatedAt = new Date(raw.updatedAt).toISOString();
  }
  return {
    id: id,
    text: checked.value.text,
    href: checked.value.href,
    linkLabel: checked.value.linkLabel,
    style: checked.value.style,
    updatedAt: updatedAt
  };
}

function stamp(fields) {
  return {
    id: crypto.randomBytes(9).toString('base64url'),
    text: fields.text,
    href: fields.href,
    linkLabel: fields.linkLabel,
    style: fields.style,
    updatedAt: new Date().toISOString()
  };
}

function createLimiter() {
  const buckets = new Map();
  return function hit(key, limit, windowMs, now) {
    const t = now || Date.now();
    let stamps = buckets.get(key) || [];
    const cutoff = t - windowMs;
    stamps = stamps.filter(function (ts) { return ts > cutoff; });
    if (stamps.length >= limit) {
      buckets.set(key, stamps);
      const retryAfter = Math.max(1, Math.ceil((stamps[0] + windowMs - t) / 1000));
      return { ok: false, retryAfter: retryAfter };
    }
    stamps.push(t);
    buckets.set(key, stamps);
    if (buckets.size > 5000) buckets.clear();
    return { ok: true };
  };
}

function clientIp(req) {
  const cf = req.headers['cf-connecting-ip'];
  if (typeof cf === 'string' && /^[0-9a-fA-F:.]{3,64}$/.test(cf.trim())) return cf.trim();
  const xff = req.headers['x-forwarded-for'];
  if (typeof xff === 'string') {
    const first = xff.split(',')[0].trim();
    if (/^[0-9a-fA-F:.]{3,64}$/.test(first)) return first;
  }
  if (req.socket && typeof req.socket.remoteAddress === 'string') return req.socket.remoteAddress;
  return 'unknown';
}

function bearer(req) {
  const header = req.headers.authorization || '';
  const match = /^Bearer ([A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)$/.exec(header);
  return match ? match[1] : '';
}

function storageInfo(store) {
  const info = {
    storage: store.kind,
    persistent: !!store.persistent
  };
  if (!store.persistent) info.warning = store.warning;
  return info;
}

function mountAnnounce(app, options) {
  options = options || {};
  const env = options.env || process.env;
  const password = options.password !== undefined
    ? String(options.password || '')
    : String(env.ADMIN_PASSWORD || '');
  const enabled = password.trim().length > 0;
  const store = options.store || createStoreFromEnv(env, { log: options.log, fetch: options.fetch });
  const hit = options.limiter || createLimiter();
  const now = options.now || function () { return Date.now(); };
  const windowMs = options.windowMs || WINDOW_MS;
  const loginLimit = options.loginLimit || LOGIN_LIMIT;
  const loginGlobalLimit = options.loginGlobalLimit || LOGIN_GLOBAL_LIMIT;
  const writeLimit = options.writeLimit || WRITE_LIMIT;
  const sessionLimit = options.sessionLimit || SESSION_LIMIT;
  const tokenTtlMs = options.tokenTtlMs || TOKEN_TTL_MS;
  const log = options.log || console;

  let version = 0;
  let cached = { until: 0, value: null, known: false };

  function remember(value) {
    version += 1;
    cached = { until: now() + PUBLIC_CACHE_SECONDS * 1000, value: value, known: true };
  }

  async function readCurrent() {
    const t = now();
    if (cached.known && t < cached.until) return cached.value;
    const seen = version;
    try {
      const value = presentStored(await store.read());
      if (version !== seen) return cached.known ? cached.value : value;
      cached = { until: now() + PUBLIC_CACHE_SECONDS * 1000, value: value, known: true };
      return value;
    } catch (err) {
      log.error('[announce] read failed: ' + (err && err.message ? err.message : 'unknown error'));
      if (version !== seen) return cached.known ? cached.value : null;
      const fallback = cached.known ? cached.value : null;
      cached = { until: now() + PUBLIC_CACHE_SECONDS * 1000, value: fallback, known: true };
      return fallback;
    }
  }

  function tooMany(res, result) {
    res.set('Retry-After', String(result.retryAfter));
    res.set('Cache-Control', 'no-store');
    return res.status(429).json({ error: 'Too many attempts. Try again in a few minutes.' });
  }

  function limited(req, key, limit) {
    return hit(key + ':' + clientIp(req), limit, windowMs, now());
  }

  function requireAdmin(req, res) {
    if (!enabled) {
      res.status(503).json({ error: 'The admin password is not configured on the server.' });
      return false;
    }
    if (!verifyToken(bearer(req), password, now())) {
      res.set('Cache-Control', 'no-store');
      res.status(401).json({ error: 'Enter the password again.' });
      return false;
    }
    return true;
  }

  async function save(res, record) {
    try {
      await store.write(record);
    } catch (err) {
      log.error('[announce] write failed: ' + (err && err.message ? err.message : 'unknown error'));
      const message = err && err.expose ? err.message : 'Could not save the announcement.';
      return res.status(503).json({ error: message });
    }
    const value = presentStored(record);
    remember(value);
    return res.status(200).json({ announcement: value });
  }

  app.get('/api/announce', async function (req, res) {
    const announcement = await readCurrent();
    res.set('Cache-Control', 'public, max-age=' + PUBLIC_CACHE_SECONDS);
    res.json({ announcement: announcement });
  });

  app.post('/api/announce/login', function (req, res) {
    res.set('Cache-Control', 'no-store');
    const ipLimit = limited(req, 'login', loginLimit);
    if (!ipLimit.ok) return tooMany(res, ipLimit);
    const globalLimit = hit('login:*', loginGlobalLimit, windowMs, now());
    if (!globalLimit.ok) return tooMany(res, globalLimit);
    if (!enabled) {
      return res.status(503).json({ error: 'The admin password is not configured on the server.' });
    }
    const supplied = req.body && typeof req.body.password === 'string' ? req.body.password : '';
    if (!supplied || supplied.length > PASSWORD_MAX || !passwordsMatch(supplied, password)) {
      return res.status(401).json({ error: 'That password is not correct.' });
    }
    const exp = now() + tokenTtlMs;
    return res.json(Object.assign({
      token: signToken(password, exp),
      expiresAt: new Date(exp).toISOString()
    }, storageInfo(store)));
  });

  app.get('/api/announce/session', function (req, res) {
    res.set('Cache-Control', 'no-store');
    const check = limited(req, 'session', sessionLimit);
    if (!check.ok) return tooMany(res, check);
    if (!requireAdmin(req, res)) return;
    return res.json(storageInfo(store));
  });

  app.post('/api/announce', async function (req, res) {
    res.set('Cache-Control', 'no-store');
    const check = limited(req, 'write', writeLimit);
    if (!check.ok) return tooMany(res, check);
    if (!requireAdmin(req, res)) return;
    const checked = validateAnnouncement(req.body);
    if (!checked.ok) return res.status(400).json({ error: checked.error });
    return save(res, stamp(checked.value));
  });

  app.delete('/api/announce', async function (req, res) {
    res.set('Cache-Control', 'no-store');
    const check = limited(req, 'write', writeLimit);
    if (!check.ok) return tooMany(res, check);
    if (!requireAdmin(req, res)) return;
    try {
      await store.write(null);
    } catch (err) {
      log.error('[announce] clear failed: ' + (err && err.message ? err.message : 'unknown error'));
      const message = err && err.expose ? err.message : 'Could not clear the announcement.';
      return res.status(503).json({ error: message });
    }
    remember(null);
    return res.json({ announcement: null });
  });

  app.get('/admin/announce', function (req, res) {
    res.set('X-Robots-Tag', 'noindex, nofollow');
    res.set('Cache-Control', 'private, no-store');
    res.set('X-Content-Type-Options', 'nosniff');
    res.set('Referrer-Policy', 'no-referrer');
    res.set('X-Frame-Options', 'DENY');
    res.set('Content-Security-Policy', "default-src 'self'; style-src 'self'; script-src 'self'; img-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'; object-src 'none'");
    res.sendFile(path.join(__dirname, '..', 'templates', 'announce-admin.html'), { cacheControl: false }, function (err) {
      if (err && !res.headersSent) res.status(err.statusCode || 500).end();
    });
  });

  readCurrent();
  return { store: store };
}

module.exports = {
  PUBLIC_CACHE_SECONDS: PUBLIC_CACHE_SECONDS,
  passwordsMatch: passwordsMatch,
  signToken: signToken,
  verifyToken: verifyToken,
  validateAnnouncement: validateAnnouncement,
  presentStored: presentStored,
  createLimiter: createLimiter,
  clientIp: clientIp,
  mountAnnounce: mountAnnounce
};
