// One-click publish from the local desktop studio to GitHub Pages.
// Commits only public/api/content.json + public/uploads/* through the Git Data
// API, then waits for the existing Pages workflow and verifies the live JSON.
import { createHash } from 'node:crypto';
import { existsSync, promises as fs, readFileSync } from 'node:fs';
import { join } from 'node:path';

const API = 'https://api.github.com';
const CLIENT_ID = '178c6fc778ccc68e1d6a';
const SCOPE = 'repo workflow read:org';
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const iso = () => new Date().toISOString();
const stamp = () => new Date().toLocaleTimeString('zh-CN', { hour12: false });
const pagesUrlFor = (owner, repo) => `https://${String(owner || '').toLowerCase()}.github.io/${repo}/`;

function gitBlobSha(buffer) {
  return createHash('sha1').update(`blob ${buffer.length}\0`).update(buffer).digest('hex');
}

function readJsonSync(file, fallback = null) {
  try {
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch {
    return fallback;
  }
}

async function writeJson(file, data) {
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
  await fs.writeFile(tmp, `${JSON.stringify(data, null, 2)}\n`, 'utf8');
  await fs.rename(tmp, file);
}

export class SiteSyncer {
  constructor({ store, root, dataDir, repo = 'yuji-bird-journal', branch = 'main' }) {
    this.store = store;
    this.root = root;
    this.dataDir = dataDir;
    this.repoDefault = repo;
    this.branchDefault = branch;
    this.configFile = join(dataDir, 'github-sync.json');
    this.stateFile = join(dataDir, 'sync-state.json');
    this.pendingDevice = null;
    this.userCache = null;
    this.userCacheAt = 0;
    this.busy = false;
    this.running = null;
    this.state = {
      busy: false,
      phase: 'idle',
      progress: 0,
      message: '尚未同步过',
      log: [],
      error: null,
      commitSha: null,
      commitUrl: null,
      workflowUrl: null,
      pagesUrl: null,
      lastSyncAt: null,
      startedAt: null,
      updatedAt: iso(),
    };
  }

  async init() {
    const saved = readJsonSync(this.stateFile, null);
    if (saved && typeof saved === 'object') {
      const lastAt = typeof saved.lastSyncAt === 'string' ? saved.lastSyncAt : null;
      this.state = {
        ...this.state,
        phase: saved.phase === 'error' ? 'error' : saved.commitSha ? 'success' : 'idle',
        progress: saved.commitSha ? 100 : 0,
        message: saved.commitSha ? '上次同步已完成' : '尚未同步过',
        log: Array.isArray(saved.log) ? saved.log.slice(-30) : [],
        error: saved.phase === 'error' ? saved.error || null : null,
        commitSha: saved.commitSha || null,
        commitUrl: saved.commitUrl || null,
        workflowUrl: saved.workflowUrl || null,
        pagesUrl: saved.pagesUrl || null,
        lastSyncAt: lastAt,
        updatedAt: saved.updatedAt || iso(),
      };
    }
  }

  _update(patch) {
    this.state = { ...this.state, ...patch, updatedAt: iso() };
  }

  _log(line) {
    this.state.log = [...this.state.log, `${stamp()}  ${line}`].slice(-40);
    this.state.updatedAt = iso();
  }

  _tokenInfo() {
    const envToken = (process.env.GITHUB_TOKEN || process.env.STUDIO_GITHUB_TOKEN || '').trim();
    if (envToken) {
      return {
        token: envToken,
        source: 'env',
        login: process.env.GITHUB_OWNER || null,
        owner: process.env.GITHUB_OWNER || null,
        repo: process.env.GITHUB_REPO || this.repoDefault,
        branch: process.env.GITHUB_BRANCH || this.branchDefault,
      };
    }
    const saved = readJsonSync(this.configFile, null);
    if (saved && typeof saved.token === 'string' && saved.token) {
      return {
        token: saved.token,
        source: 'oauth',
        login: saved.login || saved.owner || null,
        owner: saved.owner || saved.login || null,
        repo: saved.repo || this.repoDefault,
        branch: saved.branch || this.branchDefault,
        name: saved.name || null,
        avatarUrl: saved.avatarUrl || null,
      };
    }
    // Development convenience: reuse the already-authorised local deploy tool.
    const devAuth = readJsonSync(join(this.root, '_tools', 'github-auth.json'), null);
    if (devAuth && typeof devAuth.token === 'string' && devAuth.token) {
      const devUser = readJsonSync(join(this.root, '_tools', 'github-user.json'), {});
      const login = devUser.login || devAuth.login || null;
      return {
        token: devAuth.token,
        source: 'dev',
        login,
        owner: login,
        repo: process.env.GITHUB_REPO || this.repoDefault,
        branch: process.env.GITHUB_BRANCH || this.branchDefault,
        name: devUser.name || null,
        avatarUrl: devUser.avatar_url || null,
      };
    }
    return { token: null, source: 'none', login: null, owner: null, repo: this.repoDefault, branch: this.branchDefault };
  }

  async _api(token, method, path, body, { allow = [], retries = 4 } = {}) {
    let attempt = 0;
    for (;;) {
      try {
        const response = await fetch(API + path, {
          method,
          headers: {
            Authorization: `Bearer ${token}`,
            Accept: 'application/vnd.github+json',
            'X-GitHub-Api-Version': '2022-11-28',
            'User-Agent': 'yuji-atlas-studio',
            ...(body ? { 'Content-Type': 'application/json' } : {}),
          },
          body: body ? JSON.stringify(body) : undefined,
          signal: AbortSignal.timeout(45000),
        });
        const text = await response.text();
        let data = null;
        try {
          data = text ? JSON.parse(text) : null;
        } catch {
          data = text;
        }
        if (response.ok || allow.includes(response.status)) {
          return { status: response.status, data, headers: response.headers };
        }
        if (response.status >= 500 && attempt < retries) {
          attempt += 1;
          await sleep(1500 * attempt);
          continue;
        }
        const detail =
          data && typeof data === 'object' && typeof data.message === 'string'
            ? data.message
            : typeof data === 'string'
              ? data.slice(0, 200)
              : '';
        throw new Error(`${method} ${path} → ${response.status}${detail ? `：${detail}` : ''}`);
      } catch (err) {
        if (err.message?.includes('→')) throw err;
        if (attempt < retries) {
          attempt += 1;
          await sleep(1500 * attempt);
          continue;
        }
        throw err;
      }
    }
  }

  async _user(tokenInfo) {
    if (tokenInfo.login && tokenInfo.owner) return { login: tokenInfo.login, owner: tokenInfo.owner };
    const now = Date.now();
    if (this.userCache && now - this.userCacheAt < 5 * 60 * 1000) return this.userCache;
    const res = await this._api(tokenInfo.token, 'GET', '/user');
    this.userCache = {
      login: res.data.login,
      owner: tokenInfo.owner || res.data.login,
      name: res.data.name || null,
      avatarUrl: res.data.avatar_url || null,
    };
    this.userCacheAt = now;
    return this.userCache;
  }

  async githubStatus() {
    const info = this._tokenInfo();
    const base = {
      connected: Boolean(info.token),
      login: info.login || null,
      name: info.name || null,
      avatarUrl: info.avatarUrl || null,
      owner: info.owner || info.login || null,
      repo: info.repo,
      branch: info.branch,
      pagesUrl: null,
      repoUrl: null,
      source: info.source,
    };
    if (!info.token) return base;
    try {
      const user = await this._user(info);
      base.login = user.login || base.login;
      base.owner = info.owner || user.login;
      base.name = base.name || user.name || null;
      base.avatarUrl = base.avatarUrl || user.avatarUrl || null;
    } catch {
      // Keep the cached login; the sync attempt will surface real API errors.
    }
    if (base.owner) {
      base.repoUrl = `https://github.com/${base.owner}/${base.repo}`;
      base.pagesUrl = pagesUrlFor(base.owner, base.repo);
    }
    return base;
  }

  async status() {
    const info = this._tokenInfo();
    return { ...this.state, configured: Boolean(info.token) };
  }

  // ---- GitHub device flow (no client secret required) ----------------------
  async startDeviceFlow() {
    let lastErr = null;
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        const response = await fetch('https://github.com/login/device/code', {
          method: 'POST',
          headers: { Accept: 'application/json', 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({ client_id: CLIENT_ID, scope: SCOPE }),
          signal: AbortSignal.timeout(15000),
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok || !data.device_code) {
          throw new Error(data.error_description || data.error || `GitHub 设备登录初始化失败（${response.status}）`);
        }
        this.pendingDevice = {
          deviceCode: data.device_code,
          expiresAt: Date.now() + Number(data.expires_in || 900) * 1000,
          interval: Math.max(5, Number(data.interval || 5)),
        };
        return {
          userCode: data.user_code,
          verificationUri: data.verification_uri,
          expiresIn: Number(data.expires_in || 900),
          interval: this.pendingDevice.interval,
        };
      } catch (err) {
        lastErr = err;
        await sleep(1000);
      }
    }
    throw new Error(`无法连接 GitHub 设备登录：${lastErr?.message || '网络错误'}`);
  }

  async pollDeviceFlow() {
    const pending = this.pendingDevice;
    if (!pending) return { status: 'error', error: '请先点击“连接 GitHub”获取设备码。' };
    if (Date.now() > pending.expiresAt) {
      this.pendingDevice = null;
      return { status: 'expired', error: '设备码已过期，请重新获取。' };
    }
    let response;
    try {
      response = await fetch('https://github.com/login/oauth/access_token', {
        method: 'POST',
        headers: { Accept: 'application/json', 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          client_id: CLIENT_ID,
          device_code: pending.deviceCode,
          grant_type: 'urn:ietf:params:oauth:grant-type:device_code',
        }),
        signal: AbortSignal.timeout(12000),
      });
    } catch (err) {
      return { status: 'pending', error: err.message };
    }
    const data = await response.json().catch(() => ({}));
    if (data.error === 'authorization_pending' || data.error === 'slow_down') {
      return { status: 'pending' };
    }
    if (data.error === 'expired_token') {
      this.pendingDevice = null;
      return { status: 'expired', error: '设备码已过期，请重新获取。' };
    }
    if (data.error === 'access_denied') {
      this.pendingDevice = null;
      return { status: 'error', error: '你取消了 GitHub 授权。' };
    }
    if (data.error || !data.access_token) {
      return { status: 'error', error: data.error_description || data.error || 'GitHub 授权失败' };
    }
    const token = data.access_token;
    this.pendingDevice = null;
    const userRes = await this._api(token, 'GET', '/user');
    const user = userRes.data;
    const record = {
      token,
      login: user.login,
      owner: user.login,
      name: user.name || null,
      avatarUrl: user.avatar_url || null,
      repo: this.repoDefault,
      branch: this.branchDefault,
      createdAt: iso(),
    };
    await fs.mkdir(this.dataDir, { recursive: true });
    await fs.writeFile(this.configFile, `${JSON.stringify(record, null, 2)}\n`, {
      encoding: 'utf8',
      mode: 0o600,
    });
    this.userCache = { login: user.login, owner: user.login, name: user.name || null, avatarUrl: user.avatar_url || null };
    this.userCacheAt = Date.now();
    return { status: 'connected', login: user.login };
  }

  async disconnect() {
    this.pendingDevice = null;
    this.userCache = null;
    try {
      await fs.unlink(this.configFile);
    } catch (err) {
      if (err.code !== 'ENOENT') throw err;
    }
    return { ok: true };
  }

  /** Save a manually supplied GitHub token after verifying it against /user. */
  async saveToken(rawToken) {
    const token = String(rawToken || '').trim();
    if (!token || token.length < 20 || /\s/.test(token)) {
      throw new Error('GitHub Token 格式不正确，请粘贴完整的 Personal Access Token。');
    }
    const userRes = await this._api(token, 'GET', '/user');
    const user = userRes.data;
    const record = {
      token,
      login: user.login,
      owner: user.login,
      name: user.name || null,
      avatarUrl: user.avatar_url || null,
      repo: this.repoDefault,
      branch: this.branchDefault,
      createdAt: iso(),
    };
    await fs.mkdir(this.dataDir, { recursive: true });
    await fs.writeFile(this.configFile, `${JSON.stringify(record, null, 2)}\n`, {
      encoding: 'utf8',
      mode: 0o600,
    });
    this.userCache = {
      login: user.login,
      owner: user.login,
      name: user.name || null,
      avatarUrl: user.avatar_url || null,
    };
    this.userCacheAt = Date.now();
    return { status: 'connected', login: user.login };
  }

  // ---- Sync ----------------------------------------------------------------
  async startSync() {
    if (this.busy) return { started: false, sync: await this.status() };
    const info = this._tokenInfo();
    if (!info.token) {
      return { started: false, sync: await this.status() };
    }
    this.busy = true;
    this._update({
      busy: true,
      phase: 'preparing',
      progress: 3,
      message: '正在整理本地照片与词条…',
      error: null,
      log: [],
      commitSha: null,
      commitUrl: null,
      workflowUrl: null,
      startedAt: iso(),
    });
    this._log('开始同步到 GitHub Pages');
    this.running = this._runSync(info)
      .catch((err) => {
        const message = err instanceof Error ? err.message : String(err);
        this._log(`同步失败：${message}`);
        this._update({ phase: 'error', error: message, message: '同步失败', progress: 0 });
      })
      .finally(async () => {
        this.busy = false;
        this._update({ busy: false });
        try {
          await writeJson(this.stateFile, {
            phase: this.state.phase,
            lastSyncAt: this.state.lastSyncAt,
            commitSha: this.state.commitSha,
            commitUrl: this.state.commitUrl,
            workflowUrl: this.state.workflowUrl,
            pagesUrl: this.state.pagesUrl,
            error: this.state.error,
            log: this.state.log.slice(-30),
            updatedAt: this.state.updatedAt,
          });
        } catch {
          // Persisting the last-sync summary is best-effort.
        }
      });
    return { started: true, sync: await this.status() };
  }

  async _runSync(info) {
    const token = info.token;
    const user = await this._user(info);
    const owner = info.owner || user.login;
    const repo = info.repo || this.repoDefault;
    const branch = info.branch || this.branchDefault;
    if (!owner) throw new Error('无法确定 GitHub 用户名，请重新连接 GitHub');

    // 1. Build the desired repo files.
    const content = await this.store.getContent();
    const contentJson = `${JSON.stringify(content, null, 2)}\n`;
    const desired = new Map();
    desired.set('public/api/content.json', Buffer.from(contentJson, 'utf8'));
    const uploadNames = [];
    let uploadEntries = [];
    try {
      uploadEntries = await fs.readdir(this.store.uploadDir, { withFileTypes: true });
    } catch {
      uploadEntries = [];
    }
    for (const entry of uploadEntries) {
      if (!entry.isFile() || entry.name.startsWith('.')) continue;
      desired.set(`public/uploads/${entry.name}`, await fs.readFile(join(this.store.uploadDir, entry.name)));
      uploadNames.push(entry.name);
    }
    this._update({ phase: 'preparing', progress: 8, message: '正在读取 GitHub 上的现有内容…' });
    this._log(`本地：${content.sightings.length} 张站主照片，${uploadNames.length} 个上传文件`);

    const refRes = await this._api(token, 'GET', `/repos/${owner}/${repo}/git/ref/heads/${branch}`);
    const baseSha = refRes.data.object.sha;
    const commitRes = await this._api(token, 'GET', `/repos/${owner}/${repo}/git/commits/${baseSha}`);
    const baseTreeSha = commitRes.data.tree.sha;
    const treeRes = await this._api(
      token,
      'GET',
      `/repos/${owner}/${repo}/git/trees/${baseTreeSha}?recursive=1`,
    );
    const remoteTree = treeRes.data?.tree;
    if (!Array.isArray(remoteTree)) throw new Error('无法读取 GitHub 仓库文件树');
    const remoteFiles = new Map(
      remoteTree.filter((item) => item.type === 'blob').map((item) => [item.path, item.sha]),
    );
    this._log(`已有提交 ${baseSha.slice(0, 10)}，共 ${remoteFiles.size} 个文件`);

    const changed = [];
    for (const [path, buffer] of desired) {
      if (remoteFiles.get(path) !== gitBlobSha(buffer)) changed.push({ path, buffer });
    }
    const deletions = [...remoteFiles.keys()].filter(
      (path) =>
        path.startsWith('public/uploads/') &&
        path !== 'public/uploads/.gitkeep' &&
        !desired.has(path),
    );
    if (changed.length === 0 && deletions.length === 0) {
      this._update({
        phase: 'up_to_date',
        progress: 100,
        message: '线上内容已是最新，无需同步',
        commitSha: baseSha,
        commitUrl: `https://github.com/${owner}/${repo}/commit/${baseSha}`,
        pagesUrl: pagesUrlFor(owner, repo),
        lastSyncAt: this.state.lastSyncAt || new Date().toISOString(),
        busy: true,
      });
      this._log('内容与线上一致，跳过提交');
      return;
    }
    this._log(
      `需要更新 ${changed.length} 个文件${deletions.length ? `，移除 ${deletions.length} 个旧文件` : ''}`,
    );

    // 2. Upload changed blobs.
    this._update({ phase: 'uploading', progress: 15, message: `正在上传 ${changed.length} 个文件…` });
    const uploaded = [];
    let done = 0;
    let uploadQueue = [...changed];
    await Promise.all(
      Array.from({ length: Math.min(3, uploadQueue.length) }, async () => {
        for (;;) {
          const item = uploadQueue.shift();
          if (!item) return;
          const blobRes = await this._api(token, 'POST', `/repos/${owner}/${repo}/git/blobs`, {
            content: item.buffer.toString('base64'),
            encoding: 'base64',
          });
          uploaded.push({ path: item.path, mode: '100644', type: 'blob', sha: blobRes.data.sha });
          done += 1;
          this._update({
            progress: Math.round(15 + (done / changed.length) * 42),
            message: `正在上传文件 ${done}/${changed.length}：${item.path.split('/').pop()}`,
          });
        }
      }),
    );
    if (done !== changed.length) throw new Error('部分文件上传未完成，请重试');

    // 3. Create tree + commit, update the branch.
    this._update({ phase: 'committing', progress: 62, message: '正在创建发布提交…' });
    const treeEntries = [
      ...uploaded,
      ...deletions.map((path) => ({ path, mode: '100644', type: 'blob', sha: null })),
    ];
    const newTree = await this._api(token, 'POST', `/repos/${owner}/${repo}/git/trees`, {
      base_tree: baseTreeSha,
      tree: treeEntries,
    });
    const identity = {
      name: user.name || user.login || owner,
      email: `${user.login || owner}@users.noreply.github.com`,
      date: new Date().toISOString(),
    };
    const commit = await this._api(token, 'POST', `/repos/${owner}/${repo}/git/commits`, {
      message: `Sync from Yuji Studio · ${new Date().toLocaleString('zh-CN', { hour12: false })}`,
      tree: newTree.data.sha,
      parents: [baseSha],
      author: identity,
      committer: identity,
    });
    const commitSha = commit.data.sha;
    await this._api(token, 'PATCH', `/repos/${owner}/${repo}/git/refs/heads/${branch}`, {
      sha: commitSha,
      force: false,
    });
    const commitUrl = `https://github.com/${owner}/${repo}/commit/${commitSha}`;
    const pagesUrl = pagesUrlFor(owner, repo);
    this._update({
      phase: 'workflow',
      progress: 68,
      message: '已推送，等待 GitHub Actions 构建 Pages…',
      commitSha,
      commitUrl,
      pagesUrl,
    });
    this._log(`已创建提交 ${commitSha.slice(0, 10)}，等待 Pages 构建`);

    // 4. Wait for the deploy workflow triggered by this commit.
    let run = null;
    let lastSeen = '';
    let dispatchTried = false;
    const deadline = Date.now() + 7 * 60 * 1000;
    while (Date.now() < deadline) {
      await sleep(5000);
      try {
        const runs = await this._api(token, 'GET', `/repos/${owner}/${repo}/actions/runs?per_page=12`);
        const list = Array.isArray(runs.data?.workflow_runs) ? runs.data.workflow_runs : [];
        run = list.find((item) => item.head_sha === commitSha) || null;
        if (!run && !dispatchTried && Date.now() > deadline - 6.5 * 60 * 1000) {
          dispatchTried = true;
          await this._api(
            token,
            'POST',
            `/repos/${owner}/${repo}/actions/workflows/deploy-pages.yml/dispatches`,
            { ref: branch },
            { allow: [409, 422] },
          ).catch(() => undefined);
        }
        if (run) {
          const label = `run #${run.run_number}: ${run.status}${run.conclusion ? ` / ${run.conclusion}` : ''}`;
          if (label !== lastSeen) {
            lastSeen = label;
            this._log(`GitHub Actions ${label}`);
          }
          const elapsed = Date.now() - (Date.parse(this.state.startedAt || '') || Date.now());
          this._update({
            progress: Math.min(88, 70 + Math.round(elapsed / 8000)),
            message: run.status === 'completed' ? '构建完成，正在验证线上内容…' : 'GitHub Actions 正在构建并发布…',
            workflowUrl: run.html_url || null,
          });
          if (run.status === 'completed') break;
        }
      } catch (err) {
        this._log(`查询构建状态失败，稍后重试：${err.message}`);
      }
    }
    if (!run) throw new Error('等待 GitHub Actions 超时，请到仓库 Actions 页面查看构建状态。');
    if (run.conclusion !== 'success') {
      throw new Error(`GitHub Actions 构建失败（${run.conclusion || '未成功'}）：${run.html_url || ''}`);
    }
    this._update({
      phase: 'verifying',
      progress: 93,
      message: 'GitHub Actions 已部署，正在确认线上内容…',
      workflowUrl: run.html_url || null,
    });
    this._log(`Pages 部署成功：${run.html_url || ''}`);

    // 5. Verify the live content.json and mirror it locally so later code pushes
    //    don't accidentally upload stale data.
    let verified = false;
    for (let attempt = 0; attempt < 8; attempt += 1) {
      await sleep(attempt === 0 ? 2500 : 4000);
      try {
        const res = await fetch(`${pagesUrl}api/content.json?sync=${commitSha.slice(0, 8)}&t=${Date.now()}`, {
          cache: 'no-store',
          headers: { 'Cache-Control': 'no-cache' },
          signal: AbortSignal.timeout(25000),
        });
        if (res.ok) {
          const live = await res.json();
          if (JSON.stringify(live) === JSON.stringify(content)) {
            verified = true;
            break;
          }
        }
      } catch {
        // Retry on transient network/CDN errors.
      }
    }
    try {
      await this._mirrorLocal(contentJson, uploadNames);
    } catch (err) {
      this._log(`本地镜像更新失败（不影响线上）：${err.message}`);
    }
    this._log(verified ? '已确认线上内容更新成功' : '已发布；若页面暂未更新，请稍等片刻刷新');
    this._update({
      phase: 'success',
      progress: 100,
      message: verified ? '同步成功，网页端已更新' : '已发布，CDN 可能稍后生效',
      lastSyncAt: new Date().toISOString(),
      workflowUrl: run.html_url || null,
      commitSha,
      commitUrl,
      pagesUrl,
      error: null,
      busy: true,
    });
  }

  async _mirrorLocal(contentJson, uploadNames) {
    const apiDir = join(this.root, 'public', 'api');
    const uploadsDir = join(this.root, 'public', 'uploads');
    if (!existsSync(apiDir)) return;
    await fs.mkdir(uploadsDir, { recursive: true });
    const wanted = new Set(uploadNames);
    for (const name of await fs.readdir(uploadsDir)) {
      if (name === '.gitkeep' || wanted.has(name)) continue;
      const full = join(uploadsDir, name);
      const stat = await fs.stat(full).catch(() => null);
      if (stat?.isFile()) await fs.unlink(full).catch(() => undefined);
    }
    for (const name of uploadNames) {
      await fs.copyFile(join(this.store.uploadDir, name), join(uploadsDir, name));
    }
    await fs.writeFile(join(apiDir, 'content.json'), contentJson, 'utf8');
  }
}
