'use strict';

const assert = require('assert');
const http = require('http');
const test = require('node:test');
const { sketchError, redactOutput, createCompileGuard } = require('../lib/compile-guard');
const { originAllowed } = require('../lib/mp-server');
const { parseFeed, filterThisDay } = require('../lib/news');
const { createApp } = require('../server');

test('sketches cannot include server paths', () => {
  assert.equal(sketchError('#include "/etc/passwd"\n', 50000), 'That include path is not allowed.');
  assert.equal(sketchError('#include "../server.js"\n', 50000), 'That include path is not allowed.');
  assert.equal(sketchError('#include <bits/stdc++.h>\n', 50000), 'That include path is not allowed.');
  assert.equal(sketchError('#include <Arduino.h>\nvoid setup(){}\nvoid loop(){}\n', 50000), null);
  assert.equal(sketchError('', 50000), 'No code provided.');
});

test('compiler errors do not keep server paths', () => {
  const secret = '/agent/repos/demby-software-systems/build_123';
  const out = redactOutput('fatal error: ' + secret + '/sketch.ino:1:10: no such file', [secret]);
  assert.ok(!out.includes('/agent/repos'));
  assert.match(out, /\[build\]/);
});

test('compile guard caps rate and concurrency', () => {
  const guard = createCompileGuard({ maxConcurrent: 1, maxPerWindow: 1, windowMs: 60000 });
  assert.equal(guard.tryStart(), true);
  assert.equal(guard.tryStart(), false);
  guard.finish();
  assert.equal(guard.allow('203.0.113.5', 1000), true);
  assert.equal(guard.allow('203.0.113.5', 1500), false);
  assert.equal(guard.allow('203.0.113.9', 1500), true);
});

test('websocket origins are limited to this site and localhost', () => {
  assert.equal(originAllowed('https://evil.example', 'dembysoftwaresystems.com'), false);
  assert.equal(originAllowed('https://dembysoftwaresystems.com', 'dembysoftwaresystems.com'), true);
  assert.equal(originAllowed('http://localhost:3000', 'localhost:3000'), true);
  assert.equal(originAllowed(undefined, '127.0.0.1:3771'), true);
  assert.equal(originAllowed(undefined, 'dembysoftwaresystems.com'), false);
});

test('rss titles parse and computing events are filtered', () => {
  const items = parseFeed('<rss><channel><item><title>Kids&#8217; Console &#038; board</title><link>https://example.com/a</link><pubDate>Thu, 01 Jan 2026 00:00:00 GMT</pubDate></item></channel></rss>', 'Hackaday');
  assert.equal(items.length, 1);
  assert.equal(items[0].title, 'Kids’ Console & board');
  assert.equal(items[0].published, '1 Jan 2026');
  const day = filterThisDay({
    events: [
      { year: 1991, text: 'A free computer operating system kernel was announced.', pages: [] },
      { year: 1903, text: 'A bicycle race was held.', pages: [] }
    ]
  });
  assert.equal(day.length, 1);
  assert.equal(day[0].year, 1991);
});

test('compile route rejects a path include before running a compiler', async () => {
  const app = createApp({ compile: { timeoutMs: 200, maxPerWindow: 5, maxConcurrent: 1 } });
  const server = http.createServer(app);
  await new Promise(function (resolve) { server.listen(0, '127.0.0.1', resolve); });
  const port = server.address().port;
  try {
    const bad = await post(port, JSON.stringify({ code: '#include "/etc/passwd"\n', board: 'uno' }));
    assert.equal(bad.status, 400);
    assert.match(bad.body, /not allowed/);
    assert.ok(!bad.body.includes('/etc/passwd') || bad.body.includes('not allowed'));

    const config = await get(port, '/api/config');
    assert.equal(JSON.parse(config.body).clerkPublishableKey, null);

    const kids = await get(port, '/kids.html');
    assert.equal(kids.status, 200);
    assert.match(kids.body, /data-ad-child="true"/);
    assert.ok(!kids.body.includes('adsbygoogle'));

    const shop = await get(port, '/api/shop');
    const products = JSON.parse(shop.body);
    assert.equal(products.sample, true);
    assert.ok(products.disclosure.includes('Amazon Associate'));
    assert.ok(!products.products.some(function (item) { return /\$\d/.test(JSON.stringify(item)); }));
  } finally {
    await new Promise(function (resolve) { server.close(resolve); });
  }
});

function get(port, urlPath) {
  return request(port, 'GET', urlPath, null);
}

function post(port, body) {
  return request(port, 'POST', '/compile', body);
}

function request(port, method, urlPath, body) {
  return new Promise(function (resolve, reject) {
    const req = http.request({
      hostname: '127.0.0.1',
      port: port,
      path: urlPath,
      method: method,
      headers: body ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) } : {}
    }, function (res) {
      const chunks = [];
      res.on('data', function (c) { chunks.push(c); });
      res.on('end', function () {
        resolve({ status: res.statusCode, body: Buffer.concat(chunks).toString('utf8') });
      });
    });
    req.on('error', reject);
    if (body) req.write(body);
    req.end();
  });
}
