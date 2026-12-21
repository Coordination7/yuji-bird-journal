import type { ReactNode } from 'react';
import {
  Bird,
  BookOpen,
  Feather,
  Home,
  Link2,
  ListRestart,
  RotateCcw,
} from 'lucide-react';
import type { HomeSettings } from '../lib/types';
import {
  ABOUT_BLOCK_LABELS,
  ATLAS_BLOCK_LABELS,
  HOME_BLOCK_LABELS,
  PAGE_LABELS,
  SPECIES_BLOCK_LABELS,
  createDefaultSiteConfig,
  type AboutBlock,
  type AboutGearBlock,
  type AboutPrinciplesBlock,
  type AboutQuoteBlock,
  type AboutStoryBlock,
  type AtlasBlock,
  type AtlasHeaderBlock,
  type HomeBlock,
  type HomeOverviewBlock,
  type HomeQuickLinksBlock,
  type HomeRecentBlock,
  type PageId,
  type PrincipleItem,
  type SiteConfig,
  type SpeciesBlock,
} from '../lib/siteConfig';
import { moveBy, type StudioView } from './studioData';
import { Badge, Field, MoveButtons, PageIntro } from './studioUi';
import type { StudioToastKind, StudioUiState } from './types';

export interface LayoutPageProps {
  site: SiteConfig;
  home: HomeSettings;
  view: StudioView;
  ui: StudioUiState;
  onUi: (patch: Partial<StudioUiState>) => void;
  onSiteChange: (next: SiteConfig) => void;
  onHomeChange: (next: HomeSettings) => void;
  pushToast: (kind: StudioToastKind, message: string) => void;
}

const BLOCK_HINTS: Record<PageId, Record<string, string>> = {
  home: {
    hero: '首页第一屏：大图、主标题、EXIF 卡片与轮播控件。关闭后首页不再展示主视觉。',
    marquee: '图鉴已收录鸟种的名字横向跑马灯。',
    overview: '图鉴概览：眉题、标题、描述与统计进度卡。',
    recent: '最近收录：按下方顺序或最新日期展示鸟种卡片，可设置数量。',
    quickLinks: '三个快捷入口卡片：飞羽图鉴、观测足迹、关于这本图鉴。',
  },
  atlas: {
    header: '图鉴页顶部：眉题、大标题、收集进度摘要与导语。',
    controls: '状态筛选、类群筛选与搜索框。',
    grid: '结果计数、鸟种卡片网格与空状态。',
  },
  species: {
    profile: '物种档案：名称、简介、分类信息、保护级别与封面照片。',
    gallery: '照片总览：该物种的全部照片、上一张 / 下一张与详情灯箱。',
  },
  about: {
    story: '图鉴故事：眉题、大标题、开篇引语与正文段落。',
    principles: '野外原则：三条带编号与图标的守则。',
    gear: '随身器材：标签与器材清单。',
    quote: '结尾引言：正文与署名。',
  },
};

const QUICK_LINK_HINTS: Record<string, string> = {
  '/atlas': '飞羽图鉴 · 使用 BookOpen 图标',
  '/map': '观测足迹 · 使用 MapPin 图标',
  '/about': '关于这本图鉴 · 使用 Feather 图标',
};

const PAGE_TABS: Array<{ id: PageId; icon: typeof Home }> = [
  { id: 'home', icon: Home },
  { id: 'atlas', icon: BookOpen },
  { id: 'species', icon: Bird },
  { id: 'about', icon: Feather },
];

const ICON_OPTIONS: Array<{ value: PrincipleItem['icon']; label: string }> = [
  { value: 'eye', label: '眼睛 · 观察 / 距离' },
  { value: 'shield', label: '盾牌 · 守护 / 隐私' },
  { value: 'camera', label: '相机 · 记录 / 参数' },
];

function BlockShell({
  index,
  label,
  hint,
  enabled,
  onToggle,
  onUp,
  onDown,
  upDisabled,
  downDisabled,
  children,
}: {
  index: number;
  label: string;
  hint: string;
  enabled: boolean;
  onToggle: (enabled: boolean) => void;
  onUp: () => void;
  onDown: () => void;
  upDisabled: boolean;
  downDisabled: boolean;
  children?: ReactNode;
}) {
  return (
    <li className={`layout-block${enabled ? '' : ' is-disabled'}`} data-block-index={index}>
      <div className="layout-block-head">
        <span className="layout-block-index" aria-hidden="true">
          {String(index + 1).padStart(2, '0')}
        </span>
        <label className="st-check layout-block-toggle">
          <input
            type="checkbox"
            checked={enabled}
            onChange={(event) => onToggle(event.target.checked)}
            aria-label={`启用区块：${label}`}
          />
          <span className="layout-block-name">{label}</span>
        </label>
        {enabled ? null : <Badge tone="muted">已停用</Badge>}
        <p className="layout-block-hint">{hint}</p>
        <MoveButtons
          onUp={onUp}
          onDown={onDown}
          upDisabled={upDisabled}
          downDisabled={downDisabled}
          label={`区块：${label}`}
        />
      </div>
      {children ? <div className="layout-block-body">{children}</div> : null}
    </li>
  );
}

export default function LayoutPage({
  site,
  home,
  view,
  ui,
  onUi,
  onSiteChange,
  onHomeChange,
  pushToast,
}: LayoutPageProps) {
  const tab = ui.layoutTab;

  const resetCurrent = () => {
    const label = PAGE_LABELS[tab];
    const extra = tab === 'home' ? '（含主视觉标题与开场文字）' : '';
    if (
      !window.confirm(
        `确认把「${label}」的区块顺序、启用状态与文案恢复为默认吗${extra}？当前对该页的布局修改会被覆盖。`,
      )
    ) {
      return;
    }
    const defaults = createDefaultSiteConfig();
    if (tab === 'home') {
      onSiteChange({
        ...site,
        pages: { ...site.pages, home: { blocks: defaults.pages.home.blocks } },
      });
      if (home.title || home.subtitle) {
        onHomeChange({ ...home, title: '', subtitle: '' });
      }
    } else if (tab === 'atlas') {
      onSiteChange({
        ...site,
        pages: { ...site.pages, atlas: { blocks: defaults.pages.atlas.blocks } },
      });
    } else if (tab === 'species') {
      onSiteChange({
        ...site,
        pages: { ...site.pages, species: { blocks: defaults.pages.species.blocks } },
      });
    } else {
      onSiteChange({
        ...site,
        pages: { ...site.pages, about: { blocks: defaults.pages.about.blocks } },
      });
    }
    pushToast('info', `已恢复「${label}」的默认布局，点击「保存更改」后生效`);
  };

  const tabCounts: Record<PageId, { enabled: number; total: number }> = {
    home: {
      enabled: site.pages.home.blocks.filter((block) => block.enabled).length,
      total: site.pages.home.blocks.length,
    },
    atlas: {
      enabled: site.pages.atlas.blocks.filter((block) => block.enabled).length,
      total: site.pages.atlas.blocks.length,
    },
    species: {
      enabled: site.pages.species.blocks.filter((block) => block.enabled).length,
      total: site.pages.species.blocks.length,
    },
    about: {
      enabled: site.pages.about.blocks.filter((block) => block.enabled).length,
      total: site.pages.about.blocks.length,
    },
  };

  return (
    <div className="studio-page studio-page--layout">
      <PageIntro
        eyebrow="LAYOUT · 页面布局"
        title="决定每一页读起来的样子"
        description="四个页面都由内容块按顺序拼成：可以启用或停用区块、调整先后，也可以改写标题、导语与关于页文案。所有改动实时写入本地配置，点击顶部「保存更改」后生效。"
        actions={
          <button type="button" className="st-btn st-btn--outline" onClick={resetCurrent}>
            <RotateCcw size={14} aria-hidden="true" />
            恢复本页默认
          </button>
        }
      />

      <div className="st-tabs" role="tablist" aria-label="页面布局">
        {PAGE_TABS.map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              id={`layout-tab-${item.id}`}
              aria-selected={active}
              aria-controls={`layout-panel-${item.id}`}
              className={`st-tab${active ? ' is-active' : ''}`}
              onClick={() => onUi({ layoutTab: item.id })}
            >
              <Icon size={15} aria-hidden="true" />
              <span>{PAGE_LABELS[item.id]}</span>
              <span className="st-tab-count">
                {tabCounts[item.id].enabled}/{tabCounts[item.id].total}
              </span>
            </button>
          );
        })}
      </div>

      <div
        className="layout-panel"
        role="tabpanel"
        id={`layout-panel-${tab}`}
        aria-labelledby={`layout-tab-${tab}`}
      >
        {tab === 'home' ? (
          <HomeLayout
            site={site}
            home={home}
            onSiteChange={onSiteChange}
            onHomeChange={onHomeChange}
          />
        ) : null}
        {tab === 'atlas' ? <AtlasLayout site={site} onSiteChange={onSiteChange} /> : null}
        {tab === 'species' ? (
          <SpeciesLayout site={site} view={view} onSiteChange={onSiteChange} />
        ) : null}
        {tab === 'about' ? <AboutLayout site={site} onSiteChange={onSiteChange} /> : null}
      </div>

      <p className="st-footnote">
        <ListRestart size={13} aria-hidden="true" />
        区块的启用状态与顺序会直接影响公开站点；修改后可先保存，再打开首页 / 图鉴 / 物种 / 关于页预览效果。
      </p>
    </div>
  );
}

/* ---- Home ---------------------------------------------------------------- */

function HomeLayout({
  site,
  home,
  onSiteChange,
  onHomeChange,
}: {
  site: SiteConfig;
  home: HomeSettings;
  onSiteChange: (next: SiteConfig) => void;
  onHomeChange: (next: HomeSettings) => void;
}) {
  const blocks = site.pages.home.blocks;
  const setBlocks = (next: HomeBlock[]) =>
    onSiteChange({ ...site, pages: { ...site.pages, home: { blocks: next } } });

  const setOverview = (patch: Partial<Pick<HomeOverviewBlock, 'eyebrow' | 'title' | 'description'>>) =>
    setBlocks(
      blocks.map((block) => (block.id === 'overview' ? { ...block, ...patch } : block)),
    );
  const setRecent = (patch: Partial<Pick<HomeRecentBlock, 'title' | 'count'>>) =>
    setBlocks(blocks.map((block) => (block.id === 'recent' ? { ...block, ...patch } : block)));
  const setQuickLink = (index: number, patch: Partial<HomeQuickLinksBlock['items'][number]>) =>
    setBlocks(
      blocks.map((block) =>
        block.id === 'quickLinks'
          ? {
              ...block,
              items: block.items.map((item, itemIndex) =>
                itemIndex === index ? { ...item, ...patch } : item,
              ),
            }
          : block,
      ),
    );

  const renderBlock = (block: HomeBlock, index: number) => {
    const common = {
      index,
      label: HOME_BLOCK_LABELS[block.id],
      hint: BLOCK_HINTS.home[block.id] ?? '',
      enabled: block.enabled,
      onToggle: (enabled: boolean) =>
        setBlocks(blocks.map((item) => (item.id === block.id ? { ...item, enabled } : item))),
      onUp: () => setBlocks(moveBy(blocks, index, -1)),
      onDown: () => setBlocks(moveBy(blocks, index, 1)),
      upDisabled: index === 0,
      downDisabled: index === blocks.length - 1,
    };

    if (block.id === 'overview') {
      return (
        <BlockShell key={block.id} {...common}>
          <div className="st-form-grid">
            <Field
              label="眉题"
              htmlFor="home-overview-eyebrow"
              hint="显示在标题上方的小号文字（中英对照更有编辑感）。"
            >
              <input
                id="home-overview-eyebrow"
                className="st-input"
                value={block.eyebrow}
                maxLength={80}
                onChange={(event) => setOverview({ eyebrow: event.target.value })}
              />
            </Field>
            <Field
              label="标题"
              htmlFor="home-overview-title"
              hint="支持换行分行；每行末尾会自动加上品牌红点。"
            >
              <textarea
                id="home-overview-title"
                className="st-textarea st-textarea--title"
                rows={2}
                value={block.title}
                maxLength={80}
                onChange={(event) => setOverview({ title: event.target.value })}
              />
            </Field>
            <Field
              label="描述"
              htmlFor="home-overview-description"
              className="st-form-grid-full"
              hint="可用换行控制断行；留空则不显示描述。"
            >
              <textarea
                id="home-overview-description"
                className="st-textarea"
                rows={3}
                value={block.description}
                maxLength={400}
                onChange={(event) => setOverview({ description: event.target.value })}
              />
            </Field>
          </div>
        </BlockShell>
      );
    }

    if (block.id === 'recent') {
      return (
        <BlockShell key={block.id} {...common}>
          <div className="st-form-grid">
            <Field label="区块标题" htmlFor="home-recent-title">
              <input
                id="home-recent-title"
                className="st-input"
                value={block.title}
                maxLength={40}
                onChange={(event) => setRecent({ title: event.target.value })}
              />
            </Field>
            <Field
              label="展示数量"
              htmlFor="home-recent-count"
              hint="首页最多展示的鸟种数量（1–12）。手动顺序与自动补位见「图片与顺序 → 最近收录」。"
            >
              <input
                id="home-recent-count"
                className="st-input"
                type="number"
                min={1}
                max={12}
                step={1}
                value={block.count}
                onChange={(event) => {
                  const value = Number(event.target.value);
                  if (!Number.isFinite(value)) return;
                  setRecent({ count: Math.min(12, Math.max(1, Math.round(value))) });
                }}
              />
            </Field>
          </div>
        </BlockShell>
      );
    }

    if (block.id === 'quickLinks') {
      return (
        <BlockShell key={block.id} {...common}>
          <div className="quicklink-edit-list">
            {block.items.map((item, itemIndex) => (
              <div className="quicklink-edit" key={item.to}>
                <div className="quicklink-edit-head">
                  <span className="quicklink-edit-idx">
                    {String(itemIndex + 1).padStart(2, '0')}
                  </span>
                  <span className="quicklink-edit-route">
                    <Link2 size={12} aria-hidden="true" />
                    {item.to}
                  </span>
                  <span className="quicklink-edit-hint">
                    {QUICK_LINK_HINTS[item.to] ?? '自定义跳转路径（只读）'}
                  </span>
                </div>
                <div className="st-form-grid">
                  <Field label="入口标题" htmlFor={`home-quicklink-title-${itemIndex}`}>
                    <input
                      id={`home-quicklink-title-${itemIndex}`}
                      className="st-input"
                      value={item.title}
                      maxLength={30}
                      onChange={(event) =>
                        setQuickLink(itemIndex, { title: event.target.value })
                      }
                    />
                  </Field>
                  <Field
                    label="说明文案"
                    htmlFor={`home-quicklink-text-${itemIndex}`}
                    className="st-form-grid-full"
                  >
                    <textarea
                      id={`home-quicklink-text-${itemIndex}`}
                      className="st-textarea"
                      rows={2}
                      value={item.text}
                      maxLength={160}
                      onChange={(event) => setQuickLink(itemIndex, { text: event.target.value })}
                    />
                  </Field>
                </div>
              </div>
            ))}
          </div>
          <p className="layout-inline-note">
            跳转路径 <code>to</code> 固定为 /atlas、/map、/about，只读；图标会按路径自动匹配。
          </p>
        </BlockShell>
      );
    }

    return <BlockShell key={block.id} {...common} />;
  };

  return (
    <>
      <section className="st-card layout-copy-card">
        <header className="st-card-head">
          <div>
            <span className="st-card-kicker">HOME HERO COPY</span>
            <h3>首页主视觉文案</h3>
          </div>
          <p className="st-card-note">
            对应 <code>settings.home</code> 的 title / subtitle；留空则使用站点默认标题与开场文字。
          </p>
        </header>
        <div className="st-form-grid">
          <Field
            label="主标题"
            htmlFor="home-title"
            hint="留空 = 默认「循着羽迹，与飞鸟相遇。」；可用换行分成最多 3 行。"
          >
            <textarea
              id="home-title"
              className="st-textarea st-textarea--title"
              rows={2}
              value={home.title}
              maxLength={80}
              placeholder="留空使用默认主标题"
              onChange={(event) => onHomeChange({ ...home, title: event.target.value })}
            />
          </Field>
          <Field
            label="开场文字（副标题）"
            htmlFor="home-subtitle"
            hint="留空 = 默认开场文案；每行会显示为一段，最多 160 字。"
          >
            <textarea
              id="home-subtitle"
              className="st-textarea"
              rows={3}
              value={home.subtitle}
              maxLength={160}
              placeholder="留空使用默认开场文案"
              onChange={(event) => onHomeChange({ ...home, subtitle: event.target.value })}
            />
          </Field>
        </div>
        <p className="layout-inline-note">
          主视觉的大图与轮播顺序在「图片与顺序 → 首页轮播」中设置；主标题与开场文字随「保存更改」一起写入首页设置。
        </p>
      </section>

      <section className="st-card layout-blocks-card">
        <header className="st-card-head">
          <div>
            <span className="st-card-kicker">HOME BLOCKS</span>
            <h3>
              首页内容块
              <span className="st-count-pill">{blocks.length}</span>
            </h3>
          </div>
          <p className="st-card-note">用 ↑↓ 调整先后，用复选框启用或停用；停用的区块不会出现在公开首页。</p>
        </header>
        <ol className="layout-block-list">
          {blocks.map((block, index) => renderBlock(block, index))}
        </ol>
      </section>
    </>
  );
}

/* ---- Atlas --------------------------------------------------------------- */

function AtlasLayout({
  site,
  onSiteChange,
}: {
  site: SiteConfig;
  onSiteChange: (next: SiteConfig) => void;
}) {
  const blocks = site.pages.atlas.blocks;
  const setBlocks = (next: AtlasBlock[]) =>
    onSiteChange({ ...site, pages: { ...site.pages, atlas: { blocks: next } } });
  const setHeader = (patch: Partial<Pick<AtlasHeaderBlock, 'title' | 'description'>>) =>
    setBlocks(blocks.map((block) => (block.id === 'header' ? { ...block, ...patch } : block)));

  return (
    <>
      <section className="st-card layout-blocks-card">
        <header className="st-card-head">
          <div>
            <span className="st-card-kicker">ATLAS BLOCKS</span>
            <h3>
              图鉴总览页内容块
              <span className="st-count-pill">{blocks.length}</span>
            </h3>
          </div>
          <p className="st-card-note">图鉴页由标题导语、筛选搜索与鸟种网格组成；可按需停用或重排。</p>
        </header>
        <ol className="layout-block-list">
          {blocks.map((block: AtlasBlock, index) => {
            const common = {
              index,
              label: ATLAS_BLOCK_LABELS[block.id],
              hint: BLOCK_HINTS.atlas[block.id] ?? '',
              enabled: block.enabled,
              onToggle: (enabled: boolean) =>
                setBlocks(
                  blocks.map((item) => (item.id === block.id ? { ...item, enabled } : item)),
                ),
              onUp: () => setBlocks(moveBy(blocks, index, -1)),
              onDown: () => setBlocks(moveBy(blocks, index, 1)),
              upDisabled: index === 0,
              downDisabled: index === blocks.length - 1,
            };
            if (block.id === 'header') {
              return (
                <BlockShell key={block.id} {...common}>
                  <div className="st-form-grid">
                    <Field
                      label="大标题"
                      htmlFor="atlas-header-title"
                      hint="支持换行分行；每行末尾会自动加上品牌红点（无需填写句号）。"
                    >
                      <textarea
                        id="atlas-header-title"
                        className="st-textarea st-textarea--title"
                        rows={2}
                        value={block.title}
                        maxLength={80}
                        onChange={(event) => setHeader({ title: event.target.value })}
                      />
                    </Field>
                    <Field
                      label="导语 / 描述"
                      htmlFor="atlas-header-description"
                      className="st-form-grid-full"
                      hint="显示在标题与收集进度下方的说明文字。"
                    >
                      <textarea
                        id="atlas-header-description"
                        className="st-textarea"
                        rows={3}
                        value={block.description}
                        maxLength={400}
                        onChange={(event) => setHeader({ description: event.target.value })}
                      />
                    </Field>
                  </div>
                </BlockShell>
              );
            }
            return <BlockShell key={block.id} {...common} />;
          })}
        </ol>
        <p className="layout-inline-note">
          鸟种卡片的先后由「图片与顺序 → 图鉴顺序」控制；编号会跟着顺序自动更新。
        </p>
      </section>
    </>
  );
}

/* ---- Species ------------------------------------------------------------- */

function SpeciesLayout({
  site,
  view,
  onSiteChange,
}: {
  site: SiteConfig;
  view: StudioView;
  onSiteChange: (next: SiteConfig) => void;
}) {
  const blocks = site.pages.species.blocks;
  const setBlocks = (next: SpeciesBlock[]) =>
    onSiteChange({ ...site, pages: { ...site.pages, species: { blocks: next } } });

  return (
    <section className="st-card layout-blocks-card">
      <header className="st-card-head">
        <div>
          <span className="st-card-kicker">SPECIES PAGE BLOCKS</span>
          <h3>
            物种档案页内容块
            <span className="st-count-pill">{blocks.length}</span>
          </h3>
        </div>
        <p className="st-card-note">
          当前共 {view.collected.length} 个已收录物种拥有可展示的照片；页面布局对所有物种档案页生效。
        </p>
      </header>
      <ol className="layout-block-list">
        {blocks.map((block: SpeciesBlock, index) => (
          <BlockShell
            key={block.id}
            index={index}
            label={SPECIES_BLOCK_LABELS[block.id]}
            hint={BLOCK_HINTS.species[block.id] ?? ''}
            enabled={block.enabled}
            onToggle={(enabled) =>
              setBlocks(blocks.map((item) => (item.id === block.id ? { ...item, enabled } : item)))
            }
            onUp={() => setBlocks(moveBy(blocks, index, -1))}
            onDown={() => setBlocks(moveBy(blocks, index, 1))}
            upDisabled={index === 0}
            downDisabled={index === blocks.length - 1}
          />
        ))}
      </ol>
      <p className="layout-inline-note">
        仅有两个区块：关闭「照片总览」后，物种的其余照片仍可在详情灯箱中浏览；关闭「物种档案」后只保留照片列表。
      </p>
    </section>
  );
}

/* ---- About --------------------------------------------------------------- */

function AboutLayout({
  site,
  onSiteChange,
}: {
  site: SiteConfig;
  onSiteChange: (next: SiteConfig) => void;
}) {
  const blocks = site.pages.about.blocks;
  const setBlocks = (next: AboutBlock[]) =>
    onSiteChange({ ...site, pages: { ...site.pages, about: { blocks: next } } });

  const setStory = (
    patch: Partial<Pick<AboutStoryBlock, 'eyebrow' | 'title' | 'lead' | 'paragraphs'>>,
  ) => setBlocks(blocks.map((block) => (block.id === 'story' ? { ...block, ...patch } : block)));
  const setPrinciple = (index: number, patch: Partial<PrincipleItem>) =>
    setBlocks(
      blocks.map((block) =>
        block.id === 'principles'
          ? {
              ...block,
              items: block.items.map((item, itemIndex) =>
                itemIndex === index ? { ...item, ...patch } : item,
              ),
            }
          : block,
      ),
    );
  const setGear = (patch: Partial<Pick<AboutGearBlock, 'label' | 'items'>>) =>
    setBlocks(blocks.map((block) => (block.id === 'gear' ? { ...block, ...patch } : block)));
  const setQuote = (patch: Partial<Pick<AboutQuoteBlock, 'text' | 'cite'>>) =>
    setBlocks(blocks.map((block) => (block.id === 'quote' ? { ...block, ...patch } : block)));

  const renderBlock = (block: AboutBlock, index: number) => {
    const common = {
      index,
      label: ABOUT_BLOCK_LABELS[block.id],
      hint: BLOCK_HINTS.about[block.id] ?? '',
      enabled: block.enabled,
      onToggle: (enabled: boolean) =>
        setBlocks(blocks.map((item) => (item.id === block.id ? { ...item, enabled } : item))),
      onUp: () => setBlocks(moveBy(blocks, index, -1)),
      onDown: () => setBlocks(moveBy(blocks, index, 1)),
      upDisabled: index === 0,
      downDisabled: index === blocks.length - 1,
    };

    if (block.id === 'story') {
      return (
        <BlockShell key={block.id} {...common}>
          <div className="st-form-grid">
            <Field label="眉题" htmlFor="about-story-eyebrow">
              <input
                id="about-story-eyebrow"
                className="st-input"
                value={block.eyebrow}
                maxLength={60}
                onChange={(event) => setStory({ eyebrow: event.target.value })}
              />
            </Field>
            <Field
              label="大标题"
              htmlFor="about-story-title"
              hint="支持换行分行；每行末尾会自动加上品牌红点（无需填写句号）。"
            >
              <textarea
                id="about-story-title"
                className="st-textarea st-textarea--title"
                rows={2}
                value={block.title}
                maxLength={80}
                onChange={(event) => setStory({ title: event.target.value })}
              />
            </Field>
            <Field
              label="开篇引语"
              htmlFor="about-story-lead"
              className="st-form-grid-full"
              hint="显示在标题下方的一句引语，可保留引号。"
            >
              <textarea
                id="about-story-lead"
                className="st-textarea"
                rows={2}
                value={block.lead}
                maxLength={200}
                onChange={(event) => setStory({ lead: event.target.value })}
              />
            </Field>
            <Field
              label="正文段落"
              htmlFor="about-story-paragraphs"
              className="st-form-grid-full"
              hint="每行一段；空行会在失焦时自动移除。"
            >
              <textarea
                id="about-story-paragraphs"
                className="st-textarea"
                rows={6}
                value={block.paragraphs.join('\n')}
                onChange={(event) => setStory({ paragraphs: event.target.value.split('\n') })}
                onBlur={() =>
                  setStory({
                    paragraphs: block.paragraphs.map((item) => item.trim()).filter(Boolean),
                  })
                }
              />
            </Field>
          </div>
        </BlockShell>
      );
    }

    if (block.id === 'principles') {
      return (
        <BlockShell key={block.id} {...common}>
          <div className="principle-edit-grid">
            {block.items.map((item, itemIndex) => (
              <div className="principle-edit" key={itemIndex}>
                <div className="principle-edit-head">
                  <span className="st-mini-label">
                    原则 {String(itemIndex + 1).padStart(2, '0')}
                  </span>
                  <span className="principle-edit-index" aria-hidden="true">
                    {item.number || '—'}
                  </span>
                </div>
                <div className="principle-edit-row">
                  <Field label="编号" htmlFor={`about-principle-number-${itemIndex}`}>
                    <input
                      id={`about-principle-number-${itemIndex}`}
                      className="st-input"
                      value={item.number}
                      maxLength={4}
                      onChange={(event) =>
                        setPrinciple(itemIndex, { number: event.target.value })
                      }
                    />
                  </Field>
                  <Field label="图标" htmlFor={`about-principle-icon-${itemIndex}`}>
                    <select
                      id={`about-principle-icon-${itemIndex}`}
                      className="st-select"
                      value={item.icon}
                      onChange={(event) =>
                        setPrinciple(itemIndex, {
                          icon: event.target.value as PrincipleItem['icon'],
                        })
                      }
                    >
                      {ICON_OPTIONS.map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </select>
                  </Field>
                </div>
                <Field label="标题" htmlFor={`about-principle-title-${itemIndex}`}>
                  <input
                    id={`about-principle-title-${itemIndex}`}
                    className="st-input"
                    value={item.title}
                    maxLength={30}
                    onChange={(event) => setPrinciple(itemIndex, { title: event.target.value })}
                  />
                </Field>
                <Field label="正文" htmlFor={`about-principle-text-${itemIndex}`}>
                  <textarea
                    id={`about-principle-text-${itemIndex}`}
                    className="st-textarea"
                    rows={3}
                    value={item.text}
                    maxLength={200}
                    onChange={(event) => setPrinciple(itemIndex, { text: event.target.value })}
                  />
                </Field>
              </div>
            ))}
          </div>
        </BlockShell>
      );
    }

    if (block.id === 'gear') {
      return (
        <BlockShell key={block.id} {...common}>
          <div className="st-form-grid">
            <Field label="标签" htmlFor="about-gear-label" hint="显示在器材清单上方的小标题。">
              <input
                id="about-gear-label"
                className="st-input"
                value={block.label}
                maxLength={30}
                onChange={(event) => setGear({ label: event.target.value })}
              />
            </Field>
            <Field
              label="器材清单"
              htmlFor="about-gear-items"
              className="st-form-grid-full"
              hint="每行一件器材；空行会在失焦时自动移除。"
            >
              <textarea
                id="about-gear-items"
                className="st-textarea"
                rows={4}
                value={block.items.join('\n')}
                onChange={(event) => setGear({ items: event.target.value.split('\n') })}
                onBlur={() =>
                  setGear({ items: block.items.map((item) => item.trim()).filter(Boolean) })
                }
              />
            </Field>
          </div>
        </BlockShell>
      );
    }

    // quote
    return (
      <BlockShell key={block.id} {...common}>
        <div className="st-form-grid">
          <Field
            label="引言正文"
            htmlFor="about-quote-text"
            className="st-form-grid-full"
            hint="显示为大号引言，可保留标点。"
          >
            <textarea
              id="about-quote-text"
              className="st-textarea"
              rows={2}
              value={block.text}
              maxLength={160}
              onChange={(event) => setQuote({ text: event.target.value })}
            />
          </Field>
          <Field label="署名" htmlFor="about-quote-cite">
            <input
              id="about-quote-cite"
              className="st-input"
              value={block.cite}
              maxLength={40}
              onChange={(event) => setQuote({ cite: event.target.value })}
            />
          </Field>
        </div>
      </BlockShell>
    );
  };

  return (
    <section className="st-card layout-blocks-card">
      <header className="st-card-head">
        <div>
          <span className="st-card-kicker">ABOUT PAGE BLOCKS</span>
          <h3>
            关于页内容块
            <span className="st-count-pill">{blocks.length}</span>
          </h3>
        </div>
        <p className="st-card-note">
          关于页包含故事、野外原则、随身器材与结尾引言；文案与顺序均可自由编辑，默认值可直接从 <code>DEFAULT_SITE_CONFIG</code> 恢复。
        </p>
      </header>
      <ol className="layout-block-list">{blocks.map((block, index) => renderBlock(block, index))}</ol>
    </section>
  );
}
