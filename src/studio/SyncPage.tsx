import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  CloudUpload,
  Copy,
  Eye,
  EyeOff,
  ExternalLink,
  FileText,
  Github,
  KeyRound,
  LoaderCircle,
  RefreshCw,
  ShieldCheck,
  Unplug,
  X,
} from 'lucide-react';
import type { GithubStatus, SyncStatus } from './studioApi';
import { formatTimestamp } from './studioData';
import {
  Badge,
  GITHUB_SOURCE_LABEL,
  SYNC_PHASE_LABEL,
  Spinner,
  copyText,
  shortSha,
  syncPhaseTone,
} from './studioUi';
import type { DeviceFlowState, StudioToastKind } from './types';

export interface SyncPageProps {
  github: GithubStatus;
  sync: SyncStatus;
  device: DeviceFlowState | null;
  dirty: boolean;
  saving: boolean;
  githubBusy: boolean;
  deviceBusy: boolean;
  onSync: () => Promise<void>;
  onRefreshStatus: () => Promise<void>;
  onConnectGithub: () => Promise<void>;
  onCancelDevice: () => void;
  onDisconnect: () => Promise<void>;
  deviceError: string | null;
  tokenOpen: boolean;
  tokenValue: string;
  tokenBusy: boolean;
  tokenError: string | null;
  onToggleTokenPanel: () => void;
  onTokenChange: (value: string) => void;
  onSubmitToken: () => Promise<void>;
  pushToast: (kind: StudioToastKind, message: string) => void;
}

function displayUrl(url: string): string {
  try {
    const parsed = new URL(url);
    return `${parsed.host}${parsed.pathname}`;
  } catch {
    return url;
  }
}

function formatRemaining(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export default function SyncPage({
  github,
  sync,
  device,
  dirty,
  saving,
  githubBusy,
  deviceBusy,
  onSync,
  onRefreshStatus,
  onConnectGithub,
  onCancelDevice,
  onDisconnect,
  deviceError,
  tokenOpen,
  tokenValue,
  tokenBusy,
  tokenError,
  onToggleTokenPanel,
  onTokenChange,
  onSubmitToken,
  pushToast,
}: SyncPageProps) {
  const [refreshing, setRefreshing] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [showToken, setShowToken] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const logRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setAvatarFailed(false);
  }, [github.avatarUrl]);

  const deviceActive = Boolean(
    device && (device.status === 'waiting' || device.status === 'pending'),
  );
  useEffect(() => {
    if (!deviceActive) return;
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [deviceActive, device?.startedAt]);

  const logCount = sync.log.length;
  useEffect(() => {
    const el = logRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [logCount, sync.phase]);

  const refresh = async () => {
    if (refreshing) return;
    setRefreshing(true);
    try {
      await onRefreshStatus();
    } finally {
      setRefreshing(false);
    }
  };

  const copy = async (text: string, message: string) => {
    const ok = await copyText(text);
    pushToast(ok ? 'success' : 'error', ok ? message : '复制失败，请手动选中文本复制');
  };

  const revealToken = () => {
    if (!tokenOpen) onToggleTokenPanel();
    window.setTimeout(() => document.getElementById('github-token')?.focus(), 80);
  };

  const sourceLabel = GITHUB_SOURCE_LABEL[github.source] ?? github.source;
  const externalRepo =
    github.repoUrl ??
    (github.owner && github.repo ? `https://github.com/${github.owner}/${github.repo}` : null);
  const pagesUrl = sync.pagesUrl ?? github.pagesUrl;
  const phaseLabel = SYNC_PHASE_LABEL[sync.phase] ?? sync.phase;
  const busy = sync.busy;

  const remainingMs = device ? device.startedAt + device.expiresIn * 1000 - now : 0;
  const deviceExpired =
    Boolean(device) &&
    (device!.status === 'expired' ||
      ((device!.status === 'waiting' || device!.status === 'pending') && remainingMs <= 0));
  const deviceErrorMessage = device?.message || 'GitHub 授权失败，请重试。';

  return (
    <div className="studio-page studio-page--sync">
      <header className="studio-page-intro">
        <div className="studio-page-intro-text">
          <span className="st-eyebrow">PUBLISH · 同步发布</span>
          <h2>把本机内容发布到 GitHub Pages</h2>
          <p>
            先连接 GitHub，再一键同步：本地会先保存未提交的更改，然后只推送内容数据与上传图片，由 GitHub Actions 自动重建公开网页。
          </p>
        </div>
        <div className="studio-page-intro-actions">
          <button
            type="button"
            className="st-btn st-btn--outline"
            onClick={() => void refresh()}
            disabled={refreshing}
          >
            <RefreshCw size={14} className={refreshing ? 'spin' : undefined} aria-hidden="true" />
            {refreshing ? '刷新中…' : '从 GitHub 刷新状态'}
          </button>
        </div>
      </header>

      {dirty ? (
        <div className="st-callout st-callout--accent" role="status">
          <AlertCircle size={18} aria-hidden="true" />
          <div className="st-callout-body">
            <strong>有未保存的修改</strong>
            <span>点击「一键同步到网页」时会先自动保存，再开始同步；也可以先回到顶部点击「保存更改」。</span>
          </div>
        </div>
      ) : null}

      <div className="sync-grid">
        {/* ---- GitHub connection ------------------------------------------ */}
        <section className="st-card sync-card sync-card--github" aria-label="GitHub 连接">
          <header className="st-card-head">
            <div>
              <span className="st-card-kicker">GITHUB CONNECTION</span>
              <h3>
                GitHub 连接
                <Badge tone={github.connected ? 'pine' : 'muted'} dot>
                  {github.connected ? '已连接' : '未连接'}
                </Badge>
              </h3>
            </div>
          </header>

          {github.connected ? (
            <>
              <div className="sync-id">
                {github.avatarUrl && !avatarFailed ? (
                  <img
                    className="sync-avatar"
                    src={github.avatarUrl}
                    alt=""
                    referrerPolicy="no-referrer"
                    onError={() => setAvatarFailed(true)}
                  />
                ) : (
                  <span className="sync-avatar sync-avatar--fallback" aria-hidden="true">
                    <Github size={22} />
                  </span>
                )}
                <div className="sync-id-text">
                  <strong>{github.name || github.login || 'GitHub 账号'}</strong>
                  <span>
                    @{github.login ?? '—'} · {sourceLabel}
                  </span>
                </div>
              </div>

              <dl className="sync-facts">
                <div>
                  <dt>仓库</dt>
                  <dd>
                    {externalRepo ? (
                      <a href={externalRepo} target="_blank" rel="noreferrer noopener">
                        {github.owner}/{github.repo}
                        <ExternalLink size={12} aria-hidden="true" />
                      </a>
                    ) : (
                      <span>{github.repo}</span>
                    )}
                  </dd>
                </div>
                <div>
                  <dt>分支</dt>
                  <dd>
                    <code>{github.branch}</code>
                  </dd>
                </div>
                <div>
                  <dt>Pages 地址</dt>
                  <dd>
                    {github.pagesUrl ? (
                      <a href={github.pagesUrl} target="_blank" rel="noreferrer noopener">
                        {displayUrl(github.pagesUrl)}
                        <ExternalLink size={12} aria-hidden="true" />
                      </a>
                    ) : (
                      <span className="sync-muted">完成同步并部署后显示</span>
                    )}
                  </dd>
                </div>
                <div>
                  <dt>凭据来源</dt>
                  <dd>
                    <Badge tone={github.source === 'oauth' ? 'pine' : 'gold'}>{sourceLabel}</Badge>
                  </dd>
                </div>
              </dl>

              {github.source === 'dev' || github.source === 'env' ? (
                <div className="order-info sync-source-note">
                  <ShieldCheck size={15} aria-hidden="true" />
                  <span>
                    {github.source === 'dev'
                      ? '当前使用本机开发授权（_tools/github-auth.json），方便本地调试与验证同步。断开连接只会清除工作台另外保存的 OAuth 授权，开发凭据仍会生效。'
                      : '当前凭据来自环境变量（GITHUB_TOKEN / STUDIO_GITHUB_TOKEN）。断开连接只会清除本地保存的 OAuth 授权，环境变量凭据仍会生效。'}
                  </span>
                </div>
              ) : null}

              <div className="sync-github-actions">
                <button
                  type="button"
                  className="st-btn st-btn--danger-ghost st-btn--sm"
                  onClick={() => void onDisconnect()}
                  disabled={githubBusy || busy}
                  title={busy ? '同步进行中，暂时不能断开连接' : '清除已保存的 GitHub 授权'}
                >
                  {githubBusy ? <Spinner size={13} /> : <Unplug size={14} aria-hidden="true" />}
                  {githubBusy ? '正在断开…' : '断开连接'}
                </button>
                <span className="sync-github-hint">
                  同步不会上传本机路径、密钥或桌面程序文件。
                </span>
              </div>
            </>
          ) : (
            <div className="sync-connect-empty">
              <span className="sync-connect-icon" aria-hidden="true">
                <Github size={26} />
              </span>
              <strong>尚未连接 GitHub</strong>
              <p>
                通过 GitHub Device Flow 授权：点击下方按钮获取一次性设备码，在 GitHub 页面输入并确认即可，无需手动填写密钥。
              </p>
              {!device ? (
                <button
                  type="button"
                  className="st-btn st-btn--accent"
                  onClick={() => void onConnectGithub()}
                  disabled={deviceBusy}
                >
                  {deviceBusy ? <Spinner size={15} /> : <Github size={15} aria-hidden="true" />}
                  {deviceBusy ? '正在获取设备码…' : '连接 GitHub'}
                </button>
              ) : null}
            </div>
          )}

          {/* ---- Device flow panel ---------------------------------------- */}
          {device ? (
            <div className={`device-panel device-panel--${deviceExpired ? 'expired' : device.status}`}>
              <div className="device-panel-head">
                <div>
                  <span className="st-mini-label">GITHUB DEVICE FLOW</span>
                  <strong>
                    {device.status === 'connected'
                      ? 'GitHub 已连接'
                      : deviceExpired
                        ? '设备码已过期'
                        : '在 GitHub 上授权这台设备'}
                  </strong>
                </div>
                <button
                  type="button"
                  className="st-icon-btn"
                  onClick={onCancelDevice}
                  aria-label="关闭 GitHub 连接面板"
                  title="关闭连接面板"
                >
                  <X size={15} aria-hidden="true" />
                </button>
              </div>

              {device.status === 'connected' ? (
                <div className="device-success" role="status">
                  <CheckCircle2 size={30} aria-hidden="true" />
                  <strong>授权成功{device.login ? `：${device.login}` : ''}</strong>
                  <p>
                    GitHub 已连接。现在可以点击「一键同步到网页」发布内容，或关闭本面板继续编辑。
                  </p>
                  <button type="button" className="st-btn st-btn--outline" onClick={onCancelDevice}>
                    完成，关闭面板
                  </button>
                </div>
              ) : (
                <>
                  <p className="device-lead">
                    复制下面的设备码，在 GitHub 授权页面输入并确认，然后回到这里等待自动完成。
                  </p>
                  <div className="device-code-row">
                    <code className="device-code" aria-label="GitHub 设备码">
                      {device.userCode}
                    </code>
                    <button
                      type="button"
                      className="st-btn st-btn--outline st-btn--sm"
                      onClick={() => void copy(device.userCode, '设备码已复制')}
                    >
                      <Copy size={13} aria-hidden="true" />
                      复制设备码
                    </button>
                  </div>
                  <div className="device-link-row">
                    <span>授权地址</span>
                    <a href={device.verificationUri} target="_blank" rel="noreferrer noopener">
                      {device.verificationUri}
                      <ExternalLink size={12} aria-hidden="true" />
                    </a>
                    <button
                      type="button"
                      className="st-btn st-btn--ghost st-btn--sm"
                      onClick={() => void copy(device.verificationUri, '授权链接已复制')}
                    >
                      <Copy size={12} aria-hidden="true" />
                      复制链接
                    </button>
                  </div>
                  <div className="device-actions">
                    <a
                      className="st-btn st-btn--primary"
                      href={device.verificationUri}
                      target="_blank"
                      rel="noreferrer noopener"
                    >
                      <ExternalLink size={14} aria-hidden="true" />
                      打开 GitHub 授权页
                    </a>
                  </div>

                  {deviceExpired ? (
                    <div className="device-status device-status--error" role="alert">
                      <AlertCircle size={16} aria-hidden="true" />
                      <div>
                        <strong>设备码已过期</strong>
                        <span>{device.message || '设备码已过期，请重新获取。'}</span>
                      </div>
                      <button
                        type="button"
                        className="st-btn st-btn--outline st-btn--sm"
                        onClick={() => void onConnectGithub()}
                        disabled={deviceBusy}
                      >
                        {deviceBusy ? <Spinner size={13} /> : null}
                        重新获取设备码
                      </button>
                    </div>
                  ) : device.status === 'error' ? (
                    <div className="device-status device-status--error" role="alert">
                      <AlertCircle size={16} aria-hidden="true" />
                      <div>
                        <strong>授权未完成</strong>
                        <span>{deviceErrorMessage}</span>
                      </div>
                      <button
                        type="button"
                        className="st-btn st-btn--outline st-btn--sm"
                        onClick={() => void onConnectGithub()}
                        disabled={deviceBusy}
                      >
                        重新获取设备码
                      </button>
                    </div>
                  ) : (
                    <div className="device-status device-status--waiting" role="status" aria-live="polite">
                      <LoaderCircle size={16} className="spin" aria-hidden="true" />
                      <div>
                        <strong>正在等待授权…</strong>
                        <span>
                          每 {device.interval} 秒自动检查一次；设备码剩余 {formatRemaining(remainingMs)}。
                          请在打开的 GitHub 页面完成授权。
                        </span>
                      </div>
                      <button type="button" className="st-btn st-btn--ghost st-btn--sm" onClick={onCancelDevice}>
                        取消
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>
          ) : null}

          {deviceError ? (
            <div className="device-start-error" role="alert">
              <AlertCircle size={16} aria-hidden="true" />
              <div>
                <strong>无法发起 GitHub 设备码登录</strong>
                <span>{deviceError}</span>
                <button type="button" className="token-inline-link" onClick={revealToken}>
                  也可以使用下方手动 Token 连接
                </button>
              </div>
            </div>
          ) : null}

          <div className="token-connect">
            <button
              type="button"
              className={`token-toggle${tokenOpen ? ' is-open' : ''}`}
              onClick={onToggleTokenPanel}
              aria-expanded={tokenOpen}
              aria-controls="studio-token-panel"
            >
              <KeyRound size={14} aria-hidden="true" />
              <span>{tokenOpen ? '收起手动 GitHub Token' : '手动填写 GitHub Token（备用）'}</span>
              <ChevronDown size={14} aria-hidden="true" className="token-toggle-chevron" />
            </button>
            {tokenOpen ? (
              <div className="token-panel" id="studio-token-panel">
                <p className="token-lead">
                  如果设备码登录受网络影响，可以改用 Personal Access Token：在 GitHub → Settings → Developer
                  settings 创建。classic Token 需要 <code>repo</code> 与 <code>workflow</code> 权限；fine-grained
                  Token 需要目标仓库的 Contents（读写）、Actions（读写）与 Metadata（只读）权限。令牌只保存在本机数据目录，不会随内容同步或上传。
                </p>
                <form
                  className="token-form"
                  onSubmit={(event) => {
                    event.preventDefault();
                    void onSubmitToken();
                  }}
                >
                  <label className="sr-only" htmlFor="github-token">
                    GitHub Personal Access Token
                  </label>
                  <div className="token-input-wrap">
                    <input
                      id="github-token"
                      className="st-input"
                      type={showToken ? 'text' : 'password'}
                      value={tokenValue}
                      onChange={(event) => onTokenChange(event.target.value)}
                      placeholder="粘贴 ghp_… 或 github_pat_…"
                      autoComplete="off"
                      spellCheck={false}
                      disabled={tokenBusy}
                    />
                    <button
                      type="button"
                      className="st-icon-btn token-eye"
                      onClick={() => setShowToken((value) => !value)}
                      aria-label={showToken ? '隐藏 Token' : '显示 Token'}
                      title={showToken ? '隐藏 Token' : '显示 Token'}
                      tabIndex={-1}
                    >
                      {showToken ? (
                        <EyeOff size={15} aria-hidden="true" />
                      ) : (
                        <Eye size={15} aria-hidden="true" />
                      )}
                    </button>
                  </div>
                  <button
                    type="submit"
                    className="st-btn st-btn--primary"
                    disabled={tokenBusy || !tokenValue.trim()}
                  >
                    {tokenBusy ? <Spinner size={15} /> : <KeyRound size={14} aria-hidden="true" />}
                    {tokenBusy ? '正在验证并连接…' : '验证并连接'}
                  </button>
                </form>
                {tokenError ? (
                  <div className="device-status device-status--error" role="alert">
                    <AlertCircle size={16} aria-hidden="true" />
                    <div>
                      <strong>Token 连接失败</strong>
                      <span>{tokenError}</span>
                    </div>
                  </div>
                ) : null}
                <p className="token-hint">
                  验证通过后会立即刷新 GitHub 连接状态；之后即可点击「一键同步到网页」。
                </p>
              </div>
            ) : null}
          </div>
        </section>

        {/* ---- Sync status ----------------------------------------------- */}
        <section className="st-card sync-card sync-card--status" aria-label="同步状态">
          <header className="st-card-head">
            <div>
              <span className="st-card-kicker">PUBLISH TO GITHUB PAGES</span>
              <h3>
                同步发布
                <Badge tone={syncPhaseTone(sync.phase)} dot={busy}>
                  {busy ? '同步进行中' : phaseLabel}
                </Badge>
              </h3>
            </div>
            <div className="sync-head-actions">
              <button
                type="button"
                className="st-btn st-btn--ghost st-btn--sm"
                onClick={() => void refresh()}
                disabled={refreshing || busy}
                title="重新读取 GitHub 连接与同步状态"
              >
                <RefreshCw size={13} className={refreshing ? 'spin' : undefined} aria-hidden="true" />
                刷新状态
              </button>
              <button
                type="button"
                className="st-btn st-btn--accent sync-run-btn"
                onClick={() => void onSync()}
                disabled={busy || saving}
              >
                {busy || saving ? <Spinner size={15} /> : <CloudUpload size={15} aria-hidden="true" />}
                {busy ? `正在同步 ${Math.round(sync.progress)}%` : saving ? '正在保存…' : '一键同步到网页'}
              </button>
            </div>
          </header>

          {!github.connected ? (
            <div className="order-info order-info--accent">
              <AlertCircle size={15} aria-hidden="true" />
              <span>尚未连接 GitHub：请先在上方完成连接，否则点击同步会被服务端拒绝（400）。</span>
            </div>
          ) : null}

          <div className="sync-state">
            <div className="sync-state-top">
              <div className="sync-state-heading">
                <span className="sync-state-label">
                  {busy ? '正在发布…' : sync.phase === 'error' ? '发布失败' : '当前状态'}
                </span>
                <span className="sync-updated">状态更新于 {formatTimestamp(sync.updatedAt)}</span>
              </div>
              <strong className="sync-percent">
                {Math.round(Math.max(0, Math.min(100, sync.progress)))}
                <em>%</em>
              </strong>
            </div>
            <div
              className="st-progress st-progress--lg"
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(Math.max(0, Math.min(100, sync.progress)))}
              aria-label="同步进度"
            >
              <span
                className={sync.phase === 'error' ? 'is-error' : sync.phase === 'success' ? 'is-success' : ''}
                style={{ width: `${Math.max(0, Math.min(100, sync.progress))}%` }}
              />
            </div>
            <p className="sync-state-message">
              {sync.message || (sync.phase === 'idle' ? '尚未同步过，准备好后点击「一键同步到网页」。' : phaseLabel)}
            </p>
            {sync.error ? (
              <div className="sync-error" role="alert">
                <AlertCircle size={15} aria-hidden="true" />
                <div>
                  <strong>同步失败</strong>
                  <span>{sync.error}</span>
                </div>
              </div>
            ) : null}
          </div>

          <div className="sync-meta-grid">
            <div className="sync-meta">
              <span>上次同步</span>
              <strong>{sync.lastSyncAt ? formatTimestamp(sync.lastSyncAt) : '尚未同步过'}</strong>
            </div>
            <div className="sync-meta">
              <span>最近提交</span>
              {sync.commitUrl ? (
                <a href={sync.commitUrl} target="_blank" rel="noreferrer noopener">
                  {shortSha(sync.commitSha) || '查看提交'}
                  <ExternalLink size={12} aria-hidden="true" />
                </a>
              ) : (
                <strong>—</strong>
              )}
            </div>
            <div className="sync-meta">
              <span>GitHub Actions</span>
              {sync.workflowUrl ? (
                <a href={sync.workflowUrl} target="_blank" rel="noreferrer noopener">
                  查看运行
                  <ExternalLink size={12} aria-hidden="true" />
                </a>
              ) : (
                <strong>—</strong>
              )}
            </div>
            <div className="sync-meta">
              <span>Pages 页面</span>
              {pagesUrl ? (
                <a href={pagesUrl} target="_blank" rel="noreferrer noopener">
                  {displayUrl(pagesUrl)}
                  <ExternalLink size={12} aria-hidden="true" />
                </a>
              ) : (
                <strong>—</strong>
              )}
            </div>
          </div>

          <div className="sync-log-head">
            <span className="st-mini-label">同步日志</span>
            <span>
              {sync.log.length > 0
                ? `最近 ${sync.log.length} 步 · 自动滚动到底部`
                : '开始同步后会实时显示每一步'}
            </span>
          </div>
          <div
            className="sync-log"
            ref={logRef}
            role="log"
            aria-label="同步日志"
            aria-live="polite"
            tabIndex={0}
          >
            {sync.log.length === 0 ? (
              <p className="sync-log-empty">
                暂无同步日志。点击「一键同步到网页」后，这里会显示准备、上传、提交、Actions 与验证等步骤。
              </p>
            ) : (
              sync.log.map((line, index) => (
                <div className="sync-log-line" key={`${index}-${line.slice(0, 24)}`}>
                  {line}
                </div>
              ))
            )}
          </div>
        </section>
      </div>

      <section className="st-card sync-explain" aria-label="同步说明">
        <header className="st-card-head">
          <div>
            <span className="st-card-kicker">HOW SYNC WORKS</span>
            <h3>同步做了什么</h3>
          </div>
          <p className="st-card-note">本地保存与同步发布是两步：先写入本机内容，再把内容发布到 GitHub Pages。</p>
        </header>
        <div className="sync-explain-grid">
          <div className="sync-explain-item">
            <span className="sync-explain-icon" aria-hidden="true">
              <FileText size={18} />
            </span>
            <div>
              <strong>只更新公开内容</strong>
              <p>
                同步只更新 <code>public/api/content.json</code> 与 <code>public/uploads/</code>{' '}
                —— 图鉴数据、词条、页面设置与上传图片；不会改动源码与桌面程序。
              </p>
            </div>
          </div>
          <div className="sync-explain-item">
            <span className="sync-explain-icon" aria-hidden="true">
              <RefreshCw size={18} />
            </span>
            <div>
              <strong>GitHub Actions 自动重建 Pages</strong>
              <p>
                推送提交后仓库的 Actions 会自动重建 Pages，约 1–2 分钟生效。同步完成后可用上方的提交、Actions 与 Pages
                链接查看结果。
              </p>
            </div>
          </div>
          <div className="sync-explain-item">
            <span className="sync-explain-icon" aria-hidden="true">
              <ShieldCheck size={18} />
            </span>
            <div>
              <strong>不上传本机隐私</strong>
              <p>
                不会上传本机路径、密钥、登录态或桌面程序文件。GitHub 令牌只保存在本机数据目录，不随内容同步。
              </p>
            </div>
          </div>
        </div>
      </section>

      <p className="st-footnote">
        <CloudUpload size={13} aria-hidden="true" />
        提示：同步只会在后台进行，期间可以继续编辑；但如果产生了新的未保存更改，需要再保存并同步一次才会发布。
      </p>
    </div>
  );
}
