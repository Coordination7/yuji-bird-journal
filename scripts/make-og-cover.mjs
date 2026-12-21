// Capture a clean social share cover from the live homepage hero.
import { chromium } from 'playwright-core';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdir } from 'node:fs/promises';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
await mkdir(join(root, '_shots'), { recursive: true });
const BASE = (process.env.TEST_BASE_URL || 'http://127.0.0.1:4173/').replace(/\/?$/, '/');
const run = promisify(execFile);
const browser = await chromium.launch({
  executablePath: 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  headless: true,
  args: ['--no-sandbox', '--disable-gpu', '--disable-crash-reporter'],
});
const context = await browser.newContext({ viewport: { width: 1440, height: 760 }, deviceScaleFactor: 1 });
const page = await context.newPage();
await page.goto(BASE, { waitUntil: 'networkidle', timeout: 45000 });
await page.evaluate(() => document.fonts.ready);
await page.waitForTimeout(1000);
await page.screenshot({
  path: join(root, '_shots', 'og-raw.png'),
  clip: { x: 0, y: 0, width: 1440, height: 756 },
});
await browser.close();
const py = 'C:\\Users\\M3mori7\\.dsh\\dsh-runtimes\\dsh-primary-runtime\\dependencies\\python\\python.exe';
const code = [
  "from PIL import Image",
  "im = Image.open(r'" + join(root, '_shots', 'og-raw.png') + "').convert('RGB')",
  "im = im.resize((1200, 630), Image.Resampling.LANCZOS)",
  "im.save(r'" + join(root, 'public', 'og-cover.jpg') + "', 'JPEG', quality=88, optimize=True)",
].join('\n');
const res = await run(py, ['-c', code]);
if (res.stderr) console.log(res.stderr);
console.log('og cover written');
