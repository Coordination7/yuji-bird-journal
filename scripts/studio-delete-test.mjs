// Studio delete/restore E2E — isolated 4181 server + _testdata_studio_delete.
// Covers: built-in sample delete/restore, built-in species cascade delete/restore,
// custom species cascade delete (+ 409 retry), uploads cleanup, public site effect.
import { chromium } from 'playwright-core';
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const ROOT = join(here, '..');
const BASE = 'http://127.0.0.1:4181';
const DATA_DIR = join(ROOT, '_testdata_studio_delete');
const UPLOAD_DIR = join(DATA_DIR, 'uploads');
const FIXTURE = join(ROOT, 'tests', 'fixtures', 'test-kingfisher-exif.jpg');
if (!existsSync(FIXTURE)) throw new Error(`missing fixture ${FIXTURE}`);

const results = [];
function check(name, condition, detail = '') {
  results.push({ name, ok: Boolean(condition) });
  console.log(`${condition ? 'PASS' : 'FAIL'}  ${name}${condition ? '' : `  :: ${detail}`}`);
}
function section(t) {
  console.log(`\n===== ${t} =====`);
}
async function getState() {
  const r = await fetch(`${BASE}/api/studio/state`, { cache: 'no-store' });
  if (!r.ok) throw new Error(`state ${r.status}`);
  return r.json();
}
async function getContent() {
  return (await fetch(`${BASE}/api/content`, { cache: 'no-store' })).json();
}
async function putSite(site, home) {
  const res = await fetch(`${BASE}/api/studio/site`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ site, home }),
  });
  if (!res.ok) throw new Error(`PUT site → ${res.status} ${await res.text()}`);
  return res.json();
}
async function resetSite() {
  await putSite({}, { heroRecordId: null, title: '', subtitle: '' });
}
function uploadFiles() {
  try {
    return readdirSync(UPLOAD_DIR).filter((name) => !name.startsWith('.'));
  } catch {
    return [];
  }
}
async function createRemoteSighting(speciesId, note, siteName = '远程测试湿地') {
  const buf = readFileSync(FIXTURE);
  const fd = new FormData();
  fd.append(
    'data',
    JSON.stringify({
      speciesId,
      title: '',
      note,
      date: '2026-12-22T09:00',
      location: { province: '浙江', city: '杭州', site: siteName },
      exif: { camera: 'Test', focalLength: '600 mm' },
      tags: [],
    }),
  );
  fd.append('full', new Blob([buf], { type: 'image/jpeg' }), 'full.jpg');
  fd.append('thumb', new Blob([buf], { type: 'image/jpeg' }), 'thumb.jpg');
  fd.append('meta', JSON.stringify({ width: 1280, height: 854 }));
  const res = await fetch(`${BASE}/api/studio/sightings`, { method: 'POST', body: fd });
  const body = await res.json();
  if (res.status !== 201) throw new Error(`create remote → ${res.status} ${JSON.stringify(body)}`);
  return body.sighting;
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function captureDialog(page, accept = true) {
  return new Promise((resolve) => {
    page.once('dialog', async (dialog) => {
      const message = dialog.message();
      try {
        if (accept) await dialog.accept();
        else await dialog.dismiss();
      } catch {
        /* dialog may already be handled */
      }
      resolve(message);
    });
  });
}

const browser = await chromium.launch({
  executablePath: 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  headless: true,
  args: ['--no-sandbox', '--disable-gpu', '--disable-crash-reporter'],
});
const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await context.newPage();
const consoleErrors = [];
page.on('pageerror', (err) => consoleErrors.push(`[pageerror] ${err.message}`));
page.on('console', (msg) => {
  if (msg.type() !== 'error') return;
  // Deliberate 409 (mocked) / any HTTP error noise is filtered — page errors still count.
  if (msg.text().includes('Failed to load resource')) return;
  consoleErrors.push(`[console] ${msg.text()}`);
});

const publicContext = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const pub = await publicContext.newPage();
const publicErrors = [];
pub.on('pageerror', (err) => publicErrors.push(`[pageerror] ${err.message}`));
pub.on('console', (msg) => {
  if (msg.type() === 'error' && !msg.text().includes('Failed to load resource')) publicErrors.push(`[console] ${msg.text()}`);
});

async function openPublic(path, waitFor) {
  await pub.goto(`${BASE}${path}`, { waitUntil: 'networkidle', timeout: 45000 });
  if (waitFor) await pub.waitForSelector(waitFor, { timeout: 15000 }).catch(() => {});
  await pub.waitForTimeout(900);
}
async function waitSaved(p) {
  await p.waitForFunction(
    () => {
      const el = document.querySelector('.studio-save-state');
      return (
        !!el &&
        !el.classList.contains('is-dirty') &&
        !el.classList.contains('is-saving') &&
        (el.textContent || '').includes('已保存')
      );
    },
    null,
    { timeout: 15000 },
  );
  await p.waitForTimeout(250);
}
async function waitToast(p, text, timeout = 12000) {
  await p.locator('.studio-toast', { hasText: text }).first().waitFor({ state: 'visible', timeout });
}
async function reload(p) {
  await p.reload({ waitUntil: 'networkidle' });
  await p.waitForSelector('.studio-root', { timeout: 25000 });
  await p.waitForTimeout(600);
}
async function go(p, nav, title) {
  await p.click(`[data-studio-nav="${nav}"]`);
  await p.waitForFunction(
    (t) => document.querySelector('.studio-topbar h1')?.textContent === t,
    title,
    { timeout: 5000 },
  );
  await p.waitForTimeout(400);
}
const navCount = async (nav) => (await page.locator(`[data-studio-nav="${nav}"] .studio-nav-count`).innerText()).trim();

try {
  const initial = await getState();
  check('isolated server starts empty', JSON.stringify(initial.content.site ?? {}) === '{}' && initial.content.sightings.length === 0, JSON.stringify(initial.content.site));
  check('initial uploads dir is empty', uploadFiles().length === 0, JSON.stringify(uploadFiles()));
  const sampleIds = Array.from(
    readFileSync(join(ROOT, 'src', 'data', 'sampleSightings.ts'), 'utf8').matchAll(/id: '(sighting-\d{3})'/g),
  ).map((m) => m[1]);
  check('parsed 17 sample ids', sampleIds.length === 17, String(sampleIds.length));

  /* ====================================================================== */
  section('1. Built-in sample photo: delete → auto-save → public effect → restore');

  const photoOrderWith004 = ['sighting-004', ...sampleIds.filter((id) => id !== 'sighting-004')];
  await putSite(
    {
      photoOrder: photoOrderWith004,
      heroSlides: ['sighting-017', 'sighting-004'],
      speciesCovers: { 'common-kingfisher': 'sighting-004' },
    },
    { heroRecordId: 'sighting-017', title: '', subtitle: '' },
  );

  await openPublic('/species/common-kingfisher', '.gallery-photo-card');
  check('public before: common-kingfisher shows 2 photos', (await pub.locator('.gallery-photo-card').count()) === 2, String(await pub.locator('.gallery-photo-card').count()));
  await openPublic('/species/common-kingfisher?photo=sighting-004', '.detail-modal');
  check('public before: deep link photo=sighting-004 opens detail', (await pub.locator('.detail-modal').count()) === 1);

  await page.goto(`${BASE}/studio#photos`, { waitUntil: 'networkidle', timeout: 45000 });
  await page.waitForSelector('.studio-page--photos', { timeout: 20000 });
  await page.waitForTimeout(700);
  const row004 = page.locator('.photo-list-card:not(.photo-hidden-card) .photo-row[data-photo-id="sighting-004"]');
  check('studio photos: 17 visible rows', (await page.locator('.photo-list-card:not(.photo-hidden-card) .photo-row').count()) === 17);
  const row004Text = await row004.innerText();
  check('row 004 reflects hero slide #2 + custom cover', row004Text.includes('轮播 #2') && row004Text.includes('自定义封面'), row004Text.slice(0, 220));
  check('photo row has a visible 删除 button (not 隐藏)', (await row004.getByRole('button', { name: '删除', exact: true }).count()) === 1 && (await row004.getByRole('button', { name: '隐藏', exact: true }).count()) === 0);
  check('toolbar toggle says 显示已删除的示例（0）', (await page.locator('.photo-toolbar .st-check').innerText()).includes('显示已删除的示例（0）'));

  // Confirm first (dismiss) → nothing changes.
  let dlg = captureDialog(page, false);
  await row004.getByRole('button', { name: '删除', exact: true }).click();
  let msg = await dlg;
  check('sample delete confirm explains delete + restore + sync', msg.includes('删除示例照片 No.004「普通翠鸟」') && msg.includes('已删除的示例') && msg.includes('一键同步到网页') && msg.includes('公开图集、首页、计数'), msg);
  await page.waitForTimeout(450);
  let st = await getState();
  check('dismissed confirm changes nothing', JSON.stringify(st.content.site.hiddenSampleIds ?? []) === '[]' && (await row004.count()) === 1);

  // Accept → auto-save.
  dlg = captureDialog(page, true);
  await row004.getByRole('button', { name: '删除', exact: true }).click();
  msg = await dlg;
  check('confirm accepted; message captured again', msg.includes('删除示例照片 No.004'));
  await waitToast(page, '已删除并保存到本地');
  await waitSaved(page);
  await page.waitForTimeout(350);
  check('auto-save clears dirty state (no 保存更改 needed)', (await page.locator('.studio-save-state.is-dirty').count()) === 0 && (await page.locator('.studio-save-state').innerText()).includes('所有更改已保存'));
  check('deleted sample disappears from visible list', (await page.locator('.photo-list-card:not(.photo-hidden-card) .photo-row[data-photo-id="sighting-004"]').count()) === 0);
  check('counts update: 16 visible / 1 deleted', (await page.locator('.photo-count').innerText()).includes('共 16 张可见照片') && (await page.locator('.photo-count').innerText()).includes('已删除 1 张'));
  check('toggle label becomes 显示已删除的示例（1）', (await page.locator('.photo-toolbar .st-check').innerText()).includes('显示已删除的示例（1）'));
  check('photos nav count becomes 16', (await navCount('photos')) === '16', await navCount('photos'));
  st = await getState();
  let cs = st.content.site;
  check('API: hiddenSampleIds includes sighting-004', Array.isArray(cs.hiddenSampleIds) && cs.hiddenSampleIds.includes('sighting-004'), JSON.stringify(cs.hiddenSampleIds));
  const expectedOrderAfter004 = sampleIds.filter((id) => id !== 'sighting-004');
  check('API: photoOrder reference removed, order preserved', JSON.stringify(cs.photoOrder) === JSON.stringify(expectedOrderAfter004), JSON.stringify(cs.photoOrder?.slice(0, 3)));
  check('API: heroSlides ref removed', JSON.stringify(cs.heroSlides) === JSON.stringify(['sighting-017']), JSON.stringify(cs.heroSlides));
  check('API: speciesCovers common-kingfisher removed', !('common-kingfisher' in (cs.speciesCovers ?? {})), JSON.stringify(cs.speciesCovers));
  check('API: home.heroRecordId kept on sighting-017', st.content.settings.home.heroRecordId === 'sighting-017');
  check('API: hiddenSpeciesIds untouched', JSON.stringify(cs.hiddenSpeciesIds ?? []) === '[]');

  await openPublic('/species/common-kingfisher', '.gallery-photo-card');
  check('public after: common-kingfisher now shows 1 photo', (await pub.locator('.gallery-photo-card').count()) === 1, String(await pub.locator('.gallery-photo-card').count()));
  check('public after: remaining photo is No. 017', (await pub.locator('.gallery-photo-card').innerText()).includes('No. 017'));
  await openPublic('/species/common-kingfisher?photo=sighting-004');
  check('public after: deleted photo deep link shows no detail modal', (await pub.locator('.detail-modal').count()) === 0 && (await pub.locator('.gallery-photo-card').count()) === 1, `modal=${await pub.locator('.detail-modal').count()}`);
  await openPublic('/atlas', '.species-card');
  const kfCard = pub.locator('a.species-card[href="/species/common-kingfisher"]');
  check('public after: atlas card counts 1 photo', (await kfCard.getAttribute('aria-label'))?.includes('已记录 1 张照片'), await kfCard.getAttribute('aria-label'));

  // Show deleted + restore.
  await go(page, 'photos', '照片');
  await page.locator('.photo-toolbar .st-check input').check();
  await page.waitForTimeout(450);
  const hiddenCard = page.locator('.photo-hidden-card');
  check('deleted section appears with 1 row', (await hiddenCard.count()) === 1 && (await hiddenCard.locator('.photo-row[data-photo-id="sighting-004"]').count()) === 1);
  const hiddenRowText = await hiddenCard.innerText();
  check('deleted section heading/badge say 已删除', hiddenRowText.includes('已删除的示例') && hiddenRowText.includes('已删除') && hiddenRowText.includes('恢复'));
  await hiddenCard.locator('.photo-row[data-photo-id="sighting-004"]').getByRole('button', { name: '恢复', exact: true }).click();
  await waitToast(page, '已恢复并保存到本地');
  await waitSaved(page);
  await page.waitForTimeout(350);
  check('restore brings row back to visible list', (await page.locator('.photo-list-card:not(.photo-hidden-card) .photo-row[data-photo-id="sighting-004"]').count()) === 1 && (await page.locator('.photo-hidden-card').count()) === 0);
  check('restore toast says it does not re-enter the carousel', (await page.locator('.studio-toast', { hasText: '已恢复并保存到本地' }).first().innerText()).includes('不会自动回到首页轮播'));
  st = await getState();
  cs = st.content.site;
  check('API: restore removed hiddenSampleIds', JSON.stringify(cs.hiddenSampleIds) === '[]', JSON.stringify(cs.hiddenSampleIds));
  check('API: restore did not re-add hero slide / cover', JSON.stringify(cs.heroSlides) === JSON.stringify(['sighting-017']) && !('common-kingfisher' in cs.speciesCovers));
  await openPublic('/species/common-kingfisher', '.gallery-photo-card');
  check('public restore: common-kingfisher back to 2 photos', (await pub.locator('.gallery-photo-card').count()) === 2, String(await pub.locator('.gallery-photo-card').count()));
  await openPublic('/species/common-kingfisher?photo=sighting-004', '.detail-modal');
  check('public restore: deep link works again', (await pub.locator('.detail-modal').count()) === 1);
  await resetSite();
  await reload(page);

  /* ====================================================================== */
  section('2. Built-in species (long-tailed-tit): cascade delete → public NotFound → restore');

  await putSite(
    {
      speciesOrder: ['long-tailed-tit', 'common-kingfisher', 'little-egret'],
      photoOrder: ['sighting-014', 'sighting-017', 'sighting-004'],
      heroSlides: ['sighting-014'],
      recentSpecies: ['long-tailed-tit', 'common-kingfisher'],
      speciesCovers: { 'long-tailed-tit': 'sighting-014', 'common-kingfisher': 'sighting-004' },
      speciesOverrides: { 'long-tailed-tit': { description: '自测覆盖：将被删除的内置词条。' } },
    },
    { heroRecordId: 'sighting-014', title: '', subtitle: '' },
  );
  await openPublic('/atlas', '.species-card');
  check('public before: atlas has 35 species', (await pub.locator('.species-card').count()) === 35, String(await pub.locator('.species-card').count()));
  check('public before: long-tailed-tit card collected 1 photo', (await pub.locator('a.species-card[href="/species/long-tailed-tit"]').getAttribute('aria-label'))?.includes('已记录 1 张照片'));
  await openPublic('/species/long-tailed-tit', '.gallery-photo-card');
  check('public before: long-tailed-tit page has 1 photo', (await pub.locator('.gallery-photo-card').count()) === 1 && (await pub.locator('.species-profile-name').innerText()).includes('银喉长尾山雀'));
  await openPublic('/', '.hero-photo img');
  check('public before: home hero is the long-tailed-tit photo', (await pub.locator('.hero-caption-species').innerText()).includes('银喉长尾山雀'));

  // The site config was changed via the API above: reload so the Studio picks it up.
  await reload(page);
  await go(page, 'species', '物种词条');
  await page.waitForSelector('.species-list-item', { timeout: 20000 });
  await page.waitForTimeout(600);
  check('studio before: 35 visible species + no deleted toggle', (await page.locator('.species-list-item').count()) === 35 && (await page.locator('.species-deleted-toggle').count()) === 0);
  await page.fill('.species-search input', '银喉长尾山雀');
  await page.waitForTimeout(400);
  await page.locator('.species-list-item[data-species-id="long-tailed-tit"]').click();
  await page.waitForTimeout(450);
  let editorText = await page.locator('.species-editor').innerText();
  check('editor shows long-tailed-tit with modified badge + 1 photo', editorText.includes('银喉长尾山雀') && editorText.includes('已修改') && editorText.includes('已收录 1 张'), editorText.slice(0, 260));
  check('editor has a visible 删除词条 button', (await page.locator('.species-delete-btn').count()) === 1 && (await page.locator('.species-delete-btn').innerText()).includes('删除词条'));

  // Dismiss the confirm: nothing should change.
  dlg = captureDialog(page, false);
  await page.locator('.species-delete-btn').click();
  msg = await dlg;
  await page.waitForTimeout(450);
  st = await getState();
  check('species delete confirm explains photos + refs + recovery', msg.includes('确认删除内置词条「银喉长尾山雀」') && msg.includes('该鸟种名下有 1 张照片') && msg.includes('内置示例 1 张') && msg.includes('轮播、封面、照片顺序、最近收录、图鉴排序') && msg.includes('内置词条可恢复') && msg.includes('照片不会随词条自动恢复') && msg.includes('一键同步到网页'), msg);
  check('dismissed species confirm changes nothing', JSON.stringify(st.content.site.hiddenSpeciesIds ?? []) === '[]' && Boolean(st.content.site.speciesOverrides?.['long-tailed-tit']) && (await page.locator('.species-delete-btn').count()) === 1);

  // Accept: cascade delete + auto-save.
  dlg = captureDialog(page, true);
  await page.locator('.species-delete-btn').click();
  msg = await dlg;
  check('species confirm accepted', msg.includes('确认删除内置词条「银喉长尾山雀」'));
  await waitToast(page, '已删除并保存到本地');
  await waitSaved(page);
  await page.waitForTimeout(600);
  st = await getState();
  cs = st.content.site;
  check('API: hiddenSpeciesIds includes long-tailed-tit', JSON.stringify(cs.hiddenSpeciesIds) === JSON.stringify(['long-tailed-tit']), JSON.stringify(cs.hiddenSpeciesIds));
  check('API: hiddenSampleIds includes sighting-014', JSON.stringify(cs.hiddenSampleIds) === JSON.stringify(['sighting-014']), JSON.stringify(cs.hiddenSampleIds));
  check('API: speciesOrder reference removed', JSON.stringify(cs.speciesOrder) === JSON.stringify(['common-kingfisher', 'little-egret']), JSON.stringify(cs.speciesOrder));
  check('API: photoOrder reference removed', JSON.stringify(cs.photoOrder) === JSON.stringify(['sighting-017', 'sighting-004']), JSON.stringify(cs.photoOrder));
  check('API: heroSlides cleared + home.heroRecordId null', JSON.stringify(cs.heroSlides) === '[]' && st.content.settings.home.heroRecordId === null, `${JSON.stringify(cs.heroSlides)} / ${st.content.settings.home.heroRecordId}`);
  check('API: recentSpecies reference removed', JSON.stringify(cs.recentSpecies) === JSON.stringify(['common-kingfisher']), JSON.stringify(cs.recentSpecies));
  check('API: speciesCovers keeps other species, drops target', JSON.stringify(cs.speciesCovers) === JSON.stringify({ 'common-kingfisher': 'sighting-004' }), JSON.stringify(cs.speciesCovers));
  check('API: speciesOverrides target removed', cs.speciesOverrides && !('long-tailed-tit' in cs.speciesOverrides), JSON.stringify(cs.speciesOverrides));
  check('API: saved dirty state cleared', (await page.locator('.studio-save-state.is-dirty').count()) === 0 && (await page.locator('.studio-save-state').innerText()).includes('所有更改已保存'));
  editorText = await page.locator('.species-editor').innerText();
  check('editor switches to the first remaining visible species', editorText.includes('普通翠鸟') && !editorText.includes('银喉长尾山雀'), editorText.slice(0, 120));
  check('species search cleared after deletion', (await page.inputValue('.species-search input')) === '');
  check('visible list drops the deleted species (34 items)', (await page.locator('.species-list-item').count()) === 34 && (await page.locator('.species-list-item[data-species-id="long-tailed-tit"]').count()) === 0);
  check('deleted toggle appears: 显示已删除词条（1）', (await page.locator('.species-deleted-toggle').innerText()).includes('显示已删除词条（1）'));
  check('nav counts reflect visible species/photos (34 / 16)', (await navCount('species')) === '34' && (await navCount('photos')) === '16', `${await navCount('species')} / ${await navCount('photos')}`);

  // Overview counts.
  await go(page, 'overview', '概览');
  await page.waitForTimeout(500);
  const ovText = await page.locator('.studio-page--overview').innerText();
  check('overview: visible species 34 + deleted hint 1', /物种词条\s*34/.test(ovText.replace(/\n/g, ' ')) && ovText.includes('已删除 1'), ovText.slice(0, 260));
  check('overview facts: 已删除词条 1 个 + 已删除示例', ovText.includes('已删除词条') && /已删除词条\s*1\s*个/.test(ovText.replace(/\n/g, ' ')) && ovText.includes('已删除 1'), ovText.slice(-360));

  // Media order must hide the deleted species.
  await go(page, 'order', '图片与顺序');
  await page.click('#order-tab-species');
  await page.waitForTimeout(500);
  check('order/species excludes deleted species (34 rows)', (await page.locator('.order-row--species').count()) === 34 && !(await page.locator('.order-panel').innerText()).includes('银喉长尾山雀'));
  await page.click('#order-tab-covers');
  await page.waitForTimeout(500);
  check('order/covers excludes deleted species (14 collected rows)', (await page.locator('.order-row--cover').count()) === 14 && !(await page.locator('.order-panel').innerText()).includes('银喉长尾山雀'), String(await page.locator('.order-row--cover').count()));

  // RecordModal must not offer the hidden species.
  await go(page, 'photos', '照片');
  await page.locator('.studio-page-intro-actions .st-btn--accent').click();
  await page.waitForSelector('.record-modal', { timeout: 8000 });
  await page.waitForTimeout(500);
  await page.fill('#record-species', '银喉长尾山雀');
  await page.waitForTimeout(500);
  check('RecordModal allSpecies excludes the hidden species', (await page.locator('.species-option').count()) === 0 && (await page.locator('.species-option-empty').innerText()).includes('还没有找到'), await page.locator('.species-options').innerText().catch(() => 'no options'));
  await page.click('.record-close');
  await page.waitForSelector('.record-modal', { state: 'detached', timeout: 8000 });

  // Public site after deletion.
  await openPublic('/atlas', '.species-card');
  const atlasAfter = await pub.locator('.atlas-summary-num').innerText();
  const atlasAfterCities = await pub.locator('.atlas-summary-cities').innerText();
  check('public after: atlas total -1 (34 species) & recorded count 14 (no progress /35)', (await pub.locator('.species-card').count()) === 34 && atlasAfter.replace(/\s+/g, ' ').includes('14 已记录物种') && atlasAfterCities.includes('走过 13 座城市'), `${await pub.locator('.species-card').count()} :: ${atlasAfter.replace(/\s+/g, ' ')} :: ${atlasAfterCities}`);
  check('public after: long-tailed-tit card gone from atlas', (await pub.locator('a.species-card[href="/species/long-tailed-tit"]').count()) === 0);
  check('public after: first atlas card is common-kingfisher (order preserved)', (await pub.locator('.species-card').first().getAttribute('href')) === '/species/common-kingfisher');
  await openPublic('/species/long-tailed-tit', '.not-found-page');
  check('public after: species page returns NotFound (plain 404 copy, old 飞羽 slogan gone)', (await pub.locator('.not-found-page').count()) === 1 && (await pub.locator('.not-found-page').innerText()).includes('页面未找到') && !(await pub.locator('.not-found-page').innerText()).includes('飞羽的踪迹'));
  await openPublic('/species/long-tailed-tit?photo=sighting-014', '.not-found-page');
  check('public after: deep link returns NotFound too', (await pub.locator('.not-found-page').count()) === 1 && (await pub.locator('.detail-modal').count()) === 0);
  await openPublic('/', '.hero-photo img');
  const homeAfter = await pub.locator('body').innerText();
  check('public after: home hero falls back to 普通翠鸟 & no deleted species text', (await pub.locator('.hero-caption-species').innerText()).includes('普通翠鸟') && !homeAfter.includes('银喉长尾山雀') && (await pub.locator('.hero-photo img').evaluate((img) => img.complete && img.naturalWidth > 0)), (await pub.locator('.hero-caption-species').innerText()));

  // Restore the species.
  await go(page, 'species', '物种词条');
  await page.locator('.species-deleted-toggle input').check();
  await page.waitForTimeout(400);
  const deletedRow = page.locator('.species-list-item--deleted[data-species-id="long-tailed-tit"]');
  check('deleted species appears in the 已删除词条 section', (await deletedRow.count()) === 1 && (await page.locator('.species-list-divider').innerText()).includes('已删除词条 · 1'));
  await deletedRow.click();
  await page.waitForTimeout(450);
  const deletedPanel = await page.locator('.species-editor').innerText();
  check('deleted editor shows 已删除 hint + 恢复词条 button', (await page.locator('.species-deleted-panel').count()) === 1 && deletedPanel.includes('已删除') && deletedPanel.includes('词条「银喉长尾山雀」已从站点删除') && deletedPanel.includes('1 张示例照片') && (await page.getByRole('button', { name: '恢复词条', exact: true }).count()) === 1, deletedPanel.slice(0, 420));
  check('deleted editor has no 删除词条 button & offers 去恢复照片', (await page.locator('.species-delete-btn').count()) === 0 && (await page.getByRole('button', { name: '去恢复照片', exact: true }).count()) === 1);
  await page.getByRole('button', { name: '恢复词条', exact: true }).click();
  await waitToast(page, '已恢复为暂无照片并保存到本地');
  await waitSaved(page);
  await page.waitForTimeout(600);
  st = await getState();
  cs = st.content.site;
  check('restore: hiddenSpeciesIds cleared', JSON.stringify(cs.hiddenSpeciesIds) === '[]', JSON.stringify(cs.hiddenSpeciesIds));
  check('restore: hidden samples stay deleted (photos not auto-restored)', JSON.stringify(cs.hiddenSampleIds) === JSON.stringify(['sighting-014']));
  check('restore: speciesOverrides target stays removed', cs.speciesOverrides && !('long-tailed-tit' in cs.speciesOverrides));
  check('restore: speciesOrder appends the restored id', JSON.stringify(cs.speciesOrder) === JSON.stringify(['common-kingfisher', 'little-egret', 'long-tailed-tit']), JSON.stringify(cs.speciesOrder));
  check('restore: photo/hero/covers/recent refs stay cleaned', JSON.stringify(cs.photoOrder) === JSON.stringify(['sighting-017', 'sighting-004']) && JSON.stringify(cs.heroSlides) === '[]' && JSON.stringify(cs.speciesCovers) === JSON.stringify({ 'common-kingfisher': 'sighting-004' }) && JSON.stringify(cs.recentSpecies) === JSON.stringify(['common-kingfisher']));
  editorText = await page.locator('.species-editor').innerText();
  const restoredBadges = await page.locator('.species-editor-badges').innerText();
  check('restored editor shows normal entry as 暂无照片', (await page.locator('.species-deleted-panel').count()) === 0 && editorText.includes('银喉长尾山雀') && restoredBadges.includes('暂无照片') && !restoredBadges.includes('已删除'), restoredBadges.replace(/\n/g, ' | '));
  check('restored species is back in the visible list (35)', (await page.locator('.species-list-item:not(.species-list-item--deleted)').count()) === 35);

  await openPublic('/atlas', '.species-card');
  check('public restore: atlas back to 35 species', (await pub.locator('.species-card').count()) === 35);
  check('public restore: long-tailed-tit card is back as 未记录', (await pub.locator('a.species-card[href="/species/long-tailed-tit"]').getAttribute('aria-label'))?.includes('未记录鸟种 银喉长尾山雀'));
  await openPublic('/species/long-tailed-tit');
  check('public restore: species page loads again, 0 photos', (await pub.locator('.not-found-page').count()) === 0 && (await pub.locator('.species-profile-name').innerText()).includes('银喉长尾山雀') && (await pub.locator('.gallery-photo-card').count()) === 0, `${await pub.locator('.not-found-page').count()} / ${await pub.locator('.gallery-photo-card').count()}`);

  // Restore the species' sample photo separately.
  await go(page, 'photos', '照片');
  await page.waitForTimeout(500);
  await page.locator('.photo-toolbar .st-check input').check();
  await page.waitForTimeout(500);
  const hidden014 = page.locator('.photo-hidden-card .photo-row[data-photo-id="sighting-014"]');
  check('species photo is listed under 已删除的示例', (await hidden014.count()) === 1 && (await hidden014.innerText()).includes('已删除'));
  await hidden014.getByRole('button', { name: '恢复', exact: true }).click();
  await waitToast(page, '已恢复并保存到本地');
  await waitSaved(page);
  await page.waitForTimeout(400);
  st = await getState();
  check('API: sighting-014 restored from hiddenSampleIds', JSON.stringify(st.content.site.hiddenSampleIds) === '[]');
  await openPublic('/species/long-tailed-tit', '.gallery-photo-card');
  check('public: long-tailed-tit photo restored (1 card)', (await pub.locator('.gallery-photo-card').count()) === 1);
  await resetSite();
  await reload(page);

  /* ====================================================================== */
  section('3. Custom species with remote photo: 409 retry → cascade delete → uploads removed');

  const customId = 'custom-delete-test';
  const newSpecies = {
    id: customId,
    name: '自动化删除测试鸟',
    englishName: 'Delete Test Bird',
    latinName: 'Avis testus',
    order: '—',
    family: '—',
    residency: '留鸟',
    iucn: 'LC',
    length: '10 cm',
    habitat: '测试湿地',
    description: '用于验证删除词条的临时鸟种。',
  };
  const fixture = readFileSync(FIXTURE);
  const fd = new FormData();
  fd.append(
    'data',
    JSON.stringify({
      speciesId: customId,
      newSpecies,
      title: '',
      note: '删除测试备注',
      date: '2026-12-21T08:00',
      location: { province: '浙江', city: '杭州', site: '测试湿地' },
      exif: { camera: 'Test', focalLength: '600 mm' },
      tags: [],
    }),
  );
  fd.append('full', new Blob([fixture], { type: 'image/jpeg' }), 'full.jpg');
  fd.append('thumb', new Blob([fixture], { type: 'image/jpeg' }), 'thumb.jpg');
  fd.append('meta', JSON.stringify({ width: 1280, height: 854 }));
  const createRes = await fetch(`${BASE}/api/studio/sightings`, { method: 'POST', body: fd });
  const createBody = await createRes.json();
  const rec = createBody.sighting;
  check('custom species + remote photo created via API', createRes.status === 201 && rec?.speciesId === customId && rec?.catalogNo === '018', `${createRes.status} ${JSON.stringify(createBody).slice(0, 160)}`);
  check('uploads dir now holds 2 files (full + thumb)', uploadFiles().length === 2, JSON.stringify(uploadFiles()));

  const r409 = await fetch(`${BASE}/api/studio/species/${customId}`, { method: 'DELETE' });
  const r409Body = await r409.json();
  check('backend rejects species delete while photos remain (409)', r409.status === 409 && String(r409Body.error).includes('仍有照片记录'), `${r409.status} ${JSON.stringify(r409Body)}`);

  await putSite(
    {
      speciesOrder: [customId, 'common-kingfisher'],
      photoOrder: [rec.id, 'sighting-017'],
      heroSlides: [rec.id],
      recentSpecies: [customId, 'common-kingfisher'],
      speciesCovers: { [customId]: rec.id, 'common-kingfisher': 'sighting-004' },
      speciesOverrides: { [customId]: { description: '临时覆盖简介' } },
    },
    { heroRecordId: rec.id, title: '', subtitle: '' },
  );

  await openPublic('/atlas', '.species-card');
  check('public before: custom species makes 36 atlas cards', (await pub.locator('.species-card').count()) === 36 && (await pub.locator(`a.species-card[href="/species/${customId}"]`).count()) === 1);
  await openPublic(`/species/${customId}`, '.gallery-photo-card');
  check('public before: custom species page renders 1 photo', (await pub.locator('.gallery-photo-card').count()) === 1 && (await pub.locator('.species-profile-name').innerText()).includes('自动化删除测试鸟'));
  await openPublic('/', '.hero-photo img');
  check('public before: home hero is the custom species photo', (await pub.locator('.hero-caption-species').innerText()).includes('自动化删除测试鸟'));

  // Pick up the custom species + site refs created through the API.
  await reload(page);
  await go(page, 'species', '物种词条');
  await page.waitForSelector('.species-list-item', { timeout: 20000 });
  await page.waitForTimeout(600);
  await page.fill('.species-search input', '自动化删除测试鸟');
  await page.waitForTimeout(450);
  await page.locator(`.species-list-item[data-species-id="${customId}"]`).click();
  await page.waitForTimeout(500);
  editorText = await page.locator('.species-editor').innerText();
  check('custom editor shows 自定义物种 + 1 photo + 已修改', editorText.includes('自动化删除测试鸟') && editorText.includes('自定义物种') && editorText.includes('已收录 1 张') && editorText.includes('已修改'), editorText.slice(0, 280));

  let speciesDeleteRequests = 0;
  let sightingDeleteRequests = 0;
  let syncRunRequests = 0;
  page.on('request', (req) => {
    if (req.method() === 'DELETE' && req.url().includes('/api/studio/species/')) speciesDeleteRequests += 1;
    if (req.method() === 'DELETE' && req.url().includes('/api/studio/sightings/')) sightingDeleteRequests += 1;
    if (req.method() === 'POST' && req.url().includes('/api/studio/sync/run')) syncRunRequests += 1;
  });
  // Force the first species DELETE to return 409 (photos are removed first, so mock the backend rejection).
  await page.route(
    `**/api/studio/species/${customId}`,
    (route) =>
      route.fulfill({
        status: 409,
        contentType: 'application/json',
        body: JSON.stringify({ error: '该鸟种名下仍有照片记录，请先删除相关照片，再删除词条' }),
      }),
    { times: 1 },
  );

  dlg = captureDialog(page, true);
  await page.locator('.species-delete-btn').click();
  msg = await dlg;
  check('custom delete confirm says permanent + counts remote photo', msg.includes('确认永久删除自定义词条「自动化删除测试鸟」') && msg.includes('该鸟种名下有 1 张照片') && msg.includes('远端上传 1 张（彻底删除，无法恢复）') && msg.includes('自定义词条删除后不可恢复'), msg);
  await waitToast(page, '删除自定义词条失败');
  await page.waitForTimeout(1100);
  st = await getState();
  check('409 handled: error toast includes backend message', (await page.locator('.studio-toast', { hasText: '删除自定义词条失败' }).first().innerText()).includes('仍有照片记录'));
  check('409 handled: remote photo already deleted, custom species still exists', st.content.sightings.length === 0 && st.content.species.length === 1 && st.content.species[0].id === customId);
  check('409 handled: state refreshed (uploads removed, draft clean)', uploadFiles().length === 0 && (await page.locator('.studio-save-state.is-dirty').count()) === 0);
  check('409 handled: custom editor still selected & now 暂无照片', (await page.locator('.species-editor').innerText()).includes('自动化删除测试鸟') && (await page.locator('.species-editor').innerText()).includes('暂无照片'));
  check('409: DELETE sighting called once, species called once', sightingDeleteRequests === 1 && speciesDeleteRequests === 1);

  // Retry: no photos left → real DELETE species → cleanup + save.
  dlg = captureDialog(page, true);
  await page.locator('.species-delete-btn').click();
  await dlg;
  await waitToast(page, '已永久删除并保存到本地');
  await waitSaved(page);
  await page.waitForTimeout(700);
  st = await getState();
  cs = st.content.site;
  check('custom delete: sighting gone from content', st.content.sightings.length === 0);
  check('custom delete: custom species gone from content', st.content.species.length === 0 && (await getContent()).species.length === 0);
  check('custom delete: uploads files removed', uploadFiles().length === 0, JSON.stringify(uploadFiles()));
  check('custom delete: hiddenSpeciesIds does NOT include the custom id', JSON.stringify(cs.hiddenSpeciesIds ?? []) === '[]', JSON.stringify(cs.hiddenSpeciesIds));
  check('custom delete: speciesOrder cleaned', JSON.stringify(cs.speciesOrder) === JSON.stringify(['common-kingfisher']), JSON.stringify(cs.speciesOrder));
  check('custom delete: photoOrder cleaned', JSON.stringify(cs.photoOrder) === JSON.stringify(['sighting-017']), JSON.stringify(cs.photoOrder));
  check('custom delete: heroSlides cleared + home hero null', JSON.stringify(cs.heroSlides) === '[]' && st.content.settings.home.heroRecordId === null);
  check('custom delete: recent/covers/overrides cleaned', JSON.stringify(cs.recentSpecies) === JSON.stringify(['common-kingfisher']) && JSON.stringify(cs.speciesCovers) === JSON.stringify({ 'common-kingfisher': 'sighting-004' }) && cs.speciesOverrides && !(customId in cs.speciesOverrides), JSON.stringify({ r: cs.recentSpecies, c: cs.speciesCovers, o: cs.speciesOverrides }));
  check('custom delete: DELETE endpoints called (species twice incl. 409, sighting once)', speciesDeleteRequests === 2 && sightingDeleteRequests === 1, `${speciesDeleteRequests} / ${sightingDeleteRequests}`);
  editorText = await page.locator('.species-editor').innerText();
  check('custom delete: editor moves to a remaining visible species, custom gone from list', editorText.includes('普通翠鸟') && (await page.locator(`.species-list-item[data-species-id="${customId}"]`).count()) === 0);
  check('custom delete: no deleted-species toggle (custom is not recoverable)', (await page.locator('.species-deleted-toggle').count()) === 0);
  check('custom delete: saved state clean', (await page.locator('.studio-save-state.is-dirty').count()) === 0);

  await openPublic('/atlas', '.species-card');
  check('public after custom delete: atlas back to 35 & no custom card', (await pub.locator('.species-card').count()) === 35 && (await pub.locator(`a.species-card[href="/species/${customId}"]`).count()) === 0);
  await openPublic(`/species/${customId}`, '.not-found-page');
  check('public after custom delete: custom species page is NotFound', (await pub.locator('.not-found-page').count()) === 1);
  await openPublic('/', '.hero-photo img');
  check('public after custom delete: home hero falls back (普通翠鸟) & custom copy gone', (await pub.locator('.hero-caption-species').innerText()).includes('普通翠鸟') && !(await pub.locator('body').innerText()).includes('自动化删除测试鸟'));

  /* ====================================================================== */
  section('3b. Remote uploaded photo: delete via PhotosPage → auto-save + content/uploads/refs clean');

  const remote2 = await createRemoteSighting('little-egret', '第二张远端照片：将直接从照片页删除。');
  check('remote sighting created for an existing species', remote2?.speciesId === 'little-egret' && remote2?.catalogNo === '018', `${remote2?.catalogNo}`);
  check('uploads dir has 2 files again', uploadFiles().length === 2, JSON.stringify(uploadFiles()));
  await putSite(
    {
      photoOrder: [remote2.id, 'sighting-017'],
      heroSlides: [remote2.id],
      recentSpecies: ['little-egret'],
      speciesCovers: { 'little-egret': remote2.id },
    },
    { heroRecordId: remote2.id, title: '', subtitle: '' },
  );
  await reload(page);
  await go(page, 'photos', '照片');
  await page.waitForTimeout(600);
  const remote2Row = page.locator(`.photo-list-card:not(.photo-hidden-card) .photo-row[data-photo-id="${remote2.id}"]`);
  check('uploaded photo appears with 远端上传 + 首页主图 + 自定义封面', (await remote2Row.count()) === 1 && (await remote2Row.innerText()).includes('远端上传') && (await remote2Row.innerText()).includes('首页主图') && (await remote2Row.innerText()).includes('自定义封面'), (await remote2Row.innerText().catch(() => 'missing')).slice(0, 200));

  dlg = captureDialog(page, true);
  await remote2Row.getByRole('button', { name: '删除', exact: true }).click();
  msg = await dlg;
  check('remote photo confirm says permanent + auto-clean + sync', msg.includes('删除上传照片 No.018「白鹭」') && msg.includes('永久移除') && msg.includes('无法恢复') && msg.includes('引用会自动清理') && msg.includes('立即保存到本地') && msg.includes('一键同步到网页'), msg);
  await waitToast(page, '照片 No.018 已删除并保存到本地');
  await waitSaved(page);
  await page.waitForTimeout(600);
  st = await getState();
  cs = st.content.site;
  check('remote delete: content.sightings empty & uploads files removed', st.content.sightings.length === 0 && uploadFiles().length === 0, `${st.content.sightings.length} / ${uploadFiles().length}`);
  check('remote delete: photoOrder/heroSlides/covers cleaned and saved', JSON.stringify(cs.photoOrder) === JSON.stringify(['sighting-017']) && JSON.stringify(cs.heroSlides) === '[]' && JSON.stringify(cs.speciesCovers) === '{}' && st.content.settings.home.heroRecordId === null, JSON.stringify({ p: cs.photoOrder, h: cs.heroSlides, c: cs.speciesCovers, hero: st.content.settings.home.heroRecordId }));
  check('remote delete: row removed, count back to 17, saved state clean', (await page.locator(`.photo-row[data-photo-id="${remote2.id}"]`).count()) === 0 && (await page.locator('.photo-count').innerText()).includes('共 17 张可见照片') && (await page.locator('.studio-save-state.is-dirty').count()) === 0);
  await openPublic('/species/little-egret', '.gallery-photo-card');
  check('public after remote delete: little-egret back to 1 sample photo', (await pub.locator('.gallery-photo-card').count()) === 1, String(await pub.locator('.gallery-photo-card').count()));
  await openPublic(`/species/little-egret?photo=${remote2.id}`);
  check('public after remote delete: its deep link opens no detail', (await pub.locator('.detail-modal').count()) === 0);
  await openPublic('/', '.hero-photo img');
  check('public after remote delete: home hero falls back to 017', (await pub.locator('.hero-caption-species').innerText()).includes('普通翠鸟'));
  await resetSite();
  await reload(page);

  /* ====================================================================== */
  section('3c. Remote delete where the site/home save fails → error + retry keeps data consistent');

  const remote3 = await createRemoteSighting('little-egret', '第三张远端照片：验证保存失败后的重试。', '重试测试湿地');
  await putSite(
    { photoOrder: [remote3.id, 'sighting-017'], heroSlides: [remote3.id] },
    { heroRecordId: remote3.id, title: '', subtitle: '' },
  );
  await reload(page);
  await go(page, 'photos', '照片');
  await page.waitForTimeout(600);
  const remote3Row = page.locator(`.photo-list-card:not(.photo-hidden-card) .photo-row[data-photo-id="${remote3.id}"]`);
  check('save-failure setup: remote row is visible', (await remote3Row.count()) === 1);
  await page.route(
    '**/api/studio/site',
    (route) =>
      route.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({ error: '模拟：site 保存失败' }),
      }),
    { times: 1 },
  );
  dlg = captureDialog(page, true);
  await remote3Row.getByRole('button', { name: '删除', exact: true }).click();
  msg = await dlg;
  check('save-failure delete confirm accepted', msg.includes('删除上传照片 No.018「白鹭」'));
  await waitToast(page, '保存失败：模拟：site 保存失败');
  await waitToast(page, '照片文件已删除，但本地站点配置保存失败');
  await page.waitForTimeout(900);
  st = await getState();
  check('save failure: photo + uploads already gone from server content', st.content.sightings.length === 0 && uploadFiles().length === 0);
  check('save failure: cleaned draft remains dirty (topbar shows 未保存)', (await page.locator('.studio-save-state.is-dirty').count()) === 1 && (await page.locator('.photo-row[data-photo-id="' + remote3.id + '"]').count()) === 0);
  check('save failure: server site still holds old refs until retry', (st.content.site.photoOrder ?? []).includes(remote3.id), JSON.stringify(st.content.site.photoOrder));
  // Retry with the topbar save.
  await page.click('.studio-topbar-save');
  await waitSaved(page);
  await page.waitForTimeout(500);
  st = await getState();
  cs = st.content.site;
  check('retry save succeeds: refs cleaned + dirty cleared', JSON.stringify(cs.photoOrder) === JSON.stringify(['sighting-017']) && JSON.stringify(cs.heroSlides) === '[]' && st.content.settings.home.heroRecordId === null && (await page.locator('.studio-save-state.is-dirty').count()) === 0, JSON.stringify({ p: cs.photoOrder, h: cs.heroSlides, hero: st.content.settings.home.heroRecordId }));
  await resetSite();
  await reload(page);

  /* ====================================================================== */
  section('4. After-delete state: sync page healthy, no real sync triggered');
  await go(page, 'sync', '同步发布');
  await page.waitForTimeout(500);
  let syncText = await page.locator('.sync-page, .studio-page--sync').first().innerText();
  check('sync page shows no error after deletes', !syncText.includes('同步失败') && syncText.includes('尚未同步'));
  check('no sync run triggered by deletes', syncRunRequests === 0);
  await page.getByRole('button', { name: '从 GitHub 刷新状态', exact: true }).first().click();
  await waitToast(page, '已刷新工作台数据与同步状态');
  await page.waitForTimeout(500);
  syncText = await page.locator('.studio-page--sync').innerText();
  check('sync refresh still healthy after deletes', !syncText.includes('同步失败') && (await page.locator('.studio-save-state.is-dirty').count()) === 0);
  check('topbar sync button is enabled (will save first if needed)', !(await page.locator('.studio-topbar-sync').isDisabled()));

  check('no browser console/page errors on Studio page', consoleErrors.length === 0, consoleErrors.join('\n'));
  check('no browser console/page errors on public pages', publicErrors.length === 0, publicErrors.join('\n'));

  await resetSite();
  const finalContent = await getContent();
  check('finally reset: site {} & content clean', Object.keys(finalContent.site ?? {}).length === 0 && finalContent.sightings.length === 0 && finalContent.species.length === 0, JSON.stringify(finalContent.site));

  const failed = results.filter((r) => !r.ok);
  console.log(`\n===== DELETE TEST SUMMARY: ${results.length - failed.length}/${results.length} passed =====`);
  if (failed.length) console.log('FAILED:\n' + failed.map((r) => ` - ${r.name}`).join('\n'));
  await browser.close();
  process.exit(failed.length ? 1 : 0);
} catch (error) {
  console.error('\nDELETE TEST ABORTED:', error);
  try {
    await page.screenshot({ path: join(here, 'studio-delete-failure.png') });
    console.error('studio text:', (await page.locator('body').innerText()).slice(0, 1400));
  } catch {}
  try {
    await pub.screenshot({ path: join(here, 'studio-delete-failure-public.png') });
    console.error('public url:', pub.url());
  } catch {}
  await browser.close();
  process.exit(2);
}
