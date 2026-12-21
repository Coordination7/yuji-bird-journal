// Editable site configuration shared by the public site and the desktop studio.
// Everything here is local-first: the desktop writes `site.json`, saves it into
// content.json and one-click syncs the JSON + uploads to GitHub Pages.
import type { BirdSpecies } from '../data/species';
import type { SightingRecord } from './types';

export type PageId = 'home' | 'atlas' | 'species' | 'about';

export interface HomeHeroBlock {
  id: 'hero';
  enabled: boolean;
}

export interface HomeMarqueeBlock {
  id: 'marquee';
  enabled: boolean;
}

export interface HomeOverviewBlock {
  id: 'overview';
  enabled: boolean;
  eyebrow: string;
  title: string;
  description: string;
}

export interface HomeRecentBlock {
  id: 'recent';
  enabled: boolean;
  title: string;
  count: number;
}

export interface QuickLinkItem {
  to: string;
  title: string;
  text: string;
}

export interface HomeQuickLinksBlock {
  id: 'quickLinks';
  enabled: boolean;
  items: QuickLinkItem[];
}

export type HomeBlock =
  | HomeHeroBlock
  | HomeMarqueeBlock
  | HomeOverviewBlock
  | HomeRecentBlock
  | HomeQuickLinksBlock;

export interface AtlasHeaderBlock {
  id: 'header';
  enabled: boolean;
  title: string;
  description: string;
}

export interface AtlasControlsBlock {
  id: 'controls';
  enabled: boolean;
}

export interface AtlasGridBlock {
  id: 'grid';
  enabled: boolean;
}

export type AtlasBlock = AtlasHeaderBlock | AtlasControlsBlock | AtlasGridBlock;

export interface SpeciesProfileBlock {
  id: 'profile';
  enabled: boolean;
}

export interface SpeciesGalleryBlock {
  id: 'gallery';
  enabled: boolean;
}

export type SpeciesBlock = SpeciesProfileBlock | SpeciesGalleryBlock;

export interface AboutStoryBlock {
  id: 'story';
  enabled: boolean;
  eyebrow: string;
  title: string;
  lead: string;
  paragraphs: string[];
}

export interface PrincipleItem {
  number: string;
  icon: 'eye' | 'shield' | 'camera';
  title: string;
  text: string;
}

export interface AboutPrinciplesBlock {
  id: 'principles';
  enabled: boolean;
  items: PrincipleItem[];
}

export interface AboutGearBlock {
  id: 'gear';
  enabled: boolean;
  label: string;
  items: string[];
}

export interface AboutQuoteBlock {
  id: 'quote';
  enabled: boolean;
  text: string;
  cite: string;
}

export type AboutBlock = AboutStoryBlock | AboutPrinciplesBlock | AboutGearBlock | AboutQuoteBlock;

export interface PageLayouts {
  home: { blocks: HomeBlock[] };
  atlas: { blocks: AtlasBlock[] };
  species: { blocks: SpeciesBlock[] };
  about: { blocks: AboutBlock[] };
}

export type EditableSampleFields = Pick<
  SightingRecord,
  'speciesId' | 'title' | 'note' | 'date' | 'location' | 'exif' | 'tags' | 'cropPosition' | 'featured'
>;

export interface SiteConfig {
  version: 1;
  /** Full/partial overrides for built-in or custom bird species entries. */
  speciesOverrides: Record<string, Partial<BirdSpecies>>;
  /** Editable copy for built-in sample photos (sample image files stay bundled). */
  sampleOverrides: Record<string, Partial<EditableSampleFields>>;
  /** Built-in sample photo ids hidden from the public site. */
  hiddenSampleIds: string[];
  /** Deleted bird species ids; their entries and any leftover photos are hidden. */
  hiddenSpeciesIds: string[];
  /** Ordered species ids used by the atlas grid and species numbering. */
  speciesOrder: string[];
  /** Ordered photo ids; listed photos come first in galleries and prev/next navigation. */
  photoOrder: string[];
  /** Ordered photo ids used by the homepage hero slideshow (primary first). */
  heroSlides: string[];
  /** Ordered species ids for the homepage "最近收录" block; empty = latest by date. */
  recentSpecies: string[];
  /** Species id → photo id used as its cover / first gallery photo. */
  speciesCovers: Record<string, string>;
  pages: PageLayouts;
}

export const HOME_BLOCK_LABELS: Record<HomeBlock['id'], string> = {
  hero: '首页主视觉',
  marquee: '鸟种名字跑马灯',
  overview: '图鉴概览',
  recent: '最近收录',
  quickLinks: '快捷入口',
};

export const ATLAS_BLOCK_LABELS: Record<AtlasBlock['id'], string> = {
  header: '标题与导语',
  controls: '筛选与搜索',
  grid: '鸟种卡片网格',
};

export const SPECIES_BLOCK_LABELS: Record<SpeciesBlock['id'], string> = {
  profile: '物种档案',
  gallery: '照片总览',
};

export const ABOUT_BLOCK_LABELS: Record<AboutBlock['id'], string> = {
  story: '图鉴故事',
  principles: '野外原则',
  gear: '随身器材',
  quote: '结尾引言',
};

export const PAGE_LABELS: Record<PageId, string> = {
  home: '首页',
  atlas: '图鉴总览',
  species: '物种档案页',
  about: '关于',
};

export const DEFAULT_SITE_CONFIG: SiteConfig = {
  version: 1,
  speciesOverrides: {},
  sampleOverrides: {},
  hiddenSampleIds: [],
  hiddenSpeciesIds: [],
  speciesOrder: [],
  photoOrder: [],
  heroSlides: [],
  recentSpecies: [],
  speciesCovers: {},
  pages: {
    home: {
      blocks: [
        { id: 'hero', enabled: true },
        { id: 'marquee', enabled: true },
        {
          id: 'overview',
          enabled: true,
          eyebrow: 'Collection Overview · 图鉴概览',
          title: '把相遇，收进一本图鉴',
          description:
            '不必为每张照片写一篇长手记。只要记下鸟种、时间与地点，\n剩下的交给图鉴自动归纳：遇见过谁、在何处、还差哪些待收集。',
        },
        { id: 'recent', enabled: true, title: '最近收录', count: 4 },
        {
          id: 'quickLinks',
          enabled: true,
          items: [
            {
              to: '/atlas',
              title: '飞羽图鉴',
              text: '按生态类群归纳的鸟种档案，已收录与待收集一目了然。',
            },
            {
              to: '/map',
              title: '观测足迹',
              text: '每一张照片的地点汇成地图上的圆点，看看在哪些城市遇见过它们。',
            },
            {
              to: '/about',
              title: '关于这本图鉴',
              text: '野外原则、随身器材，以及这本图鉴是怎么被整理出来的。',
            },
          ],
        },
      ],
    },
    atlas: {
      blocks: [
        {
          id: 'header',
          enabled: true,
          title: '每一种相遇，\n都有一页档案',
          description:
            '按生态类群整理的私人鸟类清单。已经遇见的鸟种会拥有照片与影像档案，尚未遇见的保留位置，等待下一次在野外相遇。',
        },
        { id: 'controls', enabled: true },
        { id: 'grid', enabled: true },
      ],
    },
    species: {
      blocks: [
        { id: 'profile', enabled: true },
        { id: 'gallery', enabled: true },
      ],
    },
    about: {
      blocks: [
        {
          id: 'story',
          enabled: true,
          eyebrow: 'About · 关于这本图鉴',
          title: '先看见，\n再按下快门',
          lead: '“照片是相遇的凭证，不是占有的证明。”',
          paragraphs: [
            '羽迹是一本持续更新的私人观鸟图鉴。从 2025 年春天开始，我把每一次与野鸟的相遇收进这里：一张照片、一个鸟种、一个地点，和相机替我留下的那一行参数。',
            '我喜欢在清晨出门，沿着水边或林缘慢慢走。大多数时候什么也遇不到，但偶尔，会有一只鸟愿意多停留几秒。那些几秒，就是这张图鉴被慢慢填满的原因。',
          ],
        },
        {
          id: 'principles',
          enabled: true,
          items: [
            {
              number: '01',
              icon: 'eye',
              title: '留一点距离',
              text: '用长焦代替靠近，用等待代替追逐。不为了画面惊飞一只正在休息的鸟。',
            },
            {
              number: '02',
              icon: 'shield',
              title: '不公开敏感坐标',
              text: '对珍稀、营巢或越冬的鸟种，公开记录只保留到县域范围，给它们留一片安静。',
            },
            {
              number: '03',
              icon: 'camera',
              title: '让参数说真话',
              text: '每张照片都保留真实的机身、镜头与曝光信息。EXIF 不会美化画面，它只负责如实作证。',
            },
          ],
        },
        {
          id: 'gear',
          enabled: true,
          label: '随身器材',
          items: ['Nikon Z8', 'NIKKOR Z 600mm f/4 TC VR S', 'NIKKOR Z 400mm f/4.5 VR S'],
        },
        {
          id: 'quote',
          enabled: true,
          text: '快门只负责留住光。等待、距离与克制，是镜头之外的事。',
          cite: '— 羽迹 · 野外手记',
        },
      ],
    },
  },
};

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function plainObject(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function textOr(value: unknown, fallback: string): string {
  return typeof value === 'string' ? value : fallback;
}

function stringList(value: unknown, fallback: string[]): string[] {
  if (!Array.isArray(value)) return fallback;
  return value.filter((item): item is string => typeof item === 'string');
}

function boolOr(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

function normalizeHomeBlocks(raw: unknown): HomeBlock[] {
  const defaults = DEFAULT_SITE_CONFIG.pages.home.blocks;
  const rawList = Array.isArray(raw) ? raw : [];
  const byId = new Map<string, Record<string, unknown>>();
  for (const entry of rawList) {
    const obj = plainObject(entry);
    if (obj && typeof obj.id === 'string') byId.set(obj.id, obj);
  }
  const orderedIds: string[] = [];
  for (const entry of rawList) {
    const obj = plainObject(entry);
    if (!obj || typeof obj.id !== 'string') continue;
    if (!defaults.some((d) => d.id === obj.id) || orderedIds.includes(obj.id)) continue;
    orderedIds.push(obj.id);
  }
  for (const def of defaults) if (!orderedIds.includes(def.id)) orderedIds.push(def.id);
  return orderedIds.map((id) => {
    const def = defaults.find((d) => d.id === id)!;
    const rawBlock = byId.get(id) ?? {};
    const enabled = boolOr(rawBlock.enabled, def.enabled);
    if (def.id === 'overview') {
      return {
        id: 'overview',
        enabled,
        eyebrow: textOr(rawBlock.eyebrow, def.eyebrow),
        title: textOr(rawBlock.title, def.title),
        description: textOr(rawBlock.description, def.description),
      };
    }
    if (def.id === 'recent') {
      return {
        id: 'recent',
        enabled,
        title: textOr(rawBlock.title, def.title),
        count: clampInt(rawBlock.count, def.count, 1, 12),
      };
    }
    if (def.id === 'quickLinks') {
      const rawItems = Array.isArray(rawBlock.items) ? rawBlock.items : [];
      const items = def.items.map((fallback, index) => {
        const item = plainObject(rawItems[index]) ?? {};
        return {
          to: fallback.to,
          title: textOr(item.title, fallback.title),
          text: textOr(item.text, fallback.text),
        };
      });
      return { id: 'quickLinks', enabled, items };
    }
    return { id: def.id, enabled } as HomeBlock;
  });
}

function normalizeAtlasBlocks(raw: unknown): AtlasBlock[] {
  const defaults = DEFAULT_SITE_CONFIG.pages.atlas.blocks;
  const rawList = Array.isArray(raw) ? raw : [];
  const byId = new Map<string, Record<string, unknown>>();
  for (const entry of rawList) {
    const obj = plainObject(entry);
    if (obj && typeof obj.id === 'string') byId.set(obj.id, obj);
  }
  const orderedIds = rawList
    .map((entry) => plainObject(entry))
    .filter((obj): obj is Record<string, unknown> => Boolean(obj && typeof obj.id === 'string'))
    .map((obj) => obj.id as string)
    .filter((id, index, arr) => arr.indexOf(id) === index && defaults.some((d) => d.id === id));
  for (const def of defaults) if (!orderedIds.includes(def.id)) orderedIds.push(def.id);
  return orderedIds.map((id) => {
    const def = defaults.find((d) => d.id === id)!;
    const rawBlock = byId.get(id) ?? {};
    const enabled = boolOr(rawBlock.enabled, def.enabled);
    if (def.id === 'header') {
      return {
        id: 'header',
        enabled,
        title: textOr(rawBlock.title, def.title),
        description: textOr(rawBlock.description, def.description),
      };
    }
    return { id: def.id, enabled } as AtlasBlock;
  });
}

function normalizeSpeciesBlocks(raw: unknown): SpeciesBlock[] {
  const defaults = DEFAULT_SITE_CONFIG.pages.species.blocks;
  const rawList = Array.isArray(raw) ? raw : [];
  const rawIds = rawList
    .map((entry) => plainObject(entry))
    .filter((obj): obj is Record<string, unknown> => Boolean(obj && typeof obj.id === 'string'))
    .map((obj) => obj.id as string);
  const orderedIds = rawIds.filter(
    (id, index, arr) => arr.indexOf(id) === index && defaults.some((d) => d.id === id),
  );
  for (const def of defaults) if (!orderedIds.includes(def.id)) orderedIds.push(def.id);
  return orderedIds.map((id) => {
    const rawBlock = plainObject(rawList.find((entry) => plainObject(entry)?.id === id)) ?? {};
    const def = defaults.find((d) => d.id === id)!;
    return { id: def.id, enabled: boolOr(rawBlock.enabled, def.enabled) } as SpeciesBlock;
  });
}

function normalizeAboutBlocks(raw: unknown): AboutBlock[] {
  const defaults = DEFAULT_SITE_CONFIG.pages.about.blocks;
  const rawList = Array.isArray(raw) ? raw : [];
  const byId = new Map<string, Record<string, unknown>>();
  for (const entry of rawList) {
    const obj = plainObject(entry);
    if (obj && typeof obj.id === 'string') byId.set(obj.id, obj);
  }
  const orderedIds = rawList
    .map((entry) => plainObject(entry))
    .filter((obj): obj is Record<string, unknown> => Boolean(obj && typeof obj.id === 'string'))
    .map((obj) => obj.id as string)
    .filter((id, index, arr) => arr.indexOf(id) === index && defaults.some((d) => d.id === id));
  for (const def of defaults) if (!orderedIds.includes(def.id)) orderedIds.push(def.id);
  return orderedIds.map((id) => {
    const def = defaults.find((d) => d.id === id)!;
    const rawBlock = byId.get(id) ?? {};
    const enabled = boolOr(rawBlock.enabled, def.enabled);
    if (def.id === 'story') {
      return {
        id: 'story',
        enabled,
        eyebrow: textOr(rawBlock.eyebrow, def.eyebrow),
        title: textOr(rawBlock.title, def.title),
        lead: textOr(rawBlock.lead, def.lead),
        paragraphs: stringList(rawBlock.paragraphs, def.paragraphs),
      };
    }
    if (def.id === 'principles') {
      const rawItems = Array.isArray(rawBlock.items) ? rawBlock.items : [];
      return {
        id: 'principles',
        enabled,
        items: def.items.map((fallback, index) => {
          const item = plainObject(rawItems[index]) ?? {};
          const icon = item.icon === 'eye' || item.icon === 'shield' || item.icon === 'camera' ? item.icon : fallback.icon;
          return {
            number: textOr(item.number, fallback.number),
            icon,
            title: textOr(item.title, fallback.title),
            text: textOr(item.text, fallback.text),
          };
        }),
      };
    }
    if (def.id === 'gear') {
      return {
        id: 'gear',
        enabled,
        label: textOr(rawBlock.label, def.label),
        items: stringList(rawBlock.items, def.items),
      };
    }
    return {
      id: 'quote',
      enabled,
      text: textOr(rawBlock.text, def.text),
      cite: textOr(rawBlock.cite, def.cite),
    };
  });
}

function clampInt(value: unknown, fallback: number, min: number, max: number): number {
  const number = typeof value === 'number' && Number.isFinite(value) ? Math.round(value) : fallback;
  return Math.min(max, Math.max(min, number));
}

function stringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return Array.from(new Set(value.filter((item): item is string => typeof item === 'string')));
}

function nameRecord(value: unknown): Record<string, string> {
  const obj = plainObject(value);
  if (!obj) return {};
  const result: Record<string, string> = {};
  for (const [key, item] of Object.entries(obj)) {
    if (typeof item === 'string' && item.trim()) result[key] = item;
  }
  return result;
}

/** Merge any raw JSON into a complete, safe SiteConfig. */
export function normalizeSiteConfig(raw: unknown): SiteConfig {
  const source = plainObject(raw) ?? {};
  const overrides = plainObject(source.speciesOverrides) ?? {};
  const sampleOverrides = plainObject(source.sampleOverrides) ?? {};
  const pages = plainObject(source.pages) ?? {};
  const homePage = plainObject(pages.home) ?? {};
  const atlasPage = plainObject(pages.atlas) ?? {};
  const speciesPage = plainObject(pages.species) ?? {};
  const aboutPage = plainObject(pages.about) ?? {};
  return {
    version: 1,
    speciesOverrides: clone(overrides) as Record<string, Partial<BirdSpecies>>,
    sampleOverrides: clone(sampleOverrides) as Record<string, Partial<EditableSampleFields>>,
    hiddenSampleIds: stringArray(source.hiddenSampleIds),
    hiddenSpeciesIds: stringArray(source.hiddenSpeciesIds),
    speciesOrder: stringArray(source.speciesOrder),
    photoOrder: stringArray(source.photoOrder),
    heroSlides: stringArray(source.heroSlides),
    recentSpecies: stringArray(source.recentSpecies),
    speciesCovers: nameRecord(source.speciesCovers),
    pages: {
      home: { blocks: normalizeHomeBlocks(homePage.blocks) },
      atlas: { blocks: normalizeAtlasBlocks(atlasPage.blocks) },
      species: { blocks: normalizeSpeciesBlocks(speciesPage.blocks) },
      about: { blocks: normalizeAboutBlocks(aboutPage.blocks) },
    },
  };
}

// ---- Content merge helpers (shared by the public site and the studio) -------

export function applySampleOverrides(
  samples: SightingRecord[],
  site: SiteConfig,
): SightingRecord[] {
  const hidden = new Set(site.hiddenSampleIds);
  return samples
    .filter((record) => !hidden.has(record.id))
    .map((record) => {
      const override = site.sampleOverrides[record.id];
      if (!override) return record;
      const clean: Partial<SightingRecord> = { ...override };
      // The bundled image stays bundled; ids and sample flags are fixed.
      delete clean.id;
      delete clean.catalogNo;
      delete clean.image;
      delete clean.isSample;
      return { ...record, ...clean, id: record.id, catalogNo: record.catalogNo, image: record.image, isSample: true };
    });
}

/** Remove deleted species entries before public/studio views are built. */
export function applyHiddenSpecies<T extends { id: string }>(
  species: T[],
  site: SiteConfig,
): T[] {
  const hidden = new Set(site.hiddenSpeciesIds);
  return species.filter((item) => !hidden.has(item.id));
}

/** Deleted species must never contribute photos to galleries, maps, stats or heroes. */
export function filterRecordsByHiddenSpecies(
  records: SightingRecord[],
  site: SiteConfig,
): SightingRecord[] {
  const hidden = new Set(site.hiddenSpeciesIds);
  return records.filter((record) => !hidden.has(record.speciesId));
}

export function applySpeciesOverrides(
  species: BirdSpecies[],
  site: SiteConfig,
): BirdSpecies[] {
  return species.map((item) => {
    const override = site.speciesOverrides[item.id];
    if (!override) return item;
    return { ...item, ...override, id: item.id };
  });
}

export function sortByPhotoOrder(records: SightingRecord[], site: SiteConfig): SightingRecord[] {
  const order = new Map(site.photoOrder.map((id, index) => [id, index]));
  return [...records].sort((a, b) => {
    const ia = order.get(a.id);
    const ib = order.get(b.id);
    if (ia != null && ib != null && ia !== ib) return ia - ib;
    if (ia != null && ib == null) return -1;
    if (ib != null && ia == null) return 1;
    return a.date < b.date ? 1 : a.date > b.date ? -1 : 0;
  });
}

export function sortSpecies(species: BirdSpecies[], site: SiteConfig): BirdSpecies[] {
  const order = new Map(site.speciesOrder.map((id, index) => [id, index]));
  return [...species]
    .map((item, index) => ({ item, index }))
    .sort((a, b) => {
      const ia = order.get(a.item.id);
      const ib = order.get(b.item.id);
      if (ia != null && ib != null && ia !== ib) return ia - ib;
      if (ia != null && ib == null) return -1;
      if (ib != null && ia == null) return 1;
      return a.index - b.index;
    })
    .map(({ item }) => item);
}

export function resolveHeroSlides(
  records: SightingRecord[],
  site: SiteConfig,
  primaryHeroId: string | null,
  fallbackId = 'sighting-017',
): SightingRecord[] {
  const byId = new Map(records.map((record) => [record.id, record]));
  const slides: SightingRecord[] = [];
  for (const id of site.heroSlides) {
    const record = byId.get(id);
    if (record && !slides.some((item) => item.id === id)) slides.push(record);
  }
  const primary = (primaryHeroId ? byId.get(primaryHeroId) : undefined) ?? slides[0] ?? byId.get(fallbackId) ?? records[0];
  if (!primary) return [];
  return [primary, ...slides.filter((record) => record.id !== primary.id)];
}

export function resolveRecentSpecies<T extends { id: string; sightings: SightingRecord[] }>(
  collected: T[],
  site: SiteConfig,
  count: number,
): T[] {
  const auto = [...collected].sort((a, b) => {
    const da = a.sightings[0]?.date ?? '';
    const db = b.sightings[0]?.date ?? '';
    return da < db ? 1 : da > db ? -1 : 0;
  });
  const byId = new Map(collected.map((item) => [item.id, item]));
  const ordered: T[] = [];
  for (const id of site.recentSpecies) {
    const item = byId.get(id);
    if (item && !ordered.some((existing) => existing.id === id)) ordered.push(item);
  }
  for (const item of auto) {
    if (ordered.length >= count) break;
    if (!ordered.some((existing) => existing.id === item.id)) ordered.push(item);
  }
  return ordered.slice(0, Math.max(1, count));
}

export function applySpeciesCovers<T extends { id: string; sightings: SightingRecord[] }>(
  species: T[],
  site: SiteConfig,
): T[] {
  return species.map((item) => {
    const coverId = site.speciesCovers[item.id];
    if (!coverId || item.sightings.length < 2) return item;
    const cover = item.sightings.find((record) => record.id === coverId);
    if (!cover) return item;
    return { ...item, sightings: [cover, ...item.sightings.filter((record) => record.id !== coverId)] };
  });
}

/** Deep clone defaults; useful for studio editors. */
export function createDefaultSiteConfig(): SiteConfig {
  return clone(DEFAULT_SITE_CONFIG);
}
