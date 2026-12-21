import { Fragment, useMemo, useState } from 'react';
import { ArrowUpRight, Feather, Search, X } from 'lucide-react';
import { BIRD_GROUPS, IUCN_LABEL, type BirdGroup } from '../data/species';
import { cx } from '../lib/format';
import { Link } from '../lib/router';
import { getPhotoUrls, type SpeciesWithSightings } from '../lib/types';
import type { AtlasBlock, AtlasHeaderBlock } from '../lib/siteConfig';

type StatusFilter = 'all' | 'collected' | 'uncollected';
type GroupFilter = 'all' | BirdGroup;

interface AtlasPageProps {
  speciesList: SpeciesWithSightings[];
  collectedCount: number;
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

export default function AtlasPage({ speciesList, collectedCount, config }: AtlasPageProps) {
  const [status, setStatus] = useState<StatusFilter>('all');
  const [group, setGroup] = useState<GroupFilter>('all');
  const [query, setQuery] = useState('');

  const enabledBlocks = config.blocks.filter((block) => block.enabled);
  const headerBlock = enabledBlocks.find(
    (block): block is AtlasHeaderBlock => block.id === 'header',
  );

  const collected = speciesList.filter((bird) => bird.sightings.length > 0);
  const uncollected = speciesList.filter((bird) => bird.sightings.length === 0);
  const total = speciesList.length;
  const percent = total > 0 ? Math.round((collectedCount / total) * 100) : 0;

  const groupCounts = useMemo(() => {
    const counts = new Map<BirdGroup, number>();
    for (const name of BIRD_GROUPS) counts.set(name, 0);
    for (const bird of speciesList) counts.set(bird.group, (counts.get(bird.group) ?? 0) + 1);
    return counts;
  }, [speciesList]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return speciesList.filter((bird) => {
      const isCollected = bird.sightings.length > 0;
      if (status === 'collected' && !isCollected) return false;
      if (status === 'uncollected' && isCollected) return false;
      if (group !== 'all' && bird.group !== group) return false;
      if (!q) return true;
      return [bird.name, bird.englishName, bird.latinName, bird.group, bird.habitat, bird.description]
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [speciesList, status, group, query]);

  const resetFilters = () => {
    setStatus('all');
    setGroup('all');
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
                  <span className="eyebrow eyebrow--light">
                    <i>01</i>
                    The Avian Index · 飞羽图鉴
                  </span>
                  <h1 id="atlas-title" className="section-title">
                    <TitleLines text={block.title} />
                  </h1>
                </div>
                <div className="atlas-summary">
                  <div className="atlas-summary-num">
                    <strong>{String(collectedCount).padStart(2, '0')}</strong>
                    <span>/ {String(total).padStart(2, '0')} 种已收录</span>
                  </div>
                  <div
                    className="atlas-progress"
                    role="progressbar"
                    aria-valuemin={0}
                    aria-valuemax={total}
                    aria-valuenow={collectedCount}
                    aria-label="图鉴收集进度"
                  >
                    <span style={{ width: `${percent}%` }} />
                  </div>
                  <p>{block.description}</p>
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
                    aria-label="按收集状态筛选"
                  >
                    {statusChip('all', '全部', total)}
                    {statusChip('collected', '已收录', collected.length)}
                    {statusChip('uncollected', '待收集', uncollected.length)}
                  </div>
                  <div
                    className="filter-row filter-row--dark atlas-groups"
                    role="group"
                    aria-label="按生态类群筛选"
                  >
                    <button
                      type="button"
                      className={cx('filter-chip', 'filter-chip--dark', group === 'all' && 'is-active')}
                      aria-pressed={group === 'all'}
                      onClick={() => setGroup('all')}
                    >
                      <span>全部类群</span>
                    </button>
                    {BIRD_GROUPS.map((name) => (
                      <button
                        key={name}
                        type="button"
                        className={cx('filter-chip', 'filter-chip--dark', group === name && 'is-active')}
                        aria-pressed={group === name}
                        onClick={() => setGroup(name)}
                      >
                        <span>{name}</span>
                        <small>{groupCounts.get(name) ?? 0}</small>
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
              <div className="atlas-result-line" aria-live="polite">
                <span>
                  显示 {filtered.length} / {total} 种
                </span>
                <span>
                  已收录 {collected.length} 种 · 待收集 {uncollected.length} 种
                </span>
              </div>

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
                            ? `查看 ${bird.name} 的图鉴档案，已收录 ${bird.sightings.length} 张照片`
                            : `查看待收集鸟种 ${bird.name} 的档案`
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
                              <em>待收录</em>
                            </span>
                          )}
                          <span className="species-number">S—{String(number).padStart(2, '0')}</span>
                          <span className="species-group">{bird.group}</span>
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
                              <p className="species-desc">{bird.description}</p>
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
                              <p className="species-desc species-desc--uncollected">{bird.habitat}</p>
                              <div className="species-badges">
                                <span>{bird.residency}</span>
                                {bird.protection && (
                                  <span className="species-badge--protect">{bird.protection}</span>
                                )}
                                <span className="species-badge--count species-badge--pending">
                                  待收录 · 0 张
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
                  <p>换一个关键词，或者清除收集状态与生态类群筛选后再看看。</p>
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
