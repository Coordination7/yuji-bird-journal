import { useEffect, useState } from 'react';
import {
  ArrowUpRight,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Compass,
  ExternalLink,
  Heart,
  ImageDown,
  Link2,
  MapPin,
  Pencil,
  ShieldCheck,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import type { BirdSpecies } from '../data/species';
import {
  cx,
  formatCoords,
  formatDateDot,
  formatDateTimeCN,
  formatFileSize,
  formatMegapixels,
  formatTime,
} from '../lib/format';
import { resolveCityCenter } from '../lib/geo';
import { downloadShareCard } from '../lib/shareCard';
import type { PhotoUrls, SightingRecord, ToastKind } from '../lib/types';
import ModalShell from './ModalShell';

interface SightingDetailProps {
  record: SightingRecord;
  species: BirdSpecies;
  urls: PhotoUrls;
  favorite: boolean;
  index: number;
  total: number;
  onPrev: () => void;
  onNext: () => void;
  onClose: () => void;
  onToggleFavorite: (id: string) => void;
  onOpenSpecies: (id: string) => void;
  onShowOnMap: (record: SightingRecord) => void;
  onShareLink: (record: SightingRecord) => void;
  canEdit: boolean;
  isHomeHero?: boolean;
  onSetHomeHero?: (record: SightingRecord) => void;
  onEdit?: (record: SightingRecord) => void;
  onDelete?: (record: SightingRecord) => Promise<void>;
  notify: (message: string, kind?: ToastKind) => void;
}

export default function SightingDetail({
  record,
  species,
  urls,
  favorite,
  index,
  total,
  onPrev,
  onNext,
  onClose,
  onToggleFavorite,
  onOpenSpecies,
  onShowOnMap,
  onShareLink,
  canEdit,
  isHomeHero = false,
  onSetHomeHero,
  onEdit,
  onDelete,
  notify,
}: SightingDetailProps) {
  const [showAllExif, setShowAllExif] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [cardBusy, setCardBusy] = useState(false);
  const exif = record.exif;
  const locationTitle =
    record.location.province === record.location.city
      ? record.location.city
      : `${record.location.province} · ${record.location.city}`;
  const hasCoords =
    record.location.latitude != null &&
    record.location.longitude != null &&
    !Number.isNaN(record.location.latitude) &&
    !Number.isNaN(record.location.longitude);
  // Records synced without GPS can still be plotted at their city/province
  // centre (see groupSightingsByCity); offer the map link for those too.
  const approxCenter = hasCoords
    ? undefined
    : resolveCityCenter(record.location.province, record.location.city);
  const canShowOnMap = hasCoords || Boolean(approxCenter);

  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      const target = event.target as HTMLElement | null;
      if (target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return;
      if (event.key === 'ArrowLeft') onPrev();
      else onNext();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [onPrev, onNext]);

  const handleCard = async () => {
    if (cardBusy) return;
    setCardBusy(true);
    try {
      await downloadShareCard(record, species, urls.full);
      notify('分享卡片已生成，正在下载 PNG 图片', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : '分享卡片生成失败', 'error');
    } finally {
      setCardBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!onDelete) return;
    setDeleting(true);
    try {
      await onDelete(record);
    } catch (err) {
      notify(err instanceof Error ? err.message : '删除失败，请稍后再试', 'error');
      setDeleting(false);
      setConfirmDelete(false);
    }
  };

  const extraExif: Array<[string, string]> = [
    ['对焦模式', exif.focusMode ?? '—'],
    ['等效焦距', exif.focalLength35 ?? exif.focalLength ?? '—'],
    ['像素尺寸', exif.pixelWidth && exif.pixelHeight ? `${exif.pixelWidth} × ${exif.pixelHeight} px` : '—'],
    ['像素总量', formatMegapixels(exif.pixelWidth, exif.pixelHeight)],
    ['文件大小', formatFileSize(exif.fileSize)],
    ['拍摄时间', formatDateTimeCN(record.date)],
    ['后期软件', exif.software ?? '—'],
  ];

  return (
    <ModalShell onClose={onClose} labelledBy="detail-title" className="detail-modal">
      <button
        type="button"
        className="detail-close"
        onClick={onClose}
        aria-label="关闭照片详情"
        data-autofocus
      >
        <X size={20} />
      </button>

      <div className="detail-layout">
        <div className="detail-stage">
          <img src={urls.full} alt="" aria-hidden="true" className="detail-stage-bg" />
          <div className="detail-stage-scrim" aria-hidden="true" />
          <div className="detail-stage-top">
            <span>Yuji Field Notes</span>
            <i aria-hidden="true" />
            <span>No. {record.catalogNo}</span>
          </div>
          <div className="detail-photo-wrap">
            <img
              className="detail-photo"
              src={urls.full}
              alt={`${species.name} · ${formatDateDot(record.date)} · ${record.location.site}`}
              draggable={false}
            />
          </div>
          <div className="detail-stage-bottom">
            <div className="detail-counter">
              <strong>{String(index + 1).padStart(2, '0')}</strong>
              <span aria-hidden="true" />
              <small>{String(total).padStart(2, '0')}</small>
            </div>
            <div className="detail-arrows" role="group" aria-label="切换照片">
              <button
                type="button"
                onClick={onPrev}
                disabled={total <= 1}
                aria-label="上一张照片"
                title="上一篇（←）"
              >
                <ChevronLeft size={21} />
              </button>
              <button
                type="button"
                onClick={onNext}
                disabled={total <= 1}
                aria-label="下一张照片"
                title="下一篇（→）"
              >
                <ChevronRight size={21} />
              </button>
            </div>
          </div>
        </div>

        <div className="detail-content">
          <div className="detail-topbar">
            <span className="detail-kicker">Photo record · 图鉴影像</span>
            <div className="detail-top-actions">
              <span className={cx('pill', record.isSample ? 'pill--sample' : 'pill--own')}>
                {record.isSample ? '示例照片' : '图鉴照片'}
              </span>
              <button
                type="button"
                className={cx('detail-fav', favorite && 'is-active')}
                aria-pressed={favorite}
                aria-label={favorite ? '取消收藏这张照片' : '收藏这张照片'}
                onClick={() => onToggleFavorite(record.id)}
              >
                <Heart size={17} fill={favorite ? 'currentColor' : 'none'} aria-hidden="true" />
                <span>{favorite ? '已收藏' : '收藏'}</span>
              </button>
            </div>
          </div>

          <h2 id="detail-title" className="detail-title detail-title--photo">
            <span className="detail-title-when">
              {formatDateDot(record.date)}
              <em>{formatTime(record.date)}</em>
            </span>
            <span className="detail-title-where">
              {locationTitle} · {record.location.site}
            </span>
          </h2>

          <div className="detail-species">
            <span className="detail-species-cn">{species.name}</span>
            <span className="detail-species-en">{species.englishName}</span>
            <span className="detail-species-latin">{species.latinName}</span>
            <button
              type="button"
              className="detail-species-link"
              onClick={() => onOpenSpecies(species.id)}
            >
              图鉴档案
              <ArrowUpRight size={14} aria-hidden="true" />
            </button>
          </div>

          <div className="detail-badges">
            <span className="pill pill--group">{species.group}</span>
            {[species.order, species.family].some((v) => v && v !== '—') && (
              <span className="pill">
                {[species.order, species.family].filter((v) => v && v !== '—').join(' · ')}
              </span>
            )}
            <span className="pill">{species.residency}</span>
            {species.protection && <span className="pill pill--protect">{species.protection}</span>}
            {species.endemic && <span className="pill pill--endemic">中国特有</span>}
          </div>

          <section className="detail-remarks" aria-labelledby="detail-remarks-title">
            <div className="detail-remarks-head">
              <span>REMARKS</span>
              <h3 id="detail-remarks-title">备注</h3>
            </div>
            {record.note?.trim() ? (
              <p className="detail-note" id="detail-note">
                {record.note}
              </p>
            ) : (
              <p className="detail-note detail-note--empty" id="detail-note">
                这张照片没有填写备注。
              </p>
            )}
          </section>

          <section className="detail-exif" aria-label="EXIF 拍摄参数">
            <div className="detail-exif-head">
              <div>
                <span className="detail-exif-kicker">EXIF DATA</span>
                <h3>拍摄参数</h3>
              </div>
              <span className="detail-exif-stamp">相机写入</span>
            </div>

            <div className="detail-exif-hero">
              <div>
                <span>快门</span>
                <strong>{exif.shutter ?? '—'}</strong>
              </div>
              <div>
                <span>光圈</span>
                <strong>{exif.aperture ?? '—'}</strong>
              </div>
              <div>
                <span>ISO</span>
                <strong>{exif.iso ?? '—'}</strong>
              </div>
              <div>
                <span>焦距</span>
                <strong>{exif.focalLength ?? '—'}</strong>
              </div>
            </div>

            <dl className="detail-exif-list">
              <div>
                <dt>机身</dt>
                <dd>{exif.camera ?? '—'}</dd>
              </div>
              <div>
                <dt>镜头</dt>
                <dd>{exif.lens ?? '—'}</dd>
              </div>
              <div>
                <dt>曝光补偿</dt>
                <dd>{exif.exposureCompensation ?? '—'}</dd>
              </div>
              <div>
                <dt>拍摄模式</dt>
                <dd>{exif.exposureProgram ?? '—'}</dd>
              </div>
              <div>
                <dt>测光模式</dt>
                <dd>{exif.meteringMode ?? '—'}</dd>
              </div>
              <div>
                <dt>白平衡</dt>
                <dd>{exif.whiteBalance ?? '—'}</dd>
              </div>
              <div>
                <dt>色彩空间</dt>
                <dd>{exif.colorSpace ?? '—'}</dd>
              </div>
              <div>
                <dt>拍摄日期</dt>
                <dd>{formatDateTimeCN(record.date)}</dd>
              </div>
            </dl>

            {showAllExif && (
              <dl className="detail-exif-list detail-exif-list--more">
                {extraExif.map(([label, value]) => (
                  <div key={label}>
                    <dt>{label}</dt>
                    <dd>{value}</dd>
                  </div>
                ))}
              </dl>
            )}

            <button
              type="button"
              className="detail-exif-toggle"
              aria-expanded={showAllExif}
              onClick={() => setShowAllExif((v) => !v)}
            >
              <span>{showAllExif ? '收起完整参数' : '展开完整参数'}</span>
              <ChevronDown size={16} className={cx('exif-chevron', showAllExif && 'is-open')} />
            </button>
          </section>

          <section className="detail-location" aria-labelledby="detail-location-title">
            <div className="detail-section-head">
              <span>LOCATION</span>
              <h3 id="detail-location-title">拍摄地点</h3>
            </div>
            <div className="detail-location-card">
              <span className="detail-location-pin" aria-hidden="true">
                <MapPin size={19} />
              </span>
              <div className="detail-location-text">
                <strong>
                  {locationTitle}
                  <span>{record.location.site}</span>
                </strong>
                <p>
                  <Compass size={14} aria-hidden="true" />
                  {formatCoords(record.location.latitude, record.location.longitude, record.location.sensitive)}
                  {!hasCoords && approxCenter && (
                    <>
                      <i aria-hidden="true" />
                      <span>
                        地图按{approxCenter.precision === 'province' ? '省份' : '城市'}中心近似显示
                      </span>
                    </>
                  )}
                  {record.location.altitude != null && !Number.isNaN(record.location.altitude) && (
                    <>
                      <i aria-hidden="true" />
                      海拔 {record.location.altitude} m
                    </>
                  )}
                </p>
              </div>
              {canShowOnMap && (
                <button
                  type="button"
                  className="detail-map-link"
                  onClick={() => onShowOnMap(record)}
                >
                  地图中查看
                  <ArrowUpRight size={14} aria-hidden="true" />
                </button>
              )}
            </div>
            {record.location.sensitive && (
              <p className="detail-sensitive-note">
                <ShieldCheck size={15} aria-hidden="true" />
                为保护敏感鸟种，公开坐标已做模糊处理，仅保留大致区域。
              </p>
            )}
          </section>

          {record.tags.length > 0 && (
            <div className="detail-tags" aria-label="标签">
              {record.tags.map((tag) => (
                <span key={tag}>#{tag}</span>
              ))}
            </div>
          )}

          <div className="detail-actions">
            <button type="button" className="btn btn-dark" onClick={handleCard} disabled={cardBusy}>
              <ImageDown size={17} aria-hidden="true" />
              {cardBusy ? '正在生成卡片…' : '生成分享卡片'}
            </button>
            <button type="button" className="btn btn-outline" onClick={() => onShareLink(record)}>
              <Link2 size={16} aria-hidden="true" />
              复制照片链接
            </button>
            <a className="btn btn-outline" href={urls.full} target="_blank" rel="noreferrer">
              <ExternalLink size={16} aria-hidden="true" />
              查看原图
            </a>
          </div>

          {canEdit && !record.isSample && (
            <div className="detail-owner">
              <div className="detail-owner-bar">
                <span>这张照片已收进图鉴，可随时修改或删除。</span>
                <div>
                  {onSetHomeHero && (
                    <button
                      type="button"
                      className={cx('text-btn', isHomeHero && 'is-marked')}
                      onClick={() => onSetHomeHero(record)}
                      disabled={isHomeHero}
                    >
                      <Star size={15} fill={isHomeHero ? 'currentColor' : 'none'} aria-hidden="true" />
                      {isHomeHero ? '当前首页大图' : '设为首页大图'}
                    </button>
                  )}
                  <button type="button" className="text-btn" onClick={() => onEdit?.(record)}>
                    <Pencil size={15} aria-hidden="true" />
                    编辑
                  </button>
                  <button
                    type="button"
                    className="text-btn text-btn--danger"
                    onClick={() => setConfirmDelete(true)}
                  >
                    <Trash2 size={15} aria-hidden="true" />
                    删除
                  </button>
                </div>
              </div>
              {confirmDelete && (
                <div className="detail-delete-confirm" role="alert">
                  <p>确定删除这张照片吗？照片与参数会一并移除，且无法撤销。</p>
                  <div>
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      onClick={() => setConfirmDelete(false)}
                      disabled={deleting}
                    >
                      再想想
                    </button>
                    <button
                      type="button"
                      className="btn btn-danger btn-sm"
                      onClick={handleDelete}
                      disabled={deleting}
                    >
                      {deleting ? '正在删除…' : '确认删除'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          <p className="detail-footnote">
            {record.isSample
              ? '这是一条示例照片记录，用于展示照片、鸟种、地点与 EXIF 参数的呈现方式。'
              : '这张照片保存在网站服务器上，所有访客都能看到；只有站主可以修改或删除。'}
          </p>
        </div>
      </div>
    </ModalShell>
  );
}
