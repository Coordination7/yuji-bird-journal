// Durable, single-process journal store: JSON metadata + WebP files on disk.
// A promise queue serialises mutations so concurrent admin requests cannot
// overwrite each other's JSON reads/writes.
import { promises as fs } from 'node:fs';
import { join, basename, extname, resolve } from 'node:path';
import { randomBytes, randomUUID } from 'node:crypto';
import {
  HttpError,
  RECORD_ID_PATTERN,
  cleanText,
  decodeImageDataUrl,
  detectImage,
  mimeFromFilename,
  normalizeDraft,
  normalizeSpecies,
} from './validation.mjs';

// Sample sightings use catalogue numbers 001–017. New server records continue
// after that prefix; if the bundled sample set changes, update this constant.
const SAMPLE_MAX_CATALOG = 17;
const DEFAULT_HOME_SETTINGS = { heroRecordId: null, title: '', subtitle: '' };

function normalizeHomeSettings(raw) {
  const source = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  let heroRecordId = null;
  if (typeof source.heroRecordId === 'string' && source.heroRecordId.trim()) {
    heroRecordId = cleanText(source.heroRecordId, 100, '首页展示照片');
    if (!RECORD_ID_PATTERN.test(heroRecordId)) throw new HttpError(400, '首页展示照片无效');
  }
  return {
    heroRecordId,
    title: cleanText(source.title ?? '', 80, '首页标题'),
    subtitle: cleanText(source.subtitle ?? '', 160, '首页副标题'),
  };
}

async function writeJsonAtomic(file, data) {
  const tmp = `${file}.${process.pid}.${Date.now()}.${randomBytes(3).toString('hex')}.tmp`;
  await fs.writeFile(tmp, `${JSON.stringify(data, null, 2)}\n`, 'utf8');
  await fs.rename(tmp, file);
}

async function readJsonList(file) {
  try {
    const raw = await fs.readFile(file, 'utf8');
    const data = JSON.parse(raw);
    if (!Array.isArray(data)) throw new Error('not an array');
    return data;
  } catch (err) {
    if (err && err.code === 'ENOENT') return [];
    throw new Error(`无法读取数据文件 ${file}: ${err.message}`);
  }
}

export class JournalStore {
  constructor(dataDir) {
    this.dataDir = resolve(dataDir);
    this.uploadDir = join(this.dataDir, 'uploads');
    this.sightingsFile = join(this.dataDir, 'sightings.json');
    this.speciesFile = join(this.dataDir, 'custom-species.json');
    this.settingsFile = join(this.dataDir, 'settings.json');
    this.siteFile = join(this.dataDir, 'site.json');
    this.placesFile = join(this.dataDir, 'places.json');
    this.queue = Promise.resolve();
  }

  async init() {
    await fs.mkdir(this.uploadDir, { recursive: true });
    for (const file of [this.sightingsFile, this.speciesFile]) {
      try {
        await fs.access(file);
      } catch {
        await fs.writeFile(file, '[]\n', { encoding: 'utf8', flag: 'wx' }).catch((err) => {
          if (err.code !== 'EEXIST') throw err;
        });
      }
    }
    try {
      await fs.access(this.settingsFile);
    } catch {
      await fs
        .writeFile(
          this.settingsFile,
          `${JSON.stringify({ home: DEFAULT_HOME_SETTINGS }, null, 2)}\n`,
          { encoding: 'utf8', flag: 'wx' },
        )
        .catch((err) => {
          if (err.code !== 'EEXIST') throw err;
        });
    }
    try {
      await fs.access(this.siteFile);
    } catch {
      await fs
        .writeFile(this.siteFile, '{}\n', { encoding: 'utf8', flag: 'wx' })
        .catch((err) => {
          if (err.code !== 'EEXIST') throw err;
        });
    }
    try {
      await fs.access(this.placesFile);
    } catch {
      await fs.writeFile(this.placesFile, '[]\n', { encoding: 'utf8', flag: 'wx' }).catch((err) => {
        if (err.code !== 'EEXIST') throw err;
      });
    }
  }

  _serial(task) {
    const run = this.queue.then(task, task);
    this.queue = run.then(() => undefined, () => undefined);
    return run;
  }

  _nextCatalogNo(sightings) {
    let max = SAMPLE_MAX_CATALOG;
    for (const record of sightings) {
      const numeric = Number.parseInt(record?.catalogNo, 10);
      if (Number.isFinite(numeric)) max = Math.max(max, numeric);
    }
    return String(max + 1).padStart(3, '0');
  }

  async getContent() {
    const [sightings, species, home, site] = await Promise.all([
      readJsonList(this.sightingsFile),
      readJsonList(this.speciesFile),
      this._readHomeSettings(),
      this.getSite(),
    ]);
    return { sightings, species, settings: { home }, site };
  }

  async getSite() {
    try {
      const raw = JSON.parse(await fs.readFile(this.siteFile, 'utf8'));
      return raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
    } catch (err) {
      if (err && err.code === 'ENOENT') return {};
      throw new Error(`无法读取页面设置: ${err.message}`);
    }
  }

  /** Local "place tag" memory used by the location pickers. */
  async getPlaces() {
    try {
      const list = await readJsonList(this.placesFile);
      return list
        .filter((item) => item && item.province && item.city && item.site)
        .sort((a, b) => Number(b.lastUsedAt || 0) - Number(a.lastUsedAt || 0));
    } catch {
      return [];
    }
  }

  async rememberPlace(location) {
    return this._serial(async () => {
      const province = cleanText(location?.province ?? '', 40, '省份');
      const city = cleanText(location?.city ?? '', 40, '城市');
      const site = cleanText(location?.site ?? '', 100, '具体地点');
      if (!province || !city || !site) return null;
      const places = await readJsonList(this.placesFile).catch(() => []);
      const now = Date.now();
      const existing = places.find(
        (item) =>
          item.province === province && item.city === city && item.site === site,
      );
      const latitude = typeof location.latitude === 'number' && Number.isFinite(location.latitude) ? location.latitude : undefined;
      const longitude = typeof location.longitude === 'number' && Number.isFinite(location.longitude) ? location.longitude : undefined;
      const altitude = typeof location.altitude === 'number' && Number.isFinite(location.altitude) ? location.altitude : undefined;
      if (existing) {
        existing.uses = Number(existing.uses || 0) + 1;
        existing.lastUsedAt = now;
        if (latitude !== undefined && longitude !== undefined) {
          existing.latitude = latitude;
          existing.longitude = longitude;
        }
        if (altitude !== undefined) existing.altitude = altitude;
      } else {
        const entry = { province, city, site, uses: 1, lastUsedAt: now };
        if (latitude !== undefined && longitude !== undefined) {
          entry.latitude = latitude;
          entry.longitude = longitude;
        }
        if (altitude !== undefined) entry.altitude = altitude;
        places.push(entry);
      }
      await writeJsonAtomic(this.placesFile, places.slice(-500));
      return existing || places[places.length - 1];
    });
  }

  async _rememberPlaceSafe(location) {
    try {
      await this.rememberPlace(location);
    } catch {
      // Place-tag memory is a convenience; never fail a photo save over it.
    }
  }

  async updateSite(raw) {
    return this._serial(async () => {
      if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
        throw new HttpError(400, '页面设置格式不正确');
      }
      const serialized = `${JSON.stringify(raw, null, 2)}\n`;
      if (Buffer.byteLength(serialized, 'utf8') > 2 * 1024 * 1024) {
        throw new HttpError(413, '页面设置过大（上限 2 MB）');
      }
      await writeJsonAtomic(this.siteFile, raw);
      return raw;
    });
  }

  async _readHomeSettings() {
    try {
      const raw = JSON.parse(await fs.readFile(this.settingsFile, 'utf8'));
      try {
        return normalizeHomeSettings(raw?.home);
      } catch {
        return { ...DEFAULT_HOME_SETTINGS };
      }
    } catch (err) {
      if (err && err.code === 'ENOENT') return { ...DEFAULT_HOME_SETTINGS };
      throw new Error(`无法读取首页设置: ${err.message}`);
    }
  }

  async updateHomeSettings(raw) {
    return this._serial(async () => {
      const home = normalizeHomeSettings(raw);
      if (home.heroRecordId && !home.heroRecordId.startsWith('sighting-')) {
        const sightings = await readJsonList(this.sightingsFile);
        if (!sightings.some((record) => record.id === home.heroRecordId)) {
          throw new HttpError(400, '所选的照片记录不存在，可能已被删除');
        }
      }
      await writeJsonAtomic(this.settingsFile, { home });
      return home;
    });
  }

  _prepareImage(files, meta) {
    if (!files || !files.full || !files.thumb) {
      throw new HttpError(400, '请同时上传展示图与缩略图');
    }
    const full = files.full.buffer;
    const thumb = files.thumb.buffer;
    const fullType = detectImage(full);
    const thumbType = detectImage(thumb);
    if (!fullType || !thumbType) throw new HttpError(400, '仅支持 WebP、JPEG 或 PNG 图片');
    const width = Number(meta?.width);
    const height = Number(meta?.height);
    if (!Number.isInteger(width) || !Number.isInteger(height) || width <= 0 || height <= 0 || width > 20_000 || height > 20_000) {
      throw new HttpError(400, '图片尺寸信息不正确');
    }
    return { full, thumb, fullType, thumbType, width, height };
  }

  async _writeImagePair(recordId, prepared) {
    const token = randomBytes(5).toString('hex');
    const fullName = `${recordId}-${token}-full.${prepared.fullType.ext}`;
    const thumbName = `${recordId}-${token}-thumb.${prepared.thumbType.ext}`;
    const fullPath = join(this.uploadDir, fullName);
    const thumbPath = join(this.uploadDir, thumbName);
    try {
      await fs.writeFile(fullPath, prepared.full, { flag: 'wx' });
      await fs.writeFile(thumbPath, prepared.thumb, { flag: 'wx' });
    } catch (err) {
      await Promise.allSettled([fs.unlink(fullPath), fs.unlink(thumbPath)]);
      throw err;
    }
    return {
      image: {
        small: `uploads/${thumbName}`,
        large: `uploads/${fullName}`,
        width: prepared.width,
        height: prepared.height,
      },
      paths: [fullPath, thumbPath],
    };
  }

  _imagePaths(image) {
    const paths = [];
    for (const key of ['small', 'large']) {
      const url = image?.[key];
      if (typeof url !== 'string' || !url.startsWith('uploads/')) continue;
      const name = basename(url);
      if (name !== url.slice('uploads/'.length)) continue;
      paths.push(join(this.uploadDir, name));
    }
    return paths;
  }

  async _removePaths(paths) {
    await Promise.allSettled(paths.map((p) => fs.unlink(p)));
  }

  _buildRecord(id, catalogNo, draft, prepared, image, createdAt = Date.now()) {
    return {
      id,
      catalogNo,
      speciesId: draft.speciesId,
      title: draft.title || `观鸟图鉴 · ${draft.location.site}`,
      note: draft.note,
      date: draft.date,
      location: draft.location,
      exif: {
        ...draft.exif,
        pixelWidth: draft.exif.pixelWidth ?? prepared.width,
        pixelHeight: draft.exif.pixelHeight ?? prepared.height,
        fileSize: draft.exif.fileSize ?? prepared.full.length,
      },
      tags: draft.tags,
      image,
      isSample: false,
      createdAt,
    };
  }

  _addSpeciesIfNeeded(species, draft) {
    if (!draft.newSpecies) return false;
    if (species.some((item) => item.id === draft.newSpecies.id)) return false;
    species.push(draft.newSpecies);
    return true;
  }

  async createSighting(draft, files, meta) {
    const record = await this._serial(async () => {
      const prepared = this._prepareImage(files, meta);
      const [sightings, species] = await Promise.all([
        readJsonList(this.sightingsFile),
        readJsonList(this.speciesFile),
      ]);
      const id = `rec-${randomUUID()}`;
      const written = await this._writeImagePair(id, prepared);
      const speciesAdded = this._addSpeciesIfNeeded(species, draft);
      const record = this._buildRecord(
        id,
        this._nextCatalogNo(sightings),
        draft,
        prepared,
        written.image,
      );
      try {
        if (speciesAdded) await writeJsonAtomic(this.speciesFile, species);
        sightings.push(record);
        await writeJsonAtomic(this.sightingsFile, sightings);
      } catch (err) {
        if (speciesAdded) {
          const rolled = species.filter((item) => item.id !== draft.newSpecies.id);
          await writeJsonAtomic(this.speciesFile, rolled).catch(() => undefined);
        }
        await this._removePaths(written.paths);
        throw err;
      }
      return record;
    });
    await this._rememberPlaceSafe(record.location);
    return record;
  }

  async updateSighting(id, draft, files, meta) {
    const updated = await this._serial(async () => {
      const [sightings, species] = await Promise.all([
        readJsonList(this.sightingsFile),
        readJsonList(this.speciesFile),
      ]);
      const index = sightings.findIndex((item) => item.id === id);
      if (index < 0) throw new HttpError(404, '找不到要修改的照片');
      const old = sightings[index];
      const hasNewImage = Boolean((files && (files.full || files.thumb)) || (meta && (meta.width || meta.height)));
      let prepared = null;
      let written = null;
      if (hasNewImage) {
        prepared = this._prepareImage(files, meta);
        written = await this._writeImagePair(old.id, prepared);
      }
      const speciesAdded = this._addSpeciesIfNeeded(species, draft);
      const image = written ? written.image : old.image;
      const exif = {
        ...draft.exif,
        pixelWidth: draft.exif.pixelWidth ?? (prepared ? prepared.width : old.exif?.pixelWidth),
        pixelHeight: draft.exif.pixelHeight ?? (prepared ? prepared.height : old.exif?.pixelHeight),
        fileSize: draft.exif.fileSize ?? (prepared ? prepared.full.length : old.exif?.fileSize),
      };
      const updated = {
        ...old,
        speciesId: draft.speciesId,
        title: draft.title || `观鸟图鉴 · ${draft.location.site}`,
        note: draft.note,
        date: draft.date,
        location: draft.location,
        exif,
        tags: draft.tags,
        image,
      };
      sightings[index] = updated;
      try {
        if (speciesAdded) await writeJsonAtomic(this.speciesFile, species);
        await writeJsonAtomic(this.sightingsFile, sightings);
      } catch (err) {
        if (speciesAdded) {
          const rolled = species.filter((item) => item.id !== draft.newSpecies.id);
          await writeJsonAtomic(this.speciesFile, rolled).catch(() => undefined);
        }
        if (written) await this._removePaths(written.paths);
        throw err;
      }
      if (written) await this._removePaths(this._imagePaths(old.image));
      return updated;
    });
    await this._rememberPlaceSafe(updated.location);
    return updated;
  }

  async deleteSighting(id) {
    return this._serial(async () => {
      const sightings = await readJsonList(this.sightingsFile);
      const index = sightings.findIndex((item) => item.id === id);
      if (index < 0) throw new HttpError(404, '找不到要删除的照片');
      const [removed] = sightings.splice(index, 1);
      await writeJsonAtomic(this.sightingsFile, sightings);
      const currentSettings = await this._readHomeSettings();
      if (currentSettings.heroRecordId === id) {
        await writeJsonAtomic(this.settingsFile, {
          home: { ...currentSettings, heroRecordId: null },
        });
      }
      await this._removePaths(this._imagePaths(removed.image));
    });
  }

  async deleteCustomSpecies(id) {
    return this._serial(async () => {
      const [sightings, species] = await Promise.all([
        readJsonList(this.sightingsFile),
        readJsonList(this.speciesFile),
      ]);
      const index = species.findIndex((item) => item.id === id);
      if (index < 0) throw new HttpError(404, '找不到要删除的自定义鸟种词条');
      if (sightings.some((record) => record.speciesId === id)) {
        throw new HttpError(409, '该鸟种名下仍有照片记录，请先删除相关照片，再删除词条');
      }
      species.splice(index, 1);
      await writeJsonAtomic(this.speciesFile, species);
      return { deleted: id };
    });
  }

  async exportBackup() {
    const { sightings, species, settings, site } = await this.getContent();
    const images = {};
    for (const record of sightings) {
      const [fullPath, thumbPath] = this._imagePaths(record.image);
      try {
        const [full, thumb] = await Promise.all([fs.readFile(fullPath), fs.readFile(thumbPath)]);
        images[record.id] = {
          full: `data:${mimeFromFilename(fullPath)};base64,${full.toString('base64')}`,
          thumb: `data:${mimeFromFilename(thumbPath)};base64,${thumb.toString('base64')}`,
        };
      } catch {
        // A missing image file should not block exporting metadata for the rest.
      }
    }
    return {
      app: 'yuji-bird-journal',
      version: 2,
      exportedAt: new Date().toISOString(),
      sightings,
      species,
      images,
      settings,
      site,
    };
  }

  async importBackup(payload) {
    if (!payload || typeof payload !== 'object' || payload.app !== 'yuji-bird-journal' || !Array.isArray(payload.sightings)) {
      throw new HttpError(400, '这不是有效的羽迹备份文件');
    }
    return this._serial(async () => {
      const [sightings, species] = await Promise.all([
        readJsonList(this.sightingsFile),
        readJsonList(this.speciesFile),
      ]);
      const knownSpecies = new Set(species.map((item) => item.id));
      let speciesChanged = false;
      if (Array.isArray(payload.species)) {
        for (const raw of payload.species) {
          try {
            const clean = normalizeSpecies(raw);
            if (!knownSpecies.has(clean.id)) {
              knownSpecies.add(clean.id);
              species.push(clean);
              speciesChanged = true;
            }
          } catch {
            // Invalid species definitions are ignored; sightings using them will be skipped.
          }
        }
      }
      if (!payload.images || typeof payload.images !== 'object' || Array.isArray(payload.images)) {
        throw new HttpError(400, '备份文件缺少图片数据');
      }

      const existingIds = new Set(sightings.map((record) => record.id));
      const writtenPaths = [];
      let added = 0;
      let skipped = 0;
      for (const raw of payload.sightings) {
        if (
          !raw ||
          typeof raw.id !== 'string' ||
          !RECORD_ID_PATTERN.test(raw.id) ||
          existingIds.has(raw.id)
        ) {
          skipped++;
          continue;
        }
        let draft;
        try {
          draft = normalizeDraft({
            speciesId: raw.speciesId,
            newSpecies: raw.newSpecies,
            title: raw.title,
            note: raw.note,
            date: raw.date,
            location: raw.location,
            exif: raw.exif,
            tags: raw.tags,
          });
        } catch {
          skipped++;
          continue;
        }
        if (draft.newSpecies && !knownSpecies.has(draft.newSpecies.id)) {
          knownSpecies.add(draft.newSpecies.id);
          species.push(draft.newSpecies);
          speciesChanged = true;
        }
        const imageEntry = payload.images[raw.id];
        let decoded;
        try {
          const fullDecoded = decodeImageDataUrl(imageEntry?.full);
          const thumbDecoded = decodeImageDataUrl(imageEntry?.thumb || imageEntry?.full);
          const width = Number(raw.image?.width ?? raw.exif?.pixelWidth);
          const height = Number(raw.image?.height ?? raw.exif?.pixelHeight);
          decoded = {
            full: fullDecoded.buffer,
            thumb: thumbDecoded.buffer,
            fullType: fullDecoded,
            thumbType: thumbDecoded,
            width: Number.isInteger(width) && width > 0 && width <= 20_000 ? width : 1200,
            height: Number.isInteger(height) && height > 0 && height <= 20_000 ? height : 800,
          };
        } catch {
          skipped++;
          continue;
        }
        try {
          const written = await this._writeImagePair(raw.id, decoded);
          writtenPaths.push(...written.paths);
          const record = this._buildRecord(
            raw.id,
            this._nextCatalogNo(sightings),
            draft,
            decoded,
            written.image,
            typeof raw.createdAt === 'number' && Number.isFinite(raw.createdAt) ? raw.createdAt : Date.now() + added,
          );
          sightings.push(record);
          existingIds.add(record.id);
          added++;
        } catch {
          skipped++;
        }
      }

      try {
        if (speciesChanged) await writeJsonAtomic(this.speciesFile, species);
        await writeJsonAtomic(this.sightingsFile, sightings);
        if (payload.settings && typeof payload.settings === 'object' && payload.settings.home) {
          try {
            const home = normalizeHomeSettings(payload.settings.home);
            await writeJsonAtomic(this.settingsFile, { home });
          } catch {
            // A malformed home-page preference should not fail the data restore.
          }
        }
        if (payload.site && typeof payload.site === 'object' && !Array.isArray(payload.site)) {
          try {
            await writeJsonAtomic(this.siteFile, payload.site);
          } catch {
            // A malformed layout should not fail the data restore.
          }
        }
      } catch (err) {
        await this._removePaths(writtenPaths);
        throw err;
      }
      return { added, skipped };
    });
  }
}
