// 羽迹图鉴工作台 — Electron shell.
// Starts the bundled local Node server on an ephemeral loopback port, then
// loads the desktop Studio at /studio. The public website is also available on
// the same local origin (menu: 在浏览器中打开本地预览).
const { app, BrowserWindow, Menu, dialog, shell } = require('electron');
const { spawn } = require('node:child_process');
const { randomBytes } = require('node:crypto');
const fs = require('node:fs');
const http = require('node:http');
const net = require('node:net');
const path = require('node:path');

const APP_TITLE = '羽迹图鉴 · 内容工作台';
const REPO_URL = 'https://github.com/Coordination7/yuji-bird-journal';
let mainWindow = null;
let serverChild = null;
let serverPort = 0;
let serverLogFile = '';
let quitting = false;

// Use a dedicated Chromium profile for development instead of the generic
// %APPDATA%\Electron profile. (On this machine the generic profile makes
// Chromium crash before `ready`; a clean app-specific profile is reliable.)
if (!app.isPackaged) {
  const devUserData =
    process.env.YUJI_USER_DATA_DIR || path.join(app.getAppPath(), '_tmp', 'electron-profile');
  fs.mkdirSync(devUserData, { recursive: true });
  app.setPath('userData', devUserData);
}

function appRoot() {
  return app.getAppPath();
}

function dataDirForApp() {
  if (process.env.YUJI_DATA_DIR) return path.resolve(process.env.YUJI_DATA_DIR);
  if (app.isPackaged) return path.join(app.getPath('userData'), 'data');
  return path.join(appRoot(), 'data');
}

function logFileForApp() {
  const dir = path.join(app.getPath('userData'), 'logs');
  fs.mkdirSync(dir, { recursive: true });
  return path.join(dir, 'server.log');
}

function appendLog(file, text) {
  try {
    fs.appendFileSync(file, text);
  } catch {
    // Logging is best-effort.
  }
}

function getFreePort() {
  return new Promise((resolve, reject) => {
    const probe = net.createServer();
    probe.unref();
    probe.on('error', reject);
    probe.listen(0, '127.0.0.1', () => {
      const address = probe.address();
      const port = typeof address === 'object' && address ? address.port : 0;
      probe.close(() => resolve(port));
    });
  });
}

function waitForHealth(port, timeoutMs = 45000) {
  const started = Date.now();
  return new Promise((resolve, reject) => {
    const attempt = () => {
      const req = http.get(
        { host: '127.0.0.1', port, path: '/api/health', timeout: 2000 },
        (res) => {
          res.resume();
          if (res.statusCode === 200) return resolve();
          retry();
        },
      );
      req.on('error', retry);
      req.on('timeout', () => {
        req.destroy();
        retry();
      });
      function retry() {
        if (Date.now() - started > timeoutMs) return reject(new Error('本地服务启动超时'));
        setTimeout(attempt, 350);
      }
    };
    attempt();
  });
}

async function startServer() {
  const root = appRoot();
  const port = await getFreePort();
  const dataDir = dataDirForApp();
  fs.mkdirSync(dataDir, { recursive: true });
  serverLogFile = logFileForApp();
  appendLog(serverLogFile, `\n[${new Date().toISOString()}] starting Studio server on port ${port}\n`);
  const serverEntry = path.join(root, 'server', 'index.mjs');
  const distDir = path.join(root, 'dist');
  const child = spawn(
    process.execPath,
    [serverEntry, '--port', String(port), '--host', '127.0.0.1'],
    {
      cwd: root,
      env: {
        ...process.env,
        ELECTRON_RUN_AS_NODE: '1',
        PORT: String(port),
        HOST: '127.0.0.1',
        DATA_DIR: dataDir,
        DIST_DIR: distDir,
        STUDIO_ENABLED: '1',
        ADMIN_PASSWORD: process.env.ADMIN_PASSWORD || randomBytes(18).toString('base64url'),
        SESSION_SECRET: randomBytes(32).toString('hex'),
        YUJI_DESKTOP: '1',
      },
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
    },
  );
  serverChild = child;
  child.stdout.on('data', (chunk) => appendLog(serverLogFile, chunk.toString()));
  child.stderr.on('data', (chunk) => appendLog(serverLogFile, `[stderr] ${chunk.toString()}`));
  child.on('exit', (code, signal) => {
    appendLog(serverLogFile, `[${new Date().toISOString()}] server exited code=${code} signal=${signal}\n`);
    if (!quitting && mainWindow && !mainWindow.isDestroyed()) {
      dialog
        .showMessageBox(mainWindow, {
          type: 'error',
          title: APP_TITLE,
          message: '本地内容服务意外退出',
          detail: `退出码：${code ?? signal ?? 'unknown'}\n日志：${serverLogFile}`,
          buttons: ['退出', '重新启动'],
          defaultId: 1,
          cancelId: 0,
        })
        .then(async ({ response }) => {
          if (response === 1) {
            try {
              await startServer();
              serverPort = await getPortOfChild();
              mainWindow.loadURL(`http://127.0.0.1:${serverPort}/studio`);
            } catch (err) {
              dialog.showErrorBox(APP_TITLE, String(err));
              app.quit();
            }
          } else {
            app.quit();
          }
        })
        .catch(() => app.quit());
    }
  });
  child.on('error', (err) => appendLog(serverLogFile, `[spawn error] ${err.message}\n`));

  // Wait for readiness before showing the window.
  await new Promise((resolve, reject) => {
    let poll = null;
    const timer = setTimeout(() => {
      if (poll) clearInterval(poll);
      reject(new Error(`本地服务启动超时\n日志：${serverLogFile}`));
    }, 45000);
    poll = setInterval(async () => {
      if (child.exitCode !== null) {
        clearTimeout(timer);
        clearInterval(poll);
        reject(new Error(`本地服务启动失败（退出码 ${child.exitCode}）\n日志：${serverLogFile}`));
        return;
      }
      try {
        await waitForHealth(port, 1500);
        clearTimeout(timer);
        clearInterval(poll);
        resolve();
      } catch {
        // Keep waiting until the deadline.
      }
    }, 500);
  });
  serverPort = port;
  return port;
}

function getPortOfChild() {
  return serverPort;
}

function createWindow() {
  const iconPath = path.join(appRoot(), 'desktop', 'icon.ico');
  mainWindow = new BrowserWindow({
    width: 1460,
    height: 940,
    minWidth: 1120,
    minHeight: 720,
    show: false,
    title: APP_TITLE,
    backgroundColor: '#f4efe5',
    autoHideMenuBar: true,
    icon: fs.existsSync(iconPath) ? iconPath : undefined,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
    },
  });
  mainWindow.once('ready-to-show', () => mainWindow.show());
  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  // Open external links in the system browser; keep the app window local.
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    try {
      const target = new URL(url);
      if (target.protocol === 'https:' || target.protocol === 'http:') {
        shell.openExternal(url).catch(() => undefined);
      }
    } catch {
      // Ignore malformed URLs.
    }
    return { action: 'deny' };
  });
  mainWindow.webContents.on('will-navigate', (event, url) => {
    try {
      const target = new URL(url);
      const local = `http://127.0.0.1:${serverPort}`;
      if (url.startsWith(local)) return;
      event.preventDefault();
      if (target.protocol === 'https:' || target.protocol === 'http:') {
        shell.openExternal(url).catch(() => undefined);
      }
    } catch {
      event.preventDefault();
    }
  });

  mainWindow.loadURL(`http://127.0.0.1:${serverPort}/studio`);
}

function openLocalPreview() {
  if (serverPort) shell.openExternal(`http://127.0.0.1:${serverPort}/`).catch(() => undefined);
}

function buildMenu() {
  const template = [
    {
      label: '文件',
      submenu: [
        {
          label: '重新加载工作台',
          accelerator: 'CmdOrCtrl+R',
          click: () => mainWindow?.webContents.reload(),
        },
        {
          label: '在浏览器中打开本地预览',
          accelerator: 'CmdOrCtrl+Shift+P',
          click: openLocalPreview,
        },
        { type: 'separator' },
        { label: '退出', role: 'quit' },
      ],
    },
    {
      label: '编辑',
      submenu: [
        { label: '撤销', role: 'undo' },
        { label: '重做', role: 'redo' },
        { type: 'separator' },
        { label: '剪切', role: 'cut' },
        { label: '复制', role: 'copy' },
        { label: '粘贴', role: 'paste' },
        { label: '全选', role: 'selectAll' },
      ],
    },
    {
      label: '视图',
      submenu: [
        { label: '重新加载', role: 'forceReload' },
        { label: '开发者工具', role: 'toggleDevTools' },
        { type: 'separator' },
        { label: '实际大小', role: 'resetZoom' },
        { label: '放大', role: 'zoomIn' },
        { label: '缩小', role: 'zoomOut' },
        { type: 'separator' },
        { label: '全屏', role: 'togglefullscreen' },
      ],
    },
    {
      label: '帮助',
      submenu: [
        {
          label: '打开 GitHub 仓库',
          click: () => shell.openExternal(REPO_URL).catch(() => undefined),
        },
        {
          label: '打开本地日志目录',
          click: () => shell.openPath(path.dirname(serverLogFile || logFileForApp())).catch(() => undefined),
        },
        {
          label: '关于',
          click: () => {
            dialog.showMessageBox(mainWindow, {
              type: 'info',
              title: APP_TITLE,
              message: `羽迹 · 图鉴内容工作台 ${app.getVersion()}`,
              detail:
                '本地编辑照片、鸟种词条、页面布局与展示顺序；\n通过「一键同步到网页」发布到 GitHub Pages。\n所有编辑先写入本机，只有点击同步才会改动线上内容。',
              buttons: ['好的'],
            });
          },
        },
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(async () => {
    try {
      await startServer();
      buildMenu();
      createWindow();
      app.on('activate', () => {
        if (BrowserWindow.getAllWindows().length === 0) createWindow();
      });
    } catch (err) {
      dialog.showErrorBox(APP_TITLE, `无法启动桌面工作台：\n${err instanceof Error ? err.message : String(err)}`);
      app.quit();
    }
  });

  app.on('before-quit', () => {
    quitting = true;
    if (serverChild && serverChild.exitCode === null) {
      try {
        serverChild.kill();
      } catch {
        // Best-effort cleanup.
      }
    }
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });
}
