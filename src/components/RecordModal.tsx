import {
  Fragment,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type DragEvent,
  type FocusEvent,
  type FormEvent,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import {
  AlertCircle,
  CalendarDays,
  Check,
  ChevronDown,
  Crosshair,
  ExternalLink,
  Globe,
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
import {
  IUCN_LABEL,
  type BirdSpecies,
  type IucnCode,
} from '../data/species';
import { readPhotoExif } from '../lib/exif';
import {
  findCity,
  normalizeCityName,
  normalizeProvinceName,
  provinceCities,
  provinceInfo,
} from '../lib/geo';
import {
  cleanTags,
  combineDateTime,
  cx,
  formatInputDate,
  formatInputTime,
  isValidLatLng,
} from '../lib/format';
import { processImageFile } from '../lib/image';
import type {
  PendingPhoto,
  PhotoMeta,
  SightingDraft,
  SightingLocation,
  SightingRecord,
} from '../lib/types';
import ModalShell from './ModalShell';

export interface PlaceSuggestion {
  province: string;
  city: string;
  site: string;
  latitude?: number;
  longitude?: number;
  altitude?: number;
  uses?: number;
  lastUsedAt?: number;
}

interface RecordModalProps {
  editing: SightingRecord | null;
  initialSpeciesId?: string;
  allSpecies: BirdSpecies[];
  existingPhotoUrl?: string;
  nextCatalogNo: string;
  onClose: () => void;
  onSubmit: (draft: SightingDraft, editing: SightingRecord | null) => Promise<SightingRecord>;
  onSaved: (record: SightingRecord) => void;
  /** Known locations (all visible records) merged with the server's place memory. */
  placeSuggestions?: Array<{
    province: string;
    city: string;
    site: string;
    latitude?: number;
    longitude?: number;
    altitude?: number;
  }>;
}

interface GeoProvinceOption {
  name: string;
  fullName?: string;
}

interface GeoCityOption {
  name: string;
  fullName?: string;
  adcode?: string;
  center?: [number, number];
}

interface OnlineCandidate {
  taxonId: number;
  name: string;
  englishName?: string;
  latinName?: string;
  observations?: number;
  rank?: string;
}

interface OnlineBirdPayload {
  name?: string;
  englishName?: string;
  latinName?: string;
  order?: string;
  family?: string;
  residency?: string;
  iucn?: string;
  protection?: string;
  endemic?: boolean;
  length?: string;
  habitat?: string;
  description?: string;
}

interface OnlineProvenance {
  provider?: string;
  url?: string;
  retrievedAt?: string;
  wikipediaUrl?: string;
  iucnAuthority?: string;
  iucnCode?: string;
  observations?: number;
  commonNameSource?: string;
  notes?: string[];
}

interface OnlineSpeciesInfo {
  taxonId: number;
  bird: OnlineBirdPayload;
  provenance: OnlineProvenance;
  sourceUrl?: string;
  cached?: boolean;
}

const IUCN_CODES_ALL: IucnCode[] = ['LC', 'NT', 'VU', 'EN', 'CR', 'EW', 'EX', 'DD', 'NE'];

const INITIAL_CUSTOM = {
  name: '',
  englishName: '',
  latinName: '',
  order: '',
  family: '',
  residency: '留鸟',
  protection: '',
  iucn: 'LC' as IucnCode,
  endemic: false,
  length: '',
  habitat: '',
  description: '',
};

function placeKey(place: PlaceSuggestion): string {
  return `${normalizeProvinceName(place.province)}|${normalizeCityName(place.city)}|${place.site.trim()}`;
}

function mergePlaces(
  propPlaces: PlaceSuggestion[] | undefined,
  serverPlaces: PlaceSuggestion[],
): PlaceSuggestion[] {
  const merged = new Map<string, PlaceSuggestion>();
  const add = (raw: PlaceSuggestion | null | undefined) => {
    if (!raw || !raw.province || !raw.city || !raw.site || !raw.site.trim()) return;
    const key = placeKey(raw);
    const incoming: PlaceSuggestion = { ...raw, site: raw.site.trim() };
    const prev = merged.get(key);
    if (!prev) {
      merged.set(key, incoming);
      return;
    }
    const uses = Math.max(prev.uses ?? 0, incoming.uses ?? 0);
    const lastUsedAt = Math.max(prev.lastUsedAt ?? 0, incoming.lastUsedAt ?? 0);
    merged.set(key, {
      ...prev,
      ...incoming,
      latitude: incoming.latitude ?? prev.latitude,
      longitude: incoming.longitude ?? prev.longitude,
      altitude: incoming.altitude ?? prev.altitude,
      uses: uses || undefined,
      lastUsedAt: lastUsedAt || undefined,
    });
  };
  for (const place of propPlaces ?? []) add(place);
  for (const place of serverPlaces) add(place);
  return [...merged.values()];
}

function normalizePlaceText(value: string): string {
  return value
    .toLowerCase()
    .replace(/[\s·•・,，.。、/\\()（）\-_—:：;；'"“”‘’]+/g, '');
}

function isSubsequence(needle: string, haystack: string): boolean {
  if (!needle) return true;
  let index = 0;
  for (const char of haystack) {
    if (char === needle[index]) index += 1;
    if (index >= needle.length) return true;
  }
  return index >= needle.length;
}

/** 0 = no match; higher = more relevant. Used for inline place-tag filtering. */
function placeMatchScore(siteName: string, rawQuery: string): number {
  const query = normalizePlaceText(rawQuery);
  if (!query) return 1;
  const siteText = normalizePlaceText(siteName);
  if (!siteText) return 0;
  if (siteText === query) return 5;
  if (siteText.startsWith(query)) return 4;
  if (siteText.includes(query)) return 3;
  if (query.includes(siteText)) return 2;
  if (isSubsequence(query, siteText)) return 1;
  return 0;
}

const PROVINCES = [
  '北京', '天津', '河北', '山西', '内蒙古', '辽宁', '吉林', '黑龙江', '上海', '江苏', '浙江',
  '安徽', '福建', '江西', '山东', '河南', '湖北', '湖南', '广东', '广西', '海南', '重庆',
  '四川', '贵州', '云南', '西藏', '陕西', '甘肃', '青海', '宁夏', '新疆', '台湾', '香港', '澳门',
];

const RESIDENCY_OPTIONS = ['留鸟', '夏候鸟', '冬候鸟', '候鸟', '旅鸟', '留鸟 / 候鸟', '候鸟 / 留鸟'];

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

/* ---- Searchable scrollable combo (province / camera / lens) --------------- */
interface ComboOption {
  key: string;
  value: string;
  label: string;
  meta?: string;
  metaAccent?: boolean;
  selected?: boolean;
  group?: string;
}

interface ComboSelectProps {
  id: string;
  value: string;
  onChange: (value: string) => void;
  options: ComboOption[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  query: string;
  onQueryChange: (query: string) => void;
  invalid?: boolean;
  placeholder?: string;
  emptyText?: string;
  loading?: boolean;
  loadingText?: string;
  footer?: ReactNode;
  listLabel: string;
  toggleLabel?: string;
  autoComplete?: string;
}

function ComboSelect({
  id,
  value,
  onChange,
  options,
  open,
  onOpenChange,
  query,
  onQueryChange,
  invalid = false,
  placeholder,
  emptyText = '没有匹配项',
  loading = false,
  loadingText = '加载中…',
  footer,
  listLabel,
  toggleLabel = '列表',
  autoComplete = 'off',
}: ComboSelectProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const onOpenChangeRef = useRef(onOpenChange);
  onOpenChangeRef.current = onOpenChange;
  const [activeIndex, setActiveIndex] = useState(0);
  const [panelStyle, setPanelStyle] = useState<{
    left: number;
    width: number;
    top?: number;
    bottom?: number;
    maxHeight: number;
  } | null>(null);

  const listId = `${id}-listbox`;
  const optionDomId = (index: number) => `${id}-option-${index}`;

  const updatePosition = () => {
    const input = inputRef.current;
    if (!input) return;
    const rect = input.getBoundingClientRect();
    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;
    if (rect.bottom < 0 || rect.top > viewportHeight) {
      onOpenChangeRef.current(false);
      return;
    }
    const width = Math.min(
      Math.max(rect.width, Math.min(280, viewportWidth - 16)),
      viewportWidth - 16,
    );
    const left = Math.min(Math.max(8, rect.left), Math.max(8, viewportWidth - width - 8));
    const gap = 6;
    const spaceBelow = viewportHeight - rect.bottom - gap - 10;
    const spaceAbove = rect.top - gap - 10;
    const openAbove = spaceBelow < 260 && spaceAbove > spaceBelow;
    const maxHeight = Math.max(120, Math.min(288, openAbove ? spaceAbove : spaceBelow));
    setPanelStyle(
      openAbove
        ? { left, width, bottom: viewportHeight - rect.top + gap, maxHeight }
        : { left, width, top: rect.bottom + gap, maxHeight },
    );
  };

  useLayoutEffect(() => {
    if (!open) {
      setPanelStyle(null);
      return;
    }
    updatePosition();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const handleScroll = (event: Event) => {
      const target = event.target;
      if (target instanceof Node && panelRef.current?.contains(target)) return;
      updatePosition();
    };
    window.addEventListener('resize', handleScroll);
    window.addEventListener('scroll', handleScroll, true);
    return () => {
      window.removeEventListener('resize', handleScroll);
      window.removeEventListener('scroll', handleScroll, true);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const handlePointer = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (target && (rootRef.current?.contains(target) || panelRef.current?.contains(target))) {
        return;
      }
      onOpenChange(false);
    };
    document.addEventListener('pointerdown', handlePointer, true);
    return () => document.removeEventListener('pointerdown', handlePointer, true);
  }, [open, onOpenChange]);

  useEffect(() => {
    if (open) setActiveIndex(0);
  }, [open, query]);

  useEffect(() => {
    setActiveIndex((prev) => Math.max(0, Math.min(prev, options.length - 1)));
  }, [options.length]);

  const scrollActiveIntoView = (index: number) => {
    window.requestAnimationFrame(() => {
      const panel = panelRef.current;
      const option = panel?.querySelector<HTMLElement>(`[data-combo-index="${index}"]`);
      if (!panel || !option) return;
      const top = option.offsetTop;
      const bottom = top + option.offsetHeight;
      if (top < panel.scrollTop) panel.scrollTop = Math.max(0, top - 24);
      else if (bottom > panel.scrollTop + panel.clientHeight) {
        panel.scrollTop = bottom - panel.clientHeight + 6;
      }
    });
  };

  const choose = (option: ComboOption) => {
    onChange(option.value);
    onQueryChange('');
    onOpenChange(false);
    window.requestAnimationFrame(() => inputRef.current?.focus({ preventScroll: true }));
  };

  const handleKeyDown = (event: ReactKeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Escape') {
      if (open) {
        event.preventDefault();
        event.stopPropagation();
        onOpenChange(false);
      }
      return;
    }
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (!open) {
        onOpenChange(true);
        return;
      }
      if (!options.length) return;
      setActiveIndex((prev) => {
        const count = options.length;
        const safe = Math.min(Math.max(prev, 0), count - 1);
        const next = event.key === 'ArrowDown' ? (safe + 1) % count : (safe - 1 + count) % count;
        scrollActiveIntoView(next);
        return next;
      });
      return;
    }
    if (event.key === 'Enter' && open) {
      event.preventDefault();
      if (!options.length) return;
      const index = Math.min(Math.max(activeIndex, 0), options.length - 1);
      choose(options[index]);
    }
  };

  const handleBlur = (event: FocusEvent<HTMLDivElement>) => {
    const next = event.relatedTarget as Node | null;
    if (next && (rootRef.current?.contains(next) || panelRef.current?.contains(next))) return;
    onOpenChange(false);
  };

  return (
    <>
      <div
        ref={rootRef}
        className={cx('scroll-combo', open && 'is-open')}
        data-escape-local={open ? 'true' : undefined}
        onBlur={handleBlur}
      >
        <input
          ref={inputRef}
          id={id}
          type="text"
          role="combobox"
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-haspopup="listbox"
          aria-activedescendant={open && options[activeIndex] ? optionDomId(activeIndex) : undefined}
          autoComplete={autoComplete}
          spellCheck={false}
          value={value}
          onChange={(event) => {
            const next = event.target.value;
            onChange(next);
            // Opening may reset the parent's query; keep the just-typed text as
            // the filter/search query (typing into an already-selected combo).
            if (!open) onOpenChange(true);
            onQueryChange(next);
          }}
          onFocus={() => {
            if (!open) onOpenChange(true);
          }}
          onClick={() => {
            if (!open) onOpenChange(true);
          }}
          onKeyDown={handleKeyDown}
          className={cx('scroll-combo-input', invalid && 'is-invalid')}
          placeholder={placeholder}
        />
        <button
          type="button"
          className="scroll-combo-toggle"
          tabIndex={-1}
          aria-label={open ? `收起${toggleLabel}` : `展开${toggleLabel}`}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => {
            inputRef.current?.focus({ preventScroll: true });
            onOpenChange(!open);
          }}
        >
          <ChevronDown size={16} aria-hidden="true" className={cx(open && 'is-open')} />
        </button>
      </div>
      {open && panelStyle
        ? createPortal(
            <div
              ref={panelRef}
              id={listId}
              className="scroll-combo-panel"
              role="listbox"
              aria-label={listLabel}
              data-escape-local="true"
              style={{
                position: 'fixed',
                left: panelStyle.left,
                top: panelStyle.top,
                bottom: panelStyle.bottom,
                width: panelStyle.width,
                maxHeight: panelStyle.maxHeight,
              }}
            >
              {loading && options.length === 0 ? (
                <div className="scroll-combo-state" role="status">
                  <LoaderCircle size={14} className="spin" aria-hidden="true" />
                  {loadingText}
                </div>
              ) : options.length === 0 ? (
                <div className="scroll-combo-state">{emptyText}</div>
              ) : (
                <div className="scroll-combo-options">
                  {options.map((option, index) => {
                    const showGroup =
                      Boolean(option.group) &&
                      (index === 0 || options[index - 1]?.group !== option.group);
                    const selected = option.selected ?? option.value === value;
                    return (
                      <Fragment key={option.key}>
                        {showGroup ? (
                          <div className="scroll-combo-group" role="presentation">
                            {option.group}
                          </div>
                        ) : null}
                        <button
                          type="button"
                          id={optionDomId(index)}
                          role="option"
                          aria-selected={selected}
                          tabIndex={-1}
                          data-combo-index={index}
                          className={cx(
                            'scroll-combo-option',
                            index === activeIndex && 'is-active',
                            selected && 'is-selected',
                          )}
                          onMouseDown={(event) => event.preventDefault()}
                          onMouseEnter={() => setActiveIndex(index)}
                          onClick={() => choose(option)}
                        >
                          <span className="scroll-combo-option-label">{option.label}</span>
                          {option.meta ? (
                            <span
                              className={cx(
                                'scroll-combo-option-meta',
                                option.metaAccent && 'is-accent',
                              )}
                            >
                              {option.meta}
                            </span>
                          ) : null}
                        </button>
                      </Fragment>
                    );
                  })}
                </div>
              )}
              {footer ? <div className="scroll-combo-footer">{footer}</div> : null}
            </div>,
            document.body,
          )
        : null}
    </>
  );
}

interface GearItem {
  id?: string;
  name: string;
  brand?: string;
  year?: number | string;
  kind?: string;
  usedCount?: number;
  lastUsedAt?: number;
  source?: string;
  aliases?: string[];
}

/** Case/whitespace/punctuation-insensitive key used for gear alias matching. */
function compactGearText(value: string): string {
  return String(value || '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '');
}

/** True when a typed/EXIF camera or lens value matches an item's name or one of its aliases. */
function gearItemMatches(item: GearItem, value: string): boolean {
  const typed = compactGearText(value);
  if (!typed) return false;
  const names = [item.name, ...(Array.isArray(item.aliases) ? item.aliases : [])];
  return names.some((name) => compactGearText(name) === typed);
}

interface GearOnline {
  status?: 'ready' | 'loading' | 'error' | string;
  sources?: string[];
  updatedAt?: number;
}

interface GearResponse {
  ok?: boolean;
  kind?: string;
  query?: string;
  items?: GearItem[];
  total?: number;
  online?: GearOnline | null;
  error?: string;
}

interface GearFieldProps {
  kind: 'camera' | 'lens';
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  cacheRef: { current: Map<string, GearResponse> };
}

function GearField({ kind, id, label, value, onChange, placeholder, cacheRef }: GearFieldProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [items, setItems] = useState<GearItem[]>([]);
  const [online, setOnline] = useState<GearOnline | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [retryTick, setRetryTick] = useState(0);
  const seqRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);
  const retriesRef = useRef(0);
  const lastRequestedRef = useRef<string | null>(null);
  const queryRef = useRef(query);
  queryRef.current = query;
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const manualRef = useRef(false);
  const manualValueRef = useRef<string | null>(null);

  const applyResponse = (data: GearResponse) => {
    setItems(Array.isArray(data.items) ? data.items : []);
    setOnline(data.online ?? null);
    setError('');
  };

  const load = async (rawQuery: string, force = false) => {
    const q = rawQuery.trim();
    const key = `${kind}|${q}`;
    lastRequestedRef.current = q;
    if (!force) {
      const cached = cacheRef.current.get(key);
      if (cached) {
        applyResponse(cached);
        return;
      }
    }
    const seq = ++seqRef.current;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setLoading(true);
    setError('');
    try {
      const res = await fetch(
        `/api/studio/equipment?kind=${encodeURIComponent(kind)}&q=${encodeURIComponent(q)}&limit=120`,
        { signal: controller.signal, cache: 'no-store', credentials: 'same-origin' },
      );
      const data = (await res.json().catch(() => null)) as GearResponse | null;
      if (seq !== seqRef.current) return;
      if (!res.ok || !data || data.ok === false || !Array.isArray(data.items)) {
        setOnline(null);
        setError(
          (data && typeof data.error === 'string' && data.error) ||
            '器材库暂时不可用，可直接输入',
        );
        return;
      }
      cacheRef.current.set(key, data);
      applyResponse(data);
    } catch (err) {
      if (seq !== seqRef.current) return;
      if (err instanceof DOMException && err.name === 'AbortError') return;
      setOnline(null);
      setError('器材库暂时不可用，可直接输入');
    } finally {
      if (seq === seqRef.current) setLoading(false);
    }
  };

  useEffect(() => {
    void load('', false);
    return () => {
      seqRef.current += 1;
      abortRef.current?.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!open) return;
    const q = query.trim();
    if (q === lastRequestedRef.current) return;
    const timer = window.setTimeout(() => {
      void load(q, false);
    }, 180);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, query]);

  // Online catalogues may still be warming up: retry gently (2s → 4s → 8s)
  // while this modal section stays mounted, without ever blocking the form.
  useEffect(() => {
    if (online?.status !== 'loading') {
      retriesRef.current = 0;
      return;
    }
    if (retriesRef.current >= 3) return;
    const delay = [2000, 4000, 8000][retriesRef.current];
    const timer = window.setTimeout(() => {
      retriesRef.current += 1;
      setRetryTick((n) => n + 1);
      void load(queryRef.current.trim(), true);
    }, delay);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [online?.status, retryTick]);

  const handleComboChange = (next: string) => {
    // Typing or picking an item by hand counts as a manual value: never
    // overwrite it with an alias-normalised catalogue name.
    manualRef.current = true;
    manualValueRef.current = next;
    onChange(next);
  };

  // A parent-driven value change (EXIF parsed, record switched, field reset)
  // is not a manual edit, so alias canonicalisation may run again.
  useEffect(() => {
    if (manualRef.current && manualValueRef.current !== value) {
      manualRef.current = false;
      manualValueRef.current = null;
    }
  }, [value]);

  // Alias canonicalisation: EXIF / old records may spell "Nikon Z 8" while the
  // catalogue item is "Nikon Z8" (or a lens alias omits the brand). Once the
  // (re)loaded catalogue contains an alias match, normalise the untouched field
  // to the canonical item name so saving/usedCount stays unified.
  useEffect(() => {
    if (manualRef.current) return;
    const current = value.trim();
    if (!current) return;
    const matched = items.find((item) => gearItemMatches(item, current));
    if (matched && matched.name !== value) {
      onChangeRef.current(matched.name);
    }
  }, [items, value]);

  const handleOpenChange = (next: boolean) => {
    setOpen(next);
    if (!next) return;
    setQuery('');
    if (error) {
      void load('', true);
    } else if (lastRequestedRef.current && lastRequestedRef.current !== '') {
      void load('', false);
    }
  };

  const qTrim = query.trim();
  const options = useMemo<ComboOption[]>(() => {
    const qLower = qTrim.toLowerCase();
    const qCompact = compactGearText(qTrim);
    const source = qLower
      ? items.filter((item) =>
          `${item.name} ${item.brand ?? ''}`.toLowerCase().includes(qLower) ||
          [item.name, ...(Array.isArray(item.aliases) ? item.aliases : [])].some((name) =>
            compactGearText(name).includes(qCompact),
          ),
        )
      : items;
    const current = value.trim();
    const currentMatch = current ? items.find((item) => gearItemMatches(item, current)) : undefined;
    const list: ComboOption[] = [];
    const seen = new Set<string>();
    const push = (item: GearItem, group: string) => {
      const name = (item.name || '').trim();
      if (!name || seen.has(name)) return;
      seen.add(name);
      const used = Number(item.usedCount || 0);
      const year = item.year === undefined || item.year === null ? '' : String(item.year);
      const meta =
        used > 0
          ? `已用 ${used} 次`
          : [item.brand, year].filter(Boolean).join(' · ') || undefined;
      list.push({
        key: item.id || `${group}|${name}`,
        value: name,
        label: name,
        meta,
        metaAccent: used > 0,
        selected: item === currentMatch,
        group,
      });
    };
    source.filter((item) => Number(item.usedCount || 0) > 0).forEach((item) => push(item, '我的常用'));
    source.filter((item) => !(Number(item.usedCount || 0) > 0)).forEach((item) => push(item, '常用器材'));
    // Only an unmatched value gets a pinned "当前输入" row; an alias match is
    // already represented (and highlighted) by its catalogue item.
    if (!qLower && current && !currentMatch) {
      list.unshift({
        key: `current:${current}`,
        value: current,
        label: current,
        meta: '当前输入',
        group: '当前输入',
      });
    }
    return list;
  }, [items, qTrim, value]);

  const footer = (
    <div className="gear-combo-status">
      {error ? (
        <>
          <span>{error}</span>
          <button
            type="button"
            className="gear-combo-retry"
            onClick={() => void load(queryRef.current.trim(), true)}
          >
            重试
          </button>
        </>
      ) : online?.status === 'loading' ? (
        <span className="gear-combo-online">
          <LoaderCircle size={11} className="spin" aria-hidden="true" />
          在线同步中…
        </span>
      ) : online?.status === 'error' ? (
        <span>在线来源暂不可用，使用本地列表</span>
      ) : (
        <span>LensDB × Camera Database</span>
      )}
      {loading ? <span className="gear-combo-search">检索中…</span> : null}
    </div>
  );

  return (
    <div className="form-field">
      <label htmlFor={id}>{label}</label>
      <ComboSelect
        id={id}
        value={value}
        onChange={handleComboChange}
        options={options}
        open={open}
        onOpenChange={handleOpenChange}
        query={query}
        onQueryChange={setQuery}
        placeholder={placeholder}
        emptyText={qTrim ? '没有匹配的器材' : '暂无常用器材，可直接输入'}
        loading={loading && options.length === 0 && !error}
        loadingText="正在读取器材…"
        footer={footer}
        listLabel={`${label}列表`}
        toggleLabel={`${label}列表`}
      />
    </div>
  );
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
  placeSuggestions,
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
  const [storyOpen, setStoryOpen] = useState(Boolean(editing?.note));
  const [custom, setCustom] = useState(() => ({ ...INITIAL_CUSTOM }));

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

  /* ---- Online geography / place tags / online species lookup -------------- */
  const [geoProvinces, setGeoProvinces] = useState<GeoProvinceOption[]>(() =>
    PROVINCES.map((name) => ({ name })),
  );
  const [provinceSource, setProvinceSource] = useState<
    'online' | 'cache' | 'bundled' | 'local' | null
  >(null);
  const [provinceOpen, setProvinceOpen] = useState(false);
  const [provinceQuery, setProvinceQuery] = useState('');
  const [cityOptions, setCityOptions] = useState<GeoCityOption[]>([]);
  const [citySource, setCitySource] = useState<'online' | 'cache' | 'bundled' | 'local' | ''>('');
  const [cityNotice, setCityNotice] = useState('');
  const [cityProvinceLabel, setCityProvinceLabel] = useState('');
  const [cityLoadedFor, setCityLoadedFor] = useState('');
  const [cityLoading, setCityLoading] = useState(false);
  const [autoCoords, setAutoCoords] = useState<{ latitude: string; longitude: string } | null>(
    null,
  );
  const [serverPlaces, setServerPlaces] = useState<PlaceSuggestion[]>([]);
  const [onlineQuery, setOnlineQuery] = useState('');
  const [onlineStatus, setOnlineStatus] = useState<'idle' | 'loading' | 'done' | 'error'>('idle');
  const [onlineCandidates, setOnlineCandidates] = useState<OnlineCandidate[]>([]);
  const [onlineError, setOnlineError] = useState('');
  const [onlineRetryKey, setOnlineRetryKey] = useState(0);
  const [onlineDetailId, setOnlineDetailId] = useState<number | null>(null);
  const [onlineDetailLoading, setOnlineDetailLoading] = useState(false);
  const [onlineDetailError, setOnlineDetailError] = useState('');
  const [onlineInfo, setOnlineInfo] = useState<OnlineSpeciesInfo | null>(null);
  const onlineDetailSeqRef = useRef(0);
  const onlineDetailAbortRef = useRef<AbortController | null>(null);
  const gearCacheRef = useRef<Map<string, GearResponse>>(new Map());
  const speciesQueryRef = useRef(speciesQuery);
  speciesQueryRef.current = speciesQuery;

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saveError, setSaveError] = useState('');
  const [saving, setSaving] = useState(false);

  const previewUrl = photo?.previewUrl ?? (editing ? existingPhotoUrl ?? '' : '');
  const hasPhoto = Boolean(photo || editing);
  const previewWidth = photo?.width ?? editing?.image.width;
  const previewHeight = photo?.height ?? editing?.image.height;
  const previewPortrait = Boolean(previewWidth && previewHeight && previewHeight > previewWidth);
  const selectedSpecies = allSpecies.find((bird) => bird.id === speciesId);

  const filteredSpecies = useMemo(() => {
    const q = speciesQuery.trim().toLowerCase();
    if (!q) return allSpecies.slice(0, 8);
    return allSpecies
      .filter((bird) =>
        [bird.name, bird.englishName, bird.latinName, bird.order, bird.family]
          .join(' ')
          .toLowerCase()
          .includes(q),
      )
      .slice(0, 12);
  }, [allSpecies, speciesQuery]);

  /* ---- Derived location / tag / online state ------------------------------ */
  const provinceNorm = normalizeProvinceName(province);
  const filteredProvinces = useMemo(() => {
    const rawQuery = provinceQuery.trim();
    if (!rawQuery) return geoProvinces;
    const lower = rawQuery.toLowerCase();
    const normalized = normalizeProvinceName(rawQuery);
    return geoProvinces.filter((item) => {
      const full = item.fullName || item.name;
      return (
        item.name.toLowerCase().includes(lower) ||
        full.toLowerCase().includes(lower) ||
        normalizeProvinceName(item.name).includes(normalized) ||
        normalizeProvinceName(full).includes(normalized)
      );
    });
  }, [geoProvinces, provinceQuery]);
  const provinceComboOptions = useMemo<ComboOption[]>(
    () =>
      filteredProvinces.map((item) => ({
        key: item.name,
        value: item.name,
        label: item.name,
        meta: item.fullName && item.fullName !== item.name ? item.fullName : undefined,
      })),
    [filteredProvinces],
  );
  const provinceSourceLabel =
    provinceSource === 'online'
      ? '联网'
      : provinceSource === 'cache'
        ? '缓存'
        : provinceSource === 'bundled'
          ? '本地备用'
          : '本地';
  const cityOptionsForCurrent = useMemo(
    () => (provinceNorm && cityLoadedFor === provinceNorm ? cityOptions : []),
    [provinceNorm, cityLoadedFor, cityOptions],
  );
  const cityFilterText = city.trim();
  const visibleCities = useMemo(() => {
    if (!cityOptionsForCurrent.length) return [];
    if (!cityFilterText) return cityOptionsForCurrent;
    const raw = cityFilterText.toLowerCase();
    const normalized = normalizeCityName(cityFilterText).toLowerCase();
    return cityOptionsForCurrent.filter((item) => {
      const name = item.name.toLowerCase();
      const full = (item.fullName || '').toLowerCase();
      if (name.includes(raw) || full.includes(raw)) return true;
      return Boolean(
        normalized &&
          (normalizeCityName(item.name).toLowerCase().includes(normalized) ||
            normalizeCityName(item.fullName || item.name)
              .toLowerCase()
              .includes(normalized)),
      );
    });
  }, [cityOptionsForCurrent, cityFilterText]);
  const localCity = useMemo(() => findCity(province, city), [province, city]);
  const matchedCity = useMemo(() => {
    if (!city.trim()) return undefined;
    const raw = city.trim();
    const normalized = normalizeCityName(raw);
    return cityOptionsForCurrent.find(
      (item) =>
        item.name === raw ||
        (item.fullName && item.fullName === raw) ||
        normalizeCityName(item.name) === normalized ||
        (item.fullName && normalizeCityName(item.fullName) === normalized),
    );
  }, [city, cityOptionsForCurrent]);
  const cityRecognized = Boolean(city.trim() && (matchedCity || localCity));

  const allPlaces = useMemo(
    () => mergePlaces(placeSuggestions, serverPlaces),
    [placeSuggestions, serverPlaces],
  );
  const cityTagPlaces = useMemo(() => {
    if (!provinceNorm || !city.trim() || !cityRecognized) return [];
    const cityNorm = normalizeCityName(city);
    return allPlaces
      .filter(
        (place) =>
          normalizeProvinceName(place.province) === provinceNorm &&
          normalizeCityName(place.city) === cityNorm,
      )
      .sort(
        (a, b) =>
          (b.uses ?? 0) - (a.uses ?? 0) ||
          (b.lastUsedAt ?? 0) - (a.lastUsedAt ?? 0) ||
          a.site.localeCompare(b.site, 'zh-CN'),
      );
  }, [allPlaces, provinceNorm, city, cityRecognized]);
  const siteTrimmed = site.trim();
  const visiblePlaceTags = useMemo(() => {
    if (!siteTrimmed) return cityTagPlaces;
    return cityTagPlaces
      .map((place) => ({ place, score: placeMatchScore(place.site, siteTrimmed) }))
      .filter((entry) => entry.score > 0)
      .sort(
        (a, b) =>
          b.score - a.score ||
          (b.place.uses ?? 0) - (a.place.uses ?? 0) ||
          (b.place.lastUsedAt ?? 0) - (a.place.lastUsedAt ?? 0) ||
          a.place.site.localeCompare(b.place.site, 'zh-CN'),
      )
      .slice(0, 10)
      .map((entry) => entry.place);
  }, [cityTagPlaces, siteTrimmed]);

  const hasAnyCoords = latitude.trim() !== '' || longitude.trim() !== '';
  const coordsAreAuto =
    autoCoords !== null &&
    latitude.trim() === autoCoords.latitude &&
    longitude.trim() === autoCoords.longitude;
  const speciesQueryTrimmed = speciesQuery.trim();
  const shouldSuggestSpecies =
    speciesOpen &&
    !customMode &&
    speciesQueryTrimmed.length >= 2 &&
    filteredSpecies.length === 0;
  const onlineIucnLabel =
    onlineInfo?.bird.iucn && (IUCN_CODES_ALL as string[]).includes(onlineInfo.bird.iucn)
      ? IUCN_LABEL[onlineInfo.bird.iucn as IucnCode]
      : '';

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

  /* ---- Online province list (fallback: bundled PROVINCES) ----------------- */
  useEffect(() => {
    const controller = new AbortController();
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch('/api/geo/provinces', {
          signal: controller.signal,
          cache: 'no-store',
          credentials: 'same-origin',
        });
        if (!res.ok) return;
        const data = await res.json().catch(() => null);
        if (cancelled || !data || data.ok === false || !Array.isArray(data.provinces)) return;
        const list: GeoProvinceOption[] = data.provinces
          .map((item: unknown) => {
            const raw = item as { name?: unknown; fullName?: unknown };
            return {
              name: typeof raw.name === 'string' ? raw.name : '',
              fullName: typeof raw.fullName === 'string' ? raw.fullName : undefined,
            };
          })
          .filter((item: GeoProvinceOption) => item.name);
        if (!list.length) return;
        setGeoProvinces(list);
        const source = data.source;
        setProvinceSource(
          source === 'online' || source === 'cache' || source === 'bundled' ? source : 'online',
        );
      } catch {
        // Offline / no Studio API: keep the bundled province list (PROVINCES).
      }
    })();
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, []);

  /* ---- Place memory (progressive enhancement) ----------------------------- */
  useEffect(() => {
    const controller = new AbortController();
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch('/api/studio/places', {
          signal: controller.signal,
          cache: 'no-store',
          credentials: 'same-origin',
        });
        if (!res.ok) return;
        const data = await res.json().catch(() => null);
        if (cancelled || !data || !Array.isArray(data.places)) return;
        setServerPlaces(data.places as PlaceSuggestion[]);
      } catch {
        // Place memory is optional; the modal works without it (or on static hosting).
      }
    })();
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, []);

  /* ---- Province → city list (online, debounce 350ms, local fallback) ------ */
  useEffect(() => {
    const rawProvince = province.trim();
    const norm = normalizeProvinceName(rawProvince);
    if (rawProvince.length < 2 || !norm) {
      setCityOptions([]);
      setCitySource('');
      setCityNotice('');
      setCityProvinceLabel('');
      setCityLoadedFor('');
      setCityLoading(false);
      return;
    }
    let cancelled = false;
    const controller = new AbortController();
    setCityLoading(true);
    const timer = window.setTimeout(async () => {
      const fallbackCities = (): GeoCityOption[] =>
        provinceCities(rawProvince).map((item) => ({
          name: item.name,
          fullName: item.fullName,
          adcode: item.adcode,
          center: item.center,
        }));
      try {
        const res = await fetch(`/api/geo/cities?province=${encodeURIComponent(rawProvince)}`, {
          signal: controller.signal,
          cache: 'no-store',
          credentials: 'same-origin',
        });
        const data = await res.json().catch(() => null);
        if (cancelled) return;
        if (data && data.ok !== false && Array.isArray(data.cities) && data.cities.length > 0) {
          const list: GeoCityOption[] = data.cities
            .map((item: unknown) => {
              const raw = item as {
                name?: unknown;
                fullName?: unknown;
                adcode?: unknown;
                center?: unknown;
              };
              const center =
                Array.isArray(raw.center) &&
                raw.center.length >= 2 &&
                typeof raw.center[0] === 'number' &&
                typeof raw.center[1] === 'number'
                  ? ([raw.center[0], raw.center[1]] as [number, number])
                  : undefined;
              return {
                name: typeof raw.name === 'string' ? raw.name : '',
                fullName: typeof raw.fullName === 'string' ? raw.fullName : undefined,
                adcode: typeof raw.adcode === 'string' ? raw.adcode : undefined,
                center,
              };
            })
            .filter((item: GeoCityOption) => item.name);
          if (!list.length) throw new Error('empty city list');
          setCityOptions(list);
          const src = data.source;
          setCitySource(
            src === 'online' || src === 'cache' || src === 'bundled' ? src : 'online',
          );
          setCityNotice(typeof data.warning === 'string' ? data.warning : '');
          setCityProvinceLabel(
            (typeof data.province?.fullName === 'string' && data.province.fullName) ||
              (typeof data.province?.name === 'string' && data.province.name) ||
              rawProvince,
          );
          setCityLoadedFor(norm);
          return;
        }
        const fallback = fallbackCities();
        setCityOptions(fallback);
        setCitySource('local');
        setCityNotice(
          data && data.ok === false && typeof data.error === 'string'
            ? `联网获取失败，已使用本地行政区划（${data.error}）`
            : '联网获取失败，已使用本地行政区划',
        );
        setCityProvinceLabel(provinceInfo(rawProvince)?.fullName || rawProvince);
        setCityLoadedFor(fallback.length ? norm : '');
      } catch (error) {
        if (cancelled || (error instanceof DOMException && error.name === 'AbortError')) return;
        const fallback = fallbackCities();
        setCityOptions(fallback);
        setCitySource('local');
        setCityNotice('联网获取失败，已使用本地行政区划');
        setCityProvinceLabel(provinceInfo(rawProvince)?.fullName || rawProvince);
        setCityLoadedFor(fallback.length ? norm : '');
      } finally {
        if (!cancelled) setCityLoading(false);
      }
    }, 350);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [province]);

  /* ---- Auto reference coordinates ----------------------------------------- *
   * Only fill when both lat/lng are empty or still hold our own previous
   * reference values. EXIF GPS and manual coordinates are never overwritten.
   * ------------------------------------------------------------------------- */
  useEffect(() => {
    const q = city.trim();
    const qNorm = normalizeCityName(q);
    const optionCenter = q
      ? cityOptionsForCurrent.find(
          (item) =>
            item.name === q ||
            (item.fullName && item.fullName === q) ||
            normalizeCityName(item.name) === qNorm ||
            (item.fullName && normalizeCityName(item.fullName) === qNorm),
        )?.center
      : undefined;
    const center = optionCenter ?? (q ? findCity(province, q)?.center : undefined);
    const latNow = latitude.trim();
    const lngNow = longitude.trim();
    const autoCurrent =
      autoCoords !== null && latNow === autoCoords.latitude && lngNow === autoCoords.longitude;
    if (!center) {
      // Reference coords from a previous city must not linger after the city
      // is cleared / no longer recognised. Manual or EXIF coords are untouched.
      if (autoCurrent) {
        setLatitude('');
        setLongitude('');
        setAutoCoords(null);
      }
      return;
    }
    if (!((latNow === '' && lngNow === '') || autoCurrent)) return;
    const nextLatitude = center[1].toFixed(5);
    const nextLongitude = center[0].toFixed(5);
    if (autoCurrent && latNow === nextLatitude && lngNow === nextLongitude) return;
    setLatitude(nextLatitude);
    setLongitude(nextLongitude);
    setAutoCoords({ latitude: nextLatitude, longitude: nextLongitude });
    setGpsFromExif(false);
    clearError('coords');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [city, province, cityOptionsForCurrent]);

  /* ---- Online bird suggestions (only when local catalogue has no match) --- */
  useEffect(() => {
    onlineDetailSeqRef.current += 1;
    setOnlineDetailLoading(false);
    setOnlineDetailError('');
    setOnlineDetailId(null);
    if (!shouldSuggestSpecies) {
      setOnlineStatus('idle');
      setOnlineCandidates([]);
      setOnlineError('');
      setOnlineQuery('');
      return;
    }
    const q = speciesQueryTrimmed;
    setOnlineStatus('loading');
    setOnlineCandidates([]);
    setOnlineError('');
    setOnlineQuery(q);
    const controller = new AbortController();
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        const res = await fetch(`/api/species/online/suggest?q=${encodeURIComponent(q)}`, {
          signal: controller.signal,
          cache: 'no-store',
          credentials: 'same-origin',
        });
        const data = await res.json().catch(() => null);
        if (cancelled) return;
        if (data && data.ok === true && Array.isArray(data.candidates)) {
          setOnlineCandidates(data.candidates as OnlineCandidate[]);
          setOnlineStatus('done');
        } else {
          setOnlineCandidates([]);
          setOnlineError(
            (data && typeof data.error === 'string' && data.error) || '联网查询失败，请稍后重试',
          );
          setOnlineStatus('error');
        }
      } catch (error) {
        if (cancelled || (error instanceof DOMException && error.name === 'AbortError')) return;
        setOnlineCandidates([]);
        setOnlineError('联网查询失败，请检查网络后重试');
        setOnlineStatus('error');
      }
    }, 450);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [shouldSuggestSpecies, speciesQueryTrimmed, onlineRetryKey]);

  useEffect(() => {
    return () => {
      onlineDetailSeqRef.current += 1;
      onlineDetailAbortRef.current?.abort();
    };
  }, []);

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
          setAutoCoords(null);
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
    setOnlineInfo(null);
    setOnlineDetailError('');
    onlineDetailSeqRef.current += 1;
    clearError('species');
  };

  const enterCustomMode = (suggestedName = '') => {
    setCustom({ ...INITIAL_CUSTOM, name: suggestedName.trim() });
    setOnlineInfo(null);
    setOnlineDetailError('');
    onlineDetailSeqRef.current += 1;
    setCustomMode(true);
    setSpeciesOpen(false);
    setSpeciesId('');
    clearError('species');
  };

  const resetCustomDraft = (name = '') => {
    setCustom({ ...INITIAL_CUSTOM, name: name.trim() });
  };

  /** Leave the custom/online panel and go back to the catalogue picker (or requery online). */
  const handleBackToPicker = () => {
    const wasOnline = onlineInfo !== null;
    const restoreQuery = wasOnline
      ? onlineQuery || onlineInfo?.bird.name || ''
      : (initialBird?.name ?? '');
    onlineDetailSeqRef.current += 1;
    onlineDetailAbortRef.current?.abort();
    setCustomMode(false);
    setOnlineInfo(null);
    setOnlineDetailError('');
    setOnlineDetailLoading(false);
    setOnlineDetailId(null);
    setSpeciesId(wasOnline ? '' : (initialBird?.id ?? ''));
    setSpeciesQuery(restoreQuery);
    if (wasOnline) {
      resetCustomDraft();
      setSpeciesOpen(true);
    }
    clearError('species');
  };

  const applyCityChip = (item: GeoCityOption) => {
    // Auto reference coords are filled by the city→center effect once the value
    // is an exact match; it never overwrites EXIF GPS or manual coordinates.
    setCity(item.name);
    clearError('city');
  };

  const applyPlaceTag = (place: PlaceSuggestion) => {
    setSite(place.site);
    clearError('site');
    const latNow = latitude.trim();
    const lngNow = longitude.trim();
    const autoCurrent =
      autoCoords !== null && latNow === autoCoords.latitude && lngNow === autoCoords.longitude;
    if ((latNow === '' && lngNow === '') || autoCurrent) {
      if (
        typeof place.latitude === 'number' &&
        Number.isFinite(place.latitude) &&
        typeof place.longitude === 'number' &&
        Number.isFinite(place.longitude)
      ) {
        const nextLatitude = place.latitude.toFixed(5);
        const nextLongitude = place.longitude.toFixed(5);
        setLatitude(nextLatitude);
        setLongitude(nextLongitude);
        setAutoCoords({ latitude: nextLatitude, longitude: nextLongitude });
        setGpsFromExif(false);
        clearError('coords');
      }
    }
    if (
      altitude.trim() === '' &&
      typeof place.altitude === 'number' &&
      Number.isFinite(place.altitude)
    ) {
      setAltitude(String(place.altitude));
    }
  };

  const chooseOnlineCandidate = async (candidate: OnlineCandidate) => {
    if (onlineDetailLoading) return;
    const qAtClick = speciesQueryRef.current.trim();
    onlineDetailAbortRef.current?.abort();
    const controller = new AbortController();
    onlineDetailAbortRef.current = controller;
    const seq = ++onlineDetailSeqRef.current;
    setOnlineDetailId(candidate.taxonId);
    setOnlineDetailError('');
    setOnlineDetailLoading(true);
    try {
      const res = await fetch(`/api/species/online/detail?taxonId=${candidate.taxonId}`, {
        signal: controller.signal,
        cache: 'no-store',
        credentials: 'same-origin',
      });
      const data = await res.json().catch(() => null);
      if (seq !== onlineDetailSeqRef.current) return;
      if (!res.ok || !data || data.ok === false || !data.bird) {
        setOnlineDetailError(
          (data && typeof data.error === 'string' && data.error) ||
            '未能获取该鸟种的详细资料，请稍后重试',
        );
        return;
      }
      if (speciesQueryRef.current.trim() !== qAtClick) return;
      const bird = data.bird as OnlineBirdPayload;
      const provenance = (data.provenance || {}) as OnlineProvenance;
      const iucnRaw = typeof bird.iucn === 'string' ? bird.iucn : '';
      const iucn = (IUCN_CODES_ALL as string[]).includes(iucnRaw)
        ? (iucnRaw as IucnCode)
        : 'NE';
      setCustom({
        name: (bird.name || candidate.name || '').trim(),
        englishName: (bird.englishName || candidate.englishName || '').trim(),
        latinName: (bird.latinName || candidate.latinName || '').trim(),
        order: (bird.order || '').trim(),
        family: (bird.family || '').trim(),
        residency: (bird.residency || '待核实').trim() || '待核实',
        protection: (bird.protection || '').trim(),
        iucn,
        endemic: Boolean(bird.endemic),
        length: (bird.length || '—').trim() || '—',
        habitat: (bird.habitat || '—').trim() || '—',
        description: (bird.description || '').trim(),
      });
      setOnlineInfo({
        taxonId: candidate.taxonId,
        bird,
        provenance,
        sourceUrl: typeof data.sourceUrl === 'string' ? data.sourceUrl : provenance.url,
        cached: Boolean(data.cached),
      });
      setCustomMode(true);
      setSpeciesOpen(false);
      setSpeciesId('');
      setOnlineDetailError('');
      clearError('species');
    } catch (error) {
      if (seq !== onlineDetailSeqRef.current) return;
      if (error instanceof DOMException && error.name === 'AbortError') return;
      setOnlineDetailError('联网获取鸟种资料失败，请检查网络后重试');
    } finally {
      if (seq === onlineDetailSeqRef.current) {
        setOnlineDetailLoading(false);
      }
    }
  };

  const retryOnlineDetail = () => {
    const candidate = onlineCandidates.find((item) => item.taxonId === onlineDetailId);
    if (candidate) void chooseOnlineCandidate(candidate);
  };

  /** Best-effort: remember this location after every successful save (remote or sample override). */
  const rememberPlace = async (location: SightingLocation) => {
    try {
      const res = await fetch('/api/studio/places', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ location }),
      });
      if (!res.ok) return;
      const data = await res.json().catch(() => null);
      if (data && Array.isArray(data.places)) {
        setServerPlaces(data.places as PlaceSuggestion[]);
      } else {
        setServerPlaces((prev) => mergePlaces(prev, [location as PlaceSuggestion]));
      }
    } catch {
      // Place memory is a nice-to-have; never fail a saved record because of it.
    }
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
    if (note.length > 600) nextErrors.note = '备注请控制在 600 字以内';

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
        order: custom.order.trim() || '—',
        family: custom.family.trim() || '—',
        residency: custom.residency,
        iucn: custom.iucn,
        protection: custom.protection || undefined,
        endemic: custom.endemic,
        length: custom.length.trim() || '—',
        habitat: custom.habitat.trim() || '—',
    description: custom.description.trim() || '暂无简介。',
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
      title: '',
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
      // Best-effort place memory; the server also records remote saves itself.
      await rememberPlace(draft.location);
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
            {editing ? `编辑照片 · No. ${editing.catalogNo}` : `新照片 · No. ${nextCatalogNo}`}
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
                  <h3>上传照片</h3>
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
                      正在读取照片…
                    </div>
                  )}
                  {dragActive && !photoBusy && (
                    <div className="record-preview-overlay">松开以更换照片</div>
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
                  <strong>{photoBusy ? '正在处理照片…' : dragActive ? '松开以添加照片' : '拖入照片，或点击选择'}</strong>
                  <span>支持 JPG、PNG、WebP、HEIC</span>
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
                        : '自动读取 EXIF'}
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
                    ? '时间、地点与参数已自动填入，可修改。'
                    : exifStatus === 'none'
                      ? '可在「拍摄参数」中补充。'
                      : '上传后自动读取时间、地点与参数。'}
                </p>
              </div>

              <div className="record-privacy">
                <ShieldCheck size={18} aria-hidden="true" />
                <p>
                  <strong>保存后公开可见</strong>
                  照片与参数会在图鉴和地图中公开显示。
                </p>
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
                    {storyOpen ? '收起拍摄备注' : '添加拍摄备注（选填）'}
                    <ChevronDown size={15} className="story-toggle-chevron" aria-hidden="true" />
                  </button>
                </div>
                {storyOpen && (
                  <div className="story-fields form-field--full" id="record-story-fields">
                    <div className="form-field form-field--full">
                      <div className="form-label-row">
                        <label htmlFor="record-note">备注 <small>选填</small></label>
                        <span className="char-count">{note.length} / 600</span>
                      </div>
                      <textarea
                        id="record-note"
                        rows={3}
                        value={note}
                        onChange={(event) => setNote(event.target.value)}
                        maxLength={600}
                        placeholder="记录拍摄时的天气、光线或场景。"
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
                <h3 id="form-species-title">鸟种</h3>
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
                                <span>{bird.order || bird.family || '—'}</span>
                                  {bird.protection && <small>{bird.protection}</small>}
                                </span>
                              </button>
                            ))
                          ) : (
                            <div className="species-option-empty">
                              图鉴中还没有找到“{speciesQuery}”
                            </div>
                          )}
                          {shouldSuggestSpecies ? (
                            <div className="species-online" aria-live="polite">
                              <div className="species-online-head">
                                <Globe size={13} aria-hidden="true" />
                                <span>从网络获取 · iNaturalist</span>
                              </div>
                              {onlineQuery === speciesQueryTrimmed &&
                              onlineStatus === 'done' ? (
                                onlineCandidates.length > 0 ? (
                                  <div className="species-online-candidates">
                                    {onlineCandidates.map((candidate) => (
                                      <button
                                        key={candidate.taxonId}
                                        type="button"
                                        role="option"
                                        aria-selected={false}
                                        className="species-option-online"
                                        disabled={onlineDetailLoading}
                                        onClick={() => void chooseOnlineCandidate(candidate)}
                                      >
                                        <span className="species-option-main">
                                          <strong>{candidate.name}</strong>
                                          <small>
                                            {candidate.englishName || '—'} ·{' '}
                                            <em>{candidate.latinName || '—'}</em>
                                          </small>
                                        </span>
                                        <span className="species-option-meta">
                                          <span>iNaturalist</span>
                                          {typeof candidate.observations === 'number' ? (
                                            <small>
                                              {candidate.observations.toLocaleString('zh-CN')} 次观测
                                            </small>
                                          ) : null}
                                        </span>
                                      </button>
                                    ))}
                                  </div>
                                ) : (
                                  <div className="species-online-empty">
                                    没有找到匹配的鸟类；可换个名称或手动新建。
                                  </div>
                                )
                              ) : onlineQuery === speciesQueryTrimmed &&
                                onlineStatus === 'error' ? (
                                <div className="species-online-error" role="alert">
                                  <AlertCircle size={14} aria-hidden="true" />
                                  <span>{onlineError || '联网查询失败，请稍后重试'}</span>
                                  <button
                                    type="button"
                                    className="species-online-retry"
                                    onClick={() => setOnlineRetryKey((key) => key + 1)}
                                  >
                                    <RefreshCw size={12} aria-hidden="true" />
                                    重试
                                  </button>
                                </div>
                              ) : (
                                <div className="species-online-loading" role="status">
                                  <LoaderCircle size={14} className="spin" aria-hidden="true" />
                                  正在查询鸟类资料…
                                </div>
                              )}
                              {onlineDetailLoading ? (
                                <div className="species-online-loading" role="status">
                                  <LoaderCircle size={14} className="spin" aria-hidden="true" />
                                  正在获取详情…
                                </div>
                              ) : null}
                              {onlineDetailError ? (
                                <div className="species-online-error" role="alert">
                                  <AlertCircle size={14} aria-hidden="true" />
                                  <span>{onlineDetailError}</span>
                                  {onlineDetailId != null ? (
                                    <button
                                      type="button"
                                      className="species-online-retry"
                                      onClick={retryOnlineDetail}
                                    >
                                      <RefreshCw size={12} aria-hidden="true" />
                                      重试
                                    </button>
                                  ) : null}
                                </div>
                              ) : null}
                              <p className="species-online-foot">
                                来源 iNaturalist / IUCN Red List，保存前请核对。
                              </p>
                            </div>
                          ) : null}
                          <button
                            type="button"
                            className="species-option-custom"
                            onClick={() => enterCustomMode(speciesQuery)}
                          >
                            <Plus size={15} aria-hidden="true" />
                            没有找到？手动新建鸟种“{speciesQuery.trim() || '新鸟种'}”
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
                        搜索 {allSpecies.length} 种鸟类，Enter 选择第一项。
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
                        <small>
                          {selectedSpecies.order} · {selectedSpecies.family}
                        </small>
                    </div>
                  )}
                </div>
              ) : (
                <div className="custom-species-panel">
                  <div className="custom-species-head">
                    <div>
                      <strong>新建鸟种档案</strong>
                      <span>保存后加入图鉴</span>
                    </div>
                    <button
                      type="button"
                      className="text-btn"
                      onClick={handleBackToPicker}
                    >
                      返回从图鉴选择
                    </button>
                  </div>
                  {onlineInfo ? (
                    <div className="online-species-provenance" role="note">
                      <div className="online-provenance-head">
                        <strong>
                          <Globe size={14} aria-hidden="true" />
                          已从 iNaturalist 自动填入
                          {onlineInfo.cached ? <small>（缓存）</small> : null}
                        </strong>
                        <button
                          type="button"
                          className="text-btn online-requery-btn"
                          onClick={handleBackToPicker}
                        >
                          <RefreshCw size={12} aria-hidden="true" />
                          重新联网查询
                        </button>
                      </div>
                      <p className="online-provenance-title">
                        {onlineInfo.bird.name}
                        {onlineInfo.bird.englishName ? ` · ${onlineInfo.bird.englishName}` : ''}
                        {onlineInfo.bird.latinName ? (
                          <>
                            {' '}
                            · <em>{onlineInfo.bird.latinName}</em>
                          </>
                        ) : null}
                      </p>
                      <p className="online-provenance-meta">
                        <a
                          href={
                            onlineInfo.sourceUrl ||
                            onlineInfo.provenance.url ||
                            `https://www.inaturalist.org/taxa/${onlineInfo.taxonId}`
                          }
                          target="_blank"
                          rel="noreferrer noopener"
                        >
                          iNaturalist 物种页
                          <ExternalLink size={11} aria-hidden="true" />
                        </a>
                        {onlineInfo.provenance.wikipediaUrl ? (
                          <a
                            href={onlineInfo.provenance.wikipediaUrl}
                            target="_blank"
                            rel="noreferrer noopener"
                          >
                            维基百科
                            <ExternalLink size={11} aria-hidden="true" />
                          </a>
                        ) : null}
                        <span>
                          IUCN：{onlineInfo.bird.iucn || 'NE'}
                          {onlineIucnLabel ? ` · ${onlineIucnLabel}` : ''}
                          {onlineInfo.provenance.iucnAuthority
                            ? `（${onlineInfo.provenance.iucnAuthority}）`
                            : ''}
                        </span>
                        {typeof onlineInfo.provenance.observations === 'number' ? (
                          <span>
                            iNaturalist 观测{' '}
                            {onlineInfo.provenance.observations.toLocaleString('zh-CN')} 次
                          </span>
                        ) : null}
                        {onlineInfo.provenance.retrievedAt ? (
                          <span>抓取时间：{onlineInfo.provenance.retrievedAt.slice(0, 10)}</span>
                        ) : null}
                      </p>
                      <p className="online-provenance-warning">
                        <AlertCircle size={13} aria-hidden="true" />
                        居留型、保护级别、体长与栖息地来源未提供，已标为“待核实”/
                        “—”，请核对；保存后写入图鉴并随照片同步。
                      </p>
                    </div>
                  ) : null}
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
                        {custom.protection &&
                        !['国家一级', '国家二级', '三有保护动物'].includes(custom.protection) ? (
                          <option value={custom.protection}>{custom.protection}</option>
                        ) : null}
                      </select>
                    </div>
                    <div className="form-field">
                      <label htmlFor="custom-iucn">IUCN 等级</label>
                      <select
                        id="custom-iucn"
                        value={custom.iucn}
                        onChange={(event) =>
                          setCustom((prev) => ({ ...prev, iucn: event.target.value as IucnCode }))
                        }
                      >
                        {IUCN_CODES_ALL.map((code) => (
                          <option key={code} value={code}>
                            {code} · {IUCN_LABEL[code]}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="form-field">
                      <label htmlFor="custom-order">目</label>
                      <input
                        id="custom-order"
                        type="text"
                        value={custom.order}
                        onChange={(event) =>
                          setCustom((prev) => ({ ...prev, order: event.target.value }))
                        }
                        placeholder="例如：佛法僧目"
                      />
                    </div>
                    <div className="form-field">
                      <label htmlFor="custom-family">科</label>
                      <input
                        id="custom-family"
                        type="text"
                        value={custom.family}
                        onChange={(event) =>
                          setCustom((prev) => ({ ...prev, family: event.target.value }))
                        }
                        placeholder="例如：翠鸟科"
                      />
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
                    <div className="form-field custom-endemic-field">
                      <label className="custom-endemic-toggle" htmlFor="custom-endemic">
                        <input
                          id="custom-endemic"
                          type="checkbox"
                          checked={custom.endemic}
                          onChange={(event) =>
                            setCustom((prev) => ({ ...prev, endemic: event.target.checked }))
                          }
                        />
                        <span>中国特有鸟种</span>
                      </label>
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
                  <h3 id="form-location-title">拍摄地点</h3>
                </div>
              </div>

              <div className="form-grid form-grid--three">
                <div className={`form-field${errors.province ? ' has-error' : ''}`}>
                  <label htmlFor="record-province">
                    省份 / 地区 <em>*</em>
                  </label>
                  <ComboSelect
                    id="record-province"
                    value={province}
                    onChange={(next) => {
                      setProvince(next);
                      clearError('province');
                    }}
                    options={provinceComboOptions}
                    open={provinceOpen}
                    onOpenChange={(next) => {
                      setProvinceOpen(next);
                      if (next) setProvinceQuery('');
                    }}
                    query={provinceQuery}
                    onQueryChange={setProvinceQuery}
                    invalid={Boolean(errors.province)}
                    placeholder="例如：浙江"
                    listLabel="省份列表"
                    toggleLabel="省份列表"
                    emptyText="没有匹配的省份"
                    footer={<span>行政区划 · 阿里云 DataV（{provinceSourceLabel}）</span>}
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
                        setAutoCoords(null);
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
                        setAutoCoords(null);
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
                    坐标来自照片 EXIF，可手动修改。
                  </p>
                )}
              </div>

              {cityLoading || cityOptionsForCurrent.length > 0 || cityRecognized || coordsAreAuto ? (
                <div className="geo-assist" aria-label="地点快捷选择">
                  {cityLoading && cityOptionsForCurrent.length === 0 ? (
                    <div className="geo-city-panel geo-city-panel--loading" role="status">
                      <LoaderCircle size={14} className="spin" aria-hidden="true" />
                      正在获取 {cityProvinceLabel || province.trim()} 的城市…
                    </div>
                  ) : null}
                  {cityOptionsForCurrent.length > 0 ? (
                    <div className="geo-city-panel">
                      <div className="geo-panel-head">
                        <span className="geo-panel-title">
                          <MapPin size={13} aria-hidden="true" />
                          城市
                          <em>
                            {cityProvinceLabel || province.trim()} · {cityOptionsForCurrent.length}{' '}
                            个城市
                          </em>
                        </span>
                        <span className="geo-panel-source">
                          {citySource === 'online'
                            ? '阿里云 DataV · 联网'
                            : citySource === 'cache'
                              ? '阿里云 DataV · 缓存'
                              : citySource === 'bundled'
                                ? '本地备用数据'
                                : '本地行政区划'}
                        </span>
                      </div>
                      {visibleCities.length > 0 ? (
                        <div className="geo-city-chips">
                          {visibleCities.map((item) => {
                            const active = normalizeCityName(item.name) === normalizeCityName(city);
                            return (
                              <button
                                key={item.adcode || item.name}
                                type="button"
                                className={cx('geo-city-chip', active && 'is-active')}
                                aria-pressed={active}
                                title={item.fullName || item.name}
                                onClick={() => applyCityChip(item)}
                              >
                                {item.name}
                              </button>
                            );
                          })}
                        </div>
                      ) : (
                        <p className="geo-panel-empty">没有匹配的城市，可直接输入。</p>
                      )}
                      {cityNotice ? <p className="geo-panel-note">{cityNotice}</p> : null}
                    </div>
                  ) : null}

                  {cityRecognized ? (
                    <div className="place-tag-panel" aria-label="常用地点标签">
                      <div className="geo-panel-head">
                        <span className="geo-panel-title">
                          <MapPin size={13} aria-hidden="true" />
                          常用地点 · {matchedCity?.name || localCity?.name || city.trim()}
                          <em>（{cityTagPlaces.length}）</em>
                        </span>
                        {siteTrimmed ? (
                          <span className="geo-panel-source">{visiblePlaceTags.length} 个匹配</span>
                        ) : null}
                      </div>
                      {cityTagPlaces.length === 0 ? (
                        <p className="geo-panel-empty">保存地点后，这里会自动记住。</p>
                      ) : visiblePlaceTags.length > 0 ? (
                        <div className="place-tag-chips">
                          {visiblePlaceTags.map((place) => (
                            <button
                              key={placeKey(place)}
                              type="button"
                              className={cx(
                                'place-tag-chip',
                                place.site === site.trim() && 'is-active',
                              )}
                              title={
                                typeof place.uses === 'number' && place.uses > 0
                                  ? `已使用 ${place.uses} 次，点击回填地点`
                                  : '点击回填地点'
                              }
                              onClick={() => applyPlaceTag(place)}
                            >
                              <MapPin size={12} aria-hidden="true" />
                              <span>{place.site}</span>
                              {typeof place.uses === 'number' && place.uses > 0 ? (
                                <small>×{place.uses}</small>
                              ) : null}
                            </button>
                          ))}
                        </div>
                      ) : (
                        <p className="geo-panel-empty">没有匹配的地点；保存后会新增。</p>
                      )}
                    </div>
                  ) : null}

                  {coordsAreAuto ? (
                    <p className="geo-coords-hint geo-coords-hint--auto" role="status">
                      <Crosshair size={13} aria-hidden="true" />
                      已填入参考坐标（约），可修改或清空。
                    </p>
                  ) : hasAnyCoords && cityRecognized ? (
                    <p className="geo-coords-hint">
                      <ShieldCheck size={13} aria-hidden="true" />
                      不会覆盖已有 GPS / 手动坐标。
                    </p>
                  ) : null}
                </div>
              ) : null}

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
                  <small>珍稀或敏感鸟种可开启，详情中会模糊坐标。</small>
                </span>
              </label>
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
                  <h3 id="form-exif-title">拍摄参数 <small>选填</small></h3>
                </div>
                <ChevronDown
                  size={19}
                  className={cx('form-section-chevron', exifExpanded && 'is-open')}
                  aria-hidden="true"
                />
              </button>

              {exifExpanded && (
                <div className="exif-editor" id="record-exif-fields">
                  <div className="form-grid">
                    <GearField
                      kind="camera"
                      id="exif-camera"
                      label="机身"
                      value={exif.camera ?? ''}
                      onChange={(next) => setExifField('camera', next)}
                      placeholder="例如：Nikon Z8"
                      cacheRef={gearCacheRef}
                    />
                    <GearField
                      kind="lens"
                      id="exif-lens"
                      label="镜头"
                      value={exif.lens ?? ''}
                      onChange={(next) => setExifField('lens', next)}
                      placeholder="例如：NIKKOR Z 600mm f/4 TC VR S"
                      cacheRef={gearCacheRef}
                    />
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
                  ? '保存后立即更新公开内容。'
                  : '发布后公开展示。'}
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
