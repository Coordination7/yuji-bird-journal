// Mobile / tablet / laptop layout tests for the routed pages.
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const shots = join(root, '_shots');
const fixture = join(root, 'tests', 'fixtures', 'test-kingfisher-exif.jpg');
await mkdir(shots, { recursive: true });
const BASE = (process.env.TEST_BASE_URL || 'http://127.0.0.1:4173/').replace(/\/?$/, '/');
const ADMIN_PASSWORD = process.env.TEST_ADMIN_PASSWORD || 'yuji-test-admin-2026';

const browser = await chromium.launch({
  executablePath: 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  headless: true,
  args: ['--no-sandbox', '--disable-gpu', '--disable-crash-reporter'],
});

async function openPage(width, height, mobile = false) {
  const context = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: 1,
    isMobile: mobile,
    hasTouch: mobile,
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (err) => errors.push(err.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error' && !/status of 401\b/.test(msg.text())) errors.push(msg.text());
  });
  return { context, page, errors };
}

async function go(page, path) {
  await page.goto(BASE + path.replace(/^\//, ''), { waitUntil: 'networkidle', timeout: 45000 });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(650);
}

async function overflowCheck(page, label) {
  const result = await page.evaluate(() => ({
    doc: document.documentElement.scrollWidth,
    body: document.body.scrollWidth,
    win: window.innerWidth,
  }));
  assert.ok(result.doc <= result.win + 1, `${label}: document overflows horizontally (${result.doc} > ${result.win})`);
  assert.ok(result.body <= result.win + 1, `${label}: body overflows horizontally (${result.body} > ${result.win})`);
}

try {
  // -------- Phone: every public page + admin photo form ----------------------
  {
    const { context, page, errors } = await openPage(390, 844, true);
    await go(page, '/');
    await overflowCheck(page, 'phone home');
    await page.screenshot({ path: join(shots, 'mobile-390-home.png') });

    await page.locator('.menu-toggle').click();
    await page.waitForTimeout(250);
    assert.ok(await page.locator('.mobile-nav').isVisible());
    assert.equal(
      await page.locator('.mobile-nav-add').evaluate((el) => el.tagName),
      'A',
      'visitors should see a browse link, not the admin upload button',
    );
    await page.screenshot({ path: join(shots, 'mobile-390-menu.png') });
    await page.locator('.mobile-nav a:not(.mobile-nav-add)').filter({ hasText: '图鉴' }).click();
    await page.waitForURL(/\/atlas$/);
    await page.waitForTimeout(650);
    await overflowCheck(page, 'phone atlas');
    await page.screenshot({ path: join(shots, 'mobile-390-atlas.png') });

    const cols = await page.locator('.atlas-grid').evaluate((el) => getComputedStyle(el).gridTemplateColumns.split(' ').length);
    assert.equal(cols, 2, 'phone atlas should use a compact two-column checklist grid');
    await page.locator('.atlas-grid .species-card').first().click();
    await page.waitForURL(/\/species\/common-kingfisher$/);
    await page.waitForTimeout(650);
    await overflowCheck(page, 'phone species');
    await page.screenshot({ path: join(shots, 'mobile-390-species.png') });
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await page.waitForTimeout(500);
    await page.screenshot({ path: join(shots, 'mobile-390-species-gallery.png') });
    await overflowCheck(page, 'phone species gallery');

    await page.locator('.gallery-photo-media').first().click();
    await page.locator('.detail-modal').waitFor({ state: 'visible' });
    await page.waitForTimeout(550);
    await page.screenshot({ path: join(shots, 'mobile-390-detail.png') });
    await overflowCheck(page, 'phone photo detail');
    const closeBox = await page.locator('.detail-close').boundingBox();
    assert.ok(closeBox && closeBox.x > 300 && closeBox.y < 80, 'mobile close button should be visible top-right');
    const exifBox = await page.locator('.detail-exif').boundingBox();
    assert.ok(exifBox && exifBox.width < 390, 'EXIF panel fits phone width');
    await page.locator('.detail-exif').scrollIntoViewIfNeeded();
    await page.waitForTimeout(250);
    await page.screenshot({ path: join(shots, 'mobile-390-detail-exif.png') });
    await page.locator('.detail-close').click();
    await page.locator('.detail-modal').waitFor({ state: 'detached' });

    await go(page, '/species/spotted-dove');
    await overflowCheck(page, 'phone empty species');
    await page.screenshot({ path: join(shots, 'mobile-390-species-empty.png') });
    await go(page, '/map');
    await page.waitForTimeout(500);
    await overflowCheck(page, 'phone map');
    await page.screenshot({ path: join(shots, 'mobile-390-map.png') });
    await go(page, '/about');
    await overflowCheck(page, 'phone about');
    await page.screenshot({ path: join(shots, 'mobile-390-about.png') });

    // Mobile admin flow: log in through the API so the browser context receives
    // the same HttpOnly session cookie as a real login, then open the photo form.
    const loginResponse = await context.request.post(`${BASE}api/admin/login`, {
      data: { password: ADMIN_PASSWORD },
    });
    assert.equal(loginResponse.status(), 200, 'responsive test needs the test admin password');
    await go(page, '/');
    await page.locator('button.header-add').waitFor({ state: 'attached', timeout: 10000 });
    await page.waitForTimeout(200);
    await page.locator('.menu-toggle').click();
    await page.locator('.mobile-nav-add').click();
    await page.locator('.record-modal').waitFor({ state: 'visible' });
    await page.waitForTimeout(450);
    await page.screenshot({ path: join(shots, 'mobile-390-record-empty.png') });
    await overflowCheck(page, 'phone record modal');
    const recordClose = await page.locator('.record-close').boundingBox();
    assert.ok(recordClose && recordClose.x > 300 && recordClose.y < 80, 'record close button visible');
    assert.equal(await page.locator('#record-title').count(), 0, 'story fields stay collapsed for a fast upload');
    await page.setInputFiles('#record-photo-input', fixture);
    await page.locator('.record-preview img').waitFor({ state: 'visible', timeout: 20000 });
    await page.locator('.exif-read-card.is-found').waitFor({ state: 'visible', timeout: 20000 });
    await page.waitForTimeout(350);
    await page.screenshot({ path: join(shots, 'mobile-390-record-photo.png') });
    await page.locator('.record-body').evaluate((el) => el.scrollTo(0, 0));
    await page.locator('#record-species').fill('普通翠鸟');
    await page.locator('.species-option').first().click();
    await page.locator('#record-province').fill('浙江');
    await page.locator('#record-city').fill('杭州');
    await page.locator('#record-site').fill('测试湿地');
    await page.locator('.record-submit-actions .btn-dark').scrollIntoViewIfNeeded();
    await page.waitForTimeout(250);
    await page.screenshot({ path: join(shots, 'mobile-390-record-bottom.png') });
    await page.locator('.record-close').click();
    await page.locator('.record-modal').waitFor({ state: 'detached' });
    assert.equal(errors.length, 0, `phone errors: ${errors.join('; ')}`);
    await context.close();
    console.log('• phone 390×844: home / atlas / species / photo / map / about / record modal OK');
  }

  // -------- Tablet portrait ---------------------------------------------------
  {
    const { context, page, errors } = await openPage(768, 1024, true);
    await go(page, '/');
    await overflowCheck(page, 'tablet home');
    await page.screenshot({ path: join(shots, 'tablet-768-home.png') });
    assert.equal(await page.locator('.menu-toggle').isVisible(), true);
    assert.equal(await page.locator('.desktop-nav').isVisible(), false);
    await page.locator('.menu-toggle').click();
    await page.locator('.mobile-nav a:not(.mobile-nav-add)').filter({ hasText: '图鉴' }).click();
    await page.waitForURL(/\/atlas$/);
    await page.waitForTimeout(650);
    await overflowCheck(page, 'tablet atlas');
    await page.screenshot({ path: join(shots, 'tablet-768-atlas.png') });
    await page.locator('.atlas-grid .species-card').first().click();
    await page.waitForURL(/\/species\/common-kingfisher$/);
    await page.waitForTimeout(650);
    await overflowCheck(page, 'tablet species');
    await page.screenshot({ path: join(shots, 'tablet-768-species.png') });
    assert.equal(errors.length, 0, `tablet errors: ${errors.join('; ')}`);
    await context.close();
    console.log('• tablet 768×1024: mobile menu / atlas / species overflow OK');
  }

  // -------- Small laptop ------------------------------------------------------
  {
    const { context, page, errors } = await openPage(1024, 768, false);
    await go(page, '/');
    await overflowCheck(page, 'laptop home');
    await page.screenshot({ path: join(shots, 'laptop-1024-home.png') });
    assert.equal(await page.locator('.desktop-nav').isVisible(), true);
    await page.locator('.desktop-nav a').filter({ hasText: '图鉴' }).click();
    await page.waitForURL(/\/atlas$/);
    await page.waitForTimeout(650);
    await overflowCheck(page, 'laptop atlas');
    await page.screenshot({ path: join(shots, 'laptop-1024-atlas.png') });
    await page.locator('.desktop-nav a').filter({ hasText: '足迹' }).click();
    await page.waitForURL(/\/map$/);
    await page.waitForTimeout(700);
    await overflowCheck(page, 'laptop map');
    await page.screenshot({ path: join(shots, 'laptop-1024-map.png') });
    assert.equal(errors.length, 0, `laptop errors: ${errors.join('; ')}`);
    await context.close();
    console.log('• laptop 1024×768: desktop nav / atlas / map overflow OK');
  }

  console.log('\nRESPONSIVE CHECKS PASSED');
} catch (err) {
  console.error('\nRESPONSIVE TEST FAILED:', err);
  process.exitCode = 1;
} finally {
  await browser.close();
}
