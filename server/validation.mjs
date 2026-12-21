// Validation and normalisation helpers shared by all admin write endpoints.

export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.name = 'HttpError';
    this.status = status;
  }
}

export const BIRD_GROUPS = ['鸣禽', '涉禽', '游禽', '猛禽', '攀禽', '陆禽'];
export const IUCN_CODES = ['LC', 'NT', 'VU', 'EN', 'CR', 'EW', 'EX', 'DD', 'NE'];
export const ID_PATTERN = /^[a-zA-Z0-9][a-zA-Z0-9_-]{1,80}$/;
export const RECORD_ID_PATTERN = /^[a-zA-Z0-9][a-zA-Z0-9_-]{4,100}$/;

const EXIF_STRING_KEYS = [
  'camera', 'lens', 'focalLength', 'focalLength35', 'aperture', 'shutter',
  'exposureCompensation', 'exposureProgram', 'meteringMode', 'whiteBalance',
  'colorSpace', 'focusMode', 'software',
];

export function cleanText(value, maxLength, label = '字段') {
  if (value === undefined || value === null) return '';
  if (typeof value !== 'string') throw new HttpError(400, `${label}格式不正确`);
  const text = value.replace(/\0/g, '').trim();
  if (text.length > maxLength) throw new HttpError(400, `${label}过长（上限 ${maxLength} 字符）`);
  return text;
}

function optionalNumber(value, label) {
  if (value === undefined || value === null || value === '') return undefined;
  if (typeof value !== 'number' || !Number.isFinite(value)) throw new HttpError(400, `${label}应为数字`);
  return value;
}

export function normalizeSpecies(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new HttpError(400, '新鸟种档案格式不正确');
  }
  const id = cleanText(raw.id, 80, '鸟种 ID');
  if (!ID_PATTERN.test(id)) throw new HttpError(400, '新鸟种 ID 不合法');
  const name = cleanText(raw.name, 60, '鸟种中文名');
  if (!name) throw new HttpError(400, '新鸟种需要一个中文名');
  const group = cleanText(raw.group, 10, '生态类群') || '鸣禽';
  if (!BIRD_GROUPS.includes(group)) throw new HttpError(400, '生态类群不在允许范围内');
  const iucn = cleanText(raw.iucn, 2, 'IUCN 等级') || 'LC';
  if (!IUCN_CODES.includes(iucn)) throw new HttpError(400, 'IUCN 等级不在允许范围内');
  const protection = cleanText(raw.protection, 40, '保护级别');
  return {
    id,
    name,
    englishName: cleanText(raw.englishName, 120, '英文名') || '—',
    latinName: cleanText(raw.latinName, 120, '学名') || '—',
    group,
    order: cleanText(raw.order, 60, '目') || '—',
    family: cleanText(raw.family, 60, '科') || '—',
    residency: cleanText(raw.residency, 30, '居留型') || '留鸟',
    iucn,
    protection: protection || undefined,
    endemic: Boolean(raw.endemic),
    length: cleanText(raw.length, 40, '体长') || '—',
    habitat: cleanText(raw.habitat, 180, '栖息地') || '—',
    description: cleanText(raw.description, 900, '简介') || '这是一位新朋友，还没有写下更多介绍。',
  };
}

function normalizeExif(raw) {
  const out = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const key of EXIF_STRING_KEYS) {
    if (raw[key] === undefined || raw[key] === null || raw[key] === '') continue;
    if (typeof raw[key] !== 'string') throw new HttpError(400, `拍摄参数 ${key} 格式不正确`);
    const value = raw[key].replace(/\0/g, '').trim();
    if (!value) continue;
    if (value.length > 160) throw new HttpError(400, `拍摄参数 ${key} 过长`);
    out[key] = value;
  }
  if (raw.iso !== undefined && raw.iso !== null && raw.iso !== '') {
    if (typeof raw.iso !== 'number' || !Number.isFinite(raw.iso) || raw.iso <= 0 || raw.iso > 2_000_000) {
      throw new HttpError(400, 'ISO 参数格式不正确');
    }
    out.iso = Math.round(raw.iso);
  }
  for (const key of ['pixelWidth', 'pixelHeight']) {
    if (raw[key] !== undefined && raw[key] !== null) {
      const n = optionalNumber(raw[key], '图片尺寸');
      if (n !== undefined) {
        if (n <= 0 || n > 20_000) throw new HttpError(400, '图片尺寸格式不正确');
        out[key] = Math.round(n);
      }
    }
  }
  if (raw.fileSize !== undefined && raw.fileSize !== null) {
    const n = optionalNumber(raw.fileSize, '文件大小');
    if (n !== undefined) {
      if (n < 0 || n > 300 * 1024 * 1024) throw new HttpError(400, '文件大小格式不正确');
      out.fileSize = Math.round(n);
    }
  }
  return out;
}

function normalizeLocation(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new HttpError(400, '请填写观测地点');
  }
  const province = cleanText(raw.province, 40, '省份');
  const city = cleanText(raw.city, 40, '城市');
  const site = cleanText(raw.site, 100, '具体地点');
  if (!province) throw new HttpError(400, '请填写省份或地区');
  if (!city) throw new HttpError(400, '请填写城市');
  if (!site) throw new HttpError(400, '请填写具体的观测地点');

  const latitude = optionalNumber(raw.latitude, '纬度');
  const longitude = optionalNumber(raw.longitude, '经度');
  if ((latitude === undefined) !== (longitude === undefined)) {
    throw new HttpError(400, '经度和纬度需要同时填写');
  }
  if (latitude !== undefined) {
    if (latitude < -90 || latitude > 90) throw new HttpError(400, '纬度需在 -90 到 90 之间');
    if (longitude < -180 || longitude > 180) throw new HttpError(400, '经度需在 -180 到 180 之间');
  }
  const altitude = optionalNumber(raw.altitude, '海拔');
  if (altitude !== undefined && (altitude < -500 || altitude > 9500)) {
    throw new HttpError(400, '海拔数值超出合理范围');
  }
  const location = { province, city, site };
  if (latitude !== undefined) {
    location.latitude = Math.round(latitude * 100000) / 100000;
    location.longitude = Math.round(longitude * 100000) / 100000;
  }
  if (altitude !== undefined) location.altitude = Math.round(altitude * 10) / 10;
  if (raw.sensitive) location.sensitive = true;
  return location;
}

function normalizeTags(raw) {
  if (!Array.isArray(raw)) return [];
  const tags = [];
  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const tag = item.replace(/\0/g, '').trim().replace(/^#+/, '').slice(0, 24);
    if (tag && !tags.includes(tag)) tags.push(tag);
    if (tags.length >= 8) break;
  }
  return tags;
}

/**
 * Validate a sighting draft coming from the admin UI or backup import.
 * Only known fields survive; arbitrary properties are never stored.
 */
export function normalizeDraft(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new HttpError(400, '照片数据格式不正确');
  }
  const speciesId = cleanText(raw.speciesId, 80, '鸟种');
  if (!ID_PATTERN.test(speciesId)) throw new HttpError(400, '请选择一个有效的鸟种');
  let newSpecies;
  if (raw.newSpecies) {
    newSpecies = normalizeSpecies(raw.newSpecies);
    if (newSpecies.id !== speciesId) throw new HttpError(400, '新鸟种档案与所选鸟种不一致');
  }
  const date = cleanText(raw.date, 20, '拍摄时间');
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(date) || Number.isNaN(Date.parse(`${date}:00`))) {
    throw new HttpError(400, '拍摄日期或时间格式不正确');
  }
  const note = cleanText(raw.note, 1200, '观察手记');
  return {
    speciesId,
    newSpecies,
    title: cleanText(raw.title, 80, '照片标题'),
    note,
    date,
    location: normalizeLocation(raw.location),
    exif: normalizeExif(raw.exif),
    tags: normalizeTags(raw.tags),
  };
}

/** Detect allowed image types from magic bytes rather than trusting MIME headers. */
export function detectImage(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12) return null;
  if (buffer.subarray(0, 4).toString('ascii') === 'RIFF' && buffer.subarray(8, 12).toString('ascii') === 'WEBP') {
    return { mime: 'image/webp', ext: 'webp' };
  }
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { mime: 'image/jpeg', ext: 'jpg' };
  }
  if (buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    return { mime: 'image/png', ext: 'png' };
  }
  return null;
}

export function mimeFromFilename(filename) {
  const ext = String(filename).toLowerCase().split('.').pop();
  if (ext === 'webp') return 'image/webp';
  if (ext === 'png') return 'image/png';
  if (ext === 'jpg' || ext === 'jpeg') return 'image/jpeg';
  return 'application/octet-stream';
}

export function decodeImageDataUrl(dataUrl) {
  if (typeof dataUrl !== 'string') throw new HttpError(400, '图片数据缺失');
  const match = dataUrl.match(/^data:(image\/(?:webp|jpeg|png));base64,([A-Za-z0-9+/=\r\n]+)$/);
  if (!match) throw new HttpError(400, '图片数据格式不正确');
  const buffer = Buffer.from(match[2].replace(/\s+/g, ''), 'base64');
  const detected = detectImage(buffer);
  if (!detected) throw new HttpError(400, '不支持的图片格式');
  return { buffer, mime: detected.mime, ext: detected.ext };
}
