import type { SightingRecord } from './types';

export function cx(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(' ');
}

export function parseDateParts(value: string): {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
} {
  const [datePart = '2026-01-01', timePart = '00:00'] = value.split('T');
  const [year, month, day] = datePart.split('-').map(Number);
  const [hour, minute] = timePart.split(':').map(Number);
  return {
    year: year || 2026,
    month: month || 1,
    day: day || 1,
    hour: Number.isFinite(hour) ? hour : 0,
    minute: Number.isFinite(minute) ? minute : 0,
  };
}

export function toDate(value: string): Date {
  const p = parseDateParts(value);
  return new Date(p.year, p.month - 1, p.day, p.hour, p.minute);
}

export function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function formatDateDot(value: string): string {
  const { year, month, day } = parseDateParts(value);
  return `${year}.${pad2(month)}.${pad2(day)}`;
}

export function formatDateCN(value: string): string {
  const { year, month, day } = parseDateParts(value);
  return `${year}年${month}月${day}日`;
}

export function formatDateTimeCN(value: string): string {
  const { hour, minute } = parseDateParts(value);
  return `${formatDateCN(value)} ${pad2(hour)}:${pad2(minute)}`;
}

export function formatTime(value: string): string {
  const { hour, minute } = parseDateParts(value);
  return `${pad2(hour)}:${pad2(minute)}`;
}

export function formatInputDate(value: string): string {
  const { year, month, day } = parseDateParts(value);
  return `${year}-${pad2(month)}-${pad2(day)}`;
}

export function formatInputTime(value: string): string {
  const { hour, minute } = parseDateParts(value);
  return `${pad2(hour)}:${pad2(minute)}`;
}

export function combineDateTime(date: string, time: string): string {
  return `${date}T${time || '00:00'}`;
}

export function getSeason(value: string): string {
  const { month } = parseDateParts(value);
  if (month >= 3 && month <= 5) return '春';
  if (month >= 6 && month <= 8) return '夏';
  if (month >= 9 && month <= 11) return '秋';
  return '冬';
}

export function seasonSentence(value: string): string {
  const { month } = parseDateParts(value);
  if (month >= 3 && month <= 5) return '春季';
  if (month >= 6 && month <= 8) return '夏季';
  if (month >= 9 && month <= 11) return '秋季';
  return '冬季';
}

export function formatCoords(lat?: number, lng?: number, blurred = false): string {
  if (lat == null || lng == null || Number.isNaN(lat) || Number.isNaN(lng)) return '未记录坐标';
  const ns = lat >= 0 ? 'N' : 'S';
  const ew = lng >= 0 ? 'E' : 'W';
  return `${Math.abs(lat).toFixed(2)}°${ns}  ${Math.abs(lng).toFixed(2)}°${ew}${blurred ? ' · 已模糊' : ''}`;
}

export function formatFileSize(bytes?: number): string {
  if (!bytes || bytes <= 0) return '—';
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatMegapixels(width?: number, height?: number): string {
  if (!width || !height) return '—';
  return `${((width * height) / 1_000_000).toFixed(1)} MP`;
}

export function sortByDateDesc(records: SightingRecord[]): SightingRecord[] {
  return [...records].sort((a, b) => {
    if (a.date === b.date) return b.catalogNo.localeCompare(a.catalogNo);
    return a.date < b.date ? 1 : -1;
  });
}

export function nextCatalogNo(records: SightingRecord[]): string {
  const max = records.reduce((acc, r) => {
    const n = Number.parseInt(r.catalogNo, 10);
    return Number.isFinite(n) ? Math.max(acc, n) : acc;
  }, 0);
  return String(max + 1).padStart(3, '0');
}

export function shortLocation(province: string, city: string): string {
  return province === city ? city : `${province} · ${city}`;
}

export function stripSitePrefix(site: string): string {
  return site.replace(/^.*? · /, '');
}

export function pluralRecords(n: number): string {
  return `${n} 次相遇`;
}

export function stripProtectionSuffix(protection?: string): string {
  return protection ?? '';
}

export function weekdayCN(value: string): string {
  return ['周日', '周一', '周二', '周三', '周四', '周五', '周六'][toDate(value).getDay()];
}

export function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}

export function makeId(prefix: string): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function isValidLatLng(lat: number, lng: number): boolean {
  return Number.isFinite(lat) && Number.isFinite(lng) && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180;
}

export function cleanTags(input: string): string[] {
  return Array.from(
    new Set(
      input
        .split(/[,，、\s]+/u)
        .map((t) => t.trim().replace(/^#+/, ''))
        .filter(Boolean),
    ),
  ).slice(0, 8);
}
