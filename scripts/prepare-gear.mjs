// Build the small local Nikon baseline for the camera / lens pickers.
// The full camera & lens catalogues stay online (see server/equipment.mjs);
// these common Nikon bodies + Nikkor lenses are bundled so the picker is
// immediately useful and still works offline. Usage counts are NEVER derived
// from this file or from sample photos — only from uploaded sightings in the
// local database (server/equipment.mjs).
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const LENS_DB_URL = 'https://cdn.jsdelivr.net/gh/Luminoid/lens-db@main/data/lenses.json';
const CAMERA_DB_URL = 'https://cdn.jsdelivr.net/gh/Rayan749/CameraDatabase@main/data/camera_data.json';

// Common birding / general Nikon bodies, most common first.
const CAMERA_ORDER = [
  'Z8', 'Z9', 'Z6 III', 'Z6 II', 'Z5 II', 'Zf', 'Z7 II', 'Z50 II', 'Z30', 'Z fc',
  'Z50', 'Z5', 'Z6', 'Z7', 'ZR', 'D850', 'D500', 'D780', 'D750', 'D7200',
  'D7100', 'D610', 'D6', 'D5', 'D4S',
];

// Common birding / general Nikon Z lenses, most common first (must exist in LensDB).
const Z_LENS_ORDER = [
  'NIKKOR Z 600mm f/4 TC VR S',
  'NIKKOR Z 400mm f/2.8 TC VR S',
  'NIKKOR Z 800mm f/6.3 VR S',
  'NIKKOR Z 600mm f/6.3 VR S',
  'NIKKOR Z 400mm f/4.5 VR S',
  'NIKKOR Z 180-600mm f/5.6-6.3 VR',
  'NIKKOR Z 100-400mm f/4.5-5.6 VR S',
  'NIKKOR Z 120-300mm f/2.8 TC VR S',
  'NIKKOR Z 70-200mm f/2.8 VR S',
  'NIKKOR Z 70-200mm f/2.8 VR S II',
  'NIKKOR Z 24-120mm f/4 S',
  'NIKKOR Z 24-70mm f/2.8 S',
  'NIKKOR Z 24-70mm f/2.8 S II',
  'NIKKOR Z 24-70mm f/4 S',
  'NIKKOR Z 24-200mm f/4-6.3 VR',
  'NIKKOR Z 28-400mm f/4-8 VR',
  'NIKKOR Z 70-180mm f/2.8',
  'NIKKOR Z 28-75mm f/2.8',
  'NIKKOR Z 85mm f/1.2 S',
  'NIKKOR Z 85mm f/1.8 S',
  'NIKKOR Z 50mm f/1.8 S',
  'NIKKOR Z 35mm f/1.8 S',
  'NIKKOR Z MC 105mm f/2.8 VR S',
  'NIKKOR Z 135mm f/1.8 S Plena',
  'NIKKOR Z 24-105mm f/4-7.1',
  'NIKKOR Z 28-135mm f/4 PZ',
];

// Classic Nikon F-mount birding lenses still widely used; names follow Nikon's
// official naming. LensDB only covers modern mirrorless systems, so these are
// curated here by hand.
const F_LENS_ORDER = [
  'AF-S NIKKOR 600mm f/4E FL ED VR',
  'AF-S NIKKOR 500mm f/4E FL ED VR',
  'AF-S NIKKOR 800mm f/5.6E FL ED VR',
  'AF-S NIKKOR 500mm f/5.6E PF ED VR',
  'AF-S NIKKOR 300mm f/4E PF ED VR',
  'AF-S NIKKOR 200-500mm f/5.6E ED VR',
  'AF-S NIKKOR 80-400mm f/4.5-5.6G ED VR',
  'AF-S NIKKOR 70-200mm f/2.8E FL ED VR',
  'AF-S NIKKOR 200-400mm f/4G ED VR II',
  'AF-S NIKKOR 300mm f/2.8G ED VR II',
  'AF-S NIKKOR 70-200mm f/4G ED VR',
  'AF-S NIKKOR 24-120mm f/4G ED VR',
  'AF-S NIKKOR 105mm f/1.4E ED',
  'AF-S NIKKOR 200mm f/2G ED VR II',
];

async function getJson(url) {
  let lastErr;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': 'YujiAtlasStudio/1.0 (+https://github.com/Coordination7/yuji-bird-journal)' },
        signal: AbortSignal.timeout(60000),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } catch (err) {
      lastErr = err;
      await new Promise((resolve) => setTimeout(resolve, 700 * (attempt + 1)));
    }
  }
  throw lastErr;
}

const [lensDb, cameraDb] = await Promise.all([getJson(LENS_DB_URL), getJson(CAMERA_DB_URL)]);
const cameraRows = Array.isArray(cameraDb) ? cameraDb : cameraDb.cameras || [];
const lensRows = Array.isArray(lensDb) ? lensDb : lensDb.lenses || [];

const cameras = [];
for (const model of CAMERA_ORDER) {
  const row = cameraRows.find(
    (item) => item.Brand === 'Nikon' && String(item.Model || '').toLowerCase() === model.toLowerCase(),
  );
  if (!row) {
    console.warn(`camera not found in CameraDatabase: Nikon ${model}`);
    continue;
  }
  cameras.push({
    name: `Nikon ${model}`,
    brand: 'Nikon',
    model,
    year: Number(row.Year) || null,
    rank: cameras.length + 1,
  });
}

const lenses = [];
for (const name of Z_LENS_ORDER) {
  const row = lensRows.find((item) => item.brand === 'Nikon' && item.model === name);
  if (!row) {
    console.warn(`Z lens not found in LensDB: ${name}`);
    continue;
  }
  lenses.push({
    name,
    brand: 'Nikon',
    model: name,
    mount: (row.mounts || ['Nikon Z'])[0] || 'Nikon Z',
    year: Number(row.year) || null,
    rank: lenses.length + 1,
  });
}
for (const name of F_LENS_ORDER) {
  lenses.push({
    name,
    brand: 'Nikon',
    model: name,
    mount: 'Nikon F',
    year: null,
    rank: lenses.length + 1,
  });
}

const payload = {
  generatedAt: new Date().toISOString(),
  note: 'Local common Nikon baseline only. Runtime usage counts come exclusively from uploaded sightings; bundled sample photos are never counted.',
  sources: [
    {
      name: 'LensDB',
      url: 'https://github.com/Luminoid/lens-db',
      license: 'CC BY-NC-SA 4.0',
      usage: 'Nikon Z lens model names, mounts and years',
    },
    {
      name: 'Camera Database',
      url: 'https://github.com/Rayan749/CameraDatabase',
      license: 'MIT',
      usage: 'Nikon camera body names and years',
    },
    {
      name: 'Nikon official model naming (manually curated)',
      url: 'https://www.nikon.com/',
      license: 'Model names are factual identifiers',
      usage: 'Nikon F-mount lens names; curation order',
    },
  ],
  cameras,
  lenses,
};

await mkdir(join(root, 'server', 'data'), { recursive: true });
await writeFile(join(root, 'server', 'data', 'nikon-gear.json'), `${JSON.stringify(payload, null, 2)}\n`, 'utf8');
console.log(`wrote ${cameras.length} Nikon cameras, ${lenses.length} Nikon lenses`);
console.log('Z lenses local:', lenses.filter((l) => l.mount === 'Nikon Z').length, '| F lenses:', lenses.filter((l) => l.mount === 'Nikon F').length);
for (const name of ['Nikon Z8', 'NIKKOR Z 600mm f/4 TC VR S', 'AF-S NIKKOR 500mm f/5.6E PF ED VR']) {
  console.log('has', name, [...cameras, ...lenses].some((x) => x.name === name));
}
