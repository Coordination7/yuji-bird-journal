// End-to-end smoke test for the desktop Studio workbench at /studio.
// Requires a local test server (STUDIO_ENABLED is on by default for loopback):
//   $env:PORT='4180'; $env:HOST='127.0.0.1'; $env:DATA_DIR='_testdata_main'
//   $env:ADMIN_PASSWORD='yuji-test-admin-2026'; $env:SESSION_SECRET='...'
//   node server/index.mjs
// Then: node scripts/studio-test.mjs
// The test writes site.json overrides through the UI and restores an empty site
// in a finally block. It does not trigger a real GitHub sync.
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import { join } from 'node:path';

const BASE = (process.env.TEST_BASE_URL || 'http://127.0.0.1:4180/').replace(/\/?$/, '/');
const browser = await chromium.launch({
  executablePath: 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  headless: true,
  args: ['--no-sandbox', '--disable-gpu', '--disable-crash-reporter'],
});
const page = await browser.newPage({ viewport: { width: 1440, height: 950 } });
const errors = [];
page.on('pageerror', (err) => errors.push(err.message));
page.on('console', (msg) => {
  if (msg.type() === 'error' && !/status of 401\b/.test(msg.text())) errors.push(msg.text());
});
page.on('dialog', (dialog) => dialog.accept());

const apiContent = async () => (await (await fetch(BASE + 'api/content')).json());
const resetSite = async () =>
  fetch(BASE + 'api/studio/site', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ site: {}, home: { heroRecordId: null, title: '', subtitle: '' } }),
  });
const nav = async (label) => {
  await page.locator('.studio-nav').getByText(label, { exact: true }).click();
  await page.waitForTimeout(650);
};
const saveTop = async () => {
  await page.getByRole('button', { name: '保存更改', exact: true }).first().click();
  await page.waitForTimeout(1500);
};
let checks = 0;
const ok = (cond, message) => {
  assert.ok(cond, message);
  checks += 1;
};
const eq = (actual, expected, message) => {
  assert.equal(actual, expected, message);
  checks += 1;
};

try {
  for (let i = 0; i < 30; i += 1) {
    try {
      if ((await fetch(BASE + 'api/health')).ok) break;
    } catch {
      // Wait for the local test server.
    }
    await new Promise((resolve) => setTimeout(resolve, 400));
  }
  await resetSite();

  await page.goto(BASE + 'studio', { waitUntil: 'networkidle', timeout: 60000 });
  await page.waitForTimeout(900);
  ok((await page.locator('.studio-nav').innerText()).includes('物种词条'), 'studio navigation renders');
  ok((await page.locator('.studio-nav').innerText()).includes('图片与顺序'), 'order navigation renders');
  ok((await page.locator('body').innerText()).includes('概览'), 'studio overview renders');
  const overviewIntro = (await page.locator('.studio-page--overview .studio-page-intro').innerText()).replace(/\s+/g, ' ');
  ok(overviewIntro.includes('工作台概览') && !overviewIntro.includes('把每一次相遇') && !overviewIntro.includes('OVERVIEW'), `overview intro is plain: ${overviewIntro}`);
  ok(!(await page.locator('.studio-topbar').innerText()).includes('STUDIO ·'), 'Studio topbar kicker is localized (no STUDIO · eyebrow)');

  // ---- 1. Species entry override → save → public page → restore default ------
  await nav('物种词条');
  const speciesIntro = (await page.locator('.studio-page-intro').innerText()).replace(/\s+/g, ' ');
  ok(speciesIntro.includes('编辑物种') && !speciesIntro.includes('物种档案与简介') && !speciesIntro.includes('SPECIES ·'), `species intro is plain: ${speciesIntro}`);
  const speciesBody = await page.locator('.studio-page--species').innerText();
  ok(!speciesBody.includes('一次相遇的印象') && !speciesBody.includes('写下识别特征') && !speciesBody.includes('CATALOGUE'), 'species editor hints and kickers are plain');
  await page.locator('.species-list-item').first().click();
  await page.waitForTimeout(450);
  const newDescription = '【Studio E2E】这是用于验证桌面端词条编辑与公开页生效的临时简介。';
  await page.locator('#species-description').fill(newDescription);
  await page.getByRole('button', { name: '保存词条', exact: true }).click();
  await page.waitForTimeout(1500);
  let content = await apiContent();
  eq(content.site.speciesOverrides?.['common-kingfisher']?.description, newDescription, 'species override saved to site.json');
  const speciesPublic = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  await speciesPublic.goto(BASE + 'species/common-kingfisher', { waitUntil: 'networkidle' });
  ok((await speciesPublic.locator('.species-profile').innerText()).includes(newDescription), 'public species page uses overridden description');
  await speciesPublic.close();
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForTimeout(700);
  await nav('物种词条');
  await page.locator('.species-list-item').first().click();
  await page.waitForTimeout(450);
  eq(await page.locator('#species-description').inputValue(), newDescription, 'species override survives reload');
  await page.getByRole('button', { name: '恢复默认', exact: true }).click();
  await page.waitForTimeout(1500);
  content = await apiContent();
  ok(!content.site.speciesOverrides?.['common-kingfisher'], 'restore default clears the species override');

  // ---- 2. Layout: disable marquee + change overview title → save → public ----
  await nav('页面布局');
  await page.getByLabel('启用区块：鸟种名字跑马灯').uncheck();
  await page.locator('#home-overview-title').fill('【Studio E2E】可编辑的图鉴概览');
  await saveTop();
  content = await apiContent();
  eq(content.site.pages.home.blocks.find((b) => b.id === 'marquee')?.enabled, false, 'layout: marquee disabled');
  eq(content.site.pages.home.blocks.find((b) => b.id === 'overview')?.title, '【Studio E2E】可编辑的图鉴概览', 'layout: overview title saved');
  const homePublic = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  await homePublic.goto(BASE, { waitUntil: 'networkidle' });
  await homePublic.waitForTimeout(500);
  eq(await homePublic.locator('.marquee').count(), 0, 'layout: marquee hidden on public home');
  ok((await homePublic.locator('#overview-title').innerText()).includes('可编辑的图鉴概览'), 'layout: title rendered publicly');
  await homePublic.close();

  // ---- 3. Hero slideshow order → save → public carousel ----------------------
  await nav('图片与顺序');
  const orderIntro = (await page.locator('.studio-page-intro').innerText()).replace(/\s+/g, ' ');
  ok(orderIntro.includes('调整顺序与封面') && !orderIntro.includes('安排图片出现的先后') && !orderIntro.includes('MEDIA & ORDER'), `order intro is plain: ${orderIntro}`);
  const addSlides = page.getByRole('button', { name: '加入轮播', exact: true });
  await addSlides.first().click();
  await page.waitForTimeout(250);
  await page.getByRole('button', { name: '加入轮播', exact: true }).first().click();
  await page.waitForTimeout(450);
  await saveTop();
  content = await apiContent();
  ok(content.site.heroSlides.length >= 2, 'order: at least two hero slides saved');
  ok(content.settings.home.heroRecordId === content.site.heroSlides[0], 'order: heroRecordId follows first slide');
  const homeCarousel = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  await homeCarousel.goto(BASE, { waitUntil: 'networkidle' });
  await homeCarousel.waitForTimeout(600);
  ok((await homeCarousel.locator('.hero-carousel').count()) >= 1, 'order: hero carousel renders');
  await homeCarousel.close();
  await resetSite();
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForTimeout(700);

  // ---- 4. Sample photo remark edit (built-in sample override) ---------------
  await nav('照片');
  const photosIntro = (await page.locator('.studio-page-intro').innerText()).replace(/\s+/g, ' ');
  ok(photosIntro.includes('照片与观测记录') && !photosIntro.includes('内置示例与上传照片统一管理') && !photosIntro.includes('COLLECTION ·'), `photos intro is plain: ${photosIntro}`);
  await page.getByRole('button', { name: '编辑' }).first().click();
  await page.locator('.record-modal').waitFor({ state: 'visible', timeout: 15000 });
  await page.waitForTimeout(650);
  if ((await page.locator('#record-note').count()) === 0) {
    await page.locator('.story-toggle').click();
    await page.waitForTimeout(250);
  }
  const remark = '【Studio E2E】示例照片备注：清晨侧逆光，等待约十分钟后俯冲捕鱼。';
  await page.locator('#record-note').fill(remark);
  await page.locator('.record-form button[type="submit"]').click();
  await page.waitForTimeout(1400);
  await saveTop();
  content = await apiContent();
  eq(content.site.sampleOverrides?.['sighting-017']?.note, remark, 'sample override saved to site.json');
  const detailPublic = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  await detailPublic.goto(BASE + 'species/common-kingfisher?photo=sighting-017', { waitUntil: 'networkidle' });
  await detailPublic.locator('.detail-modal').waitFor({ state: 'visible' });
  await detailPublic.waitForTimeout(450);
  ok((await detailPublic.locator('#detail-note').innerText()).includes('【Studio E2E】'), 'sample remark renders in public detail');
  await detailPublic.close();

  // ---- 5. Sync page: GitHub connection card and token fallback --------------
  await nav('同步发布');
  const syncIntro = (await page.locator('.studio-page-intro').innerText()).replace(/\s+/g, ' ');
  ok(syncIntro.includes('同步到 GitHub Pages') && !syncIntro.includes('把本机内容发布到') && !syncIntro.includes('PUBLISH ·'), `sync intro is plain: ${syncIntro}`);
  const syncText = await page.locator('body').innerText();
  ok(syncText.includes('GitHub 连接'), 'sync page renders GitHub card');
  ok(syncText.includes('手动填写 GitHub Token'), 'sync page offers manual token fallback');
  ok((await page.getByRole('button', { name: /一键同步到网页/ }).count()) >= 1, 'sync button is present');
  ok(!syncText.includes('尚未连接 GitHub') || syncText.includes('连接 GitHub'), 'sync page handles unconnected state');

  await resetSite();
  eq(errors.length, 0, `console/page errors during studio flow: ${errors.join('\n')}`);
  console.log(`STUDIO CHECKS PASSED (${checks} assertions)`);
} catch (err) {
  console.error('STUDIO TEST FAILED:', err);
  try {
    await page.screenshot({ path: '_tmp/studio-test-failure.png' });
  } catch {
    // Ignore screenshot failure.
  }
  process.exitCode = 1;
} finally {
  try {
    await resetSite();
  } catch {
    // Best-effort cleanup.
  }
  await browser.close();
}
