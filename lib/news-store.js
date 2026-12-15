'use strict';

/*
 * Headline archive storage.
 *
 * Render's disk is wiped when the container is replaced, so the durable
 * path reuses the announcement GitHub token and writes news-archive.json
 * on the data branch. That branch is not the one Render deploys.
 * With no token and no NEWS_ARCHIVE_FILE, the archive stays in memory.
 */

const fs = require('fs');
const path = require('path');

const DEFAULT_REPO = 'ddemby424/demby-software-systems';
const DEFAULT_BRANCH = 'announce-data';
const DEFAULT_PATH = 'news-archive.json';
const DEFAULT_BASE = 'main';
const MAX_BYTES = 100000;

function expose(message, status) {
  const err = new Error(message);
  err.expose = true;
  if (status) err.status = status;
  return err;
}

function createMemoryNewsStore() {
  let data = { items: [], savedAt: '' };
  return {
    kind: 'memory',
    persistent: false,
    async load() {
      return { items: data.items.slice(), savedAt: data.savedAt };
    },
    async save(next) {
      data = {
        items: Array.isArray(next && next.items) ? next.items.slice() : [],
        savedAt: next && typeof next.savedAt === 'string' ? next.savedAt : ''
      };
      return { items: data.items.slice(), savedAt: data.savedAt };
    }
  };
}

function parseArchive(text) {
  if (!text || text.length > MAX_BYTES) return null;
  let parsed;
  try { parsed = JSON.parse(text); } catch (e) { return null; }
  if (Array.isArray(parsed)) return { items: parsed, savedAt: '' };
  if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.items)) return null;
  return {
    items: parsed.items,
    savedAt: typeof parsed.savedAt === 'string' ? parsed.savedAt : ''
  };
}

function isInsidePublic(filePath) {
  const root = path.resolve(__dirname, '..', 'public');
  const full = path.resolve(filePath);
  return full === root || full.indexOf(root + path.sep) === 0;
}

function createFileNewsStore(filePath, deps) {
  const log = (deps && deps.log) || console;
  const resolved = path.resolve(String(filePath || ''));
  return {
    kind: 'file',
    persistent: true,
    path: resolved,
    async load() {
      let text;
      try {
        text = await fs.promises.readFile(resolved, 'utf8');
      } catch (err) {
        if (err && err.code === 'ENOENT') return { items: [], savedAt: '' };
        log.error('[news] Could not read the headline archive file.');
        return null;
      }
      const parsed = parseArchive(text);
      if (!parsed) {
        log.error('[news] The headline archive file is not usable. It was left in place.');
        return null;
      }
      return parsed;
    },
    async save(next) {
      const body = JSON.stringify({
        savedAt: next && typeof next.savedAt === 'string' ? next.savedAt : '',
        items: Array.isArray(next && next.items) ? next.items : []
      });
      if (Buffer.byteLength(body) > MAX_BYTES) throw expose('The headline archive is too large to store.');
      await fs.promises.mkdir(path.dirname(resolved), { recursive: true });
      const tmp = resolved + '.tmp';
      await fs.promises.writeFile(tmp, body);
      await fs.promises.rename(tmp, resolved);
      return next;
    }
  };
}

function isSafeName(value) {
  return typeof value === 'string' && /^[A-Za-z0-9._-]{1,80}$/.test(value);
}

function checkGitHubSettings(settings) {
  if (!settings.token) return 'ANNOUNCE_GITHUB_TOKEN is empty.';
  if (settings.token.length > 500) return 'ANNOUNCE_GITHUB_TOKEN is not a usable token.';
  if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(settings.repo)) {
    return 'ANNOUNCE_GITHUB_REPO must look like owner/name.';
  }
  if (!isSafeName(settings.branch) || !isSafeName(settings.baseBranch)) {
    return 'Headline branch names must use letters, numbers, dots, underscores, or hyphens.';
  }
  if (settings.branch === settings.baseBranch) {
    return 'The headline branch must differ from the deployed branch so a save does not redeploy the site.';
  }
  if (!/^[A-Za-z0-9._-]+\.json$/.test(settings.path)) {
    return 'NEWS_GITHUB_PATH must be a single JSON file name.';
  }
  if (settings.path === settings.announcePath) {
    return 'NEWS_GITHUB_PATH must not be the announcement file.';
  }
  return '';
}

function githubMessage(status, action) {
  if (status === 401) return 'GitHub rejected the token used for the headline archive.';
  if (status === 403) return 'The GitHub token needs Contents read and write permission for the headline archive.';
  if (status === 404 && action === 'base') return 'The base branch was not found.';
  if (status === 404) return 'The GitHub repository was not found, or the token cannot see it.';
  if (status === 409) return 'The headline archive changed at the same time.';
  if (status === 422) return 'GitHub refused the headline archive update.';
  return 'Could not save the headline archive to GitHub.';
}

function createGitHubNewsStore(options) {
  const settings = {
    token: String(options.token || '').trim(),
    repo: options.repo || DEFAULT_REPO,
    branch: options.branch || DEFAULT_BRANCH,
    path: options.path || DEFAULT_PATH,
    baseBranch: options.baseBranch || DEFAULT_BASE,
    announcePath: options.announcePath || 'announcement.json',
    fetch: options.fetch,
    log: options.log || console
  };
  const problem = checkGitHubSettings(settings);
  if (problem) {
    return { kind: 'github', persistent: false, warning: problem };
  }
  if (typeof settings.fetch !== 'function') {
    return { kind: 'github', persistent: false, warning: 'This server cannot reach GitHub to store headlines.' };
  }

  const parts = settings.repo.split('/');
  const repoPath = encodeURIComponent(parts[0]) + '/' + encodeURIComponent(parts[1]);
  const filePath = encodeURIComponent(settings.path);
  let tail = Promise.resolve();

  function enqueue(fn) {
    const run = tail.then(fn, fn);
    tail = run.then(function () {}, function () {});
    return run;
  }

  function fail(status, action) {
    settings.log.error('[news] GitHub responded ' + status + ' during ' + action);
    return expose(githubMessage(status, action), status);
  }

  async function request(method, apiPath, body, action) {
    let res;
    try {
      res = await settings.fetch('https://api.github.com' + apiPath, {
        method: method,
        redirect: 'error',
        headers: {
          Accept: 'application/vnd.github+json',
          Authorization: 'Bearer ' + settings.token,
          'User-Agent': 'demby-software-systems-news',
          'X-GitHub-Api-Version': '2022-11-28',
          ...(body ? { 'Content-Type': 'application/json' } : {})
        },
        body: body ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(8000)
      });
    } catch (err) {
      settings.log.error('[news] GitHub request failed during ' + action);
      const wrapped = expose('Could not reach GitHub for the headline archive.');
      wrapped.cause = err;
      throw wrapped;
    }
    const text = await res.text();
    let parsed = null;
    if (text) {
      try { parsed = JSON.parse(text); } catch (e) { parsed = { message: 'unreadable' }; }
    }
    return { status: res.status, body: parsed };
  }

  async function ensureBranch() {
    const current = await request(
      'GET',
      '/repos/' + repoPath + '/git/ref/heads/' + encodeURIComponent(settings.branch),
      null,
      'branch'
    );
    if (current.status === 200) return;
    if (current.status !== 404) throw fail(current.status, 'branch');
    const base = await request(
      'GET',
      '/repos/' + repoPath + '/git/ref/heads/' + encodeURIComponent(settings.baseBranch),
      null,
      'base'
    );
    if (base.status !== 200 || !base.body || !base.body.object || typeof base.body.object.sha !== 'string') {
      throw fail(base.status === 200 ? 422 : base.status, 'base');
    }
    const created = await request('POST', '/repos/' + repoPath + '/git/refs', {
      ref: 'refs/heads/' + settings.branch,
      sha: base.body.object.sha
    }, 'branch');
    if (created.status !== 201 && created.status !== 422) throw fail(created.status, 'branch');
  }

  function contentsPath() {
    return '/repos/' + repoPath + '/contents/' + filePath + '?ref=' + encodeURIComponent(settings.branch);
  }

  async function readFile() {
    return request('GET', contentsPath(), null, 'read');
  }

  async function load() {
    let res;
    try {
      res = await readFile();
    } catch (err) {
      return null;
    }
    if (res.status === 404) return { items: [], savedAt: '' };
    if (res.status !== 200) {
      settings.log.error('[news] GitHub responded ' + res.status + ' during read');
      return null;
    }
    if (!res.body || typeof res.body.content !== 'string') return null;
    const decoded = Buffer.from(res.body.content.replace(/\s/g, ''), 'base64').toString('utf8');
    const parsed = parseArchive(decoded);
    if (!parsed) return null;
    return parsed;
  }

  async function writeOnce(data) {
    await ensureBranch();
    const existing = await readFile();
    let sha = '';
    if (existing.status === 200) {
      sha = existing.body && typeof existing.body.sha === 'string' ? existing.body.sha : '';
      if (!sha) throw fail(422, 'save');
    } else if (existing.status !== 404) {
      throw fail(existing.status, 'save');
    }
    const payload = {
      message: 'Update tech headline archive',
      content: Buffer.from(JSON.stringify({
        savedAt: data.savedAt || '',
        items: data.items || []
      }) + '\n', 'utf8').toString('base64'),
      branch: settings.branch
    };
    if (sha) payload.sha = sha;
    return request('PUT', '/repos/' + repoPath + '/contents/' + filePath, payload, 'save');
  }

  async function save(data) {
    return enqueue(async function () {
      const body = JSON.stringify(data || {});
      if (Buffer.byteLength(body) > MAX_BYTES) throw expose('The headline archive is too large to store.');
      let put = await writeOnce(data);
      if (put.status === 409) put = await writeOnce(data);
      if (put.status !== 200 && put.status !== 201) throw fail(put.status, 'save');
      return data;
    });
  }

  return {
    kind: 'github',
    persistent: true,
    repo: settings.repo,
    branch: settings.branch,
    path: settings.path,
    load: load,
    save: save
  };
}

function createNewsStoreFromEnv(env, deps) {
  const log = (deps && deps.log) || console;
  const fetchImpl = (deps && deps.fetch) || global.fetch;
  env = env || {};
  try {
    const file = String(env.NEWS_ARCHIVE_FILE || '').trim();
    if (file) {
      if (/[\r\n]/.test(file) || isInsidePublic(file)) {
        log.error('[news] NEWS_ARCHIVE_FILE is not a usable path. Headlines will stay in memory.');
        return createMemoryNewsStore();
      }
      log.log('[news] Headlines will be saved on disk at ' + path.resolve(file) + '.');
      return createFileNewsStore(file, { log: log });
    }
    const token = String(env.ANNOUNCE_GITHUB_TOKEN || '').trim();
    if (!token) {
      log.warn('[news] Headline archive is in memory. A restart rebuilds it from the source feeds. Story links stay stable. Set ANNOUNCE_GITHUB_TOKEN or NEWS_ARCHIVE_FILE to keep the list across restarts.');
      return createMemoryNewsStore();
    }
    const announcePath = String(env.ANNOUNCE_GITHUB_PATH || 'announcement.json').trim() || 'announcement.json';
    const store = createGitHubNewsStore({
      token: token,
      repo: env.ANNOUNCE_GITHUB_REPO || DEFAULT_REPO,
      branch: env.NEWS_GITHUB_BRANCH || env.ANNOUNCE_GITHUB_BRANCH || DEFAULT_BRANCH,
      path: env.NEWS_GITHUB_PATH || DEFAULT_PATH,
      baseBranch: env.ANNOUNCE_GITHUB_BASE || DEFAULT_BASE,
      announcePath: announcePath,
      fetch: fetchImpl,
      log: log
    });
    if (!store.persistent) {
      log.error('[news] ' + store.warning + ' Headlines will stay in memory.');
      return createMemoryNewsStore();
    }
    log.log('[news] Headlines will be saved to GitHub ' + store.repo + ' on branch ' + store.branch + ' (' + store.path + '). That branch is not deployed.');
    return store;
  } catch (err) {
    log.error('[news] Could not set up headline storage. Using memory.');
    return createMemoryNewsStore();
  }
}

module.exports = {
  DEFAULT_REPO: DEFAULT_REPO,
  DEFAULT_BRANCH: DEFAULT_BRANCH,
  DEFAULT_PATH: DEFAULT_PATH,
  createMemoryNewsStore: createMemoryNewsStore,
  createFileNewsStore: createFileNewsStore,
  createGitHubNewsStore: createGitHubNewsStore,
  createNewsStoreFromEnv: createNewsStoreFromEnv
};
