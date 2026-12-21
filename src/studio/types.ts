import type { PageId, SiteConfig } from '../lib/siteConfig';
import type { HomeSettings } from '../lib/types';

export type StudioPage = 'overview' | 'photos' | 'species' | 'layout' | 'order' | 'sync';

export const STUDIO_PAGES: StudioPage[] = ['overview', 'photos', 'species', 'layout', 'order', 'sync'];

export function isStudioPage(value: string): value is StudioPage {
  return (STUDIO_PAGES as string[]).includes(value);
}

export type OrderTab = 'hero' | 'recent' | 'species' | 'photos' | 'covers';

export type PhotoSourceFilter = 'all' | 'sample' | 'remote';

export type StudioToastKind = 'success' | 'info' | 'error';

export interface StudioToast {
  id: number;
  kind: StudioToastKind;
  message: string;
}

export interface SaveOptions {
  site?: SiteConfig;
  home?: HomeSettings;
  message?: string;
}

export type DeviceStatus = 'waiting' | 'pending' | 'connected' | 'expired' | 'error';

/** Client-side state of the GitHub device flow (never contains device_code). */
export interface DeviceFlowState {
  userCode: string;
  verificationUri: string;
  expiresIn: number;
  interval: number;
  startedAt: number;
  status: DeviceStatus;
  message?: string;
  login?: string;
}

export interface StudioUiState {
  page: StudioPage;
  layoutTab: PageId;
  orderTab: OrderTab;
  selectedSpeciesId: string | null;
  speciesQuery: string;
  photoQuery: string;
  photoSpecies: string;
  photoSource: PhotoSourceFilter;
  showHidden: boolean;
  /** Show deleted built-in species entries in the species list. */
  showDeletedSpecies: boolean;
  heroQuery: string;
  recentQuery: string;
  speciesOrderQuery: string;
  photoOrderQuery: string;
  coverQuery: string;
}

export const INITIAL_STUDIO_UI: StudioUiState = {
  page: 'overview',
  layoutTab: 'home',
  orderTab: 'hero',
  selectedSpeciesId: null,
  speciesQuery: '',
  photoQuery: '',
  photoSpecies: 'all',
  photoSource: 'all',
  showHidden: false,
  showDeletedSpecies: false,
  heroQuery: '',
  recentQuery: '',
  speciesOrderQuery: '',
  photoOrderQuery: '',
  coverQuery: '',
};
