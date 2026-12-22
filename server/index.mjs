// Yuji Field Atlas — single-process public website + admin API.
// Express serves the built SPA from ./dist, the admin API from /api, and
// uploaded photos from /uploads. Metadata and images live under DATA_DIR.
import { config as loadDotenv } from 'dotenv';
import express from 'express';
import multer from 'multer';
import { existsSync, promises as fs } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomBytes } from 'node:crypto';
import { JournalStore } from './store.mjs';
import { createAuth } from './auth.mjs';
import { HttpError, normalizeDraft } from './validation.mjs';
import { SiteSyncer } from './sync.mjs';
import { registerStudioRoutes } from './studio.mjs';
import { createGeoService } from './geo.mjs';
import { createSpeciesOnlineService } from './species-online.mjs';
import { createEquipmentService } from './equipment.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
loadDotenv({ path: join(ROOT, '.env'), quiet: true });

function argValue(flag) {
  const index = process.argv.indexOf(flag);
  return index >= 0 ? process.argv[index + 1] : undefined;
}

const PORT = Number(argValue('--port') || process.env.PORT || 4173);
const HOST = argValue('--host') || process.env.HOST || '127.0.0.1';
const DATA_DIR = resolve(ROOT, process.env.DATA_DIR || 'data');
const DIST_DIR = resolve(ROOT, process.env.DIST_DIR || 'dist');
const UPLOAD_LIMIT = 16 * 1024 * 1024;
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

if (process.env.TRUST_PROXY === '1') {
  // Kept as a tiny flag parser-free app option below.
}

async function resolveAdminPassword() {
  const fromEnv = (process.env.ADMIN_PASSWORD || '').trim();
  if (fromEnv) return { password: fromEnv, source: 'env' };
  await fs.mkdir(DATA_DIR, { recursive: true });
  const file = join(DATA_DIR, 'admin-password.txt');
  try {
    const existing = (await fs.readFile(file, 'utf8')).trim();
    if (existing) return { password: existing, source: 'file', file };
  } catch {
    // Generate a first-run password below.
  }
  const password = randomBytes(15).toString('base64url');
  await fs.writeFile(file, `${password}\n`, { encoding: 'utf8', mode: 0o600 });
  return { password, source: 'generated', file };
}

function resolveSessionSecret() {
  const fromEnv = (process.env.SESSION_SECRET || '').trim();
  if (fromEnv) return { secret: fromEnv, ephemeral: false };
  return { secret: randomBytes(32).toString('hex'), ephemeral: true };
}

function parseJsonField(value, label) {
  if (typeof value !== 'string' || !value) throw new HttpError(400, `${label}缺失`);
  try {
    return JSON.parse(value);
  } catch {
    throw new HttpError(400, `${label}不是有效的 JSON`);
  }
}

function getUploadedFiles(req) {
  const fields = req.files && typeof req.files === 'object' ? req.files : {};
  return {
    full: Array.isArray(fields.full) ? fields.full[0] : undefined,
    thumb: Array.isArray(fields.thumb) ? fields.thumb[0] : undefined,
  };
}

async function main() {
  const store = new JournalStore(DATA_DIR);
  await store.init();
  const syncer = new SiteSyncer({
    store,
    root: ROOT,
    dataDir: DATA_DIR,
    repo: process.env.GITHUB_REPO || 'yuji-bird-journal',
    branch: process.env.GITHUB_BRANCH || 'main',
  });
  await syncer.init();
  const geoService = createGeoService({ dataDir: DATA_DIR });
  const speciesOnline = createSpeciesOnlineService({ dataDir: DATA_DIR });

  const adminAuth = await resolveAdminPassword();
  const sessionInfo = resolveSessionSecret();
  if (sessionInfo.ephemeral) {
    console.warn('[yuji] SESSION_SECRET 未设置，本次启动使用临时密钥；重启后管理员需要重新登录。');
  } else if (sessionInfo.secret.length < 32) {
    console.warn('[yuji] SESSION_SECRET 少于 32 个字符，建议换成足够长的随机字符串。');
  }
  const auth = createAuth({
    adminPassword: adminAuth.password,
    sessionSecret: sessionInfo.secret,
    sessionTtlMs: SESSION_TTL_MS,
  });

  const app = express();
  app.disable('x-powered-by');
  if (process.env.TRUST_PROXY === '1') app.set('trust proxy', 1);

  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    next();
  });

  // ---- Public read-only API ------------------------------------------------
  app.get('/api/health', (req, res) => {
    res.json({ ok: true, name: 'yuji-bird-journal' });
  });

  app.get('/api/session', auth.session);

  app.get('/api/content', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json(await store.getContent());
  });

  // ---- Online helpers for the desktop editors ------------------------------
  // Province → city lists (Aliyun DataV, cached) and on-demand bird lookup
  // (iNaturalist, Aves species only, cached). Used only while editing.
  app.get('/api/geo/provinces', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json(await geoService.getProvinces());
  });

  app.get('/api/geo/cities', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json(await geoService.getCities(String(req.query.province || '')));
  });

  app.get('/api/species/online/suggest', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json(await speciesOnline.suggest(String(req.query.q || '')));
  });

  app.get('/api/species/online/detail', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json(await speciesOnline.detail(req.query.taxonId));
  });

  // ---- Admin authentication ------------------------------------------------
  app.post('/api/admin/login', express.json({ limit: '16kb' }), auth.login);
  app.post('/api/admin/logout', auth.logout);

  // ---- Admin-only write API ------------------------------------------------
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: UPLOAD_LIMIT, files: 2, fields: 6, fieldSize: 2 * 1024 * 1024 },
  });
  const uploadFields = upload.fields([
    { name: 'full', maxCount: 1 },
    { name: 'thumb', maxCount: 1 },
  ]);

  app.post('/api/admin/sightings', auth.requireAdmin, uploadFields, async (req, res) => {
    const rawDraft = normalizeDraft(parseJsonField(req.body.data, '照片数据'));
    const files = getUploadedFiles(req);
    const meta = parseJsonField(req.body.meta, '图片信息');
    const record = await store.createSighting(rawDraft, files, meta);
    res.status(201).json({ sighting: record });
  });

  app.put('/api/admin/sightings/:id', auth.requireAdmin, uploadFields, async (req, res) => {
    const rawDraft = normalizeDraft(parseJsonField(req.body.data, '照片数据'));
    const files = getUploadedFiles(req);
    const hasFiles = Boolean(files.full || files.thumb);
    const meta = hasFiles ? parseJsonField(req.body.meta, '图片信息') : undefined;
    const record = await store.updateSighting(req.params.id, rawDraft, files, meta);
    res.json({ sighting: record });
  });

  app.delete('/api/admin/sightings/:id', auth.requireAdmin, async (req, res) => {
    await store.deleteSighting(req.params.id);
    res.status(204).end();
  });

  app.put(
    '/api/admin/settings/home',
    auth.requireAdmin,
    express.json({ limit: '32kb' }),
    async (req, res) => {
      const raw = req.body && typeof req.body === 'object' && req.body.home ? req.body.home : req.body;
      const home = await store.updateHomeSettings(raw);
      res.json({ settings: { home } });
    },
  );

  app.get('/api/admin/export', auth.requireAdmin, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json(await store.exportBackup());
  });

  app.post(
    '/api/admin/import',
    auth.requireAdmin,
    express.json({ limit: '320mb', type: 'application/json' }),
    async (req, res) => {
      const result = await store.importBackup(req.body);
      res.json(result);
    },
  );

  // ---- Desktop Studio API (loopback only) ----------------------------------
  const studioEnabled =
    process.env.STUDIO_ENABLED === '1' ||
    (process.env.STUDIO_ENABLED !== '0' && ['127.0.0.1', 'localhost', '::1'].includes(HOST));
  if (studioEnabled) {
    const equipment = createEquipmentService({ dataDir: DATA_DIR, store });
    registerStudioRoutes(app, {
      store,
      syncer,
      equipment,
      uploadFields,
      getUploadedFiles,
      parseJsonField,
      normalizeDraft,
      enabled: true,
    });
    equipment.warm();
  }

  app.use('/api', (req, res) => {
    res.status(404).json({ error: '接口不存在' });
  });

  // ---- Uploaded photos and the built frontend ------------------------------
  app.use(
    '/uploads',
    express.static(store.uploadDir, {
      index: false,
      dotfiles: 'deny',
      fallthrough: true,
      etag: true,
      immutable: true,
      maxAge: '30d',
      setHeaders(res) {
        res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
        res.setHeader('X-Content-Type-Options', 'nosniff');
      },
    }),
  );

  if (!existsSync(join(DIST_DIR, 'index.html'))) {
    console.warn(`[yuji] 未找到 ${join(DIST_DIR, 'index.html')}，请先运行 pnpm build 构建前端。`);
  }

  app.use(
    express.static(DIST_DIR, {
      index: 'index.html',
      setHeaders(res, filePath) {
        if (filePath.includes(`${join(DIST_DIR, 'assets')}`)) {
          res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        } else if (/\.(?:webp|png|jpe?g|svg|woff2)$/i.test(filePath)) {
          res.setHeader('Cache-Control', 'public, max-age=86400');
        } else if (filePath.endsWith('index.html')) {
          res.setHeader('Cache-Control', 'no-cache');
        }
      },
    }),
  );

  // SPA fallback for any non-API GET (the app itself uses hash routes).
  app.get(/^(?!\/api(?:\/|$)|\/uploads(?:\/|$)).*/, (req, res, next) => {
    res.setHeader('Cache-Control', 'no-cache');
    res.sendFile(join(DIST_DIR, 'index.html'), (err) => {
      if (err) next(err);
    });
  });

  app.use((req, res) => {
    res.status(404).json({ error: '未找到资源' });
  });

  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    if (res.headersSent) return next(err);
    let status = err instanceof HttpError ? err.status : err.status || err.statusCode || 500;
    let message = err instanceof HttpError ? err.message : '服务器内部错误';
    if (err instanceof multer.MulterError) {
      status = err.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
      message =
        err.code === 'LIMIT_FILE_SIZE'
          ? '单张照片不能超过 16 MB'
          : err.code === 'LIMIT_FILE_COUNT' || err.code === 'LIMIT_UNEXPECTED_FILE'
            ? '照片上传字段不正确或文件过多'
            : '照片上传失败';
    } else if (err?.type === 'entity.too.large') {
      status = 413;
      message = '提交内容过大（备份文件上限 300 MB）';
    } else if (err?.type === 'entity.parse.failed' || (err instanceof SyntaxError && err.status === 400)) {
      status = 400;
      message = '请求数据不是有效的 JSON';
    }
    if (status >= 500) console.error('[yuji] request failed:', err);
    res.setHeader('Cache-Control', 'no-store');
    res.status(status).json({ error: message });
  });

  const server = app.listen(PORT, HOST, () => {
    console.log(`\n羽迹 · 观鸟图鉴 已启动：http://${HOST === '0.0.0.0' ? 'localhost' : HOST}:${PORT}`);
    console.log(`  公开站点：/            管理员 API：/api/admin/*`);
    if (studioEnabled) console.log(`  桌面工作台：/studio    Studio API：/api/studio/*`);
    console.log(`  数据目录：${DATA_DIR}`);
    if (adminAuth.source === 'env') {
      console.log('  管理员密码来源：环境变量 ADMIN_PASSWORD');
    } else if (adminAuth.source === 'generated') {
      console.log(`  已生成管理员初始密码并保存到：${adminAuth.file}`);
    } else {
      console.log(`  管理员密码文件：${adminAuth.file}`);
    }
    console.log('');
  });

  const shutdown = () => {
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 3000).unref();
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((err) => {
  console.error('[yuji] 启动失败：', err);
  process.exit(1);
});
