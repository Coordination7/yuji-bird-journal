// Pre-project China province outlines to compact SVG paths for the custom field map.
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const geo = JSON.parse(await readFile(join(root, 'src/data/china-provinces.json'), 'utf8'));

const MAIN = { w: 900, h: 660, x0: 22, x1: 878, y0: 24, y1: 637, lonW: 72.8, lonE: 136.0, latN: 54.5, latS: 17.0 };
const INSET = { x: 750, y: 482, w: 122, h: 154, lonW: 106.5, lonE: 123.2, latN: 23.2, latS: 3.0 };
const project = (lon, lat, box) => [
  +(box.x0 + ((lon - box.lonW) / (box.lonE - box.lonW)) * (box.x1 - box.x0)).toFixed(1),
  +(box.y0 + ((box.latN - lat) / (box.latN - box.latS)) * (box.y1 - box.y0)).toFixed(1),
];

function ringPath(ring, box, minDist = 0.45) {
  const pts = ring.map(([lon, lat]) => project(lon, lat, box));
  const kept = [pts[0]];
  let last = pts[0];
  for (let i = 1; i < pts.length - 1; i++) {
    const p = pts[i];
    if (Math.hypot(p[0] - last[0], p[1] - last[1]) >= minDist) {
      kept.push(p);
      last = p;
    }
  }
  kept.push(pts[pts.length - 1]);
  return kept.map((p, i) => `${i === 0 ? 'M' : 'L'}${p[0]} ${p[1]}`).join('') + 'Z';
}

function polysOf(geometry) {
  return geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates;
}

const shortName = (name) =>
  name
    .replace(/(壮族自治区|回族自治区|维吾尔自治区|特别行政区|自治区|省|市)$/u, '')
    .trim();

const features = [];
const insetPolys = [];
for (const f of geo.features) {
  const name = f.properties.name || '南海诸岛';
  const mainRings = [];
  for (const poly of polysOf(f.geometry)) {
    const ring = poly[0];
    let maxLat = -90, maxLon = -180, minLon = 180;
    for (const [lon, lat] of ring) {
      maxLat = Math.max(maxLat, lat);
      maxLon = Math.max(maxLon, lon);
      minLon = Math.min(minLon, lon);
    }
    // Main map: cut out the far-south reefs, which belong in the inset.
    if (maxLat >= 17.2) mainRings.push(ring);
    if (maxLat < 22.3 && minLon > 106 && maxLon < 124) {
      for (const r of poly) insetPolys.push(r);
    }
  }
  const d = mainRings.map((r) => ringPath(r, MAIN)).join('');
  if (!d) continue;
  features.push({ name, short: shortName(name) || name, d });
}

// Inset paths use their own tiny projection, nested inside the inset panel.
const insetBox = { ...INSET, x0: INSET.x + 8, x1: INSET.x + INSET.w - 8, y0: INSET.y + 22, y1: INSET.y + INSET.h - 7 };
const insetD = insetPolys.map((r) => ringPath(r, insetBox, 0.2)).join('');

const out = { width: MAIN.w, height: MAIN.h, inset: INSET, projection: MAIN, features, insetD };
await writeFile(join(root, 'src/data/china-map.json'), JSON.stringify(out));
console.log('features', features.length, 'bytes', JSON.stringify(out).length);
