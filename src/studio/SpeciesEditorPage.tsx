import { useMemo } from 'react';
import {
  ArrowRight,
  BookOpen,
  Image as ImageIcon,
  RotateCcw,
  Save,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  BIRD_GROUPS,
  IUCN_LABEL,
  SPECIES_CATALOG,
  type BirdGroup,
  type BirdSpecies,
  type IucnCode,
} from '../data/species';
import type { SiteConfig } from '../lib/siteConfig';
import {
  formatDate,
  isSpeciesModified,
  photoOptionLabel,
  type StudioView,
} from './studioData';
import { Badge, EmptyState, Field, Spinner } from './studioUi';
import type { OrderTab, SaveOptions, StudioPage, StudioUiState } from './types';

export interface SpeciesEditorPageProps {
  view: StudioView;
  site: SiteConfig;
  ui: StudioUiState;
  dirty: boolean;
  saving: boolean;
  /** A species delete/restore request (including photo cleanup) is in flight. */
  speciesBusy: boolean;
  onUi: (patch: Partial<StudioUiState>) => void;
  onSiteChange: (next: SiteConfig) => void;
  onSave: (options?: SaveOptions) => Promise<boolean>;
  onDeleteSpecies: (species: BirdSpecies) => void | Promise<void>;
  onRestoreSpecies: (species: BirdSpecies) => void | Promise<void>;
  onNavigate: (
    page: StudioPage,
    options?: { orderTab?: OrderTab; showHidden?: boolean },
  ) => void;
}

const IUCN_CODES: IucnCode[] = ['LC', 'NT', 'VU', 'EN', 'CR', 'EW', 'EX', 'DD', 'NE'];

export default function SpeciesEditorPage({
  view,
  site,
  ui,
  dirty,
  saving,
  speciesBusy,
  onUi,
  onSiteChange,
  onSave,
  onDeleteSpecies,
  onRestoreSpecies,
  onNavigate,
}: SpeciesEditorPageProps) {
  const activeId =
    ui.selectedSpeciesId && view.speciesById.has(ui.selectedSpeciesId)
      ? ui.selectedSpeciesId
      : (view.species[0]?.id ?? null);
  const species = activeId ? view.speciesById.get(activeId) : undefined;
  const withSightings = activeId
    ? view.speciesWithSightings.find((item) => item.id === activeId)
    : undefined;
  const sightings = withSightings?.sightings ?? [];
  const orderIndex = view.species.findIndex((item) => item.id === activeId);
  const selectedIsDeleted = activeId ? view.hiddenSpeciesIds.has(activeId) : false;
  const deletedSampleCount = activeId
    ? view.hiddenRecords.filter((record) => record.speciesId === activeId).length
    : 0;
  const modified = activeId ? isSpeciesModified(site, activeId) : false;
  const isCustom = activeId ? !SPECIES_CATALOG.some((item) => item.id === activeId) : false;
  const customCount = view.species.filter(
    (item) => !SPECIES_CATALOG.some((base) => base.id === item.id),
  ).length;
  const builtinVisibleCount = view.species.length - customCount;
  const deletedCount = view.deletedSpecies.length;
  const modifiedCount = view.species.filter((item) => isSpeciesModified(site, item.id)).length;

  const query = ui.speciesQuery.trim().toLowerCase();
  const matchesSpeciesQuery = (item: BirdSpecies) =>
    !query ||
    [
      item.name,
      item.englishName,
      item.latinName,
      item.group,
      item.order,
      item.family,
      item.residency,
      item.iucn,
    ]
      .join(' ')
      .toLowerCase()
      .includes(query);
  const filteredVisible = useMemo(
    () => view.species.filter(matchesSpeciesQuery),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [view.species, query],
  );
  const filteredDeleted = useMemo(
    () => view.deletedSpecies.filter(matchesSpeciesQuery),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [view.deletedSpecies, query],
  );
  const listEmpty =
    filteredVisible.length === 0 && (!ui.showDeletedSpecies || filteredDeleted.length === 0);

  const updateField = <K extends keyof BirdSpecies>(key: K, value: BirdSpecies[K]) => {
    if (!species) return;
    const nextSpecies: BirdSpecies = { ...species, [key]: value };
    const { id: _id, ...fields } = nextSpecies;
    onSiteChange({
      ...site,
      speciesOverrides: { ...site.speciesOverrides, [species.id]: fields },
    });
  };

  const handleSave = async () => {
    if (!species) return;
    await onSave({ message: `「${species.name}」词条已保存到本地` });
  };

  const handleReset = async () => {
    if (!species || !activeId || !modified) return;
    const target = isCustom ? '上传时的原始词条' : '内置默认词条';
    if (
      !window.confirm(
        `确认将「${species.name}」恢复为${target}吗？当前对它的修改会从站点配置中移除。`,
      )
    ) {
      return;
    }
    const nextOverrides = { ...site.speciesOverrides };
    delete nextOverrides[activeId];
    const nextSite: SiteConfig = { ...site, speciesOverrides: nextOverrides };
    onSiteChange(nextSite);
    await onSave({ site: nextSite, message: `「${species.name}」已恢复默认词条` });
  };

  const validCover = activeId ? site.speciesCovers[activeId] : '';
  const coverValue = validCover && sightings.some((record) => record.id === validCover) ? validCover : '';
  const cover = sightings[0];

  const handleCoverChange = (value: string) => {
    if (!activeId) return;
    const nextCovers = { ...site.speciesCovers };
    if (value) nextCovers[activeId] = value;
    else delete nextCovers[activeId];
    onSiteChange({ ...site, speciesCovers: nextCovers });
  };

  return (
    <div className="studio-page studio-page--species">
      <header className="studio-page-intro">
        <div className="studio-page-intro-text">
          <span className="st-eyebrow">SPECIES · 物种词条</span>
          <h2>物种档案与简介</h2>
          <p>
            编辑全部内置与自定义物种的资料卡：名称、分类、保护级别、栖息地与简介。修改会写入 site.speciesOverrides，按「保存词条」立即落盘，或稍后统一保存。
          </p>
        </div>
        <div className="studio-page-intro-actions">
          <button
            type="button"
            className="st-btn st-btn--outline"
            onClick={() => onNavigate('order', { orderTab: 'species' })}
          >
            <BookOpen size={15} aria-hidden="true" />
            排序与封面
          </button>
        </div>
      </header>

      <div className="species-layout">
        <aside className="st-card species-list-card" aria-label="物种列表">
          <header className="species-list-head">
            <div>
              <span className="st-card-kicker">CATALOGUE</span>
              <h3>
                物种词条
                <span className="st-count-pill">{view.species.length}</span>
              </h3>
            </div>
            <span className="species-list-meta">
              内置 {builtinVisibleCount} · 自定义 {customCount}
            </span>
          </header>
          <div className="st-search species-search">
            <Search size={15} aria-hidden="true" />
            <input
              type="search"
              value={ui.speciesQuery}
              onChange={(event) => onUi({ speciesQuery: event.target.value })}
              placeholder="搜索中文名、学名、科属…"
              aria-label="搜索物种词条"
            />
            {ui.speciesQuery ? (
              <button
                type="button"
                className="st-search-clear"
                aria-label="清空物种搜索"
                onClick={() => onUi({ speciesQuery: '' })}
              >
                <X size={13} aria-hidden="true" />
              </button>
            ) : null}
          </div>
          {deletedCount > 0 ? (
            <label className="st-check species-deleted-toggle">
              <input
                type="checkbox"
                checked={ui.showDeletedSpecies}
                onChange={(event) => {
                  const checked = event.target.checked;
                  onUi({
                    showDeletedSpecies: checked,
                    ...(!checked && selectedIsDeleted ? { selectedSpeciesId: null } : {}),
                  });
                }}
              />
              <span>显示已删除词条（{deletedCount}）</span>
            </label>
          ) : null}
          <div className="species-list-scroll">
            {listEmpty ? (
              <EmptyState
                compact
                icon={Search}
                title={query ? '没有匹配的物种' : '没有可见的物种词条'}
                text={
                  query
                    ? '换个关键词试试，或清空搜索。'
                    : deletedCount > 0
                      ? '可见词条已全部删除，可勾选上方「显示已删除词条」后恢复。'
                      : '还没有物种词条。'
                }
                action={
                  query ? (
                    <button
                      type="button"
                      className="st-btn st-btn--ghost st-btn--sm"
                      onClick={() => onUi({ speciesQuery: '' })}
                    >
                      清空搜索
                    </button>
                  ) : deletedCount > 0 && !ui.showDeletedSpecies ? (
                    <button
                      type="button"
                      className="st-btn st-btn--ghost st-btn--sm"
                      onClick={() => onUi({ showDeletedSpecies: true })}
                    >
                      显示已删除词条
                    </button>
                  ) : undefined
                }
              />
            ) : (
              <ul className="species-list">
                {filteredVisible.map((item) => {
                  const active = item.id === activeId;
                  const modifiedItem = isSpeciesModified(site, item.id);
                  const count =
                    view.speciesWithSightings.find((entry) => entry.id === item.id)?.sightings
                      .length ?? 0;
                  return (
                    <li key={item.id}>
                      <button
                        type="button"
                        className={`species-list-item${active ? ' is-active' : ''}`}
                        onClick={() => onUi({ selectedSpeciesId: item.id })}
                        aria-pressed={active}
                        data-species-id={item.id}
                      >
                        <span className="species-list-icon" aria-hidden="true">
                          {item.name.slice(0, 1)}
                        </span>
                        <span className="species-list-text">
                          <span className="species-list-name">
                            {item.name}
                            {modifiedItem ? (
                              <i
                                className="st-mod-dot"
                                title="此词条已修改"
                                aria-label="已修改"
                              />
                            ) : null}
                          </span>
                          <span className="species-list-latin">{item.latinName}</span>
                        </span>
                        <span className="species-list-side">
                          <span className="species-list-group">{item.group}</span>
                          <span className="species-list-count">
                            {count > 0 ? `收录 ${count}` : '待收集'}
                          </span>
                        </span>
                      </button>
                    </li>
                  );
                })}
                {ui.showDeletedSpecies && filteredDeleted.length > 0 ? (
                  <li className="species-list-divider" aria-hidden="true">
                    已删除词条 · {filteredDeleted.length}
                  </li>
                ) : null}
                {ui.showDeletedSpecies
                  ? filteredDeleted.map((item) => {
                      const active = item.id === activeId;
                      return (
                        <li key={item.id}>
                          <button
                            type="button"
                            className={`species-list-item species-list-item--deleted${active ? ' is-active' : ''}`}
                            onClick={() => onUi({ selectedSpeciesId: item.id })}
                            aria-pressed={active}
                            data-species-id={item.id}
                            data-deleted="true"
                          >
                            <span className="species-list-icon" aria-hidden="true">
                              {item.name.slice(0, 1)}
                            </span>
                            <span className="species-list-text">
                              <span className="species-list-name">{item.name}</span>
                              <span className="species-list-latin">{item.latinName}</span>
                            </span>
                            <span className="species-list-side">
                              <span className="species-list-group">{item.group}</span>
                              <span className="species-list-count species-list-count--deleted">
                                已删除
                              </span>
                            </span>
                          </button>
                        </li>
                      );
                    })
                  : null}
              </ul>
            )}
          </div>
          <footer className="species-list-foot">
            <span>
              已修改 <strong>{modifiedCount}</strong> 个词条
              {deletedCount > 0 ? (
                <>
                  {' '}
                  · 已删除 <strong className="is-danger">{deletedCount}</strong> 个
                </>
              ) : null}
            </span>
            <span className="species-list-foot-hint">点击左侧物种切换</span>
          </footer>
        </aside>

        <section className="st-card species-editor" aria-label="物种词条编辑">
          {species && activeId ? (
            <>
              <header className="species-editor-head">
                <div className="species-editor-title">
                  <span className="st-card-kicker">
                    {selectedIsDeleted
                      ? 'SPECIES ENTRY · 已删除的内置词条'
                      : `SPECIES ENTRY · ${String(orderIndex + 1).padStart(2, '0')} / ${view.species.length}`}
                  </span>
                  <h3>
                    {species.name}
                    <span className="species-editor-latin">{species.latinName}</span>
                  </h3>
                  <p className="species-editor-sub">
                    {species.englishName || '—'} · {species.group} · {species.order} / {species.family}
                  </p>
                  <div className="species-editor-badges">
                    {selectedIsDeleted ? (
                      <>
                        <Badge tone="danger" dot>
                          已删除
                        </Badge>
                        <Badge tone="neutral">内置物种</Badge>
                        <Badge tone="muted">不显示在公开图鉴、首页与统计中</Badge>
                      </>
                    ) : (
                      <>
                        {modified ? (
                          <Badge tone="accent" dot>
                            已修改
                          </Badge>
                        ) : (
                          <Badge tone="muted">默认内容</Badge>
                        )}
                        {isCustom ? (
                          <Badge tone="gold">自定义物种</Badge>
                        ) : (
                          <Badge tone="neutral">内置物种</Badge>
                        )}
                        <Badge tone="pine">
                          {sightings.length > 0 ? `已收录 ${sightings.length} 张` : '待收集'}
                        </Badge>
                        <Badge tone="neutral">图鉴排序 #{orderIndex + 1}</Badge>
                      </>
                    )}
                  </div>
                </div>
              </header>

              {selectedIsDeleted ? (
                <div className="species-editor-body">
                  <div className="species-deleted-panel" role="status">
                    <span className="species-deleted-icon" aria-hidden="true">
                      <Trash2 size={22} />
                    </span>
                    <div className="species-deleted-copy">
                      <span className="st-mini-label">DELETED SPECIES ENTRY</span>
                      <strong>词条「{species.name}」已从站点删除</strong>
                      <p>
                        它不会出现在公开图鉴、首页「最近收录」、搜索、地图与统计中；图鉴编号会由剩余可见物种重新排列。
                      </p>
                      <p>
                        {deletedSampleCount > 0
                          ? `删除时已将它名下的 ${deletedSampleCount} 张示例照片一并移入「已删除的示例」；词条恢复后，照片不会自动回来。`
                          : '删除时已一并处理它的照片：远端上传照片已彻底删除，内置示例原图仍随程序保留。'}
                      </p>
                      <p>
                        恢复词条后，它会回到图鉴的待收集列表（若仍有照片则自动成为已收录）；之前对词条的覆盖修改不会恢复。
                      </p>
                    </div>
                  </div>
                </div>
              ) : (
              <div className="species-editor-body">
                <div className="species-cover-panel">
                  <div className="species-cover-thumb">
                    {cover ? (
                      <img src={cover.image.small} alt={`${species.name} 当前封面`} loading="lazy" />
                    ) : (
                      <span className="species-cover-none" aria-hidden="true">
                        <ImageIcon size={22} />
                      </span>
                    )}
                  </div>
                  <div className="species-cover-info">
                    <span className="st-mini-label">封面与排序</span>
                    <strong>
                      {cover ? `No.${cover.catalogNo} · ${formatDate(cover.date)}` : '暂无封面照片'}
                    </strong>
                    <span className="species-cover-meta">
                      图鉴排序第 {orderIndex + 1} 位 / 共 {view.species.length} 个物种
                      {sightings.length > 0 ? ` · 收录 ${sightings.length} 张照片` : ' · 上传照片后会自动成为已收录物种'}
                    </span>
                    <div className="species-cover-controls">
                      <select
                        className="st-select st-select--sm"
                        value={coverValue}
                        onChange={(event) => handleCoverChange(event.target.value)}
                        disabled={sightings.length === 0}
                        aria-label="选择物种封面"
                      >
                        <option value="">默认封面（排序后的第一张）</option>
                        {sightings.map((record) => (
                          <option key={record.id} value={record.id}>
                            {photoOptionLabel(record)}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        className="st-btn st-btn--ghost st-btn--sm"
                        onClick={() => onNavigate('order', { orderTab: 'covers' })}
                      >
                        封面与排序管理
                        <ArrowRight size={13} aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </div>

                <div className="st-form-section">
                  <div className="st-form-section-head">
                    <span className="st-step-tag">01</span>
                    <div>
                      <h4>名称与分类</h4>
                      <p>展示在物种档案页、图鉴卡片与搜索中的基础信息。</p>
                    </div>
                  </div>
                  <div className="st-form-grid">
                    <Field label="中文名" htmlFor="species-name">
                      <input
                        id="species-name"
                        className="st-input"
                        value={species.name}
                        maxLength={40}
                        onChange={(event) => updateField('name', event.target.value)}
                      />
                    </Field>
                    <Field label="英文名" htmlFor="species-english">
                      <input
                        id="species-english"
                        className="st-input"
                        value={species.englishName}
                        maxLength={80}
                        onChange={(event) => updateField('englishName', event.target.value)}
                      />
                    </Field>
                    <Field label="学名（拉丁名）" htmlFor="species-latin">
                      <input
                        id="species-latin"
                        className="st-input"
                        value={species.latinName}
                        maxLength={80}
                        onChange={(event) => updateField('latinName', event.target.value)}
                      />
                    </Field>
                    <Field label="生态类群" htmlFor="species-group">
                      <select
                        id="species-group"
                        className="st-select"
                        value={species.group}
                        onChange={(event) => updateField('group', event.target.value as BirdGroup)}
                      >
                        {BIRD_GROUPS.map((group) => (
                          <option key={group} value={group}>
                            {group}
                          </option>
                        ))}
                      </select>
                    </Field>
                    <Field label="目" htmlFor="species-order">
                      <input
                        id="species-order"
                        className="st-input"
                        value={species.order}
                        maxLength={30}
                        onChange={(event) => updateField('order', event.target.value)}
                      />
                    </Field>
                    <Field label="科" htmlFor="species-family">
                      <input
                        id="species-family"
                        className="st-input"
                        value={species.family}
                        maxLength={30}
                        onChange={(event) => updateField('family', event.target.value)}
                      />
                    </Field>
                  </div>
                </div>

                <div className="st-form-section">
                  <div className="st-form-section-head">
                    <span className="st-step-tag">02</span>
                    <div>
                      <h4>居留、保护与体态</h4>
                      <p>用于档案信息栏与筛选标签；保护级别支持留空。</p>
                    </div>
                  </div>
                  <div className="st-form-grid">
                    <Field label="居留型" htmlFor="species-residency">
                      <input
                        id="species-residency"
                        className="st-input"
                        value={species.residency}
                        maxLength={30}
                        placeholder="例如：留鸟 / 候鸟"
                        onChange={(event) => updateField('residency', event.target.value)}
                      />
                    </Field>
                    <Field label="濒危等级（IUCN）" htmlFor="species-iucn">
                      <select
                        id="species-iucn"
                        className="st-select"
                        value={species.iucn}
                        onChange={(event) => updateField('iucn', event.target.value as IucnCode)}
                      >
                        {IUCN_CODES.map((code) => (
                          <option key={code} value={code}>
                            {code} · {IUCN_LABEL[code]}
                          </option>
                        ))}
                      </select>
                    </Field>
                    <Field label="保护级别" htmlFor="species-protection" optional>
                      <input
                        id="species-protection"
                        className="st-input"
                        value={species.protection ?? ''}
                        maxLength={30}
                        placeholder="例如：国家二级（留空表示无）"
                        onChange={(event) => updateField('protection', event.target.value)}
                      />
                    </Field>
                    <Field label="体长" htmlFor="species-length">
                      <input
                        id="species-length"
                        className="st-input"
                        value={species.length}
                        maxLength={40}
                        placeholder="例如：16–17 cm"
                        onChange={(event) => updateField('length', event.target.value)}
                      />
                    </Field>
                    <Field
                      label="中国特有"
                      htmlFor="species-endemic"
                      hint="勾选后会在图鉴卡片与物种档案中显示「中国特有」标记。"
                      className="st-form-grid-full"
                    >
                      <label className="st-check st-check--boxed">
                        <input
                          id="species-endemic"
                          type="checkbox"
                          checked={Boolean(species.endemic)}
                          onChange={(event) => updateField('endemic', event.target.checked)}
                        />
                        <span>
                          <strong>中国特有鸟种</strong>
                          <em>仅在中国境内繁殖或主要分布于中国</em>
                        </span>
                      </label>
                    </Field>
                  </div>
                </div>

                <div className="st-form-section">
                  <div className="st-form-section-head">
                    <span className="st-step-tag">03</span>
                    <div>
                      <h4>栖息地与简介</h4>
                      <p>简介会出现在图鉴卡片、物种档案页与分享卡片中。</p>
                    </div>
                  </div>
                  <div className="st-form-grid">
                    <Field label="栖息地" htmlFor="species-habitat" className="st-form-grid-full">
                      <input
                        id="species-habitat"
                        className="st-input"
                        value={species.habitat}
                        maxLength={140}
                        onChange={(event) => updateField('habitat', event.target.value)}
                      />
                    </Field>
                    <Field
                      label="物种简介"
                      htmlFor="species-description"
                      className="st-form-grid-full"
                      hint="建议 60–200 字，写下识别特征、习性，或一次相遇的印象。"
                    >
                      <textarea
                        id="species-description"
                        className="st-textarea"
                        rows={6}
                        value={species.description}
                        maxLength={2000}
                        onChange={(event) => updateField('description', event.target.value)}
                      />
                    </Field>
                  </div>
                </div>

                <div className="st-form-section st-form-section--last">
                  <div className="st-form-section-head">
                    <span className="st-step-tag">04</span>
                    <div>
                      <h4>词条状态</h4>
                      <p>
                        {isCustom
                          ? '自定义物种来自上传照片时新建的鸟种；恢复默认会回到创建时的内容。删除自定义词条会永久移除词条及其照片，无法恢复。'
                          : '恢复默认会删除该物种在 site.speciesOverrides 中的覆盖，回到随包内置的词条。删除内置词条会把它及其照片从站点移除，可在「已删除词条」中恢复（照片不自动恢复）。'}
                      </p>
                    </div>
                  </div>
                  <div className="species-state-row">
                    <div className="species-state-text">
                      {modified ? (
                        <>
                          <span className="st-mod-dot" aria-hidden="true" />
                          <span>
                            此词条已有自定义修改。保存后，图鉴、物种页与首页都会使用这里的文案。
                          </span>
                        </>
                      ) : (
                        <span>当前显示的是默认词条内容；直接修改上方字段即可开始创建覆盖。</span>
                      )}
                    </div>
                  </div>
                  <p className="species-delete-note">
                    <Trash2 size={12} aria-hidden="true" />
                    删除词条会立即保存到本地，可一键同步到网页。内置词条可恢复（照片不自动恢复）；自定义词条永久删除且不可恢复。
                  </p>
                </div>
              </div>
              )}

              {selectedIsDeleted ? (
                <footer className="species-editor-foot species-editor-foot--deleted">
                  <div className="species-foot-note">
                    <span className="st-deleted-dot" aria-hidden="true" />
                    已删除的内置词条可随时恢复；照片不会自动恢复
                  </div>
                  <div className="species-foot-actions">
                    <button
                      type="button"
                      className="st-btn st-btn--outline"
                      onClick={() => onNavigate('photos', { showHidden: true })}
                    >
                      <ImageIcon size={14} aria-hidden="true" />
                      去恢复照片
                    </button>
                    <button
                      type="button"
                      className="st-btn st-btn--primary"
                      onClick={() => void onRestoreSpecies(species)}
                      disabled={speciesBusy || saving}
                      title="把词条恢复到图鉴（照片不会自动恢复）"
                    >
                      {speciesBusy || saving ? (
                        <Spinner size={15} />
                      ) : (
                        <RotateCcw size={15} aria-hidden="true" />
                      )}
                      {speciesBusy || saving ? '正在恢复…' : '恢复词条'}
                    </button>
                  </div>
                </footer>
              ) : (
              <footer className="species-editor-foot">
                <div className="species-foot-note">
                  {speciesBusy ? (
                    <>
                      <Spinner size={12} />
                      正在处理词条与照片…
                    </>
                  ) : dirty ? (
                    <>
                      <span className="st-dirty-dot" aria-hidden="true" />
                      有未保存的修改
                    </>
                  ) : (
                    '所有更改已保存'
                  )}
                </div>
                <div className="species-foot-actions">
                  <button
                    type="button"
                    className="st-btn st-btn--danger-ghost species-delete-btn"
                    onClick={() => void onDeleteSpecies(species)}
                    disabled={saving || speciesBusy}
                    title={
                      isCustom
                        ? '永久删除自定义词条及其全部照片（不可恢复）'
                        : '删除内置词条（可恢复；照片不会自动恢复）'
                    }
                  >
                    {speciesBusy ? (
                      <Spinner size={14} />
                    ) : (
                      <Trash2 size={14} aria-hidden="true" />
                    )}
                    {speciesBusy ? '正在删除…' : '删除词条'}
                  </button>
                  <button
                    type="button"
                    className="st-btn st-btn--outline"
                    onClick={() => void handleReset()}
                    disabled={!modified || saving || speciesBusy}
                    title={modified ? '移除此词条的自定义修改，恢复默认内容' : '当前已是默认内容'}
                  >
                    <RotateCcw size={14} aria-hidden="true" />
                    恢复默认
                  </button>
                  <button
                    type="button"
                    className="st-btn st-btn--primary"
                    onClick={() => void handleSave()}
                    disabled={saving || speciesBusy || !dirty}
                    title={dirty ? '保存词条及当前所有未保存的更改到本地' : '当前没有未保存的修改'}
                  >
                    {saving ? <Spinner size={15} /> : <Save size={15} aria-hidden="true" />}
                    {saving ? '保存中…' : '保存词条'}
                  </button>
                </div>
              </footer>
              )}
            </>
          ) : (
            <EmptyState
              icon={BookOpen}
              title="从左侧选择一个物种"
              text="选中后即可编辑它的名称、分类、保护级别、栖息地与简介，也可以删除或恢复词条。"
            />
          )}
        </section>
      </div>
    </div>
  );
}
