/* Site-wide announcement bar. Plain text only; links are http(s) only. */
(function (global) {
  'use strict';

  var DISMISS_KEY = 'dss.announce.dismissed';
  var STYLES = { info: 1, warning: 1, success: 1 };

  function dismissedId() {
    try {
      return localStorage.getItem(DISMISS_KEY) || '';
    } catch (e) {
      return '';
    }
  }

  function rememberDismiss(id) {
    try {
      localStorage.setItem(DISMISS_KEY, String(id || ''));
    } catch (e) { /* private mode can block storage */ }
  }

  function safeHref(href) {
    if (typeof href !== 'string') return '';
    var raw = href.trim();
    if (!raw || /[\s<>\\]/.test(raw)) return '';
    try {
      var url = new URL(raw);
      if (url.protocol !== 'http:' && url.protocol !== 'https:') return '';
      if (url.username || url.password) return '';
      return url.href;
    } catch (e) {
      return '';
    }
  }

  function makeLink(href, label) {
    var a = document.createElement('a');
    a.href = href;
    a.textContent = label;
    try {
      var url = new URL(href);
      if (url.host !== global.location.host) {
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
      }
    } catch (e) { /* safeHref already checked the URL */ }
    return a;
  }

  function renderBar(announcement, opts) {
    opts = opts || {};
    if (!announcement || typeof announcement.text !== 'string' || !announcement.text.trim()) return null;
    if (!opts.preview && announcement.id && dismissedId() === String(announcement.id)) return null;

    var style = STYLES[announcement.style] ? announcement.style : 'info';
    var bar = document.createElement('div');
    bar.className = 'dss-announce dss-announce--' + style + (opts.preview ? ' dss-announce--preview' : '');
    if (!opts.preview) bar.setAttribute('data-dss-announce', 'live');
    bar.setAttribute('role', 'status');

    var text = document.createElement('p');
    text.className = 'dss-announce__text';
    var href = safeHref(announcement.href || '');
    var label = typeof announcement.linkLabel === 'string' ? announcement.linkLabel.trim() : '';
    if (href && label) {
      text.appendChild(document.createTextNode(announcement.text.trim() + ' '));
      text.appendChild(makeLink(href, label));
    } else if (href) {
      text.appendChild(makeLink(href, announcement.text.trim()));
    } else {
      text.textContent = announcement.text.trim();
    }
    bar.appendChild(text);

    if (!opts.preview) {
      var button = document.createElement('button');
      button.type = 'button';
      button.className = 'dss-announce__dismiss';
      button.setAttribute('aria-label', 'Dismiss announcement');
      button.textContent = '\u00d7';
      button.addEventListener('click', function () {
        rememberDismiss(announcement.id);
        bar.remove();
      });
      bar.appendChild(button);
    }
    return bar;
  }

  function removeLive() {
    document.querySelectorAll('[data-dss-announce="live"]').forEach(function (el) {
      el.remove();
    });
  }

  function refresh(bust) {
    var url = '/api/announce' + (bust ? ('?t=' + Date.now()) : '');
    return fetch(url, { cache: 'no-store', headers: { Accept: 'application/json' } })
      .then(function (res) { return res.ok ? res.json() : null; })
      .then(function (data) {
        removeLive();
        if (!data || !data.announcement || !document.body) return;
        var bar = renderBar(data.announcement);
        if (bar) document.body.insertBefore(bar, document.body.firstChild);
      })
      .catch(function () {});
  }

  function boot() {
    if (global.__dssAnnounceBooted) return;
    global.__dssAnnounceBooted = true;
    try {
      if (global.top !== global.self) return;
    } catch (e) {
      return;
    }
    refresh(false);
  }

  global.dssAnnounce = {
    renderBar: renderBar,
    safeHref: safeHref,
    refresh: refresh
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})(window);
