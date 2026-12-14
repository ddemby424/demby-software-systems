'use strict';

const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { FEEDS, parseFeed, createNews } = require('../lib/news');
const {
  MAX_ARCHIVE,
  MAX_PUBLIC,
  DEFAULT_REFRESH_MS,
  allTakeLines,
  makeTake,
  canonicalUrl,
  storyId,
  mergeArchive,
  resolveOrigin,
  resolveRefreshMs,
  renderRss,
  renderStory
} = require('../lib/news-wire');
const {
  createMemoryNewsStore,
  createFileNewsStore,
  createGitHubNewsStore,
  createNewsStoreFromEnv
} = require('../lib/news-store');
const { createApp } = require('../server');

const silent = { log() {}, warn() {}, error() {} };
const HOUR = 60 * 60 * 1000;
const BANNED = /didn.t write|did not write|not written|disclaimer|auto-generated|ai-generated|as an ai|i didn't/i;

function xmlResponse(xml) {
  return {
    ok: true,
    status: 200,
    async text() { return xml; },
    async json() { throw new Error('not json'); }
  };
}

function jsonResponse(body, ok) {
  return {
    ok: ok !== false,
    status: ok === false ? 500 : 200,
    async text() { return JSON.stringify(body); },
    async json() { return body; }
  };
}

function itemXml(title, link) {
  return '<item><title>' + title + '</title><link>' + link + '</link>' +
    '<pubDate>Mon, 14 Dec 2026 12:00:58 +0000</pubDate></item>';
}

function wikiEvents() {
  return {
    events: [1, 2, 3].map(function (n) {
      return {
        year: 1990 + n,
        text: 'A computer event number ' + n + ' ZXCVBN-THISDAY.',
        pages: [{ content_urls: { desktop: { page: 'https://en.wikipedia.org/wiki/Computing' } } }]
      };
    })
  };
}

function fakeFetch(state) {
  return async function (url) {
    state.calls.push(String(url));
    if (String(url).indexOf('wikipedia.org') !== -1) {
      if (state.fail) return jsonResponse({}, false);
      return jsonResponse(wikiEvents());
    }
    const feed = FEEDS.find(function (entry) { return entry.url === String(url); });
    if (!feed) return jsonResponse({}, false);
    if (state.fail) return { ok: false, status: 503, async text() { return ''; }, async json() { return {}; } };
    const rows = state.items[feed.source] || [];
    return xmlResponse('<rss><channel>' + rows.map(function (row) {
      return itemXml(row.title, row.link);
    }).join('') + '</channel></rss>');
  };
}

function listen(app) {
  const server = http.createServer(app);
  return new Promise(function (resolve) {
    server.listen(0, '127.0.0.1', function () { resolve(server); });
  });
}

function get(port, urlPath, headers) {
  return new Promise(function (resolve, reject) {
    const req = http.request({
      hostname: '127.0.0.1',
      port: port,
      path: urlPath,
      method: 'GET',
      headers: headers || {}
    }, function (res) {
      const chunks = [];
      res.on('data', function (chunk) { chunks.push(chunk); });
      res.on('end', function () {
        resolve({
          status: res.statusCode,
          headers: res.headers,
          body: Buffer.concat(chunks).toString('utf8')
        });
      });
    });
    req.on('error', reject);
    req.end();
  });
}

function assertXml(xml) {
  const res = spawnSync('python3', ['-c', [
    'import sys, xml.etree.ElementTree as ET',
    'root = ET.fromstring(sys.stdin.read())',
    'assert root.tag == "rss"',
    'channel = root.find("channel")',
    'assert channel.findtext("title")',
    'assert channel.findtext("link")',
    'assert channel.findtext("description")',
    'for item in channel.findall("item"):',
    '    assert item.findtext("title")',
    '    assert item.findtext("link")',
    '    assert item.findtext("guid")',
    '    assert item.findtext("description")',
    '    assert item.findtext("pubDate")'
  ].join('\n')], { input: xml, encoding: 'utf8' });
  assert.equal(res.status, 0, res.stderr || res.stdout);
}

function itemBlocks(rss) {
  return rss.split('<item>').slice(1).map(function (block) { return block.split('</item>')[0]; });
}

test('takes are stable one-liners from templates', () => {
  const lines = allTakeLines();
  assert.ok(lines.length > 20);
  lines.forEach(function (line) {
    assert.equal(line.split('\n').length, 1);
    assert.ok(line.length >= 20 && line.length <= 120, line);
    assert.doesNotMatch(line, BANNED);
    assert.equal(line.includes('http'), false);
    assert.equal(line.includes('Darcy'), false);
  });
  const title = 'Raspberry Pi 5 case drops';
  const url = 'https://example.com/pi';
  assert.equal(makeTake(title, 'Raspberry Pi', url), makeTake(title, 'Raspberry Pi', url));
  assert.match(makeTake(title, 'Raspberry Pi', url), /Pi|microSD|GPIO|Boot media/i);
  assert.match(makeTake('Town council budget vote results', 'Hacker News', 'https://example.com/hn'), /front-page|Hacker News|details/i);
  assert.match(makeTake('New AI model for laptops', 'Hackaday', 'https://example.com/ai'), /model|gadget|hardware|board|bench/i);
  const mins = resolveRefreshMs(undefined, {});
  assert.equal(mins, DEFAULT_REFRESH_MS);
  assert.equal(resolveRefreshMs(undefined, { NEWS_REFRESH_MINUTES: '15' }), 60 * 60 * 1000);
  assert.equal(resolveRefreshMs(undefined, { NEWS_REFRESH_MINUTES: '90' }), 90 * 60 * 1000);
  assert.equal(resolveRefreshMs(undefined, { NEWS_REFRESH_MINUTES: '180' }), 120 * 60 * 1000);
  assert.equal(resolveRefreshMs(undefined, { NEWS_REFRESH_MINUTES: 'nope' }), DEFAULT_REFRESH_MS);
  assert.equal(resolveOrigin(undefined, {}), 'https://dembysoftwaresystems.com');
  assert.equal(resolveOrigin('http://evil.example', {}), 'https://dembysoftwaresystems.com');
  assert.equal(resolveOrigin('http://localhost:3000', {}), 'http://localhost:3000');
  assert.equal(resolveOrigin('https://www.dembysoftwaresystems.com/news', {}), 'https://www.dembysoftwaresystems.com');
});

test('canonical urls collapse tracking parameters and ids stay stable', () => {
  const a = canonicalUrl('https://Example.com/a/?utm_source=rss&b=1#comments');
  const b = canonicalUrl('https://example.com/a?b=1');
  assert.equal(a, b);
  assert.equal(storyId(a), storyId(b));
  assert.match(storyId(a), /^[a-f0-9]{12}$/);
  assert.equal(canonicalUrl('javascript:alert(1)'), '');
  const long = 'Pi 5 case drops today for sure';
  const merged = mergeArchive([], [
    { title: long, url: 'https://example.com/pi?utm_campaign=1', source: 'Hackaday', publishedAt: '2026-12-14T12:00:58.000Z' },
    { title: long, url: 'https://example.com/other', source: 'Hacker News', publishedAt: '2026-12-14T12:00:58.000Z' },
    { title: 'ESP32 board with a battery', url: 'https://example.com/esp', source: 'Adafruit', publishedAt: '2026-12-14T13:00:00.000Z' }
  ], '2026-12-14T15:00:00.000Z');
  assert.equal(merged.length, 2);
  assert.deepEqual(merged.map(function (item) { return item.url; }).sort(), [
    'https://example.com/esp',
    'https://example.com/pi'
  ]);
  const again = mergeArchive(merged, [
    { title: 'Changed title should not replace', url: 'https://example.com/esp?ref=rss', source: 'Adafruit', publishedAt: '2026-12-14T13:00:00.000Z' }
  ], '2026-12-14T16:00:00.000Z');
  assert.equal(again.length, 2);
  const kept = again.find(function (item) { return item.url === 'https://example.com/esp'; });
  assert.equal(kept.firstSeen, '2026-12-14T15:00:00.000Z');
  assert.equal(kept.take, merged.find(function (item) { return item.id === kept.id; }).take);
});

test('archive keeps a bounded recent list', () => {
  const incoming = [];
  for (let i = 0; i < 40; i++) {
    incoming.push({
      title: 'Sensor project number ' + i + ' on the bench',
      url: 'https://example.com/board-' + i,
      source: 'Hackaday',
      publishedAt: new Date(Date.UTC(2026, 0, 1, 0, i)).toISOString()
    });
  }
  const merged = mergeArchive([], incoming, '2026-12-14T00:00:00.000Z');
  assert.equal(merged.length, MAX_ARCHIVE);
  assert.ok(MAX_PUBLIC < MAX_ARCHIVE);
});

test('rss and story html escape text and point at this site', () => {
  const item = {
    id: 'abc123def456',
    title: 'Tom & Jerry </title><script>alert(1)</script>',
    url: 'https://upstream.example/hotplate',
    source: 'Hackaday',
    publishedAt: '2026-12-14T12:00:58.000Z',
    firstSeen: '2026-12-14T12:00:58.000Z',
    take: 'A & B bench note'
  };
  const rss = renderRss([item], 'https://dembysoftwaresystems.com', Date.parse('2026-12-14T15:00:00Z'), 90);
  assertXml(rss);
  assert.match(rss, /<link>https:\/\/dembysoftwaresystems.com\/news\/abc123def456<\/link>/);
  assert.match(rss, /<guid isPermaLink="true">https:\/\/dembysoftwaresystems.com\/news\/abc123def456<\/guid>/);
  assert.equal(rss.includes('upstream.example'), false);
  assert.match(rss, /Tom &amp; Jerry/);
  assert.match(rss, /A &amp; B bench note/);
  assert.equal((rss.match(/<script/g) || []).length, 0);
  assert.doesNotMatch(rss, BANNED);
  const html = renderStory(item, 'https://dembysoftwaresystems.com');
  assert.match(html, /rel="canonical" href="https:\/\/dembysoftwaresystems.com\/news\/abc123def456"/);
  assert.match(html, /property="og:url" content="https:\/\/dembysoftwaresystems.com\/news\/abc123def456"/);
  assert.match(html, /href="https:\/\/upstream\.example\/hotplate"/);
  assert.match(html, /Hackaday/);
  assert.match(html, /A &amp; B bench note/);
  assert.equal((html.match(/<script/g) || []).length, 0);
  assert.match(html, /dss-ad:content/);
});

test('source dates with numeric offsets still parse', () => {
  const items = parseFeed(
    '<rss><channel><item><title>Hotplate</title><link>https://example.com/a</link>' +
    '<pubDate>Mon, 14 Dec 2026 12:00:58 +0000</pubDate></item></channel></rss>',
    'Hackaday'
  );
  assert.equal(items[0].publishedAt, '2026-12-14T12:00:58.000Z');
  assert.equal(items[0].published, '14 Dec 2026');
});

test('feeds, story pages, and the news page stay on this site', async () => {
  const state = {
    calls: [],
    fail: false,
    items: {
      Hackaday: [
        { title: 'Tom &amp; Jerry board', link: 'https://upstream.example/hotplate?utm_source=rss' },
        { title: 'Tom &amp; Jerry board', link: 'https://upstream.example/hotplate?utm_campaign=2' }
      ],
      Adafruit: [
        { title: 'ESP32 board with a battery', link: 'https://upstream.example/esp' }
      ]
    }
  };
  const news = createNews({
    fetch: fakeFetch(state),
    ttlMs: 90 * HOUR / 60,
    log: silent,
    store: createMemoryNewsStore()
  });
  const app = createApp({ news: news, log: silent });
  const server = await listen(app);
  const port = server.address().port;
  try {
    const t0 = Date.now();
    const [first, second] = await Promise.all([news.load(t0), news.load(t0)]);
    assert.equal(first, second);
    assert.equal(state.calls.length, FEEDS.length + 1);

    const page = await get(port, '/news.html');
    assert.equal(page.status, 200);
    assert.match(page.body, /rel="alternate" type="application\/rss\+xml"/);
    assert.match(page.body, /href="\/feed\.xml"/);
    assert.match(page.body, /item\.path/);
    assert.doesNotMatch(page.body, /15 minutes/);
    assert.doesNotMatch(page.body, /leaves this site/);

    const kids = await get(port, '/kids.html');
    assert.equal(kids.status, 200);
    assert.doesNotMatch(kids.body, /application\/rss\+xml/);
    const course = await get(port, '/learn/');
    assert.equal(course.status, 200);
    assert.match(course.body, /Electronics|Ohm|safety|Learn/i);

    const rssRes = await get(port, '/feed.xml', { Host: 'evil.example' });
    assert.equal(rssRes.status, 200);
    assert.match(rssRes.headers['content-type'], /application\/rss\+xml/);
    assert.match(rssRes.headers['x-robots-tag'], /noindex/);
    assert.equal(rssRes.body.includes('evil.example'), false);
    assert.equal(rssRes.body.includes('upstream.example'), false);
    assert.equal(rssRes.body.includes('ZXCVBN-THISDAY'), false);
    assert.equal(rssRes.body.includes('wikipedia.org'), false);
    assertXml(rssRes.body);
    const blocks = itemBlocks(rssRes.body);
    assert.equal(blocks.length, 2);
    blocks.forEach(function (block) {
      const link = /<link>([^<]+)<\/link>/.exec(block)[1];
      const guid = /<guid[^>]*>([^<]+)<\/guid>/.exec(block)[1];
      const description = /<description>([^<]*)<\/description>/.exec(block)[1];
      assert.equal(link, guid);
      assert.match(link, /^https:\/\/dembysoftwaresystems\.com\/news\/[a-f0-9]{12}$/);
      assert.equal(description.includes('http'), false);
      assert.equal(block.includes('upstream.example'), false);
      assert.match(description, / · /);
    });

    const api = await get(port, '/api/news');
    const data = JSON.parse(api.body);
    assert.equal(data.refreshMinutes, 90);
    assert.equal(data.items.length, 2);
    assert.equal(data.thisDaySource, 'wikipedia');
    assert.match(JSON.stringify(data.thisDay), /ZXCVBN-THISDAY/);
    data.items.forEach(function (item) {
      assert.match(item.path, /^\/news\/[a-f0-9]{12}$/);
      assert.match(item.url, /^https:\/\/upstream\.example\//);
      assert.equal(item.url.includes('utm_'), false);
      assert.ok(item.take);
      assert.doesNotMatch(item.take, BANNED);
    });
    const jerry = data.items.find(function (item) { return item.title.indexOf('Jerry') !== -1; });
    assert.equal(jerry.title, 'Tom & Jerry board');

    const story = await get(port, jerry.path);
    assert.equal(story.status, 200);
    assert.match(story.headers['content-type'], /html/);
    assert.match(story.body, /Tom &amp; Jerry board/);
    assert.match(story.body, /href="https:\/\/upstream\.example\/hotplate"/);
    assert.match(story.body, /rel="canonical" href="https:\/\/dembysoftwaresystems\.com\/news\/[a-f0-9]{12}"/);
    assert.match(story.body, /id="dss-footer"/);
    assert.match(story.body, /\/announce\.js/);
    assert.equal(story.body.includes('adsbygoogle'), false);
    assert.equal((story.body.match(/<script/g) || []).length > 0, true);
    assert.equal(story.body.includes('<script>alert'), false);
    assert.match(story.body, /application\/rss\+xml/);
    assert.doesNotMatch(story.body, /didn.t write|not written by|disclaimer/i);

    const missing = await get(port, '/news/aaaaaaaaaaaa');
    assert.equal(missing.status, 404);
    assert.match(missing.body, /not on the list/);
    const weird = await get(port, '/news/not-an-id');
    assert.equal(weird.status, 404);
    assert.equal(weird.body.includes('"dependencies"'), false);

    const json = JSON.parse((await get(port, '/feed.json')).body);
    assert.equal(json.version, 'https://jsonfeed.org/version/1.1');
    json.items.forEach(function (item) {
      assert.match(item.url, /^https:\/\/dembysoftwaresystems\.com\/news\//);
      assert.equal(item.id, item.url);
      assert.match(item.external_url, /^https:\/\/upstream\.example\//);
      assert.equal(item.content_text.includes('http'), false);
    });

    const before = state.calls.length;
    await news.load(t0 + 30 * 60 * 1000);
    assert.equal(state.calls.length, before);
    state.items.Hackaday.push({ title: 'Fresh Pi 5 case', link: 'https://upstream.example/pi-case' });
    await news.load(t0 + 91 * 60 * 1000);
    assert.ok(state.calls.length > before);
    const later = await news.load(t0 + 91 * 60 * 1000);
    assert.equal(later.body.items.length, 3);
    assert.equal(later.body.items[0].title, 'Fresh Pi 5 case');
  } finally {
    news.stop();
    await new Promise(function (resolve) { server.close(resolve); });
  }
});

test('a failed refresh retries sooner than the normal interval and keeps a valid feed', async () => {
  const state = { calls: [], fail: true, items: {} };
  const news = createNews({
    fetch: fakeFetch(state),
    ttlMs: 90 * 60 * 1000,
    log: silent,
    store: createMemoryNewsStore()
  });
  const first = await news.load(0);
  assert.equal(first.body.items.length, 0);
  assert.match(first.rss, /<channel>/);
  assertXml(first.rss);
  const n = state.calls.length;
  await news.load(9 * 60 * 1000);
  assert.equal(state.calls.length, n);
  await news.load(11 * 60 * 1000);
  assert.ok(state.calls.length > n);
});

test('a saved archive survives a new process and does not rewrite takes', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dss-news-'));
  const file = path.join(dir, 'news-archive.json');
  const store = createFileNewsStore(file, { log: silent });
  const id = storyId(canonicalUrl('https://upstream.example/kept'));
  await store.save({
    savedAt: '2026-12-01T00:00:00.000Z',
    items: [{
      id: id,
      title: 'Kept sensor project on the bench',
      url: 'https://upstream.example/kept',
      source: 'Hackaday',
      publishedAt: '2026-12-01T00:00:00.000Z',
      firstSeen: '2026-12-01T00:00:00.000Z',
      take: 'STORED & TAKE'
    }]
  });
  const state = {
    calls: [],
    fail: false,
    items: {
      Hackaday: [
        { title: 'Kept sensor project on the bench', link: 'https://upstream.example/kept' },
        { title: 'Brand new hotplate enclosure', link: 'https://upstream.example/new-hotplate' }
      ]
    }
  };
  const news = createNews({
    fetch: fakeFetch(state),
    ttlMs: 90 * 60 * 1000,
    log: silent,
    store: store
  });
  const snap = await news.load(Date.parse('2026-12-14T00:00:00Z'));
  const kept = snap.body.items.find(function (item) { return item.id === id; });
  assert.ok(kept);
  assert.equal(kept.take, 'STORED & TAKE');
  assert.match(snap.rss, /STORED &amp; TAKE/);
  const fresh = snap.body.items.find(function (item) { return item.title.indexOf('hotplate') !== -1; });
  assert.ok(fresh);
  assert.notEqual(fresh.take, 'STORED & TAKE');
  const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
  assert.equal(raw.items.length, 2);
  assert.equal(raw.items.find(function (item) { return item.id === id; }).take, 'STORED & TAKE');

  const again = createNews({
    fetch: fakeFetch({ calls: [], fail: false, items: { Hackaday: state.items.Hackaday } }),
    ttlMs: 90 * 60 * 1000,
    log: silent,
    store: createFileNewsStore(file, { log: silent })
  });
  const second = await again.load(Date.parse('2026-12-14T02:00:00Z'));
  const still = second.body.items.find(function (item) { return item.id === id; });
  assert.equal(still.take, 'STORED & TAKE');
  assert.equal(still.path, '/news/' + id);
});

test('public feed is capped and preloaded takes are kept', async () => {
  const items = [];
  for (let i = 0; i < 30; i++) {
    const url = 'https://example.com/p-' + i;
    items.push({
      id: storyId(canonicalUrl(url)),
      title: 'Sensor project ' + i,
      url: url,
      source: 'Hackaday',
      publishedAt: new Date(Date.UTC(2026, 0, 1, 0, i)).toISOString(),
      firstSeen: new Date(Date.UTC(2026, 0, 2, 0, i)).toISOString(),
      take: 'STORED-TAKE-LINE'
    });
  }
  const store = createMemoryNewsStore();
  await store.save({ items: items, savedAt: '2026-12-01T00:00:00.000Z' });
  const state = { calls: [], fail: false, items: { Hackaday: [{ title: 'Sensor project 0', link: 'https://example.com/p-0' }] } };
  const news = createNews({
    fetch: fakeFetch(state),
    ttlMs: 90 * 60 * 1000,
    log: silent,
    store: store
  });
  const snap = await news.load(Date.parse('2026-12-14T00:00:00Z'));
  assert.equal(snap.body.items.length, MAX_PUBLIC);
  assert.equal(itemBlocks(snap.rss).length, MAX_PUBLIC);
  assert.equal(snap.body.items.filter(function (item) { return item.take === 'STORED-TAKE-LINE'; }).length, MAX_PUBLIC);
});

test('timer can be stopped', () => {
  const news = createNews({
    fetch: async function () { throw new Error('should not be called'); },
    log: silent,
    ttlMs: 60 * 60 * 1000,
    store: createMemoryNewsStore()
  });
  news.start();
  news.stop();
  news.stop();
});

test('github storage writes the archive beside announcements and not onto main', async () => {
  const calls = [];
  let branchReady = false;
  const fetchImpl = async function (url, opts) {
    assert.equal(String(url).startsWith('https://api.github.com/'), true);
    assert.equal(String(url).includes('test-token'), false);
    const pathname = new URL(url).pathname;
    const body = opts.body ? JSON.parse(opts.body) : null;
    calls.push({ method: opts.method, pathname: pathname, body: body, auth: opts.headers.Authorization });
    if (opts.method === 'GET' && pathname.endsWith('/git/ref/heads/announce-data')) {
      return { status: branchReady ? 200 : 404, async text() { return JSON.stringify(branchReady ? { object: { sha: 'branchsha' } } : { message: 'missing' }); } };
    }
    if (opts.method === 'GET' && pathname.endsWith('/git/ref/heads/main')) {
      return { status: 200, async text() { return JSON.stringify({ object: { sha: 'mainsha' } }); } };
    }
    if (opts.method === 'POST' && pathname.endsWith('/git/refs')) {
      branchReady = true;
      return { status: 201, async text() { return '{}'; } };
    }
    if (opts.method === 'GET' && pathname.indexOf('/contents/news-archive.json') !== -1) {
      return { status: 404, async text() { return JSON.stringify({ message: 'missing' }); } };
    }
    if (opts.method === 'PUT' && pathname.endsWith('/contents/news-archive.json')) {
      return { status: 201, async text() { return '{}'; } };
    }
    return { status: 500, async text() { return '{"message":"unexpected"}'; } };
  };
  const store = createGitHubNewsStore({
    token: 'test-token',
    fetch: fetchImpl,
    log: silent
  });
  assert.equal(store.persistent, true);
  assert.equal(store.path, 'news-archive.json');
  const loaded = await store.load();
  assert.deepEqual(loaded.items, []);
  await store.save({ savedAt: '2026-12-14T00:00:00.000Z', items: [{ id: 'abc123def456', title: 'Hi' }] });
  const create = calls.find(function (call) { return call.method === 'POST'; });
  assert.equal(create.body.ref, 'refs/heads/announce-data');
  assert.equal(create.body.sha, 'mainsha');
  const put = calls.find(function (call) { return call.method === 'PUT'; });
  assert.equal(put.body.branch, 'announce-data');
  assert.equal(put.pathname.includes('announcement.json'), false);
  assert.equal(JSON.stringify(put.body).includes('test-token'), false);
  assert.equal(put.auth, 'Bearer test-token');
  const saved = JSON.parse(Buffer.from(put.body.content, 'base64').toString('utf8'));
  assert.equal(saved.items[0].title, 'Hi');

  const lines = [];
  const log = {
    log: function () { lines.push(Array.from(arguments).join(' ')); },
    warn: function () { lines.push(Array.from(arguments).join(' ')); },
    error: function () { lines.push(Array.from(arguments).join(' ')); }
  };
  const memory = createNewsStoreFromEnv({
    ANNOUNCE_GITHUB_TOKEN: 'secret-token-value',
    NEWS_GITHUB_BRANCH: 'main',
    ANNOUNCE_GITHUB_BASE: 'main'
  }, {
    log: log,
    fetch: async function () { throw new Error('should not fetch'); }
  });
  assert.equal(memory.kind, 'memory');
  assert.equal(memory.persistent, false);
  const clash = createNewsStoreFromEnv({
    ANNOUNCE_GITHUB_TOKEN: 'secret-token-value',
    NEWS_GITHUB_PATH: 'announcement.json'
  }, {
    log: log,
    fetch: async function () { throw new Error('should not fetch'); }
  });
  assert.equal(clash.kind, 'memory');
  const inside = createNewsStoreFromEnv({
    NEWS_ARCHIVE_FILE: path.join(__dirname, '..', 'public', 'news-archive.json')
  }, { log: log });
  assert.equal(inside.kind, 'memory');
  assert.equal(lines.join('\n').includes('secret-token-value'), false);

  const denied = createGitHubNewsStore({
    token: 'test-token',
    fetch: async function () {
      return { status: 401, async text() { return '{"message":"nope"}'; } };
    },
    log: silent
  });
  assert.equal(await denied.load(), null);
});
