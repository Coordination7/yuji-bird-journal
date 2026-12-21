import { useMemo } from 'react';
import {
  Eye,
  EyeOff,
  Image as ImageIcon,
  Images,
  Pencil,
  Plus,
  Search,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import type { HomeSettings } from '../lib/types';
import type { SightingRecord } from '../lib/types';
import type { SiteConfig } from '../lib/siteConfig';
import type { StudioContent } from './studioApi';
import { formatDate, speciesLabel, type StudioView } from './studioData';
import { Badge, EmptyState, MoveButtons, Spinner } from './studioUi';
import type { OrderTab, StudioPage, StudioUiState } from './types';

export interface PhotosPageProps {
  view: StudioView;
  site: SiteConfig;
  home: HomeSettings;
  content: StudioContent;
  ui: StudioUiState;
  onUi: (patch: Partial<StudioUiState>) => void;
  onSiteChange: (next: SiteConfig) => void;
  onOpenModal: (options: { editing: SightingRecord | null; initialSpeciesId?: string }) => void;
  onDeleteRemote: (record: SightingRecord) => void;
  onHideSample: (record: SightingRecord) => void;
  onUnhideSample: (record: SightingRecord) => void;
  busyPhotoId: string | null;
  onNavigate: (page: StudioPage, options?: { orderTab?: OrderTab }) => void;
}

interface PhotoFilterState {
  query: string;
  species: string;
  source: StudioUiState['photoSource'];
}

function matchesQuery(view: StudioView, record: SightingRecord, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  const species = view.speciesById.get(record.speciesId);
  const haystack = [
    record.catalogNo,
    record.title,
    record.note,
    record.location.province,
    record.location.city,
    record.location.site,
    record.tags.join(' '),
    species?.name ?? '',
    species?.englishName ?? '',
    species?.latinName ?? '',
    species?.group ?? '',
  ]
    .join(' ')
    .toLowerCase();
  return haystack.includes(q);
}

function matchesPhotoFilters(
  view: StudioView,
  record: SightingRecord,
  filter: PhotoFilterState,
): boolean {
  if (filter.species !== 'all' && record.speciesId !== filter.species) return false;
  if (filter.source === 'sample' && !record.isSample) return false;
  if (filter.source === 'remote' && record.isSample) return false;
  return matchesQuery(view, record, filter.query);
}

export default function PhotosPage({
  view,
  site,
  ui,
  onUi,
  onSiteChange,
  onOpenModal,
  onDeleteRemote,
  onHideSample,
  onUnhideSample,
  busyPhotoId,
  onNavigate,
}: PhotosPageProps) {
  const filter = useMemo<PhotoFilterState>(
    () => ({ query: ui.photoQuery, species: ui.photoSpecies, source: ui.photoSource }),
    [ui.photoQuery, ui.photoSpecies, ui.photoSource],
  );

  const filtered = useMemo(
    () => view.records.filter((record) => matchesPhotoFilters(view, record, filter)),
    [view, filter],
  );
  const filteredHidden = useMemo(
    () => view.hiddenRecords.filter((record) => matchesPhotoFilters(view, record, filter)),
    [view, filter],
  );
  const hasFilters = Boolean(filter.query.trim()) || filter.species !== 'all' || filter.source !== 'all';
  const speciesOptions = useMemo(() => {
    const visible = new Set(view.records.map((record) => record.speciesId));
    const hidden = new Set(view.hiddenRecords.map((record) => record.speciesId));
    return view.species.filter(
      (item) =>
        visible.has(item.id) || hidden.has(item.id) || item.id === ui.photoSpecies,
    );
  }, [view, ui.photoSpecies]);

  const fullOrder = view.records.map((record) => record.id);
  const heroOrder = view.heroSlides.map((record) => record.id);
  const speciesCoverMap = new Map(
    view.speciesWithSightings.map((item) => [item.id, item.sightings[0]?.id ?? null]),
  );

  const clearFilters = () => onUi({ photoQuery: '', photoSpecies: 'all', photoSource: 'all' });

  const movePhoto = (record: SightingRecord, direction: -1 | 1) => {
    const index = filtered.findIndex((item) => item.id === record.id);
    const target = filtered[index + direction];
    if (!target) return;
    const next = [...fullOrder];
    const a = next.indexOf(record.id);
    const b = next.indexOf(target.id);
    if (a < 0 || b < 0) return;
    next[a] = target.id;
    next[b] = record.id;
    onSiteChange({ ...site, photoOrder: next });
  };

  const openAdd = () =>
    onOpenModal({
      editing: null,
      initialSpeciesId: ui.photoSpecies !== 'all' ? ui.photoSpecies : undefined,
    });

  const renderRow = (record: SightingRecord, index: number, hidden: boolean) => {
    const species = view.speciesById.get(record.speciesId);
    const name = speciesLabel(view, record.speciesId);
    const heroIndex = heroOrder.indexOf(record.id);
    const isCustomCover = site.speciesCovers[record.speciesId] === record.id;
    const customCoverValid =
      isCustomCover && speciesCoverMap.get(record.speciesId) === record.id;
    const busy = busyPhotoId === record.id;
    const isFirst = index === 0;
    const isLast = index === filtered.length - 1;
    return (
      <li
        key={record.id}
        className={`photo-row${hidden ? ' photo-row--hidden' : ''}`}
        data-photo-id={record.id}
      >
        <div className="photo-thumb-wrap">
          <img
            className="photo-thumb"
            src={record.image.small}
            alt={`${name} 照片 No.${record.catalogNo}`}
            loading="lazy"
          />
          <span className="photo-order-no">
            {hidden ? '隐藏' : String(index + 1).padStart(2, '0')}
          </span>
        </div>
        <div className="photo-body">
          <div className="photo-title-line">
            <strong className="photo-species">{name}</strong>
            <span className="photo-latin">{species?.latinName ?? ''}</span>
            <span className="photo-badges">
              {hidden ? (
                <Badge tone="muted">已隐藏</Badge>
              ) : record.id === view.heroRecord?.id ? (
                <Badge tone="accent" dot>
                  首页主图
                </Badge>
              ) : heroIndex >= 0 ? (
                <Badge tone="gold">轮播 #{heroIndex + 1}</Badge>
              ) : null}
              {customCoverValid ? <Badge tone="pine">自定义封面</Badge> : null}
              {record.isSample ? (
                <Badge tone="neutral">内置示例</Badge>
              ) : (
                <Badge tone="neutral">远端上传</Badge>
              )}
              {record.isSample && site.sampleOverrides[record.id] ? (
                <Badge tone="gold">已修改</Badge>
              ) : null}
            </span>
          </div>
          <div className="photo-meta">
            <span className="photo-no">No.{record.catalogNo}</span>
            <span className="photo-meta-sep" aria-hidden="true">
              ·
            </span>
            <span>{formatDate(record.date)}</span>
            <span className="photo-meta-sep" aria-hidden="true">
              ·
            </span>
            <span>
              {record.location.province}
              {record.location.city && record.location.city !== record.location.province
                ? ` · ${record.location.city}`
                : ''}{' '}
              · {record.location.site}
            </span>
          </div>
          <p className="photo-note">{record.note || '（这张照片还没有写备注）'}</p>
        </div>
        <div className="photo-actions">
          {hidden ? null : (
            <MoveButtons
              onUp={() => movePhoto(record, -1)}
              onDown={() => movePhoto(record, 1)}
              upDisabled={isFirst}
              downDisabled={isLast}
              label={`照片 No.${record.catalogNo}`}
            />
          )}
          <button
            type="button"
            className="st-btn st-btn--ghost st-btn--sm"
            onClick={() => onOpenModal({ editing: record })}
            disabled={busy}
          >
            <Pencil size={13} aria-hidden="true" />
            编辑
          </button>
          {record.isSample ? (
            hidden ? (
              <button
                type="button"
                className="st-btn st-btn--ghost st-btn--sm"
                onClick={() => onUnhideSample(record)}
              >
                <Eye size={14} aria-hidden="true" />
                取消隐藏
              </button>
            ) : (
              <button
                type="button"
                className="st-btn st-btn--ghost st-btn--sm"
                onClick={() => onHideSample(record)}
                title="内置示例不能真正删除，可以隐藏；之后可在「显示已隐藏」中恢复"
              >
                <EyeOff size={14} aria-hidden="true" />
                隐藏
              </button>
            )
          ) : hidden ? null : (
            <button
              type="button"
              className="st-btn st-btn--danger-ghost st-btn--sm"
              onClick={() => onDeleteRemote(record)}
              disabled={busy}
            >
              {busy ? (
                <Spinner size={13} />
              ) : (
                <Trash2 size={13} aria-hidden="true" />
              )}
              {busy ? '删除中…' : '删除'}
            </button>
          )}
        </div>
      </li>
    );
  };

  return (
    <div className="studio-page studio-page--photos">
      <header className="studio-page-intro">
        <div className="studio-page-intro-text">
          <span className="st-eyebrow">COLLECTION · 照片管理</span>
          <h2>照片与观测记录</h2>
          <p>
            内置示例与上传照片统一管理：筛选、编辑、隐藏与调整全局顺序。编辑内置示例会写入词条覆盖，不会改动随包附带的原图。
          </p>
        </div>
        <div className="studio-page-intro-actions">
          <button
            type="button"
            className="st-btn st-btn--outline"
            onClick={() => onNavigate('order', { orderTab: 'photos' })}
          >
            <Images size={15} aria-hidden="true" />
            图片与顺序
          </button>
          <button type="button" className="st-btn st-btn--accent" onClick={openAdd}>
            <Plus size={16} aria-hidden="true" />
            添加照片
          </button>
        </div>
      </header>

      <section className="st-card photo-toolbar" aria-label="照片筛选">
        <div className="photo-toolbar-row">
          <div className="st-search">
            <Search size={15} aria-hidden="true" />
            <input
              type="search"
              value={ui.photoQuery}
              onChange={(event) => onUi({ photoQuery: event.target.value })}
              placeholder="搜索鸟种、编号、地点、备注或标签…"
              aria-label="搜索照片"
            />
            {ui.photoQuery ? (
              <button
                type="button"
                className="st-search-clear"
                aria-label="清空搜索"
                onClick={() => onUi({ photoQuery: '' })}
              >
                <X size={13} aria-hidden="true" />
              </button>
            ) : null}
          </div>
          <select
            className="st-select photo-species-select"
            value={ui.photoSpecies}
            onChange={(event) => onUi({ photoSpecies: event.target.value })}
            aria-label="按鸟种筛选"
          >
            <option value="all">全部鸟种</option>
            {speciesOptions.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
          <div className="st-seg" role="group" aria-label="按来源筛选">
            {(
              [
                ['all', '全部来源'],
                ['sample', '内置示例'],
                ['remote', '远端上传'],
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                className={`st-seg-btn${ui.photoSource === value ? ' is-active' : ''}`}
                aria-pressed={ui.photoSource === value}
                onClick={() => onUi({ photoSource: value })}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
        <div className="photo-toolbar-row photo-toolbar-row--sub">
          <label className="st-check">
            <input
              type="checkbox"
              checked={ui.showHidden}
              onChange={(event) => onUi({ showHidden: event.target.checked })}
            />
            <span>显示已隐藏的示例（{view.hiddenRecords.length}）</span>
          </label>
          {hasFilters ? (
            <button type="button" className="st-btn st-btn--ghost st-btn--sm" onClick={clearFilters}>
              <X size={13} aria-hidden="true" />
              清除筛选
            </button>
          ) : null}
          <span className="photo-count">
            共 {view.records.length} 张可见照片 · 当前显示 {filtered.length} 张
            {view.hiddenRecords.length > 0 ? ` · 已隐藏 ${view.hiddenRecords.length} 张` : ''}
          </span>
        </div>
      </section>

      <section className="st-card photo-list-card">
        <header className="st-card-head">
          <div>
            <span className="st-card-kicker">PHOTOS · 列表</span>
            <h3>
              照片列表
              <span className="st-count-pill">{filtered.length}</span>
            </h3>
          </div>
          <p className="st-card-note">
            行内 ↑↓ 调整照片全局顺序（写回 site.photoOrder）；照片顺序会影响物种页、上一张/下一张与默认封面。
          </p>
        </header>

        {view.records.length === 0 ? (
          <EmptyState
            icon={ImageIcon}
            title="图鉴里还没有照片"
            text="添加第一张照片后，它会出现在照片列表、物种页与首页轮播候选中。"
            action={
              <button type="button" className="st-btn st-btn--accent" onClick={openAdd}>
                <Plus size={15} aria-hidden="true" />
                添加第一张照片
              </button>
            }
          />
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={Search}
            title="没有符合条件的照片"
            text="试试更换鸟种、来源，或清除搜索关键词。"
            action={
              <button type="button" className="st-btn st-btn--outline" onClick={clearFilters}>
                清除筛选
              </button>
            }
          />
        ) : (
          <ul className="photo-list">{filtered.map((record, index) => renderRow(record, index, false))}</ul>
        )}
      </section>

      {ui.showHidden && view.hiddenRecords.length > 0 ? (
        <section className="st-card photo-list-card photo-hidden-card">
          <header className="st-card-head">
            <div>
              <span className="st-card-kicker">HIDDEN SAMPLES</span>
              <h3>
                已隐藏的示例照片
                <span className="st-count-pill">{filteredHidden.length}</span>
              </h3>
            </div>
            <p className="st-card-note">
              隐藏只是从公开内容中移除，不会删除随包原图；取消隐藏后立即恢复，不会自动回到轮播。
            </p>
          </header>
          {filteredHidden.length === 0 ? (
            <EmptyState compact icon={EyeOff} title="当前筛选下没有已隐藏的照片" />
          ) : (
            <ul className="photo-list">
              {filteredHidden.map((record, index) => renderRow(record, index, true))}
            </ul>
          )}
        </section>
      ) : null}

      <p className="st-footnote">
        <Star size={13} aria-hidden="true" />
        提示：想在首页展示某张照片，请到「图片与顺序 → 首页轮播」把它加入轮播或设为主图。内置示例不能删除，只能隐藏。
      </p>
    </div>
  );
}
