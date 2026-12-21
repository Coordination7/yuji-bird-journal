import {
  ArrowLeft,
  ArrowUpRight,
  Camera,
  CalendarDays,
  Feather,
  MapPin,
  Plus,
  Sparkles,
} from 'lucide-react';
import { IUCN_LABEL } from '../data/species';
import { cx, formatDateDot, formatTime, shortLocation } from '../lib/format';
import { Link } from '../lib/router';
import { getPhotoUrls, type SightingRecord, type SpeciesWithSightings } from '../lib/types';
import type { SpeciesBlock } from '../lib/siteConfig';

interface SpeciesPageProps {
  species: SpeciesWithSightings;
  number: number;
  config: { blocks: SpeciesBlock[] };
  isAdmin: boolean;
  onOpenSighting: (id: string) => void;
  onAddForSpecies: (speciesId: string) => void;
}

function PhotoTile({
  record,
  onOpen,
}: {
  record: SightingRecord;
  onOpen: (id: string) => void;
}) {
  const urls = getPhotoUrls(record);
  return (
    <article className="gallery-photo-card">
      <button
        type="button"
        className="gallery-photo-media"
        onClick={() => onOpen(record.id)}
        aria-label={`查看照片：${formatDateDot(record.date)}，${record.location.site}`}
      >
        <img
          src={urls.thumb}
          srcSet={urls.srcSet}
          sizes="(max-width: 700px) 92vw, (max-width: 1080px) 46vw, 31vw"
          alt={`${record.location.site}拍摄的鸟类照片`}
          style={{ objectPosition: record.cropPosition ?? '50% 50%' }}
          loading="lazy"
          decoding="async"
        />
        <span className="photo-index">No. {record.catalogNo}</span>
        <span className="photo-hover-hint">
          查看照片与参数
          <ArrowUpRight size={15} aria-hidden="true" />
        </span>
      </button>
      <div className="gallery-photo-info">
        <div className="gallery-photo-when">
          <span className="gallery-photo-date">
            <CalendarDays size={16} aria-hidden="true" />
            {formatDateDot(record.date)}
          </span>
          <span className="gallery-photo-time">{formatTime(record.date)}</span>
        </div>
        <div className="gallery-photo-place">
          <MapPin size={15} aria-hidden="true" />
          {shortLocation(record.location.province, record.location.city)} · {record.location.site}
        </div>
        <div className="photo-exif" aria-label="拍摄参数摘要">
          <span>{record.exif.focalLength ?? '—'}</span>
          <span>{record.exif.aperture ?? '—'}</span>
          <span>{record.exif.shutter ?? '—'}</span>
          <span>{record.exif.iso ? `ISO ${record.exif.iso}` : 'ISO —'}</span>
        </div>
      </div>
    </article>
  );
}

export default function SpeciesPage({
  species,
  number,
  config,
  isAdmin,
  onOpenSighting,
  onAddForSpecies,
}: SpeciesPageProps) {
  const enabledBlocks = config.blocks.filter((block) => block.enabled);
  const collected = species.sightings.length > 0;
  const latest = species.sightings[0];
  const latestUrls = latest ? getPhotoUrls(latest) : null;
  const taxonomy = [species.order, species.family].filter((value) => value && value !== '—').join(' · ');

  return (
    <div className="species-page subpage">
      <div className="container">
        <nav className="breadcrumbs" aria-label="面包屑导航">
          <Link to="/atlas">
            <ArrowLeft size={14} aria-hidden="true" />
            飞羽图鉴
          </Link>
          <i aria-hidden="true" />
          <span>S—{String(number).padStart(2, '0')}</span>
          <i aria-hidden="true" />
          <span aria-current="page">{species.name}</span>
        </nav>

        {enabledBlocks.map((block) => {
          if (block.id === 'profile') {
            return (
              <div key="profile" className="species-profile">
                <div className="species-profile-visual">
                  {collected && latest && latestUrls?.thumb ? (
                    <button
                      type="button"
                      className="species-profile-photo"
                      onClick={() => onOpenSighting(latest.id)}
                      aria-label={`查看 ${species.name} 的最近一张照片`}
                    >
                      <img
                        src={latestUrls.full}
                        alt={`${species.name}，${species.englishName}`}
                        style={{ objectPosition: latest.cropPosition ?? '50% 50%' }}
                      />
                      <span className="species-profile-scrim" aria-hidden="true" />
                      <span className="species-profile-badge">
                        <Sparkles size={14} aria-hidden="true" />
                        最近一次记录
                      </span>
                      <span className="species-profile-caption">
                        <span>
                          {formatDateDot(latest.date)} {formatTime(latest.date)} · {shortLocation(latest.location.province, latest.location.city)}
                        </span>
                        <strong>{latest.location.site}</strong>
                      </span>
                      <span className="species-profile-open" aria-hidden="true">
                        <ArrowUpRight size={20} />
                      </span>
                    </button>
                  ) : (
                    <div className="species-profile-empty">
                      <Feather size={58} strokeWidth={1} aria-hidden="true" />
                      <strong>这一页还留着空白</strong>
                      <span>等待第一次在野外与它相遇</span>
                    </div>
                  )}
                </div>

                <div className="species-profile-info">
                  <span className="eyebrow species-profile-eyebrow">
                    <i>S—{String(number).padStart(2, '0')}</i>
                    Avian Index · 图鉴档案
                  </span>
                  <h1 className="species-profile-name">{species.name}</h1>
                  <p className="species-profile-latin">
                    <em>{species.englishName}</em>
                    <i aria-hidden="true" />
                    <span>{species.latinName}</span>
                  </p>

                  <div className="detail-badges species-profile-badges">
                    <span className="pill pill--group">{species.group}</span>
                    {taxonomy && <span className="pill">{taxonomy}</span>}
                    <span className="pill">{species.residency}</span>
                    {species.protection && <span className="pill pill--protect">{species.protection}</span>}
                    {species.endemic && <span className="pill pill--endemic">中国特有</span>}
                    <span className={cx('pill species-profile-iucn', `iucn-${species.iucn}`)}>
                      {IUCN_LABEL[species.iucn]} · {species.iucn}
                    </span>
                  </div>

                  <p className="species-profile-desc">{species.description}</p>

                  <dl className="species-profile-facts">
                    <div>
                      <dt>体长</dt>
                      <dd>{species.length || '—'}</dd>
                    </div>
                    <div>
                      <dt>居留型</dt>
                      <dd>{species.residency || '—'}</dd>
                    </div>
                    <div>
                      <dt>保护级别</dt>
                      <dd>{species.protection ?? '未列入国家重点保护名录'}</dd>
                    </div>
                    <div className="species-profile-facts-wide">
                      <dt>栖息地</dt>
                      <dd>{species.habitat || '—'}</dd>
                    </div>
                  </dl>

                  <div className="species-profile-actions">
                    <span className={cx('species-collected-badge', !collected && 'is-empty')}>
                      <Camera size={16} aria-hidden="true" />
                      {collected
                        ? `已收录 ${species.sightings.length} 张照片 · ${species.sightings.length} 次相遇`
                        : '尚未收录 · 等待第一张照片'}
                    </span>
                    {isAdmin && (
                      <button
                        type="button"
                        className="btn btn-dark"
                        onClick={() => onAddForSpecies(species.id)}
                      >
                        <Plus size={16} aria-hidden="true" />
                        为它添加照片
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          }

          return (
            <section
              key="gallery"
              className="species-gallery"
              aria-labelledby="species-gallery-title"
            >
              <div className="species-gallery-head">
                <div>
                  <span className="eyebrow">
                    <i>02</i>
                    Field Records · 影像记录
                  </span>
                  <h2 id="species-gallery-title" className="section-title">
                    {species.name}
                    <span className="title-dot">.</span>
                  </h2>
                </div>
                <p className="section-desc">
                  {collected
                    ? '这里只按鸟种归纳照片。点开任意一张，可以查看拍摄时间、地点、完整 EXIF 与拍摄备注。'
                    : '上传照片时选择这个鸟种，它会自动出现在这里并计入图鉴收集进度。'}
                </p>
              </div>

              {collected ? (
                <div className="gallery-photo-grid">
                  {species.sightings.map((record) => (
                    <PhotoTile key={record.id} record={record} onOpen={onOpenSighting} />
                  ))}
                </div>
              ) : (
                <div className="species-gallery-empty">
                  <Feather size={32} strokeWidth={1.3} aria-hidden="true" />
                  <div>
                    <strong>这个物种还没有影像记录</strong>
                    <p>
                      {isAdmin
                        ? '点击「为它添加照片」，上传第一张照片即可点亮这张图鉴卡。'
                        : '它还在等待站主在野外遇见并记录。'}
                    </p>
                  </div>
                  {isAdmin && (
                    <button
                      type="button"
                      className="btn btn-dark"
                      onClick={() => onAddForSpecies(species.id)}
                    >
                      <Plus size={16} aria-hidden="true" />
                      添加第一张照片
                    </button>
                  )}
                </div>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
}
