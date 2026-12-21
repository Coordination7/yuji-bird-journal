// Build a portable Windows desktop bundle:
//   1. vite build -> dist/  (Studio + public site, local mode)
//   2. stage server/dist/desktop + production node_modules (hoisted)
//   3. @electron/packager -> release/Yuji Atlas Studio-win32-x64/
//   4. zip -> release/Yuji-Atlas-Studio-win32-x64.zip
import { spawnSync } from 'node:child_process';
import { createWriteStream } from 'node:fs';
import { cp, mkdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { packager } from '@electron/packager';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const STAGE = join(ROOT, '_tmp', 'desktop-stage');
const RELEASE = join(ROOT, 'release');
const OUT_NAME = 'Yuji Atlas Studio-win32-x64';
const ZIP_NAME = 'Yuji-Atlas-Studio-win32-x64.zip';
const ELECTRON_VERSION = '45.8.2';
const ZIP_DIR = join(ROOT, '_tmp', 'electron-zips');
const ZIP_FILE = join(ZIP_DIR, `electron-v${ELECTRON_VERSION}-win32-x64.zip`);
const PNPM = process.env.PNPM_BIN || '';
const STORE = process.env.PNPM_STORE || '';
const skipBuild = process.argv.includes('--skip-build');
const skipInstall = process.argv.includes('--skip-install');

function run(command, args, options = {}) {
  const result = spawnSync(command, args, { stdio: 'inherit', ...options });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`${command} ${args.join(' ')} exited with ${result.status}`);
}

async function ensureElectronZip() {
  if (existsSync(ZIP_FILE)) return;
  await mkdir(ZIP_DIR, { recursive: true });
  console.log(`Downloading Electron ${ELECTRON_VERSION} runtime zip from npmmirror…`);
  const url = `https://npmmirror.com/mirrors/electron/${ELECTRON_VERSION}/electron-v${ELECTRON_VERSION}-win32-x64.zip`;
  const response = await fetch(url, { signal: AbortSignal.timeout(10 * 60 * 1000) });
  if (!response.ok || !response.body) throw new Error(`Electron zip download failed: ${response.status}`);
  await new Promise((resolve, reject) => {
    const stream = createWriteStream(ZIP_FILE);
    response.body.pipe(stream);
    stream.on('finish', resolve);
    stream.on('error', reject);
    response.body.on('error', reject);
  });
  const size = (await stat(ZIP_FILE)).size;
  console.log(`Downloaded Electron zip: ${(size / 1024 / 1024).toFixed(1)} MB`);
}

async function main() {
  if (!skipBuild) {
    console.log('Building local (non-static) frontend…');
    delete process.env.VITE_STATIC_SITE;
    delete process.env.VITE_BASE_PATH;
    const { build } = await import('vite');
    await build({ logLevel: 'warn' });
  }
  if (!existsSync(join(ROOT, 'dist', 'index.html'))) throw new Error('dist/index.html missing — run vite build first');

  await rm(STAGE, { recursive: true, force: true });
  await mkdir(STAGE, { recursive: true });
  for (const dir of ['server', 'dist', 'desktop']) {
    await cp(join(ROOT, dir), join(STAGE, dir), { recursive: true });
  }
  // Only production server dependencies are needed in the bundle; renderer
  // packages are already bundled into dist/assets by Vite.
  const stagePackage = {
    name: 'yuji-atlas-studio',
    productName: 'Yuji Atlas Studio',
    version: '1.0.0',
    private: true,
    type: 'module',
    description: '羽迹 · 观鸟图鉴桌面内容工作台',
    author: 'Coordination7',
    main: 'desktop/main.cjs',
    dependencies: {
      dotenv: '^18.0.10',
      express: '^5.3.0',
      multer: '^2.5.0',
    },
  };
  await writeFile(join(STAGE, 'package.json'), `${JSON.stringify(stagePackage, null, 2)}\n`, 'utf8');

  if (!skipInstall) {
    console.log('Installing production server dependencies (hoisted)…');
    const pnpmArgs = ['install', '--prod', '--ignore-workspace', '--config.node-linker=hoisted'];
    if (STORE) pnpmArgs.push('--store-dir', STORE);
    if (PNPM) run(process.execPath, [PNPM, ...pnpmArgs], { cwd: STAGE });
    else run('pnpm', pnpmArgs, { cwd: STAGE, shell: true });
  }
  if (!existsSync(join(STAGE, 'node_modules', 'express'))) {
    throw new Error('stage node_modules missing express — production install failed');
  }

  await ensureElectronZip();
  await mkdir(RELEASE, { recursive: true });
  console.log('Packaging Electron app…');
  const appPaths = await packager({
    dir: STAGE,
    name: 'Yuji Atlas Studio',
    executableName: 'Yuji Atlas Studio',
    platform: 'win32',
    arch: 'x64',
    electronVersion: ELECTRON_VERSION,
    electronZipDir: ZIP_DIR,
    out: RELEASE,
    overwrite: true,
    asar: false,
    prune: false,
    icon: join(ROOT, 'desktop', 'icon.ico'),
    appVersion: '1.0.0',
    appCopyright: '羽迹 · 观鸟图鉴',
    win32metadata: {
      CompanyName: '羽迹 Yuji',
      FileDescription: '羽迹图鉴 · 内容工作台',
      ProductName: 'Yuji Atlas Studio',
      InternalName: 'YujiAtlasStudio',
      OriginalFilename: 'Yuji Atlas Studio.exe',
      'requested-execution-level': 'asInvoker',
    },
  });
  const appDir = appPaths[0];
  console.log('Packaged:', appDir);

  const guide = [
    '羽迹图鉴 · 内容工作台（Windows 便携版）',
    '==========================================',
    '',
    '启动：双击 "Yuji Atlas Studio.exe"。',
    '',
    '数据位置：%APPDATA%\\Yuji Atlas Studio\\data\\',
    '  - 照片、站主上传的图片、词条覆盖、页面布局都存在这里；',
    '  - 不会写进程序安装目录，更新程序不会丢数据。',
    '',
    '一键同步：',
    '  1. 首次使用请在左侧「同步发布」里连接 GitHub（设备码登录）；',
    '  2. 编辑完成后点右上角「一键同步到网页」；',
    '  3. 同步只更新仓库里的 public/api/content.json 与 public/uploads/，',
    '     GitHub Actions 会自动重建 GitHub Pages（约 1–2 分钟）。',
    '  - 照片和鸟种词条都可删除：内置示例/内置词条删除后可恢复，上传照片/自定义词条永久删除；',
    '    删除会立即保存到本地，随后点「一键同步到网页」即可在线上生效。',
    '',
    '本地预览：菜单「文件 → 在浏览器中打开本地预览」（Ctrl+Shift+P）。',
    '日志：%APPDATA%\\Yuji Atlas Studio\\logs\\server.log',
    '',
    '注意：请勿把 GitHub 登录凭据分享给他人；同步凭据只保存在本机数据目录。',
    '',
  ].join('\r\n');
  await writeFile(join(RELEASE, '使用说明.txt'), guide, 'utf8');
  await writeFile(join(appDir, '使用说明.txt'), guide, 'utf8');

  console.log('Zipping portable bundle…');
  const zipPath = join(RELEASE, ZIP_NAME);
  await rm(zipPath, { force: true });
  const tarResult = spawnSync('tar.exe', ['-a', '-c', '-f', zipPath, '-C', RELEASE, OUT_NAME], {
    stdio: 'inherit',
  });
  if (tarResult.status !== 0) {
    console.log('tar.exe failed, falling back to PowerShell Compress-Archive…');
    run('powershell.exe', [
      '-NoProfile',
      '-Command',
      `Compress-Archive -Path '${join(RELEASE, OUT_NAME)}' -DestinationPath '${zipPath}' -Force`,
    ]);
  }
  const zipStat = await stat(zipPath);
  console.log(`Done: ${zipPath} (${(zipStat.size / 1024 / 1024).toFixed(1)} MB)`);
  console.log(`Folder: ${join(RELEASE, OUT_NAME)}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
