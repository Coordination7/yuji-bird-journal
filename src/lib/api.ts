import type { BirdSpecies } from '../data/species';
import type { HomeSettings, SightingDraft, SightingRecord } from './types';
import { STATIC_SITE } from './site';
import { normalizeSiteConfig, type SiteConfig } from './siteConfig';

const BASE = import.meta.env.BASE_URL || './';
const API_ROOT = `${BASE.replace(/\/+$/, '')}/api`;

export class ApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

export interface SessionInfo {
  backend: boolean;
  admin: boolean;
}

export interface ContentPayload {
  sightings: SightingRecord[];
  species: BirdSpecies[];
  settings: { home: HomeSettings };
  site: SiteConfig;
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const isForm = typeof FormData !== 'undefined' && init.body instanceof FormData;
  const headers = new Headers(init.headers);
  if (init.body && !isForm && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  let response: Response;
  try {
    response = await fetch(`${API_ROOT}${path}`, {
      credentials: 'same-origin',
      cache: 'no-store',
      ...init,
      headers,
    });
  } catch {
    throw new ApiError('无法连接网站服务器，请检查网络后重试', 0);
  }
  if (response.status === 204) return undefined as T;
  const text = await response.text();
  let data: unknown = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
  }
  if (!response.ok) {
    const message =
      data && typeof data === 'object' && typeof (data as { error?: unknown }).error === 'string'
        ? (data as { error: string }).error
        : response.status === 401
          ? '请先登录管理员账号'
          : `请求失败（${response.status}）`;
    throw new ApiError(message, response.status);
  }
  if (data === null) throw new ApiError('服务器返回了无法识别的内容', response.status);
  return data as T;
}

export function normalizeImageUrl(url: string): string {
  if (!url) return '';
  if (/^(?:[a-z]+:)?\/\//i.test(url) || /^(?:data|blob):/i.test(url)) return url;
  // Allow synced records that stored `/uploads/...` as a root path.
  if (url.startsWith('/uploads/') && BASE !== '/') return `${BASE}${url.slice(1)}`;
  if (url.startsWith('/')) return url;
  return `${BASE}${url.replace(/^\.\//, '')}`;
}

function normalizeSighting(raw: SightingRecord): SightingRecord {
  return {
    ...raw,
    isSample: false,
    tags: Array.isArray(raw.tags) ? raw.tags : [],
    image: {
      small: normalizeImageUrl(raw.image.small),
      large: normalizeImageUrl(raw.image.large),
      width: raw.image.width || 1200,
      height: raw.image.height || 800,
    },
  };
}

export async function getSession(): Promise<SessionInfo> {
  if (STATIC_SITE) return { backend: false, admin: false };
  try {
    const data = await request<{ backend?: boolean; admin?: boolean }>('/session');
    if (!data || data.backend !== true) return { backend: false, admin: false };
    return { backend: true, admin: Boolean(data.admin) };
  } catch {
    return { backend: false, admin: false };
  }
}

function normalizeContent(raw: {
  sightings?: SightingRecord[];
  species?: BirdSpecies[];
  settings?: { home?: Partial<HomeSettings> };
  site?: unknown;
}): ContentPayload {
  const home = raw.settings?.home;
  return {
    sightings: Array.isArray(raw.sightings) ? raw.sightings.map(normalizeSighting) : [],
    species: Array.isArray(raw.species) ? raw.species : [],
    settings: {
      home: {
        heroRecordId: typeof home?.heroRecordId === 'string' ? home.heroRecordId : null,
        title: typeof home?.title === 'string' ? home.title : '',
        subtitle: typeof home?.subtitle === 'string' ? home.subtitle : '',
      },
    },
    site: normalizeSiteConfig(raw.site),
  };
}

async function getStaticContent(): Promise<ContentPayload> {
  try {
    const response = await fetch(`${BASE}api/content.json`, { cache: 'no-store' });
    if (response.status === 404) return normalizeContent({});
    if (!response.ok) throw new Error(`请求失败（${response.status}）`);
    return normalizeContent(await response.json());
  } catch (err) {
    if (err instanceof Error && err.message.startsWith('请求失败')) throw err;
    throw new Error('无法读取图鉴数据，请稍后刷新重试');
  }
}

export async function getContent(): Promise<ContentPayload> {
  if (STATIC_SITE) return getStaticContent();
  const raw = await request<{
    sightings?: SightingRecord[];
    species?: BirdSpecies[];
    settings?: { home?: Partial<HomeSettings> };
    site?: unknown;
  }>('/content');
  return normalizeContent(raw);
}

export async function loginAdmin(password: string): Promise<void> {
  await request('/admin/login', { method: 'POST', body: JSON.stringify({ password }) });
}

export async function logoutAdmin(): Promise<void> {
  await request('/admin/logout', { method: 'POST' });
}

function draftFormData(draft: SightingDraft): FormData {
  const form = new FormData();
  const { photo, ...data } = draft;
  form.append('data', JSON.stringify(data));
  if (photo) {
    form.append('full', photo.full, 'photo-full');
    form.append('thumb', photo.thumb, 'photo-thumb');
    form.append('meta', JSON.stringify({ width: photo.width, height: photo.height }));
  }
  return form;
}

export async function createSighting(draft: SightingDraft): Promise<SightingRecord> {
  if (!draft.photo) throw new ApiError('缺少照片，请重新选择一张照片', 400);
  const result = await request<{ sighting: SightingRecord }>('/admin/sightings', {
    method: 'POST',
    body: draftFormData(draft),
  });
  return normalizeSighting(result.sighting);
}

export async function updateSighting(id: string, draft: SightingDraft): Promise<SightingRecord> {
  const result = await request<{ sighting: SightingRecord }>(
    `/admin/sightings/${encodeURIComponent(id)}`,
    { method: 'PUT', body: draftFormData(draft) },
  );
  return normalizeSighting(result.sighting);
}

export async function deleteSighting(id: string): Promise<void> {
  await request<void>(`/admin/sightings/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

export async function updateHomeSettings(settings: HomeSettings): Promise<HomeSettings> {
  const result = await request<{ settings: { home: HomeSettings } }>('/admin/settings/home', {
    method: 'PUT',
    body: JSON.stringify(settings),
  });
  return result.settings.home;
}

export async function exportBackup(): Promise<unknown> {
  return request<unknown>('/admin/export');
}

export async function importBackup(payload: unknown): Promise<{ added: number; skipped: number }> {
  return request<{ added: number; skipped: number }>('/admin/import', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}
