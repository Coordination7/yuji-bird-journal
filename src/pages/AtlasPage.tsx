import { Fragment, useMemo, useState } from 'react';
import { ArrowUpRight, Feather, Search, X } from 'lucide-react';
import { IUCN_LABEL } from '../data/species';
import { cx } from '../lib/format';
import { Link } from '../lib/router';
import { getPhotoUrls, type SpeciesWithSightings } from '../lib/types';
import type { AtlasBlock, AtlasHeaderBlock } from '../lib/siteConfig';

type StatusFilter = 'all' | 'collected' | 'uncollected';
type OrderFilter = 'all' | string;

const UNCLASSIFIED_ORDER = '未分类';

function orderKey(bird: { order?: string | null }): string {
  const value = bird.order?.trim();
  return value && value !== '—' ? value : UNCLASSIFIED_ORDER;
}

function orderBadge(bird: { order?: string | null; family?: string | null }): string {
  const order = bird.order?.trim();
  if (order && order !== '—') return order;
  const family = bird.family?.trim();
  if (family && family !== '—') return family;
  return '—';
}

interface AtlasPageProps {
  speciesList: SpeciesWithSightings[];
  collectedCount: number;
  cities: number;
  config: { blocks: AtlasBlock[] };
}

/** Heading lines: `\n` splits lines; the final line carries the brand red dot. */
function TitleLines({ text }: { text: string }) {
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  if (lines.length === 0) return null;
  const lastIndex = lines.length - 1;
  const lastLine = lines[lastIndex].replace(/[.。]+$/, '');
  return (
    <>
      {lines.map((line, index) => (
        <Fragment key={`${index}-${line}`}>
          {index > 0 && <br />}
          {index === lastIndex ? lastLine : line}
          {index === lastIndex && <span className="title-dot">.</span>}
        </Fragment>
      ))}
    </>
  );
}

export default function AtlasPage({ speciesList, collectedCount, cities, config }: AtlasPageProps) {
  const [status, setStatus] = useState<StatusFilter>('all');
  const [orderFilter, setOrderFilter] = useState<OrderFilter>('all');
  const [query, setQuery] = useState('');

  const enabledBlocks = config.blocks.filter((block) => block.enabled);
  const headerBlock = enabledBlocks.find(
    (block): block is AtlasHeaderBlock => block.id === 'header',
  );

  const collected = speciesList.filter((bird) => bird.sightings.length > 0);
  const uncollected = speciesList.filter((bird) => bird.sightings.length === 0);
  const total = speciesList.length;

  // 目筛选：按物种数降序，数量相同按名称排序；缺失/— 归入「未分类」。
  const orderCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const bird of speciesList) {
      const key = orderKey(bird);
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    return Array.from(counts.entries()).sort(
      (a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'zh-CN'),
    );
  }, [speciesList]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return speciesList.filter((bird) => {
      const isCollected = bird.sightings.length > 0;
      if (status === 'collected' && !isCollected) return false;
      if (status === 'uncollected' && isCollected) return false;
      if (orderFilter !== 'all' && orderKey(bird) !== orderFilter) return false;
      if (!q) return true;
      return [bird.name, bird.englishName, bird.latinName, bird.order, bird.family, bird.habitat, bird.description]
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [speciesList, status, orderFilter, query]);

  const resetFilters = () => {
    setStatus('all');
    setOrderFilter('all');
    setQuery('');
  };

  const statusChip = (key: StatusFilter, label: string, count: number) => (
    <button
      key={key}
      type="button"
      className={cx('filter-chip', 'filter-chip--dark', status === key && 'is-active')}
      aria-pressed={status === key}
      onClick={() => setStatus(key)}
    >
      <span>{label}</span>
      <small>{count}</small>
    </button>
  );

  return (
    <section
      className="species-section atlas-page"
      aria-labelledby={headerBlock ? 'atlas-title' : undefined}
      aria-label={headerBlock ? undefined : '飞羽图鉴'}
    >
      <div className="species-texture" aria-hidden="true">
        AVES
      </div>
      <div className="container">
        {enabledBlocks.map((block) => {
          if (block.id === 'header') {
            return (
              <div
                key="header"
                className="section-heading section-heading--dark atlas-heading atlas-hero"
              >
                <div>
                  <h1 id="atlas-title" className="section-title">
                    <TitleLines text={block.title} />
                  </h1>
                </div>
                <div className="atlas-summary">
                  <div className="atlas-summary-num">
                    <strong>{collectedCount}</strong>
                    <span>已记录物种</span>
                  </div>
                  <span className="atlas-summary-cities">走过 {cities} 座城市</span>
                  {block.description.trim() !== '' && <p>{block.description}</p>}
                </div>
              </div>
            );
          }

          if (block.id === 'controls') {
            return (
              <div key="controls" className="atlas-controls">
                <div className="atlas-filters">
                  <div
                    className="filter-row filter-row--dark atlas-status"
                    role="group"
                    aria-label="按记录状态筛选"
                  >
                    {statusChip('all', '全部', total)}
                    {statusChip('collected', '已记录', collected.length)}
                    {statusChip('uncollected', '未记录', uncollected.length)}
                  </div>
                  <div
                    className="filter-row filter-row--dark atlas-groups"
                    role="group"
                    aria-label="按目筛选"
                  >
                    <button
                      type="button"
                      className={cx('filter-chip', 'filter-chip--dark', orderFilter === 'all' && 'is-active')}
                      aria-pressed={orderFilter === 'all'}
                      onClick={() => setOrderFilter('all')}
                    >
                      <span>全部目</span>
                    </button>
                    {orderCounts.map(([name, count]) => (
                      <button
                        key={name}
                        type="button"
                        className={cx('filter-chip', 'filter-chip--dark', orderFilter === name && 'is-active')}
                        aria-pressed={orderFilter === name}
                        onClick={() => setOrderFilter(name)}
                      >
                        <span>{name}</span>
                        <small>{count}</small>
                      </button>
                    ))}
                  </div>
                </div>
                <div className="atlas-search">
                  <Search size={16} aria-hidden="true" />
                  <input
                    type="search"
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    placeholder="搜索中文名、英文名或学名…"
                    aria-label="搜索飞羽图鉴"
                  />
                  {query && (
                    <button
                      type="button"
                      className="atlas-search-clear"
                      aria-label="清空搜索"
                      onClick={() => setQuery('')}
                    >
                      <X size={14} />
                    </button>
                  )}
                </div>
              </div>
            );
          }

          return (
            <Fragment key="grid">
              {filtered.length > 0 ? (
                <div className="species-grid atlas-grid">
                  {filtered.map((bird) => {
                    const number = speciesList.findIndex((item) => item.id === bird.id) + 1;
                    const isCollected = bird.sightings.length > 0;
                    const latest = bird.sightings[0];
                    const urls = latest
                      ? getPhotoUrls(latest)
                      : { full: '', thumb: '', srcSet: undefined };
                    return (
                      <Link
                        key={bird.id}
                        to={`/species/${bird.id}`}
                        className={cx('species-card', !isCollected && 'is-uncollected')}
                        aria-label={
                          isCollected
                            ? `查看 ${bird.name} 的图鉴条目，已记录 ${bird.sightings.length} 张照片`
                            : `查看未记录鸟种 ${bird.name} 的条目`
                        }
                      >
                        <div className="species-cover">
                          {isCollected && urls.thumb ? (
                            <img
                              src={urls.thumb}
                              srcSet={urls.srcSet}
                              sizes="(max-width: 640px) 92vw, (max-width: 1080px) 44vw, 22vw"
                              alt={`${bird.name}，${bird.englishName}`}
                              style={{ objectPosition: latest?.cropPosition ?? '50% 50%' }}
                              loading="lazy"
                              decoding="async"
                            />
                          ) : (
                            <span className="species-placeholder" aria-hidden="true">
                              <Feather size={34} strokeWidth={1.2} />
                              <em>未记录</em>
                            </span>
                          )}
                          <span className="species-number">S—{String(number).padStart(2, '0')}</span>
                          <span className="species-group">{orderBadge(bird)}</span>
                        </div>
                        <div className="species-info">
                          <div className="species-name-row">
                            <h3>{bird.name}</h3>
                            <span className="species-arrow" aria-hidden="true">
                              <ArrowUpRight size={19} />
                            </span>
                          </div>
                          <p className="species-names-en">
                            <span>{bird.englishName}</span>
                            <em>{bird.latinName}</em>
                          </p>
                          {isCollected ? (
                            <>
                              <div className="species-badges">
                                <span>{bird.residency}</span>
                                {bird.protection && (
                                  <span className="species-badge--protect">{bird.protection}</span>
                                )}
                                <span className={`species-badge--iucn iucn-${bird.iucn}`}>
                                  {IUCN_LABEL[bird.iucn]} {bird.iucn}
                                </span>
                                <span className="species-badge--count">
                                  {bird.sightings.length} 张照片
                                </span>
                              </div>
                            </>
                          ) : (
                            <>
                              <div className="species-badges">
                                <span>{bird.residency}</span>
                                {bird.protection && (
                                  <span className="species-badge--protect">{bird.protection}</span>
                                )}
                                <span className="species-badge--count species-badge--pending">
                                  暂无照片
                                </span>
                              </div>
                            </>
                          )}
                        </div>
                      </Link>
                    );
                  })}
                </div>
              ) : (
                <div className="empty-state empty-state--dark">
                  <div className="empty-state-icon">
                    <Search size={28} />
                  </div>
                  <h3>没有找到符合条件的鸟种</h3>
                  <p>换一个关键词，或清除筛选后再试试。</p>
                  <button type="button" className="btn btn-light" onClick={resetFilters}>
                    清除全部筛选
                  </button>
                </div>
              )}
            </Fragment>
          );
        })}
      </div>
    </section>
  );
}
