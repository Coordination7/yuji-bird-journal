// Thin client for the local-only Studio API (`/api/studio/*`).
// The Studio UI is served by the local Node/Electron process, so all calls are
// same-origin. Nothing here talks to GitHub directly — the local server does.
import type { BirdSpecies } from '../data/species';
import type { HomeSettings, SightingDraft, SightingRecord } from '../lib/types';
import type { SiteConfig } from '../lib/siteConfig';

const API_ROOT = '/api/studio';

export type GithubSource = 'oauth' | 'file' | 'env' | 'dev' | 'none';

export interface GithubStatus {
  connected: boolean;
  login: string | null;
  name?: string | null;
  avatarUrl?: string | null;
  owner: string | null;
  repo: string;
  branch: string;
  pagesUrl: string | null;
  source: GithubSource;
  repoUrl: string | null;
}

export type SyncPhase =
  | 'idle'
  | 'preparing'
  | 'uploading'
  | 'committing'
  | 'workflow'
  | 'verifying'
  | 'success'
  | 'up_to_date'
  | 'error';

export interface SyncStatus {
  configured: boolean;
  busy: boolean;
  phase: SyncPhase;
  /** 0..100 */
  progress: number;
  message: string;
  log: string[];
  error: string | null;
  commitSha: string | null;
  commitUrl: string | null;
  workflowUrl: string | null;
  pagesUrl: string | null;
  lastSyncAt: string | null;
  startedAt: string | null;
  updatedAt: string;
}

export interface StudioContent {
  sightings: SightingRecord[];
  species: BirdSpecies[];
  settings: { home: HomeSettings };
  /** Raw stored site config; always pass through `normalizeSiteConfig`. */
  site: unknown;
}

export interface StudioState {
  content: StudioContent;
  github: GithubStatus;
  sync: SyncStatus;
}

export interface DeviceStartResponse {
  userCode: string;
  verificationUri: string;
  expiresIn: number;
  interval: number;
}

export interface DevicePollResponse {
  status: 'pending' | 'connected' | 'expired' | 'error';
  login?: string;
  error?: string;
}

export interface GithubTokenResponse {
  status: 'connected';
  login?: string;
}

export class StudioApiError extends Error {
  status: number;
  /** Present on 409 (sync already running) responses. */
  sync?: SyncStatus;

  constructor(message: string, status: number, sync?: SyncStatus) {
    super(message);
    this.name = 'StudioApiError';
    this.status = status;
    this.sync = sync;
  }
}

function errorMessage(data: unknown, status: number): string {
  if (data && typeof data === 'object' && typeof (data as { error?: unknown }).error === 'string') {
    return (data as { error: string }).error;
  }
  if (status === 0) return '无法连接本地工作台服务，请确认应用仍在运行';
  if (status === 404) return '接口不存在，请确认本地服务已更新到带 Studio API 的版本';
  if (status === 413) return '提交的内容过大，请压缩图片后重试';
  return `请求失败（${status}）`;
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
    throw new StudioApiError('无法连接本地工作台服务，请确认应用仍在运行后重试', 0);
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
    const sync =
      data && typeof data === 'object' && (data as { sync?: SyncStatus }).sync
        ? (data as { sync: SyncStatus }).sync
        : undefined;
    throw new StudioApiError(errorMessage(data, response.status), response.status, sync);
  }
  if (data === null) throw new StudioApiError('服务器返回了无法识别的内容', response.status);
  return data as T;
}

export async function getStudioState(): Promise<StudioState> {
  return request<StudioState>('/state');
}

export async function saveStudioSite(
  site: SiteConfig,
  home: HomeSettings,
): Promise<{ site: SiteConfig; home: HomeSettings }> {
  return request<{ site: SiteConfig; home: HomeSettings }>('/site', {
    method: 'PUT',
    body: JSON.stringify({ site, home }),
  });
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

export async function createStudioSighting(draft: SightingDraft): Promise<SightingRecord> {
  if (!draft.photo) throw new StudioApiError('缺少照片，请重新选择一张照片', 400);
  const result = await request<{ sighting: SightingRecord }>('/sightings', {
    method: 'POST',
    body: draftFormData(draft),
  });
  return result.sighting;
}

export async function updateStudioSighting(id: string, draft: SightingDraft): Promise<SightingRecord> {
  const result = await request<{ sighting: SightingRecord }>(
    `/sightings/${encodeURIComponent(id)}`,
    { method: 'PUT', body: draftFormData(draft) },
  );
  return result.sighting;
}

export async function deleteStudioSighting(id: string): Promise<void> {
  await request<void>(`/sightings/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

/** Permanently delete a custom species entry (must have no remaining remote sightings). */
export async function deleteStudioSpecies(id: string): Promise<void> {
  await request<void>(`/species/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

export async function getSyncStatus(): Promise<SyncStatus> {
  return request<SyncStatus>('/sync/status');
}

export async function runStudioSync(): Promise<{ sync: SyncStatus }> {
  return request<{ sync: SyncStatus }>('/sync/run', { method: 'POST' });
}

export async function getGithubStatus(): Promise<GithubStatus> {
  return request<GithubStatus>('/github/status');
}

export async function startGithubDeviceFlow(): Promise<DeviceStartResponse> {
  return request<DeviceStartResponse>('/github/device/start', { method: 'POST' });
}

export async function pollGithubDeviceFlow(): Promise<DevicePollResponse> {
  return request<DevicePollResponse>('/github/device/poll', { method: 'POST' });
}

export async function disconnectGithub(): Promise<{ ok: boolean }> {
  return request<{ ok: boolean }>('/github/disconnect', { method: 'POST' });
}

/** Backup path when GitHub's device flow is unreachable: verify + save a PAT locally. */
export async function connectGithubWithToken(token: string): Promise<GithubTokenResponse> {
  return request<GithubTokenResponse>('/github/token', {
    method: 'POST',
    body: JSON.stringify({ token }),
  });
}

export function errorText(error: unknown): string {
  if (error instanceof Error && error.message) return error.message;
  return '操作失败，请稍后重试';
}
