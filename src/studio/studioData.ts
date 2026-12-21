// Pure helpers that merge stored content with the built-in catalogue, using
// exactly the same shared logic as the public site. The Studio edits drafts of
// `site` / `home`; the derived view below is what every screen renders.
import { SPECIES_CATALOG, type BirdSpecies } from '../data/species';
import { SAMPLE_SIGHTINGS } from '../data/sampleSightings';
import { normalizeImageUrl } from '../lib/api';
import {
  applySampleOverrides,
  applySpeciesCovers,
  applySpeciesOverrides,
  resolveHeroSlides,
  resolveRecentSpecies,
  sortByPhotoOrder,
  sortSpecies,
  type SiteConfig,
} from '../lib/siteConfig';
import type { HomeSettings, SightingRecord } from '../lib/types';
import type { StudioContent } from './studioApi';

export interface SpeciesWithSightings extends BirdSpecies {
  sightings: SightingRecord[];
}

export interface StudioView {
  /** All species (built-in + custom), ordered by `speciesOrder`. */
  species: BirdSpecies[];
  speciesWithSightings: SpeciesWithSightings[];
  /** Species that actually have at least one visible photo. */
  collected: SpeciesWithSightings[];
  speciesById: Map<string, BirdSpecies>;
  /** Visible photos, ordered by `photoOrder`. */
  records: SightingRecord[];
  /** Hidden built-in sample photos (only for management UI). */
  hiddenRecords: SightingRecord[];
  hiddenIds: Set<string>;
  heroSlides: SightingRecord[];
  heroRecord: SightingRecord | null;
  recentCount: number;
  effectiveRecent: SpeciesWithSightings[];
}

/** Remote records store `uploads/...`; resolve them against the app base URL. */
export function normalizeRemoteRecord(record: SightingRecord): SightingRecord {
  return {
    ...record,
    isSample: false,
    tags: Array.isArray(record.tags) ? record.tags : [],
    image: {
      small: normalizeImageUrl(record.image.small),
      large: normalizeImageUrl(record.image.large),
      width: record.image.width || 1200,
      height: record.image.height || 800,
    },
  };
}

export function getVisibleRecords(site: SiteConfig, content: StudioContent): SightingRecord[] {
  const samples = applySampleOverrides(SAMPLE_SIGHTINGS, site);
  const remote = content.sightings.map(normalizeRemoteRecord);
  return sortByPhotoOrder([...samples, ...remote], site);
}

export function buildStudioView(
  site: SiteConfig,
  home: HomeSettings,
  content: StudioContent,
): StudioView {
  const species = sortSpecies(
    applySpeciesOverrides([...SPECIES_CATALOG, ...content.species], site),
    site,
  );
  const speciesById = new Map(species.map((item) => [item.id, item]));
  const records = getVisibleRecords(site, content);

  const hiddenIds = new Set(site.hiddenSampleIds);
  const hiddenSamples = SAMPLE_SIGHTINGS.filter((item) => hiddenIds.has(item.id));
  const hiddenRecords = hiddenSamples.length
    ? sortByPhotoOrder(
        applySampleOverrides(hiddenSamples, { ...site, hiddenSampleIds: [] }),
        site,
      )
    : [];

  const sightingsBySpecies = new Map<string, SightingRecord[]>();
  for (const record of records) {
    const list = sightingsBySpecies.get(record.speciesId);
    if (list) list.push(record);
    else sightingsBySpecies.set(record.speciesId, [record]);
  }

  const speciesWithSightings: SpeciesWithSightings[] = species.map((item) => ({
    ...item,
    sightings: sightingsBySpecies.get(item.id) ?? [],
  }));
  const covered = applySpeciesCovers(speciesWithSightings, site);
  const collected = covered.filter((item) => item.sightings.length > 0);

  const recentBlock = site.pages.home.blocks.find((block) => block.id === 'recent');
  const recentCount = recentBlock && recentBlock.id === 'recent' ? recentBlock.count : 4;

  const heroSlides = resolveHeroSlides(records, site, home.heroRecordId);

  return {
    species,
    speciesWithSightings: covered,
    collected,
    speciesById,
    records,
    hiddenRecords,
    hiddenIds,
    heroSlides,
    heroRecord: heroSlides[0] ?? null,
    recentCount,
    effectiveRecent: resolveRecentSpecies(collected, site, recentCount),
  };
}

export function cloneValue<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

/** Move an item one slot up (-1) or down (+1). Returns the original array when out of range. */
export function moveBy<T>(list: T[], index: number, direction: -1 | 1): T[] {
  const target = index + direction;
  if (index < 0 || index >= list.length || target < 0 || target >= list.length) return list;
  const next = [...list];
  const [item] = next.splice(index, 1);
  next.splice(target, 0, item);
  return next;
}

/** Swap the slots of two ids inside a full ordering (used when a filtered list is reordered). */
export function swapIds(order: string[], id: string, targetId: string): string[] {
  const a = order.indexOf(id);
  const b = order.indexOf(targetId);
  if (a < 0 || b < 0 || a === b) return order;
  const next = [...order];
  next[a] = targetId;
  next[b] = id;
  return next;
}

/** Move an id to the front of a full ordering. */
export function pinFirst(order: string[], id: string): string[] {
  if (!order.includes(id) || order[0] === id) return order;
  return [id, ...order.filter((item) => item !== id)];
}

export function isSpeciesModified(site: SiteConfig, speciesId: string): boolean {
  const override = site.speciesOverrides[speciesId];
  return Boolean(override && Object.keys(override).length > 0);
}

export function hasSampleOverride(site: SiteConfig, recordId: string): boolean {
  const override = site.sampleOverrides[recordId];
  return Boolean(override && Object.keys(override).length > 0);
}

export function getValidHeroSlides(site: SiteConfig, view: StudioView): string[] {
  const visible = new Set(view.records.map((record) => record.id));
  return site.heroSlides.filter((id) => visible.has(id));
}

export function speciesLatestDate(item: SpeciesWithSightings): string {
  return item.sightings[0]?.date ?? '';
}

export function speciesLabel(view: StudioView, speciesId: string): string {
  return view.speciesById.get(speciesId)?.name ?? '未知鸟种';
}

export function formatDate(date: string): string {
  return date.slice(0, 10).replaceAll('-', '.');
}

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

/** Format an ISO timestamp (server times are UTC ISO strings) in local time. */
export function formatTimestamp(iso: string | null | undefined): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return `${date.getFullYear()}.${pad2(date.getMonth() + 1)}.${pad2(date.getDate())} ${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
}

export function formatNow(): string {
  return formatTimestamp(new Date().toISOString());
}

/** A short, copy-friendly summary of a photo for selects and lists. */
export function photoOptionLabel(record: SightingRecord): string {
  const date = record.date.slice(0, 10).replaceAll('-', '.');
  return `No.${record.catalogNo} · ${date} · ${record.location.city}`;
}
