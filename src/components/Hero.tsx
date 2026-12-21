import { ArrowUpRight, BookOpen, Image as ImageIcon, MapPin, Plus } from 'lucide-react';
import type { BirdSpecies } from '../data/species';
import { formatDateDot, formatTime } from '../lib/format';
import { cx } from '../lib/format';
import { getPhotoUrls, type HomeSettings, type SightingRecord } from '../lib/types';
import { Link } from '../lib/router';

interface HeroStats {
  species: number;
  catalogTotal: number;
  sightings: number;
  cities: number;
  groups: number;
}

interface HeroProps {
  heroRecord: SightingRecord;
  species: BirdSpecies;
  settings: HomeSettings;
  stats: HeroStats;
  isAdmin: boolean;
  onOpenSighting: (id: string) => void;
  onOpenHeroSettings?: () => void;
  onAdd?: () => void;
}

const DEFAULT_TITLE = ['循着羽迹，', '与飞鸟相遇。'];
const DEFAULT_SUBTITLE = 'Where feathers leave a trace.';
const DEFAULT_DESCRIPTION =
  '把清晨、风和快门声，夹进这本观鸟图鉴。\n这里收藏我遇见的鸟、停驻的地方，以及每一张照片背后的参数。';

export default function Hero({
  heroRecord,
  species,
  settings,
  stats,
  isAdmin,
  onOpenSighting,
  onOpenHeroSettings,
  onAdd,
}: HeroProps) {
  const urls = getPhotoUrls(heroRecord);
  const customTitle = settings.title.trim();
  const titleLines = customTitle
    ? customTitle
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean)
        .slice(0, 3)
    : DEFAULT_TITLE;
  const customDescription = settings.subtitle.trim();
  const description = customDescription || DEFAULT_DESCRIPTION;
  const descriptionLines = description.split(/\r?\n/);
  const subtitle = customTitle ? 'Species · Encounters · Field notes' : DEFAULT_SUBTITLE;
  const hasEndPunctuation = /[。！？.!?]$/.test(titleLines[titleLines.length - 1] || '');
  // Keep the hero caption to one line where possible: city + site.
  const placeText = `${heroRecord.location.city} · ${heroRecord.location.site}`;

  return (
    <section className="hero home-hero" aria-labelledby="hero-title">
      <div className="hero-contours" aria-hidden="true" />
      <div className="hero-sunwash" aria-hidden="true" />
      <div className="container hero-grid">
        <div className="hero-copy">
          <div className="hero-kicker">
            <span className="hero-kicker-line" aria-hidden="true" />
            <span>Field Atlas</span>
            <i aria-hidden="true" />
            <span>Vol. 01</span>
            <i aria-hidden="true" />
            <span>2025 — 2026</span>
          </div>

          <h1 id="hero-title" className={cx('hero-title', customTitle && 'hero-title--custom')}>
            {customTitle ? (
              titleLines.map((line, index) => (
                <span className="hero-title-line" key={`${line}-${index}`}>
                  {line}
                  {index === titleLines.length - 1 && !hasEndPunctuation && (
                    <span className="hero-title-dot">。</span>
                  )}
                </span>
              ))
            ) : (
              <>
                <span className="hero-title-line">循着羽迹，</span>
                <span className="hero-title-line">
                  与<span className="hero-title-accent">飞鸟</span>相遇<span className="hero-title-dot">。</span>
                </span>
              </>
            )}
          </h1>
          <p className="hero-title-en">{subtitle}</p>

          <p className="hero-lede">
            {descriptionLines.map((line, index) => (
              <span key={`${line}-${index}`}>
                {line}
                {index < descriptionLines.length - 1 && <br />}
              </span>
            ))}
          </p>

          <div className="hero-cta">
            <Link className="btn btn-dark btn-lg" to="/atlas">
              <BookOpen size={17} aria-hidden="true" />
              翻开飞羽图鉴
            </Link>
            <Link className="btn btn-quiet btn-lg" to="/map">
              <MapPin size={17} aria-hidden="true" />
              查看观测足迹
            </Link>
          </div>

          <dl className="hero-stats" aria-label="图鉴收集概览">
            <div>
              <dt>已收录</dt>
              <dd>
                <span className="stat-num">{String(stats.species).padStart(2, '0')}</span>
                <span className="stat-unit">/ {stats.catalogTotal} 种</span>
              </dd>
              <span className="stat-en">Species</span>
            </div>
            <div>
              <dt>影像记录</dt>
              <dd>
                <span className="stat-num">{String(stats.sightings).padStart(2, '0')}</span>
                <span className="stat-unit">张照片</span>
              </dd>
              <span className="stat-en">Photos</span>
            </div>
            <div>
              <dt>观测城市</dt>
              <dd>
                <span className="stat-num">{String(stats.cities).padStart(2, '0')}</span>
                <span className="stat-unit">座城市</span>
              </dd>
              <span className="stat-en">Cities</span>
            </div>
            <div>
              <dt>生态类群</dt>
              <dd>
                <span className="stat-num">{String(stats.groups).padStart(2, '0')}</span>
                <span className="stat-unit">大生态类群</span>
              </dd>
              <span className="stat-en">Groups</span>
            </div>
          </dl>
        </div>

        <div className="hero-visual">
          <div className="hero-frame">
            <div className="hero-stamp" aria-hidden="true">
              <svg viewBox="0 0 140 140">
                <defs>
                  <path
                    id="hero-stamp-path"
                    d="M 70,70 m -49,0 a 49,49 0 1,1 98,0 a 49,49 0 1,1 -98,0"
                  />
                </defs>
                <circle cx="70" cy="70" r="68" fill="none" stroke="currentColor" strokeWidth="1" />
                <circle cx="70" cy="70" r="39" fill="none" stroke="currentColor" strokeWidth="0.7" />
                <text className="hero-stamp-ring">
                  <textPath href="#hero-stamp-path" startOffset="0">
                    YUJI · FIELD ATLAS · SINCE 2025 · YUJI · FIELD ATLAS ·
                  </textPath>
                </text>
                <text x="70" y="77" textAnchor="middle" className="hero-stamp-cn">
                  羽迹
                </text>
              </svg>
            </div>

            <a
              className="hero-card"
              href={`/species/${species.id}?photo=${heroRecord.id}`}
              onClick={(event) => {
                event.preventDefault();
                onOpenSighting(heroRecord.id);
              }}
              aria-label={`查看首页展示照片：${species.name}，${heroRecord.location.site}`}
            >
              <div className="hero-photo" key={heroRecord.id}>
                <img
                  src={urls.full}
                  alt={`${species.name}：${heroRecord.location.site}`}
                  style={{ objectPosition: heroRecord.cropPosition ?? '50% 50%' }}
                  fetchPriority="high"
                />
                <span className="hero-shade" aria-hidden="true" />
              </div>
              <span className="hero-badge hero-badge--left">
                <i aria-hidden="true" />
                首页精选
              </span>
              <span className="hero-badge hero-badge--right">{heroRecord.catalogNo}</span>

              <div className="hero-card-caption">
                <span className="hero-caption-index">No. {heroRecord.catalogNo}</span>
                <p className="hero-caption-when">
                  {formatDateDot(heroRecord.date)}
                  <em>{formatTime(heroRecord.date)}</em>
                </p>
                <h2 className="hero-caption-place">{placeText}</h2>
                <p className="hero-caption-species">
                  {species.name}
                  <span>{species.englishName}</span>
                </p>
              </div>
              <span className="hero-card-arrow" aria-hidden="true">
                <ArrowUpRight size={22} />
              </span>
            </a>

            <div className="hero-note-card" aria-hidden="true">
              <div className="hero-note-head">
                <span>Latest frame</span>
                <span>
                  {formatDateDot(heroRecord.date)} · {formatTime(heroRecord.date)}
                </span>
              </div>
              <div className="hero-note-exif">
                <span>{heroRecord.exif.focalLength ?? '—'}</span>
                <i />
                <span>{heroRecord.exif.aperture ?? '—'}</span>
                <i />
                <span>{heroRecord.exif.shutter ?? '—'}</span>
                <i />
                <span>{heroRecord.exif.iso ? `ISO ${heroRecord.exif.iso}` : '—'}</span>
              </div>
              <div className="hero-note-gear">
                {heroRecord.exif.camera ?? '未知机身'} · {species.latinName}
              </div>
            </div>
          </div>

          {isAdmin && (
            <div className="hero-admin-tools">
              <button type="button" className="hero-admin-btn" onClick={onOpenHeroSettings}>
                <ImageIcon size={14} aria-hidden="true" />
                自定义首页展示大图
              </button>
              {onAdd && (
                <button type="button" className="hero-admin-btn" onClick={onAdd}>
                  <Plus size={14} aria-hidden="true" />
                  添加照片
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
