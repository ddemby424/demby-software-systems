'use strict';

const fs = require('fs');
const path = require('path');

const CLIENT_RE = /^ca-pub-\d{16}$/;
const SLOT_RE = /^\d{6,12}$/;
const ADS_TXT_CERT = 'f08c47fec0942fa0';

const warned = new Set();

function warnOnce(key, message) {
  if (warned.has(key)) return;
  warned.add(key);
  console.warn(message);
}

function stripQuotes(value) {
  const trimmed = String(value || '').trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"') && trimmed.length >= 2) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'") && trimmed.length >= 2)
  ) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

function readSlot(env, name, enabled) {
  const raw = stripQuotes(env[name]);
  if (!raw || !enabled) return null;
  if (!SLOT_RE.test(raw)) {
    warnOnce(name, name + ' must be a numeric AdSense ad unit id. That slot was left unset.');
    return null;
  }
  return raw;
}

/**
 * Ads stay off unless ADSENSE_CLIENT_ID is exactly ca-pub- plus 16 digits.
 * The value is interpolated into HTML, so anything else is ignored.
 */
function adsConfig(env) {
  env = env || process.env;
  const raw = stripQuotes(env.ADSENSE_CLIENT_ID);
  const clientId = CLIENT_RE.test(raw) ? raw : null;
  if (raw && !clientId) {
    warnOnce(
      'ADSENSE_CLIENT_ID',
      'ADSENSE_CLIENT_ID must look like ca-pub-XXXXXXXXXXXXXXXX. Ads are off.'
    );
  }
  return {
    enabled: !!clientId,
    clientId: clientId,
    publisherId: clientId ? clientId.slice(3) : null,
    slots: {
      content: readSlot(env, 'ADSENSE_SLOT_CONTENT', !!clientId),
      footer: readSlot(env, 'ADSENSE_SLOT_FOOTER', !!clientId)
    }
  };
}

function adsTxtBody(cfg) {
  return 'google.com, ' + cfg.publisherId + ', DIRECT, ' + ADS_TXT_CERT + '\n';
}

function pageAllowsAds(urlPath) {
  if (urlPath === '/ide.html') return false;
  if (urlPath === '/kids.html') return false;
  if (urlPath === '/games' || urlPath === '/games/' || urlPath === '/games/index.html') return false;
  if (urlPath === '/admin' || urlPath.indexOf('/admin/') === 0) return false;
  return true;
}

function adSlot(cfg, placement) {
  const slotId = cfg.slots[placement];
  const slotAttr = slotId ? ' data-ad-slot="' + slotId + '"' : '';
  // Horizontal units stay banner-height. full-width-responsive makes a
  // near-square on a phone and crowds out the hub, so it stays off.
  return (
    '<aside class="dss-ad dss-ad-' + placement + '" aria-label="Advertisement">' +
      '<span class="dss-ad-label">Advertisement</span>' +
      '<div class="dss-ad-frame">' +
        '<ins class="adsbygoogle" style="display:block" data-ad-client="' + cfg.clientId + '"' +
        slotAttr +
        ' data-ad-format="horizontal" data-full-width-responsive="false"></ins>' +
      '</div>' +
    '</aside>\n' +
    '<script>(adsbygoogle = window.adsbygoogle || []).push({});</script>\n'
  );
}

function autoAdsScript(clientId) {
  return '<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=' +
    clientId + '" crossorigin="anonymous"></script>\n';
}

const INJECTED_STYLE = [
  '<style id="dss-injected-style">',
  '#dss-footer{flex-shrink:0;background:#0e141a;border-top:2px solid #3B5368;color:#8CA8BF;font-family:\'Segoe UI\',Tahoma,sans-serif;font-size:0.8rem;line-height:1.4;padding:10px 12px 12px;}',
  '#dss-footer a{color:#F2CC8F;text-decoration:none;padding:4px 2px;display:inline-block;}',
  '#dss-footer a:hover,#dss-footer a:focus{text-decoration:underline;}',
  '.dss-footer-bar{display:flex;flex-wrap:wrap;gap:6px 14px;justify-content:center;align-items:center;}',
  '.dss-footer-nav{display:flex;flex-wrap:wrap;gap:4px 12px;justify-content:center;align-items:center;}',
  '.dss-footer-note{margin:0;}',
  '.dss-ad{margin:14px auto;max-width:728px;width:100%;box-sizing:border-box;align-self:center;}',
  '.dss-ad-label{display:block;font-size:0.65rem;letter-spacing:0.14em;text-transform:uppercase;color:#6d8496;margin:0 0 4px;text-align:center;}',
  '.dss-ad-frame{min-height:90px;width:100%;box-sizing:border-box;background:#11181e;border:1px solid #2A3C4D;border-radius:5px;overflow:hidden;}',
  '#dss-footer .dss-ad{margin:0 auto 8px;}',
  '#dss-footer .dss-ad-frame{min-height:70px;max-height:120px;}',
  'body:has(#ide-tab.active) .dss-ad,body:has(#chat-tab.active) .dss-ad{display:none;}',
  '@media (max-width:640px){#dss-footer{font-size:0.75rem;padding:8px 10px 10px;}.dss-ad-frame{min-height:70px;}#dss-footer .dss-ad-frame{min-height:60px;max-height:100px;}}',
  '@media print{.dss-ad{display:none !important;}#dss-footer{background:transparent;color:#222;border:none;}#dss-footer a{color:#000;}}',
  '</style>'
].join('');

function newsletterUrl(env) {
  const raw = String((env || process.env).MAILERLITE_FORM_URL || '').trim();
  if (!raw) return '';
  try {
    const url = new URL(raw);
    if (url.protocol !== 'https:') return '';
    return url.href;
  } catch (e) {
    return '';
  }
}

function newsletterBox(url) {
  if (!url) return '';
  return (
    '<aside class="dss-newsletter">\n' +
    '<p>Maker notes, occasionally.</p>\n' +
    '<a href="' + url.replace(/"/g, '%22') + '">Join the newsletter</a>\n' +
    '</aside>\n'
  );
}

function footerHtml(cfg, allowAds, urlPath) {
  const ad = cfg.enabled && allowAds ? adSlot(cfg, 'footer') : '';
  const mail = urlPath === '/kids.html' ? '' : newsletterBox(newsletterUrl());
  return (
    '<footer id="dss-footer" class="dss-footer">\n' +
    ad +
    mail +
    '<div class="dss-footer-bar">\n' +
    '<nav class="dss-footer-nav" aria-label="Site">\n' +
    '<a href="/">Home</a>\n' +
    '<a href="/privacy.html">Privacy Policy</a>\n' +
    '<a href="/terms.html">Terms of Use</a>\n' +
    '</nav>\n' +
    '<p class="dss-footer-note">© 2026 Darcy Demby / DembySoftwareSystems. Making cool tools with AI.</p>\n' +
    '</div>\n' +
    '</footer>\n' +
    // ide.html is framed by the hub, which already has this footer.
    '<script>if(window.top!==window.self){var f=document.getElementById("dss-footer");if(f)f.remove();}</script>\n'
  );
}

function headExtras(cfg, allowAds, html, urlPath) {
  const parts = [];
  if (!/rel=["']icon["']/i.test(html)) {
    parts.push('<link rel="icon" href="/favicon.ico" sizes="any">');
    parts.push('<link rel="icon" href="/favicon.svg" type="image/svg+xml">');
  }
  if (!/rel=["']privacy-policy["']/i.test(html)) {
    parts.push('<link rel="privacy-policy" href="/privacy.html">');
  }
  if ((urlPath === '/news.html' || /^\/news\/[a-f0-9]{12}$/.test(urlPath)) &&
      !/application\/rss\+xml/i.test(html)) {
    parts.push('<link rel="alternate" type="application/rss+xml" title="Demby Software Systems tech headlines" href="/feed.xml">');
  }
  if (!html.includes('id="dss-injected-style"')) {
    parts.push(INJECTED_STYLE);
  }
  if (!html.includes('/announce.js') && urlPath.indexOf('/admin') !== 0) {
    parts.push('<link rel="stylesheet" href="/announce.css">');
    parts.push('<script src="/announce.js" defer></script>');
  }
  if (cfg.enabled && allowAds && !html.includes('pagead2.googlesyndication.com/pagead/js/adsbygoogle.js')) {
    parts.push(autoAdsScript(cfg.clientId).trim());
  }
  return parts.join('\n');
}

/**
 * Insert the shared footer, favicon, and (when configured) AdSense tags.
 * The IDE preview template inside ide.html also contains </head> and
 * </body> as text. Only the document's first </head> and last </body>
 * are the real tags.
 */
function transformHtml(html, urlPath, cfg) {
  cfg = cfg || adsConfig();
  const allowAds = pageAllowsAds(urlPath);
  let out = html;

  const extras = headExtras(cfg, allowAds, out, urlPath);
  const headAt = out.indexOf('</head>');
  if (extras && headAt !== -1) {
    out = out.slice(0, headAt) + extras + '\n' + out.slice(headAt);
  }

  const contentHtml = cfg.enabled && allowAds ? adSlot(cfg, 'content') : '';
  out = out.split('<!-- dss-ad:content -->').join(contentHtml);

  const skipFooter = urlPath === '/admin' || urlPath.indexOf('/admin/') === 0;
  if (!out.includes('id="dss-footer"') && !skipFooter) {
    const bodyAt = out.lastIndexOf('</body>');
    if (bodyAt !== -1) {
      out = out.slice(0, bodyAt) + footerHtml(cfg, allowAds, urlPath) + out.slice(bodyAt);
    }
  }

  return out;
}

function resolveHtml(publicDir, urlPath) {
  let rel;
  try {
    rel = decodeURIComponent(urlPath);
  } catch (err) {
    return null;
  }
  if (rel.indexOf('\0') !== -1) return null;
  if (rel.endsWith('/')) rel += 'index.html';
  if (!rel.endsWith('.html')) return null;

  const root = path.resolve(publicDir);
  const full = path.resolve(root, '.' + (rel.startsWith('/') ? rel : '/' + rel));
  if (full !== root && full.indexOf(root + path.sep) !== 0) return null;
  return full;
}

function createAdsMiddleware(publicDir) {
  return function adsMiddleware(req, res, next) {
    if (req.method !== 'GET' && req.method !== 'HEAD') return next();

    if (req.path === '/ads.txt') {
      const cfg = adsConfig();
      if (!cfg.enabled) {
        res.status(404).type('text/plain').send('Not found');
        return;
      }
      res.setHeader('Cache-Control', 'public, max-age=3600');
      res.type('text/plain').send(adsTxtBody(cfg));
      return;
    }

    const file = resolveHtml(publicDir, req.path);
    if (!file) return next();

    fs.readFile(file, 'utf8', function (err, text) {
      if (err) {
        if (err.code === 'ENOENT') return next();
        return next(err);
      }
      const html = transformHtml(text, req.path, adsConfig());
      res.setHeader('Cache-Control', 'public, max-age=0');
      res.type('html').send(html);
    });
  };
}

module.exports = {
  CLIENT_RE,
  ADS_TXT_CERT,
  adsConfig,
  adsTxtBody,
  pageAllowsAds,
  transformHtml,
  resolveHtml,
  createAdsMiddleware,
  newsletterUrl
};
