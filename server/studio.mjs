// Local-only desktop Studio API. Enabled by default when the server binds to
// loopback (the Electron app and local development), disabled on public hosts.
import express from 'express';
import { HttpError } from './validation.mjs';

export function registerStudioRoutes(
  app,
  { store, syncer, equipment, uploadFields, getUploadedFiles, parseJsonField, normalizeDraft, enabled },
) {
  if (!enabled) return;

  app.get('/api/studio/state', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const [content, github, sync] = await Promise.all([
      store.getContent(),
      syncer.githubStatus(),
      syncer.status(),
    ]);
    res.json({ content, github, sync });
  });

  app.put('/api/studio/site', express.json({ limit: '4mb' }), async (req, res) => {
    const raw = req.body && typeof req.body === 'object' ? req.body : {};
    if (!raw.site || typeof raw.site !== 'object' || Array.isArray(raw.site)) {
      throw new HttpError(400, '缺少页面设置 site');
    }
    const site = await store.updateSite(raw.site);
    let home;
    if (raw.home && typeof raw.home === 'object' && !Array.isArray(raw.home)) {
      home = await store.updateHomeSettings(raw.home);
    } else {
      home = (await store.getContent()).settings.home;
    }
    res.json({ site, home });
  });

  app.post('/api/studio/sightings', uploadFields, async (req, res) => {
    const draft = normalizeDraft(parseJsonField(req.body.data, '照片数据'));
    const files = getUploadedFiles(req);
    const meta = parseJsonField(req.body.meta, '图片信息');
    const record = await store.createSighting(draft, files, meta);
    res.status(201).json({ sighting: record });
  });

  app.put('/api/studio/sightings/:id', uploadFields, async (req, res) => {
    const draft = normalizeDraft(parseJsonField(req.body.data, '照片数据'));
    const files = getUploadedFiles(req);
    const hasFiles = Boolean(files.full || files.thumb);
    const meta = hasFiles ? parseJsonField(req.body.meta, '图片信息') : undefined;
    const record = await store.updateSighting(req.params.id, draft, files, meta);
    res.json({ sighting: record });
  });

  app.delete('/api/studio/sightings/:id', async (req, res) => {
    await store.deleteSighting(req.params.id);
    res.status(204).end();
  });

  app.delete('/api/studio/species/:id', async (req, res) => {
    await store.deleteCustomSpecies(req.params.id);
    res.status(204).end();
  });

  app.get('/api/studio/places', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ places: await store.getPlaces() });
  });

  app.post('/api/studio/places', express.json({ limit: '32kb' }), async (req, res) => {
    const location = req.body && typeof req.body === 'object' ? req.body.location : null;
    const place = await store.rememberPlace(location);
    if (!place) throw new HttpError(400, '地点信息不完整，无法加入地点标签');
    res.json({ place, places: await store.getPlaces() });
  });

  app.get('/api/studio/equipment', async (req, res) => {
    if (!equipment) throw new HttpError(503, '器材目录服务尚未就绪');
    res.setHeader('Cache-Control', 'no-store');
    const kind = String(req.query.kind || 'camera');
    const q = String(req.query.q || '');
    const limit = Number(req.query.limit) || 120;
    res.json(await equipment.query({ kind, q, limit }));
  });

  app.get('/api/studio/sync/status', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json(await syncer.status());
  });

  app.post('/api/studio/sync/run', async (req, res) => {
    if (syncer.busy) {
      res.status(409).json({ error: '正在同步中，请等待当前同步完成。', sync: await syncer.status() });
      return;
    }
    const info = syncer._tokenInfo();
    if (!info.token) {
      res.status(400).json({ error: '尚未连接 GitHub，请先在同步页完成连接。', sync: await syncer.status() });
      return;
    }
    const result = await syncer.startSync();
    if (!result.started && syncer.busy) {
      res.status(409).json({ error: '正在同步中，请等待当前同步完成。', sync: result.sync });
      return;
    }
    res.status(202).json({ sync: result.sync });
  });

  app.get('/api/studio/github/status', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json(await syncer.githubStatus());
  });

  app.post('/api/studio/github/device/start', async (req, res) => {
    try {
      res.json(await syncer.startDeviceFlow());
    } catch (err) {
      res.status(502).json({ error: err instanceof Error ? err.message : '无法连接 GitHub 设备登录' });
    }
  });

  app.post('/api/studio/github/device/poll', async (req, res) => {
    try {
      res.json(await syncer.pollDeviceFlow());
    } catch (err) {
      res.status(502).json({ error: err instanceof Error ? err.message : 'GitHub 授权失败' });
    }
  });

  app.post('/api/studio/github/token', express.json({ limit: '16kb' }), async (req, res) => {
    try {
      res.json(await syncer.saveToken(req.body?.token));
    } catch (err) {
      const message = err instanceof Error ? err.message : 'GitHub Token 验证失败';
      res.status(message.includes('格式') ? 400 : 502).json({ error: message });
    }
  });

  app.post('/api/studio/github/disconnect', async (req, res) => {
    res.json(await syncer.disconnect());
  });
}
