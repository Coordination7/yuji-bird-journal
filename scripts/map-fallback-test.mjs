// Map fallback verification for records saved without GPS (ONLINE_CONTRACT §5).
// Requires a clean 4180 test server with an isolated DATA_DIR, e.g.:
//   $env:PORT='4180'; $env:HOST='127.0.0.1'; $env:ADMIN_PASSWORD='yuji-test-admin-2026'
//   $env:SESSION_SECRET='...'; $env:DATA_DIR='_testdata_map'; node server/index.mjs
//   $env:TEST_BASE_URL='http://127.0.0.1:4180/'; node _tmp/map-fallback-test.mjs
// Creates 4 remote records through POST /api/studio/sightings:
//   浙江/杭州, 浙江/宁波, 云南/大理 → no lat/lng, must appear at city centres
//   火星/火星城 → no lat/lng, must stay unmapped
// Then asserts the map / detail behaviour, deletes the records again and leaves
// the data directory at its baseline (0 remote records, empty site).
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const BASE = (process.env.TEST_BASE_URL || 'http://127.0.0.1:4180/').replace(/\/?$/, '/');
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const FIXTURE = join(ROOT, 'tests', 'fixtures', 'test-kingfisher-exif.jpg');

let checks = 0;
const ok = (condition, message) => {
  assert.ok(condition, message);
  checks += 1;
};
const eq = (actual, expected, message) => {
  assert.equal(actual, expected, message);
  checks += 1;
};
const log = (message) => console.log('  OK', message);
const createdIds = [];

async function apiContent() {
  const response = await fetch(`${BASE}api/content`);
  assert.equal(response.status, 200, `GET /api/content failed: ${response.status}`);
  return response.json();
}

async function uploadRecord({ speciesId, title, note, date, location }) {
  const image = await readFile(FIXTURE);
  const form = new FormData();
  form.append(
    'data',
    JSON.stringify({
      speciesId,
      title,
      note,
      date,
      location,
      exif: {
        camera: 'Test Camera',
        lens: 'Test Lens',
        focalLength: '500 mm',
        aperture: 'f/5.6',
        shutter: '1/1000 s',
        iso: 400,
      },
      tags: ['地图测试'],
    }),
  );
  form.append('full', new Blob([image], { type: 'image/jpeg' }), 'map-full.jpg');
  form.append('thumb', new Blob([image], { type: 'image/jpeg' }), 'map-thumb.jpg');
  form.append('meta', JSON.stringify({ width: 1200, height: 800 }));
  const response = await fetch(`${BASE}api/studio/sightings`, { method: 'POST', body: form });
  const body = await response.text();
  assert.equal(response.status, 201, `POST /api/studio/sightings failed: ${response.status} ${body}`);
  const sighting = JSON.parse(body).sighting;
  createdIds.push(sighting.id);
  return sighting;
}

async function deleteRecord(id) {
  const response = await fetch(`${BASE}api/studio/sightings/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
  assert.ok(
    response.status === 204 || response.status === 404,
    `DELETE /api/studio/sightings/${id} failed: ${response.status}`,
  );
  const index = createdIds.indexOf(id);
  if (index >= 0) createdIds.splice(index, 1);
}

const browser = await chromium.launch({
  executablePath: 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  headless: true,
  args: ['--no-sandbox', '--disable-gpu', '--disable-crash-reporter'],
});
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
const page = await context.newPage();
const errors = [];
page.on('console', (msg) => {
  if (msg.type() === 'error') errors.push(`[console] ${msg.text()}`);
});
page.on('pageerror', (err) => errors.push(`[pageerror] ${err.message}`));

const text = async (selector) => (await page.locator(selector).first().innerText()).trim();
const allText = async (selector) => (await page.locator(selector).allInnerTexts()).map((v) => v.trim());
async function open(path = '/') {
  await page.goto(new URL(path.replace(/^\//, ''), BASE).href, {
    waitUntil: 'networkidle',
    timeout: 45000,
  });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(350);
}

try {
  // -------------------------------------------------------------------------
  // 0. Baseline: clean store, every sample record has real coordinates.
  // -------------------------------------------------------------------------
  console.log('\n[0] Baseline map (clean DATA_DIR, sample records with GPS)');
  const initial = await apiContent();
  eq(initial.sightings.length, 0, 'map fallback test requires a clean DATA_DIR (no remote sightings)');
  await open('/map');
  await page.waitForTimeout(700);
  const baselineMarkers = await page.locator('.map-marker').count();
  ok(baselineMarkers >= 14, `baseline map renders the 14 city groups (got ${baselineMarkers})`);
  eq(await page.locator('.map-unmapped').count(), 0, 'baseline: no unmapped hint');
  const baselineChips = await allText('.city-chip');
  ok(baselineChips.some((label) => label.includes('杭州')));
  ok(baselineChips.some((label) => label.includes('大理')));
  ok(!baselineChips.some((label) => label.includes('宁波')));
  ok((await text('.map-panel-head p')).includes('17 次相遇'), 'baseline map counts all 17 sample records');
  log('baseline: 14 markers, no unmapped hint, 17 sample records mapped by their GPS');

  // -------------------------------------------------------------------------
  // 1. Create no-GPS records (and one unmappable record) via the real API.
  // -------------------------------------------------------------------------
  console.log('\n[1] Create no-GPS records via POST /api/studio/sightings');
  const hangzhou = await uploadRecord({
    speciesId: 'common-kingfisher',
    title: '无坐标杭州记录',
    note: '无 GPS 的杭州记录，用于验证城市中心 fallback。',
    date: '2026-12-20T09:10',
    location: { province: '浙江', city: '杭州', site: '无坐标测试点' },
  });
  const ningbo = await uploadRecord({
    speciesId: 'little-egret',
    title: '无坐标宁波记录',
    note: '无 GPS 的宁波记录，用于验证城市中心 fallback。',
    date: '2026-12-20T10:20',
    location: { province: '浙江', city: '宁波', site: '宁波无坐标测试点' },
  });
  const dali = await uploadRecord({
    speciesId: 'white-wagtail',
    title: '无坐标大理记录',
    note: '无 GPS 的大理记录，用于验证城市中心 fallback。',
    date: '2026-12-20T11:30',
    location: { province: '云南', city: '大理', site: '大理无坐标测试点' },
  });
  const mars = await uploadRecord({
    speciesId: 'common-kingfisher',
    title: '火星未定位记录',
    note: '省份与城市都无法解析，应继续计入 unmapped。',
    date: '2026-12-20T12:40',
    location: { province: '火星', city: '火星城', site: '火星无坐标测试点' },
  });
  for (const [name, record] of Object.entries({ hangzhou, ningbo, dali, mars })) {
    ok(
      record.location.latitude === undefined && record.location.longitude === undefined,
      `${name}: the created record really has no latitude/longitude`,
    );
  }
  const uploadedContent = await apiContent();
  eq(uploadedContent.sightings.length, 4, '4 remote test records exist on the server');
  eq(
    uploadedContent.sightings.filter((record) => record.location.latitude == null && record.location.longitude == null).length,
    4,
    'all 4 remote records are stored without coordinates',
  );
  log('created 3 no-GPS city records (杭州/宁波/大理) + 1 unmappable record (火星/火星城)');

  // -------------------------------------------------------------------------
  // 2. /map: city-centre fallback groups, no extra unmapped count.
  // -------------------------------------------------------------------------
  console.log('\n[2] /map groups: no-GPS 杭州/宁波/大理 appear, 火星 stays unmapped');
  await open('/map');
  await page.waitForTimeout(700);
  eq(
    await page.locator('.map-marker').count(),
    baselineMarkers + 1,
    '宁波 adds one marker; 杭州/大理 already existed; 火星 has no marker',
  );
  const markerLabels = await page
    .locator('.map-marker')
    .evaluateAll((els) => els.map((el) => el.getAttribute('aria-label') || ''));
  ok(markerLabels.some((label) => label.includes('杭州')), '杭州 marker exists (GPS + no-GPS records share it)');
  ok(markerLabels.some((label) => label.includes('宁波')), '宁波 marker exists from its no-GPS record');
  const daliMarker = markerLabels.find((label) => label.includes('大理')) || '';
  ok(daliMarker.includes('2 次相遇'), `大理 merges the GPS sample + no-GPS record: ${daliMarker}`);
  ok(!markerLabels.some((label) => label.includes('火星')), '火星 has no marker');
  const unmappedText = await text('.map-unmapped');
  ok(
    unmappedText.includes('另有 1 条记录未填写坐标'),
    `only 火星 counts as unmapped (got: ${unmappedText})`,
  );
  eq(await page.locator('.city-chip').filter({ hasText: '火星' }).count(), 0, '火星 is not a city chip');
  eq(
    (await page.locator('.city-chip').filter({ hasText: '杭州' }).innerText()).replace(/\s+/g, ''),
    '杭州5',
    '杭州 chip counts 4 samples + the no-GPS record',
  );
  eq(
    (await page.locator('.city-chip').filter({ hasText: '宁波' }).innerText()).replace(/\s+/g, ''),
    '宁波1',
    '宁波 chip is created from the no-GPS record',
  );
  eq(
    (await page.locator('.city-chip').filter({ hasText: '大理' }).innerText()).replace(/\s+/g, ''),
    '大理2',
    '大理 chip counts the GPS sample + the no-GPS record',
  );
  const mapHead = await text('.map-panel-head p');
  ok(mapHead.includes('15 座城市'), `map head counts 15 cities (got: ${mapHead})`);
  ok(mapHead.includes('21 次相遇'), `map head counts 21 records (got: ${mapHead})`);
  log('map: 15 markers (−baseline +宁波), 杭州5 / 宁波1 / 大理2, only 火星 adds 1 to the unmapped hint');

  // -------------------------------------------------------------------------
  // 3. 杭州 group → no-GPS record detail → 地图中查看 → /map focus.
  // -------------------------------------------------------------------------
  console.log('\n[3] 杭州 group: record list, detail map link, approximate hint');
  await page.locator('.city-chip').filter({ hasText: '杭州' }).click();
  await page.waitForTimeout(300);
  eq(await text('.map-city-line h3'), '杭州');
  const hangzhouRecords = await allText('.map-record');
  eq(hangzhouRecords.length, 5, '杭州 group lists 4 GPS samples + the no-GPS fallback record');
  ok(hangzhouRecords.some((record) => record.includes('无坐标测试点')), '杭州 record list contains the no-GPS record');
  ok(hangzhouRecords.some((record) => record.includes('西溪国家湿地公园')), '杭州 still lists its GPS sample records');

  await page.locator('.map-record').filter({ hasText: '无坐标测试点' }).click();
  await page.locator('.detail-modal').waitFor({ state: 'visible' });
  await page.waitForTimeout(350);
  eq(new URL(page.url()).pathname, '/species/common-kingfisher');
  eq(new URL(page.url()).searchParams.get('photo'), hangzhou.id);
  ok((await page.locator('#detail-title').innerText()).includes('无坐标测试点'));
  eq(await page.locator('.detail-map-link').count(), 1, 'no-GPS record with a resolvable city shows 地图中查看');
  const hangzhouLocation = await page.locator('.detail-location-card').innerText();
  ok(hangzhouLocation.includes('未记录坐标'), 'no-GPS record is labelled 未记录坐标');
  ok(hangzhouLocation.includes('地图按城市中心近似显示'), 'approximation hint is shown');
  ok(!/\d+\.\d+\s*°/.test(hangzhouLocation), 'no numeric lat/lng is shown when the record has no real coordinates');
  await page.locator('.detail-map-link').click();
  await page.waitForURL(/\/map$/);
  await page.locator('.detail-modal').waitFor({ state: 'detached' });
  await page.waitForFunction(() =>
    document.querySelector('.city-chip.is-active')?.textContent?.includes('杭州'),
  );
  eq(await text('.map-city-line h3'), '杭州');
  ok(
    (await allText('.map-record')).some((record) => record.includes('无坐标测试点')),
    'mapFocus selects the fallback group and keeps its record list',
  );
  log('杭州 no-GPS record: listed in the city group, detail shows hint + map link without fake coords, link returns to the focused 杭州 group');

  // -------------------------------------------------------------------------
  // 4. 宁波 group: a different fallback city; map link must focus 宁波 (not the
  //    default first group), proving mapFocus works via province/city.
  // -------------------------------------------------------------------------
  console.log('\n[4] 宁波 group: mapFocus on a non-default fallback city');
  await page.locator('.city-chip').filter({ hasText: '宁波' }).click();
  await page.waitForTimeout(300);
  eq(await text('.map-city-line h3'), '宁波');
  const ningboRecords = await allText('.map-record');
  eq(ningboRecords.length, 1, '宁波 group contains exactly the no-GPS record');
  ok(ningboRecords[0].includes('宁波无坐标测试点'));
  ok(ningboRecords[0].includes('白鹭'), 'map record list resolves the species name for the fallback record');
  await page.locator('.map-record').first().click();
  await page.locator('.detail-modal').waitFor({ state: 'visible' });
  await page.waitForTimeout(300);
  eq(await page.locator('.detail-map-link').count(), 1);
  ok((await page.locator('.detail-location-card').innerText()).includes('地图按城市中心近似显示'));
  await page.locator('.detail-map-link').click();
  await page.waitForURL(/\/map$/);
  await page.locator('.detail-modal').waitFor({ state: 'detached' });
  await page.waitForFunction(() =>
    document.querySelector('.city-chip.is-active')?.textContent?.includes('宁波'),
  );
  eq(await text('.map-city-line h3'), '宁波', '地图中查看 focuses the 宁波 fallback group on /map');
  ok((await allText('.map-record'))[0].includes('宁波无坐标测试点'));
  log('宁波 fallback group: link from its no-GPS record focuses 宁波 (not merely the default group)');

  // -------------------------------------------------------------------------
  // 5. 大理: another province/city pair and mixed group; then 火星 detail has
  //    no map link (unresolvable) and still counts as unmapped.
  // -------------------------------------------------------------------------
  console.log('\n[5] 大理 mixed group + 火星 unmapped record');
  await page.locator('.city-chip').filter({ hasText: '大理' }).click();
  await page.waitForTimeout(300);
  eq(await text('.map-city-line h3'), '大理');
  const daliRecords = await allText('.map-record');
  eq(daliRecords.length, 2, '大理 group mixes the GPS sample and the no-GPS record');
  ok(daliRecords.some((record) => record.includes('大理无坐标测试点')));
  ok(daliRecords.some((record) => record.includes('洱海生态廊道')));
  ok((await page.locator('.map-unmapped').innerText()).includes('另有 1 条记录未填写坐标'));

  await open(`/species/common-kingfisher?photo=${mars.id}`);
  await page.locator('.detail-modal').waitFor({ state: 'visible' });
  await page.waitForTimeout(350);
  eq(await page.locator('.detail-map-link').count(), 0, 'unresolvable record shows no 地图中查看 button');
  const marsLocation = await page.locator('.detail-location-card').innerText();
  ok(marsLocation.includes('未记录坐标'));
  ok(!marsLocation.includes('近似显示'), 'no approximation hint for an unresolvable location');
  ok(!/\d+\.\d+\s*°/.test(marsLocation), 'unresolved record shows no numeric coordinates');
  await page.keyboard.press('Escape');
  await page.locator('.detail-modal').waitFor({ state: 'detached' });
  log('大理 group mixes GPS + fallback; 火星 record has no map link and remains counted as unmapped');

  // -------------------------------------------------------------------------
  // 6. Delete the test records → map returns to its baseline.
  // -------------------------------------------------------------------------
  console.log('\n[6] Cleanup: delete remote records and verify baseline map');
  for (const id of [...createdIds]) await deleteRecord(id);
  eq(createdIds.length, 0);
  const after = await apiContent();
  eq(after.sightings.length, 0, 'all remote test records removed');
  await open('/map');
  await page.waitForTimeout(700);
  eq(await page.locator('.map-marker').count(), baselineMarkers, 'marker count returns to baseline');
  eq(await page.locator('.map-unmapped').count(), 0, 'unmapped hint disappears after deleting 火星');
  const finalChips = await allText('.city-chip');
  ok(!finalChips.some((label) => label.includes('宁波') || label.includes('火星')), 'test-only city chips are gone');
  ok((await text('.map-panel-head p')).includes('17 次相遇'), 'map record count returns to 17');
  ok(!(await page.locator('main').innerText()).includes('无坐标测试点'), 'no test record text remains on the map');
  log('cleanup: 4 records deleted through the API, map is back to its 14-marker / 17-record baseline');

  eq(errors.length, 0, `browser reported errors:\n${errors.join('\n')}`);
  console.log(`\nMAP FALLBACK CHECKS PASSED (${checks} assertions)`);
} catch (err) {
  console.error('\nMAP FALLBACK TEST FAILED:', err);
  try {
    await page.screenshot({ path: join(ROOT, '_tmp', 'map-fallback-failure.png') });
    console.error('current URL:', page.url());
  } catch {}
  console.error('browser errors:', errors.join('\n') || '(none)');
  process.exitCode = 1;
} finally {
  for (const id of [...createdIds]) {
    try {
      await deleteRecord(id);
    } catch (err) {
      console.error(`failed to remove remote test record ${id}:`, err);
      process.exitCode = 1;
    }
  }
  await browser.close();
}
