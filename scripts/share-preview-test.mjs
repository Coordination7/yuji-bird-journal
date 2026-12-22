// Self-contained E2E for the share-card preview dialog, redesigned share card
// and slimmed SightingDetail copy (2026-12-22 approval round, share-ui).
//
//   node _tmp/share-preview-test.mjs
//     → builds into _tmp/dist_share (never touches dist/), recreates
//       _testdata_share, starts an isolated server on 4189 and stops it again.
//   node _tmp/share-preview-test.mjs --no-build   (reuse _tmp/dist_share)
//   node _tmp/share-preview-test.mjs --reuse      (use an already running 4189
//                                                   with a fresh _testdata_share)
//
// It never calls a sync endpoint, never pushes, and never touches data/, dist/,
// release/, AppData, _previewdata_gear or public content.
import { chromium } from 'playwright-core';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { copyFile, mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..');
const TMP = join(ROOT, '_tmp');
const SHOTS = join(ROOT, '_tmp', 'share-before-after');
const DOWNLOADS = join(ROOT, '_tmp', 'share-download');
const DIST = join(ROOT, '_tmp', 'dist_share');
const DATA_DIR = '_testdata_share';
const PORT = 4189;
const ORIGIN = `http://127.0.0.1:${PORT}`;
const BASE = `${ORIGIN}/`;
const ADMIN_PASSWORD = 'yuji-test-admin-2026';
const SESSION_SECRET = 'share-preview-test-session-secret-2026-12-22-000000';
const FIXTURE = join(ROOT, 'tests', 'fixtures', 'test-kingfisher-exif.jpg');
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const SAMPLE_DETAIL = `${BASE}species/common-kingfisher?photo=sighting-017`;

const flags = new Set(process.argv.slice(2));
const REUSE = flags.has('--reuse');
const SKIP_BUILD = REUSE || flags.has('--no-build');

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
let checks = 0;
const failures = [];
function check(name, condition, detail = '') {
  checks += 1;
  if (condition) {
    console.log(`  PASS  ${name}`);
  } else {
    failures.push(name);
    console.log(`  FAIL  ${name}${detail ? `  :: ${detail}` : ''}`);
  }
}
function eq(name, actual, expected) {
  const same =
    Object.is(actual, expected) ||
    (actual && expected && typeof actual === 'object' && JSON.stringify(actual) === JSON.stringify(expected));
  check(name, same, `got ${JSON.stringify(actual)}, expected ${JSON.stringify(expected)}`);
}
function includes(name, haystack, needle) {
  const text = String(haystack);
  check(name, text.includes(needle), `missing ${JSON.stringify(needle)} in ${JSON.stringify(text.slice(0, 180))}`);
}
function excludes(name, haystack, needle) {
  const text = String(haystack);
  check(name, !text.includes(needle), `unexpected ${JSON.stringify(needle)}`);
}
function section(title) {
  console.log(`\n===== ${title} =====`);
}

// ----------------------------------------------------------------------------
// Build + isolated server lifecycle
// ----------------------------------------------------------------------------
let serverProc = null;
let serverLog = '';
function stopServer() {
  if (!serverProc) return;
  const child = serverProc;
  serverProc = null;
  if (child.exitCode !== null) return;
  try {
    child.kill();
  } catch {
    /* already gone */
  }
}
async function stopServerAndWait() {
  if (!serverProc) return;
  const child = serverProc;
  const exited = once(child, 'exit').catch(() => undefined);
  stopServer();
  await Promise.race([exited, sleep(4000)]);
  if (child.exitCode === null) {
    try {
      child.kill('SIGKILL');
    } catch {
      /* ignore */
    }
  }
}
async function waitForHealth(timeoutMs = 30000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    if (serverProc && serverProc.exitCode !== null) {
      throw new Error(`4189 server exited early (code ${serverProc.exitCode}).\n${serverLog.slice(-2500)}`);
    }
    try {
      const res = await fetch(`${BASE}api/health`, { signal: AbortSignal.timeout(1200) });
      if (res.ok) return;
    } catch {
      /* not up yet */
    }
    await sleep(250);
  }
  throw new Error(`4189 server did not become healthy.\n${serverLog.slice(-2500)}`);
}

if (!REUSE) {
  // Refuse to clobber an unrelated server on our test port.
  try {
    const probe = await fetch(`${BASE}api/health`, { signal: AbortSignal.timeout(800) });
    if (probe.ok) {
      throw new Error(
        `Port ${PORT} is already serving. Stop that server first (or use --reuse against a fresh ${DATA_DIR}).`,
      );
    }
  } catch (err) {
    if (String(err.message).includes('already serving')) throw err;
    /* connection refused → free */
  }
}

if (!SKIP_BUILD) {
  section('vite build → _tmp/dist_share (isolated)');
  const viteBin = join(ROOT, 'node_modules', 'vite', 'bin', 'vite.js');
  const result = spawnSync(
    process.execPath,
    [viteBin, 'build', '--outDir', '_tmp/dist_share', '--emptyOutDir'],
    { cwd: ROOT, stdio: 'inherit' },
  );
  if (result.status !== 0) {
    console.error('vite build to _tmp/dist_share failed — aborting.');
    process.exit(1);
  }
}

if (!REUSE) {
  rmSync(join(ROOT, DATA_DIR), { recursive: true, force: true });
  mkdirSync(join(ROOT, DATA_DIR), { recursive: true });
  serverProc = spawn(process.execPath, [join(ROOT, 'server', 'index.mjs'), '--port', String(PORT)], {
    cwd: ROOT,
    env: {
      ...process.env,
      PORT: String(PORT),
      HOST: '127.0.0.1',
      DATA_DIR,
      DIST_DIR: '_tmp/dist_share',
      ADMIN_PASSWORD,
      SESSION_SECRET,
      STUDIO_ENABLED: '1',
      // No real publishing credentials for this isolated server.
      GITHUB_TOKEN: '',
      STUDIO_GITHUB_TOKEN: '',
      GITHUB_OWNER: '',
      GITHUB_REPO: '',
      GITHUB_BRANCH: '',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true,
  });
  serverProc.stdout.on('data', (chunk) => {
    serverLog += String(chunk);
  });
  serverProc.stderr.on('data', (chunk) => {
    serverLog += String(chunk);
  });
  await waitForHealth();
  await writeFile(join(TMP, 'share-preview-server.log'), serverLog, 'utf8');
  console.log(`• 4189 isolated server is healthy (DATA_DIR=${DATA_DIR}, DIST_DIR=_tmp/dist_share)`);
} else {
  await waitForHealth(3000);
  console.log('• --reuse: using the already running 4189 server');
}

await mkdir(SHOTS, { recursive: true });
await mkdir(DOWNLOADS, { recursive: true });

// Snapshot the old card/detail screenshots once for the before/after folder.
const beforeCard = join(SHOTS, 'before-share-card.png');
const beforeDetail = join(SHOTS, 'before-detail.png');
if (!existsSync(beforeCard)) {
  const previous = join(ROOT, '_shots', 'downloads', 'visitor-share-card.png');
  if (existsSync(previous)) await copyFile(previous, beforeCard);
}
if (!existsSync(beforeDetail)) {
  const previous = join(ROOT, '_tmp', 'redesign-before', 'before-detail.png');
  if (existsSync(previous)) await copyFile(previous, beforeDetail);
}

// ----------------------------------------------------------------------------
// Helpers
// ----------------------------------------------------------------------------
const SOURCE = {
  card: readFileSync(join(ROOT, 'src', 'lib', 'shareCard.ts'), 'utf8'),
  detail: readFileSync(join(ROOT, 'src', 'components', 'SightingDetail.tsx'), 'utf8'),
  modal: readFileSync(join(ROOT, 'src', 'components', 'SharePreviewModal.tsx'), 'utf8'),
  previewCss: readFileSync(join(ROOT, 'src', 'components', 'SharePreviewModal.css'), 'utf8'),
  css: readFileSync(join(ROOT, 'src', 'styles', 'index.css'), 'utf8'),
};
const DETAIL_CSS = SOURCE.css.slice(
  SOURCE.css.indexOf('   Sighting detail'),
  SOURCE.css.indexOf('   Species detail'),
);

function watchPage(page, label) {
  const state = { label, errors: [], downloads: [], requests: [] };
  page.on('console', (msg) => {
    if (msg.type() === 'error') state.errors.push(`[console] ${msg.text()}`);
  });
  page.on('pageerror', (err) => state.errors.push(`[pageerror] ${err.message}`));
  page.on('download', (download) => state.downloads.push(download));
  page.on('request', (req) => {
    const url = req.url();
    if (url.includes('/api/') || url.includes('api.github.com')) {
      state.requests.push(`${req.method()} ${url}`);
    }
  });
  page.on('requestfailed', (req) => {
    if (req.url().includes('favicon')) return;
    if (req.failure()?.errorText === 'net::ERR_ABORTED') return;
    state.errors.push(`[requestfailed] ${req.url()} :: ${req.failure()?.errorText}`);
  });
  return state;
}

const shot = async (page, name, pause = 420) => {
  await page.waitForTimeout(pause);
  await page.screenshot({ path: join(SHOTS, name) });
};
const waitDetail = async (page) => {
  await page.locator('.detail-modal').waitFor({ state: 'visible', timeout: 20000 });
  await page.waitForFunction(
    () => {
      const img = document.querySelector('.detail-photo');
      return img instanceof HTMLImageElement && img.complete && img.naturalWidth > 0;
    },
    null,
    { timeout: 20000 },
  );
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(350);
};
const waitPreviewImage = (page) =>
  page.waitForFunction(
    () => {
      const img = document.querySelector('.share-preview-image');
      return img instanceof HTMLImageElement && img.complete && img.naturalWidth > 0;
    },
    null,
    { timeout: 30000 },
  );
const waitPreviewClosed = (page) =>
  page.locator('.share-preview-panel').waitFor({ state: 'detached', timeout: 10000 });
const waitFocus = (page, selector, timeout = 3000) =>
  page.waitForFunction(
    (sel) => document.activeElement instanceof HTMLElement && document.activeElement.matches(sel),
    selector,
    { timeout },
  );
const openPreview = async (page) => {
  await page.locator('.detail-actions button').filter({ hasText: '生成分享卡片' }).click();
  await page.locator('.share-preview-panel').waitFor({ state: 'visible', timeout: 10000 });
};
const previewSnapshot = (page) =>
  page.evaluate(() => {
    const overlay = document.querySelector('.share-preview');
    const panel = document.querySelector('.share-preview-panel');
    const detailOverlay = document.querySelector('.detail-modal')?.closest('.overlay');
    const img = document.querySelector('.share-preview-image');
    const active = document.activeElement;
    return {
      overlay: !!overlay,
      panel: !!panel,
      role: panel?.getAttribute('role'),
      ariaModal: panel?.getAttribute('aria-modal'),
      labelledBy: panel?.getAttribute('aria-labelledby'),
      title: document.querySelector('#share-preview-title')?.textContent?.trim(),
      meta: document.querySelector('#share-preview-meta')?.textContent?.trim(),
      description: document.querySelector('.share-preview')?.textContent ?? '',
      imageSrc: img?.getAttribute('src') ?? '',
      naturalWidth: img?.naturalWidth ?? 0,
      naturalHeight: img?.naturalHeight ?? 0,
      imageBox: img ? { w: img.getBoundingClientRect().width, h: img.getBoundingClientRect().height } : null,
      detailInert: detailOverlay?.hasAttribute('inert') ?? false,
      detailAriaHidden: detailOverlay?.getAttribute('aria-hidden'),
      zPreview: Number(getComputedStyle(overlay).zIndex),
      zDetail: Number(getComputedStyle(detailOverlay).zIndex),
      activeClass: active instanceof HTMLElement ? active.className : '',
      activeInside: !!active?.closest('.share-preview-panel'),
      bodyOverflow: getComputedStyle(document.body).overflow,
      pageOverflow: document.documentElement.scrollWidth - window.innerWidth,
    };
  });
const activeInsidePreview = (page) =>
  page.evaluate(() => {
    const active = document.activeElement;
    const panel = document.querySelector('.share-preview-panel');
    return !!active && !!panel && panel.contains(active);
  });
const wasRevoked = (page, url) =>
  page.evaluate((target) => Array.isArray(window.__revokedObjectUrls) && window.__revokedObjectUrls.includes(target), url);

function readPngMeta(buf) {
  return {
    signature: buf.subarray(0, 8).toString('hex'),
    width: buf.readUInt32BE(16),
    height: buf.readUInt32BE(20),
    bitDepth: buf[24],
    colorType: buf[25],
    bytes: buf.length,
  };
}
async function saveDownload(download, filename) {
  const target = join(DOWNLOADS, filename);
  await download.saveAs(target);
  return target;
}
async function analyseCardPixels(page, pngBuffer) {
  const b64 = pngBuffer.toString('base64');
  return page.evaluate(async (data) => {
    const img = new Image();
    img.src = `data:image/png;base64,${data}`;
    await img.decode();
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, 0, 0);
    const px = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    let terracotta = 0;
    let pine = 0;
    for (let i = 0; i < px.length; i += 4) {
      const r = px[i];
      const g = px[i + 1];
      const b = px[i + 2];
      if (r === 216 && g === 101 && b === 67) terracotta += 1; // restored terracotta #d86543
      if (r === 24 && g === 58 && b === 49) pine += 1; // restored deep pine #183a31
    }
    const at = (x, y) => {
      const i = (y * canvas.width + x) * 4;
      return [px[i], px[i + 1], px[i + 2]];
    };
    return {
      width: canvas.width,
      height: canvas.height,
      cornerTL: at(0, 0),
      cornerBR: at(canvas.width - 1, canvas.height - 1),
      tagPixel: at(70, 150),
      stripPixel: at(72, 1250),
      terracotta,
      pine,
    };
  }, b64);
}

const browser = await chromium.launch({
  executablePath: EDGE,
  headless: true,
  args: ['--no-sandbox', '--disable-gpu', '--disable-crash-reporter'],
});

const pageStates = [];
let visitorContext;
let visitor;
let adminContext;
let admin;
let mobileContext;
let mobile;

try {
  // ==========================================================================
  // 0. Source audit — warm art restored, new plain copy + preview kept
  // ==========================================================================
  section('0. Share-card / detail warm-art + copy source audit');
  check('shareCard.ts keeps buildShareCard(record, species, photoUrl)', /export async function buildShareCard\(\s*record: SightingRecord,\s*species: BirdSpecies,\s*photoUrl: string,\s*\): Promise<Blob>/.test(SOURCE.card));
  check('shareCard.ts exports shareCardFilename + triggerShareCardDownload', SOURCE.card.includes('export function shareCardFilename') && SOURCE.card.includes('export function triggerShareCardDownload'));
  for (const banned of ['循着羽迹', '与飞鸟相遇', 'WHERE FEATHERS LEAVE A TRACE', 'FIELD NOTES', 'YUJI', 'SHUTTER', 'APERTURE', 'FOCAL', '生态类群', '鸣禽', '涉禽', '游禽', '猛禽', '攀禽', '陆禽']) {
    excludes(`shareCard.ts has no old copy: ${banned}`, SOURCE.card, banned);
  }
  excludes('shareCard.ts does not fall back to species.group', SOURCE.card, 'species.group');
  includes('shareCard.ts labels species.order', SOURCE.card, 'species.order');
  includes('shareCard.ts restores cream paper #f4efe5', SOURCE.card, "'#f4efe5'");
  includes('shareCard.ts restores ink #172a24', SOURCE.card, "'#172a24'");
  includes('shareCard.ts restores pine #183a31', SOURCE.card, "'#183a31'");
  includes('shareCard.ts restores terracotta #d86543', SOURCE.card, "'#d86543'");
  includes('shareCard.ts restores cream text #f5efdf', SOURCE.card, "'#f5efdf'");
  for (const quietHex of ['#f5f3ee', '#171c19', '#1d3b32']) {
    excludes(`shareCard.ts retired the Quiet Gallery colour ${quietHex}`, SOURCE.card, quietHex);
  }
  includes('shareCard.ts restores the outer warm frame', SOURCE.card, 'ctx.strokeRect(28, 28, W - 56, H - 56)');
  includes('shareCard.ts restores the terracotta taxon tab', SOURCE.card, 'roundRect(ctx, 60, 136, 128, 38, 0)');
  includes('shareCard.ts restores the deep-pine exposure strip', SOURCE.card, 'roundRect(ctx, 60, 1160, 1080, 152, 22)');
  includes('shareCard.ts keeps the quiet footer 私人观鸟图鉴', SOURCE.card, '私人观鸟图鉴');
  includes('shareCard.ts keeps the 观鸟图鉴 wordmark', SOURCE.card, '观鸟图鉴');
  includes('shareCard.ts keeps catalogue number / date in the header', SOURCE.card, 'No. ${record.catalogNo}  /  ${formatDateDot(record.date)}');
  includes('shareCard.ts keeps the gear line', SOURCE.card, 'const gearLine = [');
  includes('shareCard.ts keeps camera / lens metadata', SOURCE.card, 'exif.camera');
  includes('shareCard.ts keeps the old file-size detail', SOURCE.card, 'formatFileSize(exif.fileSize)');
  includes('shareCard.ts still waits for fonts', SOURCE.card, 'document.fonts');
  includes('shareCard.ts still exports PNG via toBlob', SOURCE.card, "}, 'image/png')");
  includes('SightingDetail uses buildShareCard, not downloadShareCard', SOURCE.detail, 'buildShareCard(record, species, urls.full)');
  excludes('SightingDetail no longer calls downloadShareCard', SOURCE.detail, 'downloadShareCard');
  excludes('SightingDetail no longer auto-downloads from handleCard', SOURCE.detail, '正在下载 PNG 图片');
  includes('SightingDetail renders SharePreviewModal', SOURCE.detail, '<SharePreviewModal');
  includes('SightingDetail guards arrow keys while the preview is open', SOURCE.detail, 'if (previewOpen) return;');
  includes('SightingDetail revokes the preview object URL', SOURCE.detail, 'URL.revokeObjectURL');
  includes('SharePreviewModal is a portal', SOURCE.modal, 'createPortal(');
  includes('SharePreviewModal has role=dialog / aria-modal', SOURCE.modal, 'aria-modal="true"');
  includes('SharePreviewModal marks the detail overlay inert', SOURCE.modal, "setAttribute('inert', '')");
  includes('SharePreviewModal uses capture-phase key handling', SOURCE.modal, "addEventListener('keydown', handleKeyDown, true)");
  includes('SharePreviewModal.css: warm preview paper', SOURCE.previewCss, '--sp-paper: #f6f1e7');
  includes('SharePreviewModal.css: warm pine primary button', SOURCE.previewCss, '--sp-pine: #183a31');
  includes('SharePreviewModal.css: terracotta accent for kicker/focus', SOURCE.previewCss, '--sp-accent: #bd5433');
  check('detail CSS: Sighting detail block found for audit', DETAIL_CSS.length > 5000, `${DETAIL_CSS.length} chars`);
  for (const oldWarm of ['215, 104, 68', '189, 84, 51', '#e7b695', '#8a5f38', '#d76844']) {
    includes(`detail CSS restores old warm accent: ${oldWarm}`, DETAIL_CSS, oldWarm);
  }
  includes('detail CSS: restored .detail-exif-kicker block', DETAIL_CSS, '.detail-exif-kicker');
  includes('detail CSS: restored .detail-exif-stamp block', DETAIL_CSS, '.detail-exif-stamp');
  check('detail CSS: .detail-exif paints the old dark pine block again', /\.detail-exif \{[\s\S]*?background: var\(--pine\);/.test(DETAIL_CSS));
  check('detail CSS: .detail-exif paper-white override removed', !/\.detail-exif \{[\s\S]*?background: var\(--paper\);/.test(DETAIL_CSS));
  includes('detail CSS: scoped old terracotta token on .detail-modal', DETAIL_CSS, '--accent: #d76844;');
  includes('detail CSS: scoped old cream token on .detail-modal', DETAIL_CSS, '--cream: #f6f0e2;');
  includes('detail CSS: scoped old pine token on .detail-modal', DETAIL_CSS, '--pine: #183a31;');

  // ==========================================================================
  // 1. Visitor: open a built-in sample detail
  // ==========================================================================
  section('1. Visitor sample detail + copy slimming');
  visitorContext = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
  await visitorContext.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: ORIGIN });
  visitor = await visitorContext.newPage();
  const vState = watchPage(visitor, 'visitor');
  pageStates.push(vState);
  // Record every URL.revokeObjectURL call so we can assert preview URL cleanup
  // without fetching a dead blob URL (which would log an expected network error).
  await visitor.addInitScript(() => {
    window.__revokedObjectUrls = [];
    const originalRevoke = URL.revokeObjectURL.bind(URL);
    URL.revokeObjectURL = (url) => {
      try {
        window.__revokedObjectUrls.push(String(url));
      } catch {
        /* ignore */
      }
      return originalRevoke(url);
    };
  });

  await visitor.goto(SAMPLE_DETAIL, { waitUntil: 'networkidle', timeout: 45000 });
  await waitDetail(visitor);
  const detailText = await visitor.locator('.detail-modal').innerText();
  excludes('detail: old owner poetic line removed', detailText, '这张照片已收进图鉴');
  excludes('detail: old owner line "可随时修改或删除" removed', detailText, '可随时修改或删除');
  excludes('detail: old sensitive long sentence removed', detailText, '为保护敏感鸟种');
  includes('detail: short remark heading kept', detailText, '备注');
  includes('detail: shooting parameters kept', detailText, '拍摄参数');
  includes('detail: location section kept', detailText, '拍摄地点');
  includes('detail: copy-link action kept', detailText, '复制照片链接');
  includes('detail: original-image action kept', detailText, '查看原图');
  includes('detail: map action kept', detailText, '地图中查看');
  includes('detail: share action kept', detailText, '生成分享卡片');
  includes('detail: species archive link kept', detailText, '图鉴档案');
  includes('detail: taxonomy pill kept', detailText, '佛法僧目 · 翠鸟科');
  excludes('detail: no 生态类群 pill', detailText, '生态类群');
  eq('detail: no admin owner block for visitor/sample', await visitor.locator('.detail-owner').count(), 0);
  eq('detail: three detail actions present', await visitor.locator('.detail-actions .btn').count(), 3);
  eq('detail: download has not fired before preview', vState.downloads.length, 0);
  eq('detail: no share preview is open yet', await visitor.locator('.share-preview').count(), 0);
  await shot(visitor, 'after-final-detail.png');

  // ---- EXIF panel: warm dark pine block restored, all data + expand kept ----
  section('1b. Restored warm EXIF panel (deep pine / cream / terracotta, all data + expand kept)');
  const exifCollapsed = await visitor.locator('.detail-exif').innerText();
  for (const value of ['1/2000 s', 'f/4', '800', '600 mm', 'Nikon Z8', 'NIKKOR Z 600mm f/4 TC VR S', '机身', '镜头']) {
    includes(`exif: keeps ${value}`, exifCollapsed, value);
  }
  eq('exif: full-parameter list collapsed by default', await visitor.locator('.detail-exif-list--more').count(), 0);
  eq('exif: toggle starts aria-expanded=false', await visitor.locator('.detail-exif-toggle').getAttribute('aria-expanded'), 'false');
  const exifStyle = await visitor.evaluate(() => {
    const el = document.querySelector('.detail-exif');
    const cs = getComputedStyle(el);
    const hero = getComputedStyle(document.querySelector('.detail-exif-hero'));
    const heroVal = getComputedStyle(document.querySelector('.detail-exif-hero strong'));
    const heroLabel = getComputedStyle(document.querySelector('.detail-exif-hero span'));
    const h3 = getComputedStyle(document.querySelector('.detail-exif-head h3'));
    const dt = getComputedStyle(document.querySelector('.detail-exif-list dt'));
    const dd = getComputedStyle(document.querySelector('.detail-exif-list dd'));
    const toggle = getComputedStyle(document.querySelector('.detail-exif-toggle'));
    const archive = getComputedStyle(document.querySelector('.detail-species-link'));
    return {
      bg: cs.backgroundColor,
      color: cs.color,
      borderWidth: cs.borderTopWidth,
      radius: cs.borderRadius,
      shadow: cs.boxShadow,
      heroBg: hero.backgroundColor,
      heroBorderTop: hero.borderTopWidth,
      heroBorderColor: hero.borderTopColor,
      heroVal: heroVal.color,
      heroLabel: heroLabel.color,
      h3: h3.color,
      dt: dt.color,
      dd: dd.color,
      toggle: toggle.color,
      archiveColor: archive.color,
      archiveBorder: archive.borderBottomColor,
    };
  });
  eq('exif style: restored deep-pine block #183a31', exifStyle.bg, 'rgb(24, 58, 49)');
  eq('exif style: restored cream body text #f6f0e2', exifStyle.color, 'rgb(246, 240, 226)');
  eq('exif style: borderless warm panel (no paper hairline box)', exifStyle.borderWidth, '0px');
  eq('exif style: restored 18px rounded panel', exifStyle.radius, '18px');
  check('exif style: warm green-tinted shadow restored', exifStyle.shadow !== 'none' && exifStyle.shadow.includes('18px'), exifStyle.shadow);
  eq('exif style: hero strip has the cream 6% fill again', exifStyle.heroBg, 'rgba(246, 240, 226, 0.06)');
  eq('exif style: hero strip top border 1px', exifStyle.heroBorderTop, '1px');
  includes('exif style: hero border is the warm cream hairline', exifStyle.heroBorderColor, '246, 240, 226');
  eq('exif style: hero values cream', exifStyle.heroVal, 'rgb(246, 240, 226)');
  eq('exif style: hero labels cream at 50%', exifStyle.heroLabel, 'rgba(246, 240, 226, 0.5)');
  eq('exif style: section title cream', exifStyle.h3, 'rgb(246, 240, 226)');
  eq('exif style: list dt cream at 48%', exifStyle.dt, 'rgba(246, 240, 226, 0.48)');
  eq('exif style: list dd cream at 90%', exifStyle.dd, 'rgba(246, 240, 226, 0.9)');
  eq('exif style: toggle cream at 68%', exifStyle.toggle, 'rgba(246, 240, 226, 0.68)');
  check('exif style: the Quiet Gallery paper panel is gone', exifStyle.bg !== 'rgb(245, 243, 238)');
  eq('detail style: 图鉴档案 link is terracotta accent-strong', exifStyle.archiveColor, 'rgb(189, 84, 51)');
  includes('detail style: archive link underline uses the old terracotta hairline', exifStyle.archiveBorder, '189, 84, 51');

  await visitor.locator('.detail-exif').scrollIntoViewIfNeeded();
  await visitor.waitForTimeout(250);
  await shot(visitor, 'after-final-detail-exif.png', 100);
  await visitor.locator('.detail-exif-toggle').click();
  await visitor.locator('.detail-exif-list--more').waitFor({ state: 'visible', timeout: 5000 });
  eq('exif: toggle aria-expanded=true after expand', await visitor.locator('.detail-exif-toggle').getAttribute('aria-expanded'), 'true');
  includes('exif: expanded toggle label 收起完整参数', await visitor.locator('.detail-exif-toggle').innerText(), '收起完整参数');
  eq('exif: expanded list has 7 extra rows', await visitor.locator('.detail-exif-list--more > div').count(), 7);
  const exifExpanded = await visitor.locator('.detail-exif').innerText();
  for (const value of ['对焦模式', '等效焦距', '像素尺寸', '像素总量', '文件大小', '拍摄时间', '后期软件']) {
    includes(`exif expanded: keeps ${value}`, exifExpanded, value);
  }
  await visitor.waitForTimeout(200);
  await shot(visitor, 'after-final-detail-exif-expanded.png', 100);
  await visitor.locator('.detail-exif-toggle').click();
  await visitor.locator('.detail-exif-list--more').waitFor({ state: 'detached', timeout: 5000 });
  eq('exif: toggle collapses again', await visitor.locator('.detail-exif-toggle').getAttribute('aria-expanded'), 'false');
  includes('exif: collapsed label 展开完整参数', await visitor.locator('.detail-exif-toggle').innerText(), '展开完整参数');
  await visitor.locator('.detail-content').evaluate((el) => el.scrollTo({ top: 0 }));
  await visitor.waitForTimeout(200);

  // Favourite toggle still works and flashes the old terracotta accent again.
  await visitor.locator('.detail-fav').click();
  await visitor.waitForTimeout(360);
  const favStyle = await visitor.evaluate(() => {
    const el = document.querySelector('.detail-fav');
    const cs = getComputedStyle(el);
    return { pressed: el.getAttribute('aria-pressed'), bg: cs.backgroundColor, color: cs.color, border: cs.borderColor };
  });
  eq('detail: favourite toggles on', favStyle.pressed, 'true');
  eq('detail: active favourite uses the old terracotta tint', favStyle.bg, 'rgba(215, 104, 68, 0.1)');
  eq('detail: active favourite text is accent-strong', favStyle.color, 'rgb(189, 84, 51)');
  check('detail: active favourite border is the old terracotta hairline', favStyle.border.includes('215, 104, 68'), favStyle.border);
  await visitor.locator('.detail-fav').click();
  await visitor.waitForTimeout(300);
  eq('detail: favourite toggles off again', await visitor.locator('.detail-fav').getAttribute('aria-pressed'), 'false');
  // ==========================================================================
  // 2. Slow generation → preview dialog with loading, then image
  // ==========================================================================
  section('2. Generate → preview dialog (loading → 4:5 image), never auto-download');
  await visitor.evaluate(() => {
    const Orig = window.Image;
    window.__origImage = Orig;
    window.Image = function (...args) {
      const img = new Orig(...args);
      const desc = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'src');
      if (desc && desc.set && desc.get) {
        Object.defineProperty(img, 'src', {
          configurable: true,
          get() {
            return desc.get.call(img);
          },
          set(value) {
            setTimeout(() => desc.set.call(img, value), 750);
          },
        });
      }
      return img;
    };
  });
  await openPreview(visitor);
  eq('preview: dialog opens immediately after click', await visitor.locator('.share-preview-panel').isVisible(), true);
  eq('preview: data-state is loading', await visitor.locator('.share-preview').getAttribute('data-state'), 'loading');
  eq('preview: loading skeleton is visible', await visitor.locator('.share-preview-loading').isVisible(), true);
  includes('preview: loading text visible', await visitor.locator('.share-preview-loading').innerText(), '正在生成卡片');
  eq('preview: download disabled while loading', await visitor.locator('.share-preview-download').isDisabled(), true);
  includes('preview: trigger shows busy label', await visitor.locator('.detail-actions .btn-dark').innerText(), '正在生成卡片');
  eq('preview: still zero downloads while loading', vState.downloads.length, 0);
  await visitor.waitForTimeout(90);
  eq('preview: focus lands on the close button', await visitor.evaluate(() => document.activeElement?.classList.contains('share-preview-close')), true);

  await waitPreviewImage(visitor);
  await visitor.evaluate(() => {
    window.Image = window.__origImage;
    delete window.__origImage;
  });
  await visitor.waitForTimeout(250);
  const p1 = await previewSnapshot(visitor);
  eq('preview: dialog role', p1.role, 'dialog');
  eq('preview: aria-modal', p1.ariaModal, 'true');
  eq('preview: labelled by share-preview-title', p1.labelledBy, 'share-preview-title');
  eq('preview: title is 分享卡片预览', p1.title, '分享卡片预览');
  eq('preview: dimension hint', p1.meta, '1200 × 1500 · PNG');
  includes('preview: download button labelled 下载 PNG', p1.description, '下载 PNG');
  includes('preview: close button labelled 关闭', p1.description, '关闭');
  includes('preview: image src is an object URL', p1.imageSrc, 'blob:');
  eq('preview: natural image size 1200×1500', [p1.naturalWidth, p1.naturalHeight], [1200, 1500]);
  check('preview: rendered image keeps 4:5 ratio', p1.imageBox && Math.abs(p1.imageBox.w / p1.imageBox.h - 0.8) < 0.01, JSON.stringify(p1.imageBox));
  check('preview: rendered image height ≤ 760px', p1.imageBox && p1.imageBox.h <= 760.5, JSON.stringify(p1.imageBox));
  check('preview: rendered image fits the viewport', p1.imageBox && p1.imageBox.h <= 1000 && p1.imageBox.w <= 1440, JSON.stringify(p1.imageBox));
  eq('preview: detail overlay is inert', p1.detailInert, true);
  eq('preview: detail overlay aria-hidden', p1.detailAriaHidden, 'true');
  check('preview: z-index is above the detail modal', p1.zPreview > p1.zDetail, `${p1.zPreview} vs ${p1.zDetail}`);
  eq('preview: body scroll remains locked', p1.bodyOverflow, 'hidden');
  eq('preview: no horizontal page overflow', p1.pageOverflow, 0);
  for (const banned of ['循着羽迹', '与飞鸟相遇', 'WHERE FEATHERS', 'FIELD NOTES', '生态类群', '鸣禽', '正在下载 PNG']) {
    excludes(`preview DOM has no old copy: ${banned}`, p1.description, banned);
  }
  eq('preview: still zero downloads after image appears', vState.downloads.length, 0);
  const toastText1 = (await visitor.locator('.toast').allInnerTexts()).join(' ');
  excludes('preview: no "downloading" toast', toastText1, '下载');
  await shot(visitor, 'after-final-preview-desktop.png', 250);

  // Tab trap: focus cycles inside the preview only.
  const tabClasses = [];
  for (let i = 0; i < 5; i += 1) {
    await visitor.keyboard.press('Tab');
    tabClasses.push(await visitor.evaluate(() => (document.activeElement instanceof HTMLElement ? document.activeElement.className : '')));
    check(`preview: Tab #${i + 1} stays inside the dialog`, await activeInsidePreview(visitor));
  }
  check(
    'preview: Tab cycles through download / close / X',
    tabClasses.some((c) => c.includes('share-preview-download')) &&
      tabClasses.some((c) => c.includes('share-preview-close')) &&
      tabClasses.some((c) => c.includes('share-preview-x')),
    JSON.stringify(tabClasses),
  );
  await visitor.keyboard.press('Escape'); // close here, then reopen for the X-button walk-through
  await waitPreviewClosed(visitor);
  check('preview: ESC closed only the preview, detail stays', await visitor.locator('.detail-modal').isVisible());
  await waitFocus(visitor, '.detail-actions .btn-dark');
  check('preview: focus restored to the generate button after ESC', true);

  // Reopen (normal generation) for the full interaction pass.
  await openPreview(visitor);
  await waitPreviewImage(visitor);
  await visitor.waitForTimeout(300);
  const p2 = await previewSnapshot(visitor);
  check('preview: each open creates a fresh object URL', p2.imageSrc.startsWith('blob:') && p2.imageSrc !== p1.imageSrc);
  check('preview: first object URL is revoked on close', await wasRevoked(visitor, p1.imageSrc));

  // Panel clicks do not close.
  await visitor.locator('.share-preview-title').click();
  await visitor.locator('.share-preview-image').click({ position: { x: 20, y: 20 } });
  eq('preview: clicking the panel/image does not close it', await visitor.locator('.share-preview-panel').isVisible(), true);

  // Arrow keys do not switch the underlying photo while the preview is open.
  const titleBeforeArrow = (await visitor.locator('#detail-title').innerText()).replace(/\s+/g, ' ');
  const counterBeforeArrow = (await visitor.locator('.detail-counter').innerText()).replace(/\s+/g, ' ');
  await visitor.keyboard.press('ArrowRight');
  await visitor.keyboard.press('ArrowLeft');
  await visitor.waitForTimeout(350);
  eq('preview: ArrowRight/Left do not change the underlying detail', (await visitor.locator('#detail-title').innerText()).replace(/\s+/g, ' '), titleBeforeArrow);
  eq('preview: counter unchanged after arrow keys', (await visitor.locator('.detail-counter').innerText()).replace(/\s+/g, ' '), counterBeforeArrow);
  eq('preview: preview still open after arrow keys', await visitor.locator('.share-preview-panel').isVisible(), true);

  // ==========================================================================
  // 3. Explicit download → exactly one PNG with the expected name/content
  // ==========================================================================
  section('3. Explicit 下载 PNG → one download, correct filename + PNG');
  const [download1] = await Promise.all([
    visitor.waitForEvent('download', { timeout: 25000 }),
    visitor.locator('.share-preview-download').click(),
  ]);
  const samplePngPath = await saveDownload(download1, 'share-017.png');
  eq('download: suggested filename 羽迹-017-普通翠鸟-2026.12.16.png', download1.suggestedFilename(), '羽迹-017-普通翠鸟-2026.12.16.png');
  await copyFile(samplePngPath, join(SHOTS, 'after-final-share-card.png'));
  const png = readPngMeta(await readFile(samplePngPath));
  eq('download: PNG signature', png.signature, '89504e470d0a1a0a');
  eq('download: PNG dimensions 1200×1500', [png.width, png.height], [1200, 1500]);
  eq('download: 8-bit RGBA/RGB PNG export', png.bitDepth, 8);
  check('download: file size is reasonable (>150KB)', png.bytes > 150 * 1024, `${png.bytes} bytes`);
  await visitor.waitForTimeout(500);
  eq('download: exactly one download was triggered', vState.downloads.length, 1);
  eq('download: preview stays open after download', await visitor.locator('.share-preview-panel').isVisible(), true);
  includes('download: inline status confirms 已开始下载', await visitor.locator('.share-preview-status').innerText(), '已开始下载');
  eq('download: button still enabled after download', await visitor.locator('.share-preview-download').isEnabled(), true);

  // Pixel audit of the downloaded card: warm art restored (cream paper, terracotta tag, deep-pine strip).
  const pixels = await analyseCardPixels(visitor, await readFile(samplePngPath));
  eq('card pixels: restored cream paper corner #f4efe5', pixels.cornerTL, [244, 239, 229]);
  eq('card pixels: bottom-right cream paper #f4efe5', pixels.cornerBR, [244, 239, 229]);
  eq('card pixels: terracotta taxon tab at (70,150)', pixels.tagPixel, [216, 101, 67]);
  eq('card pixels: deep-pine exposure strip at (72,1250)', pixels.stripPixel, [24, 58, 49]);
  check('card pixels: terracotta #d86543 block restored (>1500 px)', pixels.terracotta > 1500, `${pixels.terracotta} exact terracotta pixels`);
  check('card pixels: deep pine #183a31 strip restored (>20000 px)', pixels.pine > 20000, `${pixels.pine} exact pine pixels`);
  await shot(visitor, 'after-final-preview-desktop-downloaded.png', 200);

  // ==========================================================================
  // 4. Close paths: ESC only closes preview; backdrop; close button; X
  // ==========================================================================
  section('4. ESC / backdrop / 关闭 / X → only the preview closes');
  const blob2 = p2.imageSrc;
  await visitor.keyboard.press('Escape');
  await waitPreviewClosed(visitor);
  check('ESC: detail is still visible', await visitor.locator('.detail-modal').isVisible());
  includes('ESC: ?photo=sighting-017 still in URL', visitor.url(), 'photo=sighting-017');
  await waitFocus(visitor, '.detail-actions .btn-dark');
  eq('ESC: focus returned to generate button', await visitor.evaluate(() => document.activeElement?.textContent?.includes('生成分享卡片')), true);
  eq('ESC: preview blob revoked', await wasRevoked(visitor, blob2), true);
  const afterEsc = await visitor.evaluate(() => {
    const overlay = document.querySelector('.detail-modal')?.closest('.overlay');
    return { inert: overlay?.hasAttribute('inert'), hidden: overlay?.getAttribute('aria-hidden') };
  });
  check('ESC: detail overlay is interactive again', afterEsc.inert === false && afterEsc.hidden === null, JSON.stringify(afterEsc));
  await shot(visitor, 'after-final-preview-closed.png', 250);

  // Backdrop close.
  await openPreview(visitor);
  await waitPreviewImage(visitor);
  await visitor.waitForTimeout(250);
  const blob3 = await visitor.locator('.share-preview-image').getAttribute('src');
  await visitor.mouse.click(8, 8);
  await waitPreviewClosed(visitor);
  check('backdrop: detail stays open', await visitor.locator('.detail-modal').isVisible());
  includes('backdrop: ?photo still present', visitor.url(), 'photo=sighting-017');
  await visitor.waitForTimeout(160);
  eq('backdrop: focus returns to the generate button', await visitor.evaluate(() => document.activeElement?.textContent?.includes('生成分享卡片')), true);
  eq('backdrop: preview blob revoked', await wasRevoked(visitor, blob3), true);

  // Footer 关闭 button.
  await openPreview(visitor);
  await waitPreviewImage(visitor);
  await visitor.waitForTimeout(200);
  const blob4 = await visitor.locator('.share-preview-image').getAttribute('src');
  await visitor.locator('.share-preview-close').click();
  await waitPreviewClosed(visitor);
  check('关闭 button: detail stays open', await visitor.locator('.detail-modal').isVisible());
  await waitFocus(visitor, '.detail-actions .btn-dark');
  eq('关闭 button: focus returns to the generate button', await visitor.evaluate(() => document.activeElement?.textContent?.includes('生成分享卡片')), true);
  eq('关闭 button: preview blob revoked', await wasRevoked(visitor, blob4), true);

  // Top-right X button.
  await openPreview(visitor);
  await waitPreviewImage(visitor);
  await visitor.waitForTimeout(200);
  await visitor.locator('.share-preview-x').click();
  await waitPreviewClosed(visitor);
  check('X button: detail stays open', await visitor.locator('.detail-modal').isVisible());
  await waitFocus(visitor, '.detail-actions .btn-dark');
  eq('X button: focus returns to the generate button', await visitor.evaluate(() => document.activeElement?.textContent?.includes('生成分享卡片')), true);
  eq('close paths: still exactly one download total', vState.downloads.length, 1);

  // ==========================================================================
  // 5. Failure → inline error + retry, still no auto-download
  // ==========================================================================
  section('5. Failure → inline error + retry');
  await visitor.evaluate(() => {
    const Orig = window.Image;
    window.__origImage = Orig;
    window.Image = function () {
      const fake = { onload: null, onerror: null, naturalWidth: 0, naturalHeight: 0 };
      let source = '';
      Object.defineProperty(fake, 'src', {
        configurable: true,
        get() {
          return source;
        },
        set(value) {
          source = value;
          setTimeout(() => {
            if (typeof fake.onerror === 'function') fake.onerror(new Event('error'));
          }, 80);
        },
      });
      return fake;
    };
  });
  await openPreview(visitor);
  await visitor.locator('.share-preview-error').waitFor({ state: 'visible', timeout: 10000 });
  eq('error: dialog stays open with data-state=error', await visitor.locator('.share-preview').getAttribute('data-state'), 'error');
  includes('error: inline title 生成失败', await visitor.locator('.share-preview-error').innerText(), '生成失败');
  includes('error: inline message from the card builder', await visitor.locator('.share-preview-error').innerText(), '照片加载失败，无法生成分享卡片');
  eq('error: download disabled when generation fails', await visitor.locator('.share-preview-download').isDisabled(), true);
  eq('error: retry button visible', await visitor.locator('.share-preview-retry').isVisible(), true);
  eq('error: no download was triggered by the failed attempt', vState.downloads.length, 1);
  await shot(visitor, 'after-final-preview-error.png', 200);
  await visitor.evaluate(() => {
    window.Image = window.__origImage;
    delete window.__origImage;
  });
  await visitor.locator('.share-preview-retry').click();
  await visitor.waitForTimeout(180);
  check('retry: focus returns into the preview dialog', await activeInsidePreview(visitor));
  await waitPreviewImage(visitor);
  await visitor.waitForTimeout(250);
  eq('retry: error panel disappears', await visitor.locator('.share-preview-error').count(), 0);
  eq('retry: download enabled again', await visitor.locator('.share-preview-download').isEnabled(), true);
  eq('retry: still no extra download', vState.downloads.length, 1);
  const retrySrc = await visitor.locator('.share-preview-image').getAttribute('src');
  check('retry: a fresh object URL was created', retrySrc.startsWith('blob:') && retrySrc !== blob2);
  await visitor.keyboard.press('Escape');
  await waitPreviewClosed(visitor);
  check('retry: ESC afterwards closes only the preview', await visitor.locator('.detail-modal').isVisible());

  // ==========================================================================
  // 6. Detail regressions: prev/next keys, copy link, original link, ESC, map
  // ==========================================================================
  section('6. SightingDetail behaviour after preview closes');
  // Arrow keys work again once the preview is closed (and after nav remount).
  await visitor.keyboard.press('ArrowRight');
  await visitor.waitForFunction(() => document.querySelector('#detail-title')?.textContent?.includes('2026.01.18'), null, { timeout: 10000 });
  includes('detail: ArrowRight moves to the next photo', (await visitor.locator('.detail-counter').innerText()).replace(/\s+/g, ' '), '02');
  await visitor.keyboard.press('ArrowLeft');
  await visitor.waitForFunction(() => document.querySelector('#detail-title')?.textContent?.includes('2026.12.16'), null, { timeout: 10000 });
  includes('detail: ArrowLeft returns to the first photo', (await visitor.locator('.detail-counter').innerText()).replace(/\s+/g, ' '), '01');
  includes('detail: URL follows the returned photo', visitor.url(), 'photo=sighting-017');

  // Copy link (clipboard granted to the test context).
  await visitor.locator('.detail-actions button').filter({ hasText: '复制照片链接' }).click();
  await visitor.locator('.toast').waitFor({ state: 'visible', timeout: 8000 });
  const clip = await visitor.evaluate(() => navigator.clipboard.readText());
  includes('copy link: clipboard contains the deep photo URL', clip, '/species/common-kingfisher?photo=sighting-017');
  check('copy link: detail remains open', await visitor.locator('.detail-modal').isVisible());
  const toastClose = visitor.locator('.toast button');
  if (await toastClose.count()) await toastClose.first().click().catch(() => undefined);

  // Original image link.
  const origHref = await visitor.locator('.detail-actions a').getAttribute('href');
  const photoSrc = await visitor.locator('.detail-photo').getAttribute('src');
  check('original link: 查看原图 points at the same full image', origHref && photoSrc && (origHref === photoSrc || new URL(origHref, BASE).href === new URL(photoSrc, BASE).href), `${origHref} vs ${photoSrc}`);
  eq('original link: opens in a new tab', await visitor.locator('.detail-actions a').getAttribute('target'), '_blank');
  const origRes = await visitorContext.request.get(new URL(origHref, BASE).href);
  eq('original link: full image responds 200', origRes.status(), 200);

  // Close the detail with ESC (no preview open).
  await visitor.keyboard.press('Escape');
  await visitor.locator('.detail-modal').waitFor({ state: 'detached', timeout: 10000 });
  check('detail ESC: overlay closes without preview', await visitor.locator('.share-preview').count() === 0);
  check('detail ESC: ?photo removed from URL', !visitor.url().includes('photo='));
  check('detail ESC: still on the species page', visitor.url().includes('/species/common-kingfisher'));

  // Reopen and check the map link still works.
  await visitor.goto(SAMPLE_DETAIL, { waitUntil: 'networkidle', timeout: 45000 });
  await waitDetail(visitor);
  await visitor.locator('.detail-map-link').click();
  await visitor.waitForURL(/\/map$/, { timeout: 10000 });
  eq('detail: 地图中查看 closes the detail and opens /map', await visitor.locator('.detail-modal').count(), 0);

  // ==========================================================================
  // 7. Mobile 390×844 preview — no overflow, actions reachable
  // ==========================================================================
  section('7. Mobile 390px preview');
  mobileContext = await browser.newContext({ viewport: { width: 390, height: 844 }, acceptDownloads: true });
  mobile = await mobileContext.newPage();
  const mState = watchPage(mobile, 'mobile');
  pageStates.push(mState);
  await mobile.goto(SAMPLE_DETAIL, { waitUntil: 'networkidle', timeout: 45000 });
  await waitDetail(mobile);
  await mobile.locator('.detail-exif').scrollIntoViewIfNeeded();
  await mobile.waitForTimeout(300);
  const mExif = await mobile.evaluate(() => {
    const el = document.querySelector('.detail-exif');
    const cs = getComputedStyle(el);
    const hero = getComputedStyle(document.querySelector('.detail-exif-hero'));
    const box = el.getBoundingClientRect();
    return {
      bg: cs.backgroundColor,
      cols: hero.gridTemplateColumns,
      pageOverflow: document.documentElement.scrollWidth - window.innerWidth,
      box: { left: box.left, right: box.right, width: box.width },
      vw: window.innerWidth,
    };
  });
  eq('mobile exif: restored deep-pine background', mExif.bg, 'rgb(24, 58, 49)');
  check('mobile exif: hero strip is 2 columns', mExif.cols.trim().split(/\s+/).length === 2, mExif.cols);
  eq('mobile exif: no horizontal overflow', mExif.pageOverflow, 0);
  check('mobile exif: panel stays inside the 390px gutters', mExif.box.left >= 8 && mExif.box.right <= mExif.vw - 8, JSON.stringify(mExif.box));
  await shot(mobile, 'after-final-detail-mobile-exif.png', 100);
  await mobile.locator('.detail-actions .btn-dark').scrollIntoViewIfNeeded();
  await mobile.waitForTimeout(200);
  await openPreview(mobile);
  await waitPreviewImage(mobile);
  await mobile.waitForTimeout(350);
  const m1 = await mobile.evaluate(() => {
    const panel = document.querySelector('.share-preview-panel');
    const pr = panel.getBoundingClientRect();
    const head = document.querySelector('.share-preview-head').getBoundingClientRect();
    const stage = document.querySelector('.share-preview-stage').getBoundingClientRect();
    const foot = document.querySelector('.share-preview-foot').getBoundingClientRect();
    const img = document.querySelector('.share-preview-image').getBoundingClientRect();
    const dl = document.querySelector('.share-preview-download').getBoundingClientRect();
    const close = document.querySelector('.share-preview-close').getBoundingClientRect();
    return {
      vw: window.innerWidth,
      vh: window.innerHeight,
      pageOverflow: document.documentElement.scrollWidth - window.innerWidth,
      panel: { x: pr.x, y: pr.y, w: pr.width, h: pr.height, bottom: pr.bottom, scrollW: panel.scrollWidth, clientW: panel.clientWidth, scrollH: panel.scrollHeight, clientH: panel.clientHeight },
      headBottom: head.bottom,
      stageTop: stage.top,
      stageBottom: stage.bottom,
      footTop: foot.top,
      img: { w: img.width, h: img.height, x: img.x, right: img.right },
      dl: { y: dl.y, bottom: dl.bottom, w: dl.width, h: dl.height, x: dl.x, right: dl.right },
      close: { y: close.y, bottom: close.bottom, right: close.right },
      active: document.activeElement?.className,
    };
  });
  eq('mobile: no horizontal page overflow', m1.pageOverflow, 0);
  check('mobile: panel stays within the viewport width', m1.panel.x >= 0 && m1.panel.x + m1.panel.w <= m1.vw + 0.5, JSON.stringify(m1.panel));
  check('mobile: panel stays within the viewport height', m1.panel.y >= 0 && m1.panel.bottom <= m1.vh + 0.5, JSON.stringify(m1.panel));
  check('mobile: panel has no horizontal overflow', m1.panel.scrollW <= m1.panel.clientW + 1, `${m1.panel.scrollW} > ${m1.panel.clientW}`);
  check('mobile: single column order = title → image → actions', m1.headBottom <= m1.stageTop + 1 && m1.stageBottom <= m1.footTop + 1, JSON.stringify({ headBottom: m1.headBottom, stageTop: m1.stageTop, stageBottom: m1.stageBottom, footTop: m1.footTop }));
  check('mobile: image fits inside the stage width', m1.img.w > 200 && m1.img.x >= 0 && m1.img.right <= m1.vw, JSON.stringify(m1.img));
  check('mobile: 4:5 image ratio', Math.abs(m1.img.w / m1.img.h - 0.8) < 0.01, JSON.stringify(m1.img));
  check('mobile: download + close buttons are fully visible', m1.dl.y >= 0 && m1.dl.bottom <= m1.vh && m1.close.bottom <= m1.vh && m1.close.right <= m1.vw, JSON.stringify({ dl: m1.dl, close: m1.close }));
  await shot(mobile, 'after-final-preview-mobile.png', 250);

  const [downloadM] = await Promise.all([
    mobile.waitForEvent('download', { timeout: 25000 }),
    mobile.locator('.share-preview-download').click(),
  ]);
  eq('mobile: download filename matches', downloadM.suggestedFilename(), '羽迹-017-普通翠鸟-2026.12.16.png');
  await saveDownload(downloadM, 'share-017-mobile.png');
  await mobile.waitForTimeout(350);
  eq('mobile: one download only', mState.downloads.length, 1);
  check('mobile: preview remains open after download', await mobile.locator('.share-preview-panel').isVisible());

  // 390×600 still fits entirely; a very short 390×480 viewport must scroll inside
  // the panel and keep the close button reachable.
  await mobile.setViewportSize({ width: 390, height: 600 });
  await mobile.waitForTimeout(350);
  const m600 = await mobile.evaluate(() => {
    const panel = document.querySelector('.share-preview-panel');
    return { scrollH: panel.scrollHeight, clientH: panel.clientHeight };
  });
  check('mobile 390×600: whole preview fits without internal scrolling', m600.scrollH <= m600.clientH + 1, JSON.stringify(m600));
  await mobile.setViewportSize({ width: 390, height: 480 });
  await mobile.waitForTimeout(350);
  const m2 = await mobile.evaluate(() => {
    const panel = document.querySelector('.share-preview-panel');
    return {
      vh: window.innerHeight,
      scrollH: panel.scrollHeight,
      clientH: panel.clientHeight,
      scrollTop: panel.scrollTop,
      pageOverflow: document.documentElement.scrollWidth - window.innerWidth,
    };
  });
  check('mobile short 390×480: panel is scrollable (scrollHeight > clientHeight)', m2.scrollH > m2.clientH + 8, JSON.stringify(m2));
  eq('mobile short: no horizontal overflow', m2.pageOverflow, 0);
  await mobile.locator('.share-preview-close').scrollIntoViewIfNeeded();
  await mobile.waitForTimeout(200);
  const m3 = await mobile.evaluate(() => {
    const panel = document.querySelector('.share-preview-panel');
    const btn = document.querySelector('.share-preview-close').getBoundingClientRect();
    return { scrollTop: panel.scrollTop, btn: { y: btn.y, bottom: btn.bottom }, vh: window.innerHeight };
  });
  check('mobile short: scrolling reveals the close button', m3.btn.y >= 0 && m3.btn.bottom <= m3.vh + 0.5, JSON.stringify(m3));
  await shot(mobile, 'after-final-preview-mobile-short.png', 150);
  await mobile.locator('.share-preview-close').click();
  await waitPreviewClosed(mobile);
  check('mobile: close button works after scrolling', await mobile.locator('.detail-modal').isVisible());
  await mobile.keyboard.press('Escape');
  await mobile.locator('.detail-modal').waitFor({ state: 'detached', timeout: 10000 });

  // ==========================================================================
  // 8. Admin: owner controls, compressed copy, remote record preview + delete
  // ==========================================================================
  section('8. Admin detail — owner copy, edit / hero / delete, No. 018 preview');
  adminContext = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
  const login = await adminContext.request.post(`${BASE}api/admin/login`, { data: { password: ADMIN_PASSWORD } });
  eq('admin: API login succeeds', login.status(), 200);

  const fixtureBuf = await readFile(FIXTURE);
  const uploadRes = await adminContext.request.post(`${BASE}api/studio/sightings`, {
    multipart: {
      data: JSON.stringify({
        speciesId: 'common-kingfisher',
        note: '',
        date: '2026-11-02T07:35',
        location: { province: '浙江', city: '杭州', site: '测试湿地', sensitive: true },
        exif: {
          camera: 'Nikon Z 8',
          lens: 'NIKKOR Z 600mm f/4 TC VR S',
          focalLength: '840 mm',
          aperture: 'f/5.6',
          shutter: '1/1250 s',
          iso: 640,
        },
        tags: [],
      }),
      full: { name: 'full.jpg', mimeType: 'image/jpeg', buffer: fixtureBuf },
      thumb: { name: 'thumb.jpg', mimeType: 'image/jpeg', buffer: fixtureBuf },
      meta: JSON.stringify({ width: 1280, height: 854 }),
    },
  });
  const uploadBody = await uploadRes.json().catch(() => ({}));
  eq('admin: uploaded fixture record → 201', uploadRes.status(), 201);
  const uploaded = uploadBody.sighting;
  check('admin: uploaded record has catalogNo 018', uploaded?.catalogNo === '018', JSON.stringify(uploadBody).slice(0, 300));
  eq('admin: uploaded record note is empty', uploaded?.note, '');
  eq('admin: uploaded record kept sensitive flag', uploaded?.location?.sensitive, true);

  admin = await adminContext.newPage();
  const aState = watchPage(admin, 'admin');
  pageStates.push(aState);
  const adminDetail = `${BASE}species/common-kingfisher?photo=${encodeURIComponent(uploaded.id)}`;
  await admin.goto(adminDetail, { waitUntil: 'networkidle', timeout: 45000 });
  await waitDetail(admin);

  eq('admin: owner block visible', await admin.locator('.detail-owner').count(), 1);
  const ownerText = await admin.locator('.detail-owner-bar').innerText();
  includes('admin: owner bar is the short 管理照片', ownerText, '管理照片');
  excludes('admin: old owner sentence gone', ownerText, '这张照片已收进图鉴');
  excludes('admin: old "可随时修改或删除" gone', ownerText, '可随时修改或删除');
  eq('admin: three owner actions (hero/edit/delete)', await admin.locator('.detail-owner-bar .text-btn').count(), 3);
  const emptyNote = await admin.locator('.detail-note--empty').innerText();
  includes('admin: empty remark now reads 暂无备注', emptyNote, '暂无备注');
  excludes('admin: old empty remark wording gone', emptyNote, '没有填写备注');
  const sensitiveText = await admin.locator('.detail-sensitive-note').innerText();
  includes('admin: sensitive note compressed', sensitiveText, '敏感鸟种，公开坐标已模糊处理。');
  excludes('admin: old sensitive long sentence gone', sensitiveText, '为保护敏感鸟种');
  const sensitiveColor = await admin.evaluate(() => getComputedStyle(document.querySelector('.detail-sensitive-note')).color);
  eq('admin: sensitive note restored to the old warm brown', sensitiveColor, 'rgb(138, 95, 56)');
  eq('admin: no group pill', await admin.locator('.detail-modal .pill--group').count(), 0);

  // Preview the uploaded record → No. 018 card from a remote upload.
  await openPreview(admin);
  await waitPreviewImage(admin);
  await admin.waitForTimeout(350);
  const pa = await previewSnapshot(admin);
  eq('admin: upload preview still loads 1200×1500', [pa.naturalWidth, pa.naturalHeight], [1200, 1500]);
  await shot(admin, 'after-final-preview-uploaded.png', 150);
  const [downloadA] = await Promise.all([
    admin.waitForEvent('download', { timeout: 25000 }),
    admin.locator('.share-preview-download').click(),
  ]);
  eq('admin: No. 018 filename with its own date', downloadA.suggestedFilename(), '羽迹-018-普通翠鸟-2026.11.02.png');
  const uploadPngPath = await saveDownload(downloadA, 'share-018.png');
  const uploadPng = readPngMeta(await readFile(uploadPngPath));
  eq('admin: uploaded-record card is a valid 1200×1500 PNG', [uploadPng.signature, uploadPng.width, uploadPng.height], ['89504e470d0a1a0a', 1200, 1500]);
  await admin.waitForTimeout(300);
  eq('admin: exactly one download', aState.downloads.length, 1);
  check('admin: preview stays open after download', await admin.locator('.share-preview-panel').isVisible());
  await admin.keyboard.press('Escape');
  await waitPreviewClosed(admin);
  check('admin: ESC closes only the preview', await admin.locator('.detail-modal').isVisible());
  await waitFocus(admin, '.detail-actions .btn-dark');

  // Edit opens the RecordModal (existing admin flow).
  await admin.locator('.detail-owner-bar .text-btn').filter({ hasText: '编辑' }).click();
  await admin.locator('.record-modal').waitFor({ state: 'visible', timeout: 15000 });
  await admin.locator('.detail-modal').waitFor({ state: 'detached', timeout: 10000 });
  check('admin: 编辑 opens the record editor', await admin.locator('.record-modal').isVisible());
  await admin.locator('.record-close').click();
  await admin.locator('.record-modal').waitFor({ state: 'detached', timeout: 10000 });

  // Reopen and set as home hero.
  await admin.goto(adminDetail, { waitUntil: 'networkidle', timeout: 45000 });
  await waitDetail(admin);
  await admin.locator('.detail-owner-bar .text-btn').filter({ hasText: '设为首页大图' }).click();
  await admin.waitForFunction(() => Boolean(document.querySelector('.detail-owner-bar .text-btn.is-marked')), null, { timeout: 10000 });
  check('admin: 设为首页大图 marks the current hero', await admin.locator('.detail-owner-bar .text-btn.is-marked').isDisabled());
  const toastBtn = admin.locator('.toast button');
  if (await toastBtn.count()) await toastBtn.first().click().catch(() => undefined);
  const heroContent = await (await adminContext.request.get(`${BASE}api/content`)).json();
  eq('admin: heroRecordId persisted in the isolated store', heroContent.settings?.home?.heroRecordId, uploaded.id);

  // Delete confirm: cancel, then confirm.
  await admin.locator('.detail-owner-bar .text-btn--danger').click();
  await admin.locator('.detail-delete-confirm').waitFor({ state: 'visible', timeout: 5000 });
  const confirmText = await admin.locator('.detail-delete-confirm').innerText();
  includes('admin: delete confirm copy is short', confirmText, '确定删除这张照片？删除后无法恢复。');
  excludes('admin: delete confirm no longer says 再想想', confirmText, '再想想');
  includes('admin: cancel button is now 取消', confirmText, '取消');
  await admin.locator('.detail-delete-confirm .btn-outline').click();
  eq('admin: 取消 hides the confirm', await admin.locator('.detail-delete-confirm').count(), 0);
  check('admin: detail still open after cancelling delete', await admin.locator('.detail-modal').isVisible());
  await admin.locator('.detail-owner-bar .text-btn--danger').click();
  await admin.locator('.detail-delete-confirm .btn-danger').click();
  await admin.locator('.detail-modal').waitFor({ state: 'detached', timeout: 15000 });
  await admin.waitForTimeout(600);
  const afterDelete = await (await adminContext.request.get(`${BASE}api/content`)).json();
  eq('admin: UI delete removed the uploaded record', afterDelete.sightings.length, 0);
  check('admin: ?photo removed after delete', !admin.url().includes('photo='));

  // ==========================================================================
  // 9. Global hygiene: no console/page errors, no sync, no unintended download
  // ==========================================================================
  section('9. Hygiene');
  for (const state of pageStates) {
    check(`${state.label}: no console/page/request errors`, state.errors.length === 0, state.errors.join(' | '));
    const synced = state.requests.filter((r) => r.includes('/api/studio/sync') || r.includes('api.github.com') || r.includes('/api/studio/github'));
    check(`${state.label}: no sync/GitHub API request was made`, synced.length === 0, synced.join(' | '));
  }
  eq('visitor: exactly 1 download (only after 下载 PNG)', vState.downloads.length, 1);
  eq('mobile: exactly 1 download (only after 下载 PNG)', mState.downloads.length, 1);
  eq('admin: exactly 1 download (only after 下载 PNG)', aState.downloads.length, 1);

  // Deliverables present.
  for (const file of [
    'after-final-preview-desktop.png',
    'after-final-preview-mobile.png',
    'after-final-preview-error.png',
    'after-final-share-card.png',
    'after-final-detail.png',
    'after-final-detail-exif.png',
    'after-final-detail-exif-expanded.png',
    'after-final-detail-mobile-exif.png',
  ]) {
    check(`screenshot: ${file} exists`, existsSync(join(SHOTS, file)));
  }
  check('screenshot: before-share-card.png archived', existsSync(join(SHOTS, 'before-share-card.png')));
  check('screenshot: before-detail.png archived', existsSync(join(SHOTS, 'before-detail.png')));
  check('download: share-017.png saved', existsSync(join(DOWNLOADS, 'share-017.png')));
  check('download: share-018.png saved', existsSync(join(DOWNLOADS, 'share-018.png')));
  console.log(`• downloaded sample card: ${(await stat(samplePngPath)).size} bytes`);
  console.log(`• downloaded uploaded card: ${(await stat(uploadPngPath)).size} bytes`);

  // Save a compact machine-readable summary for the Lead.
  await writeFile(
    join(DOWNLOADS, 'result.json'),
    JSON.stringify(
      {
        date: new Date().toISOString(),
        checks,
        failures,
        screenshots: [
          'after-final-detail.png',
          'after-final-detail-exif.png',
          'after-final-detail-exif-expanded.png',
          'after-final-detail-mobile-exif.png',
          'after-final-preview-desktop.png',
          'after-final-preview-desktop-downloaded.png',
          'after-final-preview-error.png',
          'after-final-preview-uploaded.png',
          'after-final-preview-mobile.png',
          'after-final-preview-mobile-short.png',
          'after-final-share-card.png',
          'before-detail.png',
          'before-share-card.png',
        ],
        downloads: { 'share-017.png': samplePngPath, 'share-018.png': uploadPngPath },
        pixelAudit: pixels,
        pageRequests: pageStates.map((s) => ({ label: s.label, requests: s.requests })),
      },
      null,
      2,
    ),
    'utf8',
  );
} catch (err) {
  failures.push(`FATAL: ${err.message}`);
  console.error('\nFATAL', err);
  for (const state of pageStates) {
    if (state.errors.length) console.error(`[${state.label}] errors:`, state.errors.join(' | '));
  }
  try {
    await writeFile(join(TMP, 'share-preview-failure.png'), await (visitor ?? admin ?? mobile)?.screenshot?.() ?? Buffer.alloc(0));
  } catch {
    /* best effort */
  }
} finally {
  try {
    await browser.close();
  } catch {
    /* ignore */
  }
  if (serverProc) {
    await stopServerAndWait();
    try {
      await writeFile(join(TMP, 'share-preview-server.log'), serverLog, 'utf8');
    } catch {
      /* ignore */
    }
  }
}

console.log(`\n============================================`);
console.log(`share-preview checks: ${checks}, failures: ${failures.length}`);
if (failures.length) {
  console.log('FAILED:');
  for (const f of failures) console.log('  -', f);
  process.exitCode = 1;
} else {
  console.log('ALL SHARE PREVIEW CHECKS PASSED');
}
