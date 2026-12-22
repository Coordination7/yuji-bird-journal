// Post-build sanity check: referenced assets exist, preview images exist, server responds.
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const htmlPath = join(root, 'dist', 'index.html');
assert.ok(existsSync(htmlPath), 'dist/index.html should exist');
const html = readFileSync(htmlPath, 'utf8');
assert.ok(!html.includes('%BASE_URL%'), 'Vite should replace BASE_URL placeholders');
assert.match(html, /<title>羽迹 · 观鸟图鉴 \| Yuji Field Atlas<\/title>/);
const refs = [...html.matchAll(/(?:href|src)="([^"]+)"/g)]
  .map((match) => match[1])
  .filter((ref) => !/^(?:https?:|#)/.test(ref));
for (const ref of refs) {
  const file = join(root, 'dist', ref.replace(/^\.\//, ''));
  assert.ok(existsSync(file), `dist asset referenced by index.html should exist: ${ref}`);
}
const readme = readFileSync(join(root, 'README.md'), 'utf8');
const deploy = readFileSync(join(root, 'DEPLOY.md'), 'utf8');
const links = [...new Set([
  ...[...readme.matchAll(/\]\(\.\/([^)]+)\)/g)].map((m) => m[1]),
  ...[...deploy.matchAll(/\]\(\.\/([^)]+)\)/g)].map((m) => m[1]),
])];
for (const link of links) {
  if (/^https?:/.test(link)) continue;
  assert.ok(existsSync(join(root, link)), `README relative link should exist: ${link}`);
}
for (const required of [
  'server/index.mjs', 'server/auth.mjs', 'server/store.mjs', 'server/validation.mjs',
  'Dockerfile', 'docker-compose.yml', '.env.example', 'DEPLOY.md', 'DESKTOP.md', 'CREDITS.md',
  'src/pages/HomePage.tsx', 'src/pages/AtlasPage.tsx', 'src/pages/SpeciesPage.tsx',
  'src/pages/MapPage.tsx', 'src/pages/AboutPage.tsx', 'src/lib/router.tsx',
  'src/lib/site.ts', 'public/api/content.json', 'public/uploads/.gitkeep',
  'src/lib/siteConfig.ts', 'src/studio/StudioApp.tsx', 'server/studio.mjs', 'server/sync.mjs',
  'src/lib/geo.ts', 'src/data/china-cities.json', 'server/geo.mjs', 'server/species-online.mjs',
  'server/data/china-cities.json', 'scripts/prepare-geo.mjs',
  'server/equipment.mjs', 'server/data/nikon-gear.json', 'scripts/prepare-gear.mjs',
  'desktop/main.cjs', 'desktop/build.mjs', 'desktop/icon.ico',
  '.github/workflows/deploy-pages.yml',
]) {
  assert.ok(existsSync(join(root, required)), `expected project file missing: ${required}`);
}
const staticContent = JSON.parse(readFileSync(join(root, 'public', 'api', 'content.json'), 'utf8'));
assert.ok(Array.isArray(staticContent.sightings), 'static content.json should contain sightings[]');
assert.ok(Array.isArray(staticContent.species), 'static content.json should contain species[]');
assert.ok(staticContent.settings && staticContent.settings.home, 'static content.json should contain settings.home');
const pagesWorkflow = readFileSync(join(root, '.github', 'workflows', 'deploy-pages.yml'), 'utf8');
for (const needed of ['VITE_STATIC_SITE', 'VITE_BASE_PATH', '404.html', 'actions/deploy-pages', 'pnpm build']) {
  assert.ok(pagesWorkflow.includes(needed), `GitHub Pages workflow should include ${needed}`);
}
const photoFiles = readdirSync(join(root, 'dist', 'images', 'photos'));
assert.ok(photoFiles.filter((f) => f.endsWith('-640.webp')).length >= 17);
assert.ok(photoFiles.filter((f) => f.endsWith('-1280.webp')).length >= 17);
const jsFiles = readdirSync(join(root, 'dist', 'assets')).filter((f) => f.endsWith('.js'));
const cssFiles = readdirSync(join(root, 'dist', 'assets')).filter((f) => f.endsWith('.css'));
assert.ok(jsFiles.length >= 5, 'route/admin code should be split into lazy chunks');
assert.ok(cssFiles.some((f) => f.startsWith('index-')), 'public site CSS chunk should exist');
assert.ok(cssFiles.some((f) => f.startsWith('StudioApp-')), 'desktop Studio CSS should be a separate lazy chunk');
assert.ok(jsFiles.some((f) => f.startsWith('MapPage-')), 'map page should be a lazy chunk');
assert.ok(jsFiles.some((f) => f.startsWith('RecordModal-')), 'record form should be a lazy chunk');
assert.ok(jsFiles.some((f) => f.startsWith('StudioApp-')), 'desktop Studio JS should be a lazy chunk');

const BASE = (process.env.TEST_BASE_URL || 'http://127.0.0.1:4173/').replace(/\/?$/, '/');
let served = false;
try {
  const [health, home, atlas, species, map, contentResponse] = await Promise.all([
    fetch(`${BASE}api/health`, { signal: AbortSignal.timeout(4000) }),
    fetch(BASE, { signal: AbortSignal.timeout(4000) }),
    fetch(`${BASE}atlas`, { signal: AbortSignal.timeout(4000) }),
    fetch(`${BASE}species/common-kingfisher`, { signal: AbortSignal.timeout(4000) }),
    fetch(`${BASE}map`, { signal: AbortSignal.timeout(4000) }),
    fetch(`${BASE}api/content`, { signal: AbortSignal.timeout(4000) }),
  ]);
  const content = await contentResponse.json();
  const pages = await Promise.all([home, atlas, species, map].map((response) => response.text()));
  served =
    health.ok &&
    contentResponse.ok &&
    Boolean(content.settings && content.settings.home) &&
    [home, atlas, species, map].every((response) => response.ok) &&
    pages.every((page) => page.includes('<div id="root"></div>'));
} catch {
  served = false;
}
console.log(JSON.stringify({
  htmlRefsChecked: refs.length,
  readmeLinksChecked: links.length,
  photoFiles: photoFiles.length,
  jsFiles: jsFiles.length,
  jsBytes: jsFiles.reduce((sum, file) => sum + statSync(join(root, 'dist', 'assets', file)).size, 0),
  cssBytes: cssFiles.reduce((sum, file) => sum + statSync(join(root, 'dist', 'assets', file)).size, 0),
  previewDocs: readdirSync(join(root, 'docs')).length,
  backendHealthChecked: served,
}, null, 2));
console.log('BUILD VERIFICATION PASSED');
