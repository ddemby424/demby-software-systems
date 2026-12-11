'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const http = require('http');
const { spawn } = require('child_process');
const test = require('node:test');

const root = path.join(__dirname, '..');

function read(rel) {
  return fs.readFileSync(path.join(root, rel), 'utf8');
}

function lin(c) {
  const x = c / 255;
  return x <= 0.04045 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4);
}

function lum(hex) {
  const h = hex.replace('#', '');
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

function contrast(a, b) {
  const L1 = lum(a);
  const L2 = lum(b);
  const hi = Math.max(L1, L2);
  const lo = Math.min(L1, L2);
  return (hi + 0.05) / (lo + 0.05);
}

test('home page matches the approved dashboard', () => {
  const html = read('public/index.html');
  assert.match(html, /Build, Code &amp; Simulate Hardware in Your Browser/);
  assert.match(html, /Open Aetherium IDE/);
  assert.match(html, /Explore Projects/);
  assert.match(html, /RetroEngine Games/);
  assert.match(html, /Maker Shop/);
  assert.match(html, /Kids STEM Corner/);
  assert.match(html, /pico\.min\.css/);
  assert.match(html, /theme\.css/);
  assert.match(html, /dss-ad:content/);
  assert.doesNotMatch(html, /⚙/);
  assert.doesNotMatch(html, /#F2CC8F|#8B5A2B|#C29B6E|#A67C52/i);
});

test('Pico is the vendored MIT stylesheet and the theme overrides it', () => {
  const pico = read('public/vendor/pico.min.css');
  assert.match(pico, /Pico CSS/);
  assert.match(pico, /Licensed under MIT/);
  const theme = read('public/theme.css');
  assert.match(theme, /--dss-gold/);
  assert.match(theme, /--pico-primary-background/);
  for (const sel of ['.dss-announce', '#dss-footer', '.dss-ad', '.contact-todo', 'body[data-mode]']) {
    assert.ok(theme.includes(sel), 'missing ' + sel);
  }
});

test('favicon is a chip, not a gear', () => {
  const svg = read('public/favicon.svg');
  assert.match(svg, /chip/i);
  assert.match(svg, /<rect/);
  assert.doesNotMatch(svg, /rotate\(45\)/);
  assert.ok(fs.statSync(path.join(root, 'public/favicon.ico')).size > 100);
});

test('public pages drop the steampunk palette', () => {
  const files = ['public/index.html', 'public/ide.html', 'public/games/index.html', 'public/theme.css'];
  const banned = /#F2CC8F|#8B5A2B|#C29B6E|#A67C52|#4a3017|⚙/i;
  files.forEach((rel) => {
    assert.doesNotMatch(read(rel), banned, rel);
  });
  assert.match(read('public/ide.html'), /theme\.css/);
  assert.match(read('public/ide.html'), /data-mode/);
});

test('key colors meet WCAG AA', () => {
  const pairs = [
    ['#e8eef4', '#0c1624'],
    ['#c5d0da', '#0c1624'],
    ['#1b1404', '#e4b53c'],
    ['#f7f9fb', '#0a241c'],
    ['#b7c3ce', '#070d18']
  ];
  pairs.forEach(([fg, bg]) => {
    const ratio = contrast(fg, bg);
    assert.ok(ratio >= 4.5, fg + ' on ' + bg + ' is ' + ratio.toFixed(2));
  });
});

test('server still serves the dashboard and rejects an empty compile', async () => {
  const port = 3765;
  const child = spawn(process.execPath, ['server.js'], {
    cwd: root,
    env: Object.assign({}, process.env, { PORT: String(port) }),
    stdio: 'ignore'
  });
  try {
    await new Promise((resolve, reject) => {
      const start = Date.now();
      const ping = () => {
        const req = http.get({ hostname: '127.0.0.1', port, path: '/' }, (res) => {
          res.resume();
          resolve();
        });
        req.on('error', () => {
          if (Date.now() - start > 4000) reject(new Error('server did not start'));
          else setTimeout(ping, 80);
        });
      };
      ping();
    });

    const home = await get(port, '/');
    assert.equal(home.status, 200);
    assert.match(home.body, /Open Aetherium IDE/);
    assert.match(home.body, /theme\.css/);

    const ide = await get(port, '/ide.html');
    assert.equal(ide.status, 200);
    assert.match(ide.body, /CodeMirror/);
    assert.match(ide.body, /theme\.css/);

    const empty = await request(port, 'POST', '/compile', '{}');
    assert.equal(empty.status, 400);
  } finally {
    child.kill('SIGTERM');
  }
});

function get(port, urlPath) {
  return request(port, 'GET', urlPath, null);
}

function request(port, method, urlPath, body) {
  return new Promise((resolve, reject) => {
    const req = http.request({ hostname: '127.0.0.1', port, path: urlPath, method, headers: body ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) } : {} }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => resolve({ status: res.statusCode, body: Buffer.concat(chunks).toString('utf8') }));
    });
    req.on('error', reject);
    if (body) req.write(body);
    req.end();
  });
}
