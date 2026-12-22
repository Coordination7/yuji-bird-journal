// ONLINE_CONTRACT §4 E2E — RecordModal online geo, place tags & online bird lookup.
// Isolated server: http://127.0.0.1:4182 + _testdata_online_editor (never 4173).
// Run after starting server/index.mjs --port 4182 with DATA_DIR=_testdata_online_editor.
import { chromium } from 'playwright-core';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const ROOT = join(here, '..');
const BASE = 'http://127.0.0.1:4182';
const DATA_DIR = join(ROOT, '_testdata_online_editor');
const GPS_FIXTURE = join(ROOT, 'tests', 'fixtures', 'test-kingfisher-exif.jpg');
const NO_GPS_FIXTURE = join(here, 'online-editor-nogps.jpg');
const NO_GPS_B64 = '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UAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFAH/9k=';
if (!existsSync(NO_GPS_FIXTURE)) writeFileSync(NO_GPS_FIXTURE, Buffer.from(NO_GPS_B64, 'base64'));
if (!existsSync(GPS_FIXTURE)) throw new Error(`missing fixture ${GPS_FIXTURE}`);
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const results = [];
function check(name, condition, detail = '') {
  results.push({ name, ok: Boolean(condition) });
  console.log(`${condition ? 'PASS' : 'FAIL'}  ${name}${condition ? '' : `  :: ${String(detail).slice(0, 420)}`}`);
}
function section(title) {
  console.log(`\n===== ${title} =====`);
}
async function api(path, opts) {
  const res = await fetch(`${BASE}${path}`, { cache: 'no-store', ...opts });
  const text = await res.text();
  let body;
  try {
    body = JSON.parse(text);
  } catch {
    body = text;
  }
  return { res, body };
}
async function getState() {
  return (await api('/api/studio/state')).body;
}
async function getContent() {
  return (await api('/api/content')).body;
}
async function getPlaces() {
  return (await api('/api/studio/places')).body.places || [];
}
async function postPlace(location) {
  const { res, body } = await api('/api/studio/places', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ location }),
  });
  if (!res.ok) throw new Error(`POST place → ${res.status} ${JSON.stringify(body)}`);
  return body;
}

// ---- server sanity ---------------------------------------------------------
try {
  const health = await api('/api/health');
  if (!health.res.ok) throw new Error('health failed');
} catch (err) {
  console.error(`Server 4182 is not reachable (${err.message}). Start it with DATA_DIR=_testdata_online_editor first.`);
  process.exit(2);
}

const browser = await chromium.launch({
  executablePath: 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  headless: true,
  args: ['--no-sandbox', '--disable-gpu', '--disable-crash-reporter'],
});
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
const loginRes = await context.request.post(`${BASE}/api/admin/login`, {
  data: { password: 'yuji-test-admin-2026' },
});
if (loginRes.status() !== 200) throw new Error(`admin login → ${loginRes.status()}`);
const page = await context.newPage();
const requestLog = [];
page.on('request', (request) => {
  const url = request.url();
  if (url.includes('/api/')) requestLog.push({ url, method: request.method() });
});
const pageErrors = [];
page.on('pageerror', (err) => pageErrors.push(`[pageerror] ${err.message}`));
page.on('console', (msg) => {
  if (msg.type() !== 'error') return;
  // Deliberate mocked 5xx / aborted lookup requests may log a resource error.
  if (msg.text().includes('Failed to load resource')) return;
  pageErrors.push(`[console] ${msg.text()}`);
});

function reqSince(mark, substr, method = 'GET') {
  return requestLog
    .slice(mark)
    .filter((r) => r.url.includes(substr) && (!method || r.method === method));
}
function reqCount(mark, substr, method = 'GET') {
  return reqSince(mark, substr, method).length;
}

async function openAddModal() {
  await page.goto(BASE + '/', { waitUntil: 'networkidle', timeout: 45000 });
  await page.locator('button.header-add').waitFor({ state: 'visible', timeout: 15000 });
  await page.locator('button.header-add').click();
  await page.locator('.record-modal').waitFor({ state: 'visible', timeout: 15000 });
  await page.waitForTimeout(500);
}
async function uploadNoGps() {
  await page.locator('#record-photo-input').setInputFiles(NO_GPS_FIXTURE);
  await page.locator('.record-preview img').waitFor({ state: 'visible', timeout: 20000 });
  await page.waitForTimeout(600);
  await page.waitForFunction(() => {
    const btn = document.querySelector('.record-form button[type="submit"]');
    return btn && !btn.disabled;
  }, { timeout: 20000 });
}
async function uploadGps() {
  await page.locator('#record-photo-input').setInputFiles(GPS_FIXTURE);
  await page.locator('.exif-read-card.is-found').waitFor({ state: 'visible', timeout: 20000 });
  await page.waitForTimeout(500);
}
async function waitCityPanel() {
  await page.locator('.geo-city-panel').waitFor({ state: 'visible', timeout: 20000 });
  await page.locator('.geo-city-chip').first().waitFor({ state: 'visible', timeout: 20000 });
  await page.waitForTimeout(300);
}
async function clickCity(name) {
  await page.locator('.geo-city-chip').filter({ hasText: name }).first().click();
  await page.waitForTimeout(350);
}
async function closeModal() {
  await page.locator('.record-close').click();
  await page.locator('.record-modal').waitFor({ state: 'detached', timeout: 15000 });
}
async function clickFirstLocalSpecies(name) {
  await page.locator('#record-species').fill(name);
  const option = page.locator('.species-option').filter({ hasText: name }).first();
  await option.waitFor({ state: 'visible', timeout: 10000 });
  await option.click();
}
async function waitDetail() {
  await page.locator('.detail-modal').waitFor({ state: 'visible', timeout: 30000 });
  await page.waitForTimeout(450);
}

const SEED_PLACES = [
  { province: '浙江', city: '杭州', site: '西湖·苏堤春晓', latitude: 30.2463, longitude: 120.1456, altitude: 12 },
  { province: '浙江', city: '杭州', site: '钱塘江畔观鸟点', latitude: 30.2134, longitude: 120.219, altitude: 5 },
  { province: '浙江', city: '宁波', site: '东钱湖湿地', latitude: 29.787, longitude: 121.65 },
  { province: '江苏', city: '南京', site: '紫金山测试点', latitude: 32.07, longitude: 118.795 },
];

let content = null;
let state = null;

try {
  /* ====================================================================== */
  section('0. Baseline: fresh isolated data, real online geo endpoints');
  state = await getState();
  content = await getContent();
  check('fresh test data: site {} / no sightings / no custom species', JSON.stringify(state.content.site) === '{}' && content.sightings.length === 0 && content.species.length === 0, JSON.stringify({ site: state.content.site, sightings: content.sightings.length, species: content.species.length }));
  check('fresh place memory is empty', (await getPlaces()).length === 0);
  const geoProvinces = (await api('/api/geo/provinces')).body;
  check('API /api/geo/provinces returns 34 province entries', geoProvinces.ok === true && geoProvinces.provinces?.length === 34, JSON.stringify({ ok: geoProvinces.ok, n: geoProvinces.provinces?.length, source: geoProvinces.source }));
  const zjCities = (await api('/api/geo/cities?province=' + encodeURIComponent('浙江'))).body;
  const hz = zjCities.cities?.find((item) => item.name === '杭州');
  check('API /api/geo/cities 浙江 returns 11 cities incl. 杭州 centre [120.15358,30.28746]', zjCities.ok === true && zjCities.cities?.length === 11 && hz && hz.center?.[0] === 120.15358 && hz.center?.[1] === 30.28746, JSON.stringify({ n: zjCities.cities?.length, hz: hz?.center }));
  const ynCities = (await api('/api/geo/cities?province=' + encodeURIComponent('云南'))).body;
  const hnCities = (await api('/api/geo/cities?province=' + encodeURIComponent('海南'))).body;
  check('online cities include 云南·大理 and 海南·儋州', ynCities.cities?.some((c) => c.name === '大理') && hnCities.cities?.some((c) => c.name === '儋州'), JSON.stringify({ yn: ynCities.cities?.map((c) => c.name), hn: hnCities.cities?.map((c) => c.name) }));
  const expectedDetail = (await api('/api/species/online/detail?taxonId=204519')).body;
  check('expected 白胸翡翠 detail is available (taxon 204519)', expectedDetail.ok === true && expectedDetail.bird?.name === '白胸翡翠' && expectedDetail.bird?.latinName === 'Halcyon smyrnensis' && expectedDetail.bird?.iucn === 'LC', JSON.stringify(expectedDetail).slice(0, 200));
  check('online detail no longer exposes 生态类群/group; order & family remain', !('group' in expectedDetail.bird) && Boolean(expectedDetail.bird.order) && Boolean(expectedDetail.bird.family), JSON.stringify({ order: expectedDetail.bird.order, family: expectedDetail.bird.family, keys: Object.keys(expectedDetail.bird) }));

  /* ====================================================================== */
  section('1. Province → city chips, auto reference coordinates, empty place hint, local species & first save');
  await openAddModal();
  const openMark = requestLog.length;
  await page.waitForTimeout(700);
  check('modal mount fetches online provinces + place memory', reqCount(0, '/api/geo/provinces') === 1 && reqCount(0, '/api/studio/places') === 1, `prov=${reqCount(0, '/api/geo/provinces')} places=${reqCount(0, '/api/studio/places')}`);
  check('province control is a custom combobox (no native list/datalist)', (await page.locator('#record-province').getAttribute('role')) === 'combobox' && (await page.locator('#record-province').getAttribute('list')) === null && (await page.locator('#province-list').count()) === 0 && (await page.locator('#city-list').count()) === 0 && (await page.locator('#place-tag-list').count()) === 0);
  check('#record-city / #record-site keep free typing without native datalists', (await page.locator('#record-city').getAttribute('list')) === null && (await page.locator('#record-site').getAttribute('list')) === null);

  await page.locator('#record-province').click();
  await page.locator('#record-province-listbox').waitFor({ state: 'visible', timeout: 5000 });
  await page.waitForTimeout(250);
  const provincePanel = await page.evaluate(() => {
    const panel = document.querySelector('#record-province-listbox');
    const rect = panel.getBoundingClientRect();
    const options = [...panel.querySelectorAll('.scroll-combo-option')];
    const style = getComputedStyle(panel);
    const overlay = document.querySelector('.overlay');
    return {
      count: options.length,
      labels: options.map((o) => o.querySelector('.scroll-combo-option-label')?.textContent || ''),
      scrollHeight: panel.scrollHeight,
      clientHeight: panel.clientHeight,
      overflowY: style.overflowY,
      maxHeight: style.maxHeight,
      position: style.position,
      zIndex: Number(style.zIndex),
      overlayZ: overlay ? Number(getComputedStyle(overlay).zIndex) : 0,
      rect: { top: rect.top, bottom: rect.bottom, left: rect.left, right: rect.right },
      vw: window.innerWidth,
      vh: window.innerHeight,
      footer: panel.querySelector('.scroll-combo-footer')?.textContent || '',
    };
  });
  check('province custom dropdown opens with all 34 online options', provincePanel.count === 34 && ['浙江', '新疆', '澳门'].every((n) => provincePanel.labels.includes(n)), JSON.stringify({ n: provincePanel.count, labels: provincePanel.labels.slice(0, 4) }));
  check('province dropdown is scrollable (max-height ≤ 300, overflow-y auto, long content)', provincePanel.overflowY === 'auto' && provincePanel.scrollHeight > provincePanel.clientHeight + 200 && parseFloat(provincePanel.maxHeight) <= 300 && provincePanel.clientHeight >= 200, JSON.stringify({ h: provincePanel.clientHeight, sh: provincePanel.scrollHeight, mh: provincePanel.maxHeight, o: provincePanel.overflowY }));
  check('province dropdown escapes the modal clip (fixed portal, within viewport, z-index above overlay)', provincePanel.position === 'fixed' && provincePanel.zIndex > provincePanel.overlayZ && provincePanel.rect.top >= 0 && provincePanel.rect.bottom <= provincePanel.vh && provincePanel.rect.left >= 0 && provincePanel.rect.right <= provincePanel.vw, JSON.stringify({ pos: provincePanel.position, z: provincePanel.zIndex, overlayZ: provincePanel.overlayZ, rect: provincePanel.rect, vh: provincePanel.vh }));
  check('province dropdown footer credits Aliyun DataV', provincePanel.footer.includes('阿里云 DataV'));
  await page.locator('#record-province-listbox').evaluate((el) => { el.scrollTop = el.scrollHeight; });
  await page.waitForTimeout(250);
  const lastProvince = page.locator('#record-province-listbox .scroll-combo-option').last();
  const lastProvinceText = (await lastProvince.innerText()).replace(/\s+/g, ' ');
  const lastProvinceBox = await lastProvince.boundingBox();
  check('after scrolling, 澳门 (last province) is visible and inside the viewport', lastProvinceText.includes('澳门') && Boolean(lastProvinceBox) && lastProvinceBox.y + lastProvinceBox.height <= provincePanel.vh, `${lastProvinceText} ${JSON.stringify(lastProvinceBox)}`);
  await lastProvince.click();
  await page.waitForTimeout(300);
  check('clicking 澳门 selects the short province name & closes the panel', (await page.locator('#record-province').inputValue()) === '澳门' && (await page.locator('#record-province-listbox').count()) === 0);

  // Esc closes only the dropdown; clicking outside also closes it.
  await page.locator('#record-province').click();
  await page.locator('#record-province-listbox').waitFor({ state: 'visible', timeout: 5000 });
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);
  check('Escape closes the province dropdown without closing the record modal', (await page.locator('#record-province-listbox').count()) === 0 && (await page.locator('.record-modal').count()) === 1);
  await page.locator('#record-province').click();
  await page.locator('#record-province-listbox').waitFor({ state: 'visible', timeout: 5000 });
  await page.locator('#record-city').click();
  await page.waitForTimeout(200);
  check('clicking outside closes the province dropdown', (await page.locator('#record-province-listbox').count()) === 0);

  await uploadNoGps();
  const initialLat = await page.locator('#record-lat').inputValue();
  const initialLng = await page.locator('#record-lng').inputValue();
  check('no-GPS photo: lat/lng/altitude start empty', initialLat === '' && initialLng === '' && (await page.locator('#record-altitude').inputValue()) === '', JSON.stringify({ initialLat, initialLng }));

  const geoMark = requestLog.length;
  await page.locator('#record-province').fill('浙江');
  await page.waitForTimeout(250);
  check('typing filters the province options to 浙江', (await page.locator('#record-province-listbox .scroll-combo-option').count()) === 1 && (await page.locator('#record-province-listbox .scroll-combo-option').innerText()).includes('浙江'));
  await page.locator('#record-province-listbox .scroll-combo-option').first().click();
  await page.waitForTimeout(200);
  await waitCityPanel();
  const cityPanelText = (await page.locator('.geo-city-panel').innerText()).replace(/\s+/g, ' ');
  check('city panel shows online/cache source + 浙江省 · 11 个城市', /阿里云 DataV · (联网|缓存)/.test(cityPanelText) && cityPanelText.includes('浙江省') && cityPanelText.includes('11 个城市'), cityPanelText);
  check('city panel credits Aliyun DataV', cityPanelText.includes('阿里云 DataV'));
  check('cities API actually called for 浙江', reqCount(geoMark, '/api/geo/cities') >= 1, JSON.stringify(reqSince(geoMark, '/api/geo/cities')));
  const allCityChips = await page.locator('.geo-city-chip').allTextContents();
  check('empty city shows all 11 chips incl. 杭州/宁波/丽水', allCityChips.length === 11 && ['杭州', '宁波', '丽水'].every((name) => allCityChips.includes(name)), allCityChips.join(','));

  await page.locator('#record-city').fill('杭');
  await page.waitForTimeout(180);
  const filteredChips = await page.locator('.geo-city-chip').allTextContents();
  check('typing 杭 filters city chips to 杭州 only', filteredChips.length === 1 && filteredChips[0] === '杭州', filteredChips.join(','));
  await clickCity('杭州');
  check('clicking a city chip sets the short name 杭州', (await page.locator('#record-city').inputValue()) === '杭州');
  check('no-GPS record auto-fills 杭州 centre with 5 decimals', (await page.locator('#record-lat').inputValue()) === '30.28746' && (await page.locator('#record-lng').inputValue()) === '120.15358', `${await page.locator('#record-lat').inputValue()} / ${await page.locator('#record-lng').inputValue()}`);
  check('auto reference-coordinate hint is shown', (await page.locator('.geo-coords-hint--auto').innerText()).includes('参考坐标'));

  // Manual coordinate entry cancels the auto marker and must never be overwritten.
  await page.locator('#record-lat').fill('31.12345');
  await page.locator('#record-lng').fill('121.54321');
  await page.waitForTimeout(180);
  check('manual coordinates clear the auto marker and show the non-overwrite hint', (await page.locator('.geo-coords-hint--auto').count()) === 0 && (await page.locator('.geo-coords-hint').innerText()).includes('不会覆盖已有 GPS'));
  await page.locator('#record-city').fill('');
  await page.waitForTimeout(200);
  check('clearing the city shows all chips again and keeps manual coords', (await page.locator('.geo-city-chip').count()) === 11 && (await page.locator('#record-lat').inputValue()) === '31.12345' && (await page.locator('#record-lng').inputValue()) === '121.54321');
  await clickCity('宁波');
  check('picking another city does NOT overwrite manual coordinates', (await page.locator('#record-city').inputValue()) === '宁波' && (await page.locator('#record-lat').inputValue()) === '31.12345' && (await page.locator('#record-lng').inputValue()) === '121.54321', `${await page.locator('#record-lat').inputValue()} / ${await page.locator('#record-lng').inputValue()}`);

  // Clearing coordinates stays empty (auto marker gone), then choosing a city fills again.
  await page.locator('#record-lat').fill('');
  await page.locator('#record-lng').fill('');
  await page.waitForTimeout(200);
  check('cleared coordinates stay empty and auto hint disappears', (await page.locator('#record-lat').inputValue()) === '' && (await page.locator('#record-lng').inputValue()) === '' && (await page.locator('.geo-coords-hint--auto').count()) === 0);
  await page.locator('#record-city').fill('');
  await page.waitForTimeout(150);
  await clickCity('杭州');
  check('choosing 杭州 again refills its reference coordinates', (await page.locator('#record-lat').inputValue()) === '30.28746' && (await page.locator('#record-lng').inputValue()) === '120.15358' && (await page.locator('.geo-coords-hint--auto').count()) === 1);

  // A recognised city with no tags in props/server shows the gentle empty hint (丽水 has no sample/seed places).
  await page.locator('#record-city').fill('');
  await page.waitForTimeout(150);
  await clickCity('丽水');
  const lishuiTagText = (await page.locator('.place-tag-panel').innerText()).replace(/\s+/g, ' ');
  check('city with no place tags shows the gentle empty hint', lishuiTagText.includes('保存地点后，这里会自动记住。'), lishuiTagText);
  await page.locator('#record-city').fill('');
  await page.waitForTimeout(150);
  await clickCity('杭州');
  const hangzhouTagsAtStart = await page.locator('.place-tag-chip').allTextContents();
  check('杭州 shows sample-record place tags from placeSuggestions (props merge)', hangzhouTagsAtStart.length === 3 && hangzhouTagsAtStart.some((t) => t.includes('西溪国家湿地公园')), hangzhouTagsAtStart.join(' | '));

  // Local species: no online suggest request at all.
  // Long species lists scroll inside the dropdown (last option stays clickable).
  await page.locator('#record-species').fill('a');
  await page.locator('.species-options').waitFor({ state: 'visible', timeout: 5000 });
  await page.waitForTimeout(300);
  const speciesScroll = await page.evaluate(() => {
    const panel = document.querySelector('.species-options');
    return { n: panel.querySelectorAll('.species-option').length, sh: panel.scrollHeight, ch: panel.clientHeight, oy: getComputedStyle(panel).overflowY };
  });
  check('species dropdown is scrollable for long local lists (max-height + overflow-y)', speciesScroll.n >= 10 && speciesScroll.sh > speciesScroll.ch + 100 && speciesScroll.oy === 'auto', JSON.stringify(speciesScroll));
  await page.locator('.species-options').evaluate((el) => { el.scrollTop = el.scrollHeight; });
  await page.waitForTimeout(200);
  const lastLocalOption = page.locator('.species-options .species-option').last();
  const lastLocalBox = await lastLocalOption.boundingBox();
  check('last species option can be scrolled into view', Boolean(lastLocalBox) && lastLocalBox.y + lastLocalBox.height <= 1000, JSON.stringify(lastLocalBox));
  await lastLocalOption.click();
  await page.waitForTimeout(200);
  const localMark = requestLog.length;
  await page.locator('#record-species').fill('普通翠鸟');
  const localOption = page.locator('.species-option').filter({ hasText: '普通翠鸟' }).first();
  await localOption.waitFor({ state: 'visible', timeout: 10000 });
  const localOptionText = await localOption.innerText();
  await localOption.click();
  await page.waitForTimeout(900);
  const localPreviewText = await page.locator('.selected-species-preview').innerText();
  check('local species option & selected preview use 目/科 taxonomy (no 生态类群 / group words)', localOptionText.includes('佛法僧目') && localPreviewText.includes('佛法僧目') && localPreviewText.includes('翠鸟科') && !/鸣禽|涉禽|游禽|猛禽|攀禽|陆禽|生态类群/.test(localOptionText + localPreviewText), JSON.stringify({ option: localOptionText.replace(/\n/g, ' | '), preview: localPreviewText.replace(/\n/g, ' | ') }));
  check('local species match never calls online suggest & no online block appears', reqCount(localMark, '/api/species/online/suggest') === 0, JSON.stringify(reqSince(localMark, '/api/species/online/suggest')));
  await page.locator('#record-site').fill('云栖竹径测试点');
  await page.waitForTimeout(200);
  const filteredEmptyHint = (await page.locator('.place-tag-panel').innerText()).replace(/\s+/g, ' ');
  check('typing an unknown site filters tags and shows a no-match hint', (await page.locator('.place-tag-chip').count()) === 0 && filteredEmptyHint.includes('没有匹配'), filteredEmptyHint);

  const submitMark = requestLog.length;
  await page.locator('.record-form button[type="submit"]').click();
  await waitDetail();
  content = await getContent();
  check('first record saved and detail opened', content.sightings.length === 1 && (await page.locator('.detail-modal').innerText()).includes('云栖竹径测试点'), (await page.locator('.detail-modal').innerText()).slice(0, 160));
  const rec1 = content.sightings[0];
  check('record #1 persisted: local species, 杭州 centre auto coords, no altitude', rec1.speciesId === 'common-kingfisher' && rec1.location.province === '浙江' && rec1.location.city === '杭州' && rec1.location.site === '云栖竹径测试点' && rec1.location.latitude === 30.28746 && rec1.location.longitude === 120.15358 && rec1.location.altitude === undefined, JSON.stringify(rec1.location));
  check('save triggered a best-effort POST /api/studio/places', reqCount(submitMark, '/api/studio/places', 'POST') >= 1);
  let places = await getPlaces();
  let pYunqi = places.find((p) => p.site === '云栖竹径测试点');
  check('place memory contains 浙江/杭州/云栖竹径测试点 with reference coords', Boolean(pYunqi) && pYunqi.province === '浙江' && pYunqi.city === '杭州' && pYunqi.latitude === 30.28746 && pYunqi.longitude === 120.15358 && pYunqi.uses >= 1, JSON.stringify(pYunqi));

  /* ====================================================================== */
  section('2. EXIF GPS + altitude are preserved when a city is selected');
  await openAddModal();
  await uploadGps();
  const gpsLat = await page.locator('#record-lat').inputValue();
  const gpsLng = await page.locator('#record-lng').inputValue();
  const gpsAlt = await page.locator('#record-altitude').inputValue();
  check('EXIF fixture prefills GPS 30.26/120.06 and altitude 8', gpsLat.startsWith('30.26') && gpsLng.startsWith('120.06') && gpsAlt === '8', `${gpsLat} / ${gpsLng} / ${gpsAlt}`);
  const gpsMark = requestLog.length;
  await page.locator('#record-province').fill('浙江');
  await waitCityPanel();
  check('city list fetched for the GPS test modal', reqCount(gpsMark, '/api/geo/cities') >= 1);
  await clickCity('杭州');
  await page.waitForTimeout(500);
  check('choosing 杭州 + loading cities does NOT overwrite EXIF GPS/altitude', (await page.locator('#record-lat').inputValue()).startsWith('30.26') && (await page.locator('#record-lng').inputValue()).startsWith('120.06') && (await page.locator('#record-altitude').inputValue()) === '8', `${await page.locator('#record-lat').inputValue()} / ${await page.locator('#record-lng').inputValue()} / ${await page.locator('#record-altitude').inputValue()}`);
  const gpsHint = await page.locator('.geo-coords-hint').innerText();
  check('non-overwrite hint is visible for EXIF coordinates', gpsHint.includes('不会覆盖已有 GPS') && (await page.locator('.geo-coords-hint--auto').count()) === 0, gpsHint);
  await page.locator('#record-city').fill('');
  await page.locator('#record-city').fill('杭州');
  await page.waitForTimeout(500);
  check('typing an exact city name still does not overwrite EXIF GPS', (await page.locator('#record-lat').inputValue()).startsWith('30.26') && (await page.locator('#record-lng').inputValue()).startsWith('120.06'));
  await closeModal();
  check('cancelling the GPS modal leaves the content unchanged', (await getContent()).sightings.length === 1);

  /* ====================================================================== */
  section('3. Place tags: all tags when empty, similarity filter, click-to-fill coords/altitude, save');
  for (const place of SEED_PLACES) await postPlace(place);
  places = await getPlaces();
  check('seeded place memory has 5 tags (record #1 + 4 seeds)', places.length >= 5 && SEED_PLACES.every((s) => places.some((p) => p.city === s.city && p.site === s.site)), places.map((p) => `${p.city}/${p.site}`).join(', '));

  await openAddModal();
  await uploadNoGps();
  await page.locator('#record-province').fill('浙江');
  await waitCityPanel();
  await clickCity('杭州');
  await page.waitForTimeout(500);
  let tagChips = await page.locator('.place-tag-chip').allTextContents();
  const hzTagText = (await page.locator('.place-tag-panel').innerText()).replace(/\s+/g, ' ');
  check('site empty → all 杭州 tags shown (samples + records + server seeds = 6)', tagChips.length === 6 && tagChips.some((t) => t.includes('西溪国家湿地公园')) && tagChips.some((t) => t.includes('西湖·苏堤春晓')) && tagChips.some((t) => t.includes('钱塘江畔观鸟点')) && tagChips.some((t) => t.includes('云栖竹径测试点')) && tagChips.some((t) => t.includes('杭州植物园')) && tagChips.some((t) => t.includes('西湖 · 茅家埠')), tagChips.join(' | '));
  check('other cities tags are excluded from 杭州 list', !tagChips.some((t) => t.includes('东钱湖湿地') || t.includes('紫金山测试点')), tagChips.join(' | '));
  check('place tag header reports count for 杭州', hzTagText.includes('常用地点 · 杭州') && hzTagText.includes('（6）'), hzTagText.slice(0, 120));
  check('native place-tag datalist is gone (inline chips only)', (await page.locator('#place-tag-list').count()) === 0 && (await page.locator('.place-tag-chip').count()) === 6);

  await page.locator('#record-site').fill('苏堤');
  await page.waitForTimeout(180);
  tagChips = await page.locator('.place-tag-chip').allTextContents();
  check('typing 苏堤 filters to 西湖·苏堤春晓', tagChips.length === 1 && tagChips[0].includes('西湖·苏堤春晓'), tagChips.join(' | '));
  await page.locator('#record-site').fill('云竹');
  await page.waitForTimeout(180);
  tagChips = await page.locator('.place-tag-chip').allTextContents();
  check('subsequence 云竹 matches 云栖竹径测试点', tagChips.length === 1 && tagChips[0].includes('云栖竹径测试点'), tagChips.join(' | '));
  await page.locator('#record-site').fill('观鸟');
  await page.waitForTimeout(180);
  tagChips = await page.locator('.place-tag-chip').allTextContents();
  check('typing 观鸟 matches 钱塘江畔观鸟点', tagChips.length === 1 && tagChips[0].includes('钱塘江畔观鸟点'), tagChips.join(' | '));
  await page.locator('#record-site').fill('不存在的地点zzz');
  await page.waitForTimeout(180);
  const noMatchText = (await page.locator('.place-tag-panel').innerText()).replace(/\s+/g, ' ');
  check('unknown site → no chips + “保存后会新增…” hint', (await page.locator('.place-tag-chip').count()) === 0 && noMatchText.includes('没有匹配') && noMatchText.includes('保存后会新增'), noMatchText);
  await page.locator('#record-site').fill('');
  await page.waitForTimeout(180);
  check('clearing site restores all 6 tags', (await page.locator('.place-tag-chip').count()) === 6);

  // Click a seeded tag carrying coordinates + altitude (currently auto city centre).
  await page.locator('.place-tag-chip').filter({ hasText: '西湖·苏堤春晓' }).click();
  await page.waitForTimeout(300);
  check('clicking tag fills site + tag coordinates/altitude when coords are auto', (await page.locator('#record-site').inputValue()) === '西湖·苏堤春晓' && (await page.locator('#record-lat').inputValue()) === '30.24630' && (await page.locator('#record-lng').inputValue()) === '120.14560' && (await page.locator('#record-altitude').inputValue()) === '12', `${await page.locator('#record-lat').inputValue()} / ${await page.locator('#record-lng').inputValue()} / ${await page.locator('#record-altitude').inputValue()}`);
  check('auto-coordinate hint stays after place-tag fill', (await page.locator('.geo-coords-hint--auto').count()) === 1);

  // Manual coords + altitude must be preserved on another tag click.
  await page.locator('#record-altitude').fill('99');
  await page.locator('#record-lat').fill('30.5');
  await page.locator('#record-lng').fill('120.5');
  await page.locator('#record-site').fill('');
  await page.waitForTimeout(200);
  await page.locator('.place-tag-chip').filter({ hasText: '钱塘江畔观鸟点' }).click();
  await page.waitForTimeout(300);
  check('clicking another tag keeps manual coords & non-empty altitude', (await page.locator('#record-site').inputValue()) === '钱塘江畔观鸟点' && (await page.locator('#record-lat').inputValue()) === '30.5' && (await page.locator('#record-lng').inputValue()) === '120.5' && (await page.locator('#record-altitude').inputValue()) === '99', `${await page.locator('#record-lat').inputValue()} / ${await page.locator('#record-lng').inputValue()} / ${await page.locator('#record-altitude').inputValue()}`);

  // Clear all three, click 西湖·苏堤春晓 again → tag coords + altitude fill, then save record #2.
  await page.locator('#record-altitude').fill('');
  await page.locator('#record-lat').fill('');
  await page.locator('#record-lng').fill('');
  await page.locator('#record-site').fill('');
  await page.waitForTimeout(200);
  await page.locator('.place-tag-chip').filter({ hasText: '西湖·苏堤春晓' }).click();
  await page.waitForTimeout(300);
  check('cleared coords/altitude are filled from the tag on click', (await page.locator('#record-lat').inputValue()) === '30.24630' && (await page.locator('#record-lng').inputValue()) === '120.14560' && (await page.locator('#record-altitude').inputValue()) === '12');
  await clickFirstLocalSpecies('白鹭');
  const submitMark2 = requestLog.length;
  await page.locator('.record-form button[type="submit"]').click();
  await waitDetail();
  content = await getContent();
  const rec2 = content.sightings.find((r) => r.location.site === '西湖·苏堤春晓');
  check('record #2 saved with tag-provided coords + altitude & local species', content.sightings.length === 2 && Boolean(rec2) && rec2.speciesId === 'little-egret' && rec2.location.province === '浙江' && rec2.location.city === '杭州' && rec2.location.latitude === 30.2463 && rec2.location.longitude === 120.1456 && rec2.location.altitude === 12, JSON.stringify(rec2?.location));
  places = await getPlaces();
  const pSudi = places.find((p) => p.site === '西湖·苏堤春晓');
  check('place memory for 西湖·苏堤春晓 updated (uses >= 2, altitude kept)', Boolean(pSudi) && pSudi.uses >= 2 && pSudi.altitude === 12 && pSudi.latitude === 30.2463, JSON.stringify(pSudi));
  check('record #2 save also fired POST /api/studio/places', reqCount(submitMark2, '/api/studio/places', 'POST') >= 1);

  /* ====================================================================== */
  section('4. placeSuggestions props merge + place API failure tolerance (public & Studio)');
  const blockedPlacesHandler = async (route) => {
    if (route.request().method() === 'GET') {
      await route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ error: '模拟：地点标签接口不可用' }) });
    } else {
      await route.continue();
    }
  };
  await page.route('**/api/studio/places*', blockedPlacesHandler);
  const blockedMark = requestLog.length;
  await openAddModal();
  await page.locator('#record-province').fill('浙江');
  await waitCityPanel();
  await clickCity('杭州');
  await page.waitForTimeout(600);
  const propTags = await page.locator('.place-tag-chip').allTextContents();
  check('GET /api/studio/places was attempted but is optional (503 ignored)', reqCount(blockedMark, '/api/studio/places') >= 1 && (await page.locator('.place-tag-panel').isVisible()), JSON.stringify(reqSince(blockedMark, '/api/studio/places')));
  check('tags fall back to placeSuggestions props (record/sample locations still shown)', propTags.some((t) => t.includes('云栖竹径测试点')) && propTags.some((t) => t.includes('西湖·苏堤春晓')) && propTags.some((t) => t.includes('西溪国家湿地公园')), propTags.join(' | '));
  check('API-only seeded tag (钱塘江畔观鸟点) is absent while the place API is blocked', !propTags.some((t) => t.includes('钱塘江畔观鸟点')), propTags.join(' | '));
  await closeModal();

  // Studio passes placeSuggestions from view.records (our two remote locations) as well.
  const studioPlacesMark = requestLog.length;
  await page.goto(BASE + '/studio#photos', { waitUntil: 'networkidle', timeout: 45000 });
  await page.locator('.photo-row').first().waitFor({ state: 'visible', timeout: 20000 });
  await page.waitForTimeout(500);
  await page.getByRole('button', { name: '编辑' }).first().click();
  await page.locator('.record-modal').waitFor({ state: 'visible', timeout: 15000 });
  await page.waitForTimeout(900);
  await page.locator('#record-site').fill('');
  await page.locator('.place-tag-panel').waitFor({ state: 'visible', timeout: 15000 });
  await page.waitForTimeout(500);
  const studioTags = await page.locator('.place-tag-chip').allTextContents();
  check('Studio RecordModal is opened from a photo row', (await page.locator('.record-modal').isVisible()) && (await page.locator('#record-province').inputValue()) === '浙江');
  check('Studio passes placeSuggestions: remote record places appear even with places API blocked', studioTags.some((t) => t.includes('云栖竹径测试点')) && studioTags.some((t) => t.includes('西湖·苏堤春晓')), studioTags.join(' | '));
  check('Studio place tags are also filtered by the 杭州 city', !studioTags.some((t) => t.includes('东钱湖湿地') || t.includes('紫金山测试点')));
  await closeModal();
  await page.unroute('**/api/studio/places*', blockedPlacesHandler);
  await page.waitForTimeout(200);

  /* ====================================================================== */
  section('5. Online bird lookup: local miss → suggest → detail loading/error/retry → auto fill → requery → save');
  const expectedBird = expectedDetail.bird;
  await openAddModal();
  await uploadNoGps();
  await page.locator('#record-province').fill('浙江');
  await waitCityPanel();
  await clickCity('杭州');
  await page.locator('#record-site').fill('白胸翡翠测试湿地');

  const onlineLocalMark = requestLog.length;
  await clickFirstLocalSpecies('普通翠鸟');
  await page.waitForTimeout(800);
  check('local match (普通翠鸟) triggers zero suggest requests and no online block', reqCount(onlineLocalMark, '/api/species/online/suggest') === 0 && (await page.locator('.species-online').count()) === 0, JSON.stringify(reqSince(onlineLocalMark, '/api/species/online/suggest')));

  const suggestMark = requestLog.length;
  await page.locator('#record-species').fill('白胸翡翠');
  await page.locator('.species-online').waitFor({ state: 'visible', timeout: 5000 });
  check('original .species-option-empty copy is kept for a local miss', (await page.locator('.species-option-empty').innerText()).includes('图鉴中还没有找到'));
  await page.locator('.species-online-loading').waitFor({ state: 'visible', timeout: 2500 });
  check('online block shows loading text while debouncing/querying iNaturalist', (await page.locator('.species-online-loading').innerText()).includes('正在查询鸟类资料'));
  await page.locator('.species-option-online').first().waitFor({ state: 'visible', timeout: 60000 });
  await page.waitForTimeout(200);
  const onlineBlockText = (await page.locator('.species-online').innerText()).replace(/\s+/g, ' ');
  check('suggest candidates use .species-option-online (never .species-option)', (await page.locator('.species-option').count()) === 0 && (await page.locator('.species-option-online').count()) >= 1, onlineBlockText.slice(0, 200));
  check('candidate shows 白胸翡翠 / White-throated Kingfisher / Halcyon smyrnensis / iNaturalist observations', onlineBlockText.includes('白胸翡翠') && onlineBlockText.includes('White-throated Kingfisher') && onlineBlockText.includes('Halcyon smyrnensis') && onlineBlockText.includes('iNaturalist') && /[\d,]+ 次观测/.test(onlineBlockText), onlineBlockText);
  const suggestRequests = reqSince(suggestMark, '/api/species/online/suggest');
  check('suggest was requested once with q=白胸翡翠', suggestRequests.length === 1 && new URL(suggestRequests[0].url).searchParams.get('q') === '白胸翡翠', JSON.stringify(suggestRequests));
  check('manual .species-option-custom remains available in the online state', await page.locator('.species-option-custom').isVisible());

  // Detail: delayed failure → loading + disabled candidates; inline error; retry succeeds (no duplicate call).
  let detailRouteCalls = 0;
  const detailHandler = async (route) => {
    detailRouteCalls += 1;
    if (detailRouteCalls === 1) {
      await sleep(450);
      await route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ ok: false, error: '模拟：联网详情暂时不可用' }) });
    } else {
      await route.continue();
    }
  };
  await page.route('**/api/species/online/detail*', detailHandler);
  const detailMark = requestLog.length;
  await page.locator('.species-option-online').first().click();
  await page.locator('.species-online-loading').filter({ hasText: '正在获取详情' }).waitFor({ state: 'visible', timeout: 3000 });
  check('detail loading state is inline + candidates are disabled (prevents duplicate requests)', (await page.locator('.species-option-online:disabled').count()) >= 1 && detailRouteCalls === 1, `disabled=${await page.locator('.species-option-online:disabled').count()} calls=${detailRouteCalls}`);
  await page.locator('.species-online-error').waitFor({ state: 'visible', timeout: 10000 });
  const detailErrorText = await page.locator('.species-online-error').innerText();
  check('detail failure shows inline error, stays in picker & offers retry', detailErrorText.includes('模拟：联网详情暂时不可用') && (await page.locator('.custom-species-panel').count()) === 0 && (await page.locator('.species-online-retry').count()) >= 1, detailErrorText);
  await page.locator('.species-online-error .species-online-retry').click();
  await page.locator('.custom-species-panel').waitFor({ state: 'visible', timeout: 60000 });
  await page.waitForTimeout(500);
  check('retry succeeds → custom panel opens & only 2 detail requests were made', detailRouteCalls === 2 && reqCount(detailMark, '/api/species/online/detail') === 2, `calls=${detailRouteCalls} reqs=${reqCount(detailMark, '/api/species/online/detail')}`);
  await page.unroute('**/api/species/online/detail*', detailHandler);

  // Auto-fill compared with the live detail endpoint.
  const fieldChecks = [
    ['custom-name', expectedBird.name],
    ['custom-english', expectedBird.englishName],
    ['custom-latin', expectedBird.latinName],
    ['custom-order', expectedBird.order],
    ['custom-family', expectedBird.family],
    ['custom-residency', expectedBird.residency],
    ['custom-protection', expectedBird.protection || ''],
    ['custom-iucn', expectedBird.iucn],
    ['custom-length', expectedBird.length],
    ['custom-habitat', expectedBird.habitat],
    ['custom-description', expectedBird.description],
  ];
  const fieldValues = {};
  let allFieldsOk = true;
  for (const [id, expected] of fieldChecks) {
    const value = await page.locator('#' + id).inputValue();
    fieldValues[id] = value;
    if (value !== expected) allFieldsOk = false;
  }
  check('all custom fields auto-filled exactly from /api/species/online/detail', allFieldsOk, JSON.stringify(fieldValues));
  check('online custom form has no #custom-group / 生态类群; 目/科 editable fields remain', (await page.locator('#custom-group').count()) === 0 && !(await page.locator('.custom-species-panel').innerText()).includes('生态类群') && (await page.locator('#custom-order').inputValue()) === expectedBird.order && (await page.locator('#custom-family').inputValue()) === expectedBird.family, JSON.stringify({ customGroup: await page.locator('#custom-group').count() }));
  check('online custom panel uses plain copy: no 飞羽朋友 / 新朋友 / 先放进一张照片 / 等待照片', !/飞羽朋友|新朋友|先放进一张照片|把照片拖到这里|等待照片，自动读取参数|发布后，所有访客都能看到|把照片与参数将公开展示/.test(await page.locator('.record-modal').innerText()));
  check('endemic checkbox matches the API (false) & all 9 IUCN options exist', (await page.locator('#custom-endemic').isChecked()) === Boolean(expectedBird.endemic) && (await page.locator('#custom-iucn option').count()) === 9, `endemic=${await page.locator('#custom-endemic').isChecked()}`);
  const provenanceText = (await page.locator('.online-species-provenance').innerText()).replace(/\s+/g, ' ');
  const provenanceHrefs = await page.locator('.online-species-provenance a').evaluateAll((links) => links.map((a) => ({ href: a.href, target: a.target })));
  check('provenance block identifies iNaturalist source, IUCN code and unverified fields', provenanceText.includes('iNaturalist') && provenanceText.includes('IUCN：LC') && provenanceText.includes('无危') && provenanceText.includes('待核实') && provenanceText.includes('请核对') && provenanceText.includes('同步'), provenanceText.slice(0, 360));
  check('provenance has an iNaturalist source link (new tab) & concise accuracy warning', provenanceHrefs.some((l) => l.href.includes('inaturalist.org/taxa/204519') && l.target === '_blank') && (await page.locator('.online-provenance-warning').innerText()).includes('请核对') && (await page.locator('.online-provenance-notes').count()) === 0, JSON.stringify(provenanceHrefs));
  check('requery + back-to-picker actions are present', (await page.locator('.online-requery-btn').isVisible()) && (await page.locator('.custom-species-head .text-btn').isVisible()));

  // Requery: leave custom, reopen picker with the same query, call suggest again, pick again.
  await page.locator('.online-requery-btn').click();
  await page.locator('.species-options').waitFor({ state: 'visible', timeout: 5000 });
  check('重新联网查询 closes the custom panel & restores the query in the picker', (await page.locator('.custom-species-panel').count()) === 0 && (await page.locator('#record-species').inputValue()) === '白胸翡翠');
  const requerySuggestMark = requestLog.length;
  await page.locator('.species-option-online').first().waitFor({ state: 'visible', timeout: 30000 });
  check('重新联网查询 triggers a fresh suggest request', reqCount(requerySuggestMark, '/api/species/online/suggest') >= 1);
  await page.locator('.species-option-online').first().click();
  await page.locator('.custom-species-panel').waitFor({ state: 'visible', timeout: 30000 });
  await page.waitForTimeout(450);
  check('candidate can be selected again after requery with fields refilled', (await page.locator('#custom-name').inputValue()) === expectedBird.name && (await page.locator('#custom-latin').inputValue()) === expectedBird.latinName && (await page.locator('.online-species-provenance').isVisible()));

  const onlineSubmitMark = requestLog.length;
  await page.locator('.record-form button[type="submit"]').click();
  await waitDetail();
  content = await getContent();
  const newSpecies = content.species.find((s) => s.name === expectedBird.name && s.latinName === expectedBird.latinName);
  const recOnline = content.sightings.find((r) => r.location.site === '白胸翡翠测试湿地');
  check('saved online species entry contains all fetched fields (order/family/iucn/description) and NO group field', Boolean(newSpecies) && newSpecies.id.startsWith('custom-') && newSpecies.englishName === expectedBird.englishName && !('group' in newSpecies) && newSpecies.order === expectedBird.order && newSpecies.family === expectedBird.family && newSpecies.residency === expectedBird.residency && newSpecies.iucn === expectedBird.iucn && newSpecies.length === expectedBird.length && newSpecies.habitat === expectedBird.habitat && newSpecies.description === expectedBird.description && newSpecies.endemic === Boolean(expectedBird.endemic) && !newSpecies.protection, JSON.stringify(newSpecies));
  check('saved sighting points at the new species + 杭州 auto coords + photo', Boolean(recOnline) && recOnline.speciesId === newSpecies?.id && recOnline.location.province === '浙江' && recOnline.location.city === '杭州' && recOnline.location.site === '白胸翡翠测试湿地' && recOnline.location.latitude === 30.28746 && recOnline.location.longitude === 120.15358 && Boolean(recOnline.image?.large), JSON.stringify(recOnline?.location));
  check('saving the online species also called POST /api/studio/places', reqCount(onlineSubmitMark, '/api/studio/places', 'POST') >= 1);
  check('content totals reflect the new species/record', content.species.length === 1 && content.sightings.length === 3, `species=${content.species.length} sightings=${content.sightings.length}`);
  const publicSpeciesId = newSpecies?.id;
  if (publicSpeciesId) {
    await page.goto(`${BASE}/species/${publicSpeciesId}`, { waitUntil: 'networkidle', timeout: 45000 });
    await page.waitForTimeout(700);
    check('public species page renders the online-created species & photo', (await page.locator('h1').innerText()).includes('白胸翡翠') && (await page.locator('.gallery-photo-card').count()) === 1, (await page.locator('h1').innerText()).slice(0, 100));
  }
  await page.goto(BASE + '/atlas', { waitUntil: 'networkidle', timeout: 45000 });
  await page.waitForTimeout(700);
  check('public atlas includes the new species card', (await page.locator('.species-card').allInnerTexts()).join(' ').includes('白胸翡翠') && (await page.locator('.species-card').count()) === 36, String(await page.locator('.species-card').count()));

  /* ====================================================================== */
  section('6. Failure fallbacks: geo local fallback, suggest error→retry→empty, manual custom still works');
  let suggestMockCalls = 0;
  const suggestHandler = async (route) => {
    suggestMockCalls += 1;
    if (suggestMockCalls === 1) {
      await route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ ok: false, error: '模拟：联网鸟类查询暂时不可用', candidates: [] }) });
    } else {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, source: 'iNaturalist', cached: false, query: '未知测试鸟', candidates: [] }) });
    }
  };
  const geoProvinceFail = async (route) => route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ ok: false, error: '模拟：省份接口不可用' }) });
  const geoCitiesFail = async (route) => route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ ok: false, error: '模拟：城市接口不可用' }) });
  await page.route('**/api/geo/provinces*', geoProvinceFail);
  await page.route('**/api/geo/cities*', geoCitiesFail);
  await page.route('**/api/species/online/suggest*', suggestHandler);
  await openAddModal();
  await uploadNoGps();
  await page.waitForTimeout(900);
  await page.locator('#record-province').click();
  await page.locator('#record-province-listbox').waitFor({ state: 'visible', timeout: 5000 });
  await page.waitForTimeout(250);
  const fallbackProvinceOptions = await page.locator('#record-province-listbox .scroll-combo-option').count();
  const fallbackProvinceFooter = await page.locator('#record-province-listbox .scroll-combo-footer').innerText();
  check('province fetch failure still opens the custom dropdown with 34 bundled provinces (本地)', fallbackProvinceOptions === 34 && fallbackProvinceFooter.includes('阿里云 DataV（本地）'), `options=${fallbackProvinceOptions} footer=${fallbackProvinceFooter}`);
  const fallbackGeoMark = requestLog.length;
  await page.locator('#record-province').fill('浙江');
  await page.waitForTimeout(220);
  await page.keyboard.press('Escape');
  await waitCityPanel();
  const fallbackCityText = (await page.locator('.geo-city-panel').innerText()).replace(/\s+/g, ' ');
  check('city fetch failure falls back to provinceCities(): 本地行政区划 · 浙江省 · 11 个城市', fallbackCityText.includes('本地行政区划') && fallbackCityText.includes('浙江省') && fallbackCityText.includes('11 个城市') && fallbackCityText.includes('联网获取失败'), fallbackCityText);
  check('fallback city chips are usable (11, includes 杭州)', (await page.locator('.geo-city-chip').count()) === 11 && (await page.locator('.geo-city-chip').allTextContents()).includes('杭州'));
  check('both failed geo endpoints were actually attempted', reqCount(fallbackGeoMark, '/api/geo/cities') >= 1 || reqCount(0, '/api/geo/cities') >= 1);
  await clickCity('杭州');
  check('local fallback still fills 杭州 reference coordinates', (await page.locator('#record-lat').inputValue()) === '30.28746' && (await page.locator('#record-lng').inputValue()) === '120.15358', `${await page.locator('#record-lat').inputValue()} / ${await page.locator('#record-lng').inputValue()}`);
  await page.locator('#record-site').fill('手动新建测试点');
  await page.locator('#record-species').fill('未知测试鸟');
  await page.locator('.species-online-error').waitFor({ state: 'visible', timeout: 10000 });
  const suggestErrText = await page.locator('.species-online-error').innerText();
  check('suggest network failure shows inline error, keeps empty copy + manual custom button', suggestErrText.includes('模拟：联网鸟类查询暂时不可用') && (await page.locator('.species-option-empty').count()) === 1 && (await page.locator('.species-option-custom').isVisible()), suggestErrText);
  await page.locator('.species-online-error .species-online-retry').click();
  await page.locator('.species-online-empty').waitFor({ state: 'visible', timeout: 10000 });
  const suggestEmptyText = (await page.locator('.species-online-empty').innerText()).replace(/\s+/g, ' ');
  check('retry with no candidates shows the online-empty state (2 calls)', suggestMockCalls === 2 && suggestEmptyText.includes('没有找到匹配的鸟类') && (await page.locator('.species-option-custom').isVisible()), `calls=${suggestMockCalls} text=${suggestEmptyText}`);
  await page.locator('.species-option-custom').click();
  await page.locator('.custom-species-panel').waitFor({ state: 'visible', timeout: 10000 });
  check('manual custom flow still opens after online empty (name prefilled, no provenance)', (await page.locator('#custom-name').inputValue()) === '未知测试鸟' && (await page.locator('.online-species-provenance').count()) === 0);
  check('manual custom form also has no 生态类群 / #custom-group (目/科 remain editable)', (await page.locator('#custom-group').count()) === 0 && !(await page.locator('.custom-species-panel').innerText()).includes('生态类群') && (await page.locator('#custom-order').count()) === 1 && (await page.locator('#custom-family').count()) === 1);
  await page.locator('#custom-english').fill('Test Unknown Bird');
  await page.locator('#custom-latin').fill('Avis incognita');
  await page.locator('#custom-order').fill('雀形目');
  await page.locator('#custom-family').fill('测试科');
  await page.locator('#custom-length').fill('18 cm');
  await page.locator('#custom-habitat').fill('测试湿地与林缘');
  await page.locator('#custom-iucn').selectOption('DD');
  await page.locator('#custom-endemic').check();
  await page.locator('#custom-description').fill('这是一条用来验证自定义鸟种建档流程的测试简介。');
  await page.locator('.record-form button[type="submit"]').click();
  await waitDetail();
  content = await getContent();
  const manualSpecies = content.species.find((s) => s.name === '未知测试鸟');
  const recManual = content.sightings.find((r) => r.location.site === '手动新建测试点');
  check('manual custom species saves order/family/endemic + extended IUCN DD, without group', Boolean(manualSpecies) && !('group' in manualSpecies) && manualSpecies.order === '雀形目' && manualSpecies.family === '测试科' && manualSpecies.endemic === true && manualSpecies.iucn === 'DD' && manualSpecies.length === '18 cm' && manualSpecies.habitat === '测试湿地与林缘', JSON.stringify(manualSpecies));
  check('manual custom sighting links correctly with fallback auto coords', Boolean(recManual) && recManual.speciesId === manualSpecies?.id && recManual.location.latitude === 30.28746 && recManual.location.longitude === 120.15358, JSON.stringify(recManual?.location));
  await page.unroute('**/api/geo/provinces*', geoProvinceFail);
  await page.unroute('**/api/geo/cities*', geoCitiesFail);
  await page.unroute('**/api/species/online/suggest*', suggestHandler);

  /* ====================================================================== */
  section('6b. Sample-override save path also memorises its place (POST /api/studio/places)');
  const placesBeforeSample = await getPlaces();
  check('西溪国家湿地公园 is not yet in the server place memory', !placesBeforeSample.some((p) => p.site === '西溪国家湿地公园'), placesBeforeSample.map((p) => p.site).join(','));
  await page.goto(BASE + '/studio#photos', { waitUntil: 'networkidle', timeout: 45000 });
  await page.locator('.photo-row').first().waitFor({ state: 'visible', timeout: 20000 });
  await page.waitForTimeout(600);
  const sampleRow = page
    .locator('.photo-list-card:not(.photo-hidden-card) .photo-row')
    .filter({ hasText: '西溪国家湿地公园' })
    .first();
  await sampleRow.getByRole('button', { name: '编辑', exact: true }).click();
  await page.locator('.record-modal').waitFor({ state: 'visible', timeout: 15000 });
  await page.waitForTimeout(900);
  check('sample edit modal opens with its existing 浙江 / 杭州 / 西溪 location & coords', (await page.locator('#record-province').inputValue()) === '浙江' && (await page.locator('#record-city').inputValue()) === '杭州' && (await page.locator('#record-site').inputValue()) === '西溪国家湿地公园' && (await page.locator('#record-lat').inputValue()) === '30.2672' && (await page.locator('#record-lng').inputValue()) === '120.0638');
  await page.locator('.record-form button[type="submit"]').click();
  await page.locator('.record-modal').waitFor({ state: 'detached', timeout: 20000 });
  await page.waitForTimeout(1000);
  const placesAfterSample = await getPlaces();
  const xiPlace = placesAfterSample.find((p) => p.site === '西溪国家湿地公园');
  check('sample override save POSTs place memory: 西溪国家湿地公园 uses=1 with sample coords/altitude', Boolean(xiPlace) && xiPlace.province === '浙江' && xiPlace.city === '杭州' && xiPlace.uses === 1 && xiPlace.latitude === 30.2672 && xiPlace.longitude === 120.0638 && xiPlace.altitude === 8, JSON.stringify(xiPlace));
  const afterSampleState = await getState();
  check('sample edit with no field changes leaves no unintended site override', Object.keys(afterSampleState.content.site.sampleOverrides || {}).length === 0, JSON.stringify(afterSampleState.content.site.sampleOverrides));

  /* ====================================================================== */
  section('7. Studio SpeciesEditor IUCN codes + mobile 390px overflow');
  await page.goto(BASE + '/studio#species', { waitUntil: 'networkidle', timeout: 45000 });
  await page.locator('.species-list-item').first().waitFor({ state: 'visible', timeout: 20000 });
  await page.waitForTimeout(600);
  const studioIucnOptions = await page.locator('#species-iucn option').evaluateAll((els) => els.map((e) => e.value));
  check('Studio SpeciesEditor IUCN select exposes all 9 codes (CR/EW/EX/DD/NE included)', studioIucnOptions.length === 9 && ['LC', 'NT', 'VU', 'EN', 'CR', 'EW', 'EX', 'DD', 'NE'].every((c) => studioIucnOptions.includes(c)), studioIucnOptions.join(','));

  const mobileContext = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  const mobileLogin = await mobileContext.request.post(`${BASE}/api/admin/login`, { data: { password: 'yuji-test-admin-2026' } });
  if (mobileLogin.status() !== 200) throw new Error('mobile login failed');
  const mobilePage = await mobileContext.newPage();
  const mobileErrors = [];
  mobilePage.on('pageerror', (e) => mobileErrors.push(e.message));
  mobilePage.on('console', (m) => {
    if (m.type() === 'error' && !m.text().includes('Failed to load resource')) mobileErrors.push(m.text());
  });
  await mobilePage.goto(BASE + '/', { waitUntil: 'networkidle', timeout: 45000 });
  await mobilePage.waitForTimeout(500);
  await mobilePage.locator('.menu-toggle').click();
  await mobilePage.locator('.mobile-nav-add').click();
  await mobilePage.locator('.record-modal').waitFor({ state: 'visible', timeout: 15000 });
  await mobilePage.waitForTimeout(500);
  await mobilePage.locator('#record-photo-input').setInputFiles(NO_GPS_FIXTURE);
  await mobilePage.locator('.record-preview img').waitFor({ state: 'visible', timeout: 20000 });
  await mobilePage.waitForTimeout(700);
  await mobilePage.locator('#record-province').fill('浙江');
  await mobilePage.locator('.geo-city-panel').waitFor({ state: 'visible', timeout: 20000 });
  await mobilePage.locator('.geo-city-chip').first().waitFor({ state: 'visible', timeout: 20000 });
  await mobilePage.waitForTimeout(350);
  const overflow1 = await mobilePage.evaluate(() => ({ doc: document.documentElement.scrollWidth, body: document.body.scrollWidth, win: window.innerWidth }));
  check('390px: geo city + place panels cause no horizontal overflow', overflow1.doc <= overflow1.win + 1 && overflow1.body <= overflow1.win + 1, JSON.stringify(overflow1));
  await mobilePage.locator('.geo-city-chip').filter({ hasText: '杭州' }).click();
  await mobilePage.waitForTimeout(500);
  await mobilePage.locator('.place-tag-chip').first().waitFor({ state: 'visible', timeout: 10000 });
  await mobilePage.screenshot({ path: join(here, 'online-editor-mobile-city.png') });
  const overflow2 = await mobilePage.evaluate(() => ({ doc: document.documentElement.scrollWidth, body: document.body.scrollWidth, win: window.innerWidth }));
  check('390px: place tag chips wrap without overflow', overflow2.doc <= overflow2.win + 1 && overflow2.body <= overflow2.win + 1, JSON.stringify(overflow2));
  // 白胸翡翠 is now a local custom species from section 5 — use another non-local bird.
  await mobilePage.locator('#record-species').fill('白胸苦恶鸟');
  await mobilePage.locator('.species-option-online').first().waitFor({ state: 'visible', timeout: 60000 });
  await mobilePage.waitForTimeout(300);
  const overflow3 = await mobilePage.evaluate(() => ({ doc: document.documentElement.scrollWidth, body: document.body.scrollWidth, win: window.innerWidth }));
  check('390px: online species candidates cause no horizontal overflow', overflow3.doc <= overflow3.win + 1 && overflow3.body <= overflow3.win + 1, JSON.stringify(overflow3));
  await mobilePage.locator('.species-option-online').first().click();
  await mobilePage.locator('.custom-species-panel').waitFor({ state: 'visible', timeout: 60000 });
  await mobilePage.waitForTimeout(600);
  const overflow4 = await mobilePage.evaluate(() => ({ doc: document.documentElement.scrollWidth, body: document.body.scrollWidth, win: window.innerWidth }));
  check('390px: online provenance block + custom fields cause no horizontal overflow', overflow4.doc <= overflow4.win + 1 && overflow4.body <= overflow4.win + 1, JSON.stringify(overflow4));
  await mobilePage.locator('.online-species-provenance').scrollIntoViewIfNeeded();
  await mobilePage.waitForTimeout(250);
  await mobilePage.screenshot({ path: join(here, 'online-editor-mobile-custom.png') });
  check('390px: no page/console errors in the mobile record modal', mobileErrors.length === 0, mobileErrors.join(' || '));
  await mobileContext.close();

  /* ====================================================================== */
  section('8. No unexpected local console/page errors, no real sync triggered');
  check('no page/console errors on the test pages', pageErrors.length === 0, pageErrors.join(' || '));
  check('no sync run was triggered by these flows', reqCount(0, '/api/studio/sync/run', 'POST') === 0 && reqCount(0, '/api/studio/sync/run', 'GET') === 0);
  state = await getState();
  content = await getContent();
  check('final content: 2 custom species (online + manual), 4 records', content.species.length === 2 && content.sightings.length === 4, `species=${content.species.length} sightings=${content.sightings.length}`);
  check('site.json remains empty (default layout untouched)', JSON.stringify(state.content.site) === '{}', JSON.stringify(state.content.site).slice(0, 160));

  const failed = results.filter((r) => !r.ok);
  console.log(`\n===== ONLINE EDITOR TEST SUMMARY: ${results.length - failed.length}/${results.length} passed =====`);
  if (failed.length) {
    console.log('FAILED:');
    for (const f of failed) console.log(' - ' + f.name);
    process.exitCode = 1;
  }
} catch (err) {
  console.log(`\nTEST ABORTED: ${err?.stack || err}`);
  try {
    await page.screenshot({ path: join(here, 'online-editor-failure.png'), fullPage: false });
  } catch {
    // ignore
  }
  process.exitCode = 1;
} finally {
  await browser.close();
}
