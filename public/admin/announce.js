(function () {
  'use strict';

  var TOKEN_KEY = 'dss.announce.token';
  var loginPanel = document.getElementById('login-panel');
  var editorPanel = document.getElementById('editor-panel');
  var loginForm = document.getElementById('login-form');
  var passwordInput = document.getElementById('password');
  var loginStatus = document.getElementById('login-status');
  var warningEl = document.getElementById('storage-warning');
  var currentEl = document.getElementById('current');
  var messageEl = document.getElementById('message');
  var hrefEl = document.getElementById('href');
  var labelEl = document.getElementById('link-label');
  var styleEl = document.getElementById('style');
  var countEl = document.getElementById('count');
  var preview = document.getElementById('preview-slot');
  var postBtn = document.getElementById('post-btn');
  var clearBtn = document.getElementById('clear-btn');
  var lockBtn = document.getElementById('lock-btn');
  var editorStatus = document.getElementById('editor-status');

  function setStatus(el, message, isError) {
    el.textContent = message || '';
    el.className = 'status' + (message ? (isError ? ' error' : ' ok') : '');
  }

  function showEditor() {
    loginPanel.hidden = true;
    editorPanel.hidden = false;
  }

  function showLogin() {
    editorPanel.hidden = true;
    loginPanel.hidden = false;
  }

  function applyStorage(info) {
    if (info && info.warning) {
      warningEl.hidden = false;
      warningEl.textContent = info.warning;
    } else {
      warningEl.hidden = true;
      warningEl.textContent = '';
    }
  }

  async function api(path, opts) {
    opts = opts || {};
    var headers = { Accept: 'application/json' };
    if (opts.body) headers['Content-Type'] = 'application/json';
    if (!opts.anonymous) {
      var token = sessionStorage.getItem(TOKEN_KEY) || '';
      if (token) headers.Authorization = 'Bearer ' + token;
    }
    var res;
    try {
      res = await fetch(path, {
        method: opts.method || 'GET',
        headers: headers,
        body: opts.body,
        cache: 'no-store'
      });
    } catch (e) {
      var network = new Error('Could not reach the server.');
      network.status = 0;
      throw network;
    }
    var data = {};
    try { data = await res.json(); } catch (e) { data = {}; }
    if (!res.ok) {
      var err = new Error(typeof data.error === 'string' ? data.error : 'Request failed.');
      err.status = res.status;
      throw err;
    }
    return data;
  }

  function clearPreview() {
    preview.textContent = '';
  }

  function updatePreview() {
    var text = messageEl.value.replace(/\s+/g, ' ').trim();
    countEl.textContent = Array.from(messageEl.value).length + ' / 280';
    clearPreview();
    if (!text || !window.dssAnnounce) return;
    var bar = window.dssAnnounce.renderBar({
      id: 'preview',
      text: text,
      href: hrefEl.value.trim(),
      linkLabel: labelEl.value.trim(),
      style: styleEl.value
    }, { preview: true });
    if (bar) preview.appendChild(bar);
    if (hrefEl.value.trim() && !window.dssAnnounce.safeHref(hrefEl.value.trim())) {
      var hint = document.createElement('p');
      hint.className = 'hint';
      hint.textContent = 'That link needs to be an http or https URL.';
      preview.appendChild(hint);
    }
  }

  async function loadCurrent(prefill) {
    var res = await fetch('/api/announce?t=' + Date.now(), {
      cache: 'no-store',
      headers: { Accept: 'application/json' }
    });
    var data = await res.json();
    var announcement = data && data.announcement;
    currentEl.textContent = announcement ? announcement.text : 'Nothing is posted right now.';
    if (prefill && announcement && !messageEl.value) {
      messageEl.value = announcement.text || '';
      hrefEl.value = announcement.href || '';
      labelEl.value = announcement.linkLabel || '';
      if (announcement.style) styleEl.value = announcement.style;
      updatePreview();
    }
    return announcement;
  }

  function lock(message) {
    sessionStorage.removeItem(TOKEN_KEY);
    showLogin();
    setStatus(loginStatus, message || '', true);
    passwordInput.focus();
  }

  function handleEditorError(err) {
    if (err && err.status === 401) {
      lock('Enter the password again.');
      return;
    }
    setStatus(editorStatus, err && err.message ? err.message : 'Request failed.', true);
  }

  async function unlock(event) {
    event.preventDefault();
    var password = passwordInput.value;
    passwordInput.value = '';
    setStatus(loginStatus, '', false);
    var submit = loginForm.querySelector('button');
    submit.disabled = true;
    try {
      var data = await api('/api/announce/login', {
        method: 'POST',
        anonymous: true,
        body: JSON.stringify({ password: password })
      });
      password = '';
      sessionStorage.setItem(TOKEN_KEY, data.token);
      applyStorage(data);
      showEditor();
      setStatus(editorStatus, '', false);
      await loadCurrent(true);
      if (window.dssAnnounce) await window.dssAnnounce.refresh(true);
      messageEl.focus();
    } catch (err) {
      password = '';
      setStatus(loginStatus, err.message || 'That password is not correct.', true);
      passwordInput.focus();
    } finally {
      submit.disabled = false;
    }
  }

  async function post() {
    setStatus(editorStatus, '', false);
    postBtn.disabled = true;
    try {
      await api('/api/announce', {
        method: 'POST',
        body: JSON.stringify({
          text: messageEl.value,
          href: hrefEl.value,
          linkLabel: labelEl.value,
          style: styleEl.value
        })
      });
      setStatus(editorStatus, 'Posted.', false);
      await loadCurrent(false);
      if (window.dssAnnounce) await window.dssAnnounce.refresh(true);
    } catch (err) {
      handleEditorError(err);
    } finally {
      postBtn.disabled = false;
    }
  }

  async function clearAnnouncement() {
    if (!window.confirm('Take the announcement off the site?')) return;
    setStatus(editorStatus, '', false);
    clearBtn.disabled = true;
    try {
      await api('/api/announce', { method: 'DELETE' });
      messageEl.value = '';
      hrefEl.value = '';
      labelEl.value = '';
      styleEl.value = 'info';
      updatePreview();
      setStatus(editorStatus, 'Cleared.', false);
      await loadCurrent(false);
      if (window.dssAnnounce) await window.dssAnnounce.refresh(true);
    } catch (err) {
      handleEditorError(err);
    } finally {
      clearBtn.disabled = false;
    }
  }

  loginForm.addEventListener('submit', unlock);
  postBtn.addEventListener('click', post);
  clearBtn.addEventListener('click', clearAnnouncement);
  lockBtn.addEventListener('click', function () { lock('This page is locked.'); });
  [messageEl, hrefEl, labelEl, styleEl].forEach(function (el) {
    el.addEventListener('input', updatePreview);
    el.addEventListener('change', updatePreview);
  });

  if (sessionStorage.getItem(TOKEN_KEY)) {
    showEditor();
    api('/api/announce/session').then(function (info) {
      applyStorage(info);
      return loadCurrent(true);
    }).then(function () {
      if (window.dssAnnounce) return window.dssAnnounce.refresh(true);
    }).catch(function (err) {
      if (err.status === 401) lock('Enter the password again.');
      else setStatus(loginStatus, err.message, true);
    });
  }

  updatePreview();
})();
