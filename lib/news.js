'use strict';

/*
 * Maker news from public RSS feeds, plus a computing slice of
 * Wikipedia's on-this-day feed. Titles are linked out. The Wikipedia
 * lines are short extracts under CC BY-SA; the page says so.
 */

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
  const t = Date.parse(when);
  if (Number.isNaN(t)) return when || '';
  return new Date(t).toLocaleDateString('en-GB', {
    day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC'
  });
}

function tag(block, name) {
  const re = new RegExp('<' + name + '[^>]*>([\\s\\S]*?)</' + name + '>', 'i');
  const m = re.exec(block);
  return m ? decode(m[1]) : '';
}

function atomLink(block) {
  const m = /<link[^>]*href=["']([^"']+)["'][^>]*\/?>/i.exec(block);
  return m ? m[1] : '';
}

function parseFeed(xml, source) {
  const items = [];
  const parts = String(xml || '').split(/<item[\s>]|<entry[\s>]/i).slice(1);
  parts.forEach(function (part) {
    const chunk = part.split(/<\/item>|<\/entry>/i)[0];
    const title = tag(chunk, 'title');
    let link = tag(chunk, 'link') || atomLink(chunk);
    const when = tag(chunk, 'pubDate') || tag(chunk, 'published') || tag(chunk, 'updated') || tag(chunk, 'dc:date');
    if (!title || !/^https?:\/\//i.test(link)) return;
    items.push({ title: title.slice(0, 180), url: link, source: source, published: prettyDate(when) });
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
  const ttl = opt.ttlMs || 15 * 60 * 1000;
  let cache = null;
  let pending = null;

  async function load(now) {
    now = now || Date.now();
    if (cache && now - cache.at < ttl) return cache;
    if (pending) return pending;
    pending = refresh(now).finally(function () { pending = null; });
    return pending;
  }

  async function refresh(now) {
    const items = [];
    await Promise.all(FEEDS.map(async function (feed) {
      try {
        const res = await fetchImpl(feed.url, { signal: AbortSignal.timeout(opt.timeoutMs || 4000) });
        if (!res.ok) return;
        const xml = await res.text();
        parseFeed(xml, feed.source).forEach(function (item) { items.push(item); });
      } catch (e) { /* one feed down does not blank the page */ }
    }));
    let thisDay = [];
    let thisDaySource = 'wikipedia';
    try {
      const d = new Date();
      const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
      const dd = String(d.getUTCDate()).padStart(2, '0');
      const res = await fetchImpl(
        'https://en.wikipedia.org/api/rest_v1/feed/onthisday/events/' + mm + '/' + dd,
        {
          signal: AbortSignal.timeout(opt.timeoutMs || 4000),
          headers: { 'User-Agent': 'DembySoftwareSystems/1.0 (https://dembysoftwaresystems.com; learn page)' }
        }
      );
      if (res.ok) thisDay = filterThisDay(await res.json());
    } catch (e) { /* fallback below */ }
    if (thisDay.length < 3) {
      thisDay = FALLBACK_THIS_DAY.slice();
      thisDaySource = 'curated';
    }
    cache = {
      at: now,
      body: {
        fetchedAt: new Date(now).toISOString(),
        items: items.slice(0, 24),
        thisDay: thisDay.slice(0, 3),
        thisDaySource: thisDaySource,
        thisDayLicense: 'CC BY-SA 4.0',
        thisDayCredit: 'https://en.wikipedia.org/wiki/Wikipedia:Text_of_the_Creative_Commons_Attribution-ShareAlike_4.0_International_License'
      }
    };
    return cache;
  }

  return { load: load, parseFeed: parseFeed, filterThisDay: filterThisDay };
}

module.exports = { FEEDS, FALLBACK_THIS_DAY, parseFeed, filterThisDay, createNews };
