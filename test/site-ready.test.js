'use strict';

const http = require('http');
const assert = require('assert');
const { createApp } = require('../server');
const { attach } = require('../lib/mp-server');
const app = createApp();
const server = http.createServer(app);
const wss = attach(server, { path: '/ws' });
app.locals.wss = wss;

const CLIENT = 'ca-pub-1234567890123456';
const PUB = 'pub-1234567890123456';
const SLOT_CONTENT = '1111111111';
const SLOT_FOOTER = '2222222222';

function request(port, method, path, body) {
  return new Promise(function (resolve, reject) {
    const req = http.request({
      hostname: '127.0.0.1',
      port: port,
      method: method,
      path: path,
      headers: body ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) } : {}
    }, function (res) {
      const chunks = [];
      res.on('data', function (chunk) { chunks.push(chunk); });
      res.on('end', function () {
        resolve({
          status: res.statusCode,
          headers: res.headers,
          body: Buffer.concat(chunks)
        });
      });
    });
    req.on('error', reject);
    if (body) req.write(body);
    req.end();
  });
}

function text(res) {
  return res.body.toString('utf8');
}

function assertNoAds(html, label) {
  assert.ok(!html.includes('adsbygoogle'), label + ' should not load AdSense');
  assert.ok(!html.includes('pagead2.googlesyndication.com'), label + ' should not reference the ad script');
  assert.ok(!html.includes('class="dss-ad'), label + ' should not render an ad slot');
}

function assertFooter(html, label) {
  const count = html.split('id="dss-footer"').length - 1;
  assert.strictEqual(count, 1, label + ' should have one footer');
  assert.ok(html.includes('href="/privacy.html">Privacy Policy</a>'), label + ' footer should link to the privacy policy');
  assert.ok(html.includes('href="/terms.html">Terms of Use</a>'), label + ' footer should link to the terms');
  assert.ok(html.includes('Darcy Demby / DembySoftwareSystems'), label + ' footer should name the site owner');
}

async function main() {
  delete process.env.ADSENSE_CLIENT_ID;
  delete process.env.ADSENSE_SLOT_CONTENT;
  delete process.env.ADSENSE_SLOT_FOOTER;

  await new Promise(function (resolve) {
    server.listen(0, '127.0.0.1', resolve);
  });
  const port = server.address().port;

  const home = await request(port, 'GET', '/');
  assert.strictEqual(home.status, 200);
  const homeHtml = text(home);
  assert.ok(homeHtml.includes('Open Aetherium IDE'));
  assert.ok(homeHtml.includes('Aetherium'));
  assert.ok(homeHtml.includes('ddemby424.github.io'));
  assert.ok(homeHtml.includes('href="/favicon.ico"'));
  assert.ok(homeHtml.includes('rel="privacy-policy"'));
  assert.ok(!homeHtml.includes('<!-- dss-ad:content -->'));
  assertNoAds(homeHtml, 'home');
  assertFooter(homeHtml, 'home');
  assert.ok(
    home.headers['content-security-policy'].includes('https://pagead2.googlesyndication.com'),
    'CSP should name the AdSense script host'
  );
  assert.ok(
    home.headers['content-security-policy'].includes('https://fundingchoicesmessages.google.com'),
    'CSP should allow the EEA/UK consent message'
  );
  assert.ok(home.headers['content-security-policy'].includes('https://googleads.g.doubleclick.net'));
  assert.ok(home.headers['content-security-policy'].includes('https://cdnjs.cloudflare.com'));
  assert.ok(home.headers['content-security-policy'].includes("'unsafe-inline'"));
  assert.strictEqual(home.headers['x-frame-options'], 'SAMEORIGIN');
  assert.strictEqual(home.headers['x-content-type-options'], 'nosniff');

  const adsOff = await request(port, 'GET', '/ads.txt');
  assert.strictEqual(adsOff.status, 404);
  assert.ok(!text(adsOff).includes('google.com'));

  const privacy = text(await request(port, 'GET', '/privacy.html'));
  assert.ok(privacy.includes('Privacy Policy'));
  assert.ok(privacy.includes('Third-party vendors, including Google, use cookies to serve ads based on'));
  assert.ok(privacy.includes('use of advertising cookies enables Google and its partners'));
  assert.ok(privacy.includes('https://www.google.com/settings/ads'));
  assert.ok(privacy.includes('Google Ads Settings'));
  assert.ok(privacy.includes('https://www.aboutads.info/choices'));
  assert.ok(privacy.includes('www.aboutads.info'));
  assert.ok(privacy.includes('>Analytics</h2>'));
  assert.ok(privacy.includes('TODO:'));
  assert.ok(privacy.includes('no contact email is set in this repository'));
  assert.ok(privacy.includes('Darcy Demby'));
  assert.ok(privacy.includes('DembySoftwareSystems'));
  assertFooter(privacy, 'privacy');
  assertNoAds(privacy, 'privacy');

  const terms = text(await request(port, 'GET', '/terms.html'));
  assert.ok(terms.includes('Terms of Use'));
  assert.ok(terms.includes('Darcy Demby'));
  assert.ok(terms.includes('href="/privacy.html"'));
  assert.ok(terms.includes('TODO:'));
  assert.ok(terms.includes('www.aboutads.info'));
  assertFooter(terms, 'terms');
  assertNoAds(terms, 'terms');

  const ide = text(await request(port, 'GET', '/ide.html'));
  assert.ok(ide.includes('CodeMirror.fromTextArea'));
  assert.ok(ide.includes("fetch('/compile'"));
  assert.ok(ide.includes('<div id="game">'));
  assertFooter(ide, 'ide');
  assertNoAds(ide, 'ide');

  const games = text(await request(port, 'GET', '/games/'));
  assert.ok(games.includes('location.replace'));
  assertFooter(games, 'games');
  assertNoAds(games, 'games');

  const robots = text(await request(port, 'GET', '/robots.txt'));
  assert.ok(robots.includes('Sitemap: https://dembysoftwaresystems.com/sitemap.xml'));
  assert.ok(robots.includes('Disallow: /compile'));
  assert.ok(robots.includes('Disallow: /ws'));

  const sitemap = text(await request(port, 'GET', '/sitemap.xml'));
  ['https://dembysoftwaresystems.com/', 'https://dembysoftwaresystems.com/ide.html', 'https://dembysoftwaresystems.com/privacy.html', 'https://dembysoftwaresystems.com/terms.html', 'https://dembysoftwaresystems.com/games/'].forEach(function (loc) {
    assert.ok(sitemap.includes('<loc>' + loc + '</loc>'), 'sitemap missing ' + loc);
  });

  const icon = await request(port, 'GET', '/favicon.ico');
  assert.strictEqual(icon.status, 200);
  assert.ok(icon.headers['content-type'].includes('image/'));
  assert.strictEqual(icon.body[0], 0);
  assert.strictEqual(icon.body[1], 0);
  assert.strictEqual(icon.body[2], 1);
  assert.strictEqual(icon.body[3], 0);
  const svg = await request(port, 'GET', '/favicon.svg');
  assert.strictEqual(svg.status, 200);
  assert.ok(text(svg).includes('<svg'));

  const missing = await request(port, 'POST', '/compile', '{}');
  assert.strictEqual(missing.status, 400);
  assert.ok(text(missing).includes('No code provided'));

  const escaped = await request(port, 'GET', '/%2e%2e/package.json');
  assert.notStrictEqual(escaped.status, 200);
  assert.ok(!text(escaped).includes('"dependencies"'));

  process.env.ADSENSE_CLIENT_ID = '"ca-pub-not-an-id"';
  const bad = await request(port, 'GET', '/');
  assertNoAds(text(bad), 'invalid client id');
  const badTxt = await request(port, 'GET', '/ads.txt');
  assert.strictEqual(badTxt.status, 404);

  process.env.ADSENSE_CLIENT_ID = CLIENT;
  delete process.env.ADSENSE_SLOT_CONTENT;
  delete process.env.ADSENSE_SLOT_FOOTER;

  const adsTxt = await request(port, 'GET', '/ads.txt');
  assert.strictEqual(adsTxt.status, 200);
  assert.ok(adsTxt.headers['content-type'].includes('text/plain'));
  assert.strictEqual(text(adsTxt), 'google.com, ' + PUB + ', DIRECT, f08c47fec0942fa0\n');

  const withAuto = text(await request(port, 'GET', '/'));
  assert.ok(withAuto.includes('https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=' + CLIENT));
  assert.ok(withAuto.includes('class="dss-ad dss-ad-content"'));
  assert.ok(withAuto.includes('class="dss-ad dss-ad-footer"'));
  assert.ok(withAuto.includes('data-ad-client="' + CLIENT + '"'));
  assert.ok(!withAuto.includes('data-ad-slot='), 'slot ids are optional');
  assert.strictEqual(withAuto.split('adsbygoogle.js').length - 1, 1, 'auto-ads script once');

  const ideOn = text(await request(port, 'GET', '/ide.html'));
  assertNoAds(ideOn, 'ide with ads enabled');
  assertFooter(ideOn, 'ide with ads enabled');
  assert.ok(ideOn.includes('<div id="game">'));

  const gamesOn = text(await request(port, 'GET', '/games/'));
  assertNoAds(gamesOn, 'games redirect');
  assertFooter(gamesOn, 'games redirect');

  const privacyOn = text(await request(port, 'GET', '/privacy.html'));
  assert.ok(privacyOn.includes('adsbygoogle.js?client=' + CLIENT));
  assert.ok(privacyOn.includes('dss-ad-content'));
  assert.ok(privacyOn.includes('dss-ad-footer'));

  process.env.ADSENSE_SLOT_CONTENT = SLOT_CONTENT;
  process.env.ADSENSE_SLOT_FOOTER = SLOT_FOOTER;
  const slotted = text(await request(port, 'GET', '/'));
  assert.ok(slotted.includes('data-ad-slot="' + SLOT_CONTENT + '"'));
  assert.ok(slotted.includes('data-ad-slot="' + SLOT_FOOTER + '"'));
  assert.strictEqual(slotted.split('data-ad-format="horizontal"').length - 1, 2);
  assert.ok(slotted.includes('data-full-width-responsive="false"'));
  assert.ok(slotted.includes('window.top!==window.self'));
  const ideSlotted = text(await request(port, 'GET', '/ide.html'));
  assert.ok(!ideSlotted.includes(SLOT_CONTENT));
  assert.ok(!ideSlotted.includes(SLOT_FOOTER));

  process.env.ADSENSE_SLOT_CONTENT = '123<script>';
  const ignored = text(await request(port, 'GET', '/terms.html'));
  assert.ok(!ignored.includes('123<script>'));
  assert.ok(!ignored.includes('data-ad-slot="123'));
  assert.ok(ignored.includes('data-ad-slot="' + SLOT_FOOTER + '"'));

  const WebSocket = require('ws');
  await new Promise(function (resolve, reject) {
    const ws = new WebSocket('ws://127.0.0.1:' + port + '/ws');
    ws.on('open', function () { ws.close(); resolve(); });
    ws.on('error', reject);
  });

  console.log('site-ready checks passed on port ' + port);
}

main().catch(function (err) {
  console.error(err);
  process.exitCode = 1;
}).finally(function () {
  try { wss.flushClose(); } catch (err) { /* already closing */ }
  server.close(function () {
    process.exit(process.exitCode || 0);
  });
});
