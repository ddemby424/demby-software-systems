'use strict';

/*
 * Maker news from public RSS feeds, plus a computing slice of
 * Wikipedia's on-this-day feed.
 *
 * Headlines are kept in an archive and published on this site. The RSS
 * and JSON feeds link here. Wikipedia lines stay on the news page only;
 * they are short extracts under CC BY-SA, and the page says so.
 *
 * Refresh is about every 90 minutes: an in-process timer while the
 * process is up, and the same check when a request arrives. That is the
 * cheap option on Render. A sleeping free instance refreshes on the next
 * poll. No cron job and no extra secret.
 */

const { createMemoryNewsStore } = require('./news-store');
const {
  MAX_PUBLIC,
  FAIL_RETRY_MS,
  mergeArchive,
  resolveOrigin,
  resolveRefreshMs,
  sanitizeArchive,
  presentItem,
  renderRss,
  renderJsonFeed,
  renderStory,
  renderMissing,
  formatDay,
  toIso
} = require('./news-wire');

const USER_AGENT = 'DembySoftwareSystems/1.0 (https://dembysoftwaresystems.com; news)';
const WARM_MS = 1000;

const FEEDS = [
  { source: 'Hackaday', url: 'https://hackaday.com/blog/feed/' },
  { source: 'Adafruit', url: 'https://blog.adafruit.com/feed/' },
  { source: 'Hacker News', url: 'https://hnrss.org/frontpage' },
  { source: 'Arduino', url: 'https://blog.arduino.cc/feed/' },
  { source: 'Raspberry Pi', url: 'https://www.raspberrypi.com/news/feed/' }
];

const COMPUTING = /\b(computer|computing|programm|software|internet|algorithm|microprocessor|microcontroller|transistor|unix|linux|hardware|hacker|arduino|robot)\b/i;

const FALLBACK_THIS_DAY = [
  { year: 1969, text: 'The first ARPANET link was switched on between UCLA and Stanford Research Institute, an ancestor of the internet.', href: 'https://en.wikipedia.org/wiki/ARPANET' },
  { year: 1972, text: 'C was taking shape at Bell Labs, the language still underneath a lot of the tools on this site.', href: 'https://en.wikipedia.org/wiki/C_(programming_language)' },
  { year: 1991, text: 'Linus Torvalds posted that he was building a free operating system kernel, which became Linux.', href: 'https://en.wikipedia.org/wiki/Linux' }
];

function decode(text) {
  return String(text || '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&#(\d+);/g, function (_, n) {
      const code = Number(n);
      return code > 0 && code < 0x110000 ? String.fromCodePoint(code) : _;
    })
    .replace(/&#x([0-9a-fA-F]+);/g, function (_, h) {
      const code = parseInt(h, 16);
      return code > 0 && code < 0x110000 ? String.fromCodePoint(code) : _;
    })
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/<[^>]+>/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function prettyDate(when) {
  return formatDay(when);
}

function tag(block, name) {
  const re = new RegExp('<' + name + '[^>]*>([\\s\\S]*?)</' + name + '>', 'i');
  const m = re.exec(block);
  return m ? decode(m[1]) : '';
}

function atomLink(block) {
  const m = /<link[^>]*href=["']([^"']+)["'][^>]*\/?>/i.exec(block);
  return m ? decode(m[1]) : '';
}

function parseFeed(xml, source) {
  const items = [];
  const parts = String(xml || '').split(/<item[\s>]|<entry[\s>]/i).slice(1);
  parts.forEach(function (part) {
    const chunk = part.split(/<\/item>|<\/entry>/i)[0];
    const title = tag(chunk, 'title');
    let link = tag(chunk, 'link') || atomLink(chunk);
    if (!/^https?:\/\//i.test(link)) {
      const guid = tag(chunk, 'guid');
      if (/^https?:\/\//i.test(guid)) link = guid;
    }
    const when = tag(chunk, 'pubDate') || tag(chunk, 'published') || tag(chunk, 'updated') || tag(chunk, 'dc:date');
    if (!title || !/^https?:\/\//i.test(link)) return;
    items.push({
      title: title.slice(0, 180),
      url: link,
      source: source,
      published: prettyDate(when),
      publishedAt: toIso(when)
    });
  });
  return items.slice(0, 6);
}

function filterThisDay(payload) {
  const events = payload && Array.isArray(payload.events) ? payload.events : [];
  const out = [];
  events.forEach(function (event) {
    if (out.length >= 3) return;
    const text = decode(event.text || '');
    if (!COMPUTING.test(text)) return;
    const page = (event.pages && event.pages[0]) || {};
    const href = page.content_urls && page.content_urls.desktop && page.content_urls.desktop.page;
    out.push({
      year: event.year,
      text: text.slice(0, 280),
      href: href || 'https://en.wikipedia.org/wiki/Computing'
    });
  });
  return out;
}

function createNews(options) {
  const opt = options || {};
  const fetchImpl = opt.fetch || global.fetch;
  const log = opt.log || console;
  const ttl = resolveRefreshMs(opt.ttlMs, opt.env);
  const origin = resolveOrigin(opt.origin, opt.env);
  const store = opt.store || createMemoryNewsStore();
  const timeoutMs = opt.timeoutMs || 4000;
  const refreshMinutes = Math.max(1, Math.round(ttl / 60000));

  let archive = [];
  let snapshot = null;
  let pending = null;
  let hydrated = false;
  let hydratePromise = null;
  let persistOk = true;
  let timer = null;
  let warm = null;
  let started = false;

  function curatedDay() {
    return { thisDay: FALLBACK_THIS_DAY.slice(0, 3), thisDaySource: 'curated' };
  }

  function buildSnapshot(now, day, freshUntil) {
    const visible = archive.slice(0, MAX_PUBLIC);
    const license = 'https://en.wikipedia.org/wiki/Wikipedia:Text_of_the_Creative_Commons_Attribution-ShareAlike_4.0_International_License';
    return {
      at: now,
      freshUntil: freshUntil,
      origin: origin,
      rss: renderRss(visible, origin, now, refreshMinutes),
      jsonFeed: renderJsonFeed(visible, origin),
      body: {
        fetchedAt: new Date(now).toISOString(),
        refreshMinutes: refreshMinutes,
        items: visible.map(presentItem),
        thisDay: (day.thisDay || []).slice(0, 3),
        thisDaySource: day.thisDaySource,
        thisDayLicense: 'CC BY-SA 4.0',
        thisDayCredit: license
      }
    };
  }

  function fallbackRss() {
    return renderRss([], origin, Date.now(), refreshMinutes);
  }

  function fallbackJson() {
    return renderJsonFeed([], origin);
  }

  async function hydrate() {
    if (hydrated) return;
    if (!hydratePromise) {
      hydratePromise = (async function () {
        let saved = null;
        try {
          saved = await store.load();
        } catch (err) {
          saved = null;
        }
        if (saved == null) {
          persistOk = false;
          log.error('[news] Could not read the saved headline archive. New items stay in memory for this process.');
          archive = [];
        } else {
          archive = sanitizeArchive(saved.items || []);
        }
      })().finally(function () {
        hydrated = true;
        hydratePromise = null;
      });
    }
    return hydratePromise;
  }

  async function pullUpstream(now) {
    const items = [];
    let reached = false;
    await Promise.all(FEEDS.map(async function (feed) {
      try {
        const res = await fetchImpl(feed.url, {
          signal: AbortSignal.timeout(timeoutMs),
          headers: {
            'User-Agent': USER_AGENT,
            Accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml, */*'
          }
        });
        if (!res.ok) return;
        reached = true;
        const xml = await res.text();
        parseFeed(xml, feed.source).forEach(function (item) { items.push(item); });
      } catch (e) { /* one feed down does not blank the page */ }
    }));
    let thisDay = [];
    let thisDaySource = 'wikipedia';
    try {
      const d = new Date(now);
      const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
      const dd = String(d.getUTCDate()).padStart(2, '0');
      const res = await fetchImpl(
        'https://en.wikipedia.org/api/rest_v1/feed/onthisday/events/' + mm + '/' + dd,
        {
          signal: AbortSignal.timeout(timeoutMs),
          headers: {
            'User-Agent': USER_AGENT,
            Accept: 'application/json'
          }
        }
      );
      if (res.ok) thisDay = filterThisDay(await res.json());
    } catch (e) { /* fallback below */ }
    if (thisDay.length < 3) {
      const curated = curatedDay();
      thisDay = curated.thisDay;
      thisDaySource = curated.thisDaySource;
    }
    return {
      items: items,
      reached: reached,
      day: { thisDay: thisDay.slice(0, 3), thisDaySource: thisDaySource }
    };
  }

  async function refresh(now) {
    const nowIso = new Date(now).toISOString();
    const pulled = await pullUpstream(now);
    const before = archive.map(function (item) { return item.id; }).join(',');
    archive = mergeArchive(archive, pulled.items, nowIso);
    const after = archive.map(function (item) { return item.id; }).join(',');
    if (before !== after && persistOk) {
      try {
        await store.save({ savedAt: nowIso, items: archive });
      } catch (err) {
        persistOk = false;
        log.error('[news] Could not save the headline archive. This process will keep it in memory.');
      }
    }
    const wait = pulled.reached ? ttl : Math.min(ttl, FAIL_RETRY_MS);
    snapshot = buildSnapshot(now, pulled.day, now + wait);
    return snapshot;
  }

  async function load(now) {
    if (typeof now !== 'number' || !Number.isFinite(now)) now = Date.now();
    try {
      await hydrate();
      if (snapshot && now < snapshot.freshUntil) return snapshot;
      if (!pending) {
        pending = refresh(now).finally(function () { pending = null; });
      }
      return await pending;
    } catch (err) {
      log.error('[news] Refresh failed.');
      if (snapshot) return snapshot;
      snapshot = buildSnapshot(now, curatedDay(), now + Math.min(ttl, FAIL_RETRY_MS));
      return snapshot;
    }
  }

  function start() {
    if (started) return;
    started = true;
    const kick = function () {
      load(Date.now()).catch(function () {
        log.error('[news] Refresh failed.');
      });
    };
    warm = setTimeout(kick, WARM_MS);
    timer = setInterval(kick, ttl);
    if (warm.unref) warm.unref();
    if (timer.unref) timer.unref();
  }

  function stop() {
    if (warm) clearTimeout(warm);
    if (timer) clearInterval(timer);
    warm = null;
    timer = null;
    started = false;
  }

  function itemById(id) {
    if (!/^[a-f0-9]{12}$/.test(id)) return null;
    for (let i = 0; i < archive.length; i++) {
      if (archive[i].id === id) return archive[i];
    }
    return null;
  }

  return {
    load: load,
    start: start,
    stop: stop,
    itemById: itemById,
    storyHtml: function (item) { return renderStory(item, origin); },
    missingHtml: renderMissing,
    fallbackRss: fallbackRss,
    fallbackJson: fallbackJson,
    origin: function () { return origin; },
    parseFeed: parseFeed,
    filterThisDay: filterThisDay
  };
}

module.exports = { FEEDS, FALLBACK_THIS_DAY, USER_AGENT, parseFeed, filterThisDay, createNews };
