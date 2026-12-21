import rawMap from '../data/china-map.json';
import type { SightingRecord } from './types';
import { resolveCityCenter } from './geo';

export interface ChinaMapData {
  width: number;
  height: number;
  inset: { x: number; y: number; w: number; h: number };
  projection: {
    w: number;
    h: number;
    x0: number;
    x1: number;
    y0: number;
    y1: number;
    lonW: number;
    lonE: number;
    latN: number;
    latS: number;
  };
  features: Array<{ name: string; short: string; d: string }>;
  insetD: string;
}

export const CHINA_MAP = rawMap as ChinaMapData;

export function projectLonLat(lng: number, lat: number): [number, number] {
  const p = CHINA_MAP.projection;
  return [
    p.x0 + ((lng - p.lonW) / (p.lonE - p.lonW)) * (p.x1 - p.x0),
    p.y0 + ((p.latN - lat) / (p.latN - p.latS)) * (p.y1 - p.y0),
  ];
}

export interface CityGroup {
  key: string;
  province: string;
  city: string;
  latitude: number;
  longitude: number;
  records: SightingRecord[];
  sites: string[];
  speciesIds: string[];
  /** True when at least one record used the city/province centre fallback. */
  approximate: boolean;
}

/**
 * Aggregate sightings by city for the field map. A city's marker sits at the
 * mean of its sighting coordinates; all underlying sites stay in the side panel.
 */
export function groupSightingsByCity(records: SightingRecord[]): {
  groups: CityGroup[];
  unmappedCount: number;
} {
  const map = new Map<
    string,
    {
      province: string;
      city: string;
      records: SightingRecord[];
      latSum: number;
      lngSum: number;
      coords: number;
      fallbackCount: number;
    }
  >();
  let unmappedCount = 0;
  for (const record of records) {
    const { province, city } = record.location;
    let latitude = record.location.latitude;
    let longitude = record.location.longitude;
    let usedFallback = false;
    const validCoords =
      latitude != null &&
      longitude != null &&
      !Number.isNaN(latitude) &&
      !Number.isNaN(longitude) &&
      latitude >= 15 &&
      latitude <= 56 &&
      longitude >= 70 &&
      longitude <= 140;
    if (!validCoords) {
      // Synced/manual records often know province + city but have no GPS.
      // Plot them at the administrative centre instead of silently dropping.
      const center = resolveCityCenter(province, city);
      if (!center) {
        unmappedCount++;
        continue;
      }
      latitude = center.latitude;
      longitude = center.longitude;
      usedFallback = true;
    }
    const key = `${province}·${city}`;
    let entry = map.get(key);
    if (!entry) {
      entry = { province, city, records: [], latSum: 0, lngSum: 0, coords: 0, fallbackCount: 0 };
      map.set(key, entry);
    }
    entry.records.push(record);
    entry.latSum += latitude as number;
    entry.lngSum += longitude as number;
    entry.coords++;
    if (usedFallback) entry.fallbackCount += 1;
  }
  const groups: CityGroup[] = Array.from(map.entries()).map(([key, entry]) => ({
    key,
    province: entry.province,
    city: entry.city,
    latitude: entry.latSum / entry.coords,
    longitude: entry.lngSum / entry.coords,
    records: entry.records.sort((a, b) => (a.date < b.date ? 1 : -1)),
    sites: Array.from(new Set(entry.records.map((r) => r.location.site))),
    speciesIds: Array.from(new Set(entry.records.map((r) => r.speciesId))),
    approximate: entry.fallbackCount > 0,
  }));
  groups.sort((a, b) => b.records.length - a.records.length || a.city.localeCompare(b.city, 'zh-CN'));
  return { groups, unmappedCount };
}
