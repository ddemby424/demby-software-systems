'use strict';

const express = require('express');
const cors = require('cors');
const { exec } = require('child_process');
const fs = require('fs');
const path = require('path');
const http = require('http');
const { attach } = require('./lib/mp-server');
const { mountAnnounce } = require('./lib/announce');
const { securityHeaders } = require('./lib/headers');
const { createAdsMiddleware, newsletterUrl, transformHtml } = require('./lib/adsense');
const { createCompileGuard, redactOutput, clientIp } = require('./lib/compile-guard');
const { createNews } = require('./lib/news');
const { createNewsStoreFromEnv } = require('./lib/news-store');

const publicDir = path.join(__dirname, 'public');
const shopFile = path.join(publicDir, 'data', 'shop.json');

const BOARDS = {
  uno: { fqbn: 'arduino:avr:uno', download: 'firmware.hex' },
  esp32devkit: { fqbn: 'esp32:esp32:esp32', download: 'firmware.bin' }
};

function corsOrigin(origin, callback) {
  if (!origin) return callback(null, true);
  let url;
  try { url = new URL(origin); } catch (e) { return callback(null, false); }
  const host = url.hostname.toLowerCase();
  const ok = url.protocol === 'http:' || url.protocol === 'https:';
  const allowed = host === 'dembysoftwaresystems.com' || host === 'www.dembysoftwaresystems.com' ||
    host === 'localhost' || host === '127.0.0.1';
  callback(null, ok && allowed);
}

function clerkPublicKey() {
  const pk = String(process.env.CLERK_PUBLISHABLE_KEY || '').trim();
  const sk = String(process.env.CLERK_SECRET_KEY || '').trim();
  if (pk.indexOf('pk_') !== 0 || sk.indexOf('sk_') !== 0) return null;
  return pk;
}

function readShop() {
  const raw = JSON.parse(fs.readFileSync(shopFile, 'utf8'));
  const tag = String(process.env.AMAZON_ASSOC_TAG || '').trim();
  const tagOk = /^[A-Za-z0-9]{2,20}-[0-9]{2}$/.test(tag);
  const products = (raw.products || []).map(function (item) {
    let url = item.url;
    if (tagOk && url) {
      const parsed = new URL(url);
      parsed.searchParams.set('tag', tag);
      url = parsed.href;
    }
    return {
      name: item.name,
      image: item.image,
      blurb: item.blurb,
      category: item.category,
      url: url,
      sample: !!item.sample
    };
  });
  return {
    sample: true,
    tagConfigured: tagOk,
    disclosure: 'As an Amazon Associate, Demby Software Systems earns from qualifying purchases.',
    products: products
  };
}

function createApp(options) {
  options = options || {};
  const env = options.env || process.env;
  const app = express();
  const guard = options.compileGuard || createCompileGuard(options.compile);
  const news = options.news || createNews({
    fetch: options.fetch,
    ttlMs: options.newsTtlMs,
    store: options.newsStore,
    origin: options.siteOrigin,
    env: env,
    log: options.log
  });

  app.set('trust proxy', 1);
  app.locals.wss = null;
  app.use(cors({ origin: corsOrigin }));
  app.use(express.json({ limit: options.jsonLimit || '64kb' }));
  app.use(securityHeaders);
  app.use('/admin', function (req, res, next) {
    res.set('X-Robots-Tag', 'noindex, nofollow');
    res.set('Cache-Control', 'private, no-store');
    next();
  });
  mountAnnounce(app, options);
  app.use(createAdsMiddleware(publicDir));

  app.get('/api/config', function (req, res) {
    const previous = process.env;
    res.json({
      clerkPublishableKey: (function () {
        const pk = String(env.CLERK_PUBLISHABLE_KEY || '').trim();
        const sk = String(env.CLERK_SECRET_KEY || '').trim();
        if (pk.indexOf('pk_') !== 0 || sk.indexOf('sk_') !== 0) return null;
        return pk;
      })(),
      newsletterUrl: newsletterUrl(env) || null
    });
    void previous;
  });

  function sendFeed(res, body, type) {
    res.status(200);
    res.set('Content-Type', type);
    res.set('Cache-Control', 'public, max-age=300');
    res.set('X-Robots-Tag', 'noindex');
    res.send(body);
  }

  function sendMissingStory(res) {
    res.status(404);
    res.set('Cache-Control', 'no-store');
    res.set('X-Robots-Tag', 'noindex');
    res.type('html').send(transformHtml(news.missingHtml(), '/news/missing'));
  }

  app.get('/api/news', function (req, res) {
    news.load(Date.now()).then(function (cached) {
      res.set('Cache-Control', 'public, max-age=300');
      res.json(cached.body);
    }).catch(function () {
      res.status(200).json({
        fetchedAt: new Date().toISOString(),
        refreshMinutes: 90,
        items: [],
        thisDay: [],
        thisDaySource: 'curated',
        thisDayLicense: 'CC BY-SA 4.0'
      });
    });
  });

  app.get('/feed.xml', function (req, res) {
    news.load(Date.now()).then(function (cached) {
      sendFeed(res, cached.rss, 'application/rss+xml; charset=utf-8');
    }).catch(function () {
      sendFeed(res, news.fallbackRss(), 'application/rss+xml; charset=utf-8');
    });
  });

  app.get('/feed.json', function (req, res) {
    news.load(Date.now()).then(function (cached) {
      sendFeed(res, JSON.stringify(cached.jsonFeed), 'application/feed+json; charset=utf-8');
    }).catch(function () {
      sendFeed(res, JSON.stringify(news.fallbackJson()), 'application/feed+json; charset=utf-8');
    });
  });

  app.get('/news/:id', function (req, res) {
    const id = String(req.params.id || '');
    if (!/^[a-f0-9]{12}$/.test(id)) {
      sendMissingStory(res);
      return;
    }
    news.load(Date.now()).then(function () {
      const item = news.itemById(id);
      if (!item) {
        sendMissingStory(res);
        return;
      }
      res.status(200);
      res.set('Cache-Control', 'public, max-age=300');
      res.type('html').send(transformHtml(news.storyHtml(item), '/news/' + item.id));
    }).catch(function () {
      sendMissingStory(res);
    });
  });

  app.get('/api/shop', function (req, res) {
    res.set('Cache-Control', 'public, max-age=60');
    res.json(readShop());
  });

  app.get('/api/ws', function (req, res) {
    const wss = req.app.locals.wss;
    res.json(wss && typeof wss.stats === 'function' ? wss.stats() : {
      path: '/ws', clients: 0, rooms: 0
    });
  });

  app.post('/compile', function (req, res) {
    const body = req.body || {};
    const problem = guard.sketchError(body.code);
    if (problem) return res.status(400).type('text/plain').send(problem);
    const board = BOARDS[body.board] ? body.board : null;
    if (!board) return res.status(400).type('text/plain').send('Unknown board.');

    if (!guard.tryStart()) {
      return res.status(429).type('text/plain').send('Compiler is busy. Try again in a moment.');
    }
    const ip = clientIp(req);
    if (!guard.allow(ip)) {
      guard.finish();
      return res.status(429).type('text/plain').send('Too many compiles from this address. Wait a few minutes.');
    }

    const buildDir = path.join(__dirname, 'build_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8));
    let finished = false;
    function done() {
      if (finished) return;
      finished = true;
      guard.finish();
      fs.rmSync(buildDir, { recursive: true, force: true });
    }

    try {
      fs.mkdirSync(buildDir, { recursive: true });
      fs.writeFileSync(path.join(buildDir, 'sketch.ino'), body.code);
    } catch (err) {
      done();
      return res.status(500).type('text/plain').send('Could not start the build.');
    }

    const spec = BOARDS[board];
    const command = 'arduino-cli compile --fqbn ' + spec.fqbn + ' ' + JSON.stringify(buildDir) + ' --output-dir ' + JSON.stringify(buildDir);
    exec(command, { timeout: guard.options.timeoutMs, maxBuffer: 1024 * 1024 }, function (error, stdout, stderr) {
      if (error) {
        const leaked = redactOutput((stderr || stdout || 'Compile failed.'), [buildDir, __dirname]);
        done();
        return res.status(500).type('text/plain').send(leaked);
      }
      let names = [];
      try { names = fs.readdirSync(buildDir); } catch (e) { names = []; }
      const preferred = board === 'uno'
        ? names.find(function (f) { return f.endsWith('.hex'); })
        : names.find(function (f) { return f.endsWith('.bin'); });
      const binFile = preferred || names.find(function (f) { return f.endsWith('.bin') || f.endsWith('.hex'); });
      if (!binFile) {
        done();
        return res.status(500).type('text/plain').send('Binary output not found.');
      }
      const downloadName = binFile.endsWith('.hex') ? 'firmware.hex' : 'firmware.bin';
      res.download(path.join(buildDir, binFile), downloadName, function () { done(); });
    });
  });

  // Serve RetroEngine Pro with its original folder layout so relative engine and asset paths still work.
  const proGameDir = options.proGameDir || path.join(__dirname, 'pro-game');
  app.get(['/pro', '/pro/'], function (req, res) {
    const q = req.originalUrl.indexOf('?');
    res.redirect(302, '/pro/retroengine/pro/' + (q >= 0 ? req.originalUrl.slice(q) : ''));
  });
  ['retroengine', 'fonts', 'audio', 'models'].forEach(function (dir) {
    app.use('/pro/' + dir, function (req, res, next) {
      res.set('X-Robots-Tag', 'noindex');
      res.set('Cache-Control', 'no-cache');
      // Three.js loads embedded model textures through blob: and data: URLs.
      const csp = res.getHeader('Content-Security-Policy');
      if (typeof csp === 'string') res.set('Content-Security-Policy', csp.replace("connect-src 'self'", "connect-src 'self' blob: data:"));
      next();
    }, express.static(path.join(proGameDir, dir), { index: 'index.html' }));
  });
  // 3.0: standalone Pro Music PWA. Same origin as the game so IndexedDB tracks are shared.
  app.get(['/pro/music', '/pro/music/'], function (req, res) {
    res.set('X-Robots-Tag', 'noindex');
    res.set('Cache-Control', 'no-cache');
    res.sendFile(path.join(proGameDir, 'music', 'index.html'));
  });
  app.use('/pro/music', function (req, res, next) {
    res.set('X-Robots-Tag', 'noindex');
    res.set('Cache-Control', 'no-cache');
    const csp = res.getHeader('Content-Security-Policy');
    if (typeof csp === 'string') res.set('Content-Security-Policy', csp.replace("connect-src 'self'", "connect-src 'self' blob: data:"));
    next();
  }, express.static(path.join(proGameDir, 'music'), { index: 'index.html' }));

  app.use(express.static(publicDir));
  return app;
}

function start() {
  const news = createNews({
    env: process.env,
    store: createNewsStoreFromEnv(process.env)
  });
  const app = createApp({ news: news });
  const PORT = process.env.PORT || 3000;
  const server = http.createServer(app);
  const wss = attach(server, { path: '/ws' });
  app.locals.wss = wss;

  server.listen(PORT, function () {
    console.log('Demby Software Systems running on port ' + PORT);
    console.log('Multiplayer WebSocket at /ws');
    news.start();
  });

  function shutdown() {
    news.stop();
    wss.clients.forEach(function (ws) {
      try { ws.close(1012, 'server restart'); } catch (e) { /* ignore */ }
    });
    if (typeof wss.flushClose === 'function') wss.flushClose();
    else wss.close();
    server.close(function () { process.exit(0); });
    setTimeout(function () { process.exit(0); }, 4000);
  }
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
  return { app: app, server: server, wss: wss };
}

if (require.main === module) start();

module.exports = { createApp: createApp, start: start, clerkPublicKey: clerkPublicKey };
