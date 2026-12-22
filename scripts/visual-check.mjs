// Visual + routing smoke test against the locally served production build.
// Captures the separate pages of the atlas: home, atlas, species, map, about.
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const shots = join(root, '_shots');
await mkdir(shots, { recursive: true });
const BASE = (process.env.TEST_BASE_URL || 'http://127.0.0.1:4173/').replace(/\/?$/, '/');

const browser = await chromium.launch({
  executablePath: 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  headless: true,
  args: ['--no-sandbox', '--disable-gpu', '--disable-crash-reporter'],
});
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
const page = await context.newPage();
const errors = [];
page.on('console', (msg) => {
  if (msg.type() === 'error' || msg.type() === 'warning') {
    if (!/status of 401\b/.test(msg.text())) errors.push(`[${msg.type()}] ${msg.text()}`);
  }
});
page.on('pageerror', (err) => errors.push(`[pageerror] ${err.message}`));
page.on('requestfailed', (req) => {
  if (req.url().includes('favicon')) return;
  // In-flight font/photo requests are cancelled when we navigate to the next page.
  if (req.failure()?.errorText === 'net::ERR_ABORTED') return;
  errors.push(`[requestfailed] ${req.url()} :: ${req.failure()?.errorText}`);
});

async function open(path) {
  await page.goto(BASE + path.replace(/^\//, ''), { waitUntil: 'networkidle', timeout: 45000 });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(650);
}
async function warmAndTop() {
  await page.evaluate(async () => {
    const step = Math.round(window.innerHeight * 0.8);
    for (let y = 0; y < document.documentElement.scrollHeight; y += step) {
      window.scrollTo(0, y);
      await new Promise((r) => setTimeout(r, 90));
    }
  });
  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(350);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(250);
}

// ---- Home -------------------------------------------------------------------
await open('/');
await warmAndTop();
await page.screenshot({ path: join(shots, 'home-1440.png') });
await page.screenshot({ path: join(shots, 'home-full-1440.png'), fullPage: true, animations: 'disabled' });

const home = await page.evaluate(() => ({
  path: location.pathname,
  title: document.title,
  h1: document.querySelector('h1')?.textContent?.replace(/\s+/g, ' ').trim(),
  nav: [...document.querySelectorAll('.desktop-nav a')].map((a) => a.getAttribute('href')),
  heroLoaded: (() => {
    const img = document.querySelector('.hero-photo img');
    return Boolean(img && img.complete && img.naturalWidth > 0);
  })(),
  scrollHeight: document.documentElement.scrollHeight,
  overview: document.querySelectorAll('.quick-link').length,
  legacySections: ['#sightings', '#species', '#map', '#notes'].filter((s) => document.querySelector(s)).length,
  adminCta: document.querySelector('.header-add')?.tagName,
  footerAdmin: Boolean(document.querySelector('.footer-login-btn')),
  heroTitle: document.querySelector('#hero-title')?.textContent?.replace(/\s+/g, ' ').trim(),
  heroKicker: document.querySelector('.hero-kicker')?.textContent?.replace(/\s+/g, ' ').trim(),
  heroCaptionSpecies: document.querySelector('.hero-caption-species')?.textContent?.replace(/\s+/g, ' ').trim(),
  heroStat: document.querySelector('.hero-stats .stat-num')?.textContent?.trim(),
  heroStatLabel: document.querySelector('.hero-stats .stat-label')?.textContent?.trim(),
  heroCities: document.querySelector('.hero-stat-cities')?.textContent?.replace(/\s+/g, ' ').trim(),
  heroStamp: document.querySelectorAll('.hero-stamp').length,
  heroNote: document.querySelectorAll('.hero-note-card').length,
  heroDecor: document.querySelectorAll('.hero-contours, .hero-sunwash').length,
  heroEnglish: document.querySelectorAll('.hero-title-en').length,
  collectionCount: document.querySelector('.collection-count strong')?.textContent?.trim(),
  collectionLabel: document.querySelector('.collection-count span')?.textContent?.trim(),
  collectionCities: document.querySelector('.collection-cities')?.textContent?.replace(/\s+/g, ' ').trim(),
  collectionProgress: document.querySelectorAll('.collection-bar, .collection-progress, [role="progressbar"]').length,
  recentTitle: document.querySelector('.recent-head h3')?.textContent?.trim(),
  recentItems: document.querySelectorAll('.recent-item').length,
  recentPhotoCounts: (document.querySelector('.recent-block')?.textContent ?? '').includes('张照片'),
  quickLinkIcons: document.querySelectorAll('.quick-link-icon').length,
  marquee: document.querySelectorAll('.marquee').length,
  scrollProgress: document.querySelectorAll('.scroll-progress').length,
  brand: document.querySelector('.brand')?.textContent?.replace(/\s+/g, ' ').trim(),
  quickLinkDescriptions: document.querySelectorAll('.quick-link-copy p').length,
  progressBars: document.querySelectorAll('[role="progressbar"], .collection-bar, .atlas-progress').length,
}));
assert.equal(home.path, '/');
assert.equal(home.nav.join(','), '/,/atlas,/map,/about');
assert.equal(home.heroLoaded, true, 'home hero image should load');
assert.equal(home.overview, 3, 'home should offer three quick links to the separate pages');
assert.equal(home.legacySections, 0, 'homepage should not stack all sections into one long page');
assert.equal(home.adminCta, 'A', 'visitors should see a browse link in the header');
assert.equal(home.footerAdmin, true);
assert.equal(home.heroTitle, '记录我见过的鸟。', 'hero defaults to a plain, direct title with the warm red dot');
assert.ok(home.heroKicker.includes('私人观鸟图鉴') && !home.heroKicker.includes('Field Atlas'), 'hero overline is Chinese only');
assert.ok(home.heroCaptionSpecies.includes('普通翠鸟'), 'hero caption names the featured bird');
assert.equal(home.heroStat, '15', 'hero shows the recorded species count');
assert.equal(home.heroStatLabel, '已记录物种');
assert.ok(home.heroCities.includes('走过 14 座城市'), 'hero shows the cities walked as small text');
assert.equal(home.heroStamp, 1, 'warm hero stamp is restored');
assert.equal(home.heroNote, 1, 'warm EXIF note card is restored');
assert.equal(home.heroDecor, 2, 'warm contour + sunwash layers are restored');
assert.equal(home.heroEnglish, 0, 'the old English hero subtitle is not rendered');
assert.equal(home.collectionCount, '15', 'overview band shows the recorded species count');
assert.equal(home.collectionLabel, '已记录物种');
assert.ok(home.collectionCities.includes('走过 14 座城市'), 'overview band shows the cities walked');
assert.equal(home.collectionProgress, 0, 'overview band has no progress bar');
assert.equal(home.recentTitle, '最近记录');
assert.equal(home.recentItems, 4);
assert.equal(home.recentPhotoCounts, false, 'recent cards no longer show explicit photo counts');
assert.equal(home.quickLinkIcons, 3, 'warm quick-link icon tiles are restored');
assert.equal(home.marquee, 1, 'marquee is on by default again');
assert.equal(home.scrollProgress, 1, 'warm scroll-progress line is restored');
assert.equal(home.brand, '羽迹观鸟图鉴', 'brand keeps only the Chinese wordmark');
assert.equal(home.quickLinkDescriptions, 0, 'default quick links are title-only (no explanatory paragraphs)');
assert.equal(home.progressBars, 0, 'collection progress bars are gone');
assert.ok(
  !/下一次相遇|循着羽迹|Where feathers leave a trace|把相遇，收进一本图鉴|先看见/.test(await page.locator('body').innerText()),
  'old poetic slogans are gone from the homepage',
);
assert.ok(home.scrollHeight < 4200, `homepage should stay concise (height ${home.scrollHeight}px)`);
assert.ok(home.scrollHeight > 1500, 'homepage should still contain the overview + footer');

// ---- Navigate to the atlas through the header -------------------------------
await page.locator('.desktop-nav a').filter({ hasText: '图鉴' }).click();
await page.waitForURL(/\/atlas$/);
await page.waitForTimeout(650);
await warmAndTop();
await page.screenshot({ path: join(shots, 'atlas-1440.png') });
await page.screenshot({ path: join(shots, 'atlas-full-1440.png'), fullPage: true, animations: 'disabled' });

const atlas = await page.evaluate(() => ({
  title: document.title,
  cards: document.querySelectorAll('.atlas-grid .species-card').length,
  uncollected: document.querySelectorAll('.atlas-grid .species-card.is-uncollected').length,
  collected: document.querySelectorAll('.atlas-grid .species-card:not(.is-uncollected)').length,
  summaryNum: document.querySelector('.atlas-summary-num strong')?.textContent?.trim(),
  summaryLabel: document.querySelector('.atlas-summary-num span')?.textContent?.trim(),
  summaryCities: document.querySelector('.atlas-summary-cities')?.textContent?.replace(/\s+/g, ' ').trim(),
  progressBars: document.querySelectorAll('.atlas-progress, [role="progressbar"]').length,
  activeNav: document.querySelector('.desktop-nav a.is-active')?.textContent?.replace(/\s+/g, ' ').trim(),
}));
assert.equal(atlas.cards, 35, 'atlas should show the complete 35-species checklist');
assert.equal(atlas.uncollected, 20, 'atlas should show empty slots for species not collected yet');
assert.equal(atlas.collected, 15);
assert.equal(atlas.summaryNum, '15', 'atlas shows the recorded species count');
assert.equal(atlas.summaryLabel, '已记录物种');
assert.ok(atlas.summaryCities.includes('走过 14 座城市'), 'atlas shows the cities walked');
assert.equal(atlas.progressBars, 0, 'atlas progress bar is gone');
assert.equal(await page.locator('.atlas-result-line').count(), 0, 'atlas no longer shows the extra 显示 N 种 line');
assert.equal((await page.locator('#atlas-title').innerText()).trim(), '飞羽图鉴.');
assert.equal(await page.locator('.atlas-heading .title-dot').count(), 1, 'warm red title dot is restored');
assert.ok(atlas.activeNav?.includes('图鉴'));

// Order chips: 全部目 + 13 目, sorted by species count desc then name.
assert.equal(
  await page.locator('.atlas-groups .filter-chip').count(),
  14,
  'atlas shows 全部目 plus the 13 bird orders',
);
assert.equal(await page.locator('.atlas-groups').getAttribute('aria-label'), '按目筛选');
assert.equal(
  (await page.locator('.atlas-groups .filter-chip').nth(1).innerText()).replace(/\s+/g, ''),
  '雀形目14',
  'orders are sorted by species count (雀形目 14 first)',
);
assert.equal(
  (await page.locator('.atlas-grid .species-card').filter({ hasText: '普通翠鸟' }).locator('.species-group').innerText()).trim(),
  '佛法僧目',
  'card badge shows the bird order instead of an ecological group',
);
assert.ok(
  !/类群|鸣禽|涉禽|游禽|猛禽|攀禽|陆禽/.test(await page.locator('main').innerText()),
  'no ecological-group wording remains on the atlas',
);
assert.equal(await page.locator('[aria-label="按生态类群筛选"]').count(), 0);

// Status + order + search filters
await page.locator('.atlas-status .filter-chip').filter({ hasText: '未记录' }).click();
await page.waitForTimeout(250);
assert.equal(await page.locator('.atlas-grid .species-card').count(), 20);
assert.equal(await page.locator('.atlas-grid .species-card.is-uncollected').count(), 20);
await page.screenshot({ path: join(shots, 'atlas-uncollected-1440.png') });
await page.locator('.atlas-status .filter-chip').filter({ hasText: '已记录' }).click();
await page.waitForTimeout(250);
assert.equal(await page.locator('.atlas-grid .species-card').count(), 15);
await page.locator('.atlas-status .filter-chip').filter({ hasText: '全部' }).click();
await page.waitForTimeout(250);
await page.locator('.atlas-search input').fill('普通翠鸟');
await page.waitForTimeout(300);
assert.equal(await page.locator('.atlas-grid .species-card').count(), 1);
assert.ok((await page.locator('.atlas-grid .species-card').innerText()).includes('普通翠鸟'));
await page.locator('.atlas-search-clear').click();
await page.waitForTimeout(200);
await page.locator('.atlas-search input').fill('佛法僧目');
await page.waitForTimeout(300);
assert.equal(await page.locator('.atlas-grid .species-card').count(), 3, 'search haystack includes bird.order (佛法僧目 → 3)');
await page.locator('.atlas-search-clear').click();
await page.waitForTimeout(200);
await page.locator('.atlas-search input').fill('翠鸟科');
await page.waitForTimeout(300);
assert.equal(await page.locator('.atlas-grid .species-card').count(), 2, 'search haystack includes bird.family (翠鸟科 → 2)');
await page.locator('.atlas-search-clear').click();
await page.waitForTimeout(200);
await page.locator('.atlas-groups .filter-chip').filter({ hasText: '雀形目' }).click();
await page.waitForTimeout(250);
const passerineCards = await page.locator('.atlas-grid .species-card').count();
assert.equal(passerineCards, 14, 'order filter narrows the atlas to 雀形目 (14 species)');
assert.ok((await page.locator('.atlas-grid').innerText()).includes('雀形目'));
assert.ok(!(await page.locator('.atlas-grid').innerText()).includes('普通翠鸟'), 'order filter hides other orders (普通翠鸟 is 佛法僧目)');
await page.locator('.atlas-groups .filter-chip').filter({ hasText: '全部目' }).click();
await page.waitForTimeout(250);
assert.equal(await page.locator('.atlas-grid .species-card').count(), 35, '全部目 restores the full 35-species atlas');

// ---- Species page (collected) ----------------------------------------------
await open('/species/common-kingfisher');
await warmAndTop();
await page.screenshot({ path: join(shots, 'species-1440.png') });
await page.screenshot({ path: join(shots, 'species-full-1440.png'), fullPage: true, animations: 'disabled' });

const species = await page.evaluate(() => ({
  path: location.pathname,
  title: document.title,
  h1: document.querySelector('h1')?.textContent?.trim(),
  photos: document.querySelectorAll('.gallery-photo-card').length,
  breadcrumb: document.querySelector('.breadcrumbs')?.textContent?.replace(/\s+/g, ' ').trim(),
  breadcrumbTop: document.querySelector('.breadcrumbs')?.getBoundingClientRect().top,
  activeNav: document.querySelector('.desktop-nav a.is-active')?.textContent?.replace(/\s+/g, ' ').trim(),
  galleryHeading: document.querySelector('#species-gallery-title')?.textContent?.trim(),
  galleryFirstText: document.querySelector('.gallery-photo-info')?.textContent?.replace(/\s+/g, ' ').trim(),
  heroPhoto: (() => {
    const img = document.querySelector('.species-profile-photo img');
    return Boolean(img && img.complete && img.naturalWidth > 0);
  })(),
}));
assert.equal(species.path, '/species/common-kingfisher');
assert.equal(species.h1, '普通翠鸟');
assert.equal(species.photos, 2, 'collected species page should list its two photos');
assert.equal(species.heroPhoto, true);
{
  const profileBadges = (await page.locator('.species-profile-badges').innerText()).replace(/\s+/g, ' ');
  assert.ok(profileBadges.includes('佛法僧目 · 翠鸟科'), 'species profile keeps the 目 · 科 taxonomy pill');
  assert.ok(!profileBadges.includes('攀禽'), 'species profile no longer shows an ecological group');
  assert.equal(await page.locator('.species-profile-badges .pill--group').count(), 0);
}
assert.ok(species.breadcrumb?.includes('图鉴'));
assert.ok(species.breadcrumbTop > 70, 'breadcrumb should not be hidden under the fixed header');
assert.ok(species.activeNav?.includes('图鉴'));
assert.ok(species.galleryHeading?.startsWith('普通翠鸟'), 'gallery heading should be just the bird name');
assert.ok(!species.galleryHeading?.includes('照片'), 'no 的照片 wording in the heading');
assert.ok(!species.galleryFirstText?.includes('的照片'), 'no 的照片 wording');
assert.ok(species.galleryFirstText?.includes('2026.12.16'));
assert.ok(species.galleryFirstText?.includes('08:42'));
assert.ok(species.galleryFirstText?.includes('西溪国家湿地公园'));
assert.ok(species.galleryFirstText?.includes('1/2000 s'));
assert.ok(!species.galleryFirstText?.includes('冬日清晨的收获'), 'overview should not show poetic titles');

// Photo detail opens as a linkable overlay and closes back to the species page.
await page.locator('.gallery-photo-media').first().click();
await page.locator('.detail-modal').waitFor({ state: 'visible' });
await page.waitForTimeout(500);
assert.match(page.url(), /\/species\/common-kingfisher\?photo=sighting-017$/);
const detailTitleText = (await page.locator('#detail-title').innerText()).replace(/\s+/g, ' ');
assert.ok(detailTitleText.includes('2026.12.16'));
assert.ok(detailTitleText.includes('08:42'));
assert.ok(detailTitleText.includes('浙江 · 杭州 · 西溪国家湿地公园'));
assert.ok(!detailTitleText.includes('冬日清晨的收获'), 'detail big heading is date/location, not a poetic title');
{
  const detailBadges = (await page.locator('.detail-modal .detail-badges').innerText()).replace(/\s+/g, ' ');
  assert.ok(detailBadges.includes('佛法僧目 · 翠鸟科'), 'photo detail keeps the 目 · 科 taxonomy pill');
  assert.ok(!detailBadges.includes('攀禽'), 'photo detail no longer shows an ecological group');
  assert.equal(await page.locator('.detail-modal .detail-badges .pill--group').count(), 0);
}
assert.equal((await page.locator('#detail-remarks-title').innerText()).trim(), '备注');
const remarkText = await page.locator('#detail-note').innerText();
assert.ok(remarkText.includes('冬日清晨的收获。'), 'poetic text is preserved inside the remark');
assert.ok(remarkText.includes('拍摄备注：'));
assert.match(await page.locator('.detail-counter').innerText(), /01[\s\S]*02/);
await page.screenshot({ path: join(shots, 'photo-detail-1440.png') });
await page.locator('.detail-arrows button').nth(1).click();
await page.waitForFunction(() => document.querySelector('#detail-title')?.textContent?.includes('2026.01.18'));
await page.keyboard.press('Escape');
await page.locator('.detail-modal').waitFor({ state: 'detached' });
assert.equal(new URL(page.url()).search, '', 'closing the photo should remove ?photo from the URL');
assert.equal(new URL(page.url()).pathname, '/species/common-kingfisher');

// ---- Species page (not collected yet) --------------------------------------
await open('/species/spotted-dove');
await warmAndTop();
await page.screenshot({ path: join(shots, 'species-empty-1440.png') });
assert.equal((await page.locator('h1').innerText()).trim(), '珠颈斑鸠');
assert.equal(await page.locator('.species-profile-empty').count(), 1);
assert.equal(await page.locator('.species-gallery-empty').count(), 1);
assert.equal(await page.locator('.species-collected-badge.is-empty').count(), 1);
assert.equal(await page.locator('.species-profile-actions .btn').count(), 0, 'visitors cannot add photos');

// ---- Map page ----------------------------------------------------------------
await open('/map');
await page.waitForTimeout(700);
await page.screenshot({ path: join(shots, 'map-1440.png') });
assert.ok((await page.locator('.map-marker').count()) > 10, 'map should render the collected locations');
assert.equal(await page.locator('.site-header.is-scrolled').count() <= 1, true);

// ---- About page --------------------------------------------------------------
await open('/about');
await warmAndTop();
await page.screenshot({ path: join(shots, 'about-1440.png') });
assert.ok((await page.locator('h1').innerText()).includes('关于羽迹'));

// ---- 404 page ----------------------------------------------------------------
await open('/does-not-exist');
assert.ok((await page.locator('.not-found-page').innerText()).includes('404'));
assert.equal(await page.locator('.not-found-page a[href="/atlas"]').count(), 1);

console.log(JSON.stringify({ home, atlas, species, passerineCards }, null, 2));
if (errors.length) {
  console.log('--- errors / warnings ---');
  for (const e of errors) console.log(e);
  process.exitCode = 1;
} else {
  console.log('No console errors or failed requests.');
}
await browser.close();
