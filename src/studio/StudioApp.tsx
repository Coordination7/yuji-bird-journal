import { useEffect, useMemo, useRef, useState, type ComponentType } from 'react';
import {
  ArrowUpRight,
  BookOpen,
  CloudUpload,
  Globe,
  Images,
  LayoutDashboard,
  LayoutTemplate,
  ListOrdered,
  LoaderCircle,
  RefreshCw,
  Save,
} from 'lucide-react';
import RecordModal from '../components/RecordModal';
import { LogoMark } from '../components/Brand';
import { SAMPLE_SIGHTINGS } from '../data/sampleSightings';
import { nextCatalogNo } from '../lib/format';
import {
  createDefaultSiteConfig,
  normalizeSiteConfig,
  resolveHeroSlides,
  type PageId,
  type SiteConfig,
} from '../lib/siteConfig';
import type { HomeSettings, SightingDraft, SightingRecord } from '../lib/types';
import * as studioApi from './studioApi';
import {
  StudioApiError,
  errorText,
  type GithubStatus,
  type StudioContent,
  type StudioState,
  type SyncStatus,
} from './studioApi';
import {
  buildStudioView,
  getVisibleRecords,
  normalizeRemoteRecord,
  type StudioView,
} from './studioData';
import LayoutPage from './LayoutPage';
import MediaOrderPage from './MediaOrderPage';
import OverviewPage from './OverviewPage';
import PhotosPage from './PhotosPage';
import SpeciesEditorPage from './SpeciesEditorPage';
import SyncPage from './SyncPage';
import { ToastStack } from './studioUi';
import {
  INITIAL_STUDIO_UI,
  isStudioPage,
  type DeviceFlowState,
  type OrderTab,
  type SaveOptions,
  type StudioPage,
  type StudioToast,
  type StudioToastKind,
  type StudioUiState,
} from './types';
import './studio.css';

interface NavItem {
  id: StudioPage;
  label: string;
  kicker: string;
  icon: ComponentType<{ size?: number | string; 'aria-hidden'?: boolean | 'true' | 'false' }>;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'overview', label: '概览', kicker: 'STUDIO · OVERVIEW', icon: LayoutDashboard },
  { id: 'photos', label: '照片', kicker: 'STUDIO · COLLECTION', icon: Images },
  { id: 'species', label: '物种词条', kicker: 'STUDIO · SPECIES', icon: BookOpen },
  { id: 'layout', label: '页面布局', kicker: 'STUDIO · LAYOUT', icon: LayoutTemplate },
  { id: 'order', label: '图片与顺序', kicker: 'STUDIO · MEDIA & ORDER', icon: ListOrdered },
  { id: 'sync', label: '同步发布', kicker: 'STUDIO · PUBLISH', icon: CloudUpload },
];

function readPageFromHash(): StudioPage {
  const raw = window.location.hash.replace(/^#\/?/, '');
  return isStudioPage(raw) ? raw : 'overview';
}

function safeHome(raw: Partial<HomeSettings> | null | undefined): HomeSettings {
  return {
    heroRecordId: typeof raw?.heroRecordId === 'string' ? raw.heroRecordId : null,
    title: typeof raw?.title === 'string' ? raw.title : '',
    subtitle: typeof raw?.subtitle === 'string' ? raw.subtitle : '',
  };
}

export default function StudioApp() {
  /* ---- Server snapshot + editable draft ---------------------------------- */
  const [content, setContent] = useState<StudioContent | null>(null);
  const [site, setSite] = useState<SiteConfig>(() => createDefaultSiteConfig());
  const [savedSite, setSavedSite] = useState<SiteConfig>(() => createDefaultSiteConfig());
  const [home, setHome] = useState<HomeSettings>({ heroRecordId: null, title: '', subtitle: '' });
  const [savedHome, setSavedHome] = useState<HomeSettings>({
    heroRecordId: null,
    title: '',
    subtitle: '',
  });
  const [github, setGithub] = useState<GithubStatus | null>(null);
  const [sync, setSync] = useState<SyncStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  /* ---- UI state kept at the top so switching pages never loses it -------- */
  const [ui, setUiState] = useState<StudioUiState>(() => ({
    ...INITIAL_STUDIO_UI,
    page: readPageFromHash(),
  }));
  const [toasts, setToasts] = useState<StudioToast[]>([]);
  const [photoModal, setPhotoModal] = useState<{
    editing: SightingRecord | null;
    initialSpeciesId?: string;
  } | null>(null);
  const [busyPhotoId, setBusyPhotoId] = useState<string | null>(null);

  /* ---- Sync / GitHub device flow ----------------------------------------- */
  const [syncWatch, setSyncWatch] = useState(false);
  const [device, setDevice] = useState<DeviceFlowState | null>(null);
  const [deviceBusy, setDeviceBusy] = useState(false);
  const [githubBusy, setGithubBusy] = useState(false);
  const [deviceError, setDeviceError] = useState<string | null>(null);
  const [tokenPanelOpen, setTokenPanelOpen] = useState(false);
  const [githubToken, setGithubToken] = useState('');
  const [tokenBusy, setTokenBusy] = useState(false);
  const [tokenError, setTokenError] = useState<string | null>(null);

  const toastSeq = useRef(0);
  const scrollRef = useRef<HTMLDivElement>(null);
  const savingRef = useRef(false);
  const devicePollingRef = useRef(false);
  const photoSaveKindRef = useRef<'created' | 'remote' | 'sample' | null>(null);

  // Always-fresh mirrors for async handlers / effects.
  const siteRef = useRef(site);
  siteRef.current = site;
  const homeRef = useRef(home);
  homeRef.current = home;
  const contentRef = useRef(content);
  contentRef.current = content;

  const normalizedSite = useMemo(() => normalizeSiteConfig(site), [site]);
  const dirty = useMemo(
    () =>
      JSON.stringify(normalizedSite) !== JSON.stringify(savedSite) ||
      home.title !== savedHome.title ||
      home.subtitle !== savedHome.subtitle ||
      home.heroRecordId !== savedHome.heroRecordId,
    [normalizedSite, savedSite, home, savedHome],
  );
  const dirtyRef = useRef(dirty);
  dirtyRef.current = dirty;

  const view = useMemo<StudioView | null>(
    () => (content ? buildStudioView(site, home, content) : null),
    [site, home, content],
  );
  const viewRef = useRef(view);
  viewRef.current = view;

  /* ---- Toasts ------------------------------------------------------------ */
  const pushToast = (kind: StudioToastKind, message: string) => {
    const id = ++toastSeq.current;
    setToasts((prev) => [...prev.slice(-3), { id, kind, message }]);
    window.setTimeout(
      () => setToasts((prev) => prev.filter((toast) => toast.id !== id)),
      kind === 'error' ? 7000 : 4400,
    );
  };
  const dismissToast = (id: number) =>
    setToasts((prev) => prev.filter((toast) => toast.id !== id));
  const pushToastRef = useRef(pushToast);
  pushToastRef.current = pushToast;

  /* ---- Navigation -------------------------------------------------------- */
  const setUi = (patch: Partial<StudioUiState>) =>
    setUiState((prev) => ({ ...prev, ...patch }));

  const goPage = (
    page: StudioPage,
    options?: { orderTab?: OrderTab; layoutTab?: PageId },
  ) => {
    setUiState((prev) => ({
      ...prev,
      page,
      ...(options?.orderTab ? { orderTab: options.orderTab } : {}),
      ...(options?.layoutTab ? { layoutTab: options.layoutTab } : {}),
    }));
    try {
      window.history.replaceState(
        null,
        '',
        `${window.location.pathname}${window.location.search}#${page}`,
      );
    } catch {
      // hash sync is a progressive enhancement only
    }
    if (scrollRef.current) scrollRef.current.scrollTop = 0;
  };

  useEffect(() => {
    if (window.location.hash.replace(/^#\/?/, '') !== readPageFromHash()) {
      try {
        window.history.replaceState(
          null,
          '',
          `${window.location.pathname}${window.location.search}#${readPageFromHash()}`,
        );
      } catch {
        // ignore
      }
    }
    const onHash = () => {
      const page = window.location.hash.replace(/^#\/?/, '');
      if (isStudioPage(page)) {
        setUiState((prev) => (prev.page === page ? prev : { ...prev, page }));
        if (scrollRef.current) scrollRef.current.scrollTop = 0;
      }
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  /* ---- Boot / load ------------------------------------------------------- */
  const applyFreshState = (st: StudioState) => {
    const freshSite = normalizeSiteConfig(st.content.site);
    const freshHome = safeHome(st.content.settings.home);
    setContent(st.content);
    setGithub(st.github);
    setSync(st.sync);
    setSite(freshSite);
    setSavedSite(freshSite);
    setHome(freshHome);
    setSavedHome(freshHome);
  };

  const load = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const st = await studioApi.getStudioState();
      applyFreshState(st);
    } catch (error) {
      setLoadError(errorText(error));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Studio document chrome: full-height layout, title, no public header/footer.
  useEffect(() => {
    document.documentElement.classList.add('studio-mode');
    document.body.classList.add('studio-mode');
    const previousTitle = document.title;
    document.title = '羽迹工作台 · Studio';
    return () => {
      document.documentElement.classList.remove('studio-mode');
      document.body.classList.remove('studio-mode');
      document.title = previousTitle;
    };
  }, []);

  // Warn when closing / refreshing with unsaved edits.
  useEffect(() => {
    if (!dirty) return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [dirty]);

  /* ---- Re-fetch helpers -------------------------------------------------- */
  /** Refresh server snapshot while preserving an in-progress draft when dirty. */
  const refreshSnapshot = async (): Promise<boolean> => {
    try {
      const st = await studioApi.getStudioState();
      const freshSite = normalizeSiteConfig(st.content.site);
      const freshHome = safeHome(st.content.settings.home);
      setContent(st.content);
      setGithub(st.github);
      setSync(st.sync);
      setSavedSite(freshSite);
      setSavedHome(freshHome);
      if (!dirtyRef.current) {
        setSite(freshSite);
        setHome(freshHome);
      }
      return true;
    } catch {
      return false;
    }
  };

  const refreshStatus = async () => {
    const ok = await refreshSnapshot();
    if (ok) pushToast('success', '已刷新工作台数据与同步状态');
    else pushToast('error', '刷新失败：无法连接本地工作台服务');
  };

  /* ---- Save -------------------------------------------------------------- */
  const saveSite = async (options: SaveOptions = {}): Promise<boolean> => {
    if (savingRef.current) return false;
    savingRef.current = true;
    setSaving(true);
    try {
      let nextSite = normalizeSiteConfig(options.site ?? siteRef.current);
      let nextHome = safeHome(options.home ?? homeRef.current);
      const contentNow = contentRef.current;
      if (contentNow) {
        const visible = getVisibleRecords(nextSite, contentNow);
        const visibleIds = new Set(visible.map((record) => record.id));
        const rawHero = nextSite.heroSlides.filter((id) => visibleIds.has(id));
        if (rawHero.length > 0) {
          nextSite = { ...nextSite, heroSlides: rawHero };
          const effective = resolveHeroSlides(
            visible,
            nextSite,
            nextHome.heroRecordId,
          ).map((record) => record.id);
          nextSite = { ...nextSite, heroSlides: effective };
          nextHome = { ...nextHome, heroRecordId: effective[0] ?? nextHome.heroRecordId };
        } else if (nextSite.heroSlides.length > 0) {
          // Drop stale ids so the "no custom slideshow" fallback is explicit.
          nextSite = { ...nextSite, heroSlides: [] };
        }
        // A stale remote hero id would be rejected by updateHomeSettings.
        if (nextHome.heroRecordId && !visibleIds.has(nextHome.heroRecordId)) {
          nextHome = { ...nextHome, heroRecordId: null };
        }
      }
      const result = await studioApi.saveStudioSite(nextSite, nextHome);
      const savedS = normalizeSiteConfig(result.site);
      const savedH = safeHome(result.home);
      setSite(savedS);
      setSavedSite(savedS);
      setHome(savedH);
      setSavedHome(savedH);
      setContent((prev) =>
        prev ? { ...prev, site: result.site, settings: { home: savedH } } : prev,
      );
      pushToast('success', options.message ?? '更改已保存到本地');
      return true;
    } catch (error) {
      pushToast('error', `保存失败：${errorText(error)}`);
      return false;
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  /* ---- Sync polling + completion ----------------------------------------- */
  useEffect(() => {
    if (sync?.busy && !syncWatch) setSyncWatch(true);
  }, [sync?.busy, syncWatch]);

  useEffect(() => {
    if (!syncWatch) return;
    let cancelled = false;
    const tick = async () => {
      try {
        const next = await studioApi.getSyncStatus();
        if (!cancelled) setSync(next);
      } catch {
        // transient network hiccup: keep the interval alive and retry
      }
    };
    void tick();
    const timer = window.setInterval(() => void tick(), 1500);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [syncWatch]);

  useEffect(() => {
    if (!syncWatch || !sync) return;
    if (sync.busy) return;
    const terminal =
      sync.phase === 'success' ||
      sync.phase === 'up_to_date' ||
      sync.phase === 'error' ||
      sync.phase === 'idle';
    if (!terminal) return;
    setSyncWatch(false);
    if (sync.phase === 'success') {
      pushToastRef.current('success', '同步完成，GitHub Pages 正在重建（约 1–2 分钟）。');
      void refreshSnapshot();
    } else if (sync.phase === 'up_to_date') {
      pushToastRef.current('success', '内容已是最新，无需发布。');
      void refreshSnapshot();
    } else if (sync.phase === 'error') {
      pushToastRef.current('error', `同步失败：${sync.error || sync.message || '未知错误'}`);
    } else {
      pushToastRef.current('info', '同步未启动，请稍后重试。');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sync, syncWatch]);

  const runSync = async () => {
    if (sync?.busy || savingRef.current) return;
    if (dirtyRef.current) {
      const saved = await saveSite();
      if (!saved) return;
    }
    try {
      const result = await studioApi.runStudioSync();
      setSync(result.sync);
      setSyncWatch(true);
      if (result.sync.busy) {
        pushToast('info', `已开始同步：${result.sync.message || '正在准备…'}`);
      }
    } catch (error) {
      if (error instanceof StudioApiError) {
        if (error.status === 409) {
          if (error.sync) setSync(error.sync);
          setSyncWatch(true);
          pushToast('info', '已有同步正在进行中，已继续跟踪进度。');
          return;
        }
        if (error.status === 400) {
          if (error.sync) setSync(error.sync);
          pushToast('error', error.message || '尚未连接 GitHub，请先在同步页完成连接。');
          if (ui.page !== 'sync') goPage('sync');
          return;
        }
      }
      pushToast('error', `同步失败：${errorText(error)}`);
    }
  };

  /* ---- GitHub device flow ------------------------------------------------ */
  const startGithubConnect = async () => {
    if (deviceBusy) return;
    setDeviceBusy(true);
    setDeviceError(null);
    try {
      const started = await studioApi.startGithubDeviceFlow();
      setDevice({
        userCode: started.userCode,
        verificationUri: started.verificationUri,
        expiresIn: started.expiresIn,
        interval: started.interval,
        startedAt: Date.now(),
        status: 'waiting',
      });
    } catch (error) {
      const message = errorText(error);
      setDeviceError(message);
      // Device flow can be blocked by network restrictions — reveal the PAT fallback.
      setTokenPanelOpen(true);
      pushToast('error', `无法发起 GitHub 设备码登录：${message}`);
    } finally {
      setDeviceBusy(false);
    }
  };

  const connectWithToken = async () => {
    if (tokenBusy) return;
    const token = githubToken.trim();
    if (!token) {
      setTokenError('请输入 GitHub Token 后再连接。');
      return;
    }
    setTokenBusy(true);
    setTokenError(null);
    try {
      const result = await studioApi.connectGithubWithToken(token);
      setGithubToken('');
      setTokenPanelOpen(false);
      setDeviceError(null);
      setDevice(null);
      setTokenError(null);
      try {
        const st = await studioApi.getStudioState();
        setGithub(st.github);
        setSync(st.sync);
      } catch {
        try {
          const status = await studioApi.getGithubStatus();
          setGithub(status);
        } catch {
          // The token is saved server-side; "从 GitHub 刷新状态" will pick it up.
        }
      }
      pushToast('success', `GitHub 已连接${result.login ? `：${result.login}` : ''}`);
    } catch (error) {
      const message = errorText(error);
      setTokenError(message);
      pushToast('error', `Token 连接失败：${message}`);
    } finally {
      setTokenBusy(false);
    }
  };

  useEffect(() => {
    if (!device || (device.status !== 'waiting' && device.status !== 'pending')) return;
    let cancelled = false;
    const poll = async () => {
      if (devicePollingRef.current) return;
      devicePollingRef.current = true;
      try {
        const res = await studioApi.pollGithubDeviceFlow();
        if (res.status === 'pending') {
          setDevice((prev) =>
            prev && (prev.status === 'waiting' || prev.status === 'pending')
              ? { ...prev, status: 'pending', message: undefined }
              : prev,
          );
        } else if (res.status === 'connected') {
          let st: StudioState | null = null;
          try {
            st = await studioApi.getStudioState();
          } catch {
            st = null;
          }
          if (st) {
            setGithub(st.github);
            setSync(st.sync);
          }
          setDevice((prev) =>
            prev && (prev.status === 'waiting' || prev.status === 'pending')
              ? { ...prev, status: 'connected', login: res.login, message: undefined }
              : prev,
          );
          setDeviceError(null);
          pushToastRef.current('success', `GitHub 已连接${res.login ? `：${res.login}` : ''}`);
        } else if (res.status === 'expired') {
          setDevice((prev) =>
            prev && (prev.status === 'waiting' || prev.status === 'pending')
              ? {
                  ...prev,
                  status: 'expired',
                  message: res.error || '设备码已过期，请重新获取。',
                }
              : prev,
          );
        } else {
          setDevice((prev) =>
            prev && (prev.status === 'waiting' || prev.status === 'pending')
              ? { ...prev, status: 'error', message: res.error || 'GitHub 授权失败，请重试。' }
              : prev,
          );
        }
      } catch {
        if (!cancelled) {
          setDevice((prev) =>
            prev && (prev.status === 'waiting' || prev.status === 'pending')
              ? { ...prev, message: '暂时无法连接本地服务，正在自动重试…' }
              : prev,
          );
        }
      } finally {
        devicePollingRef.current = false;
      }
    };
    const timer = window.setInterval(
      () => void poll(),
      Math.max(5, device.interval) * 1000,
    );
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [device?.status, device?.interval, device?.startedAt]);

  // Locally expire the code even if a poll is slow to come back.
  useEffect(() => {
    if (!device || (device.status !== 'waiting' && device.status !== 'pending')) return;
    const expire = () =>
      setDevice((prev) =>
        prev && (prev.status === 'waiting' || prev.status === 'pending')
          ? { ...prev, status: 'expired', message: '设备码已过期，请重新获取。' }
          : prev,
      );
    const remaining = device.startedAt + device.expiresIn * 1000 - Date.now();
    if (remaining <= 0) {
      expire();
      return;
    }
    const timer = window.setTimeout(expire, remaining + 250);
    return () => window.clearTimeout(timer);
  }, [device?.status, device?.startedAt, device?.expiresIn]);

  const disconnectGithub = async () => {
    if (githubBusy || sync?.busy) return;
    if (
      !window.confirm(
        '确认断开当前 GitHub 连接吗？断开后将无法一键同步，直到重新连接或恢复凭据。',
      )
    ) {
      return;
    }
    setGithubBusy(true);
    try {
      await studioApi.disconnectGithub();
      setDevice(null);
      const st = await studioApi.getStudioState();
      setGithub(st.github);
      setSync(st.sync);
      if (st.github.connected) {
        pushToast(
          'info',
          st.github.source === 'dev' || st.github.source === 'env'
            ? `已清除工作台保存的授权；当前仍通过${st.github.source === 'dev' ? '本机开发凭据' : '环境变量凭据'}保持连接。`
            : '已清除保存的授权，但检测到其他来源的凭据仍处于连接状态。',
        );
      } else {
        pushToast('success', '已断开 GitHub 连接');
      }
    } catch (error) {
      pushToast('error', `断开连接失败：${errorText(error)}`);
    } finally {
      setGithubBusy(false);
    }
  };

  /* ---- Photo CRUD via RecordModal ---------------------------------------- */
  const refreshContentAfterPhoto = async () => {
    try {
      const st = await studioApi.getStudioState();
      const freshSite = normalizeSiteConfig(st.content.site);
      const freshHome = safeHome(st.content.settings.home);
      setContent(st.content);
      setGithub(st.github);
      setSync(st.sync);
      setSavedSite(freshSite);
      setSavedHome(freshHome);
      if (!dirtyRef.current) {
        setSite(freshSite);
        setHome(freshHome);
      }
    } catch {
      pushToast('info', '照片已写入本地，但刷新列表失败；请稍后点击概览页的「刷新数据」。');
    }
  };

  const handlePhotoSubmit = async (
    draft: SightingDraft,
    editing: SightingRecord | null,
  ): Promise<SightingRecord> => {
    if (!editing) {
      let created: SightingRecord;
      try {
        created = await studioApi.createStudioSighting(draft);
      } catch (error) {
        throw new Error(errorText(error));
      }
      await refreshContentAfterPhoto();
      photoSaveKindRef.current = 'created';
      setUiState((prev) => ({
        ...prev,
        photoQuery: '',
        photoSpecies: 'all',
        photoSource: 'all',
      }));
      return normalizeRemoteRecord(created);
    }

    if (editing.isSample) {
      if (draft.photo) {
        throw new Error(
          '内置示例照片不支持在此替换图片。可以上传一张新照片，再在照片列表中隐藏旧示例；原图和目录号保持不变。',
        );
      }
      if (draft.newSpecies) {
        throw new Error(
          '内置示例照片不支持新建鸟种。请选择一个已有鸟种，或上传新照片时再新建鸟种。',
        );
      }
      const prevOverride = siteRef.current.sampleOverrides[editing.id] ?? {};
      const nextOverride = {
        ...prevOverride,
        speciesId: draft.speciesId,
        note: draft.note,
        date: draft.date,
        location: draft.location,
        exif: draft.exif,
        tags: draft.tags,
      };
      setSite((prev) => ({
        ...prev,
        sampleOverrides: { ...prev.sampleOverrides, [editing.id]: nextOverride },
      }));
      photoSaveKindRef.current = 'sample';
      return {
        ...editing,
        speciesId: draft.speciesId,
        note: draft.note,
        date: draft.date,
        location: draft.location,
        exif: draft.exif,
        tags: draft.tags,
      };
    }

    let updated: SightingRecord;
    try {
      updated = await studioApi.updateStudioSighting(editing.id, draft);
    } catch (error) {
      throw new Error(errorText(error));
    }
    await refreshContentAfterPhoto();
    photoSaveKindRef.current = 'remote';
    return normalizeRemoteRecord(updated);
  };

  const handlePhotoSaved = (record: SightingRecord) => {
    const kind = photoSaveKindRef.current;
    photoSaveKindRef.current = null;
    setPhotoModal(null);
    if (kind === 'created') {
      pushToast('success', `照片已添加：No.${record.catalogNo}，并保存到本地内容。`);
    } else if (kind === 'remote') {
      pushToast('success', `照片 No.${record.catalogNo} 已更新并保存到本地内容。`);
    } else if (kind === 'sample') {
      pushToast(
        'info',
        `示例照片 No.${record.catalogNo} 的修改已加入待保存更改；点击「保存更改」后写入本地站点配置。`,
      );
    }
  };

  const hideSample = (record: SightingRecord) => {
    const prev = siteRef.current;
    if (prev.hiddenSampleIds.includes(record.id)) return;
    const nextSite: SiteConfig = {
      ...prev,
      hiddenSampleIds: [...prev.hiddenSampleIds, record.id],
      heroSlides: prev.heroSlides.filter((id) => id !== record.id),
    };
    setSite(normalizeSiteConfig(nextSite));
    if (homeRef.current.heroRecordId === record.id) {
      setHome({ ...homeRef.current, heroRecordId: null });
    }
    pushToast(
      'info',
      `已隐藏示例照片 No.${record.catalogNo}；公开站点将不再显示它，保存后生效。可在「显示已隐藏」中恢复。`,
    );
  };

  const unhideSample = (record: SightingRecord) => {
    const prev = siteRef.current;
    setSite(
      normalizeSiteConfig({
        ...prev,
        hiddenSampleIds: prev.hiddenSampleIds.filter((id) => id !== record.id),
      }),
    );
    pushToast(
      'info',
      `已取消隐藏示例照片 No.${record.catalogNo}；保存后公开站点会重新显示它（不会自动回到轮播）。`,
    );
  };

  const deleteRemote = async (record: SightingRecord) => {
    if (busyPhotoId) return;
    const speciesName = viewRef.current?.speciesById.get(record.speciesId)?.name ?? '未知鸟种';
    if (
      !window.confirm(
        `确认删除照片 No.${record.catalogNo}「${speciesName}」吗？\n\n照片文件与这条记录会从本地数据中移除，无法恢复；相关的轮播、封面与排序引用会自动清理。`,
      )
    ) {
      return;
    }
    setBusyPhotoId(record.id);
    try {
      await studioApi.deleteStudioSighting(record.id);
      const st = await studioApi.getStudioState();
      const freshSite = normalizeSiteConfig(st.content.site);
      const freshHome = safeHome(st.content.settings.home);
      const prevSite = siteRef.current;
      const prevHome = homeRef.current;
      const hadRefs =
        prevSite.photoOrder.includes(record.id) ||
        prevSite.heroSlides.includes(record.id) ||
        Object.values(prevSite.speciesCovers).includes(record.id) ||
        prevHome.heroRecordId === record.id;
      const nextCovers: Record<string, string> = {};
      for (const [speciesId, photoId] of Object.entries(prevSite.speciesCovers)) {
        if (photoId !== record.id) nextCovers[speciesId] = photoId;
      }
      const nextSite = normalizeSiteConfig({
        ...prevSite,
        photoOrder: prevSite.photoOrder.filter((id) => id !== record.id),
        heroSlides: prevSite.heroSlides.filter((id) => id !== record.id),
        speciesCovers: nextCovers,
      });
      const nextHome =
        prevHome.heroRecordId === record.id
          ? { ...prevHome, heroRecordId: null }
          : prevHome;
      setContent(st.content);
      setGithub(st.github);
      setSync(st.sync);
      setSavedSite(freshSite);
      setSavedHome(freshHome);
      setSite(nextSite);
      setHome(nextHome);
      pushToast(
        'success',
        hadRefs
          ? `已删除照片 No.${record.catalogNo}，并清理了相关轮播 / 封面 / 排序引用；请点击「保存更改」写入站点配置。`
          : `已删除照片 No.${record.catalogNo}。`,
      );
    } catch (error) {
      pushToast('error', `删除失败：${errorText(error)}`);
    } finally {
      setBusyPhotoId(null);
    }
  };

  const openOverviewAdd = () => {
    goPage('photos');
    setPhotoModal({ editing: null });
  };

  /* ---- Render: boot / load error ----------------------------------------- */
  if (loading) {
    return (
      <div className="studio-boot">
        <div className="studio-boot-card">
          <span className="studio-boot-logo">
            <LogoMark size={46} />
          </span>
          <span className="st-eyebrow">YUJI STUDIO · 内容工作台</span>
          <h1>羽迹 · 观鸟图鉴工作台</h1>
          <p className="studio-boot-status" role="status">
            <LoaderCircle size={16} className="spin" aria-hidden="true" />
            正在读取本机内容与同步状态…
          </p>
        </div>
      </div>
    );
  }

  if (loadError || !view || !github || !sync || !content) {
    return (
      <div className="studio-boot">
        <div className="studio-boot-card studio-boot-card--error" role="alert">
          <span className="studio-boot-logo">
            <LogoMark size={46} />
          </span>
          <span className="st-eyebrow">CONNECTION ERROR</span>
          <h1>无法打开内容工作台</h1>
          <p className="studio-boot-error">{loadError ?? '本地工作台数据不完整，请重试。'}</p>
          <ul className="studio-boot-tips">
            <li>请确认本机服务正在运行，然后点击「重新加载」。</li>
            <li>工作台只在本地 / 桌面端启用；GitHub Pages 静态站点不包含 Studio。</li>
            <li>如果问题持续，请检查本机数据目录中的文件是否可读。</li>
          </ul>
          <div className="studio-boot-actions">
            <button type="button" className="st-btn st-btn--accent" onClick={() => void load()}>
              <RefreshCw size={15} aria-hidden="true" />
              重新加载
            </button>
            <a className="st-btn st-btn--outline" href="/">
              返回公开网站
            </a>
          </div>
        </div>
      </div>
    );
  }

  /* ---- Render: main studio ----------------------------------------------- */
  const pageMeta = NAV_ITEMS.find((item) => item.id === ui.page) ?? NAV_ITEMS[0];
  const syncProgress = Math.max(0, Math.min(100, sync.progress));
  const closePhotoModal = () => setPhotoModal(null);

  return (
    <div className="studio-root">
      <aside className="studio-sidebar">
        <div className="studio-brand">
          <LogoMark size={38} className="studio-brand-mark" />
          <div className="studio-brand-text">
            <span className="studio-brand-cn">羽迹</span>
            <span className="studio-brand-en">FIELD ATLAS · STUDIO</span>
          </div>
        </div>
        <div className="studio-brand-note">
          <span>内容工作台</span>
          <em>CONTENT DESK</em>
        </div>

        <nav className="studio-nav" aria-label="工作台导航">
          <span className="studio-nav-label">工作台</span>
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = ui.page === item.id;
            const count =
              item.id === 'photos'
                ? view.records.length
                : item.id === 'species'
                  ? view.species.length
                  : null;
            return (
              <button
                key={item.id}
                type="button"
                className={`studio-nav-item${active ? ' is-active' : ''}`}
                onClick={() => goPage(item.id)}
                aria-current={active ? 'page' : undefined}
                data-studio-nav={item.id}
              >
                <Icon size={17} aria-hidden="true" />
                <span className="studio-nav-text">{item.label}</span>
                {count != null ? <span className="studio-nav-count">{count}</span> : null}
                {item.id === 'sync' && sync.busy ? (
                  <LoaderCircle
                    size={13}
                    className="spin studio-nav-sync"
                    aria-label="同步进行中"
                  />
                ) : null}
                {item.id === 'sync' && !sync.busy && sync.phase === 'error' ? (
                  <span
                    className="studio-nav-dot studio-nav-dot--error"
                    aria-label="上次同步失败"
                    title="上次同步失败"
                  />
                ) : null}
              </button>
            );
          })}
        </nav>

        <div className="studio-side-foot">
          <a className="studio-site-link" href="/" target="_blank" rel="noreferrer noopener">
            <Globe size={14} aria-hidden="true" />
            <span>查看公开网站</span>
            <ArrowUpRight size={13} aria-hidden="true" />
          </a>
          <div className="studio-side-status">
            <span
              className={`studio-side-status-dot${github.connected ? ' is-on' : ''}`}
              aria-hidden="true"
            />
            <span>
              {github.connected
                ? `GitHub · ${github.login ?? github.owner ?? '已连接'}`
                : 'GitHub 尚未连接'}
            </span>
          </div>
          <p>本地内容工作台 · 仅本机可访问 · 数据保存在本机</p>
        </div>
      </aside>

      <div className="studio-main">
        <header className="studio-topbar">
          <div className="studio-topbar-title">
            <span className="studio-topbar-kicker">{pageMeta.kicker}</span>
            <h1>{pageMeta.label}</h1>
          </div>
          <div className="studio-topbar-actions">
            <span
              className={`studio-save-state${dirty ? ' is-dirty' : ''}${saving ? ' is-saving' : ''}`}
              role="status"
              aria-live="polite"
            >
              {saving ? (
                <LoaderCircle size={13} className="spin" aria-hidden="true" />
              ) : (
                <span className="studio-save-dot" aria-hidden="true" />
              )}
              {saving ? '正在保存…' : dirty ? '有未保存的修改' : '所有更改已保存'}
            </span>
            <button
              type="button"
              className="st-btn st-btn--outline studio-topbar-save"
              onClick={() => void saveSite()}
              disabled={!dirty || saving}
              title={dirty ? '把当前所有更改写入本地数据' : '当前没有未保存的修改'}
            >
              {saving ? (
                <LoaderCircle size={15} className="spin" aria-hidden="true" />
              ) : (
                <Save size={15} aria-hidden="true" />
              )}
              {saving ? '保存中…' : '保存更改'}
            </button>
            <button
              type="button"
              className="st-btn st-btn--accent studio-topbar-sync"
              onClick={() => void runSync()}
              disabled={sync.busy || saving}
              title={
                sync.busy
                  ? '正在同步，请等待当前同步完成'
                  : dirty
                    ? '先保存更改，再同步到 GitHub Pages'
                    : '同步到 GitHub Pages'
              }
            >
              {sync.busy ? (
                <LoaderCircle size={15} className="spin" aria-hidden="true" />
              ) : (
                <CloudUpload size={15} aria-hidden="true" />
              )}
              {sync.busy ? `同步中 ${Math.round(sync.progress)}%` : '一键同步到网页'}
            </button>
          </div>
        </header>

        {sync.busy ? (
          <div className="studio-sync-strip" role="status" aria-live="polite">
            <div className="studio-sync-strip-row">
              <LoaderCircle size={14} className="spin" aria-hidden="true" />
              <span className="studio-sync-strip-msg">
                <strong>正在同步到网页</strong>
                {sync.message}
              </span>
              <span className="studio-sync-strip-pct">{Math.round(syncProgress)}%</span>
            </div>
            <div className="studio-sync-strip-bar" aria-hidden="true">
              <span style={{ width: `${syncProgress}%` }} />
            </div>
          </div>
        ) : null}

        <div className="studio-scroll" ref={scrollRef}>
          {ui.page === 'overview' ? (
            <OverviewPage
              view={view}
              site={site}
              home={home}
              github={github}
              sync={sync}
              dirty={dirty}
              saving={saving}
              onNavigate={goPage}
              onQuickAdd={openOverviewAdd}
              onSave={() => void saveSite()}
              onRefreshState={refreshStatus}
            />
          ) : null}

          {ui.page === 'photos' ? (
            <PhotosPage
              view={view}
              site={site}
              home={home}
              content={content}
              ui={ui}
              onUi={setUi}
              onSiteChange={setSite}
              onOpenModal={(options) => setPhotoModal(options)}
              onDeleteRemote={(record) => void deleteRemote(record)}
              onHideSample={hideSample}
              onUnhideSample={unhideSample}
              busyPhotoId={busyPhotoId}
              onNavigate={goPage}
            />
          ) : null}

          {ui.page === 'species' ? (
            <SpeciesEditorPage
              view={view}
              site={site}
              ui={ui}
              dirty={dirty}
              saving={saving}
              onUi={setUi}
              onSiteChange={setSite}
              onSave={saveSite}
              onNavigate={goPage}
            />
          ) : null}

          {ui.page === 'layout' ? (
            <LayoutPage
              site={site}
              home={home}
              view={view}
              ui={ui}
              onUi={setUi}
              onSiteChange={setSite}
              onHomeChange={setHome}
              pushToast={pushToast}
            />
          ) : null}

          {ui.page === 'order' ? (
            <MediaOrderPage
              view={view}
              site={site}
              home={home}
              ui={ui}
              onUi={setUi}
              onSiteChange={setSite}
              onHomeChange={setHome}
              pushToast={pushToast}
              onNavigate={goPage}
            />
          ) : null}

          {ui.page === 'sync' ? (
            <SyncPage
              github={github}
              sync={sync}
              device={device}
              dirty={dirty}
              saving={saving}
              githubBusy={githubBusy}
              deviceBusy={deviceBusy}
              onSync={runSync}
              onRefreshStatus={refreshStatus}
              onConnectGithub={startGithubConnect}
              onCancelDevice={() => setDevice(null)}
              onDisconnect={disconnectGithub}
              deviceError={deviceError}
              tokenOpen={tokenPanelOpen}
              tokenValue={githubToken}
              tokenBusy={tokenBusy}
              tokenError={tokenError}
              onToggleTokenPanel={() => setTokenPanelOpen((open) => !open)}
              onTokenChange={(value) => {
                setGithubToken(value);
                if (tokenError) setTokenError(null);
              }}
              onSubmitToken={connectWithToken}
              pushToast={pushToast}
            />
          ) : null}
        </div>
      </div>

      <ToastStack toasts={toasts} onDismiss={dismissToast} />

      {photoModal ? (
        <RecordModal
          key={photoModal.editing?.id ?? `new-${photoModal.initialSpeciesId ?? 'photo'}`}
          editing={photoModal.editing}
          initialSpeciesId={photoModal.initialSpeciesId}
          allSpecies={view.species}
          existingPhotoUrl={photoModal.editing?.image.large}
          nextCatalogNo={nextCatalogNo([...SAMPLE_SIGHTINGS, ...content.sightings])}
          onClose={closePhotoModal}
          onSubmit={handlePhotoSubmit}
          onSaved={handlePhotoSaved}
        />
      ) : null}
    </div>
  );
}
