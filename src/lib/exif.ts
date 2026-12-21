import { parse } from 'exifr';
import type { PhotoMeta } from './types';

export interface ParsedExif {
  meta: PhotoMeta;
  date?: string;
  latitude?: number;
  longitude?: number;
  altitude?: number;
  found: boolean;
}

type Loose = Record<string, unknown>;

function firstNumber(value: unknown): number | undefined {
  if (Array.isArray(value)) {
    for (const item of value) {
      const n = firstNumber(item);
      if (n !== undefined) return n;
    }
    return undefined;
  }
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string') {
    const m = value.replace(',', '.').match(/-?\d+(?:\.\d+)?/);
    if (m) {
      const n = Number(m[0]);
      if (Number.isFinite(n)) return n;
    }
  }
  return undefined;
}

function cleanString(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const cleaned = value.replace(/\0/g, '').trim();
  if (!cleaned || /^-+$/.test(cleaned)) return undefined;
  return cleaned;
}

function titleBrand(make: string): string {
  const known: Record<string, string> = {
    NIKON: 'Nikon',
    'NIKON CORPORATION': 'Nikon',
    CANON: 'Canon',
    SONY: 'Sony',
    FUJIFILM: 'FUJIFILM',
    'OLYMPUS CORPORATION': 'OM System',
    'OM DIGITAL SOLUTIONS': 'OM System',
    PANASONIC: 'Panasonic',
    LEICA: 'Leica',
    PENTAX: 'PENTAX',
    RICOH: 'RICOH',
    APPLE: 'Apple',
    SAMSUNG: 'Samsung',
    XIAOMI: 'Xiaomi',
    HUAWEI: 'HUAWEI',
    VIVO: 'vivo',
    OPPO: 'OPPO',
    GOOGLE: 'Google',
    DJI: 'DJI',
    SIGMA: 'Sigma',
    HASSELBLAD: 'Hasselblad',
  };
  const upper = make.replace(/\s+/g, ' ').trim();
  if (known[upper]) return known[upper];
  const stripped = upper.replace(/ (CORPORATION|INC\.?|CO\.,? LTD\.?|COMPANY)$/i, '');
  if (known[stripped]) return known[stripped];
  return stripped
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function cleanCamera(makeRaw: unknown, modelRaw: unknown): string | undefined {
  const make = cleanString(makeRaw);
  const model = cleanString(modelRaw);
  if (!make && !model) return undefined;
  if (!model) return make ? titleBrand(make) : undefined;
  if (!make) return model;
  const brand = titleBrand(make);
  const modelNorm = model.replace(new RegExp(`^${make}\\s*`, 'i'), '').trim();
  if (modelNorm.toLowerCase().startsWith(brand.toLowerCase())) {
    return `${brand}${modelNorm.slice(brand.length)}`;
  }
  // Canon models such as "Canon EOS R5" already contain the brand.
  const makeWord = make.toLowerCase().split(' ')[0];
  if (modelNorm.toLowerCase().startsWith(makeWord)) {
    return `${brand}${modelNorm.slice(makeWord.length)}`;
  }
  return `${brand} ${modelNorm}`.trim();
}

function formatShutter(value: unknown): string | undefined {
  if (typeof value === 'string') {
    const v = value.trim();
    if (!v) return undefined;
    if (/s$/i.test(v)) return v.replace(/\s*s$/i, ' s');
    const n = firstNumber(v);
    if (n === undefined) return v;
    return formatShutter(n);
  }
  const t = firstNumber(value);
  if (t === undefined || t <= 0) return undefined;
  if (t < 1) return `1/${Math.max(1, Math.round(1 / t))} s`;
  return `${Number(t.toFixed(t < 10 ? 1 : 0))} s`;
}

function formatAperture(value: unknown): string | undefined {
  if (typeof value === 'string' && value.trim().toLowerCase().startsWith('f')) {
    return value.trim().replace(/^f\/?/i, 'f/');
  }
  const n = firstNumber(value);
  if (n === undefined) return undefined;
  return `f/${Number(n.toFixed(1))}`;
}

function formatFocal(value: unknown): string | undefined {
  if (typeof value === 'string' && /mm/i.test(value)) return value.trim().replace(/\s*mm/i, ' mm');
  const n = firstNumber(value);
  if (n === undefined) return undefined;
  return `${Math.round(n)} mm`;
}

function formatEv(value: unknown): string | undefined {
  const n = firstNumber(value);
  if (n === undefined) return undefined;
  const rounded = Math.round(n * 10) / 10;
  if (rounded === 0) return '0.0 EV';
  return `${rounded > 0 ? '+' : '−'}${Math.abs(rounded).toFixed(1)} EV`;
}

const PROGRAM_MAP: Record<number, string> = {
  0: '未定义',
  1: '手动 (M)',
  2: '程序自动 (P)',
  3: '光圈优先 (A)',
  4: '快门优先 (S)',
  5: '创意模式',
  6: '运动模式',
  7: '人像模式',
  8: '风景模式',
};

function formatProgram(value: unknown): string | undefined {
  const n = firstNumber(value);
  if (n !== undefined) {
    if (PROGRAM_MAP[n]) return PROGRAM_MAP[n].replace(' (A)', '').replace(' (S)', '').replace(' (P)', '');
    return undefined;
  }
  const s = cleanString(value)?.toLowerCase();
  if (!s) return undefined;
  if (s.includes('manual')) return '手动 (M)';
  if (s.includes('aperture')) return '光圈优先';
  if (s.includes('shutter')) return '快门优先';
  if (s.includes('program') || s.includes('normal')) return '程序自动';
  return cleanString(value);
}

function formatMetering(value: unknown): string | undefined {
  const n = firstNumber(value);
  if (n !== undefined && typeof value !== 'string') {
    const map: Record<number, string> = {
      0: '未知',
      1: '平均测光',
      2: '中央重点测光',
      3: '点测光',
      4: '多点测光',
      5: '矩阵测光',
      6: '局部测光',
      255: '其他',
    };
    return map[n];
  }
  const s = cleanString(value)?.toLowerCase();
  if (!s) return undefined;
  if (s.includes('spot')) return '点测光';
  if (s.includes('center')) return '中央重点测光';
  if (s.includes('pattern') || s.includes('evaluative') || s.includes('multi-segment')) return '矩阵测光';
  if (s.includes('partial')) return '局部测光';
  if (s.includes('average')) return '平均测光';
  return cleanString(value);
}

function formatWhiteBalance(value: unknown): string | undefined {
  const n = firstNumber(value);
  if (n !== undefined && typeof value !== 'string') return n === 0 ? '自动 (AWB)' : '手动';
  const s = cleanString(value)?.toLowerCase();
  if (!s) return undefined;
  if (s.includes('auto')) return '自动 (AWB)';
  if (s.includes('manual')) return '手动';
  return cleanString(value);
}

function formatColorSpace(value: unknown): string | undefined {
  const s = cleanString(value)?.toLowerCase();
  if (s) {
    if (s === '1' || s.includes('srgb')) return 'sRGB';
    if (s.includes('adobe')) return 'Adobe RGB';
    if (s.includes('uncalibrated')) return '未校准';
    return cleanString(value);
  }
  const n = firstNumber(value);
  if (n === 1) return 'sRGB';
  if (n === 65535) return '未校准';
  return undefined;
}

function dateToLocalInput(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function parseExifDate(value: unknown): string | undefined {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    // EXIF dates carry no timezone. exifr usually returns a local Date already;
    // use its local components so the displayed time matches what the camera wrote.
    return dateToLocalInput(value);
  }
  if (typeof value === 'string') {
    const m = value.match(/(\d{4})[:\-](\d{2})[:\-](\d{2})[T ](\d{2}):(\d{2})/);
    if (m) return `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}`;
  }
  return undefined;
}

export async function readPhotoExif(file: Blob): Promise<ParsedExif> {
  let raw: Loose | undefined;
  try {
    raw = (await parse(file, {
      tiff: true,
      exif: true,
      gps: true,
      mergeOutput: true,
      sanitize: true,
    })) as Loose | undefined;
  } catch {
    raw = undefined;
  }
  if (!raw) return { meta: {}, found: false };

  const get = (...keys: string[]): unknown => {
    for (const key of keys) {
      const v = raw?.[key];
      if (v !== undefined && v !== null && v !== '') return v;
    }
    return undefined;
  };

  const meta: PhotoMeta = {};
  const camera = cleanCamera(get('Make'), get('Model'));
  if (camera) meta.camera = camera;
  const lens = cleanString(get('LensModel', 'Lens', 'LensInfo'));
  if (lens) meta.lens = lens;
  const focal = formatFocal(get('FocalLength'));
  if (focal) meta.focalLength = focal;
  const focalNumber = firstNumber(get('FocalLength'));
  const focal35 = firstNumber(get('FocalLengthIn35mmFormat'));
  if (focal35 && (!focalNumber || Math.abs(focal35 - focalNumber) > 0.5)) {
    meta.focalLength35 = `${Math.round(focal35)} mm`;
  }
  const aperture = formatAperture(get('FNumber', 'ApertureValue'));
  if (aperture) meta.aperture = aperture;
  const shutter = formatShutter(get('ExposureTime', 'ShutterSpeedValue'));
  if (shutter) meta.shutter = shutter;
  const isoRaw = get('ISO', 'ISOSpeedRatings', 'ISOSpeed');
  const iso = firstNumber(isoRaw);
  if (iso) meta.iso = Math.round(iso);
  const ev = formatEv(get('ExposureCompensation'));
  if (ev) meta.exposureCompensation = ev;
  const program = formatProgram(get('ExposureProgram'));
  if (program) meta.exposureProgram = program;
  const metering = formatMetering(get('MeteringMode'));
  if (metering) meta.meteringMode = metering;
  const wb = formatWhiteBalance(get('WhiteBalance'));
  if (wb) meta.whiteBalance = wb;
  const colorSpace = formatColorSpace(get('ColorSpace'));
  if (colorSpace) meta.colorSpace = colorSpace;
  const software = cleanString(get('Software'));
  if (software) meta.software = software;

  const date = parseExifDate(get('DateTimeOriginal', 'CreateDate', 'ModifyDate'));

  const lat = firstNumber(get('latitude', 'GPSLatitude'));
  const lng = firstNumber(get('longitude', 'GPSLongitude'));
  const alt = firstNumber(get('GPSAltitude'));
  const validGps =
    lat !== undefined && lng !== undefined && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && !(lat === 0 && lng === 0);

  const found = Object.keys(meta).length > 0 || date !== undefined || validGps;
  return {
    meta,
    date,
    latitude: validGps ? lat : undefined,
    longitude: validGps ? lng : undefined,
    altitude: alt !== undefined ? Math.round(alt * 10) / 10 : undefined,
    found,
  };
}
