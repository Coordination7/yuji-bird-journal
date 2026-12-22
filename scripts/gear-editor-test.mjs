// Approval-round gear editor E2E — isolated 4182 server + _testdata_gear_editor.
// Covers: long province dropdown (scroll + Esc/outside), camera/lens searchable scrollable
// comboboxes, usedCount ordering from uploaded sightings only (samples never counted),
// upload/delete reorder, loading retry, offline fallback + free typing, Studio copy slimming,
// 390px overflow. Never touches 4173 data, never syncs.
import { chromium } from 'playwright-core';
import { mkdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const ROOT = join(here, '..');
const SHOTS = join(here, 'gear-before-after');
mkdirSync(SHOTS, { recursive: true });
const BASE = 'http://127.0.0.1:4182';
const GPS_FIXTURE = join(ROOT, 'tests', 'fixtures', 'test-kingfisher-exif.jpg');
if (!existsSync(GPS_FIXTURE)) throw new Error(`missing fixture ${GPS_FIXTURE}`);
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const results = [];
function check(name, condition, detail = '') {
  results.push({ name, ok: Boolean(condition) });
  console.log(`${condition ? 'PASS' : 'FAIL'}  ${name}${condition ? '' : `  :: ${String(detail).slice(0, 460)}`}`);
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
async function getContent() {
  return (await api('/api/content')).body;
}
async function getEquipment(kind, q = '', limit = 120) {
  const { res, body } = await api(
    `/api/studio/equipment?kind=${kind}&q=${encodeURIComponent(q)}&limit=${limit}`,
  );
  if (!res.ok) throw new Error(`equipment ${kind}/${q} → ${res.status}`);
  return body;
}
const CANON = {
  camera: 'Canon EOS R5',
  lens: 'Canon RF 100-500mm F4.5-7.1 L IS USM',
};
const EXIF_CAMERA = 'Nikon Z 8'; // fixture EXIF literal; catalog spells it "Nikon Z8"
const Z8 = { camera: 'Nikon Z8', lens: 'NIKKOR Z 600mm f/4 TC VR S' };
const ALIAS_CAMERA = 'Nikon Z 9';
const ALIAS_LENS = 'RF 100-500mm F4.5-7.1 L IS USM';

// ---- server sanity ---------------------------------------------------------
try {
  const health = await api('/api/health');
  if (!health.res.ok) throw new Error('health failed');
} catch (err) {
  console.error(`Server 4182 is not reachable (${err.message}). Start it with DATA_DIR=_testdata_gear_editor first.`);
  process.exit(2);
}
let content = await getContent();
if (content.sightings.length !== 0) {
  console.error(`gear-editor-test needs a fresh _testdata_gear_editor (found ${content.sightings.length} remote sightings). Restart 4182 with an empty data dir.`);
  process.exit(2);
}

const browser = await chromium.launch({
  executablePath: 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  headless: true,
  args: ['--no-sandbox', '--disable-gpu', '--disable-crash-reporter'],
  // Keep native scrollbars in screenshots (Playwright hides them by default).
  ignoreDefaultArgs: ['--hide-scrollbars'],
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
  if (msg.text().includes('Failed to load resource')) return;
  pageErrors.push(`[console] ${msg.text()}`);
});
function requestsSince(mark, substr, method = 'GET') {
  return requestLog.slice(mark).filter((r) => r.url.includes(substr) && (!method || r.method === method));
}
function gearRequestsSince(mark) {
  return requestsSince(mark, '/api/studio/equipment').map((r) => {
    const url = new URL(r.url);
    return { kind: url.searchParams.get('kind'), q: url.searchParams.get('q'), limit: url.searchParams.get('limit') };
  });
}
const createdIds = [];

async function createRemoteSighting(gear, site, date = '2026-10-01T09:00') {
  const buf = await (await import('node:fs/promises')).readFile(GPS_FIXTURE);
  const fd = new FormData();
  fd.append(
    'data',
    JSON.stringify({
      speciesId: 'common-kingfisher',
      note: `器材测试：${site}`,
      // Default is older than the UI-saved fixture (its EXIF date is 2026-11-02)
      // so the newer upload (Nikon Z8 / 600mm) legitimately ranks first by lastUsedAt.
      date,
      location: { province: '浙江', city: '杭州', site },
      exif: { camera: gear.camera, lens: gear.lens, focalLength: '500 mm' },
      tags: [],
    }),
  );
  fd.append('full', new Blob([buf], { type: 'image/jpeg' }), 'full.jpg');
  fd.append('thumb', new Blob([buf], { type: 'image/jpeg' }), 'thumb.jpg');
  fd.append('meta', JSON.stringify({ width: 1280, height: 854 }));
  const res = await fetch(`${BASE}/api/studio/sightings`, { method: 'POST', body: fd });
  const body = await res.json();
  if (res.status !== 201) throw new Error(`create remote → ${res.status} ${JSON.stringify(body)}`);
  createdIds.push(body.sighting.id);
  return body.sighting;
}
async function deleteRemote(id) {
  const res = await fetch(`${BASE}/api/studio/sightings/${encodeURIComponent(id)}`, { method: 'DELETE' });
  if (!res.ok && res.status !== 404) throw new Error(`delete remote → ${res.status}`);
  const idx = createdIds.indexOf(id);
  if (idx >= 0) createdIds.splice(idx, 1);
}

async function openAddModal() {
  await page.goto(BASE + '/', { waitUntil: 'networkidle', timeout: 45000 });
  await page.locator('button.header-add').waitFor({ state: 'visible', timeout: 15000 });
  await page.locator('button.header-add').click();
  await page.locator('.record-modal').waitFor({ state: 'visible', timeout: 15000 });
  await page.waitForTimeout(500);
}
async function closeModal() {
  await page.locator('.record-close').click();
  await page.locator('.record-modal').waitFor({ state: 'detached', timeout: 15000 });
}
async function uploadGps() {
  await page.locator('#record-photo-input').setInputFiles(GPS_FIXTURE);
  await page.locator('.exif-read-card.is-found').waitFor({ state: 'visible', timeout: 20000 });
  await page.waitForTimeout(500);
}
async function expandExif() {
  await page.locator('#form-exif-title').scrollIntoViewIfNeeded();
  await page.locator('.form-section-head--button').click();
  await page.locator('#exif-camera').waitFor({ state: 'visible', timeout: 5000 });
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
async function chooseLocalSpecies(name) {
  await page.locator('#record-species').fill(name);
  const option = page.locator('.species-option').filter({ hasText: name }).first();
  await option.waitFor({ state: 'visible', timeout: 10000 });
  await option.click();
}
async function readComboPanel(id) {
  return page.evaluate((panelId) => {
    const panel = document.getElementById(panelId);
    if (!panel) return null;
    const groups = [];
    let current = null;
    const optionsRoot = panel.querySelector('.scroll-combo-options');
    for (const child of optionsRoot ? [...optionsRoot.children] : []) {
      if (child.classList.contains('scroll-combo-group')) {
        current = { group: child.textContent.trim(), options: [] };
        groups.push(current);
      } else if (child.classList.contains('scroll-combo-option')) {
        if (!current) {
          current = { group: '', options: [] };
          groups.push(current);
        }
        current.options.push({
          label: child.querySelector('.scroll-combo-option-label')?.textContent?.trim() || '',
          meta: child.querySelector('.scroll-combo-option-meta')?.textContent?.trim() || '',
          selected: child.getAttribute('aria-selected') === 'true',
        });
      }
    }
    const style = getComputedStyle(panel);
    const rect = panel.getBoundingClientRect();
    return {
      groups,
      count: panel.querySelectorAll('.scroll-combo-option').length,
      labels: [...panel.querySelectorAll('.scroll-combo-option-label')].map((e) => e.textContent.trim()),
      scrollHeight: panel.scrollHeight,
      clientHeight: panel.clientHeight,
      scrollbarWidth: panel.offsetWidth - panel.clientWidth,
      scrollTop: panel.scrollTop,
      overflowY: style.overflowY,
      maxHeight: style.maxHeight,
      position: style.position,
      zIndex: Number(style.zIndex),
      overlayZ: Number(getComputedStyle(document.querySelector('.overlay')).zIndex),
      rect: { top: rect.top, bottom: rect.bottom, left: rect.left, right: rect.right, width: rect.width, height: rect.height },
      vw: window.innerWidth,
      vh: window.innerHeight,
      footer: panel.querySelector('.scroll-combo-footer')?.textContent?.trim() || '',
      state: panel.querySelector('.scroll-combo-state')?.textContent?.trim() || '',
    };
  }, id);
}
async function gearSnapshot(kind) {
  const id = `exif-${kind}-listbox`;
  const input = `#exif-${kind}`;
  await page.locator(input).click();
  await page.locator(`#${id}`).waitFor({ state: 'visible', timeout: 10000 });
  await page.waitForTimeout(350);
  return readComboPanel(id);
}

try {
  /* ====================================================================== */
  section('0. Equipment API baseline: real catalogue, samples do not count');
  const cam0 = await getEquipment('camera');
  const lens0 = await getEquipment('lens');
  check('equipment API ready: camera 120/209, lens 120/238, online ready', cam0.ok === true && cam0.items.length === 120 && cam0.total === 209 && lens0.items.length === 120 && lens0.total === 238 && cam0.online?.status === 'ready' && lens0.online?.status === 'ready', JSON.stringify({ cam: [cam0.items?.length, cam0.total, cam0.online?.status], lens: [lens0.items?.length, lens0.total, lens0.online?.status] }));
  const z8Base = cam0.items.find((i) => i.name === Z8.camera);
  const l600Base = lens0.items.find((i) => i.name === Z8.lens);
  check('fresh DB: 内置示例的 Nikon Z8 / 600mm 不变 usedCount>0（全部为 0）', Boolean(z8Base) && z8Base.usedCount === 0 && Boolean(l600Base) && l600Base.usedCount === 0 && cam0.items.every((i) => i.usedCount === 0) && lens0.items.every((i) => i.usedCount === 0), JSON.stringify({ z8: z8Base?.usedCount, l600: l600Base?.usedCount }));
  const canonLensBase = lens0.items.find((i) => i.name === CANON.lens);
  const z9Base = cam0.items.find((i) => i.name === 'Nikon Z9');
  check('API items expose aliases: Nikon Z8 → Z8 / Nikon Z 8; Z9 → Z9 / Nikon Z 9', z8Base?.aliases?.includes('Z8') && z8Base?.aliases?.includes('Nikon Z 8') && z9Base?.aliases?.includes('Z9') && z9Base?.aliases?.includes('Nikon Z 9'), JSON.stringify({ z8: z8Base?.aliases, z9: z9Base?.aliases }));
  check('lens aliases: 600mm includes Nikon-prefixed alias; Canon RF 100-500 includes brand-less alias', l600Base?.aliases?.some((a) => a.includes('Nikon NIKKOR Z 600mm')) && canonLensBase?.aliases?.includes('RF 100-500mm F4.5-7.1 L IS USM'), JSON.stringify({ l600: l600Base?.aliases, canonLens: canonLensBase?.aliases }));
  check('default camera order: Nikon Z8 → Z9 → Z6 III', cam0.items.slice(0, 3).map((i) => i.name).join('|') === 'Nikon Z8|Nikon Z9|Nikon Z6 III', cam0.items.slice(0, 5).map((i) => i.name).join(' | '));
  check('default lens order starts with 600mm f/4 → 400mm f/2.8 → 800mm f/6.3', lens0.items.slice(0, 3).map((i) => i.name).join('|') === 'NIKKOR Z 600mm f/4 TC VR S|NIKKOR Z 400mm f/2.8 TC VR S|NIKKOR Z 800mm f/6.3 VR S', lens0.items.slice(0, 4).map((i) => i.name).join(' | '));
  const qZ8 = await getEquipment('camera', 'Z8');
  check('camera search q=Z8 puts Nikon Z8 first', qZ8.items[0]?.name === 'Nikon Z8', qZ8.items.slice(0, 3).map((i) => i.name).join(' | '));
  const qZ8Spaced = await getEquipment('camera', 'Z 8');
  check('camera search q="Z 8" (EXIF spacing) still puts Nikon Z8 first', qZ8Spaced.items[0]?.name === 'Nikon Z8', qZ8Spaced.items.slice(0, 3).map((i) => i.name).join(' | '));
  const q600 = await getEquipment('lens', '600mm');
  check('lens search q=600mm returns 14 items incl. Canon/Sony/Fujifilm/OM & 600 f/4 first', q600.items.length === 14 && q600.items[0]?.name === 'NIKKOR Z 600mm f/4 TC VR S' && q600.items.some((i) => i.brand === 'Canon') && q600.items.some((i) => i.brand === 'Sony') && q600.items.some((i) => i.brand === 'Fujifilm') && q600.items.some((i) => i.brand === 'OM System'), q600.items.map((i) => `${i.brand}:${i.name}`).join(' | ').slice(0, 400));
  const qCanon = await getEquipment('camera', '佳能 R5');
  check('Chinese brand alias search q=佳能 R5 works', qCanon.items.some((i) => i.name === 'Canon EOS R5') && qCanon.items.every((i) => i.name.startsWith('Canon')), qCanon.items.slice(0, 5).map((i) => i.name).join(' | '));
  check('Canon EOS R5 search result carries its brand-less alias "EOS R5"', qCanon.items.find((i) => i.name === CANON.camera)?.aliases?.includes('EOS R5'), JSON.stringify(qCanon.items.find((i) => i.name === CANON.camera)?.aliases));

  section('1. Studio copy slimming + overview non-progress stats');
  await page.goto(BASE + '/studio', { waitUntil: 'networkidle', timeout: 45000 });
  await page.locator('.studio-page--overview').waitFor({ state: 'visible', timeout: 20000 });
  await page.waitForTimeout(700);
  await page.screenshot({ path: join(SHOTS, 'after-studio-overview.png') });
  const overviewText = (await page.locator('.studio-page--overview').innerText()).replace(/\s+/g, ' ');
  check('Overview intro paragraph removed (no long "在这里管理照片…" explanation)', (await page.locator('.studio-page-intro p').count()) === 0 && !overviewText.includes('在这里管理照片'));
  check('Overview uses 有照片 / 暂无照片 instead of 已收录 / 待收集 progress wording', !overviewText.includes('待收集') && !overviewText.includes('已收录') && /有照片 \d+ 种/.test(overviewText) && /暂无照片 \d+ 种/.test(overviewText), overviewText.slice(0, 360));
  check('Overview tip work-flow card removed & callout text shortened', !overviewText.includes('推荐工作流') && !overviewText.includes('这些更改目前只停留在当前工作台') && (await page.locator('.ov-tip-card').count()) === 0);
  await page.goto(BASE + '/studio#species', { waitUntil: 'networkidle', timeout: 45000 });
  await page.locator('.species-list-item').first().waitFor({ state: 'visible', timeout: 20000 });
  await page.waitForTimeout(500);
  const studioSpeciesText = (await page.locator('body').innerText()).replace(/\s+/g, ' ');
  check('Studio no longer uses 待收集 on species page; empty species show 暂无照片', !studioSpeciesText.includes('待收集') && studioSpeciesText.includes('暂无照片'), studioSpeciesText.slice(0, 200));
  const noPhotoRow = page.locator('.species-list-item').filter({ hasText: '暂无照片' }).first();
  if (await noPhotoRow.count()) {
    await noPhotoRow.click();
    await page.waitForTimeout(600);
    const editorText = (await page.locator('.species-editor').innerText()).replace(/\s+/g, ' ');
    check('SpeciesEditor shows 暂无照片 for an unphotographed species', editorText.includes('暂无照片') && !editorText.includes('待收集'), editorText.slice(0, 240));
  } else {
    check('SpeciesEditor shows 暂无照片 for an unphotographed species', false, 'no 暂无照片 list row found');
  }

  /* ====================================================================== */
  section('2. RecordModal copy slimming + custom scrolling province combobox');
  await openAddModal();
  check('RecordModal dropped section subtitles, upload tip, EXIF hint & geo source hint', (await page.locator('.record-modal .form-section-head p').count()) === 0 && (await page.locator('.record-modal .record-tip').count()) === 0 && (await page.locator('.record-modal .exif-editor-hint').count()) === 0 && (await page.locator('.record-modal .geo-province-source').count()) === 0);
  const modalText0 = (await page.locator('.record-modal').innerText()).replace(/\s+/g, ' ');
  check('long redundant copy removed (subtitle/hint phrases)', !modalText0.includes('通常已从照片 EXIF 自动读取') && !modalText0.includes('拍摄地点会出现在图鉴与飞羽地图中') && !modalText0.includes('只会在照片详情里显示') && !modalText0.includes('方便以后在图鉴里搜索它') && !modalText0.includes('小提示：点击照片右上角'), modalText0.slice(0, 260));
  check('RecordModal has no 生态类群 wording / #custom-group; 鸣禽类标签已移除', !modalText0.includes('生态类群') && !/鸣禽|涉禽|游禽|猛禽|攀禽|陆禽/.test(modalText0) && (await page.locator('#custom-group').count()) === 0, modalText0.slice(0, 260));
  check('province/city/site are free inputs with no native list or datalist', (await page.locator('#record-province').getAttribute('list')) === null && (await page.locator('#record-city').getAttribute('list')) === null && (await page.locator('#record-site').getAttribute('list')) === null && (await page.locator('datalist').count()) === 0);
  await page.screenshot({ path: join(SHOTS, 'after-record-modal-top.png') });
  await page.locator('#record-province').click();
  await page.locator('#record-province-listbox').waitFor({ state: 'visible', timeout: 5000 });
  await page.waitForTimeout(300);
  const provPanel = await readComboPanel('record-province-listbox');
  check('province combobox opens all 34 provinces; scrollable 260–300px panel with auto overflow & visible scrollbar gutter', provPanel.count === 34 && ['浙江', '新疆', '澳门'].every((n) => provPanel.labels.includes(n)) && provPanel.overflowY === 'auto' && provPanel.scrollHeight > provPanel.clientHeight + 200 && parseFloat(provPanel.maxHeight) <= 300 && provPanel.clientHeight >= 200 && provPanel.scrollbarWidth >= 10, JSON.stringify({ n: provPanel.count, ch: provPanel.clientHeight, sh: provPanel.scrollHeight, max: provPanel.maxHeight, oy: provPanel.overflowY, sb: provPanel.scrollbarWidth }));
  check('province panel is a fixed body portal above the overlay & inside the viewport (not clipped by modal)', provPanel.position === 'fixed' && provPanel.zIndex > provPanel.overlayZ && provPanel.rect.top >= 0 && provPanel.rect.bottom <= provPanel.vh && provPanel.rect.left >= 0 && provPanel.rect.right <= provPanel.vw, JSON.stringify({ pos: provPanel.position, z: provPanel.zIndex, overlayZ: provPanel.overlayZ, rect: provPanel.rect, vh: provPanel.vh }));
  check('province panel footer shows the DataV source', provPanel.footer.includes('阿里云 DataV'));
  await page.locator('#record-province-listbox').evaluate((el) => { el.scrollTop = el.scrollHeight; });
  await page.waitForTimeout(250);
  await page.screenshot({ path: join(SHOTS, 'after-province-scroll.png') });
  const lastProv = page.locator('#record-province-listbox .scroll-combo-option').last();
  const lastProvBox = await lastProv.boundingBox();
  const lastProvLabel = (await lastProv.innerText()).replace(/\s+/g, ' ');
  check('scrolling brings 澳门 / 新疆 into view inside the viewport', lastProvLabel.includes('澳门') && Boolean(lastProvBox) && lastProvBox.y + lastProvBox.height <= provPanel.vh && lastProvBox.y >= 0, `${lastProvLabel} ${JSON.stringify(lastProvBox)}`);
  await lastProv.click();
  await page.waitForTimeout(300);
  check('clicking 澳门 selects short name and closes panel', (await page.locator('#record-province').inputValue()) === '澳门' && (await page.locator('#record-province-listbox').count()) === 0);
  await page.locator('#record-province').click();
  await page.locator('#record-province-listbox').waitFor({ state: 'visible', timeout: 5000 });
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(250);
  check('keyboard ArrowDown + Enter selects a province and closes the panel', (await page.locator('#record-province').inputValue()) === '天津' && (await page.locator('#record-province-listbox').count()) === 0, await page.locator('#record-province').inputValue());
  await page.locator('#record-province').click();
  await page.locator('#record-province-listbox').waitFor({ state: 'visible', timeout: 5000 });
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);
  check('Escape only closes the province dropdown (modal stays open)', (await page.locator('#record-province-listbox').count()) === 0 && (await page.locator('.record-modal').count()) === 1);
  await page.locator('#record-province').click();
  await page.locator('#record-province-listbox').waitFor({ state: 'visible', timeout: 5000 });
  await page.locator('#record-city').click();
  await page.waitForTimeout(200);
  check('click outside closes the province dropdown', (await page.locator('#record-province-listbox').count()) === 0);
  await page.locator('#record-province').fill('浙江');
  await page.waitForTimeout(250);
  check('typing filters province options to 浙江', (await page.locator('#record-province-listbox .scroll-combo-option').count()) === 1 && (await page.locator('#record-province-listbox .scroll-combo-option').innerText()).includes('浙江'));
  await page.locator('#record-province-listbox .scroll-combo-option').first().click();
  await page.waitForTimeout(200);
  await waitCityPanel();
  check('province selection still triggers city fetch & wraps inline city chips', (await page.locator('.geo-city-chip').count()) === 11 && (await page.locator('.geo-city-chip').allTextContents()).includes('杭州'));
  await clickCity('杭州');
  check('city chip still auto-fills 杭州 reference coords', (await page.locator('#record-lat').inputValue()) === '30.28746' && (await page.locator('#record-lng').inputValue()) === '120.15358');
  await page.locator('#record-site').fill('器材测试点B');
  await chooseLocalSpecies('普通翠鸟');
  await uploadGps();

  /* ====================================================================== */
  section('3. Camera/lens comboboxes: search, scroll, EXIF values, uploaded usedCount');
  await createRemoteSighting(CANON, '器材测试点A');
  content = await getContent();
  const camAfterA = await getEquipment('camera');
  check('uploading a Canon record sets only that camera usedCount=1 (Z8 stays 0)', camAfterA.items[0]?.name === 'Canon EOS R5' && camAfterA.items[0]?.usedCount === 1 && camAfterA.items.find((i) => i.name === 'Nikon Z8')?.usedCount === 0, camAfterA.items.slice(0, 3).map((i) => `${i.name}:${i.usedCount}`).join(' | '));
  check('one remote upload exists before saving the gear-tagged photo', content.sightings.length === 1 && content.sightings[0].exif.camera === CANON.camera);

  const gearMark = requestLog.length;
  await expandExif();
  await page.waitForTimeout(900);
  check('untouched EXIF alias "Nikon Z 8" auto-normalises to canonical Nikon Z8; lens stays exact', (await page.locator('#exif-camera').inputValue()) === Z8.camera && (await page.locator('#exif-lens').inputValue()) === Z8.lens, `${await page.locator('#exif-camera').inputValue()} / ${await page.locator('#exif-lens').inputValue()}`);
  check('opening EXIF requests camera + lens lists once each (q empty, limit 120)', JSON.stringify(gearRequestsSince(gearMark).map((r) => `${r.kind}:${r.q}:${r.limit}`).sort()) === JSON.stringify(['camera::120', 'lens::120']), JSON.stringify(gearRequestsSince(gearMark)));

  let camPanel = await gearSnapshot('camera');
  const camCurrent = camPanel.groups.find((g) => g.group === '当前输入');
  const camUsed = camPanel.groups.find((g) => g.group === '我的常用');
  const camCommon = camPanel.groups.find((g) => g.group === '常用器材');
  check('alias-matched EXIF value adds no 当前输入 duplicate: 我的常用 then 常用器材, Nikon Z8 selected', !camCurrent && camPanel.groups.indexOf(camUsed) < camPanel.groups.indexOf(camCommon) && camUsed?.options[0]?.label === 'Canon EOS R5' && camUsed?.options[0]?.meta === '已用 1 次' && camCommon?.options[0]?.label === 'Nikon Z8' && camCommon?.options[0]?.selected === true && !camPanel.labels.includes(EXIF_CAMERA), JSON.stringify(camPanel.groups.map((g) => ({ g: g.group, first: g.options.slice(0, 3) }))).slice(0, 560));
  check('Nikon Z8 appears in 常用器材 with 0 uses (no sample pollution); group follows with Z9', camCommon.options[0]?.label === 'Nikon Z8' && !(camCommon.options[0]?.meta || '').includes('已用') && camCommon.options[1]?.label === 'Nikon Z9', JSON.stringify(camCommon.options.slice(0, 3)));
  check('camera list has exactly 120 catalogue options (no 当前输入 duplicate), scrollable with scrollbar, fixed & inside viewport', camPanel.count === 120 && camPanel.scrollHeight > camPanel.clientHeight + 500 && camPanel.overflowY === 'auto' && camPanel.scrollbarWidth >= 10 && camPanel.position === 'fixed' && camPanel.zIndex > camPanel.overlayZ && camPanel.rect.top >= 0 && camPanel.rect.bottom <= camPanel.vh, JSON.stringify({ n: camPanel.count, ch: camPanel.clientHeight, sh: camPanel.scrollHeight, sb: camPanel.scrollbarWidth, rect: camPanel.rect }));
  check('camera dropdown footer credits LensDB × Camera Database', camPanel.footer.includes('LensDB × Camera Database'), camPanel.footer);
  await page.screenshot({ path: join(SHOTS, 'after-gear-camera.png') });
  await page.locator('#exif-camera-listbox').evaluate((el) => { el.scrollTop = el.scrollHeight; });
  await page.waitForTimeout(250);
  const lastCam = page.locator('#exif-camera-listbox .scroll-combo-option').last();
  const lastCamLabel = lastCam.locator('.scroll-combo-option-label');
  const lastCamLabelText = (await lastCamLabel.innerText()).trim();
  const lastCamBox = await lastCam.boundingBox();
  check('camera list bottom option is reachable after scrolling & inside viewport', Boolean(lastCamBox) && lastCamBox.y + lastCamBox.height <= camPanel.vh + 1 && lastCamBox.y >= 0, `${lastCamLabelText} ${JSON.stringify(lastCamBox)}`);
  await lastCam.click();
  await page.waitForTimeout(250);
  check('clicking the bottom camera option fills the input & closes the list', (await page.locator('#exif-camera').inputValue()) === lastCamLabelText && (await page.locator('#exif-camera-listbox').count()) === 0, `${await page.locator('#exif-camera').inputValue()} vs ${lastCamLabelText}`);
  await page.locator('#exif-camera').fill('Z 8');
  await page.waitForTimeout(900);
  camPanel = await readComboPanel('exif-camera-listbox');
  const camSearchFirst = camPanel?.groups?.flatMap((g) => g.options)[0];
  check('typing "Z 8" (alias spacing) queries the server, shows Nikon Z8 first & matches highlight', camPanel?.labels[0] === 'Nikon Z8' && camPanel.labels.some((l) => /FinePix Z8/.test(l)) && camSearchFirst?.selected === true, JSON.stringify({ labels: camPanel?.labels?.slice(0, 6), first: camSearchFirst }));
  await page.locator('#exif-camera-listbox .scroll-combo-option').first().click();
  await page.waitForTimeout(250);
  check('selecting searched Nikon Z8 fills #exif-camera', (await page.locator('#exif-camera').inputValue()) === 'Nikon Z8');

  let lensPanel = await gearSnapshot('lens');
  const lensUsed = lensPanel.groups.find((g) => g.group === '我的常用');
  const lensCommon = lensPanel.groups.find((g) => g.group === '常用器材');
  check('lens dropdown groups 我的常用 (uploaded Canon RF) then 常用器材 (600mm first)', lensUsed?.options[0]?.label === CANON.lens && lensUsed?.options[0]?.meta === '已用 1 次' && lensCommon?.options[0]?.label === Z8.lens && !(lensCommon.options[0].meta || '').includes('已用'), JSON.stringify(lensPanel.groups.map((g) => ({ g: g.group, first: g.options.slice(0, 2) }))).slice(0, 420));
  check('lens list has 120 options, scrollable with scrollbar & fixed within viewport', lensPanel.count === 120 && lensPanel.scrollHeight > lensPanel.clientHeight + 500 && lensPanel.overflowY === 'auto' && lensPanel.scrollbarWidth >= 10 && lensPanel.position === 'fixed' && lensPanel.rect.bottom <= lensPanel.vh && lensPanel.rect.left >= 0, JSON.stringify({ n: lensPanel.count, ch: lensPanel.clientHeight, sh: lensPanel.scrollHeight, sb: lensPanel.scrollbarWidth, rect: lensPanel.rect }));
  await page.locator('#exif-lens-listbox').evaluate((el) => { el.scrollTop = el.scrollHeight; });
  await page.waitForTimeout(250);
  const lastLens = page.locator('#exif-lens-listbox .scroll-combo-option').last();
  const lastLensLabelText = (await lastLens.locator('.scroll-combo-option-label').innerText()).trim();
  const lastLensBox = await lastLens.boundingBox();
  check('lens list bottom option is reachable after scrolling & inside viewport', Boolean(lastLensBox) && lastLensBox.y + lastLensBox.height <= lensPanel.vh + 1 && lastLensBox.y >= 0, `${lastLensLabelText} ${JSON.stringify(lastLensBox)}`);
  await lastLens.click();
  await page.waitForTimeout(250);
  check('clicking the bottom lens option fills #exif-lens', (await page.locator('#exif-lens').inputValue()) === lastLensLabelText);
  // A manually typed alias must NOT be overwritten, but should still match/highlight the item.
  await page.locator('#exif-lens').fill(ALIAS_LENS);
  await page.waitForTimeout(900);
  lensPanel = await readComboPanel('exif-lens-listbox');
  const manualAliasFirst = lensPanel?.groups?.flatMap((g) => g.options)[0];
  check('manually typed lens alias is preserved, matches Canon RF item & is highlighted (no 当前输入)', (await page.locator('#exif-lens').inputValue()) === ALIAS_LENS && manualAliasFirst?.label === CANON.lens && manualAliasFirst?.selected === true && !lensPanel.groups.some((g) => g.group === '当前输入'), JSON.stringify({ value: await page.locator('#exif-lens').inputValue(), first: manualAliasFirst, groups: lensPanel?.groups?.map((g) => g.group) }));
  await page.locator('#exif-lens').fill('600mm');
  await page.waitForTimeout(900);
  lensPanel = await readComboPanel('exif-lens-listbox');
  const lensSearchLabels = lensPanel?.labels || [];
  check('typing 600mm searches full catalogue; 600 f/4 first + Canon/Sony/Fujifilm/OM', lensSearchLabels[0] === Z8.lens && lensSearchLabels.length === 14 && lensSearchLabels.some((l) => l.startsWith('Canon RF 600mm')) && lensSearchLabels.some((l) => l.startsWith('Sony FE 600mm')) && lensSearchLabels.some((l) => l.startsWith('Fujifilm XF 150-600mm')) && lensSearchLabels.some((l) => l.startsWith('OM System M.Zuiko')), lensSearchLabels.join(' | ').slice(0, 420));
  await page.screenshot({ path: join(SHOTS, 'after-gear-lens.png') });
  await page.locator('#exif-lens-listbox .scroll-combo-option').first().click();
  await page.waitForTimeout(250);
  check('selecting searched 600mm fills #exif-lens with the exact lens name', (await page.locator('#exif-lens').inputValue()) === Z8.lens);
  const gearReqs = gearRequestsSince(gearMark).map((r) => `${r.kind}:${r.q}`);
  check('debounced gear search requests: camera q="Z 8", manual lens alias, lens q=600mm — one each & initial one per kind', gearReqs.filter((r) => r === 'camera:Z 8').length === 1 && gearReqs.filter((r) => `lens:${ALIAS_LENS}` === r).length === 1 && gearReqs.filter((r) => r === 'lens:600mm').length === 1 && gearReqs.filter((r) => r === 'camera:').length === 1 && gearReqs.filter((r) => r === 'lens:').length === 1, JSON.stringify(gearReqs));

  await page.locator('.record-form button[type="submit"]').click();
  await page.locator('.detail-modal').waitFor({ state: 'visible', timeout: 30000 });
  await page.waitForTimeout(500);
  content = await getContent();
  const recB = content.sightings.find((r) => r.location.site === '器材测试点B');
  check('saving the record persists selected EXIF camera/lens & site', content.sightings.length === 2 && Boolean(recB) && recB.exif.camera === Z8.camera && recB.exif.lens === Z8.lens && recB.speciesId === 'common-kingfisher', JSON.stringify({ loc: recB?.location, exif: { camera: recB?.exif?.camera, lens: recB?.exif?.lens } }));

  const cam1 = await getEquipment('camera');
  const lens1 = await getEquipment('lens');
  check('after upload: Nikon Z8 usedCount=1 (NOT sample 16/17), Canon R5=1', cam1.items.find((i) => i.name === Z8.camera)?.usedCount === 1 && cam1.items.find((i) => i.name === CANON.camera)?.usedCount === 1, cam1.items.slice(0, 3).map((i) => `${i.name}:${i.usedCount}`).join(' | '));
  check('usedCount ordering puts latest upload Nikon Z8 first, then Canon EOS R5', cam1.items[0]?.name === Z8.camera && cam1.items[1]?.name === CANON.camera, cam1.items.slice(0, 4).map((i) => `${i.name}:${i.usedCount}`).join(' | '));
  check('lens usedCount: 600mm=1, Canon RF=1; order 600mm then Canon RF', lens1.items[0]?.name === Z8.lens && lens1.items[0]?.usedCount === 1 && lens1.items[1]?.name === CANON.lens && lens1.items[1]?.usedCount === 1, lens1.items.slice(0, 4).map((i) => `${i.name}:${i.usedCount}`).join(' | '));
  check('alias-normalised Nikon Z8 upload: no "Nikon Z 8" or source:user duplicate; count merged into canonical item', !cam1.items.some((i) => i.name === EXIF_CAMERA) && !cam1.items.some((i) => i.source === 'user') && cam1.items.find((i) => i.name === Z8.camera)?.source === 'local', JSON.stringify({ user: cam1.items.filter((i) => i.source === 'user'), z8: cam1.items.find((i) => i.name === Z8.camera) }));

  /* ====================================================================== */
  section('4. Reopened modal shows 我的常用 ordering from uploads (not samples)');
  await openAddModal();
  await expandExif();
  await page.waitForTimeout(1000);
  camPanel = await gearSnapshot('camera');
  const usedNow = camPanel.groups.find((g) => g.group === '我的常用');
  check('我的常用: Nikon Z8 (已用 1 次) then Canon EOS R5 (已用 1 次)', usedNow?.options.map((o) => `${o.label}=${o.meta}`).join(' | ') === 'Nikon Z8=已用 1 次 | Canon EOS R5=已用 1 次', JSON.stringify(usedNow));
  check('sample count did not inflate Z8: meta says 已用 1 次 and not 16/17', usedNow?.options[0]?.meta === '已用 1 次');
  await page.screenshot({ path: join(SHOTS, 'after-gear-camera-used.png') });
  await page.keyboard.press('Escape');
  lensPanel = await gearSnapshot('lens');
  const lensUsedNow = lensPanel.groups.find((g) => g.group === '我的常用');
  check('我的常用 lenses: 600mm (已用 1 次) then Canon RF 100-500 (已用 1 次)', lensUsedNow?.options.map((o) => `${o.label}=${o.meta}`).join(' | ') === `${Z8.lens}=已用 1 次 | ${CANON.lens}=已用 1 次`, JSON.stringify(lensUsedNow));
  await page.keyboard.press('Escape');
  await closeModal();

  /* ====================================================================== */
  section('5. Deleting that upload changes usedCount ordering again');
  await deleteRemote(recB.id);
  const cam2 = await getEquipment('camera');
  const lens2 = await getEquipment('lens');
  check('after deleting Nikon Z8 upload: Z8 back to usedCount=0 (still not 16), Canon R5=1 first', cam2.items[0]?.name === CANON.camera && cam2.items[0]?.usedCount === 1 && cam2.items.find((i) => i.name === Z8.camera)?.usedCount === 0, cam2.items.slice(0, 4).map((i) => `${i.name}:${i.usedCount}`).join(' | '));
  check('after deleting 600mm upload: 600mm usedCount=0, Canon RF=1 first', lens2.items[0]?.name === CANON.lens && lens2.items[0]?.usedCount === 1 && lens2.items.find((i) => i.name === Z8.lens)?.usedCount === 0, lens2.items.slice(0, 4).map((i) => `${i.name}:${i.usedCount}`).join(' | '));
  await openAddModal();
  await expandExif();
  await page.waitForTimeout(1000);
  camPanel = await gearSnapshot('camera');
  const usedAfterDelete = camPanel.groups.find((g) => g.group === '我的常用');
  const commonAfterDelete = camPanel.groups.find((g) => g.group === '常用器材');
  check('camera 我的常用 now only Canon EOS R5; Nikon Z8 moved back to 常用器材 with no 已用', usedAfterDelete?.options.map((o) => o.label).join('|') === 'Canon EOS R5' && commonAfterDelete?.options.some((o) => o.label === 'Nikon Z8' && !(o.meta || '').includes('已用')), JSON.stringify({ used: usedAfterDelete?.options, z8: commonAfterDelete?.options.find((o) => o.label === 'Nikon Z8') }));
  await page.keyboard.press('Escape');
  lensPanel = await gearSnapshot('lens');
  const lensUsedAfterDelete = lensPanel.groups.find((g) => g.group === '我的常用');
  check('lens 我的常用 now only Canon RF; 600mm back in 常用器材 with no 已用', lensUsedAfterDelete?.options.map((o) => o.label).join('|') === CANON.lens && lensPanel.groups.find((g) => g.group === '常用器材')?.options.some((o) => o.label === Z8.lens && !(o.meta || '').includes('已用')), JSON.stringify(lensUsedAfterDelete));
  await page.keyboard.press('Escape');
  await closeModal();

  /* ====================================================================== */
  section('5b. Old record / lens aliases: untouched values canonicalise, server merges usedCount');
  const aliasRec = await createRemoteSighting({ camera: ALIAS_CAMERA, lens: ALIAS_LENS }, '器材别名旧记录', '2026-10-02T09:00');
  content = await getContent();
  check('alias record stored raw EXIF aliases (Nikon Z 9 / brand-less RF 100-500)', content.sightings.length === 2 && content.sightings.some((r) => r.exif.camera === ALIAS_CAMERA && r.exif.lens === ALIAS_LENS), JSON.stringify(content.sightings.map((r) => ({ c: r.exif.camera, l: r.exif.lens, s: r.location.site }))));
  const camAliasApi = await getEquipment('camera');
  const lensAliasApi = await getEquipment('lens');
  const z9Used = camAliasApi.items.find((i) => i.name === 'Nikon Z9');
  const canonLensUsed = lensAliasApi.items.find((i) => i.name === CANON.lens);
  check('server merges camera alias: Nikon Z 9 → Nikon Z9 usedCount=1, no source:user "Nikon Z 9" duplicate', z9Used?.usedCount === 1 && z9Used?.source === 'local' && camAliasApi.items[0]?.name === 'Nikon Z9' && !camAliasApi.items.some((i) => i.name === ALIAS_CAMERA || i.source === 'user'), JSON.stringify({ top: camAliasApi.items.slice(0, 3).map((i) => `${i.name}:${i.usedCount}:${i.source}`), user: camAliasApi.items.filter((i) => i.source === 'user') }));
  check('server merges lens alias: brand-less RF 100-500 → Canon RF usedCount=2, no source:user duplicate', canonLensUsed?.usedCount === 2 && canonLensUsed?.source === 'online' && lensAliasApi.items[0]?.name === CANON.lens && !lensAliasApi.items.some((i) => i.name === ALIAS_LENS || i.source === 'user'), JSON.stringify({ top: lensAliasApi.items.slice(0, 3).map((i) => `${i.name}:${i.usedCount}:${i.source}`), user: lensAliasApi.items.filter((i) => i.source === 'user') }));

  await page.goto(BASE + '/studio#photos', { waitUntil: 'networkidle', timeout: 45000 });
  await page.locator('.photo-list-card:not(.photo-hidden-card) .photo-row').first().waitFor({ state: 'visible', timeout: 20000 });
  await page.waitForTimeout(700);
  const aliasRow = page.locator('.photo-list-card:not(.photo-hidden-card) .photo-row').filter({ hasText: '器材别名旧记录' }).first();
  check('alias record row is visible in Studio photos', (await aliasRow.count()) === 1);
  await aliasRow.getByRole('button', { name: '编辑', exact: true }).click();
  await page.locator('.record-modal').waitFor({ state: 'visible', timeout: 15000 });
  await page.waitForTimeout(600);
  await expandExif();
  await page.waitForTimeout(1200);
  check('untouched old-record aliases canonicalise on load: Nikon Z 9 → Nikon Z9 & brand-less RF → Canon RF full name', (await page.locator('#exif-camera').inputValue()) === 'Nikon Z9' && (await page.locator('#exif-lens').inputValue()) === CANON.lens, `${await page.locator('#exif-camera').inputValue()} / ${await page.locator('#exif-lens').inputValue()}`);
  camPanel = await gearSnapshot('camera');
  const aliasCamUsed = camPanel.groups.find((g) => g.group === '我的常用');
  const aliasCamCurrent = camPanel.groups.find((g) => g.group === '当前输入');
  check('old-record camera panel: no 当前输入, Nikon Z9 selected with 已用 1 次, no "Nikon Z 9" duplicate', !aliasCamCurrent && camPanel.count === 120 && aliasCamUsed?.options.map((o) => `${o.label}=${o.meta}`).join(' | ') === 'Nikon Z9=已用 1 次 | Canon EOS R5=已用 1 次' && aliasCamUsed?.options[0]?.selected === true && !camPanel.labels.includes(ALIAS_CAMERA), JSON.stringify({ groups: camPanel.groups.map((g) => ({ g: g.group, first: g.options.slice(0, 3) })) }).slice(0, 480));
  await page.keyboard.press('Escape');
  lensPanel = await gearSnapshot('lens');
  const aliasLensUsed = lensPanel.groups.find((g) => g.group === '我的常用');
  const aliasLensCurrent = lensPanel.groups.find((g) => g.group === '当前输入');
  check('old-record lens panel: no 当前输入, Canon RF full name selected with 已用 2 次, short alias not listed', !aliasLensCurrent && lensPanel.count === 120 && aliasLensUsed?.options.map((o) => `${o.label}=${o.meta}`).join(' | ') === `${CANON.lens}=已用 2 次` && aliasLensUsed?.options[0]?.selected === true && !lensPanel.labels.includes(ALIAS_LENS), JSON.stringify(aliasLensUsed));
  await page.keyboard.press('Escape');
  await page.locator('.record-form button[type="submit"]').click();
  await page.locator('.record-modal').waitFor({ state: 'detached', timeout: 20000 });
  await page.waitForTimeout(800);
  content = await getContent();
  const aliasSaved = content.sightings.find((r) => r.location.site === '器材别名旧记录');
  check('saving the old record persists canonical EXIF values (Nikon Z9 / Canon RF full name)', aliasSaved?.exif.camera === 'Nikon Z9' && aliasSaved?.exif.lens === CANON.lens, JSON.stringify({ c: aliasSaved?.exif.camera, l: aliasSaved?.exif.lens }));
  const camAliasAfterSave = await getEquipment('camera');
  const lensAliasAfterSave = await getEquipment('lens');
  check('saved canonical values keep merged usedCounts: Nikon Z9=1, Canon RF=2, still no user duplicates', camAliasAfterSave.items.find((i) => i.name === 'Nikon Z9')?.usedCount === 1 && camAliasAfterSave.items.find((i) => i.name === 'Canon EOS R5')?.usedCount === 1 && lensAliasAfterSave.items.find((i) => i.name === CANON.lens)?.usedCount === 2 && !camAliasAfterSave.items.some((i) => i.source === 'user') && !lensAliasAfterSave.items.some((i) => i.source === 'user'), JSON.stringify({ c: camAliasAfterSave.items.slice(0, 3).map((i) => `${i.name}:${i.usedCount}`), l: lensAliasAfterSave.items.slice(0, 3).map((i) => `${i.name}:${i.usedCount}`) }));
  await deleteRemote(aliasRec.id);
  const camAliasAfterDelete = await getEquipment('camera');
  const lensAliasAfterDelete = await getEquipment('lens');
  content = await getContent();
  check('deleting the alias record restores counts: Z9=0, Canon R5=1, Canon RF=1; only the first upload remains', content.sightings.length === 1 && camAliasAfterDelete.items.find((i) => i.name === 'Nikon Z9')?.usedCount === 0 && camAliasAfterDelete.items.find((i) => i.name === CANON.camera)?.usedCount === 1 && lensAliasAfterDelete.items.find((i) => i.name === CANON.lens)?.usedCount === 1, JSON.stringify({ content: content.sightings.length, cam: camAliasAfterDelete.items.slice(0, 3).map((i) => `${i.name}:${i.usedCount}`), lens: lensAliasAfterDelete.items.slice(0, 2).map((i) => `${i.name}:${i.usedCount}`) }));

  /* ====================================================================== */
  section('6. online.status=loading → local list immediately + delayed retry completes online entries');
  const mockCounts = { camera: 0, lens: 0 };
  const loadingHandler = async (route) => {
    const url = new URL(route.request().url());
    const kind = url.searchParams.get('kind');
    mockCounts[kind] = (mockCounts[kind] || 0) + 1;
    if (mockCounts[kind] === 1) {
      const response = await route.fetch();
      const data = await response.json();
      data.items = (data.items || []).slice(0, 8);
      data.online = { ...(data.online || {}), status: 'loading' };
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(data) });
    } else {
      await route.continue();
    }
  };
  await page.route('**/api/studio/equipment*', loadingHandler);
  const loadingMark = requestLog.length;
  await openAddModal();
  await expandExif();
  await page.locator('#exif-camera').click();
  await page.locator('#exif-camera-listbox').waitFor({ state: 'visible', timeout: 10000 });
  await page.waitForFunction(() => document.querySelectorAll('#exif-camera-listbox .scroll-combo-option').length === 8, { timeout: 8000 });
  let loadingPanel = await readComboPanel('exif-camera-listbox');
  check('loading response shows local items immediately (8) & 在线同步中… footer without blocking', loadingPanel.count === 8 && loadingPanel.footer.includes('在线同步中'), JSON.stringify({ n: loadingPanel.count, footer: loadingPanel.footer }));
  await page.waitForFunction(() => document.querySelectorAll('#exif-camera-listbox .scroll-combo-option').length >= 100, { timeout: 12000 });
  await page.waitForTimeout(700);
  loadingPanel = await readComboPanel('exif-camera-listbox');
  check('delayed retry (2s) refreshes to full 120 online+local items & ready footer', loadingPanel.count === 120 && loadingPanel.footer.includes('LensDB × Camera Database') && !loadingPanel.footer.includes('在线同步中'), JSON.stringify({ n: loadingPanel.count, footer: loadingPanel.footer }));
  check('loading retries were bounded & happened once per kind (initial + 1 retry)', mockCounts.camera === 2 && mockCounts.lens === 2 && requestsSince(loadingMark, '/api/studio/equipment').length === 4, JSON.stringify(mockCounts));
  await page.unroute('**/api/studio/equipment*', loadingHandler);
  await page.keyboard.press('Escape');
  await closeModal();

  /* ====================================================================== */
  section('7. Equipment API offline: graceful error + free typing still saves; user gear becomes 我的常用');
  const offlineHandler = async (route) =>
    route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ ok: false, error: '模拟：器材库暂时不可用' }) });
  await page.route('**/api/studio/equipment*', offlineHandler);
  await openAddModal();
  await uploadGps();
  await expandExif();
  await page.waitForTimeout(900);
  await page.locator('#exif-camera').click();
  await page.locator('#exif-camera-listbox').waitFor({ state: 'visible', timeout: 10000 });
  await page.waitForTimeout(300);
  const offlinePanel = await readComboPanel('exif-camera-listbox');
  check('offline: EXIF value kept as 当前输入 option; error + 重试 shown, form not blocked', offlinePanel.labels.includes(EXIF_CAMERA) && offlinePanel.footer.includes('模拟：器材库暂时不可用') && offlinePanel.footer.includes('重试') && (await page.locator('.gear-combo-retry').count()) >= 1, JSON.stringify({ labels: offlinePanel.labels, footer: offlinePanel.footer }));
  await page.keyboard.press('Escape');
  await page.locator('#exif-camera').fill('我的老相机');
  await page.waitForTimeout(500);
  await page.keyboard.press('Escape');
  await page.locator('#exif-lens').fill('手动镜头 300mm');
  await page.waitForTimeout(500);
  await page.keyboard.press('Escape');
  await page.locator('#record-province').fill('浙江');
  await page.waitForTimeout(250);
  await page.keyboard.press('Escape');
  await waitCityPanel();
  await clickCity('杭州');
  await page.locator('#record-site').fill('器材测试点C');
  await chooseLocalSpecies('普通翠鸟');
  await page.locator('.record-form button[type="submit"]').click();
  await page.locator('.detail-modal').waitFor({ state: 'visible', timeout: 30000 });
  await page.waitForTimeout(500);
  content = await getContent();
  const recC = content.sightings.find((r) => r.location.site === '器材测试点C');
  if (recC) createdIds.push(recC.id);
  check('offline equipment API does not block saving: custom camera/lens persisted', Boolean(recC) && recC.exif.camera === '我的老相机' && recC.exif.lens === '手动镜头 300mm' && content.sightings.length === 2, JSON.stringify(recC?.exif));
  await page.unroute('**/api/studio/equipment*', offlineHandler);
  const cam3 = await getEquipment('camera');
  const lens3 = await getEquipment('lens');
  check('free-typed gear becomes source=user with usedCount=1 at the top', cam3.items[0]?.name === '我的老相机' && cam3.items[0]?.source === 'user' && cam3.items[0]?.usedCount === 1 && lens3.items[0]?.name === '手动镜头 300mm' && lens3.items[0]?.source === 'user' && lens3.items[0]?.usedCount === 1, JSON.stringify({ cam: cam3.items[0], lens: lens3.items[0] }));
  await openAddModal();
  await expandExif();
  await page.waitForTimeout(1000);
  camPanel = await gearSnapshot('camera');
  check('user gear appears first in 我的常用 (已用 1 次) above Canon EOS R5', camPanel.groups.find((g) => g.group === '我的常用')?.options.map((o) => `${o.label}=${o.meta}`).join(' | ') === '我的老相机=已用 1 次 | Canon EOS R5=已用 1 次', JSON.stringify(camPanel.groups.find((g) => g.group === '我的常用')));
  await page.keyboard.press('Escape');
  await closeModal();

  /* ====================================================================== */
  section('8. Mobile 390px: province & gear panels stay inside viewport, no horizontal overflow');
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
  await mobilePage.locator('#record-province').scrollIntoViewIfNeeded();
  await mobilePage.locator('#record-province').click();
  await mobilePage.locator('#record-province-listbox').waitFor({ state: 'visible', timeout: 5000 });
  await mobilePage.waitForTimeout(300);
  const mobileProv = await mobilePage.evaluate(() => {
    const panel = document.querySelector('#record-province-listbox');
    const r = panel.getBoundingClientRect();
    return { doc: document.documentElement.scrollWidth, body: document.body.scrollWidth, win: window.innerWidth, left: r.left, right: r.right, top: r.top, bottom: r.bottom, vh: window.innerHeight, n: panel.querySelectorAll('.scroll-combo-option').length };
  });
  check('390px: province dropdown fits viewport & page has no horizontal overflow', mobileProv.left >= 0 && mobileProv.right <= mobileProv.win && mobileProv.top >= 0 && mobileProv.bottom <= mobileProv.vh && mobileProv.doc <= mobileProv.win + 1 && mobileProv.body <= mobileProv.win + 1 && mobileProv.n === 34, JSON.stringify(mobileProv));
  await mobilePage.keyboard.press('Escape');
  await mobilePage.locator('#record-province').fill('浙江');
  await mobilePage.waitForTimeout(300);
  await mobilePage.keyboard.press('Escape');
  await mobilePage.locator('.geo-city-panel').waitFor({ state: 'visible', timeout: 20000 });
  await mobilePage.locator('#form-exif-title').scrollIntoViewIfNeeded();
  await mobilePage.locator('.form-section-head--button').click();
  await mobilePage.locator('#exif-camera').waitFor({ state: 'visible', timeout: 5000 });
  await mobilePage.waitForTimeout(1000);
  await mobilePage.locator('#exif-camera').scrollIntoViewIfNeeded();
  await mobilePage.locator('#exif-camera').click();
  await mobilePage.locator('#exif-camera-listbox').waitFor({ state: 'visible', timeout: 10000 });
  await mobilePage.waitForTimeout(400);
  const mobileGear = await mobilePage.evaluate(() => {
    const panel = document.querySelector('#exif-camera-listbox');
    const r = panel.getBoundingClientRect();
    return { doc: document.documentElement.scrollWidth, body: document.body.scrollWidth, win: window.innerWidth, left: r.left, right: r.right, top: r.top, bottom: r.bottom, vh: window.innerHeight, n: panel.querySelectorAll('.scroll-combo-option').length, sh: panel.scrollHeight, ch: panel.clientHeight };
  });
  check('390px: camera dropdown fits viewport, scrollable & page has no horizontal overflow', mobileGear.left >= 0 && mobileGear.right <= mobileGear.win && mobileGear.top >= 0 && mobileGear.bottom <= mobileGear.vh && mobileGear.doc <= mobileGear.win + 1 && mobileGear.body <= mobileGear.win + 1 && mobileGear.n === 120 && mobileGear.sh > mobileGear.ch, JSON.stringify(mobileGear));
  await mobilePage.screenshot({ path: join(SHOTS, 'after-mobile-gear.png') });
  check('390px: no console/page errors in mobile record modal', mobileErrors.length === 0, mobileErrors.join(' || '));
  await mobileContext.close();

  /* ====================================================================== */
  section('9. Cleanup check: deleting all uploads returns gear usage to zero');
  for (const id of [...createdIds]) await deleteRemote(id);
  await page.waitForTimeout(400);
  const camFinal = await getEquipment('camera');
  const lensFinal = await getEquipment('lens');
  content = await getContent();
  check('all test uploads deleted; equipment usedCount back to all zero (samples still not counted)', content.sightings.length === 0 && camFinal.items.every((i) => i.usedCount === 0) && lensFinal.items.every((i) => i.usedCount === 0) && camFinal.items[0]?.name === 'Nikon Z8' && camFinal.items.find((i) => i.name === 'Nikon Z8')?.usedCount === 0, JSON.stringify({ sightings: content.sightings.length, cam0: camFinal.items.slice(0, 2), z8: camFinal.items.find((i) => i.name === 'Nikon Z8')?.usedCount }));
  check('no real sync was triggered', requestsSince(0, '/api/studio/sync/run', null).length === 0);
  check('no page/console errors on desktop test pages', pageErrors.length === 0, pageErrors.join(' || '));

  const failed = results.filter((r) => !r.ok);
  console.log(`\n===== GEAR EDITOR TEST SUMMARY: ${results.length - failed.length}/${results.length} passed =====`);
  if (failed.length) {
    console.log('FAILED:');
    for (const f of failed) console.log(' - ' + f.name);
    process.exitCode = 1;
  }
} catch (err) {
  console.log(`\nTEST ABORTED: ${err?.stack || err}`);
  try {
    await page.screenshot({ path: join(here, 'gear-editor-failure.png') });
  } catch {
    // ignore
  }
  try {
    for (const id of [...createdIds]) await deleteRemote(id);
  } catch {
    // ignore cleanup failure
  }
  process.exitCode = 1;
} finally {
  await browser.close();
}
