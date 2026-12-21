import { useMemo } from 'react';
import {
  ArrowUpToLine,
  BookOpen,
  Image as ImageIcon,
  Images,
  Info,
  ListOrdered,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  Star,
  X,
} from 'lucide-react';
import type { HomeSettings } from '../lib/types';
import type { SightingRecord } from '../lib/types';
import type { PageId, SiteConfig } from '../lib/siteConfig';
import {
  formatDate,
  pinFirst,
  speciesLabel,
  swapIds,
  type SpeciesWithSightings,
  type StudioView,
} from './studioData';
import { Badge, EmptyState, MoveButtons, PageIntro } from './studioUi';
import type { OrderTab, StudioPage, StudioToastKind, StudioUiState } from './types';

export interface MediaOrderPageProps {
  view: StudioView;
  site: SiteConfig;
  home: HomeSettings;
  ui: StudioUiState;
  onUi: (patch: Partial<StudioUiState>) => void;
  onSiteChange: (next: SiteConfig) => void;
  onHomeChange: (next: HomeSettings) => void;
  pushToast: (kind: StudioToastKind, message: string) => void;
  onNavigate: (page: StudioPage, options?: { orderTab?: OrderTab; layoutTab?: PageId }) => void;
}

const ORDER_TABS: Array<{ id: OrderTab; label: string; icon: typeof Images }> = [
  { id: 'hero', label: '首页轮播', icon: Images },
  { id: 'recent', label: '最近收录', icon: Sparkles },
  { id: 'species', label: '图鉴顺序', icon: BookOpen },
  { id: 'photos', label: '照片顺序', icon: ListOrdered },
  { id: 'covers', label: '物种封面', icon: ImageIcon },
];

function recordMatches(view: StudioView, record: SightingRecord, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  const species = view.speciesById.get(record.speciesId);
  return [
    record.catalogNo,
    record.title,
    record.note,
    record.location.province,
    record.location.city,
    record.location.site,
    ...record.tags,
    species?.name ?? '',
    species?.englishName ?? '',
    species?.latinName ?? '',
  ]
    .join(' ')
    .toLowerCase()
    .includes(q);
}

function OrderSearch({
  value,
  onChange,
  placeholder,
  label,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  label: string;
}) {
  return (
    <div className="st-search order-search">
      <Search size={15} aria-hidden="true" />
      <input
        type="search"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        aria-label={label}
      />
      {value ? (
        <button
          type="button"
          className="st-search-clear"
          aria-label="清空搜索"
          onClick={() => onChange('')}
        >
          <X size={13} aria-hidden="true" />
        </button>
      ) : null}
    </div>
  );
}

export default function MediaOrderPage({
  view,
  site,
  home,
  ui,
  onUi,
  onSiteChange,
  onHomeChange,
  pushToast,
  onNavigate,
}: MediaOrderPageProps) {
  const heroValidCount = site.heroSlides.filter((id) =>
    view.records.some((record) => record.id === id),
  ).length;
  const recentExplicitCount = site.recentSpecies.filter((id) =>
    view.collected.some((item) => item.id === id),
  ).length;
  const coverCustomCount = view.collected.filter((item) => {
    const cover = site.speciesCovers[item.id];
    return Boolean(cover && item.sightings.some((record) => record.id === cover));
  }).length;

  const tabCounts: Record<OrderTab, string> = {
    hero: heroValidCount > 0 ? String(heroValidCount) : '自动',
    recent: recentExplicitCount > 0 ? String(recentExplicitCount) : '自动',
    species: String(view.species.length),
    photos: String(view.records.length),
    covers: coverCustomCount > 0 ? `${coverCustomCount} 自定义` : '默认',
  };

  return (
    <div className="studio-page studio-page--order">
      <PageIntro
        eyebrow="MEDIA & ORDER · 图片与顺序"
        title="安排图片出现的先后"
        description="首页轮播、最近收录、图鉴顺序、照片顺序与物种封面都在这里统一调整。顺序会写回 site 的对应字段并立即反映到公开页面；别忘了最后点击「保存更改」。"
        actions={
          <button
            type="button"
            className="st-btn st-btn--outline"
            onClick={() => onNavigate('layout', { layoutTab: 'home' })}
          >
            <Sparkles size={14} aria-hidden="true" />
            调整首页展示数量
          </button>
        }
      />

      <div className="st-tabs st-tabs--order" role="tablist" aria-label="图片与顺序">
        {ORDER_TABS.map((item) => {
          const Icon = item.icon;
          const active = ui.orderTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              id={`order-tab-${item.id}`}
              aria-selected={active}
              aria-controls={`order-panel-${item.id}`}
              className={`st-tab${active ? ' is-active' : ''}`}
              onClick={() => onUi({ orderTab: item.id })}
            >
              <Icon size={15} aria-hidden="true" />
              <span>{item.label}</span>
              <span className="st-tab-count">{tabCounts[item.id]}</span>
            </button>
          );
        })}
      </div>

      <div
        className="order-panel"
        role="tabpanel"
        id={`order-panel-${ui.orderTab}`}
        aria-labelledby={`order-tab-${ui.orderTab}`}
      >
        {ui.orderTab === 'hero' ? (
          <HeroOrderTab
            view={view}
            site={site}
            home={home}
            query={ui.heroQuery}
            onQuery={(value) => onUi({ heroQuery: value })}
            onSiteChange={onSiteChange}
            onHomeChange={onHomeChange}
          />
        ) : null}
        {ui.orderTab === 'recent' ? (
          <RecentOrderTab
            view={view}
            site={site}
            query={ui.recentQuery}
            onQuery={(value) => onUi({ recentQuery: value })}
            onSiteChange={onSiteChange}
            onNavigate={onNavigate}
          />
        ) : null}
        {ui.orderTab === 'species' ? (
          <SpeciesOrderTab
            view={view}
            site={site}
            query={ui.speciesOrderQuery}
            onQuery={(value) => onUi({ speciesOrderQuery: value })}
            onSiteChange={onSiteChange}
            pushToast={pushToast}
          />
        ) : null}
        {ui.orderTab === 'photos' ? (
          <PhotoOrderTab
            view={view}
            site={site}
            query={ui.photoOrderQuery}
            onQuery={(value) => onUi({ photoOrderQuery: value })}
            onSiteChange={onSiteChange}
            pushToast={pushToast}
          />
        ) : null}
        {ui.orderTab === 'covers' ? (
          <CoverOrderTab
            view={view}
            site={site}
            query={ui.coverQuery}
            onQuery={(value) => onUi({ coverQuery: value })}
            onSiteChange={onSiteChange}
            pushToast={pushToast}
          />
        ) : null}
      </div>
    </div>
  );
}

/* ========================================================================== */
/* 1. Homepage hero slides                                                    */
/* ========================================================================== */

function HeroOrderTab({
  view,
  site,
  home,
  query,
  onQuery,
  onSiteChange,
  onHomeChange,
}: {
  view: StudioView;
  site: SiteConfig;
  home: HomeSettings;
  query: string;
  onQuery: (value: string) => void;
  onSiteChange: (next: SiteConfig) => void;
  onHomeChange: (next: HomeSettings) => void;
}) {
  const recordById = useMemo(
    () => new Map(view.records.map((record) => [record.id, record])),
    [view.records],
  );
  const validSlides = site.heroSlides.filter((id) => recordById.has(id));
  const isFallback = validSlides.length === 0;
  const slides = view.heroSlides;
  const slideIds = slides.map((record) => record.id);
  const candidates = view.records.filter(
    (record) => !slideIds.includes(record.id) && recordMatches(view, record, query),
  );

  const applyHero = (next: string[]) => {
    onSiteChange({ ...site, heroSlides: next });
    if (next.length > 0) onHomeChange({ ...home, heroRecordId: next[0] });
  };
  const move = (record: SightingRecord, direction: -1 | 1) => {
    const index = slideIds.indexOf(record.id);
    const target = slideIds[index + direction];
    if (index < 0 || !target) return;
    const next = [...slideIds];
    next[index] = target;
    next[index + direction] = record.id;
    applyHero(next);
  };
  const remove = (record: SightingRecord) =>
    applyHero(slideIds.filter((id) => id !== record.id));
  const setPrimary = (record: SightingRecord) =>
    applyHero([record.id, ...slideIds.filter((id) => id !== record.id)]);
  const add = (record: SightingRecord) => applyHero([...slideIds, record.id]);

  return (
    <div className="order-columns">
      <section className="st-card order-card">
        <header className="st-card-head">
          <div>
            <span className="st-card-kicker">HERO SLIDES</span>
            <h3>
              首页轮播顺序
              <span className="st-count-pill">{isFallback ? '自动回退' : slides.length}</span>
            </h3>
          </div>
          <p className="st-card-note">
            第一张即首页主图。调整顺序或设为主图时，会同时把 <code>home.heroRecordId</code> 指向第一张。
          </p>
        </header>

        {isFallback ? (
          <div className="order-info order-info--accent">
            <Info size={15} aria-hidden="true" />
            <div>
              <strong>尚未设置轮播顺序，首页按回退规则展示单张主图。</strong>
              <span>
                回退顺序：<code>home.heroRecordId</code> → 编号 017 示例 → 最新照片。下方展示的是当前实际主图；把它或任意照片加入轮播后，会开始按此列表轮播，第一张即主图。
              </span>
            </div>
          </div>
        ) : (
          <div className="order-info">
            <Info size={15} aria-hidden="true" />
            <span>
              {slides.length > 1
                ? `当前共 ${slides.length} 张轮播，首页会显示切换按钮与圆点（约 6 秒自动切换）。`
                : '当前只有 1 张轮播，首页只展示主图；添加第 2 张后会出现切换控件。'}
              移除到空列表时会回退到现有主图 / 默认示例，不会把主图清空。
            </span>
          </div>
        )}

        <div className="order-scroll">
          {slides.length === 0 ? (
            <EmptyState
              icon={ImageIcon}
              title="还没有可展示的照片"
              text="先在「照片」页添加照片，再回来安排首页轮播。"
            />
          ) : (
            <ul className="order-list">
              {slides.map((record, index) => {
                const species = view.speciesById.get(record.speciesId);
                return (
                  <li
                    key={record.id}
                    className={`order-row${index === 0 ? ' is-primary' : ''}`}
                    data-hero-id={record.id}
                  >
                    <div className="order-thumb order-thumb--hero">
                      <img src={record.image.small} alt="" loading="lazy" />
                      <span className="order-thumb-no">{String(index + 1).padStart(2, '0')}</span>
                    </div>
                    <div className="order-body">
                      <div className="order-title-line">
                        <strong>{species?.name ?? speciesLabel(view, record.speciesId)}</strong>
                        {index === 0 ? (
                          <Badge tone="accent" dot>
                            {isFallback ? '首页主图 · 自动回退' : '首页主图'}
                          </Badge>
                        ) : (
                          <Badge tone="gold">轮播 #{index + 1}</Badge>
                        )}
                        {record.isSample ? <Badge tone="neutral">内置示例</Badge> : null}
                      </div>
                      <div className="order-meta">
                        <span className="photo-no">No.{record.catalogNo}</span>
                        <span aria-hidden="true">·</span>
                        <span>{formatDate(record.date)}</span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {record.location.city} · {record.location.site}
                        </span>
                      </div>
                    </div>
                    <div className="order-actions">
                      {isFallback ? (
                        <button
                          type="button"
                          className="st-btn st-btn--outline st-btn--sm"
                          onClick={() => applyHero([record.id])}
                        >
                          <Plus size={13} aria-hidden="true" />
                          固定到轮播
                        </button>
                      ) : (
                        <>
                          {index > 0 ? (
                            <button
                              type="button"
                              className="st-btn st-btn--ghost st-btn--sm"
                              onClick={() => setPrimary(record)}
                              title="移到第一位并设为首页主图"
                            >
                              <Star size={13} aria-hidden="true" />
                              设为主图
                            </button>
                          ) : null}
                          <MoveButtons
                            onUp={() => move(record, -1)}
                            onDown={() => move(record, 1)}
                            upDisabled={index === 0}
                            downDisabled={index === slides.length - 1}
                            label={`轮播：${species?.name ?? record.catalogNo}`}
                          />
                          <button
                            type="button"
                            className="st-btn st-btn--ghost st-btn--sm"
                            onClick={() => remove(record)}
                            aria-label={`从轮播中移除：${species?.name ?? record.catalogNo}`}
                          >
                            <X size={13} aria-hidden="true" />
                            移除
                          </button>
                        </>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
        <footer className="order-foot">
          <span>
            {home.heroRecordId
              ? `当前主图记录：${home.heroRecordId}`
              : 'home.heroRecordId 为空，按回退规则选择主图'}
          </span>
          <span>清空列表不会清除现有主图</span>
        </footer>
      </section>

      <section className="st-card order-card">
        <header className="st-card-head">
          <div>
            <span className="st-card-kicker">ADD TO SLIDESHOW</span>
            <h3>
              候选照片
              <span className="st-count-pill">{candidates.length}</span>
            </h3>
          </div>
          <p className="st-card-note">从全部可见照片中挑选；添加到列表末尾，随后可 ↑↓ 调整或设为主图。</p>
        </header>
        <OrderSearch
          value={query}
          onChange={onQuery}
          placeholder="搜索鸟种、编号、地点…"
          label="搜索候选轮播照片"
        />
        <div className="order-scroll order-scroll--candidates">
          {view.records.length === 0 ? (
            <EmptyState compact icon={ImageIcon} title="还没有照片" text="先到「照片」页添加照片。" />
          ) : candidates.length === 0 ? (
            <EmptyState
              compact
              icon={Images}
              title={query.trim() ? '没有匹配的候选照片' : '所有照片都已在轮播中'}
              text={query.trim() ? '换个关键词试试。' : '可以移除部分轮播照片后再添加。'}
              action={
                query.trim() ? (
                  <button
                    type="button"
                    className="st-btn st-btn--ghost st-btn--sm"
                    onClick={() => onQuery('')}
                  >
                    清空搜索
                  </button>
                ) : undefined
              }
            />
          ) : (
            <ul className="order-list order-list--candidates">
              {candidates.map((record) => {
                const species = view.speciesById.get(record.speciesId);
                return (
                  <li key={record.id} className="order-row order-row--candidate">
                    <div className="order-thumb order-thumb--sm">
                      <img src={record.image.small} alt="" loading="lazy" />
                    </div>
                    <div className="order-body">
                      <div className="order-title-line">
                        <strong>{species?.name ?? speciesLabel(view, record.speciesId)}</strong>
                        <span className="order-inline-meta">
                          No.{record.catalogNo} · {formatDate(record.date)}
                        </span>
                      </div>
                      <div className="order-meta">
                        <span>
                          {record.location.city} · {record.location.site}
                        </span>
                      </div>
                    </div>
                    <div className="order-actions">
                      <button
                        type="button"
                        className="st-btn st-btn--outline st-btn--sm"
                        onClick={() => add(record)}
                      >
                        <Plus size={13} aria-hidden="true" />
                        加入轮播
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </section>
    </div>
  );
}

/* ========================================================================== */
/* 2. Recently collected species                                              */
/* ========================================================================== */

function RecentOrderTab({
  view,
  site,
  query,
  onQuery,
  onSiteChange,
  onNavigate,
}: {
  view: StudioView;
  site: SiteConfig;
  query: string;
  onQuery: (value: string) => void;
  onSiteChange: (next: SiteConfig) => void;
  onNavigate: (page: StudioPage, options?: { orderTab?: OrderTab; layoutTab?: PageId }) => void;
}) {
  const collectedIds = new Set(view.collected.map((item) => item.id));
  const selectedIds = site.recentSpecies.filter((id) => collectedIds.has(id));
  const selectedItems = selectedIds
    .map((id) => view.collected.find((item) => item.id === id))
    .filter((item): item is SpeciesWithSightings => Boolean(item));
  const q = query.trim().toLowerCase();
  const candidates = view.collected.filter((item) => {
    if (selectedIds.includes(item.id)) return false;
    if (!q) return true;
    return [item.name, item.englishName, item.latinName, item.group]
      .join(' ')
      .toLowerCase()
      .includes(q);
  });

  const applyRecent = (next: string[]) => onSiteChange({ ...site, recentSpecies: next });
  const move = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= selectedIds.length) return;
    const next = [...selectedIds];
    next[index] = selectedIds[target];
    next[target] = selectedIds[index];
    applyRecent(next);
  };
  const remove = (id: string) => applyRecent(selectedIds.filter((item) => item !== id));
  const add = (id: string) => applyRecent([...selectedIds, id]);
  const clear = () => {
    if (selectedIds.length === 0) return;
    applyRecent([]);
  };

  return (
    <div className="order-columns">
      <section className="st-card order-card">
        <header className="st-card-head">
          <div>
            <span className="st-card-kicker">RECENTLY COLLECTED</span>
            <h3>
              最近收录顺序
              <span className="st-count-pill">
                {selectedIds.length > 0 ? `手动 ${selectedIds.length}` : '自动'}
              </span>
            </h3>
          </div>
          <div className="order-head-actions">
            <button
              type="button"
              className="st-btn st-btn--ghost st-btn--sm"
              onClick={clear}
              disabled={selectedIds.length === 0}
              title="清空手动顺序，回到按最新日期自动取最新"
            >
              <RotateCcw size={13} aria-hidden="true" />
              恢复自动
            </button>
            <button
              type="button"
              className="st-btn st-btn--ghost st-btn--sm"
              onClick={() => onNavigate('layout', { layoutTab: 'home' })}
            >
              调整数量（{view.recentCount}）
            </button>
          </div>
        </header>
        <div className="order-info">
          <Info size={15} aria-hidden="true" />
          <span>
            首页「最近收录」最多展示 {view.recentCount} 个已收录鸟种。列表为空时按最新拍摄日期自动取最新；
            手动选择不足 {view.recentCount} 个时，会用最新的其余物种自动补位。
          </span>
        </div>

        <div className="recent-preview">
          <span className="st-mini-label">首页当前生效预览</span>
          <div className="recent-preview-chips">
            {view.effectiveRecent.map((item, index) => {
              const manual = selectedIds.includes(item.id);
              return (
                <span
                  key={item.id}
                  className={`recent-preview-chip${manual ? ' is-manual' : ''}`}
                  title={manual ? '来自手动顺序' : '自动补位'}
                >
                  <i>{index + 1}</i>
                  {item.name}
                  <em>{manual ? '手动' : '自动'}</em>
                </span>
              );
            })}
          </div>
        </div>

        <div className="order-scroll">
          {selectedItems.length === 0 ? (
            <EmptyState
              compact
              icon={Sparkles}
              title="按日期自动取最新"
              text="手动顺序为空时，首页会自动展示最近拍摄的鸟种。也可以从右侧添加你希望优先出现的物种。"
            />
          ) : (
            <ul className="order-list">
              {selectedItems.map((item, index) => (
                <li key={item.id} className="order-row" data-recent-id={item.id}>
                  <div className="order-thumb order-thumb--sm">
                    {item.sightings[0] ? (
                      <img src={item.sightings[0].image.small} alt="" loading="lazy" />
                    ) : null}
                    <span className="order-thumb-no">{String(index + 1).padStart(2, '0')}</span>
                  </div>
                  <div className="order-body">
                    <div className="order-title-line">
                      <strong>{item.name}</strong>
                      <span className="order-inline-meta">{item.latinName}</span>
                      {index < view.recentCount ? (
                        <Badge tone="pine">首页显示 #{index + 1}</Badge>
                      ) : (
                        <Badge tone="muted">超出显示数量</Badge>
                      )}
                    </div>
                    <div className="order-meta">
                      <span>{item.group}</span>
                      <span aria-hidden="true">·</span>
                      <span>收录 {item.sightings.length} 张</span>
                      {item.sightings[0] ? (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>最新 {formatDate(item.sightings[0].date)}</span>
                        </>
                      ) : null}
                    </div>
                  </div>
                  <div className="order-actions">
                    <MoveButtons
                      onUp={() => move(index, -1)}
                      onDown={() => move(index, 1)}
                      upDisabled={index === 0}
                      downDisabled={index === selectedItems.length - 1}
                      label={`最近收录：${item.name}`}
                    />
                    <button
                      type="button"
                      className="st-btn st-btn--ghost st-btn--sm"
                      onClick={() => remove(item.id)}
                      aria-label={`从最近收录移除：${item.name}`}
                    >
                      <X size={13} aria-hidden="true" />
                      移除
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
        <footer className="order-foot">
          <span>写回 site.recentSpecies；清空后为空数组 = 自动模式</span>
          {selectedIds.length > view.recentCount ? (
            <span className="order-foot-warn">前 {view.recentCount} 个才会在首页显示</span>
          ) : (
            <span>已选 {selectedIds.length} / 首页显示 {view.recentCount}</span>
          )}
        </footer>
      </section>

      <section className="st-card order-card">
        <header className="st-card-head">
          <div>
            <span className="st-card-kicker">ADD SPECIES</span>
            <h3>
              候选鸟种
              <span className="st-count-pill">{candidates.length}</span>
            </h3>
          </div>
          <p className="st-card-note">仅列出已收录（至少有一张照片）且不在手动顺序中的鸟种。</p>
        </header>
        <OrderSearch
          value={query}
          onChange={onQuery}
          placeholder="搜索鸟种中文名、英文名、学名…"
          label="搜索最近收录候选物种"
        />
        <div className="order-scroll order-scroll--candidates">
          {view.collected.length === 0 ? (
            <EmptyState
              compact
              icon={Sparkles}
              title="还没有已收录物种"
              text="添加照片并指定鸟种后，它们会出现在这里。"
            />
          ) : candidates.length === 0 ? (
            <EmptyState
              compact
              icon={Sparkles}
              title={query.trim() ? '没有匹配的鸟种' : '所有已收录物种都已加入手动顺序'}
              text={query.trim() ? '换个关键词试试。' : '可以直接在上方调整顺序，或移除部分后再添加。'}
              action={
                query.trim() ? (
                  <button
                    type="button"
                    className="st-btn st-btn--ghost st-btn--sm"
                    onClick={() => onQuery('')}
                  >
                    清空搜索
                  </button>
                ) : undefined
              }
            />
          ) : (
            <ul className="order-list order-list--candidates">
              {candidates.map((item) => (
                <li key={item.id} className="order-row order-row--candidate" data-candidate-id={item.id}>
                  <div className="order-thumb order-thumb--sm">
                    {item.sightings[0] ? (
                      <img src={item.sightings[0].image.small} alt="" loading="lazy" />
                    ) : null}
                  </div>
                  <div className="order-body">
                    <div className="order-title-line">
                      <strong>{item.name}</strong>
                      <span className="order-inline-meta">{item.latinName}</span>
                    </div>
                    <div className="order-meta">
                      <span>{item.group}</span>
                      <span aria-hidden="true">·</span>
                      <span>收录 {item.sightings.length} 张</span>
                    </div>
                  </div>
                  <div className="order-actions">
                    <button
                      type="button"
                      className="st-btn st-btn--outline st-btn--sm"
                      onClick={() => add(item.id)}
                    >
                      <Plus size={13} aria-hidden="true" />
                      添加
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </div>
  );
}

/* ========================================================================== */
/* 3. Atlas species order                                                     */
/* ========================================================================== */

function SpeciesOrderTab({
  view,
  site,
  query,
  onQuery,
  onSiteChange,
  pushToast,
}: {
  view: StudioView;
  site: SiteConfig;
  query: string;
  onQuery: (value: string) => void;
  onSiteChange: (next: SiteConfig) => void;
  pushToast: (kind: StudioToastKind, message: string) => void;
}) {
  const fullIds = view.species.map((item) => item.id);
  const q = query.trim().toLowerCase();
  const filtered = q
    ? view.species.filter((item) =>
        [item.name, item.englishName, item.latinName, item.group, item.order, item.family]
          .join(' ')
          .toLowerCase()
          .includes(q),
      )
    : view.species;

  const applyOrder = (next: string[]) => onSiteChange({ ...site, speciesOrder: next });
  const move = (id: string, direction: -1 | 1) => {
    const index = filtered.findIndex((item) => item.id === id);
    const target = filtered[index + direction];
    if (!target) return;
    applyOrder(swapIds(fullIds, id, target.id));
  };
  const pin = (id: string) => applyOrder(pinFirst(fullIds, id));

  const reset = () => {
    if (site.speciesOrder.length === 0) return;
    if (
      !window.confirm(
        '确认把图鉴顺序恢复为默认吗？将清空 site.speciesOrder，回到内置目录 + 自定义物种的默认先后；图鉴编号也会随之变化。',
      )
    ) {
      return;
    }
    applyOrder([]);
    pushToast('info', '已恢复默认图鉴顺序，点击「保存更改」后生效');
  };

  return (
    <section className="st-card order-card order-card--full">
      <header className="st-card-head">
        <div>
          <span className="st-card-kicker">ATLAS ORDER</span>
          <h3>
            图鉴顺序与编号
            <span className="st-count-pill">{view.species.length}</span>
          </h3>
        </div>
        <div className="order-head-actions">
          <button
            type="button"
            className="st-btn st-btn--ghost st-btn--sm"
            onClick={reset}
            disabled={site.speciesOrder.length === 0}
            title={site.speciesOrder.length === 0 ? '当前已是默认顺序' : '清空自定义顺序，回到默认目录顺序'}
          >
            <RotateCcw size={13} aria-hidden="true" />
            恢复默认顺序
          </button>
        </div>
      </header>
      <div className="order-info">
        <Info size={15} aria-hidden="true" />
        <span>
          图鉴卡片、物种页码与编号（No.01、No.02…）都按这个顺序生成。调整后会写回完整的 <code>site.speciesOrder</code>；
          未列出的物种会按默认顺序追加。共 {view.collected.length} 个已收录物种。
        </span>
      </div>
      <div className="order-toolbar">
        <OrderSearch
          value={query}
          onChange={onQuery}
          placeholder="搜索要调整顺序的物种…"
          label="搜索图鉴顺序"
        />
        <span className="order-toolbar-count">
          {query.trim() ? `匹配 ${filtered.length} / ${view.species.length}` : `共 ${view.species.length} 个物种`}
        </span>
      </div>
      <div className="order-scroll order-scroll--full">
        {filtered.length === 0 ? (
          <EmptyState
            compact
            icon={Search}
            title="没有匹配的物种"
            text="换个关键词试试。"
            action={
              <button type="button" className="st-btn st-btn--ghost st-btn--sm" onClick={() => onQuery('')}>
                清空搜索
              </button>
            }
          />
        ) : (
          <ul className="order-list">
            {filtered.map((item) => {
              const fullIndex = fullIds.indexOf(item.id);
              const displayIndex = filtered.findIndex((entry) => entry.id === item.id);
              const collection = view.speciesWithSightings.find((entry) => entry.id === item.id);
              return (
                <li key={item.id} className="order-row order-row--species" data-species-order-id={item.id}>
                  <span className="order-rank">#{String(fullIndex + 1).padStart(2, '0')}</span>
                  <div className="order-body">
                    <div className="order-title-line">
                      <strong>{item.name}</strong>
                      <span className="order-inline-meta">{item.latinName}</span>
                      <Badge tone="neutral">{item.group}</Badge>
                      {(collection?.sightings.length ?? 0) > 0 ? (
                        <Badge tone="pine">已收录 {collection?.sightings.length}</Badge>
                      ) : (
                        <Badge tone="muted">待收集</Badge>
                      )}
                    </div>
                    <div className="order-meta">
                      <span>{item.englishName || '—'}</span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {item.order} / {item.family}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>图鉴编号 No.{String(fullIndex + 1).padStart(2, '0')}</span>
                    </div>
                  </div>
                  <div className="order-actions">
                    <button
                      type="button"
                      className="st-btn st-btn--ghost st-btn--sm"
                      onClick={() => pin(item.id)}
                      disabled={fullIndex === 0}
                      title="移到图鉴第一位"
                    >
                      <ArrowUpToLine size={13} aria-hidden="true" />
                      置顶
                    </button>
                    <MoveButtons
                      onUp={() => move(item.id, -1)}
                      onDown={() => move(item.id, 1)}
                      upDisabled={displayIndex === 0}
                      downDisabled={displayIndex === filtered.length - 1}
                      label={`图鉴顺序：${item.name}`}
                    />
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
      <footer className="order-foot">
        <span>写回完整 speciesOrder（全部 {view.species.length} 个物种 id）</span>
        <span>{site.speciesOrder.length > 0 ? '当前为自定义顺序' : '当前为默认顺序'}</span>
      </footer>
    </section>
  );
}

/* ========================================================================== */
/* 4. Photo order                                                             */
/* ========================================================================== */

function PhotoOrderTab({
  view,
  site,
  query,
  onQuery,
  onSiteChange,
  pushToast,
}: {
  view: StudioView;
  site: SiteConfig;
  query: string;
  onQuery: (value: string) => void;
  onSiteChange: (next: SiteConfig) => void;
  pushToast: (kind: StudioToastKind, message: string) => void;
}) {
  const fullIds = view.records.map((record) => record.id);
  const filtered = view.records.filter((record) => recordMatches(view, record, query));

  const applyOrder = (next: string[]) => onSiteChange({ ...site, photoOrder: next });
  const move = (id: string, direction: -1 | 1) => {
    const index = filtered.findIndex((record) => record.id === id);
    const target = filtered[index + direction];
    if (!target) return;
    applyOrder(swapIds(fullIds, id, target.id));
  };
  const pin = (id: string) => applyOrder(pinFirst(fullIds, id));
  const reset = () => {
    if (site.photoOrder.length === 0) return;
    if (
      !window.confirm(
        '确认把照片顺序恢复为默认吗？将清空 site.photoOrder，回到按拍摄日期从新到旧的顺序。',
      )
    ) {
      return;
    }
    applyOrder([]);
    pushToast('info', '已恢复默认照片顺序，点击「保存更改」后生效');
  };

  return (
    <section className="st-card order-card order-card--full">
      <header className="st-card-head">
        <div>
          <span className="st-card-kicker">PHOTO ORDER</span>
          <h3>
            照片全局顺序
            <span className="st-count-pill">{view.records.length}</span>
          </h3>
        </div>
        <div className="order-head-actions">
          <button
            type="button"
            className="st-btn st-btn--ghost st-btn--sm"
            onClick={reset}
            disabled={site.photoOrder.length === 0}
            title={site.photoOrder.length === 0 ? '当前已是默认顺序' : '清空自定义顺序，回到按日期从新到旧'}
          >
            <RotateCcw size={13} aria-hidden="true" />
            恢复默认顺序
          </button>
        </div>
      </header>
      <div className="order-info">
        <Info size={15} aria-hidden="true" />
        <span>
          影响物种页照片顺序、详情页「上一张 / 下一张」，以及未指定封面时的默认封面。这里只列出未隐藏的照片；
          已隐藏的示例不参与排序。新上传的照片若尚未列入，会按日期倒序自动排在已列出的照片之后。
        </span>
      </div>
      <div className="order-toolbar">
        <OrderSearch
          value={query}
          onChange={onQuery}
          placeholder="搜索鸟种、编号、地点或备注…"
          label="搜索照片顺序"
        />
        <span className="order-toolbar-count">
          {query.trim() ? `匹配 ${filtered.length} / ${view.records.length}` : `共 ${view.records.length} 张可见照片`}
        </span>
      </div>
      <div className="order-scroll order-scroll--full">
        {view.records.length === 0 ? (
          <EmptyState
            icon={ImageIcon}
            title="还没有照片"
            text="先到「照片」页添加照片，再回来调整顺序。"
          />
        ) : filtered.length === 0 ? (
          <EmptyState
            compact
            icon={Search}
            title="没有匹配的照片"
            text="换个关键词试试。"
            action={
              <button type="button" className="st-btn st-btn--ghost st-btn--sm" onClick={() => onQuery('')}>
                清空搜索
              </button>
            }
          />
        ) : (
          <ul className="order-list">
            {filtered.map((record) => {
              const fullIndex = fullIds.indexOf(record.id);
              const displayIndex = filtered.findIndex((entry) => entry.id === record.id);
              const species = view.speciesById.get(record.speciesId);
              return (
                <li key={record.id} className="order-row order-row--photo" data-photo-order-id={record.id}>
                  <span className="order-rank">#{String(fullIndex + 1).padStart(2, '0')}</span>
                  <div className="order-thumb order-thumb--sm">
                    <img src={record.image.small} alt="" loading="lazy" />
                  </div>
                  <div className="order-body">
                    <div className="order-title-line">
                      <strong>{species?.name ?? speciesLabel(view, record.speciesId)}</strong>
                      <span className="order-inline-meta">No.{record.catalogNo}</span>
                      {record.isSample ? (
                        <Badge tone="neutral">内置示例</Badge>
                      ) : (
                        <Badge tone="neutral">远端上传</Badge>
                      )}
                      {record.id === view.heroRecord?.id ? <Badge tone="accent">首页主图</Badge> : null}
                    </div>
                    <div className="order-meta">
                      <span>{formatDate(record.date)}</span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {record.location.province}
                        {record.location.city && record.location.city !== record.location.province
                          ? ` · ${record.location.city}`
                          : ''}{' '}
                        · {record.location.site}
                      </span>
                    </div>
                  </div>
                  <div className="order-actions">
                    <button
                      type="button"
                      className="st-btn st-btn--ghost st-btn--sm"
                      onClick={() => pin(record.id)}
                      disabled={fullIndex === 0}
                      title="移到照片第一位"
                    >
                      <ArrowUpToLine size={13} aria-hidden="true" />
                      置顶
                    </button>
                    <MoveButtons
                      onUp={() => move(record.id, -1)}
                      onDown={() => move(record.id, 1)}
                      upDisabled={displayIndex === 0}
                      downDisabled={displayIndex === filtered.length - 1}
                      label={`照片顺序：No.${record.catalogNo}`}
                    />
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
      <footer className="order-foot">
        <span>写回完整 photoOrder（全部未隐藏照片 id）</span>
        <span>{site.photoOrder.length > 0 ? '当前为自定义顺序' : '当前为默认顺序（按日期倒序）'}</span>
      </footer>
    </section>
  );
}

/* ========================================================================== */
/* 5. Species covers                                                          */
/* ========================================================================== */

function CoverOrderTab({
  view,
  site,
  query,
  onQuery,
  onSiteChange,
  pushToast,
}: {
  view: StudioView;
  site: SiteConfig;
  query: string;
  onQuery: (value: string) => void;
  onSiteChange: (next: SiteConfig) => void;
  pushToast: (kind: StudioToastKind, message: string) => void;
}) {
  const q = query.trim().toLowerCase();
  const rows = view.collected.filter((item) => {
    if (!q) return true;
    return [item.name, item.englishName, item.latinName, item.group]
      .join(' ')
      .toLowerCase()
      .includes(q);
  });
  const customCount = view.collected.filter((item) => {
    const cover = site.speciesCovers[item.id];
    return Boolean(cover && item.sightings.some((record) => record.id === cover));
  }).length;

  const setCover = (speciesId: string, value: string) => {
    const nextCovers = { ...site.speciesCovers };
    if (value) nextCovers[speciesId] = value;
    else delete nextCovers[speciesId];
    onSiteChange({ ...site, speciesCovers: nextCovers });
  };
  const clearAll = () => {
    if (customCount === 0) return;
    if (!window.confirm('确认清除全部自定义封面吗？所有物种会回到「按当前照片顺序的第一张」作为封面。')) {
      return;
    }
    onSiteChange({ ...site, speciesCovers: {} });
    pushToast('info', '已清除自定义封面，点击「保存更改」后生效');
  };

  return (
    <section className="st-card order-card order-card--full">
      <header className="st-card-head">
        <div>
          <span className="st-card-kicker">SPECIES COVERS</span>
          <h3>
            物种封面
            <span className="st-count-pill">
              {customCount > 0 ? `${customCount} 个自定义` : '全部默认'}
            </span>
          </h3>
        </div>
        <div className="order-head-actions">
          <button
            type="button"
            className="st-btn st-btn--ghost st-btn--sm"
            onClick={clearAll}
            disabled={customCount === 0}
          >
            <RotateCcw size={13} aria-hidden="true" />
            清除全部自定义封面
          </button>
        </div>
      </header>
      <div className="order-info">
        <Info size={15} aria-hidden="true" />
        <span>
          封面用于图鉴卡片、首页「最近收录」与物种页首图。未指定时默认使用该物种按当前照片顺序的第一张；
          这里只列出已收录（有可见照片）的物种。
        </span>
      </div>
      <div className="order-toolbar">
        <OrderSearch
          value={query}
          onChange={onQuery}
          placeholder="搜索已收录物种…"
          label="搜索物种封面"
        />
        <span className="order-toolbar-count">
          {query.trim() ? `匹配 ${rows.length} / ${view.collected.length}` : `共 ${view.collected.length} 个已收录物种`}
        </span>
      </div>
      <div className="order-scroll order-scroll--full">
        {view.collected.length === 0 ? (
          <EmptyState
            icon={ImageIcon}
            title="还没有已收录物种"
            text="添加照片并指定鸟种后，这里会列出它们的封面。"
          />
        ) : rows.length === 0 ? (
          <EmptyState
            compact
            icon={Search}
            title="没有匹配的物种"
            text="换个关键词试试。"
            action={
              <button type="button" className="st-btn st-btn--ghost st-btn--sm" onClick={() => onQuery('')}>
                清空搜索
              </button>
            }
          />
        ) : (
          <ul className="order-list">
            {rows.map((item) => {
              const baseSightings = view.records.filter((record) => record.speciesId === item.id);
              const explicit = site.speciesCovers[item.id];
              const explicitValid = Boolean(
                explicit && baseSightings.some((record) => record.id === explicit),
              );
              const cover = item.sightings[0];
              return (
                <li key={item.id} className="order-row order-row--cover" data-cover-id={item.id}>
                  <div className="order-thumb order-thumb--cover">
                    {cover ? <img src={cover.image.small} alt="" loading="lazy" /> : null}
                    <span className="order-thumb-no">{String(item.sightings.length).padStart(2, '0')} 张</span>
                  </div>
                  <div className="order-body">
                    <div className="order-title-line">
                      <strong>{item.name}</strong>
                      <span className="order-inline-meta">{item.latinName}</span>
                      {explicitValid ? (
                        <Badge tone="accent">自定义封面</Badge>
                      ) : (
                        <Badge tone="muted">默认封面</Badge>
                      )}
                    </div>
                    <div className="order-meta">
                      <span>{item.englishName || '—'}</span>
                      <span aria-hidden="true">·</span>
                      <span>收录 {item.sightings.length} 张</span>
                      {cover ? (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>当前封面 No.{cover.catalogNo}</span>
                        </>
                      ) : null}
                    </div>
                  </div>
                  <div className="order-actions order-actions--cover">
                    <label className="sr-only" htmlFor={`cover-select-${item.id}`}>
                      {item.name} 的封面照片
                    </label>
                    <select
                      id={`cover-select-${item.id}`}
                      className="st-select st-select--sm cover-select"
                      value={explicitValid ? explicit : ''}
                      onChange={(event) => setCover(item.id, event.target.value)}
                    >
                      <option value="">默认（按照片顺序取第一张）</option>
                      {baseSightings.map((record) => (
                        <option key={record.id} value={record.id}>
                          No.{record.catalogNo} · {formatDate(record.date)} · {record.location.city}
                        </option>
                      ))}
                    </select>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
      <footer className="order-foot">
        <span>写回 site.speciesCovers：物种 id → 照片 id（空选项 = 默认第一张）</span>
        <span>共 {view.collected.length} 个已收录物种</span>
      </footer>
    </section>
  );
}
