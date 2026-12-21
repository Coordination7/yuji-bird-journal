import { useEffect, useMemo, useRef, useState, type DragEvent, type FormEvent } from 'react';
import {
  AlertCircle,
  CalendarDays,
  Camera,
  Check,
  ChevronDown,
  Crosshair,
  ImagePlus,
  Info,
  LoaderCircle,
  MapPin,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import { BIRD_GROUPS, type BirdGroup, type BirdSpecies, type IucnCode } from '../data/species';
import { readPhotoExif } from '../lib/exif';
import {
  cleanTags,
  combineDateTime,
  cx,
  formatInputDate,
  formatInputTime,
  isValidLatLng,
} from '../lib/format';
import { processImageFile } from '../lib/image';
import type { PendingPhoto, PhotoMeta, SightingDraft, SightingRecord } from '../lib/types';
import ModalShell from './ModalShell';

interface RecordModalProps {
  editing: SightingRecord | null;
  initialSpeciesId?: string;
  allSpecies: BirdSpecies[];
  existingPhotoUrl?: string;
  nextCatalogNo: string;
  onClose: () => void;
  onSubmit: (draft: SightingDraft, editing: SightingRecord | null) => Promise<SightingRecord>;
  onSaved: (record: SightingRecord) => void;
}

const PROVINCES = [
  '北京', '天津', '河北', '山西', '内蒙古', '辽宁', '吉林', '黑龙江', '上海', '江苏', '浙江',
  '安徽', '福建', '江西', '山东', '河南', '湖北', '湖南', '广东', '广西', '海南', '重庆',
  '四川', '贵州', '云南', '西藏', '陕西', '甘肃', '青海', '宁夏', '新疆', '台湾', '香港', '澳门',
];

const RESIDENCY_OPTIONS = ['留鸟', '夏候鸟', '冬候鸟', '候鸟', '旅鸟', '留鸟 / 候鸟', '候鸟 / 留鸟'];

const CORE_EXIF_KEYS: Array<keyof PhotoMeta> = [
  'camera', 'lens', 'focalLength', 'focalLength35', 'aperture', 'shutter', 'iso',
  'exposureCompensation', 'exposureProgram', 'meteringMode', 'whiteBalance',
  'colorSpace', 'focusMode', 'software',
];

function localNow(): { date: string; time: string } {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return {
    date: `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`,
    time: `${pad(now.getHours())}:${pad(now.getMinutes())}`,
  };
}

function summarizeMeta(meta: PhotoMeta): string[] {
  const result: string[] = [];
  if (meta.camera) result.push(meta.camera);
  if (meta.lens) result.push(meta.lens);
  const exposure = [
    meta.shutter,
    meta.aperture,
    meta.iso ? `ISO ${meta.iso}` : undefined,
    meta.focalLength,
  ]
    .filter(Boolean)
    .join(' · ');
  if (exposure) result.push(exposure);
  return result;
}

function normalizeMeta(meta: PhotoMeta): PhotoMeta {
  const out: PhotoMeta = {};
  const strings: Array<keyof PhotoMeta> = [
    'camera', 'lens', 'focalLength', 'focalLength35', 'aperture', 'shutter',
    'exposureCompensation', 'exposureProgram', 'meteringMode', 'whiteBalance',
    'colorSpace', 'focusMode', 'software',
  ];
  for (const key of strings) {
    const value = meta[key];
    if (typeof value === 'string' && value.trim()) {
      (out[key] as string) = value.trim();
    }
  }
  if (typeof meta.iso === 'number' && Number.isFinite(meta.iso) && meta.iso > 0) out.iso = meta.iso;
  if (meta.pixelWidth) out.pixelWidth = meta.pixelWidth;
  if (meta.pixelHeight) out.pixelHeight = meta.pixelHeight;
  if (meta.fileSize) out.fileSize = meta.fileSize;
  return out;
}

export default function RecordModal({
  editing,
  initialSpeciesId,
  allSpecies,
  existingPhotoUrl,
  nextCatalogNo,
  onClose,
  onSubmit,
  onSaved,
}: RecordModalProps) {
  const initialBird = allSpecies.find((s) => s.id === (editing?.speciesId ?? initialSpeciesId));
  const now = useMemo(localNow, []);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const speciesBoxRef = useRef<HTMLDivElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const uploadSeq = useRef(0);

  const [photo, setPhoto] = useState<PendingPhoto | null>(null);
  const currentPreviewRef = useRef<string | null>(null);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [photoError, setPhotoError] = useState('');
  const [dragActive, setDragActive] = useState(false);
  const [photoInputKey, setPhotoInputKey] = useState(0);

  const [exif, setExif] = useState<PhotoMeta>(() => (editing ? { ...editing.exif } : {}));
  const [exifStatus, setExifStatus] = useState<'idle' | 'found' | 'none'>(() =>
    editing && Object.keys(editing.exif).length > 0 ? 'found' : 'idle',
  );
  const [exifSummary, setExifSummary] = useState<string[]>(() =>
    editing ? summarizeMeta(editing.exif) : [],
  );
  const [exifExpanded, setExifExpanded] = useState(false);

  const [speciesId, setSpeciesId] = useState(initialBird?.id ?? '');
  const [speciesQuery, setSpeciesQuery] = useState(initialBird?.name ?? '');
  const [speciesOpen, setSpeciesOpen] = useState(false);
  const [customMode, setCustomMode] = useState(false);
  const [storyOpen, setStoryOpen] = useState(Boolean(editing && (editing.title || editing.note)));
  const [custom, setCustom] = useState({
    name: '',
    englishName: '',
    latinName: '',
    group: '鸣禽' as BirdGroup,
    residency: '留鸟',
    protection: '',
    iucn: 'LC' as IucnCode,
    length: '',
    habitat: '',
    description: '',
  });

  const [title, setTitle] = useState(editing?.title ?? '');
  const [note, setNote] = useState(editing?.note ?? '');
  const [dateDate, setDateDate] = useState(editing ? formatInputDate(editing.date) : now.date);
  const [dateTime, setDateTime] = useState(editing ? formatInputTime(editing.date) : now.time);

  const [province, setProvince] = useState(editing?.location.province ?? '');
  const [city, setCity] = useState(editing?.location.city ?? '');
  const [site, setSite] = useState(editing?.location.site ?? '');
  const [latitude, setLatitude] = useState(
    editing?.location.latitude != null ? String(editing.location.latitude) : '',
  );
  const [longitude, setLongitude] = useState(
    editing?.location.longitude != null ? String(editing.location.longitude) : '',
  );
  const [altitude, setAltitude] = useState(
    editing?.location.altitude != null ? String(editing.location.altitude) : '',
  );
  const [gpsFromExif, setGpsFromExif] = useState(false);
  const [sensitive, setSensitive] = useState(editing?.location.sensitive ?? false);
  const [tagsInput, setTagsInput] = useState(editing?.tags.join('、') ?? '');

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saveError, setSaveError] = useState('');
  const [saving, setSaving] = useState(false);

  const previewUrl = photo?.previewUrl ?? (editing ? existingPhotoUrl ?? '' : '');
  const hasPhoto = Boolean(photo || editing);
  const previewWidth = photo?.width ?? editing?.image.width;
  const previewHeight = photo?.height ?? editing?.image.height;
  const previewPortrait = Boolean(previewWidth && previewHeight && previewHeight > previewWidth);
  const selectedSpecies = allSpecies.find((bird) => bird.id === speciesId);
  const hasCoreExif = CORE_EXIF_KEYS.some((key) => {
    const value = exif[key];
    return value !== undefined && value !== null && value !== '';
  });

  const filteredSpecies = useMemo(() => {
    const q = speciesQuery.trim().toLowerCase();
    if (!q) return allSpecies.slice(0, 8);
    return allSpecies
      .filter((bird) =>
        [bird.name, bird.englishName, bird.latinName, bird.group]
          .join(' ')
          .toLowerCase()
          .includes(q),
      )
      .slice(0, 12);
  }, [allSpecies, speciesQuery]);

  useEffect(() => {
    currentPreviewRef.current = photo?.previewUrl ?? null;
  }, [photo]);

  useEffect(() => {
    return () => {
      if (currentPreviewRef.current) URL.revokeObjectURL(currentPreviewRef.current);
    };
  }, []);

  useEffect(() => {
    if (!speciesOpen) return;
    const handlePointer = (event: PointerEvent) => {
      if (speciesBoxRef.current && !speciesBoxRef.current.contains(event.target as Node)) {
        setSpeciesOpen(false);
      }
    };
    document.addEventListener('pointerdown', handlePointer);
    return () => document.removeEventListener('pointerdown', handlePointer);
  }, [speciesOpen]);

  const clearError = (key: string) => {
    setErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const busyGuard = saving;
  const requestClose = () => {
    if (!busyGuard) onClose();
  };

  const handleFile = async (file: File) => {
    const seq = ++uploadSeq.current;
    setPhotoBusy(true);
    setPhotoError('');
    clearError('photo');
    try {
      const [parsed, processed] = await Promise.all([readPhotoExif(file), processImageFile(file)]);
      if (seq !== uploadSeq.current) return;
      if (photo?.previewUrl) URL.revokeObjectURL(photo.previewUrl);
      const preview = URL.createObjectURL(processed.full);
      const pending: PendingPhoto = {
        full: processed.full,
        thumb: processed.thumb,
        width: processed.width,
        height: processed.height,
        mime: processed.full.type || 'image/webp',
        originalName: file.name,
        bytes: processed.full.size,
        previewUrl: preview,
      };
      setPhoto(pending);
      setPhotoInputKey((k) => k + 1);

      const nextMeta: PhotoMeta = {
        ...parsed.meta,
        pixelWidth: processed.width,
        pixelHeight: processed.height,
        fileSize: processed.full.size,
      };
      setExif(nextMeta);

      if (parsed.found) {
        setExifStatus('found');
        setExifSummary(summarizeMeta(nextMeta));
        if (parsed.date) {
          setDateDate(formatInputDate(parsed.date));
          setDateTime(formatInputTime(parsed.date));
          clearError('date');
        }
        if (parsed.latitude != null && parsed.longitude != null) {
          setLatitude(parsed.latitude.toFixed(5));
          setLongitude(parsed.longitude.toFixed(5));
          setGpsFromExif(true);
          if (parsed.altitude != null) setAltitude(String(Math.round(parsed.altitude)));
          clearError('coords');
        }
        setGpsFromExif(parsed.latitude != null && parsed.longitude != null);
      } else {
        setExifStatus('none');
        setExifSummary([]);
        setGpsFromExif(false);
      }
      setExifExpanded(false);
    } catch (err) {
      if (seq === uploadSeq.current) {
        setPhotoError(err instanceof Error ? err.message : '照片读取失败，请换一张试试');
      }
    } finally {
      if (seq === uploadSeq.current) setPhotoBusy(false);
    }
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragActive(false);
    const file = event.dataTransfer.files?.[0];
    if (file) void handleFile(file);
  };

  const chooseSpecies = (bird: BirdSpecies) => {
    setSpeciesId(bird.id);
    setSpeciesQuery(bird.name);
    setSpeciesOpen(false);
    setCustomMode(false);
    clearError('species');
  };

  const enterCustomMode = (suggestedName = '') => {
    setCustom((prev) => ({ ...prev, name: suggestedName.trim() }));
    setCustomMode(true);
    setSpeciesOpen(false);
    setSpeciesId('');
    clearError('species');
  };

  const setExifField = (key: keyof PhotoMeta, value: string) => {
    setExif((prev) => {
      const next = { ...prev };
      if (key === 'iso') {
        const n = Number(value);
        if (value.trim() && Number.isFinite(n)) next.iso = Math.round(n);
        else delete next.iso;
      } else if (value.trim()) {
        (next[key] as string) = value;
      } else {
        delete next[key];
      }
      return next;
    });
  };

  // Scroll only the form body. Element.scrollIntoView() would also scroll the
  // fixed overlay / modal shell, pushing the modal header out of the viewport.
  const scrollFormTo = (selector: string) => {
    window.setTimeout(() => {
      const body = formRef.current?.closest<HTMLElement>('.record-body');
      const target = formRef.current?.querySelector<HTMLElement>(selector);
      if (!body || !target) return;
      const bodyRect = body.getBoundingClientRect();
      const targetRect = target.getBoundingClientRect();
      body.scrollTo({
        top: Math.max(0, body.scrollTop + targetRect.top - bodyRect.top - 88),
        behavior: 'smooth',
      });
    }, 60);
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving) return;
    const nextErrors: Record<string, string> = {};
    if (!editing && !photo) nextErrors.photo = '请先选择一张照片';
    if (photoBusy) nextErrors.photo = '照片还在处理中，请稍候';
    if (customMode) {
      if (!custom.name.trim()) nextErrors.species = '请填写新鸟种的中文名';
    } else if (!speciesId) {
      nextErrors.species = '请选择一个鸟种，或手动新建鸟种';
    }
    if (!dateDate) nextErrors.date = '请填写拍摄日期';
    if (!dateTime) nextErrors.date = '请填写拍摄时间';
    if (!province.trim()) nextErrors.province = '请填写省份或地区';
    if (!city.trim()) nextErrors.city = '请填写城市';
    if (!site.trim()) nextErrors.site = '请填写具体的观测地点';

    const latText = latitude.trim();
    const lngText = longitude.trim();
    let latValue: number | undefined;
    let lngValue: number | undefined;
    if (latText || lngText) {
      const latNum = Number(latText);
      const lngNum = Number(lngText);
      if (!latText || !lngText || !isValidLatLng(latNum, lngNum)) {
        nextErrors.coords = '请同时填写有效经纬度（纬度 -90～90，经度 -180～180）';
      } else {
        latValue = latNum;
        lngValue = lngNum;
      }
    }
    let altValue: number | undefined;
    if (altitude.trim()) {
      const n = Number(altitude);
      if (!Number.isFinite(n)) nextErrors.altitude = '海拔请填写数字';
      else altValue = Math.round(n * 10) / 10;
    }
    if (note.length > 600) nextErrors.note = '手记请控制在 600 字以内';

    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      scrollFormTo('.is-invalid');
      return;
    }

    let newSpecies: BirdSpecies | undefined;
    let finalSpeciesId = speciesId;
    if (customMode) {
      finalSpeciesId = `custom-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
      newSpecies = {
        id: finalSpeciesId,
        name: custom.name.trim(),
        englishName: custom.englishName.trim() || '—',
        latinName: custom.latinName.trim() || '—',
        group: custom.group,
        order: '—',
        family: '—',
        residency: custom.residency,
        iucn: custom.iucn,
        protection: custom.protection || undefined,
        length: custom.length.trim() || '—',
        habitat: custom.habitat.trim() || '—',
        description: custom.description.trim() || '这是一位新朋友，还没有写下更多介绍。',
      };
    }

    const nextExif = normalizeMeta({
      ...exif,
      pixelWidth: photo?.width ?? editing?.exif.pixelWidth,
      pixelHeight: photo?.height ?? editing?.exif.pixelHeight,
      fileSize: photo?.bytes ?? editing?.exif.fileSize,
    });

    const draft: SightingDraft = {
      speciesId: finalSpeciesId,
      newSpecies,
      title: title.trim(),
      note: note.trim(),
      date: combineDateTime(dateDate, dateTime),
      location: {
        province: province.trim(),
        city: city.trim(),
        site: site.trim(),
        latitude: latValue,
        longitude: lngValue,
        altitude: altValue,
        sensitive: sensitive || undefined,
      },
      exif: nextExif,
      tags: cleanTags(tagsInput),
      photo: photo ?? undefined,
    };

    setSaving(true);
    setSaveError('');
    try {
      const saved = await onSubmit(draft, editing);
      onSaved(saved);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : '保存失败，请稍后再试');
      scrollFormTo('.record-save-error');
    } finally {
      setSaving(false);
    }
  };

  const exifStatusClass =
    exifStatus === 'found' ? 'is-found' : exifStatus === 'none' ? 'is-none' : 'is-idle';

  return (
    <ModalShell
      onClose={requestClose}
      labelledBy="record-modal-title"
      className="record-modal"
      closeOnBackdrop={false}
    >
      <header className="record-header">
        <div>
          <span className="record-header-kicker">
            {editing ? `EDIT PHOTO · No. ${editing.catalogNo}` : `NEW PHOTO · No. ${nextCatalogNo}`}
          </span>
          <h2 id="record-modal-title">{editing ? '编辑照片信息' : '添加照片到图鉴'}</h2>
        </div>
        <button
          type="button"
          className="record-close"
          aria-label="关闭记录窗口"
          onClick={requestClose}
          disabled={saving}
        >
          <X size={20} />
        </button>
      </header>

      <div className="record-body">
        <div className="record-layout">
          <aside className="record-visual">
            <div
              className="record-visual-inner"
              onDragOver={(event) => {
                event.preventDefault();
                setDragActive(true);
              }}
              onDragLeave={(event) => {
                if (event.currentTarget === event.target) setDragActive(false);
              }}
              onDrop={handleDrop}
            >
              <div className="record-visual-head">
                <span className="record-step">01</span>
                <div>
                  <h3>先放进一张照片</h3>
                  <p>EXIF 会由相机写入的数据自动读取</p>
                </div>
              </div>

              <input
                key={photoInputKey}
                ref={fileInputRef}
                id="record-photo-input"
                type="file"
                accept="image/*,.heic,.heif"
                className="sr-only"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file) void handleFile(file);
                  event.target.value = '';
                }}
              />

              {hasPhoto ? (
                <div
                  className={cx(
                    'record-preview',
                    previewPortrait && 'is-portrait',
                    dragActive && 'is-dragging',
                    photoBusy && 'is-busy',
                  )}
                >
                  {previewUrl ? (
                    <img src={previewUrl} alt="待保存的观鸟照片预览" draggable={false} />
                  ) : (
                    <span className="photo-media-loading" aria-hidden="true" />
                  )}
                  {photoBusy && (
                    <div className="record-preview-overlay">
                      <LoaderCircle className="spin" size={26} aria-hidden="true" />
                      正在读取照片与参数…
                    </div>
                  )}
                  {dragActive && !photoBusy && (
                    <div className="record-preview-overlay">松开鼠标，更换照片</div>
                  )}
                  <div className="record-preview-bar">
                    <div>
                      <strong>
                        {photo?.originalName ?? '已保存的照片'}
                      </strong>
                      <span>
                        {previewWidth ?? '—'} × {previewHeight ?? '—'} px
                        {photo ? ` · ${Math.max(1, Math.round(photo.bytes / 1024))} KB` : ''}
                      </span>
                    </div>
                    <button
                      type="button"
                      className="record-replace-btn"
                      onClick={() => fileInputRef.current?.click()}
                      disabled={photoBusy || saving}
                    >
                      <RefreshCw size={14} aria-hidden="true" />
                      更换照片
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  className={cx('upload-dropzone', dragActive && 'is-dragging')}
                  onClick={() => fileInputRef.current?.click()}
                  disabled={photoBusy}
                >
                  <span className="upload-icon" aria-hidden="true">
                    {photoBusy ? <LoaderCircle className="spin" size={28} /> : <ImagePlus size={28} />}
                  </span>
                  <strong>{photoBusy ? '正在处理照片…' : dragActive ? '把照片放在这里' : '把照片拖到这里'}</strong>
                  <span>或点击选择一张照片</span>
                  <small>JPG · PNG · WebP · HEIC / 最大显示尺寸 2200 px</small>
                </button>
              )}

              {photoError && (
                <p className="form-error photo-error" role="alert">
                  <AlertCircle size={15} aria-hidden="true" />
                  {photoError}
                </p>
              )}
              {errors.photo && (
                <p className="form-error photo-error" id="err-photo" role="alert">
                  <AlertCircle size={15} aria-hidden="true" />
                  {errors.photo}
                </p>
              )}

              <div className={cx('exif-read-card', exifStatusClass)}>
                <div className="exif-read-head">
                  <span className="exif-read-icon" aria-hidden="true">
                    {exifStatus === 'found' ? (
                      <Check size={17} />
                    ) : exifStatus === 'none' ? (
                      <Info size={17} />
                    ) : (
                      <Sparkles size={17} />
                    )}
                  </span>
                  <strong>
                    {exifStatus === 'found'
                      ? photo
                        ? '已读取照片中的 EXIF'
                        : '已保留这张照片的参数'
                      : exifStatus === 'none'
                        ? '这张照片没有可读取的 EXIF'
                        : '等待照片，自动读取参数'}
                  </strong>
                </div>
                {exifStatus === 'found' && exifSummary.length > 0 && (
                  <div className="exif-read-chips">
                    {exifSummary.map((item) => (
                      <span key={item}>{item}</span>
                    ))}
                  </div>
                )}
                <p>
                  {exifStatus === 'found'
                    ? '拍摄时间与 GPS 已自动填入表单，可在右侧随时修改。'
                    : exifStatus === 'none'
                      ? '没有关系，你可以在右侧的“拍摄参数”里手动补充。'
                      : '机身、镜头、快门、光圈、ISO、时间与 GPS 坐标，都会自动尝试读取。'}
                </p>
              </div>

              <div className="record-privacy">
                <ShieldCheck size={18} aria-hidden="true" />
                <p>
                  <strong>发布后，所有访客都能看到</strong>
                   照片与参数会保存到网站服务器，并出现在公开的飞羽图鉴与观测地图中。请确认内容适合公开。
                </p>
              </div>

              <div className="record-tip">
                <FeatherGlyph />
                <p>小提示：点击照片右上角的“更换照片”，可以随时替换当前选中的文件。</p>
              </div>
            </div>
          </aside>

          <form ref={formRef} className="record-form" onSubmit={handleSubmit} noValidate>
            {/* 02 — Date & optional story */}
            <section className="form-section" aria-labelledby="form-story-title">
              <div className="form-section-head">
                <span className="record-step">02</span>
                <div>
                  <h3 id="form-story-title">拍摄时间</h3>
                  <p>通常已从照片 EXIF 自动读取；不用写长篇手记</p>
                </div>
              </div>

              <div className="form-grid">
                <div className={`form-field${errors.date ? ' has-error' : ''}`}>
                  <label htmlFor="record-date">
                    拍摄日期 <em>*</em>
                  </label>
                  <div className="input-with-icon">
                    <CalendarDays size={16} aria-hidden="true" />
                    <input
                      id="record-date"
                      type="date"
                      value={dateDate}
                      onChange={(event) => {
                        setDateDate(event.target.value);
                        clearError('date');
                      }}
                      className={errors.date ? 'is-invalid' : ''}
                    />
                  </div>
                </div>
                <div className={`form-field${errors.date ? ' has-error' : ''}`}>
                  <label htmlFor="record-time">
                    拍摄时间 <em>*</em>
                  </label>
                  <div className="input-with-icon">
                    <span className="input-icon-text">时</span>
                    <input
                      id="record-time"
                      type="time"
                      value={dateTime}
                      onChange={(event) => {
                        setDateTime(event.target.value);
                        clearError('date');
                      }}
                      className={errors.date ? 'is-invalid' : ''}
                    />
                  </div>
                </div>
                {errors.date && (
                  <p className="form-error form-error--full" role="alert">
                    {errors.date}
                  </p>
                )}
                <div className="story-toggle-row form-field--full">
                  <button
                    type="button"
                    className={cx('story-toggle', storyOpen && 'is-open')}
                    aria-expanded={storyOpen}
                    aria-controls="record-story-fields"
                    onClick={() => setStoryOpen((value) => !value)}
                  >
                    <Sparkles size={15} aria-hidden="true" />
                    {storyOpen ? '收起标题与手记' : '添加标题与手记（选填）'}
                    <ChevronDown size={15} className="story-toggle-chevron" aria-hidden="true" />
                  </button>
                  <span>不写也可以。图鉴只靠鸟种、时间和地点就能自动归纳。</span>
                </div>
                {storyOpen && (
                  <div className="story-fields form-field--full" id="record-story-fields">
                    <div className="form-field form-field--full">
                      <label htmlFor="record-title">照片标题 <small>选填</small></label>
                      <input
                        id="record-title"
                        type="text"
                        value={title}
                        onChange={(event) => setTitle(event.target.value)}
                        maxLength={50}
                        placeholder="例如：清晨的翠鸟（不填也可以）"
                      />
                    </div>
                    <div className="form-field form-field--full">
                      <div className="form-label-row">
                        <label htmlFor="record-note">观察手记 <small>选填</small></label>
                        <span className="char-count">{note.length} / 600</span>
                      </div>
                      <textarea
                        id="record-note"
                        rows={4}
                        value={note}
                        onChange={(event) => setNote(event.target.value)}
                        maxLength={600}
                        placeholder="那天天气怎么样？它正在做什么？不写也没关系。"
                        className={errors.note ? 'is-invalid' : ''}
                      />
                      {errors.note && <p className="form-error">{errors.note}</p>}
                    </div>
                  </div>
                )}
              </div>
            </section>

            {/* 03 — Species */}
            <section className="form-section" aria-labelledby="form-species-title">
              <div className="form-section-head">
                <span className="record-step">03</span>
                <div>
                  <h3 id="form-species-title">这是哪位飞羽朋友？</h3>
                  <p>从图鉴里选择，或为没有收录的它建立一张新档案</p>
                </div>
              </div>

              {!customMode ? (
                <div className="species-picker" ref={speciesBoxRef}>
                  <div className={`form-field${errors.species ? ' has-error' : ''}`}>
                    <label htmlFor="record-species">
                      鸟种 <em>*</em>
                    </label>
                    <div
                      className={cx('species-combobox', speciesOpen && 'is-open')}
                      data-escape-local={speciesOpen ? 'true' : undefined}
                      onKeyDown={(event) => {
                        if (event.key === 'Escape' && speciesOpen) {
                          event.preventDefault();
                          event.stopPropagation();
                          setSpeciesOpen(false);
                          document.getElementById('record-species')?.focus();
                        }
                      }}
                    >
                      <Search size={17} aria-hidden="true" />
                      <input
                        id="record-species"
                        type="text"
                        role="combobox"
                        aria-expanded={speciesOpen}
                        aria-controls="species-options"
                        aria-autocomplete="list"
                        autoComplete="off"
                        value={speciesQuery}
                        onChange={(event) => {
                          setSpeciesQuery(event.target.value);
                          setSpeciesOpen(true);
                          if (speciesId) setSpeciesId('');
                          clearError('species');
                        }}
                        onKeyDown={(event) => {
                          if (event.key === 'Enter' && speciesOpen && filteredSpecies[0]) {
                            event.preventDefault();
                            chooseSpecies(filteredSpecies[0]);
                          } else if (event.key === 'Escape' && speciesOpen) {
                            event.stopPropagation();
                            setSpeciesOpen(false);
                          }
                        }}
                        className={errors.species ? 'is-invalid' : ''}
                        placeholder="输入中文名、英文名或学名搜索…"
                      />
                      <button
                        type="button"
                        className="combobox-toggle"
                        aria-label={speciesOpen ? '收起鸟种列表' : '展开鸟种列表'}
                        onClick={() => setSpeciesOpen((v) => !v)}
                      >
                        <ChevronDown size={17} />
                      </button>

                      {speciesOpen && (
                        <div className="species-options" id="species-options" role="listbox" aria-label="鸟种列表">
                          {filteredSpecies.length > 0 ? (
                            filteredSpecies.map((bird) => (
                              <button
                                key={bird.id}
                                type="button"
                                role="option"
                                aria-selected={bird.id === speciesId}
                                className={cx('species-option', bird.id === speciesId && 'is-selected')}
                                onClick={() => chooseSpecies(bird)}
                              >
                                <span className="species-option-main">
                                  <strong>{bird.name}</strong>
                                  <small>
                                    {bird.englishName} · <em>{bird.latinName}</em>
                                  </small>
                                </span>
                                <span className="species-option-meta">
                                  <span>{bird.group}</span>
                                  {bird.protection && <small>{bird.protection}</small>}
                                </span>
                              </button>
                            ))
                          ) : (
                            <div className="species-option-empty">
                              图鉴中还没有找到“{speciesQuery}”
                            </div>
                          )}
                          <button
                            type="button"
                            className="species-option-custom"
                            onClick={() => enterCustomMode(speciesQuery)}
                          >
                            <Plus size={15} aria-hidden="true" />
                            没有找到？手动新建鸟种“{speciesQuery.trim() || '新朋友'}”
                          </button>
                        </div>
                      )}
                    </div>
                    {errors.species ? (
                      <p className="form-error" id="err-species" role="alert">
                        {errors.species}
                      </p>
                    ) : (
                      <p className="form-hint">
                        输入关键词搜索 {allSpecies.length} 种已收录的鸟类，按 Enter 选择第一项。
                      </p>
                    )}
                  </div>
                  {selectedSpecies && (
                    <div className="selected-species-preview">
                      <span className="selected-species-dot" aria-hidden="true" />
                      <div>
                        <strong>{selectedSpecies.name}</strong>
                        <span>
                          {selectedSpecies.englishName} · <em>{selectedSpecies.latinName}</em>
                        </span>
                      </div>
                      <small>{selectedSpecies.group}</small>
                    </div>
                  )}
                </div>
              ) : (
                <div className="custom-species-panel">
                  <div className="custom-species-head">
                    <div>
                      <strong>新建鸟种档案</strong>
                      <span>它会和图鉴中的其他鸟种一起被收录</span>
                    </div>
                    <button
                      type="button"
                      className="text-btn"
                      onClick={() => {
                        setCustomMode(false);
                        setSpeciesQuery(initialBird?.name ?? '');
                        setSpeciesId(initialBird?.id ?? '');
                      }}
                    >
                      返回从图鉴选择
                    </button>
                  </div>
                  <div className="form-grid form-grid--three">
                    <div className={`form-field${errors.species ? ' has-error' : ''}`}>
                      <label htmlFor="custom-name">
                        中文名 <em>*</em>
                      </label>
                      <input
                        id="custom-name"
                        type="text"
                        value={custom.name}
                        onChange={(event) => {
                          setCustom((prev) => ({ ...prev, name: event.target.value }));
                          clearError('species');
                        }}
                        className={errors.species ? 'is-invalid' : ''}
                        placeholder="例如：白胸翡翠"
                      />
                    </div>
                    <div className="form-field">
                      <label htmlFor="custom-latin">学名</label>
                      <input
                        id="custom-latin"
                        type="text"
                        value={custom.latinName}
                        onChange={(event) => setCustom((prev) => ({ ...prev, latinName: event.target.value }))}
                        placeholder="例如：Halcyon smyrnensis"
                      />
                    </div>
                    <div className="form-field">
                      <label htmlFor="custom-english">英文名</label>
                      <input
                        id="custom-english"
                        type="text"
                        value={custom.englishName}
                        onChange={(event) => setCustom((prev) => ({ ...prev, englishName: event.target.value }))}
                        placeholder="例如：White-throated Kingfisher"
                      />
                    </div>
                    <div className="form-field">
                      <label htmlFor="custom-group">生态类群</label>
                      <select
                        id="custom-group"
                        value={custom.group}
                        onChange={(event) =>
                          setCustom((prev) => ({ ...prev, group: event.target.value as BirdGroup }))
                        }
                      >
                        {BIRD_GROUPS.map((group) => (
                          <option key={group} value={group}>
                            {group}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="form-field">
                      <label htmlFor="custom-residency">居留型</label>
                      <select
                        id="custom-residency"
                        value={custom.residency}
                        onChange={(event) => setCustom((prev) => ({ ...prev, residency: event.target.value }))}
                      >
                        {[...new Set([...RESIDENCY_OPTIONS, custom.residency])].map((item) => (
                          <option key={item} value={item}>
                            {item}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="form-field">
                      <label htmlFor="custom-protection">保护级别</label>
                      <select
                        id="custom-protection"
                        value={custom.protection}
                        onChange={(event) =>
                          setCustom((prev) => ({ ...prev, protection: event.target.value }))
                        }
                      >
                        <option value="">未填写 / 无</option>
                        <option value="国家一级">国家一级</option>
                        <option value="国家二级">国家二级</option>
                        <option value="三有保护动物">三有保护动物</option>
                      </select>
                    </div>
                    <div className="form-field">
                      <label htmlFor="custom-length">体长</label>
                      <input
                        id="custom-length"
                        type="text"
                        value={custom.length}
                        onChange={(event) => setCustom((prev) => ({ ...prev, length: event.target.value }))}
                        placeholder="例如：27–31 cm"
                      />
                    </div>
                    <div className="form-field form-field--span2">
                      <label htmlFor="custom-habitat">栖息地</label>
                      <input
                        id="custom-habitat"
                        type="text"
                        value={custom.habitat}
                        onChange={(event) => setCustom((prev) => ({ ...prev, habitat: event.target.value }))}
                        placeholder="例如：沿海红树林、河口与林缘水塘"
                      />
                    </div>
                    <div className="form-field form-field--full">
                      <label htmlFor="custom-description">简介</label>
                      <textarea
                        id="custom-description"
                        rows={2}
                        value={custom.description}
                        onChange={(event) =>
                          setCustom((prev) => ({ ...prev, description: event.target.value }))
                        }
                        placeholder="用一两句话描述它的模样或习性。"
                      />
                    </div>
                  </div>
                  {errors.species && (
                    <p className="form-error" role="alert">
                      {errors.species}
                    </p>
                  )}
                </div>
              )}
            </section>

            {/* 04 — Location */}
            <section className="form-section" aria-labelledby="form-location-title">
              <div className="form-section-head">
                <span className="record-step">04</span>
                <div>
                  <h3 id="form-location-title">相遇的地方</h3>
                  <p>地理位置会出现在图鉴与飞羽地图中</p>
                </div>
              </div>

              <div className="form-grid form-grid--three">
                <div className={`form-field${errors.province ? ' has-error' : ''}`}>
                  <label htmlFor="record-province">
                    省份 / 地区 <em>*</em>
                  </label>
                  <input
                    id="record-province"
                    type="text"
                    list="province-list"
                    value={province}
                    onChange={(event) => {
                      setProvince(event.target.value);
                      clearError('province');
                    }}
                    className={errors.province ? 'is-invalid' : ''}
                    placeholder="例如：浙江"
                    autoComplete="off"
                  />
                  {errors.province && <p className="form-error">{errors.province}</p>}
                </div>
                <div className={`form-field${errors.city ? ' has-error' : ''}`}>
                  <label htmlFor="record-city">
                    城市 <em>*</em>
                  </label>
                  <input
                    id="record-city"
                    type="text"
                    value={city}
                    onChange={(event) => {
                      setCity(event.target.value);
                      clearError('city');
                    }}
                    className={errors.city ? 'is-invalid' : ''}
                    placeholder="例如：杭州"
                  />
                  {errors.city && <p className="form-error">{errors.city}</p>}
                </div>
                <div className={`form-field${errors.site ? ' has-error' : ''}`}>
                  <label htmlFor="record-site">
                    具体地点 <em>*</em>
                  </label>
                  <input
                    id="record-site"
                    type="text"
                    value={site}
                    onChange={(event) => {
                      setSite(event.target.value);
                      clearError('site');
                    }}
                    className={errors.site ? 'is-invalid' : ''}
                    placeholder="例如：西溪国家湿地公园"
                  />
                  {errors.site && <p className="form-error">{errors.site}</p>}
                </div>
                <div className="form-field">
                  <label htmlFor="record-lat">纬度 Latitude</label>
                  <div className="input-with-icon">
                    <Crosshair size={15} aria-hidden="true" />
                    <input
                      id="record-lat"
                      type="number"
                      inputMode="decimal"
                      step="any"
                      min={-90}
                      max={90}
                      value={latitude}
                      onChange={(event) => {
                        setLatitude(event.target.value);
                        setGpsFromExif(false);
                        clearError('coords');
                      }}
                      className={errors.coords ? 'is-invalid' : ''}
                      placeholder="例如：30.2672"
                    />
                  </div>
                </div>
                <div className="form-field">
                  <label htmlFor="record-lng">经度 Longitude</label>
                  <div className="input-with-icon">
                    <Crosshair size={15} aria-hidden="true" />
                    <input
                      id="record-lng"
                      type="number"
                      inputMode="decimal"
                      step="any"
                      min={-180}
                      max={180}
                      value={longitude}
                      onChange={(event) => {
                        setLongitude(event.target.value);
                        setGpsFromExif(false);
                        clearError('coords');
                      }}
                      className={errors.coords ? 'is-invalid' : ''}
                      placeholder="例如：120.0638"
                    />
                  </div>
                </div>
                <div className={`form-field${errors.altitude ? ' has-error' : ''}`}>
                  <label htmlFor="record-altitude">
                    海拔 <small>米，选填</small>
                  </label>
                  <input
                    id="record-altitude"
                    type="number"
                    step="any"
                    value={altitude}
                    onChange={(event) => {
                      setAltitude(event.target.value);
                      clearError('altitude');
                    }}
                    className={errors.altitude ? 'is-invalid' : ''}
                    placeholder="例如：8"
                  />
                  {errors.altitude && <p className="form-error">{errors.altitude}</p>}
                </div>
                {errors.coords && (
                  <p className="form-error form-error--full" role="alert">
                    {errors.coords}
                  </p>
                )}
                {gpsFromExif && (
                  <p className="form-hint form-hint--full">
                    <Crosshair size={13} aria-hidden="true" />
                    经纬度与海拔来自照片的 EXIF GPS 信息，如有偏差可手动修改。
                  </p>
                )}
              </div>

              <label className={cx('sensitive-toggle', sensitive && 'is-checked')}>
                <input
                  type="checkbox"
                  checked={sensitive}
                  onChange={(event) => setSensitive(event.target.checked)}
                />
                <span className="sensitive-check" aria-hidden="true">
                  {sensitive && <Check size={13} />}
                </span>
                <span className="sensitive-copy">
                  <strong>
                    <ShieldCheck size={15} aria-hidden="true" />
                    敏感物种，公开时模糊坐标
                  </strong>
                  <small>适合珍稀、营巢或越冬鸟种。开启后，照片详情中会显示“坐标已模糊”的提示。</small>
                </span>
              </label>
              <datalist id="province-list">
                {PROVINCES.map((item) => (
                  <option key={item} value={item} />
                ))}
              </datalist>
            </section>

            {/* 05 — EXIF */}
            <section className="form-section" aria-labelledby="form-exif-title">
              <button
                type="button"
                className="form-section-head form-section-head--button"
                aria-expanded={exifExpanded}
                aria-controls="record-exif-fields"
                onClick={() => setExifExpanded((v) => !v)}
              >
                <span className="record-step">05</span>
                <div>
                  <h3 id="form-exif-title">拍摄参数 <small>EXIF · 选填</small></h3>
                  <p>
                    {hasCoreExif
                      ? '已自动填入或保留了拍摄参数，点击展开检查与修改'
                      : '没有自动读取到？点击这里手动补充'}
                  </p>
                </div>
                <ChevronDown
                  size={19}
                  className={cx('form-section-chevron', exifExpanded && 'is-open')}
                  aria-hidden="true"
                />
              </button>

              {exifExpanded && (
                <div className="exif-editor" id="record-exif-fields">
                  <p className="exif-editor-hint">
                    <Camera size={15} aria-hidden="true" />
                    这些内容会显示在“拍摄参数”面板中，请按实际情况填写。
                  </p>
                  <div className="form-grid">
                    <div className="form-field">
                      <label htmlFor="exif-camera">机身</label>
                      <input
                        id="exif-camera"
                        type="text"
                        value={exif.camera ?? ''}
                        onChange={(event) => setExifField('camera', event.target.value)}
                        placeholder="例如：Nikon Z8"
                      />
                    </div>
                    <div className="form-field">
                      <label htmlFor="exif-lens">镜头</label>
                      <input
                        id="exif-lens"
                        type="text"
                        value={exif.lens ?? ''}
                        onChange={(event) => setExifField('lens', event.target.value)}
                        placeholder="例如：NIKKOR Z 600mm f/4 TC VR S"
                      />
                    </div>
                    <div className="form-field">
                      <label htmlFor="exif-shutter">快门速度</label>
                      <input
                        id="exif-shutter"
                        type="text"
                        value={exif.shutter ?? ''}
                        onChange={(event) => setExifField('shutter', event.target.value)}
                        placeholder="例如：1/2000 s"
                      />
                    </div>
                    <div className="form-field">
                      <label htmlFor="exif-aperture">光圈</label>
                      <input
                        id="exif-aperture"
                        type="text"
                        value={exif.aperture ?? ''}
                        onChange={(event) => setExifField('aperture', event.target.value)}
                        placeholder="例如：f/4"
                      />
                    </div>
                    <div className="form-field">
                      <label htmlFor="exif-iso">ISO</label>
                      <input
                        id="exif-iso"
                        type="number"
                        min={1}
                        step={1}
                        value={exif.iso ?? ''}
                        onChange={(event) => setExifField('iso', event.target.value)}
                        placeholder="例如：800"
                      />
                    </div>
                    <div className="form-field">
                      <label htmlFor="exif-focal">焦距</label>
                      <input
                        id="exif-focal"
                        type="text"
                        value={exif.focalLength ?? ''}
                        onChange={(event) => setExifField('focalLength', event.target.value)}
                        placeholder="例如：600 mm"
                      />
                    </div>
                    <div className="form-field">
                      <label htmlFor="exif-ev">曝光补偿</label>
                      <input
                        id="exif-ev"
                        type="text"
                        value={exif.exposureCompensation ?? ''}
                        onChange={(event) => setExifField('exposureCompensation', event.target.value)}
                        placeholder="例如：+0.3 EV"
                      />
                    </div>
                    <div className="form-field">
                      <label htmlFor="exif-program">曝光模式</label>
                      <input
                        id="exif-program"
                        type="text"
                        value={exif.exposureProgram ?? ''}
                        onChange={(event) => setExifField('exposureProgram', event.target.value)}
                        placeholder="例如：光圈优先"
                      />
                    </div>
                    <div className="form-field">
                      <label htmlFor="exif-metering">测光模式</label>
                      <input
                        id="exif-metering"
                        type="text"
                        value={exif.meteringMode ?? ''}
                        onChange={(event) => setExifField('meteringMode', event.target.value)}
                        placeholder="例如：点测光"
                      />
                    </div>
                    <div className="form-field">
                      <label htmlFor="exif-wb">白平衡</label>
                      <input
                        id="exif-wb"
                        type="text"
                        value={exif.whiteBalance ?? ''}
                        onChange={(event) => setExifField('whiteBalance', event.target.value)}
                        placeholder="例如：自动 (AWB)"
                      />
                    </div>
                    <div className="form-field">
                      <label htmlFor="exif-colorspace">色彩空间</label>
                      <input
                        id="exif-colorspace"
                        type="text"
                        value={exif.colorSpace ?? ''}
                        onChange={(event) => setExifField('colorSpace', event.target.value)}
                        placeholder="例如：sRGB"
                      />
                    </div>
                    <div className="form-field">
                      <label htmlFor="exif-focus">对焦模式</label>
                      <input
                        id="exif-focus"
                        type="text"
                        value={exif.focusMode ?? ''}
                        onChange={(event) => setExifField('focusMode', event.target.value)}
                        placeholder="例如：AF-C"
                      />
                    </div>
                  </div>
                </div>
              )}
            </section>

            {/* 06 — Tags */}
            <section className="form-section form-section--last" aria-labelledby="form-tags-title">
              <div className="form-section-head">
                <span className="record-step">06</span>
                <div>
                  <h3 id="form-tags-title">标签 <small>选填</small></h3>
                  <p>方便以后在图鉴里搜索它，用逗号或空格分隔</p>
                </div>
              </div>
              <div className="form-field">
                <label htmlFor="record-tags" className="sr-only">
                  标签
                </label>
                <input
                  id="record-tags"
                  type="text"
                  value={tagsInput}
                  onChange={(event) => setTagsInput(event.target.value)}
                  placeholder="例如：湿地  晨光  留鸟"
                />
              </div>
            </section>

            {saveError && (
              <div className="record-save-error" role="alert">
                <AlertCircle size={17} aria-hidden="true" />
                {saveError}
              </div>
            )}

            <div className="record-submit-bar">
              <p>
                <MapPin size={14} aria-hidden="true" />
                {editing
                  ? '保存后会立即更新网站上的公开内容。'
                  : '发布后会立即出现在网站的飞羽图鉴与观测地图中。'}
              </p>
              <div className="record-submit-actions">
                <button
                  type="button"
                  className="btn btn-quiet"
                  onClick={requestClose}
                  disabled={saving}
                >
                  取消
                </button>
                <button
                  type="submit"
                  className="btn btn-dark btn-lg"
                  disabled={saving || photoBusy}
                >
                  {saving ? (
                    <>
                      <LoaderCircle size={17} className="spin" aria-hidden="true" />
                      正在保存…
                    </>
                  ) : editing ? (
                    <>
                      <Check size={17} aria-hidden="true" />
                      保存修改
                    </>
                  ) : (
                    <>
                      <Plus size={17} aria-hidden="true" />
                      加入图鉴
                    </>
                  )}
                </button>
              </div>
            </div>
          </form>
        </div>
      </div>
    </ModalShell>
  );
}

function FeatherGlyph() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true" fill="none">
      <path
        d="M4.5 19C6 12.4 10.2 7.1 19.5 4.5C18.2 13.5 13.2 19.1 5.9 20.2L4.5 19Z"
        stroke="currentColor"
        strokeWidth="1.3"
        strokeLinejoin="round"
      />
      <path d="M7 18.8C10.1 14 13.8 10.3 17.8 7.4" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
    </svg>
  );
}
