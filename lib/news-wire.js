'use strict';

/*
 * On-site headline archive, one-line takes, and feed rendering.
 *
 * Takes are picked from local templates. Nothing here calls an AI API.
 * The same title and URL always get the same line, so a refresh does not
 * rewrite a story the autoposter has already seen.
 */

const crypto = require('crypto');

const MAX_ARCHIVE = 36;
const MAX_PUBLIC = 24;
const DEFAULT_ORIGIN = 'https://dembysoftwaresystems.com';
const DEFAULT_REFRESH_MS = 90 * 60 * 1000;
const MIN_REFRESH_MS = 60 * 60 * 1000;
const MAX_REFRESH_MS = 120 * 60 * 1000;
const FAIL_RETRY_MS = 10 * 60 * 1000;

const TOPICS = [
  {
    re: /\braspberry\s*pi\b|\bcompute module\b|\bpi\s*[345]\b|\bpi[345]\b/i,
    lines: [
      'Raspberry Pi news. A spare microSD card just felt a chill.',
      'From the Pi side of the bench. The GPIO header is already making plans.',
      'Pi hardware news. Boot media first, victory lap second.'
    ]
  },
  {
    re: /\barduino\b/i,
    lines: [
      'Arduino news. Flash it, then pretend the pinout was obvious.',
      'From the Arduino world. The sketch is short. The USB cable is the boss.',
      'A new Arduino drop. Both the board and the library still want a blink test.'
    ]
  },
  {
    re: /\b(esp32|esp8266|rp2040|stm32|nrf52|attiny|atmega|microcontroller)\b/i,
    lines: [
      'New silicon for the bench. The first test is still a blinking LED.',
      'A microcontroller update. Check the pinout before the hype.',
      'Fresh silicon. The datasheet is the plot twist.'
    ]
  },
  {
    re: /\b(solder|soldering|hotplate|reflow|pcb|kicad|schematic)\b/i,
    lines: [
      'Bench hardware. Flux, a magnifier, and a steady hand.',
      'A board you can actually build. The schematic is the story.',
      'Tool and PCB news. The parts bin is about to get heavier.'
    ]
  },
  {
    re: /\b(3d printer|3d-print|filament|cnc|laser cutter|resin printer)\b/i,
    lines: [
      'A machine that makes parts for the other machines. The workshop approves.',
      'Fabrication news. Calibrate it once, then show off the second print.',
      'Shop-floor hardware. The fun starts when the first layer sticks.'
    ]
  },
  {
    re: /\b(battery|charger|usb-c|usbc|lipo|18650|power bank|pd charger)\b/i,
    lines: [
      'Power delivery news. The cable drawer remains the real boss fight.',
      'Another watt-hour squeezed into a smaller brick. The charger stays undefeated.',
      'Battery and USB-C news. Bring a meter, not a guess.'
    ]
  },
  {
    re: /\b(wifi|bluetooth|zigbee|lora|antenna|sdr|radio|rfid)\b/i,
    lines: [
      'Radio, on purpose. Somewhere a spectrum display just sat up.',
      'Wireless news. The antenna is the part everyone forgets to respect.',
      'A signal left the board. The interesting part is how cleanly it did it.'
    ]
  },
  {
    re: /\b(oled|e-ink|eink|lcd|display panel)\b/i,
    lines: [
      'A new panel. Half the fun is how little current it sips in the dark.',
      'Display news. The demo loop is mandatory. So is the contrast check.',
      'Pixels on a small screen. The good ones stay readable in sunlight.'
    ]
  },
  {
    re: /\b(keyboard|keycap|mechanical switch)\b/i,
    lines: [
      'Keyboard news. The sound test is mandatory. Desk space is not.',
      'A new switch or a new layout. Either way, the desk is about to change.',
      'Input hardware. The spec sheet matters, and so does the thock.'
    ]
  },
  {
    re: /\b(robot|drone|servo|stepper)\b/i,
    lines: [
      'Something that moves on purpose. Torque specs first, victory lap second.',
      'Motion hardware. The second prototype is where it gets honest.',
      'Robots and motors. A clean mechanism beats a louder one.'
    ]
  },
  {
    re: /\b(linux|kernel|ubuntu|debian|systemd)\b/i,
    lines: [
      'Kernel and distro news. The fun is what it unlocks on the next board.',
      'Linux news. The changelog is the product. The rest is packaging.',
      'A systems update. Worth it if the board on the desk can run it.'
    ]
  },
  {
    re: /\b(cve|vulnerab|exploit|malware|firmware update)\b/i,
    lines: [
      'A hole in the stack. Patch the board before you patch the blog post.',
      'Security news for gadgets. The boring update is the one that saves the weekend.',
      'Firmware and security. Read the version number twice, then flash it.'
    ]
  },
  {
    re: /\b(llm|chatgpt|openai|ai|machine learning|neural net)\b/i,
    lines: [
      'A model update. The interesting question is which gadget has to run it.',
      'AI news with a hardware bias. The board still has to fit in the enclosure.',
      'Another model drop. The bench test is whether it runs next to the soldering iron.'
    ]
  },
  {
    re: /\b(risc-v|riscv|gpu|cpu|soc|chipset|tsmc|foundry)\b/i,
    lines: [
      'Silicon news. Smaller transistors, same urge to benchmark it on a Friday.',
      'A chip story. The process node is the headline. The board is the point.',
      'New silicon on the roadmap. The fun starts when a dev board exists.'
    ]
  },
  {
    re: /\b(retro|emulator|emulation|game boy|cartridge|console)\b/i,
    lines: [
      'Retro hardware energy. The cartridge slot is a personality.',
      'Old machines, still interesting. The repair is half the story.',
      'Console and emulation news. Save the ROM talk. Show the board.'
    ]
  }
];

const SOURCE_LINES = {
  Hackaday: [
    'Hackaday has this one. The kind of link that starts a Saturday.',
    'From Hackaday. Read it with a parts bin nearby.',
    'On the Hackaday feed. Hardware people will have opinions.'
  ],
  Adafruit: [
    'From Adafruit. Maker news, with the bench in mind.',
    'Adafruit posted this. Worth a look before the weekend fills up.',
    'On the Adafruit feed. The useful ones end with something you can hold.'
  ],
  'Hacker News': [
    'Front-page tech. Worth a read before the thread invents a sequel.',
    'Hacker News front page. Bring a point of view and a datasheet.',
    'A front-page story. Strong opinions are optional. The details are not.'
  ],
  Arduino: [
    'From the Arduino blog. Official word for people who flash boards.',
    'Arduino news. The toolchain still likes a clean USB cable.',
    'On the Arduino feed. Boards, libraries, and the occasional surprise.'
  ],
  'Raspberry Pi': [
    'Raspberry Pi news. A spare microSD card just felt a chill.',
    'From Raspberry Pi. The GPIO header is already making plans.',
    'Pi news. Boot media first, victory lap second.'
  ]
};

const DEFAULT_LINES = [
  'Tech news with a bench-side bias. The details are the good part.',
  'A headline for people who like hardware. Worth a closer look.',
  'New in tech. The interesting bit is what you can build from it.'
];

function allTakeLines() {
  const lines = DEFAULT_LINES.slice();
  TOPICS.forEach(function (topic) {
    topic.lines.forEach(function (line) { lines.push(line); });
  });
  Object.keys(SOURCE_LINES).forEach(function (key) {
    SOURCE_LINES[key].forEach(function (line) { lines.push(line); });
  });
  return lines;
}

function pick(lines, seed) {
  const n = crypto.createHash('sha256').update(String(seed)).digest()[0];
  return lines[n % lines.length];
}

function makeTake(title, source, url) {
  const hay = String(title || '');
  const seed = hay + '\n' + String(source || '') + '\n' + String(url || '');
  for (let i = 0; i < TOPICS.length; i++) {
    if (TOPICS[i].re.test(hay)) return pick(TOPICS[i].lines, seed);
  }
  const lines = SOURCE_LINES[source] || DEFAULT_LINES;
  return pick(lines, seed);
}

function cleanText(value, max) {
  const text = String(value || '')
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return Array.from(text).slice(0, max).join('');
}

function toIso(value) {
  const t = Date.parse(value);
  if (Number.isNaN(t)) return '';
  return new Date(t).toISOString();
}

function formatDay(when) {
  const t = Date.parse(when);
  if (Number.isNaN(t)) return when ? String(when) : '';
  return new Date(t).toLocaleDateString('en-GB', {
    day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC'
  });
}

function rfc822(when) {
  const t = Date.parse(when);
  if (Number.isNaN(t)) return '';
  return new Date(t).toUTCString();
}

function isTracking(key) {
  const k = String(key || '').toLowerCase();
  return k.indexOf('utm_') === 0 ||
    k === 'fbclid' || k === 'gclid' || k === 'mc_cid' || k === 'mc_eid' ||
    k === 'igshid' || k === 'si' || k === 'ref' || k === 'ref_src';
}

function canonicalUrl(raw) {
  let u;
  try { u = new URL(String(raw || '')); } catch (e) { return ''; }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return '';
  if (u.username || u.password) return '';
  u.hash = '';
  u.hostname = u.hostname.toLowerCase();
  const entries = [];
  u.searchParams.forEach(function (value, key) {
    if (!isTracking(key)) entries.push([key, value]);
  });
  entries.sort(function (a, b) {
    if (a[0] < b[0]) return -1;
    if (a[0] > b[0]) return 1;
    if (a[1] < b[1]) return -1;
    if (a[1] > b[1]) return 1;
    return 0;
  });
  u.search = '';
  entries.forEach(function (pair) { u.searchParams.append(pair[0], pair[1]); });
  if (u.pathname.length > 1) u.pathname = u.pathname.replace(/\/+$/, '');
  return u.href;
}

function storyId(url) {
  return crypto.createHash('sha256').update(String(url)).digest('hex').slice(0, 12);
}

function titleKey(title) {
  return String(title || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

function sanitizeItem(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const url = canonicalUrl(raw.url);
  const title = cleanText(raw.title, 180);
  if (!url || !title) return null;
  const source = cleanText(raw.source, 40) || 'Source';
  const publishedAt = toIso(raw.publishedAt);
  const firstSeen = toIso(raw.firstSeen) || publishedAt;
  if (!firstSeen) return null;
  const take = cleanText(raw.take, 200) || makeTake(title, source, url);
  return {
    id: storyId(url),
    title: title,
    url: url,
    source: source,
    publishedAt: publishedAt || firstSeen,
    firstSeen: firstSeen,
    take: take
  };
}

function sortArchive(items) {
  return items.slice().sort(function (a, b) {
    const bySeen = String(b.firstSeen).localeCompare(String(a.firstSeen));
    if (bySeen) return bySeen;
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });
}

function sanitizeArchive(items) {
  const out = [];
  const seen = new Set();
  (Array.isArray(items) ? items : []).forEach(function (raw) {
    const item = sanitizeItem(raw);
    if (!item || seen.has(item.id)) return;
    seen.add(item.id);
    out.push(item);
  });
  return sortArchive(out).slice(0, MAX_ARCHIVE);
}

function mergeArchive(existing, incoming, nowIso) {
  const byId = new Map();
  const byTitle = new Map();
  sanitizeArchive(existing).forEach(function (item) {
    byId.set(item.id, item);
    const key = titleKey(item.title);
    if (key.length >= 20) byTitle.set(key, item.id);
  });
  (incoming || []).forEach(function (raw) {
    const url = canonicalUrl(raw && raw.url);
    const title = cleanText(raw && raw.title, 180);
    if (!url || !title) return;
    const id = storyId(url);
    if (byId.has(id)) return;
    const key = titleKey(title);
    if (key.length >= 20 && byTitle.has(key)) return;
    const source = cleanText(raw.source, 40) || 'Source';
    const publishedAt = toIso(raw.publishedAt) || nowIso;
    const item = {
      id: id,
      title: title,
      url: url,
      source: source,
      publishedAt: publishedAt,
      firstSeen: nowIso,
      take: makeTake(title, source, url)
    };
    byId.set(id, item);
    if (key.length >= 20) byTitle.set(key, id);
  });
  return sortArchive(Array.from(byId.values())).slice(0, MAX_ARCHIVE);
}

function resolveOrigin(explicit, env) {
  const raw = String(explicit || (env && env.SITE_ORIGIN) || '').trim();
  if (!raw) return DEFAULT_ORIGIN;
  try {
    const u = new URL(raw);
    const host = u.hostname.toLowerCase();
    const local = host === 'localhost' || host === '127.0.0.1';
    if (u.protocol === 'https:' || (u.protocol === 'http:' && local)) return u.origin;
  } catch (e) { /* fall through */ }
  return DEFAULT_ORIGIN;
}

function refreshMsFromEnv(env) {
  const raw = String((env && env.NEWS_REFRESH_MINUTES) || '').trim();
  if (!raw) return DEFAULT_REFRESH_MS;
  const n = Number(raw);
  if (!Number.isFinite(n)) return DEFAULT_REFRESH_MS;
  const ms = n * 60 * 1000;
  if (ms < MIN_REFRESH_MS) return MIN_REFRESH_MS;
  if (ms > MAX_REFRESH_MS) return MAX_REFRESH_MS;
  return ms;
}

function resolveRefreshMs(explicit, env) {
  if (typeof explicit === 'number' && Number.isFinite(explicit) && explicit >= 1000) {
    return explicit;
  }
  return refreshMsFromEnv(env);
}

function esc(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function blurb(item) {
  return item.take + ' · ' + item.source;
}

function presentItem(item) {
  return {
    id: item.id,
    title: item.title,
    url: item.url,
    path: '/news/' + item.id,
    source: item.source,
    published: formatDay(item.publishedAt || item.firstSeen),
    take: item.take
  };
}

function renderRss(items, origin, now, refreshMinutes) {
  const minutes = Math.max(1, Math.round(refreshMinutes || 90));
  const rows = (items || []).map(function (item) {
    const link = origin + '/news/' + item.id;
    const pub = rfc822(item.publishedAt || item.firstSeen);
    const pubTag = pub ? '<pubDate>' + esc(pub) + '</pubDate>' : '';
    return [
      '<item>',
      '<title>' + esc(item.title) + '</title>',
      '<link>' + esc(link) + '</link>',
      '<guid isPermaLink="true">' + esc(link) + '</guid>',
      pubTag,
      '<description>' + esc(blurb(item)) + '</description>',
      '</item>'
    ].filter(Boolean).join('');
  }).join('');
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">',
    '<channel>',
    '<title>Demby Software Systems tech headlines</title>',
    '<link>' + esc(origin + '/news.html') + '</link>',
    '<atom:link href="' + esc(origin + '/feed.xml') + '" rel="self" type="application/rss+xml"/>',
    '<description>Tech and maker headlines from Demby Software Systems, with a one-line take. Each item links to a short page on this site.</description>',
    '<language>en-us</language>',
    '<lastBuildDate>' + esc(new Date(now).toUTCString()) + '</lastBuildDate>',
    '<ttl>' + minutes + '</ttl>',
    rows,
    '</channel>',
    '</rss>',
    ''
  ].join('');
}

function renderJsonFeed(items, origin) {
  return {
    version: 'https://jsonfeed.org/version/1.1',
    title: 'Demby Software Systems tech headlines',
    home_page_url: origin + '/news.html',
    feed_url: origin + '/feed.json',
    description: 'Tech and maker headlines from Demby Software Systems, with a one-line take. Each item links to a short page on this site.',
    language: 'en-US',
    items: (items || []).map(function (item) {
      const link = origin + '/news/' + item.id;
      return {
        id: link,
        url: link,
        title: item.title,
        content_text: blurb(item),
        date_published: item.publishedAt || item.firstSeen,
        external_url: item.url
      };
    })
  };
}

function pageShell(headExtra, main) {
  return [
    '<!DOCTYPE html>',
    '<html lang="en" data-theme="dark">',
    '<head>',
    '<meta charset="UTF-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1.0">',
    headExtra,
    '<link rel="icon" href="/favicon.ico" sizes="any">',
    '<link rel="icon" href="/favicon.svg" type="image/svg+xml">',
    '<link rel="stylesheet" href="/vendor/pico.min.css">',
    '<link rel="stylesheet" href="/theme.css">',
    '</head>',
    '<body>',
    '<header class="topbar">',
    '<a class="brand" href="/"><span class="brand-name">DembySoftwareSystems</span></a>',
    '<nav class="site-links" aria-label="Primary">',
    '<a href="/">Dashboard</a>',
    '<a href="/shop.html">Shop (soon)</a>',
    '<a href="/learn/">Learn</a>',
    '<a href="/news.html">News</a>',
    '<a href="/kids.html">Kids</a>',
    '</nav>',
    '</header>',
    '<main class="page">',
    main,
    '</main>',
    '</body>',
    '</html>'
  ].join('\n');
}

function renderStory(item, origin) {
  const link = origin + '/news/' + item.id;
  const day = formatDay(item.publishedAt || item.firstSeen);
  const deck = blurb(item);
  const when = day ? '<span> · ' + esc(day) + '</span>' : '';
  const credit = '<p class="meta">Source: <a href="' + esc(item.url) + '" rel="noopener noreferrer">' +
    esc(item.source) + '</a>' + when + '</p>';
  const head = [
    '<title>' + esc(item.title) + ' | Demby Software Systems</title>',
    '<link rel="canonical" href="' + esc(link) + '">',
    '<meta name="description" content="' + esc(deck) + '">',
    '<meta property="og:type" content="article">',
    '<meta property="og:site_name" content="Demby Software Systems">',
    '<meta property="og:title" content="' + esc(item.title) + '">',
    '<meta property="og:description" content="' + esc(deck) + '">',
    '<meta property="og:url" content="' + esc(link) + '">',
    '<meta name="twitter:card" content="summary">',
    '<meta name="twitter:title" content="' + esc(item.title) + '">',
    '<meta name="twitter:description" content="' + esc(deck) + '">'
  ].join('\n');
  const main = [
    '<p class="kicker">News</p>',
    '<h1>' + esc(item.title) + '</h1>',
    '<p class="lede">' + esc(item.take) + '</p>',
    credit,
    '<p><a href="/news.html">More headlines</a></p>',
    '<!-- dss-ad:content -->'
  ].join('\n');
  return pageShell(head, main);
}

function renderMissing() {
  const head = [
    '<title>Story not found | Demby Software Systems</title>',
    '<meta name="robots" content="noindex">'
  ].join('\n');
  const main = [
    '<p class="kicker">News</p>',
    '<h1>That headline is not on the list</h1>',
    '<p class="lede">The current headlines are on the news page.</p>',
    '<p><a href="/news.html">Maker news</a></p>'
  ].join('\n');
  return pageShell(head, main);
}

module.exports = {
  MAX_ARCHIVE: MAX_ARCHIVE,
  MAX_PUBLIC: MAX_PUBLIC,
  DEFAULT_ORIGIN: DEFAULT_ORIGIN,
  DEFAULT_REFRESH_MS: DEFAULT_REFRESH_MS,
  MIN_REFRESH_MS: MIN_REFRESH_MS,
  MAX_REFRESH_MS: MAX_REFRESH_MS,
  FAIL_RETRY_MS: FAIL_RETRY_MS,
  allTakeLines: allTakeLines,
  makeTake: makeTake,
  canonicalUrl: canonicalUrl,
  storyId: storyId,
  formatDay: formatDay,
  toIso: toIso,
  sanitizeArchive: sanitizeArchive,
  mergeArchive: mergeArchive,
  resolveOrigin: resolveOrigin,
  resolveRefreshMs: resolveRefreshMs,
  presentItem: presentItem,
  renderRss: renderRss,
  renderJsonFeed: renderJsonFeed,
  renderStory: renderStory,
  renderMissing: renderMissing,
  blurb: blurb
};
