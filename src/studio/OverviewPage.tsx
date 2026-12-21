import { useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  CloudUpload,
  ExternalLink,
  Feather,
  Github,
  Image as ImageIcon,
  Images,
  LayoutTemplate,
  ListOrdered,
  Plus,
  RefreshCw,
  Save,
  Sparkles,
} from 'lucide-react';
import { SPECIES_CATALOG } from '../data/species';
import type { HomeSettings } from '../lib/types';
import type { SiteConfig } from '../lib/siteConfig';
import type { GithubStatus, SyncStatus } from './studioApi';
import {
  formatTimestamp,
  getValidHeroSlides,
  isSpeciesModified,
  type StudioView,
} from './studioData';
import { Badge, GITHUB_SOURCE_LABEL, SYNC_PHASE_LABEL } from './studioUi';
import type { OrderTab, StudioPage } from './types';

export interface OverviewPageProps {
  view: StudioView;
  site: SiteConfig;
  home: HomeSettings;
  github: GithubStatus;
  sync: SyncStatus;
  dirty: boolean;
  saving: boolean;
  onNavigate: (page: StudioPage, options?: { orderTab?: OrderTab }) => void;
  onQuickAdd: () => void;
  onSave: () => void;
  onRefreshState: () => Promise<void>;
}

function GithubAvatar({ url }: { url?: string | null }) {
  const [failed, setFailed] = useState(false);
  if (url && !failed) {
    return (
      <img
        className="ov-avatar"
        src={url}
        alt=""
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
      />
    );
  }
  return (
    <span className="ov-avatar ov-avatar--fallback" aria-hidden="true">
      <Github size={21} />
    </span>
  );
}

export default function OverviewPage({
  view,
  site,
  home,
  github,
  sync,
  dirty,
  saving,
  onNavigate,
  onQuickAdd,
  onSave,
  onRefreshState,
}: OverviewPageProps) {
  const hero = view.heroRecord;
  const heroSpecies = hero ? view.speciesById.get(hero.speciesId) : undefined;
  const validSlides = getValidHeroSlides(site, view);
  const heroIsCustom = validSlides.length > 0;
  const remoteCount = view.records.filter((record) => !record.isSample).length;
  const sampleCount = view.records.filter((record) => record.isSample).length;
  const customSpeciesCount = view.speciesAll.filter(
    (item) => !SPECIES_CATALOG.some((base) => base.id === item.id),
  ).length;
  const modifiedSpeciesCount = view.species.filter((item) => isSpeciesModified(site, item.id)).length;
  const modifiedSampleCount = view.records.filter(
    (record) => record.isSample && site.sampleOverrides[record.id],
  ).length;
  const coverCount = view.collected.filter((item) => {
    const cover = site.speciesCovers[item.id];
    return Boolean(cover && item.sightings.some((record) => record.id === cover));
  }).length;
  const hiddenCount = view.hiddenRecords.length;
  const deletedSpeciesCount = view.deletedSpecies.length;
  const recentSelectedCount = site.recentSpecies.filter((id) =>
    view.collected.some((item) => item.id === id),
  ).length;

  const phaseLabel = SYNC_PHASE_LABEL[sync.phase];
  const lastSync = sync.lastSyncAt;

  return (
    <div className="studio-page studio-page--overview">
      <header className="studio-page-intro">
        <div className="studio-page-intro-text">
          <span className="st-eyebrow">OVERVIEW · 工作台概览</span>
          <h2>把每一次相遇，整理成一本图鉴</h2>
          <p>
            在这里管理照片、物种词条、页面布局与顺序；编辑只保存在本机，点击「一键同步到网页」后才会发布到 GitHub Pages。
          </p>
        </div>
        <div className="studio-page-intro-actions">
          <button type="button" className="st-btn st-btn--outline" onClick={() => void onRefreshState()}>
            <RefreshCw size={15} aria-hidden="true" />
            刷新数据
          </button>
          <button type="button" className="st-btn st-btn--accent" onClick={onQuickAdd}>
            <Plus size={16} aria-hidden="true" />
            添加照片
          </button>
        </div>
      </header>

      {dirty ? (
        <div className="st-callout st-callout--accent" role="status">
          <AlertCircle size={18} aria-hidden="true" />
          <div className="st-callout-body">
            <strong>有未保存的修改</strong>
            <span>这些更改目前只停留在当前工作台；保存后才会写入本地内容，并进入下一次同步。</span>
          </div>
          <button
            type="button"
            className="st-btn st-btn--accent st-btn--sm"
            onClick={onSave}
            disabled={saving}
          >
            <Save size={14} aria-hidden="true" />
            {saving ? '保存中…' : '保存更改'}
          </button>
        </div>
      ) : null}

      <section className="ov-stats" aria-label="站点概况">
        <article className="ov-stat">
          <span className="ov-stat-icon ov-stat-icon--pine" aria-hidden="true">
            <Images size={18} />
          </span>
          <div>
            <span className="ov-stat-label">图鉴照片</span>
            <strong className="ov-stat-value">{view.records.length}</strong>
            <span className="ov-stat-sub">
              内置 {sampleCount} · 上传 {remoteCount}
              {hiddenCount > 0 ? ` · 已删除 ${hiddenCount}` : ''}
            </span>
          </div>
        </article>
        <article className="ov-stat">
          <span className="ov-stat-icon ov-stat-icon--sage" aria-hidden="true">
            <BookOpen size={18} />
          </span>
          <div>
            <span className="ov-stat-label">物种词条</span>
            <strong className="ov-stat-value">{view.species.length}</strong>
            <span className="ov-stat-sub">
              已收录 {view.collected.length} · 待收集 {view.species.length - view.collected.length}
              {deletedSpeciesCount > 0 ? ` · 已删除 ${deletedSpeciesCount}` : ''}
            </span>
          </div>
        </article>
        <article className="ov-stat">
          <span className="ov-stat-icon ov-stat-icon--gold" aria-hidden="true">
            <Sparkles size={18} />
          </span>
          <div>
            <span className="ov-stat-label">首页轮播</span>
            <strong className="ov-stat-value">{heroIsCustom ? `${validSlides.length} 张` : '自动回退'}</strong>
            <span className="ov-stat-sub">
              {heroIsCustom ? '首张即为首页主图' : '尚未自定义轮播顺序'}
            </span>
          </div>
        </article>
        <article className="ov-stat">
          <span
            className={`ov-stat-icon ${sync.phase === 'error' ? 'ov-stat-icon--danger' : 'ov-stat-icon--accent'}`}
            aria-hidden="true"
          >
            {sync.busy ? <RefreshCw size={18} className="spin" /> : <CloudUpload size={18} />}
          </span>
          <div>
            <span className="ov-stat-label">同步状态</span>
            <strong className="ov-stat-value ov-stat-value--text">
              {sync.busy ? `同步中 ${Math.round(sync.progress)}%` : phaseLabel}
            </strong>
            <span className="ov-stat-sub">
              {lastSync ? `上次同步 ${formatTimestamp(lastSync)}` : '尚未同步到 GitHub Pages'}
            </span>
          </div>
        </article>
      </section>

      <div className="ov-grid">
        <div className="ov-column">
          <section className="st-card ov-hero-card">
            <header className="st-card-head">
              <div>
                <span className="st-card-kicker">HOME HERO</span>
                <h3>当前首页主图</h3>
              </div>
              <button
                type="button"
                className="st-btn st-btn--ghost st-btn--sm"
                onClick={() => onNavigate('order', { orderTab: 'hero' })}
              >
                管理轮播与主图
                <ArrowRight size={14} aria-hidden="true" />
              </button>
            </header>
            {hero ? (
              <div className="ov-hero">
                <div className="ov-hero-photo">
                  <img src={hero.image.small} alt={heroSpecies?.name ?? '首页主图'} loading="lazy" />
                  <span className="ov-hero-no">No.{hero.catalogNo}</span>
                </div>
                <div className="ov-hero-info">
                  <span className="st-eyebrow">CURRENT COVER</span>
                  <h4>{heroSpecies?.name ?? '未知鸟种'}</h4>
                  <p className="ov-hero-latin">{heroSpecies?.latinName ?? ''}</p>
                  <p className="ov-hero-meta">
                    {hero.date.slice(0, 10).replaceAll('-', '.')} · {hero.location.province}{' '}
                    {hero.location.city} · {hero.location.site}
                  </p>
                  <div className="ov-hero-tags">
                    <Badge tone="accent" dot>
                      首页主图
                    </Badge>
                    {heroIsCustom ? (
                      <Badge tone="pine">轮播第 1 / {validSlides.length} 张</Badge>
                    ) : (
                      <Badge tone="muted">自动回退展示</Badge>
                    )}
                    {hero.isSample ? <Badge tone="neutral">内置示例</Badge> : <Badge tone="neutral">上传照片</Badge>}
                  </div>
                  <p className="ov-hero-note">
                    {heroIsCustom
                      ? '轮播第一张即主图；在「图片与顺序 → 首页轮播」中调整顺序或移除。'
                      : '还没有设置轮播顺序，当前回退到现有主图或默认示例。可以在「图片与顺序 → 首页轮播」中添加照片。'}
                  </p>
                </div>
              </div>
            ) : (
              <div className="ov-hero-empty">
                <ImageIcon size={22} aria-hidden="true" />
                <p>还没有可展示的照片。添加第一张照片后，它会成为首页主图候选。</p>
              </div>
            )}
            {home.title || home.subtitle ? (
              <div className="ov-hero-copy">
                <div>
                  <span className="ov-hero-copy-label">首页主标题</span>
                  <span className="ov-hero-copy-value">{home.title || '（使用默认标题）'}</span>
                </div>
                <div>
                  <span className="ov-hero-copy-label">开场文字</span>
                  <span className="ov-hero-copy-value">{home.subtitle || '（使用默认开场文字）'}</span>
                </div>
              </div>
            ) : null}
          </section>

          <section className="st-card">
            <header className="st-card-head">
              <div>
                <span className="st-card-kicker">SHORTCUTS</span>
                <h3>快捷入口</h3>
              </div>
            </header>
            <div className="ov-quick-grid">
              <button type="button" className="ov-quick" onClick={() => onNavigate('photos')}>
                <span className="ov-quick-icon" aria-hidden="true">
                  <Images size={18} />
                </span>
                <span className="ov-quick-text">
                  <strong>照片管理</strong>
                  <em>新增、编辑、删除与排序</em>
                </span>
                <ArrowRight size={15} aria-hidden="true" />
              </button>
              <button type="button" className="ov-quick" onClick={() => onNavigate('species')}>
                <span className="ov-quick-icon" aria-hidden="true">
                  <BookOpen size={18} />
                </span>
                <span className="ov-quick-text">
                  <strong>物种词条</strong>
                  <em>编辑 {view.species.length} 个物种档案与简介</em>
                </span>
                <ArrowRight size={15} aria-hidden="true" />
              </button>
              <button type="button" className="ov-quick" onClick={() => onNavigate('layout')}>
                <span className="ov-quick-icon" aria-hidden="true">
                  <LayoutTemplate size={18} />
                </span>
                <span className="ov-quick-text">
                  <strong>页面布局</strong>
                  <em>开关内容块、改写四页文案</em>
                </span>
                <ArrowRight size={15} aria-hidden="true" />
              </button>
              <button
                type="button"
                className="ov-quick"
                onClick={() => onNavigate('order', { orderTab: 'photos' })}
              >
                <span className="ov-quick-icon" aria-hidden="true">
                  <ListOrdered size={18} />
                </span>
                <span className="ov-quick-text">
                  <strong>图片与顺序</strong>
                  <em>轮播、最近收录、封面与排序</em>
                </span>
                <ArrowRight size={15} aria-hidden="true" />
              </button>
            </div>
          </section>
        </div>

        <aside className="ov-column">
          <section className="st-card ov-github-card">
            <header className="st-card-head">
              <div>
                <span className="st-card-kicker">PUBLISH</span>
                <h3>GitHub 与发布</h3>
              </div>
              <Badge tone={github.connected ? 'pine' : 'muted'} dot>
                {github.connected ? '已连接' : '未连接'}
              </Badge>
            </header>
            <div className="ov-github">
              <GithubAvatar url={github.avatarUrl} />
              <div className="ov-github-id">
                <strong>{github.login ?? '尚未连接 GitHub'}</strong>
                <span>
                  {github.owner && github.repo ? `${github.owner} / ${github.repo}` : github.repo}
                  {github.branch ? ` · ${github.branch}` : ''}
                </span>
                <span className="ov-github-source">
                  来源：{GITHUB_SOURCE_LABEL[github.source] ?? github.source}
                </span>
              </div>
            </div>
            {github.pagesUrl ? (
              <a className="ov-link-row" href={github.pagesUrl} target="_blank" rel="noreferrer noopener">
                <ExternalLink size={14} aria-hidden="true" />
                <span>{github.pagesUrl.replace(/^https?:\/\//, '')}</span>
              </a>
            ) : (
              <p className="ov-muted-line">连接 GitHub 后会显示 Pages 地址与仓库信息。</p>
            )}
            <div className="ov-sync-state">
              <div className="ov-sync-head">
                <span className={`ov-sync-dot ov-sync-dot--${sync.phase}`} aria-hidden="true" />
                <strong>{sync.busy ? `同步中 · ${Math.round(sync.progress)}%` : phaseLabel}</strong>
                <span className="ov-sync-time">
                  {lastSync ? formatTimestamp(lastSync) : '尚未同步'}
                </span>
              </div>
              <p>{sync.busy ? sync.message : sync.error || sync.message}</p>
              {sync.busy ? (
                <div
                  className="st-progress"
                  role="progressbar"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={Math.round(sync.progress)}
                  aria-label="同步进度"
                >
                  <span style={{ width: `${Math.max(0, Math.min(100, sync.progress))}%` }} />
                </div>
              ) : null}
            </div>
            <div className="ov-github-actions">
              <button
                type="button"
                className="st-btn st-btn--outline st-btn--sm"
                onClick={() => onNavigate('sync')}
              >
                <CloudUpload size={14} aria-hidden="true" />
                前往同步发布
              </button>
              {github.pagesUrl ? (
                <a
                  className="st-btn st-btn--ghost st-btn--sm"
                  href={github.pagesUrl}
                  target="_blank"
                  rel="noreferrer noopener"
                >
                  查看网页
                  <ExternalLink size={13} aria-hidden="true" />
                </a>
              ) : null}
            </div>
          </section>

          <section className="st-card">
            <header className="st-card-head">
              <div>
                <span className="st-card-kicker">LOCAL CONTENT</span>
                <h3>本地内容概况</h3>
              </div>
            </header>
            <dl className="ov-facts">
              <div>
                <dt>内置示例</dt>
                <dd>
                  {sampleCount + hiddenCount} 张
                  {hiddenCount > 0 ? <em>（已删除 {hiddenCount}）</em> : null}
                </dd>
              </div>
              <div>
                <dt>远端上传</dt>
                <dd>{remoteCount} 张</dd>
              </div>
              <div>
                <dt>自定义物种</dt>
                <dd>{customSpeciesCount} 个</dd>
              </div>
              <div>
                <dt>已删除词条</dt>
                <dd>{deletedSpeciesCount} 个</dd>
              </div>
              <div>
                <dt>已修改词条</dt>
                <dd>{modifiedSpeciesCount} 个</dd>
              </div>
              <div>
                <dt>已修改示例</dt>
                <dd>{modifiedSampleCount} 张</dd>
              </div>
              <div>
                <dt>自定义封面</dt>
                <dd>{coverCount} 个</dd>
              </div>
              <div>
                <dt>图鉴排序</dt>
                <dd>{site.speciesOrder.length ? '已自定义' : '默认顺序'}</dd>
              </div>
              <div>
                <dt>照片排序</dt>
                <dd>{site.photoOrder.length ? '已自定义' : '默认顺序'}</dd>
              </div>
              <div>
                <dt>最近收录</dt>
                <dd>{recentSelectedCount ? `手动 ${recentSelectedCount} 个` : '自动（按最新）'}</dd>
              </div>
              <div>
                <dt>未保存更改</dt>
                <dd>{dirty ? <em className="ov-dirty">有， {saving ? '正在保存…' : '待保存'}</em> : '无'}</dd>
              </div>
            </dl>
            <p className="ov-local-note">
              <Feather size={13} aria-hidden="true" />
              本地优先：所有修改先写入本机数据；只有同步后，GitHub Pages 上的公开网站才会更新。
            </p>
          </section>

          <section className="st-card ov-tip-card">
            <span className="ov-tip-icon" aria-hidden="true">
              <CheckCircle2 size={17} />
            </span>
            <div>
              <strong>推荐工作流</strong>
              <p>先保存更改 → 在「同步发布」确认 GitHub 连接 → 一键同步 → 约 1–2 分钟后 GitHub Actions 自动重建 Pages。</p>
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}
