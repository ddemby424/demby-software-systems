'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const http = require('http');
const path = require('path');
const { WebSocket } = require('ws');
const { createApp } = require('../server');
const { attach } = require('../lib/mp-server');
const {
  passwordsMatch,
  signToken,
  verifyToken,
  validateAnnouncement,
  presentStored,
  createLimiter,
  clientIp
} = require('../lib/announce');
const {
  createMemoryStore,
  createGitHubStore,
  createStoreFromEnv
} = require('../lib/announce-store');

const root = path.join(__dirname, '..');
const silent = { log() {}, warn() {}, error() {} };

function read(rel) {
  return fs.readFileSync(path.join(root, rel), 'utf8');
}

async function withServer(options, fn) {
  const opts = Object.assign({
    password: 'test-password',
    log: silent,
    store: createMemoryStore()
  }, options || {});
  const app = createApp(opts);
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = 'http://127.0.0.1:' + server.address().port;
  try {
    await fn(base, opts.store);
  } finally {
    if (typeof server.closeAllConnections === 'function') server.closeAllConnections();
    await new Promise((resolve) => server.close(() => resolve()));
  }
}

async function send(url, options) {
  const res = await fetch(url, options);
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch (e) { data = { raw: text }; }
  return { status: res.status, headers: res.headers, data: data, text: text };
}

function jsonPost(url, body, token, extraHeaders) {
  const headers = Object.assign({
    'Content-Type': 'application/json',
    Accept: 'application/json'
  }, extraHeaders || {});
  if (token) headers.Authorization = 'Bearer ' + token;
  return send(url, { method: 'POST', headers: headers, body: JSON.stringify(body) });
}

test('password comparison is exact and accepts different lengths', () => {
  assert.equal(passwordsMatch('correct horse', 'correct horse'), true);
  assert.equal(passwordsMatch('correct horse', 'correct horses'), false);
  assert.equal(passwordsMatch('a', 'ab'), false);
  assert.equal(passwordsMatch('', 'secret'), false);
  assert.equal(passwordsMatch('secret', ''), false);
  assert.equal(passwordsMatch(undefined, 'secret'), false);
});

test('admin tokens expire and fail when changed', () => {
  const token = signToken('secret', 5_000);
  assert.equal(verifyToken(token, 'secret', 4_999), true);
  assert.equal(verifyToken(token, 'secret', 5_000), false);
  assert.equal(verifyToken(token, 'other', 4_999), false);
  const payload = JSON.parse(Buffer.from(token.split('.')[0], 'base64url').toString('utf8'));
  assert.equal(payload.password, undefined);
  const flipped = token.slice(0, -1) + (token.endsWith('a') ? 'b' : 'a');
  assert.equal(verifyToken(flipped, 'secret', 4_999), false);
  assert.equal(verifyToken('nope', 'secret', 4_999), false);
});

test('announcement text and links are plain and limited', () => {
  const ok = validateAnnouncement({
    text: '  Hello\nthere  ',
    href: 'https://dembysoftwaresystems.com/#games',
    linkLabel: ' Play ',
    style: 'WARNING'
  });
  assert.equal(ok.ok, true);
  assert.equal(ok.value.text, 'Hello there');
  assert.equal(ok.value.href, 'https://dembysoftwaresystems.com/#games');
  assert.equal(ok.value.linkLabel, 'Play');
  assert.equal(ok.value.style, 'warning');

  assert.equal(validateAnnouncement({ text: '<script>alert(1)</script>' }).ok, false);
  assert.equal(validateAnnouncement({ text: 'Hi <img>' }).ok, false);
  assert.equal(validateAnnouncement({ text: '' }).ok, false);
  assert.equal(validateAnnouncement({ text: 'x'.repeat(281) }).ok, false);
  assert.equal(validateAnnouncement({ text: 'Hi', href: 'javascript:alert(1)' }).ok, false);
  assert.equal(validateAnnouncement({ text: 'Hi', href: 'data:text/html,hi' }).ok, false);
  assert.equal(validateAnnouncement({ text: 'Hi', href: 'https://user:pass@example.com/' }).ok, false);
  assert.equal(validateAnnouncement({ text: 'Hi', linkLabel: 'More' }).error, 'Add a link URL, or clear the link text.');
  assert.equal(validateAnnouncement({ text: 'Hi', style: 'evil' }).ok, false);
  assert.equal(validateAnnouncement({ text: 'Tom & Jerry' }).value.text, 'Tom & Jerry');

  const poisoned = presentStored({
    id: 'abcdefghij',
    text: '<b>nope</b>',
    href: 'javascript:alert(1)',
    style: 'info',
    updatedAt: '2020-01-01T00:00:00.000Z',
    html: '<script>'
  });
  assert.equal(poisoned, null);

  const clean = presentStored({
    id: 'abcdefghij',
    text: 'Hello',
    href: 'https://example.com/a',
    linkLabel: 'More',
    style: 'success',
    updatedAt: '2020-01-01T00:00:00.000Z',
    html: '<script>alert(1)</script>'
  });
  assert.deepEqual(Object.keys(clean).sort(), ['href', 'id', 'linkLabel', 'style', 'text', 'updatedAt']);
  assert.equal(clean.id, 'abcdefghij');
  assert.equal(clean.html, undefined);
});

test('rate limit window and client address', () => {
  const hit = createLimiter();
  assert.equal(hit('ip', 2, 1000, 5000).ok, true);
  assert.equal(hit('ip', 2, 1000, 5100).ok, true);
  const blocked = hit('ip', 2, 1000, 5200);
  assert.equal(blocked.ok, false);
  assert.ok(blocked.retryAfter >= 1);
  assert.equal(hit('ip', 2, 1000, 6200).ok, true);
  assert.equal(hit('other', 2, 1000, 5200).ok, true);

  const req = {
    headers: { 'cf-connecting-ip': '203.0.113.9', 'x-forwarded-for': '198.51.100.4' },
    socket: { remoteAddress: '10.0.0.1' }
  };
  assert.equal(clientIp(req), '203.0.113.9');
  assert.equal(clientIp({ headers: { 'x-forwarded-for': '198.51.100.4, 10.0.0.8' }, socket: {} }), '198.51.100.4');
  assert.equal(clientIp({ headers: { 'x-forwarded-for': 'javascript:alert(1)' }, socket: { remoteAddress: '127.0.0.1' } }), '127.0.0.1');
});

test('missing GitHub token falls back to memory', async () => {
  const lines = [];
  const store = createStoreFromEnv({}, {
    log: { warn(message) { lines.push(message); }, error() {}, log() {} }
  });
  assert.equal(store.kind, 'memory');
  assert.equal(store.persistent, false);
  assert.match(lines[0], /ANNOUNCE_GITHUB_TOKEN/);
  assert.match(lines[0], /memory/);
  await store.write({ text: 'Hi' });
  assert.deepEqual(await store.read(), { text: 'Hi' });

  const broken = createStoreFromEnv({
    ANNOUNCE_GITHUB_TOKEN: 'test-token',
    ANNOUNCE_GITHUB_BRANCH: 'main',
    ANNOUNCE_GITHUB_BASE: 'main'
  }, { log: silent });
  assert.equal(broken.persistent, false);
  await assert.rejects(() => broken.write(null), /ANNOUNCE_GITHUB_BRANCH/);

  const badPath = createStoreFromEnv({
    ANNOUNCE_GITHUB_TOKEN: 'test-token',
    ANNOUNCE_GITHUB_PATH: '../server.js'
  }, { log: silent });
  await assert.rejects(() => badPath.write(null), /JSON file name/);
});

test('GitHub store reads and writes the side branch without putting the token in the URL', async () => {
  const doc = {
    announcement: {
      id: 'abcdefghij',
      text: 'Saved',
      href: '',
      linkLabel: '',
      style: 'info',
      updatedAt: '2020-01-01T00:00:00.000Z'
    }
  };
  const wrapped = Buffer.from(JSON.stringify(doc)).toString('base64').replace(/(.{20})/g, '$1\n');
  let puts = 0;
  const calls = [];

  function handler(call) {
    const pathname = new URL(call.url).pathname;
    if (call.method === 'GET' && pathname.endsWith('/contents/announcement.json')) {
      return { status: 200, body: { sha: 'filesha', content: wrapped } };
    }
    if (call.method === 'GET' && pathname.endsWith('/git/ref/heads/announce-data')) {
      return { status: 200, body: { object: { sha: 'branchsha' } } };
    }
    if (call.method === 'PUT' && pathname.endsWith('/contents/announcement.json')) {
      puts += 1;
      if (puts === 1) return { status: 409, body: { message: 'conflict' } };
      return { status: 200, body: { content: {} } };
    }
    return { status: 500, body: { message: 'unexpected ' + call.method + ' ' + pathname } };
  }

  const fetchImpl = async (url, opts) => {
    assert.equal(String(url).includes('test-token'), false);
    const call = {
      url: url,
      method: opts.method,
      headers: opts.headers,
      body: opts.body ? JSON.parse(opts.body) : null
    };
    calls.push(call);
    const result = handler(call);
    return { status: result.status, async text() { return JSON.stringify(result.body); } };
  };

  const store = createGitHubStore({
    token: 'test-token',
    repo: 'ddemby424/demby-software-systems',
    fetch: fetchImpl,
    log: silent
  });
  assert.equal(store.persistent, true);
  const read = await store.read();
  assert.equal(read.text, 'Saved');
  assert.equal(calls[0].headers.Authorization, 'Bearer test-token');
  assert.equal(calls[0].headers['User-Agent'], 'demby-software-systems-announce');
  assert.equal(calls.some((call) => call.url.includes('/git/ref/')), false);

  const written = await store.write({ text: 'Next' });
  assert.equal(written.text, 'Next');
  assert.equal(puts, 2);
  const put = calls.filter((call) => call.method === 'PUT').pop();
  assert.equal(put.body.branch, 'announce-data');
  assert.equal(put.body.sha, 'filesha');
  assert.equal(JSON.stringify(put.body).includes('test-token'), false);
  const saved = JSON.parse(Buffer.from(put.body.content, 'base64').toString('utf8'));
  assert.equal(saved.announcement.text, 'Next');
});

test('GitHub store creates the data branch from main on the first save', async () => {
  const calls = [];
  const fetchImpl = async (url, opts) => {
    const pathname = new URL(url).pathname;
    const body = opts.body ? JSON.parse(opts.body) : null;
    calls.push({ method: opts.method, pathname: pathname, body: body });
    if (opts.method === 'GET' && pathname.endsWith('/git/ref/heads/announce-data')) {
      return { status: 404, async text() { return JSON.stringify({ message: 'Not Found' }); } };
    }
    if (opts.method === 'GET' && pathname.endsWith('/git/ref/heads/main')) {
      return { status: 200, async text() { return JSON.stringify({ object: { sha: 'mainsha' } }); } };
    }
    if (opts.method === 'POST' && pathname.endsWith('/git/refs')) {
      return { status: 201, async text() { return '{}'; } };
    }
    if (opts.method === 'GET' && pathname.endsWith('/contents/announcement.json')) {
      return { status: 404, async text() { return JSON.stringify({ message: 'Not Found' }); } };
    }
    if (opts.method === 'PUT') {
      return { status: 201, async text() { return '{}'; } };
    }
    return { status: 500, async text() { return '{"message":"unexpected"}'; } };
  };
  const store = createGitHubStore({ token: 'test-token', fetch: fetchImpl, log: silent });
  assert.equal(store.repo, 'ddemby424/demby-software-systems');
  await store.write(null);
  assert.ok(calls.every((call) => call.pathname.includes('/repos/ddemby424/demby-software-systems/')));
  const create = calls.find((call) => call.method === 'POST');
  assert.equal(create.body.ref, 'refs/heads/announce-data');
  assert.equal(create.body.sha, 'mainsha');
  const put = calls.find((call) => call.method === 'PUT');
  assert.equal(put.body.branch, 'announce-data');
  assert.equal(put.body.sha, undefined);
  const saved = JSON.parse(Buffer.from(put.body.content, 'base64').toString('utf8'));
  assert.equal(saved.announcement, null);
});

test('public pages include the shared bar and the admin page is noindex', async () => {
  for (const file of ['public/index.html', 'public/ide.html', 'public/games/index.html']) {
    const html = read(file);
    assert.match(html, /href="\/announce\.css"/);
    assert.match(html, /src="\/announce\.js"/);
  }
  for (const file of ['public/announce.js', 'public/admin/announce.js', 'templates/announce-admin.html']) {
    const src = read(file);
    assert.doesNotMatch(src, /innerHTML|outerHTML|insertAdjacentHTML|document\.write|eval\(|onclick=/);
  }
  const admin = read('templates/announce-admin.html');
  assert.match(admin, /noindex/);
  assert.doesNotMatch(admin, /ADMIN_PASSWORD|github_pat_|ghp_/);

  await withServer({}, async (base) => {
    const page = await send(base + '/admin/announce');
    assert.equal(page.status, 200);
    assert.match(page.headers.get('x-robots-tag'), /noindex/);
    assert.match(page.headers.get('cache-control'), /no-store/);
    assert.match(page.headers.get('content-security-policy'), /script-src 'self'/);
    assert.match(page.text, /Post an announcement/);

    const home = await send(base + '/');
    assert.match(home.text, /announce\.js/);
    const ide = await send(base + '/ide.html');
    assert.match(ide.text, /announce\.css/);
    const css = await send(base + '/announce.css');
    assert.match(css.text, /\.dss-announce/);
  });
});

test('post, read, and clear an announcement', async () => {
  const store = createMemoryStore();
  await store.write({
    id: 'poisoned1',
    text: '<script>alert(1)</script>',
    href: 'javascript:alert(1)',
    style: 'info',
    updatedAt: '2020-01-01T00:00:00.000Z'
  });

  let clock = 1_000_000;
  await withServer({
    password: 'correct horse battery',
    store: store,
    now: () => clock,
    loginLimit: 3,
    writeLimit: 20,
    windowMs: 60_000
  }, async (base) => {
    const hidden = await send(base + '/api/announce');
    assert.equal(hidden.status, 200);
    assert.match(hidden.headers.get('cache-control'), /max-age=15/);
    assert.deepEqual(hidden.data, { announcement: null });
    assert.equal(hidden.data.storage, undefined);

    const wrong = await jsonPost(base + '/api/announce/login', { password: 'nope' });
    assert.equal(wrong.status, 401);
    assert.equal(wrong.data.error, 'That password is not correct.');
    const wrongAgain = await jsonPost(base + '/api/announce/login', { password: 'still nope' });
    assert.equal(wrongAgain.data.error, wrong.data.error);

    const cf = { 'cf-connecting-ip': '203.0.113.10' };
    for (let i = 0; i < 3; i += 1) {
      const attempt = await jsonPost(base + '/api/announce/login', { password: 'nope' }, null, cf);
      assert.equal(attempt.status, 401);
    }
    const limited = await jsonPost(base + '/api/announce/login', { password: 'correct horse battery' }, null, cf);
    assert.equal(limited.status, 429);
    assert.ok(limited.headers.get('retry-after'));

    const login = await jsonPost(base + '/api/announce/login', { password: 'correct horse battery' });
    assert.equal(login.status, 200);
    assert.equal(login.data.persistent, false);
    assert.match(login.data.warning, /memory/);
    assert.equal(JSON.stringify(login.data).includes('correct horse battery'), false);
    const token = login.data.token;
    const session = await send(base + '/api/announce/session', {
      headers: { Authorization: 'Bearer ' + token }
    });
    assert.equal(session.status, 200);
    assert.equal(session.data.persistent, false);
    const badSession = await send(base + '/api/announce/session', {
      headers: { Authorization: 'Bearer not.a-real-token' }
    });
    assert.equal(badSession.status, 401);

    const unauth = await jsonPost(base + '/api/announce', { text: 'Nope' });
    assert.equal(unauth.status, 401);

    const html = await jsonPost(base + '/api/announce', { text: '<img src=x onerror=alert(1)>' }, token);
    assert.equal(html.status, 400);
    assert.match(html.data.error, /HTML/);
    assert.equal((await send(base + '/api/announce')).data.announcement, null);

    const badLink = await jsonPost(base + '/api/announce', { text: 'Hi', href: 'javascript:alert(1)' }, token);
    assert.equal(badLink.status, 400);

    const posted = await jsonPost(base + '/api/announce', {
      text: 'Games night Friday',
      href: 'https://dembysoftwaresystems.com/#games',
      linkLabel: 'Play',
      style: 'success'
    }, token);
    assert.equal(posted.status, 200);
    assert.equal(posted.data.announcement.text, 'Games night Friday');
    assert.equal(posted.data.announcement.style, 'success');
    assert.equal(posted.data.announcement.linkLabel, 'Play');
    assert.equal(posted.data.warning, undefined);

    const live = await send(base + '/api/announce');
    assert.equal(live.data.announcement.id, posted.data.announcement.id);
    assert.equal(live.data.announcement.text, 'Games night Friday');

    clock += 1;
    const again = await jsonPost(base + '/api/announce', { text: 'Updated night', style: 'warning' }, token);
    assert.notEqual(again.data.announcement.id, posted.data.announcement.id);
    assert.equal((await send(base + '/api/announce')).data.announcement.text, 'Updated night');

    const cleared = await send(base + '/api/announce', { method: 'DELETE', headers: { Authorization: 'Bearer ' + token } });
    assert.equal(cleared.status, 200);
    assert.equal(cleared.data.announcement, null);
    assert.equal((await send(base + '/api/announce')).data.announcement, null);

    const noToken = await send(base + '/api/announce', { method: 'DELETE' });
    assert.equal(noToken.status, 401);
  });
});

test('admin login is refused when the password is not configured', async () => {
  await withServer({ password: '' }, async (base) => {
    const res = await jsonPost(base + '/api/announce/login', { password: 'anything' });
    assert.equal(res.status, 503);
    assert.match(res.data.error, /not configured/);
  });
});

test('a GitHub failure does not take down the public site', async () => {
  const store = createGitHubStore({
    token: 'test-token',
    fetch: async () => ({ status: 401, async text() { return '{"message":"Bad credentials"}'; } }),
    log: silent
  });
  await withServer({ store: store, password: 'test-password' }, async (base) => {
    const live = await send(base + '/api/announce');
    assert.equal(live.status, 200);
    assert.equal(live.data.announcement, null);
    const home = await send(base + '/');
    assert.equal(home.status, 200);
    assert.match(home.text, /DEMBY SOFTWARE SYSTEMS/);

    const login = await jsonPost(base + '/api/announce/login', { password: 'test-password' });
    const save = await jsonPost(base + '/api/announce', { text: 'Hello' }, login.data.token);
    assert.equal(save.status, 503);
    assert.equal(JSON.stringify(save.data).includes('test-token'), false);
    assert.match(save.data.error, /GitHub rejected the announcement token/);
  });
});

test('save errors do not echo internal messages', async () => {
  const store = {
    kind: 'memory',
    persistent: true,
    async read() { return null; },
    async write() {
      throw new Error('disk blew up token=super-secret');
    }
  };
  await withServer({ store: store }, async (base) => {
    const login = await jsonPost(base + '/api/announce/login', { password: 'test-password' });
    const save = await jsonPost(base + '/api/announce', { text: 'Hello' }, login.data.token);
    assert.equal(save.status, 503);
    assert.equal(save.data.error, 'Could not save the announcement.');
    assert.equal(save.text.includes('super-secret'), false);
  });
});

test('compile route and websocket relay still start', async () => {
  await withServer({}, async (base) => {
    const res = await send(base + '/compile', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{}'
    });
    assert.equal(res.status, 400);
    assert.match(res.text, /No code provided/);
  });

  const app = createApp({ password: 'test-password', store: createMemoryStore(), log: silent });
  const server = http.createServer(app);
  const wss = attach(server, { path: '/ws', pingInterval: 60_000, joinTimeout: 30_000 });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    const ws = new WebSocket('ws://127.0.0.1:' + server.address().port + '/ws');
    await new Promise((resolve, reject) => {
      ws.once('open', resolve);
      ws.once('error', reject);
    });
    ws.close();
  } finally {
    await new Promise((resolve) => {
      wss.flushClose(() => {
        if (typeof server.closeAllConnections === 'function') server.closeAllConnections();
        server.close(() => resolve());
      });
    });
  }
});
