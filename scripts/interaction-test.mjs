// End-to-end tests for the routed atlas: read-only visitors, admin auth,
// quick photo collection, public visibility, custom hero image, species pages,
// backups, editing and deletion.
//
// Requires a server started against an EMPTY DATA_DIR, e.g.:
//   PORT=4180 DATA_DIR=./_testdata_main ADMIN_PASSWORD=... SESSION_SECRET=... node server/index.mjs
//   TEST_BASE_URL=http://127.0.0.1:4180/ TEST_ADMIN_PASSWORD=... node scripts/interaction-test.mjs
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import { mkdir, readFile, stat } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const shots = join(root, '_shots');
const downloads = join(shots, 'downloads');
await mkdir(downloads, { recursive: true });
const fixture = join(root, 'tests', 'fixtures', 'test-kingfisher-exif.jpg');
const BASE = (process.env.TEST_BASE_URL || 'http://127.0.0.1:4173/').replace(/\/?$/, '/');
const ADMIN_PASSWORD = process.env.TEST_ADMIN_PASSWORD || 'yuji-test-admin-2026';

const browser = await chromium.launch({
  executablePath: 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  headless: true,
  args: ['--no-sandbox', '--disable-gpu', '--disable-crash-reporter'],
});
const problems = [];
function watch(page, label) {
  page.on('console', (msg) => {
    if (msg.type() !== 'error') return;
    // Wrong passwords and unauthorised write tests intentionally produce 401s.
    if (/status of 401\b/.test(msg.text())) return;
    problems.push(`[${label} console.error] ${msg.text()}`);
  });
  page.on('pageerror', (err) => problems.push(`[${label} pageerror] ${err.message}`));
  page.on('requestfailed', (req) => {
    if (req.url().includes('favicon')) return;
    if (req.failure()?.errorText === 'net::ERR_ABORTED') return;
    problems.push(`[${label} requestfailed] ${req.url()} :: ${req.failure()?.errorText}`);
  });
}

const adminContext = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
const page = await adminContext.newPage();
watch(page, 'admin');
const visitorContext = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
const visitor = await visitorContext.newPage();
watch(visitor, 'visitor');

const log = (...args) => console.log('•', ...args);
const shotsDir = shots;
const shot = async (target, name) => {
  await target.waitForTimeout(380);
  await target.screenshot({ path: join(shotsDir, name) });
};
const text = async (target, selector) => (await target.locator(selector).first().innerText()).trim();
const pathOf = (target) => new URL(target.url()).pathname;
const queryOf = (target) => new URL(target.url()).searchParams;
const apiContent = (target = page) => target.evaluate(() => fetch('/api/content', { cache: 'no-store' }).then((r) => r.json()));
const deepLink = (path) => `${BASE}${path.replace(/^\//, '')}${path.includes('?') ? '&' : '?'}v=${Date.now()}`;
const waitDetailClosed = (target = page) => target.locator('.detail-modal').waitFor({ state: 'detached', timeout: 10000 });
const waitToast = (target, fragment) =>
  target.waitForFunction(
    (textFragment) => document.querySelector('.toast')?.textContent?.includes(textFragment),
    fragment,
    { timeout: 12000 },
  );
async function go(target, path) {
  await target.goto(BASE + path.replace(/^\//, ''), { waitUntil: 'networkidle', timeout: 45000 });
  await target.evaluate(() => document.fonts.ready);
  await target.waitForTimeout(450);
}
async function closeToast(target = page) {
  const btn = target.locator('.toast button');
  if (await btn.count()) await btn.click().catch(() => undefined);
}
async function loginViaUi(target = page, password = ADMIN_PASSWORD) {
  await target.locator('.footer-login-btn').click();
  await target.waitForURL(/\/admin$/);
  await target.locator('.admin-modal').waitFor({ state: 'visible' });
  await target.locator('#admin-password').fill(password);
  await target.locator('.admin-submit').click();
  await target.locator('.admin-modal').waitFor({ state: 'detached', timeout: 10000 });
  await target.locator('button.header-add').filter({ hasText: '添加照片' }).waitFor({ state: 'visible', timeout: 10000 });
}
async function uploadFixture(target = page) {
  await target.setInputFiles('#record-photo-input', fixture);
  await target.locator('.record-preview img').waitFor({ state: 'visible', timeout: 20000 });
  await target.locator('.exif-read-card.is-found').waitFor({ state: 'visible', timeout: 20000 });
}

try {
  // ---- 1. Visitor homepage: concise, custom hero, separate-page navigation --
  await go(page, '/');
  await page.waitForFunction(() => {
    const img = document.querySelector('.hero-photo img');
    return img && img.complete && img.naturalWidth > 0;
  });
  assert.equal(await page.locator('button.header-add').count(), 0, 'public header must not expose the add-photo button');
  assert.equal((await text(page, '.header-add')).replace(/\s+/g, ''), '浏览图鉴');
  assert.equal(await page.locator('.hero-admin-btn').count(), 0);
  assert.equal(await page.locator('.record-modal').count(), 0);
  assert.ok((await text(page, '.footer-backup')).includes('管理员入口'));
  assert.equal(await page.locator('.footer-backup .footer-data-btn').count(), 1, 'visitors only get the admin entry');
  assert.equal(await page.locator('#sightings, #species, #map, #notes').count(), 0, 'homepage must not stack every section');
  assert.equal(await page.locator('.quick-link').count(), 3, 'homepage links out to three separate pages');
  const homeHeight = await page.evaluate(() => document.documentElement.scrollHeight);
  assert.ok(homeHeight < 4200, `homepage should stay concise (${homeHeight}px)`);
  assert.equal((await text(page, '#hero-title')).replace(/\s+/g, ' ').trim(), '记录我见过的鸟。', '首页默认标题用新版平实文案（保留暖色红点）');
  assert.ok((await text(page, '.hero-kicker')).includes('私人观鸟图鉴'));
  assert.equal((await text(page, '.hero-stats .stat-num')).trim(), '15', 'hero stat is the recorded species count');
  assert.equal((await text(page, '.hero-stats .stat-label')).trim(), '已记录物种');
  assert.ok(((await page.locator('.hero-stat-cities').textContent()) ?? '').includes('走过 14 座城市'), 'hero stat shows the cities walked');
  assert.equal(await page.locator('.hero-stamp').count(), 1, 'warm hero stamp is restored');
  assert.equal(await page.locator('.hero-note-card').count(), 1, 'warm EXIF note card is restored');
  assert.equal(await page.locator('.hero-contours, .hero-sunwash').count(), 2, 'warm contour + sunwash layers are restored');
  assert.equal(await page.locator('.hero-title-en').count(), 0, 'old English hero subtitle stays removed');
  assert.equal(await page.locator('.marquee').count(), 1, 'marquee is on by default again');
  assert.equal(await page.locator('.quick-link-icon').count(), 3, 'warm quick-link icon tiles are restored');
  assert.equal(await page.locator('.scroll-progress').count(), 1, 'warm scroll progress line is restored');
  assert.equal((await text(page, '.collection-count strong')).trim(), '15', 'overview band shows the recorded species count');
  assert.equal((await text(page, '.collection-count span')).trim(), '已记录物种');
  assert.ok(
    ((await page.locator('.collection-cities').textContent()) ?? '').includes('走过 14 座城市'),
    'overview band shows the cities walked',
  );
  assert.ok(!(await text(page, '.collection-card')).includes('/ 35'), 'overview band no longer shows a / total progress');
  assert.ok(
    !/下一次相遇|循着羽迹|Where feathers leave|先看见|把相遇，收进/.test(await page.locator('body').innerText()),
    'old poetic slogans are removed from the homepage',
  );
  assert.equal(await page.locator('.desktop-nav a').count(), 4);
  await log('homepage is concise, read-only for visitors, with links to separate pages');

  // Navigate to the atlas via the main navigation (History API, no reload).
  await page.evaluate(() => (window.__routeMarker = 'same-document'));
  await page.locator('.desktop-nav a').filter({ hasText: '图鉴' }).click();
  await page.waitForURL(/\/atlas$/);
  await page.locator('.atlas-grid .species-card').first().waitFor({ state: 'visible' });
  assert.equal(await page.evaluate(() => window.__routeMarker), 'same-document', 'navigation should be client-side');
  await page.waitForTimeout(500);
  await page.evaluate(() => window.scrollTo(0, 0));
  await shot(page, 'atlas-public.png');
  assert.equal(await page.locator('.atlas-grid .species-card').count(), 35, 'atlas shows the full 35-species checklist');
  assert.equal(await page.locator('.atlas-grid .species-card.is-uncollected').count(), 20);
  assert.equal((await text(page, '.atlas-summary-num strong')).trim(), '15');
  assert.equal((await text(page, '.atlas-summary-num span')).trim(), '已记录物种');
  assert.ok((await text(page, '.atlas-summary-cities')).includes('走过 14 座城市'));
  assert.equal(await page.locator('.atlas-progress, [role="progressbar"]').count(), 0, 'atlas progress bar is gone');
  assert.equal(await page.locator('.atlas-result-line').count(), 0, 'atlas no longer shows the extra 显示 N 种 line');
  assert.equal((await text(page, '#atlas-title')).trim(), '飞羽图鉴.');
  assert.ok((await text(page, '.desktop-nav a.is-active')).includes('图鉴'));

  await page.locator('.atlas-status .filter-chip').filter({ hasText: '未记录' }).click();
  await page.waitForTimeout(250);
  assert.equal(await page.locator('.atlas-grid .species-card').count(), 20);
  assert.equal(await page.locator('.atlas-grid .species-card.is-uncollected').count(), 20);
  await shot(page, 'atlas-uncollected-public.png');
  await page.locator('.atlas-status .filter-chip').filter({ hasText: '全部' }).click();
  await page.locator('.atlas-search input').fill('普通翠鸟');
  await page.waitForTimeout(250);
  assert.equal(await page.locator('.atlas-grid .species-card').count(), 1);
  await page.locator('.atlas-search input').fill('');
  await page.waitForTimeout(150);
  assert.equal(
    await page.locator('.atlas-groups .filter-chip').count(),
    14,
    '目筛选：全部目 + 13 个目',
  );
  assert.equal(await page.locator('.atlas-groups').getAttribute('aria-label'), '按目筛选');
  assert.equal(
    (await text(page, '.atlas-groups .filter-chip:nth-child(2)')).replace(/\s+/g, ''),
    '雀形目14',
    '目按物种数降序排列',
  );
  await page.locator('.atlas-groups .filter-chip').filter({ hasText: '雀形目' }).click();
  await page.waitForTimeout(250);
  const passerineCount = await page.locator('.atlas-grid .species-card').count();
  assert.equal(passerineCount, 14, '雀形目筛选应为 14 种');
  assert.ok((await text(page, '.atlas-grid')).includes('雀形目'));
  assert.ok(!(await text(page, '.atlas-grid')).includes('普通翠鸟'), '目筛选应隐藏其它目（普通翠鸟 属 佛法僧目）');
  await page.locator('.atlas-groups .filter-chip').filter({ hasText: '全部目' }).click();
  await page.waitForTimeout(200);
  assert.equal(await page.locator('.atlas-grid .species-card').count(), 35, '全部目恢复完整图鉴');
  await log('atlas: 35-species checklist, status / order filters and search work');

  // ---- 2. Species page and photo overlay -----------------------------------
  await page.locator('.atlas-grid .species-card').filter({ hasText: '普通翠鸟' }).click();
  await page.waitForURL(/\/species\/common-kingfisher$/);
  await page.waitForTimeout(650);
  assert.equal((await page.locator('h1').innerText()).trim(), '普通翠鸟');
  assert.equal(await page.locator('.gallery-photo-card').count(), 2);
  assert.equal(await page.locator('.species-profile-badges .pill--group').count(), 0, '物种页不再有生态类群 pill');
  assert.ok(
    (await text(page, '.species-profile-badges')).replace(/\s+/g, ' ').includes('佛法僧目 · 翠鸟科'),
    '物种页保留 目 · 科 taxonomy pill',
  );
  const galleryHeading = (await text(page, '#species-gallery-title')).trim();
  assert.ok(galleryHeading.startsWith('普通翠鸟') && !galleryHeading.includes('照片'), 'gallery heading should be the bird name only');
  const overviewText = await text(page, '.species-gallery');
  assert.ok(!overviewText.includes('冬日清晨的收获'), 'overview should not show old poetic titles');
  assert.ok(overviewText.includes('2026.12.16') && overviewText.includes('西溪国家湿地公园') && overviewText.includes('1/2000 s'));
  assert.match(await page.title(), /普通翠鸟/);
  const breadcrumbBox = await page.locator('.breadcrumbs').boundingBox();
  assert.ok(breadcrumbBox && breadcrumbBox.y > 70, 'breadcrumb should clear the fixed header');
  await page.waitForFunction(() => {
    const img = document.querySelector('.species-profile-photo img');
    return img && img.complete && img.naturalWidth > 0;
  });
  await shot(page, 'species-public.png');

  await page.locator('.gallery-photo-media').first().click();
  await page.locator('.detail-modal').waitFor({ state: 'visible' });
  await page.waitForTimeout(500);
  assert.equal(pathOf(page), '/species/common-kingfisher');
  assert.equal(queryOf(page).get('photo'), 'sighting-017');
  const firstHeading = (await page.locator('#detail-title').innerText()).replace(/\s+/g, ' ');
  assert.ok(firstHeading.includes('2026.12.16') && firstHeading.includes('08:42') && firstHeading.includes('西溪国家湿地公园'));
  assert.ok(!firstHeading.includes('冬日清晨的收获'), 'detail heading should be date and location, not a poetic title');
  assert.equal(await page.locator('.detail-modal .detail-badges .pill--group').count(), 0, '照片详情不再有生态类群 pill');
  assert.ok(
    (await text(page, '.detail-modal .detail-badges')).replace(/\s+/g, ' ').includes('佛法僧目 · 翠鸟科'),
    '照片详情保留 目 · 科 taxonomy pill',
  );
  assert.ok((await text(page, '#detail-remarks-title')).includes('备注'));
  const firstRemark = await text(page, '#detail-note');
  assert.ok(firstRemark.includes('冬日清晨的收获。'), 'poetic text should live in the photo remark');
  assert.ok(firstRemark.includes('拍摄备注：'));
  assert.match(await page.locator('.detail-counter').innerText(), /01[\s\S]*02/);
  assert.equal(await page.locator('.detail-owner').count(), 0, 'sample photo has no admin controls for visitors');
  assert.ok((await text(page, '.detail-top-actions')).includes('示例照片'));
  await shot(page, 'photo-detail-public.png');
  // Previous / next stay inside this species (2 photos).
  await page.locator('.detail-arrows button').nth(1).click();
  await page.waitForFunction(() => document.querySelector('#detail-title')?.textContent?.includes('2026.01.18'));
  assert.match(await page.locator('.detail-counter').innerText(), /02[\s\S]*02/);
  await page.keyboard.press('Escape');
  await waitDetailClosed();
  assert.equal(pathOf(page), '/species/common-kingfisher');
  assert.equal(queryOf(page).get('photo'), null, 'closing the overlay removes ?photo');
  await log('species page + linkable photo overlay + within-species prev/next work');

  await go(page, '/species/spotted-dove');
  assert.equal((await page.locator('h1').innerText()).trim(), '珠颈斑鸠');
  assert.equal(await page.locator('.species-profile-empty').count(), 1);
  assert.equal(await page.locator('.species-gallery-empty').count(), 1);
  assert.equal(await page.locator('.species-profile-actions .btn').count(), 0, 'visitors cannot add a photo');
  assert.ok((await text(page, '.species-collected-badge.is-empty')).includes('未记录'));
  await shot(page, 'species-uncollected-public.png');
  await log('uncollected species keeps a public field-guide page with an empty slot');

  // Map + about are independent routes.
  await page.locator('.desktop-nav a').filter({ hasText: '足迹' }).click();
  await page.waitForURL(/\/map$/);
  await page.waitForTimeout(600);
  assert.ok((await page.locator('.map-marker').count()) >= 14);
  assert.equal(await page.locator('#sightings, #species, #notes').count(), 0);
  await page.locator('.city-chip').filter({ hasText: '北京' }).click();
  await page.waitForTimeout(200);
  assert.equal((await text(page, '.map-city-line h3')).trim(), '北京');
  await shot(page, 'map-public.png');
  await page.locator('.map-record').first().click();
  await page.locator('.detail-modal').waitFor({ state: 'visible' });
  await page.waitForTimeout(350);
  assert.match(pathOf(page), /^\/species\/[\w-]+$/, 'map records open their species page');
  assert.ok(queryOf(page).get('photo'), 'map record opens the photo overlay with ?photo=');
  await page.keyboard.press('Escape');
  await waitDetailClosed();
  assert.match(pathOf(page), /^\/species\/[\w-]+$/);
  await go(page, '/about');
  assert.ok((await page.locator('h1').innerText()).includes('关于羽迹'));
  assert.equal(await page.locator('#sightings, #species, #map').count(), 0);
  assert.equal(await page.locator('.notes-quote').count(), 0, '结尾引言默认关闭');
  assert.ok((await page.locator('main').innerText()).includes('羽迹记录我见过的鸟'));
  assert.ok(!/先看见|按下快门|快门只负责/.test(await page.locator('main').innerText()), 'about defaults are plain and factual');
  await shot(page, 'about-public.png');
  await log('map and about are standalone pages; map record opens the species page overlay');

  // ---- 3. Server-side gates for visitors ------------------------------------
  const unauthCreate = await visitorContext.request.post(`${BASE}api/admin/sightings`, {
    multipart: { data: '{}', meta: '{}' },
  });
  assert.equal(unauthCreate.status(), 401);
  const unauthHero = await visitorContext.request.put(`${BASE}api/admin/settings/home`, {
    data: { heroRecordId: 'sighting-017' },
  });
  assert.equal(unauthHero.status(), 401);
  const unauthExport = await visitorContext.request.get(`${BASE}api/admin/export`);
  assert.equal(unauthExport.status(), 401);
  await log('unauthenticated admin writes and exports are rejected with 401');

  // ---- 4. Admin login via the footer, wrong password then correct -----------
  await go(page, '/');
  await page.locator('.footer-login-btn').click();
  await page.waitForURL(/\/admin$/);
  await page.locator('.admin-modal').waitFor({ state: 'visible' });
  assert.ok((await text(page, '#admin-modal-title')).includes('站主入口'));
  await shot(page, 'admin-login.png');
  await page.locator('#admin-password').fill('definitely-wrong-password');
  await page.locator('.admin-submit').click();
  await page.locator('.admin-error').waitFor({ state: 'visible' });
  assert.ok((await text(page, '.admin-error')).includes('密码'));
  await page.locator('#admin-password').fill(ADMIN_PASSWORD);
  await page.locator('.admin-submit').click();
  await page.locator('.admin-modal').waitFor({ state: 'detached', timeout: 10000 });
  await page.waitForURL((url) => url.pathname === '/');
  await page.locator('button.header-add').filter({ hasText: '添加照片' }).waitFor({ state: 'visible' });
  assert.ok((await text(page, '.footer-backup')).includes('首页展示设置'));
  assert.ok((await text(page, '.footer-backup')).includes('导出网站图鉴'));
  assert.equal(await page.locator('.footer-backup .footer-data-btn').count(), 3);
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForSelector('button.header-add');
  assert.ok((await text(page, '.header-add')).includes('添加照片'), 'admin session survives a full reload');
  await log('admin login works via footer → /admin; wrong password rejected; session survives reload');

  // ---- 5. Customise the big homepage image + title -------------------------
  await page.waitForSelector('.hero-admin-btn');
  await page.locator('.hero-admin-btn').filter({ hasText: '自定义首页展示大图' }).click();
  await page.locator('.hero-settings-modal').waitFor({ state: 'visible' });
  assert.equal(await page.locator('.hero-photo-option').count(), 17, 'hero picker lists every collected photo');
  await page.locator('.hero-photo-option[aria-label*="银喉长尾山雀"]').click();
  await page.locator('#hero-settings-title-input').fill('把每一次相遇，\n收进图鉴。');
  await page.locator('#hero-settings-subtitle-input').fill('不写长手记，只收好每一张照片与它出现的地方。');
  await shot(page, 'hero-settings-admin.png');
  await page.locator('.hero-settings-footer button[type="submit"]').click();
  await page.locator('.hero-settings-modal').waitFor({ state: 'detached', timeout: 10000 });
  await page.waitForFunction(() => document.querySelector('#hero-title')?.textContent?.includes('把每一次相遇'));
  await page.waitForFunction(() => document.querySelector('.hero-caption-species')?.textContent?.includes('银喉长尾山雀'));
  let content = await apiContent(page);
  assert.equal(content.settings.home.heroRecordId, 'sighting-014');
  assert.ok(content.settings.home.title.includes('收进图鉴'));
  await closeToast();
  await shot(page, 'admin-home-custom-hero.png');
  log('admin customised the homepage hero image, title and subtitle');

  // A completely separate visitor sees the same custom hero.
  await go(visitor, '/');
  await visitor.waitForFunction(() => document.querySelector('#hero-title')?.textContent?.includes('把每一次相遇'));
  assert.ok((await text(visitor, '.hero-caption-species')).includes('银喉长尾山雀'));
  assert.ok((await text(visitor, '.hero-caption-place')).includes('黄山风景区北门步道'));
  assert.equal(await visitor.locator('.hero-admin-btn').count(), 0);
  await visitor.waitForFunction(() => {
    const img = document.querySelector('.hero-photo img');
    return img && img.complete && img.naturalWidth > 0;
  });
  await shot(visitor, 'public-home-custom-hero.png');
  await log('an independent visitor sees the custom homepage hero and copy');

  // ---- 6. Publish a photo without writing a story ---------------------------
  await go(page, '/');
  await page.locator('button.header-add').click();
  await page.locator('.record-modal').waitFor({ state: 'visible' });
  assert.equal((await text(page, '#record-modal-title')).trim(), '添加照片到图鉴');
  assert.equal(await page.locator('#record-title').count(), 0, 'photo title input is gone');
  assert.equal(await page.locator('#record-note').count(), 0, 'remark field is collapsed by default');
  assert.ok(await page.locator('.story-toggle').isVisible());
  await shot(page, 'record-modal-empty.png');
  await page.locator('.record-form button[type="submit"]').click();
  await page.waitForTimeout(250);
  assert.ok((await page.locator('.record-form .form-error').count()) >= 4, 'required photo/species/date/location validation remains');

  await uploadFixture(page);
  const exifChips = await text(page, '.exif-read-chips');
  for (const expected of ['Nikon Z 8', 'NIKKOR Z 600mm', '1/1250 s', 'f/5.6', 'ISO 640', '840 mm']) {
    assert.ok(exifChips.includes(expected), `EXIF chip should include ${expected}`);
  }
  assert.equal(await page.locator('#record-date').inputValue(), '2026-11-02');
  assert.equal(await page.locator('#record-time').inputValue(), '07:35');
  assert.ok((await page.locator('#record-lat').inputValue()).startsWith('30.26'));
  assert.ok((await page.locator('#record-lng').inputValue()).startsWith('120.06'));
  assert.equal(await page.locator('#record-altitude').inputValue(), '8');
  await page.locator('#record-species').fill('普通翠鸟');
  await page.locator('.species-option').first().click();
  await page.locator('#record-province').fill('浙江');
  await page.locator('#record-city').fill('杭州');
  await page.locator('#record-site').fill('测试湿地');
  await shot(page, 'record-modal-quick-add.png');
  await page.locator('.record-form button[type="submit"]').click();
  await page.locator('.detail-modal').waitFor({ state: 'visible', timeout: 25000 });
  await page.waitForTimeout(400);
  const firstId = queryOf(page).get('photo');
  assert.ok(firstId?.startsWith('rec-'), 'new record should open its public photo link');
  assert.equal(pathOf(page), '/species/common-kingfisher');
  const newHeading = (await page.locator('#detail-title').innerText()).replace(/\s+/g, ' ');
  assert.ok(newHeading.includes('2026.11.02') && newHeading.includes('07:35') && newHeading.includes('测试湿地'), 'detail heading should be shooting date + location');
  assert.ok(!newHeading.includes('普通翠鸟'), 'the detail heading is not the bird name or a poetic title');
  assert.ok((await text(page, '.detail-top-actions')).includes('图鉴照片'));
  assert.equal(await page.locator('.detail-note--empty').count(), 1, 'a record can exist with no remark');
  assert.ok((await text(page, '.detail-note')).includes('暂无备注'));
  await page.waitForFunction(() => {
    const img = document.querySelector('.detail-photo');
    return img && img.complete && img.naturalWidth > 0 && img.src.includes('/uploads/');
  });
  content = await apiContent(page);
  assert.equal(content.sightings.length, 1);
  const firstRecord = content.sightings[0];
  assert.equal(firstRecord.id, firstId);
  assert.equal(firstRecord.catalogNo, '018');
  assert.ok(firstRecord.image.large.startsWith('uploads/'));
  const uploadRes = await visitorContext.request.get(`${BASE}${firstRecord.image.large}`);
  assert.equal(uploadRes.status(), 200);
  await shot(page, 'photo-detail-published.png');
  await log('photo published without any story text; EXIF/GPS autofill, No. 018, public upload file verified');

  // One-click "set as homepage hero" from the photo modal.
  await page.locator('.detail-owner-bar .text-btn').filter({ hasText: '设为首页大图' }).click();
  await waitToast(page, '已设为首页展示大图');
  content = await apiContent(page);
  assert.equal(content.settings.home.heroRecordId, firstId);
  assert.ok(await page.locator('.detail-owner-bar .text-btn.is-marked').isDisabled());
  await closeToast();
  await go(visitor, '/');
  await visitor.waitForFunction(() => document.querySelector('.hero-caption-species')?.textContent?.includes('普通翠鸟'));
  assert.ok((await text(visitor, '.hero-caption-place')).includes('测试湿地'));
  await shot(visitor, 'public-home-uploaded-hero.png');
  await log('uploaded photo can be set as the homepage hero in one click and visitors see it');

  // ---- 7. A completely separate visitor sees the new photo -----------------
  await visitor.goto(`${deepLink(`/species/common-kingfisher?photo=${firstId}`)}`, { waitUntil: 'networkidle', timeout: 45000 });
  await visitor.locator('.detail-modal').waitFor({ state: 'visible', timeout: 10000 });
  await visitor.waitForFunction(() => {
    const heading = document.querySelector('#detail-title')?.textContent || '';
    return heading.includes('2026.11.02') && heading.includes('测试湿地');
  });
  await visitor.waitForFunction(() => {
    const img = document.querySelector('.detail-photo');
    return img && img.complete && img.naturalWidth > 0;
  }, null, { timeout: 15000 });
  const visitorDetail = await text(visitor, '.detail-content');
  assert.ok(visitorDetail.includes('测试湿地'));
  assert.ok(visitorDetail.includes('1/1250 s'));
  assert.equal(await visitor.locator('.detail-owner').count(), 0, 'visitors must never see edit/delete/set-hero buttons');
  assert.ok((await text(visitor, '.detail-top-actions')).includes('图鉴照片'));
  assert.equal(await visitor.locator('button.header-add').count(), 0);
  assert.equal(await visitor.locator('.hero-admin-btn').count(), 0);
  assert.match(await visitor.locator('.detail-counter').innerText(), /02[\s\S]*03/);
  await shot(visitor, 'public-view-uploaded.png');

  await visitor.locator('.detail-fav').click();
  assert.equal(await visitor.locator('.detail-fav').getAttribute('aria-pressed'), 'true');
  await visitor.locator('.detail-actions button').filter({ hasText: '生成分享卡片' }).click();
  await visitor.locator('.share-preview-panel').waitFor({ state: 'visible', timeout: 10000 });
  await visitor.waitForFunction(
    () => document.querySelector('.share-preview')?.getAttribute('data-state') === 'ready',
    null,
    { timeout: 30000 },
  );
  assert.ok(
    ((await visitor.locator('.share-preview-image').getAttribute('src')) ?? '').startsWith('blob:'),
    '生成分享卡先打开预览框（不再直接下载）',
  );
  const [visitorCard] = await Promise.all([
    visitor.waitForEvent('download', { timeout: 20000 }),
    visitor.locator('.share-preview-download').click(),
  ]);
  const visitorCardPath = join(downloads, 'visitor-share-card.png');
  await visitorCard.saveAs(visitorCardPath);
  assert.ok((await stat(visitorCardPath)).size > 50000);
  assert.ok(visitorCard.suggestedFilename().includes('018'));
  await visitor.locator('.share-preview-close').click();
  await visitor.locator('.share-preview-panel').waitFor({ state: 'detached', timeout: 10000 });

  const visitorDelete = await visitorContext.request.delete(`${BASE}api/admin/sightings/${encodeURIComponent(firstId)}`);
  assert.equal(visitorDelete.status(), 401);
  const visitorEdit = await visitorContext.request.put(`${BASE}api/admin/sightings/${encodeURIComponent(firstId)}`, {
    multipart: { data: '{}', meta: '{}' },
  });
  assert.equal(visitorEdit.status(), 401);
  assert.equal((await apiContent(visitor)).sightings.length, 1, 'unauthorised writes leave the record intact');
  await visitor.keyboard.press('Escape');
  await waitDetailClosed(visitor);
  assert.equal(pathOf(visitor), '/species/common-kingfisher');
  assert.equal(queryOf(visitor).get('photo'), null);
  assert.equal(await visitor.locator('.gallery-photo-card').count(), 3, 'the new photo joins the species gallery');
  await visitor.locator('.gallery-photo-media').first().click();
  await visitor.locator('.detail-modal').waitFor({ state: 'visible' });
  await visitor.locator('.detail-map-link').click();
  await visitor.waitForURL(/\/map$/);
  assert.equal(await visitor.locator('.detail-modal').count(), 0, 'map link closes the overlay');
  await visitor.waitForTimeout(500);
  assert.ok((await visitor.locator('.city-chip.is-active').innerText()).includes('杭州'));
  await log('visitor sees the uploaded photo, can favourite / share, cannot edit; map link works');

  // ---- 8. Custom species + atlas totals -------------------------------------
  await go(page, '/');
  await page.locator('button.header-add').click();
  await page.locator('.record-modal').waitFor({ state: 'visible' });
  await uploadFixture(page);
  await page.locator('#record-species').fill('未知测试鸟');
  await page.locator('.species-option-custom').waitFor({ state: 'visible' });
  await page.locator('.species-option-custom').click();
  await page.locator('.custom-species-panel').waitFor({ state: 'visible' });
  assert.equal(await page.locator('#custom-name').inputValue(), '未知测试鸟');
  await page.locator('#custom-english').fill('Test Unknown Bird');
  await page.locator('#custom-latin').fill('Avis incognita');
  await page.locator('#custom-length').fill('18 cm');
  await page.locator('#custom-habitat').fill('测试湿地与林缘');
  await page.locator('#custom-description').fill('这是一条用来验证自定义鸟种建档并公开展示流程的测试简介。');
  await page.locator('#record-province').fill('浙江');
  await page.locator('#record-city').fill('杭州');
  await page.locator('#record-site').fill('测试湿地');
  await shot(page, 'record-modal-custom-species.png');
  await page.locator('.record-form button[type="submit"]').click();
  await page.locator('.detail-modal').waitFor({ state: 'visible', timeout: 25000 });
  await page.waitForTimeout(400);
  const secondId = queryOf(page).get('photo');
  assert.ok(secondId?.startsWith('rec-'));
  assert.equal((await text(page, '.detail-species-cn')).trim(), '未知测试鸟');
  assert.ok((await text(page, '.detail-species')).includes('Avis incognita'));
  assert.equal(await page.locator('.detail-owner').count(), 1);
  await shot(page, 'photo-detail-custom-species.png');
  await page.keyboard.press('Escape');
  await waitDetailClosed();
  const customSpeciesId = pathOf(page).split('/').pop();
  assert.ok(customSpeciesId && customSpeciesId !== 'common-kingfisher');
  await page.waitForFunction(() => document.querySelector('h1')?.textContent?.includes('未知测试鸟'));
  assert.equal(await page.locator('.gallery-photo-card').count(), 1);
  assert.equal(await page.locator('.species-profile-empty').count(), 0);
  await shot(page, 'species-custom-admin.png');

  content = await apiContent(page);
  assert.equal(content.sightings.length, 2);
  assert.ok(content.species.some((s) => s.name === '未知测试鸟' && s.latinName === 'Avis incognita'));
  assert.equal(content.settings.home.heroRecordId, firstId, 'adding another photo should not change the chosen hero');
  await go(page, '/atlas');
  assert.equal(await page.locator('.atlas-grid .species-card').count(), 36, 'atlas adds the custom species');
  assert.equal((await text(page, '.atlas-summary-num strong')).trim(), '16');
  assert.equal(await page.locator('.atlas-result-line').count(), 0);
  assert.equal(await page.locator('.atlas-grid .species-card.is-uncollected').count(), 20);
  assert.equal(await page.locator('.atlas-groups .filter-chip').count(), 15, '自定义物种（目/科为空）新增「未分类」目 chip');
  assert.equal(
    (await page.locator('.atlas-groups .filter-chip').filter({ hasText: '未分类' }).innerText()).replace(/\s+/g, ''),
    '未分类1',
  );
  assert.equal(
    (await page.locator('.atlas-grid .species-card').filter({ hasText: '未知测试鸟' }).locator('.species-group').innerText()).trim(),
    '—',
    '目/科均缺失时卡片徽标回退为 —',
  );
  await shot(page, 'atlas-after-custom.png');
  await log('custom species creates a public field-guide page; atlas becomes 16 / 36 collected');

  await visitor.goto(deepLink(`/species/${customSpeciesId}`), { waitUntil: 'networkidle', timeout: 45000 });
  await visitor.waitForFunction(() => document.querySelector('h1')?.textContent?.includes('未知测试鸟'));
  assert.ok((await text(visitor, '.species-profile')).includes('Avis incognita'));
  assert.equal(await visitor.locator('.gallery-photo-card').count(), 1);
  assert.equal(await visitor.locator('.species-profile-actions .btn').count(), 0);
  await visitor.waitForFunction(() => {
    const img = document.querySelector('.species-profile-photo img');
    return img && img.complete && img.naturalWidth > 0;
  });
  await shot(visitor, 'species-custom-public.png');
  await log('visitor can open the custom species page and see its photo');

  // ---- 9. Backup export ------------------------------------------------------
  await go(page, '/');
  await page.locator('.site-footer').scrollIntoViewIfNeeded();
  await page.waitForTimeout(250);
  const [backupDownload] = await Promise.all([
    page.waitForEvent('download', { timeout: 20000 }),
    page.locator('.footer-data-btn').filter({ hasText: '导出网站图鉴' }).click(),
  ]);
  const backupPath = join(downloads, 'site-backup.json');
  await backupDownload.saveAs(backupPath);
  const backup = JSON.parse(await readFile(backupPath, 'utf8'));
  assert.equal(backup.app, 'yuji-bird-journal');
  assert.equal(backup.version, 2);
  assert.equal(backup.sightings.length, 2);
  assert.ok(backup.images[firstId].full.startsWith('data:image/webp;base64,'));
  assert.equal(backup.settings.home.heroRecordId, firstId);
  assert.ok(backup.settings.home.title.includes('收进图鉴'));
  await log('admin exported a v2 backup with both photos, embedded images and homepage settings');

  // ---- 10. Edit the first photo ---------------------------------------------
  await page.goto(deepLink(`/species/common-kingfisher?photo=${firstId}`), { waitUntil: 'networkidle' });
  await page.locator('.detail-modal').waitFor({ state: 'visible', timeout: 10000 });
  await page.locator('.detail-owner-bar .text-btn').filter({ hasText: '编辑' }).click();
  await page.locator('.record-modal').waitFor({ state: 'visible' });
  assert.equal((await text(page, '#record-modal-title')).trim(), '编辑照片信息');
  await page.locator('.record-preview img').waitFor({ state: 'visible' });
  assert.equal(await page.locator('#record-title').count(), 0, 'photo title input is removed');
  assert.equal(await page.locator('#record-note').count(), 0, 'remark field stays collapsed for a photo without a remark');
  await page.locator('.story-toggle').click();
  assert.equal(await page.locator('#record-note').count(), 1);
  await shot(page, 'record-modal-edit.png');
  const editedRemark = '只是补充了一句说明：照片还是那张照片，鸟种与地点没有变。';
  await page.locator('#record-note').fill(editedRemark);
  await page.locator('.record-form button[type="submit"]').click();
  await page.locator('.detail-modal').waitFor({ state: 'visible', timeout: 25000 });
  await page.waitForFunction((remark) => document.querySelector('#detail-note')?.textContent?.trim() === remark, editedRemark);
  assert.ok((await page.locator('#detail-title').innerText()).includes('测试湿地'));
  await waitToast(page, '照片信息已更新');
  await closeToast();
  content = await apiContent(page);
  assert.equal(content.sightings.find((r) => r.id === firstId).note, editedRemark);
  assert.equal(content.sightings.find((r) => r.id === firstId).catalogNo, '018', 'editing keeps the catalogue number');
  await log('editing updates the remark and keeps the catalogue number');

  await visitor.goto(deepLink(`/species/common-kingfisher?photo=${firstId}`), { waitUntil: 'networkidle', timeout: 45000 });
  await visitor.locator('.detail-modal').waitFor({ state: 'visible', timeout: 10000 });
  await visitor.waitForFunction((remark) => document.querySelector('#detail-note')?.textContent?.trim() === remark, editedRemark, { timeout: 10000 });
  await visitor.keyboard.press('Escape');
  await waitDetailClosed(visitor);
  await log('the independent visitor sees the edited remark after a fresh load');

  // ---- 11. Delete the first photo; hero falls back gracefully ----------------
  await page.locator('.detail-owner-bar .text-btn--danger').click();
  await page.locator('.detail-delete-confirm').waitFor({ state: 'visible' });
  await shot(page, 'detail-delete-confirm.png');
  await page.locator('.detail-delete-confirm .btn-danger').click();
  await waitDetailClosed();
  assert.equal(pathOf(page), '/species/common-kingfisher');
  content = await apiContent(page);
  assert.equal(content.sightings.length, 1, 'only the edited photo should be removed');
  assert.equal(content.settings.home.heroRecordId, null, 'deleting the hero resets the setting instead of leaving a dead link');
  const deletedImageRes = await visitorContext.request.get(`${BASE}${firstRecord.image.large}`);
  assert.equal(deletedImageRes.status(), 404, 'deleting removes the uploaded image files');
  await go(page, '/');
  assert.ok((await text(page, '.hero-card-caption')).includes('普通翠鸟'));
  await page.waitForFunction(() => {
    const img = document.querySelector('.hero-photo img');
    return img && img.complete && img.naturalWidth > 0;
  });
  await log('deleting removes the record + image files; homepage hero falls back to a valid sample');

  // ---- 12. Import the backup -------------------------------------------------
  await page.locator('.site-footer').scrollIntoViewIfNeeded();
  await page.locator('.footer-backup input[type="file"]').setInputFiles(backupPath);
  await waitToast(page, '已从备份恢复 1 条影像记录');
  content = await apiContent(page);
  assert.equal(content.sightings.length, 2);
  const restoredFirst = content.sightings.find((r) => r.id === firstId);
  assert.ok(restoredFirst, 'the deleted record should be restored with its original id');
  assert.equal(restoredFirst.title, '普通翠鸟 · 测试湿地', 'the pre-edit backup title should be restored');
  assert.equal(content.settings.home.heroRecordId, firstId, 'homepage hero setting is restored from backup');
  const restoredImageRes = await visitorContext.request.get(`${BASE}${restoredFirst.image.large}`);
  assert.equal(restoredImageRes.status(), 200);
  await page.waitForFunction(() => document.querySelector('.hero-caption-species')?.textContent?.includes('普通翠鸟'));
  await page.waitForFunction(() => {
    const img = document.querySelector('.hero-photo img');
    return img && img.complete && img.naturalWidth > 0;
  });
  await shot(page, 'admin-home-after-import.png');
  await go(page, '/atlas');
  assert.equal(await page.locator('.atlas-grid .species-card').count(), 36);
  assert.equal((await text(page, '.atlas-summary-num strong')).trim(), '16');
  await log('importing the backup restores the deleted photo + image, skips the duplicate, and restores homepage settings');

  // ---- 13. Logout returns every page to the read-only visitor view ----------
  await page.locator('.site-footer').scrollIntoViewIfNeeded();
  await page.locator('.footer-admin-row .footer-admin-link').click();
  await page.waitForFunction(() => document.querySelector('.header-add')?.textContent?.includes('浏览图鉴'), null, { timeout: 10000 });
  assert.equal(await page.locator('button.header-add').count(), 0);
  assert.ok(await page.locator('.footer-login-btn').isVisible());
  await page.locator('#atlas-title').scrollIntoViewIfNeeded();
  await page.locator('.atlas-grid .species-card').filter({ hasText: '普通翠鸟' }).click();
  await page.waitForURL(/\/species\/common-kingfisher$/);
  await page.waitForTimeout(500);
  assert.equal(await page.locator('.species-profile-actions .btn').count(), 0, 'after logout the former admin gets visitor UI');
  await page.locator('.gallery-photo-media').first().click();
  await page.locator('.detail-modal').waitFor({ state: 'visible' });
  assert.equal(await page.locator('.detail-owner').count(), 0, 'after logout the former admin gets a read-only photo modal');
  await page.keyboard.press('Escape');
  await waitDetailClosed();
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForSelector('.species-profile');
  assert.equal(await page.locator('button.header-add').count(), 0);
  await log('logout locks editing for the same browser, including deep links and reloads');

  await shot(page, 'final-species-after-tests.png');
  if (problems.length) {
    console.log('--- browser problems ---');
    for (const item of problems) console.log(item);
  } else {
    log('No console errors, page errors or failed requests during the whole run.');
  }
  assert.equal(problems.length, 0, 'browser should report no runtime errors');
  console.log('\nALL INTERACTION CHECKS PASSED');
} catch (err) {
  console.error('\nINTERACTION TEST FAILED:', err);
  try {
    await page.screenshot({ path: join(shots, 'failure-admin.png') });
    await visitor.screenshot({ path: join(shots, 'failure-visitor.png') });
    console.error('admin URL:', page.url(), '| visitor URL:', visitor.url());
    console.error('admin toast:', (await page.locator('.toast').allInnerTexts()).join(' | '));
    console.error('admin form errors:', (await page.locator('.form-error').allInnerTexts()).join(' | '));
    console.error('admin pathname:', await page.evaluate(() => location.pathname));
  } catch {}
  if (problems.length) console.error(problems.join('\n'));
  process.exitCode = 1;
} finally {
  await browser.close();
}
