// Keyboard accessibility smoke test: combobox Escape handling + modal focus trap.
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';

const browser = await chromium.launch({
  executablePath: 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  headless: true,
  args: ['--no-sandbox', '--disable-gpu', '--disable-crash-reporter'],
});
const BASE = (process.env.TEST_BASE_URL || 'http://127.0.0.1:4173/').replace(/\/?$/, '/');
const ADMIN_PASSWORD = process.env.TEST_ADMIN_PASSWORD || 'yuji-test-admin-2026';
try {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const loginResponse = await context.request.post(`${BASE}api/admin/login`, {
    data: { password: ADMIN_PASSWORD },
  });
  assert.equal(loginResponse.status(), 200, 'keyboard test needs the test admin password');
  const page = await context.newPage();
  await page.goto(BASE, { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  await page.locator('button.header-add').click();
  await page.locator('.record-modal').waitFor();
  await page.locator('.combobox-toggle').click();
  await page.locator('#record-species').focus();
  assert.equal(await page.locator('#record-species').getAttribute('aria-expanded'), 'true');

  await page.keyboard.press('Escape');
  await page.waitForTimeout(100);
  assert.equal(await page.locator('.record-modal').count(), 1, 'Escape should only close the species dropdown first');
  assert.equal(await page.locator('#record-species').getAttribute('aria-expanded'), 'false');
  console.log('• Escape closes the species dropdown without closing the record form');

  for (let i = 0; i < 45; i++) await page.keyboard.press('Tab');
  const inside = await page.evaluate(() => Boolean(document.activeElement?.closest('.record-modal')));
  assert.equal(inside, true, 'focus trap should keep Tab focus inside the dialog');
  console.log('• Tab focus trap keeps focus inside the record modal');

  await page.keyboard.press('Escape');
  await page.waitForTimeout(120);
  if (await page.locator('.record-modal').count()) {
    // If Tab focus happened to reopen the dropdown last, the first Escape closed only it.
    await page.keyboard.press('Escape');
  }
  await page.locator('.record-modal').waitFor({ state: 'detached' });
  console.log('• Escape closes the record form once the dropdown is closed');
  console.log('\nKEYBOARD CHECKS PASSED');
} finally {
  await browser.close();
}
