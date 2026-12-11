'use strict';

/*
 * Durable announcement storage.
 *
 * Render's filesystem is wiped on restart, so the durable backend writes a
 * single JSON file to a side branch through the GitHub Contents API. That
 * branch is separate from main, which keeps a post from redeploying the site.
 * When ANNOUNCE_GITHUB_TOKEN is unset or the settings are unusable, the store
 * falls back to memory and the process logs a warning.
 */

const DEFAULT_REPO = 'ddemby424/demby-software-systems';
const DEFAULT_BRANCH = 'announce-data';
const DEFAULT_PATH = 'announcement.json';
const DEFAULT_BASE = 'main';

function expose(message, status) {
  const err = new Error(message);
  err.expose = true;
  if (status) err.status = status;
  return err;
}

function createMemoryStore(warning) {
  let current = null;
  return {
    kind: 'memory',
    persistent: false,
    warning: warning || 'Announcements are stored in memory and will be lost when the server restarts.',
    async read() {
      return current;
    },
    async write(announcement) {
      current = announcement;
      return current;
    }
  };
}

function createBrokenStore(message) {
  return {
    kind: 'github',
    persistent: false,
    warning: message,
    async read() {
      throw expose(message);
    },
    async write() {
      throw expose(message);
    }
  };
}

function isSafeName(value) {
  return typeof value === 'string' && /^[A-Za-z0-9._-]{1,80}$/.test(value);
}

function checkSettings(settings) {
  if (!settings.token) return 'ANNOUNCE_GITHUB_TOKEN is empty.';
  if (settings.token.length > 500) return 'ANNOUNCE_GITHUB_TOKEN is not a usable token.';
  if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(settings.repo)) {
    return 'ANNOUNCE_GITHUB_REPO must look like owner/name.';
  }
  if (!isSafeName(settings.branch) || !isSafeName(settings.baseBranch)) {
    return 'Announcement branch names must use letters, numbers, dots, underscores, or hyphens.';
  }
  if (settings.branch === settings.baseBranch) {
    return 'ANNOUNCE_GITHUB_BRANCH must differ from ANNOUNCE_GITHUB_BASE so a post does not update the deployed branch.';
  }
  if (!/^[A-Za-z0-9._-]+\.json$/.test(settings.path)) {
    return 'ANNOUNCE_GITHUB_PATH must be a single JSON file name.';
  }
  return '';
}

function githubMessage(status, action) {
  if (status === 401) return 'GitHub rejected the announcement token.';
  if (status === 403) return 'The GitHub token needs Contents read and write permission on this repository.';
  if (status === 404 && action === 'base') {
    return 'The base branch was not found. Set ANNOUNCE_GITHUB_BASE to this repo\'s default branch.';
  }
  if (status === 404) return 'The GitHub repository was not found, or the token cannot see it.';
  if (status === 409) return 'The announcement file changed at the same time. Try again.';
  if (status === 422) return 'GitHub refused the announcement update.';
  return 'Could not save the announcement to GitHub.';
}

function createGitHubStore(options) {
  const settings = {
    token: String(options.token || '').trim(),
    repo: options.repo || DEFAULT_REPO,
    branch: options.branch || DEFAULT_BRANCH,
    path: options.path || DEFAULT_PATH,
    baseBranch: options.baseBranch || DEFAULT_BASE,
    fetch: options.fetch,
    log: options.log || console
  };
  const problem = checkSettings(settings);
  if (problem) return createBrokenStore(problem);
  if (typeof settings.fetch !== 'function') {
    return createBrokenStore('This server cannot reach GitHub to store announcements.');
  }

  const [owner, name] = settings.repo.split('/');
  const repoPath = encodeURIComponent(owner) + '/' + encodeURIComponent(name);
  const filePath = encodeURIComponent(settings.path);
  let tail = Promise.resolve();

  function enqueue(fn) {
    const run = tail.then(fn, fn);
    tail = run.then(function () {}, function () {});
    return run;
  }

  function fail(status, action) {
    settings.log.error('[announce] GitHub responded ' + status + ' during ' + action);
    return expose(githubMessage(status, action), status);
  }

  async function request(method, apiPath, body, action) {
    let res;
    try {
      res = await settings.fetch('https://api.github.com' + apiPath, {
        method: method,
        headers: {
          Accept: 'application/vnd.github+json',
          Authorization: 'Bearer ' + settings.token,
          'User-Agent': 'demby-software-systems-announce',
          'X-GitHub-Api-Version': '2022-11-28',
          ...(body ? { 'Content-Type': 'application/json' } : {})
        },
        body: body ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(8000)
      });
    } catch (err) {
      settings.log.error('[announce] GitHub request failed during ' + action);
      const wrapped = expose(
        action === 'save'
          ? 'Could not reach GitHub to save the announcement.'
          : 'Could not reach GitHub to load the announcement.'
      );
      wrapped.cause = err;
      throw wrapped;
    }
    const text = await res.text();
    let parsed = null;
    if (text) {
      try {
        parsed = JSON.parse(text);
      } catch (e) {
        parsed = { message: String(text).slice(0, 180) };
      }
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
    // 422 means the branch appeared between the lookup and the create.
    if (created.status !== 201 && created.status !== 422) throw fail(created.status, 'branch');
  }

  function contentsPath() {
    return '/repos/' + repoPath + '/contents/' + filePath + '?ref=' + encodeURIComponent(settings.branch);
  }

  async function readFile() {
    return request('GET', contentsPath(), null, 'read');
  }

  async function read() {
    const res = await readFile();
    if (res.status === 404) return null;
    if (res.status !== 200) throw fail(res.status, 'read');
    if (!res.body || typeof res.body.content !== 'string') {
      throw expose('The announcement file could not be read.');
    }
    const decoded = Buffer.from(res.body.content.replace(/\s/g, ''), 'base64').toString('utf8');
    if (decoded.length > 20000) throw expose('The announcement file is too large.');
    let parsed;
    try {
      parsed = JSON.parse(decoded);
    } catch (e) {
      throw expose('The announcement file is not valid JSON.');
    }
    if (!parsed || typeof parsed !== 'object') return null;
    return Object.prototype.hasOwnProperty.call(parsed, 'announcement') ? parsed.announcement : null;
  }

  async function writeOnce(announcement) {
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
      message: announcement ? 'Update site announcement' : 'Clear site announcement',
      content: Buffer.from(JSON.stringify({ announcement: announcement }, null, 2) + '\n', 'utf8').toString('base64'),
      branch: settings.branch
    };
    if (sha) payload.sha = sha;
    const put = await request('PUT', '/repos/' + repoPath + '/contents/' + filePath, payload, 'save');
    return put;
  }

  async function write(announcement) {
    return enqueue(async function () {
      let put = await writeOnce(announcement);
      if (put.status === 409) put = await writeOnce(announcement);
      if (put.status !== 200 && put.status !== 201) throw fail(put.status, 'save');
      return announcement;
    });
  }

  return {
    kind: 'github',
    persistent: true,
    repo: settings.repo,
    branch: settings.branch,
    path: settings.path,
    read: read,
    write: write
  };
}

function createStoreFromEnv(env, deps) {
  const log = (deps && deps.log) || console;
  const token = String((env && env.ANNOUNCE_GITHUB_TOKEN) || '').trim();
  if (!token) {
    log.warn('[announce] ANNOUNCE_GITHUB_TOKEN is not set. Announcements are stored in memory and will be lost when the server restarts.');
    return createMemoryStore();
  }
  const store = createGitHubStore({
    token: token,
    repo: (env && env.ANNOUNCE_GITHUB_REPO) || DEFAULT_REPO,
    branch: (env && env.ANNOUNCE_GITHUB_BRANCH) || DEFAULT_BRANCH,
    path: (env && env.ANNOUNCE_GITHUB_PATH) || DEFAULT_PATH,
    baseBranch: (env && env.ANNOUNCE_GITHUB_BASE) || DEFAULT_BASE,
    fetch: (deps && deps.fetch) || global.fetch,
    log: log
  });
  if (!store.persistent) {
    log.error('[announce] ' + store.warning);
    return store;
  }
  log.log('[announce] Announcements will be saved to GitHub ' + store.repo + ' on branch ' + store.branch + '.');
  return store;
}

module.exports = {
  DEFAULT_REPO: DEFAULT_REPO,
  DEFAULT_BRANCH: DEFAULT_BRANCH,
  DEFAULT_PATH: DEFAULT_PATH,
  DEFAULT_BASE: DEFAULT_BASE,
  createMemoryStore: createMemoryStore,
  createGitHubStore: createGitHubStore,
  createStoreFromEnv: createStoreFromEnv
};
