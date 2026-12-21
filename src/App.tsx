import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { SPECIES_CATALOG, type BirdSpecies } from './data/species';
import { SAMPLE_SIGHTINGS } from './data/sampleSightings';
import { nextCatalogNo, cx } from './lib/format';
import {
  getPhotoUrls,
  type HomeSettings,
  type SightingDraft,
  type SightingRecord,
  type SpeciesWithSightings,
  type ToastKind,
} from './lib/types';
import {
  DEFAULT_SITE_CONFIG,
  applyHiddenSpecies,
  applySampleOverrides,
  applySpeciesCovers,
  applySpeciesOverrides,
  filterRecordsByHiddenSpecies,
  normalizeSiteConfig,
  resolveHeroSlides,
  resolveRecentSpecies,
  sortByPhotoOrder,
  sortSpecies,
  type SiteConfig,
} from './lib/siteConfig';
import { loadFavorites, saveFavorites } from './lib/storage';
import { STATIC_SITE } from './lib/site';
import { getCityCenter } from './lib/geo';
import {
  ApiError,
  createSighting,
  deleteSighting,
  exportBackup,
  getContent,
  getSession,
  importBackup,
  loginAdmin,
  logoutAdmin,
  updateHomeSettings,
  updateSighting,
} from './lib/api';
import { absoluteSiteUrl, useRouter } from './lib/router';
import Header from './components/Header';
import Footer from './components/Footer';
import SightingDetail from './components/SightingDetail';
import HomePage from './pages/HomePage';
import AtlasPage from './pages/AtlasPage';
import SpeciesPage from './pages/SpeciesPage';
import AboutPage from './pages/AboutPage';
import NotFoundPage from './pages/NotFoundPage';

// Core browsing routes (atlas, species, photo overlay) are bundled with the
// entry so a slow GitHub Pages connection never stalls a tiny 3–7 KB lazy chunk.
// Only the heavy map page and admin-only editors are loaded on demand.
const RecordModal = lazy(() => import('./components/RecordModal'));
const AdminLoginModal = lazy(() => import('./components/AdminLoginModal'));
const HeroSettingsModal = lazy(() => import('./components/HeroSettingsModal'));
const MapPage = lazy(() => import('./pages/MapPage'));

interface ToastState {
  id: number;
  message: string;
  kind: ToastKind;
}

interface MapFocus {
  province: string;
  city: string;
  nonce: number;
}

type Route =
  | { name: 'home' }
  | { name: 'admin' }
  | { name: 'atlas' }
  | { name: 'map' }
  | { name: 'about' }
  | { name: 'species'; speciesId: string }
  | { name: 'notFound' };

const DEFAULT_HOME_SETTINGS: HomeSettings = { heroRecordId: null, title: '', subtitle: '' };
const FALLBACK_HERO_ID = 'sighting-017';

function parseRoute(pathname: string): Route {
  if (pathname === '/') return { name: 'home' };
  if (pathname === '/admin') return { name: 'admin' };
  if (pathname === '/atlas') return { name: 'atlas' };
  if (pathname === '/map') return { name: 'map' };
  if (pathname === '/about') return { name: 'about' };
  const match = pathname.match(/^\/species\/([^/]+)\/?$/);
  if (match) {
    try {
      return { name: 'species', speciesId: decodeURIComponent(match[1]) };
    } catch {
      return { name: 'notFound' };
    }
  }
  return { name: 'notFound' };
}

export default function App() {
  const { pathname, search, navigate } = useRouter();
  const route = useMemo(() => {
    const parsed = parseRoute(pathname);
    // Only the local/VPS build has a sign-in route; on GitHub Pages editing is
    // done locally and synced into the repository.
    if (STATIC_SITE && parsed.name === 'admin') return { name: 'notFound' as const };
    return parsed;
  }, [pathname]);
  const photoId = useMemo(() => new URLSearchParams(search).get('photo'), [search]);

  const [remoteSightings, setRemoteSightings] = useState<SightingRecord[]>([]);
  const [remoteSpecies, setRemoteSpecies] = useState<BirdSpecies[]>([]);
  const [homeSettings, setHomeSettings] = useState<HomeSettings>(DEFAULT_HOME_SETTINGS);
  const [siteConfig, setSiteConfig] = useState<SiteConfig>(DEFAULT_SITE_CONFIG);
  const [favorites, setFavorites] = useState<string[]>(() => loadFavorites());
  const [backendAvailable, setBackendAvailable] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [initialized, setInitialized] = useState(false);

  const [recordModalOpen, setRecordModalOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState<SightingRecord | null>(null);
  const [newRecordSpeciesId, setNewRecordSpeciesId] = useState<string | undefined>(undefined);
  const [heroSettingsOpen, setHeroSettingsOpen] = useState(false);
  const [mapFocus, setMapFocus] = useState<MapFocus | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);
  const [exporting, setExporting] = useState(false);
  const [progress, setProgress] = useState(0);
  const importBusyRef = useRef(false);
  const toastTimerRef = useRef<number | null>(null);

  const notify = useCallback((message: string, kind: ToastKind = 'success') => {
    setToast({ id: Date.now(), message, kind });
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 4500);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  const applyContent = useCallback(
    (content: Awaited<ReturnType<typeof getContent>>) => {
      setRemoteSightings(content.sightings);
      setRemoteSpecies(content.species);
      setHomeSettings(content.settings.home);
      setSiteConfig(normalizeSiteConfig(content.site));
    },
    [],
  );

  const refreshContent = useCallback(async () => {
    const content = await getContent();
    applyContent(content);
  }, [applyContent]);

  // On first paint: detect the server, check the admin session, then load the
  // publicly visible atlas content. Static-only hosts gracefully fall back to
  // the bundled sample collection in read-only mode.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const session = await getSession();
      if (cancelled) return;
      setBackendAvailable(session.backend);
      setIsAdmin(session.admin);
      if (session.backend || STATIC_SITE) {
        try {
          const content = await getContent();
          if (!cancelled) applyContent(content);
        } catch (err) {
          if (!cancelled) {
            notify(
              err instanceof Error ? `加载图鉴内容失败：${err.message}` : '加载图鉴内容失败，正在显示示例内容。',
              'error',
            );
          }
        }
      }
      if (!cancelled) setInitialized(true);
    })();
    return () => {
      cancelled = true;
    };
  }, [applyContent, notify]);

  // Reading progress line under the header.
  useEffect(() => {
    let raf = 0;
    const update = () => {
      raf = 0;
      const max = document.documentElement.scrollHeight - window.innerHeight;
      setProgress(max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0);
    };
    const onScroll = () => {
      if (!raf) raf = window.requestAnimationFrame(update);
    };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      if (raf) window.cancelAnimationFrame(raf);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, [pathname, initialized]);

  const allSpecies = useMemo(() => {
    const map = new Map<string, BirdSpecies>();
    for (const species of SPECIES_CATALOG) map.set(species.id, species);
    for (const species of remoteSpecies) {
      if (!map.has(species.id)) map.set(species.id, species);
    }
    return sortSpecies(
      applySpeciesOverrides(applyHiddenSpecies(Array.from(map.values()), siteConfig), siteConfig),
      siteConfig,
    );
  }, [remoteSpecies, siteConfig]);

  const speciesById = useMemo(
    () => new Map(allSpecies.map((species) => [species.id, species])),
    [allSpecies],
  );

  const allRecords = useMemo(
    () =>
      sortByPhotoOrder(
        filterRecordsByHiddenSpecies(
          [...applySampleOverrides(SAMPLE_SIGHTINGS, siteConfig), ...remoteSightings],
          siteConfig,
        ),
        siteConfig,
      ),
    [remoteSightings, siteConfig],
  );

  // The footer only advertises public photos; never count records that belong
  // to a deleted (hidden) species entry, even if they still exist on disk.
  const publicRemoteCount = useMemo(
    () => filterRecordsByHiddenSpecies(remoteSightings, siteConfig).length,
    [remoteSightings, siteConfig],
  );

  const allSpeciesWithSightings: SpeciesWithSightings[] = useMemo(() => {
    const grouped = new Map<string, SightingRecord[]>();
    for (const record of allRecords) {
      const list = grouped.get(record.speciesId);
      if (list) list.push(record);
      else grouped.set(record.speciesId, [record]);
    }
    return applySpeciesCovers(
      allSpecies.map((species) => ({
        ...species,
        sightings: grouped.get(species.id) ?? [],
      })),
      siteConfig,
    );
  }, [allSpecies, allRecords, siteConfig]);

  const collectedSpecies = useMemo(
    () => allSpeciesWithSightings.filter((species) => species.sightings.length > 0),
    [allSpeciesWithSightings],
  );

  const recentCount = useMemo(() => {
    const block = siteConfig.pages.home.blocks.find((item) => item.id === 'recent');
    return block && block.id === 'recent' ? block.count : 4;
  }, [siteConfig]);

  const recentSpecies = useMemo(
    () => resolveRecentSpecies(collectedSpecies, siteConfig, recentCount),
    [collectedSpecies, siteConfig, recentCount],
  );

  const stats = useMemo(() => {
    const cities = new Set(allRecords.map((r) => `${r.location.province}|${r.location.city}`));
    return {
      species: collectedSpecies.length,
      catalogTotal: allSpecies.length,
      sightings: allRecords.length,
      cities: cities.size,
      groups: new Set(collectedSpecies.map((s) => s.group)).size,
    };
  }, [allRecords, collectedSpecies, allSpecies.length]);

  const heroSlides = useMemo(
    () => resolveHeroSlides(allRecords, siteConfig, homeSettings.heroRecordId, FALLBACK_HERO_ID),
    [allRecords, siteConfig, homeSettings.heroRecordId],
  );
  const heroRecord = heroSlides[0];

  const heroSpecies = heroRecord ? speciesById.get(heroRecord.speciesId) : undefined;

  const selectedSighting = photoId ? allRecords.find((record) => record.id === photoId) : undefined;
  const selectedSightingSpecies = selectedSighting
    ? speciesById.get(selectedSighting.speciesId)
    : undefined;
  const siblingRecords = useMemo(
    () =>
      selectedSighting
        ? allRecords.filter((record) => record.speciesId === selectedSighting.speciesId)
        : [],
    [allRecords, selectedSighting],
  );
  const selectedSightingIndex = selectedSighting
    ? siblingRecords.findIndex((record) => record.id === selectedSighting.id)
    : -1;

  const closePhotoModal = useCallback(() => {
    const params = new URLSearchParams(search);
    params.delete('photo');
    const query = params.toString();
    navigate(`${pathname}${query ? `?${query}` : ''}`, { replace: true, scroll: false });
  }, [navigate, pathname, search]);

  const openSighting = useCallback(
    (id: string) => {
      const record = allRecords.find((item) => item.id === id);
      if (!record) return;
      const targetPath = `/species/${encodeURIComponent(record.speciesId)}`;
      const samePage = pathname === targetPath;
      navigate(`${targetPath}?photo=${encodeURIComponent(id)}`, { scroll: false });
      if (!samePage) window.scrollTo(0, 0);
    },
    [allRecords, navigate, pathname],
  );

  const goToSiblingSighting = (direction: 1 | -1) => {
    if (!selectedSighting || siblingRecords.length < 2 || selectedSightingIndex < 0) return;
    const nextIndex = (selectedSightingIndex + direction + siblingRecords.length) % siblingRecords.length;
    const nextRecord = siblingRecords[nextIndex];
    navigate(
      `/species/${encodeURIComponent(selectedSighting.speciesId)}?photo=${encodeURIComponent(nextRecord.id)}`,
      { replace: true, scroll: false },
    );
  };

  const anyOverlayOpen = Boolean(
    selectedSighting || recordModalOpen || heroSettingsOpen || route.name === 'admin',
  );
  useEffect(() => {
    document.body.classList.toggle('modal-open', anyOverlayOpen);
    return () => document.body.classList.remove('modal-open');
  }, [anyOverlayOpen]);

  useEffect(() => {
    if (!isAdmin) {
      setRecordModalOpen(false);
      setEditingRecord(null);
      setNewRecordSpeciesId(undefined);
      setHeroSettingsOpen(false);
    }
  }, [isAdmin]);

  // Deep links to remote photos may arrive before /api/content has resolved.
  useEffect(() => {
    if (!initialized || !photoId) return;
    if (selectedSighting) return;
    const timer = window.setTimeout(() => {
      if (!allRecords.some((record) => record.id === photoId)) {
        closePhotoModal();
        notify('没有找到这张照片，可能它已被移除。', 'info');
      }
    }, 500);
    return () => window.clearTimeout(timer);
  }, [initialized, photoId, selectedSighting, allRecords, closePhotoModal, notify]);

  // Keep the browser tab title in sync with the current page.
  useEffect(() => {
    if (route.name === 'species') {
      const bird = allSpeciesWithSightings.find((item) => item.id === route.speciesId);
      document.title = `${bird?.name ?? '未知鸟种'} · 羽迹图鉴`;
    } else if (route.name === 'atlas') {
      document.title = '飞羽图鉴 · 羽迹';
    } else if (route.name === 'map') {
      document.title = '观测足迹 · 羽迹图鉴';
    } else if (route.name === 'about') {
      document.title = '关于 · 羽迹图鉴';
    } else if (route.name === 'admin') {
      document.title = '站主入口 · 羽迹图鉴';
    } else if (route.name === 'home') {
      document.title = '羽迹 · 观鸟图鉴 | Yuji Field Atlas';
    } else {
      document.title = '未找到页面 · 羽迹图鉴';
    }
  }, [route, allSpeciesWithSightings]);

  const handleToggleFavorite = (id: string) => {
    setFavorites((prev) => {
      const next = prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id];
      try {
        saveFavorites(next);
      } catch {
        notify('收藏没有保存成功，浏览器存储可能已满。', 'error');
      }
      return next;
    });
  };

  const closeRecordModal = () => {
    setRecordModalOpen(false);
    setEditingRecord(null);
    setNewRecordSpeciesId(undefined);
  };

  const openNewRecord = (speciesId?: string) => {
    if (!isAdmin) {
      navigate('/admin');
      return;
    }
    if (photoId) closePhotoModal();
    setEditingRecord(null);
    setNewRecordSpeciesId(speciesId);
    setRecordModalOpen(true);
  };

  const openEditRecord = (record: SightingRecord) => {
    if (!isAdmin || record.isSample) return;
    if (photoId) closePhotoModal();
    setEditingRecord(record);
    setNewRecordSpeciesId(undefined);
    setRecordModalOpen(true);
  };

  const openHeroSettings = () => {
    if (!isAdmin) {
      navigate('/admin');
      return;
    }
    setHeroSettingsOpen(true);
  };

  const handleApiAuthError = (err: unknown): never => {
    if (err instanceof ApiError && err.status === 401) {
      setIsAdmin(false);
      throw new Error('管理员登录已过期，请关闭窗口后重新登录管理员账号。');
    }
    throw err;
  };

  const handleSubmitDraft = async (
    draft: SightingDraft,
    editing: SightingRecord | null,
  ): Promise<SightingRecord> => {
    if (!isAdmin) throw new Error('只有站主管理员可以添加照片，请先登录管理员账号');
    const speciesForTitle = draft.newSpecies ?? allSpecies.find((s) => s.id === draft.speciesId);
    const fallbackTitle = `${speciesForTitle?.name ?? '观鸟图鉴'} · ${draft.location.site}`;
    const payload: SightingDraft = {
      ...draft,
      title: draft.title.trim() || fallbackTitle,
    };
    let saved: SightingRecord;
    try {
      saved = editing ? await updateSighting(editing.id, payload) : await createSighting(payload);
    } catch (err) {
      return handleApiAuthError(err);
    }
    await refreshContent();
    return saved;
  };

  const handleRecordSaved = (record: SightingRecord) => {
    const wasEditing = Boolean(editingRecord);
    closeRecordModal();
    navigate(`/species/${encodeURIComponent(record.speciesId)}?photo=${encodeURIComponent(record.id)}`, {
      scroll: false,
    });
    window.scrollTo(0, 0);
    notify(
      wasEditing
        ? '照片信息已更新，所有访客现在都能看到最新内容。'
        : `已加入图鉴 · No. ${record.catalogNo}，所有访客现在都能看到。`,
      'success',
    );
  };

  const handleDeleteRecord = async (record: SightingRecord) => {
    if (!isAdmin || record.isSample) throw new Error('只有站主管理员可以删除照片');
    try {
      await deleteSighting(record.id);
    } catch (err) {
      return handleApiAuthError(err);
    }
    await refreshContent();
    if (favorites.includes(record.id)) {
      const nextFavorites = favorites.filter((id) => id !== record.id);
      setFavorites(nextFavorites);
      try {
        saveFavorites(nextFavorites);
      } catch {
        // Non-fatal: the record itself is already removed from the server.
      }
    }
    navigate(`/species/${encodeURIComponent(record.speciesId)}`, { replace: true, scroll: false });
    notify('照片已从图鉴移除，所有访客都将不再看到它。', 'info');
  };

  const handleSetHomeHero = async (record: SightingRecord) => {
    if (!isAdmin) return;
    try {
      const updated = await updateHomeSettings({ ...homeSettings, heroRecordId: record.id });
      setHomeSettings(updated);
      notify('已设为首页展示大图，所有访客打开首页都会看到它。', 'success');
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        setIsAdmin(false);
        notify('管理员登录已过期，请重新登录后再试。', 'error');
      } else {
        notify(err instanceof Error ? err.message : '设置首页大图失败，请稍后再试', 'error');
      }
    }
  };

  const handleSaveHeroSettings = async (settings: HomeSettings) => {
    if (!isAdmin) throw new Error('只有站主管理员可以修改首页展示设置');
    try {
      const updated = await updateHomeSettings(settings);
      setHomeSettings(updated);
      setHeroSettingsOpen(false);
      notify('首页展示设置已保存，所有访客都会看到新的主视觉。', 'success');
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        setIsAdmin(false);
        navigate('/admin');
      }
      throw err;
    }
  };

  const handleShareLink = async (record: SightingRecord) => {
    const link = absoluteSiteUrl(
      `/species/${encodeURIComponent(record.speciesId)}?photo=${encodeURIComponent(record.id)}`,
    );
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(link);
        notify('照片链接已复制，可以分享给朋友了。', 'success');
        return;
      }
      throw new Error('clipboard unavailable');
    } catch {
      try {
        const input = document.createElement('textarea');
        input.value = link;
        input.style.position = 'fixed';
        input.style.opacity = '0';
        document.body.appendChild(input);
        input.select();
        const ok = document.execCommand('copy');
        input.remove();
        if (ok) {
          notify('照片链接已复制，可以分享给朋友了。', 'success');
          return;
        }
      } catch {
        // Fall through to a manual prompt.
      }
      window.prompt('请复制这条照片链接：', link);
    }
  };

  const handleShowOnMap = (record: SightingRecord) => {
    const hasCoords =
      record.location.latitude != null && record.location.longitude != null;
    const hasApproxCenter = Boolean(getCityCenter(record.location.province, record.location.city));
    if (!hasCoords && !hasApproxCenter) {
      notify('这张照片还没有填写经纬度，暂时无法落在地图上。', 'info');
      return;
    }
    setMapFocus({
      province: record.location.province,
      city: record.location.city,
      nonce: Date.now(),
    });
    navigate('/map');
  };

  const handleExport = async () => {
    if (!isAdmin) return;
    if (remoteSightings.length === 0) {
      notify('网站上还没有站主上传的照片。添加第一张照片后，就可以导出整站备份了。', 'info');
      return;
    }
    setExporting(true);
    try {
      const backup = await exportBackup();
      const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const now = new Date();
      const pad = (n: number) => String(n).padStart(2, '0');
      const a = document.createElement('a');
      a.href = url;
      a.download = `yuji-atlas-backup-${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 5000);
      notify(`整站备份已导出，共 ${remoteSightings.length} 张站主照片。`, 'success');
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        setIsAdmin(false);
        notify('管理员登录已过期，请重新登录后再导出备份。', 'error');
      } else {
        notify(err instanceof Error ? err.message : '备份导出失败，请稍后再试', 'error');
      }
    } finally {
      setExporting(false);
    }
  };

  const handleImportFile = async (file: File) => {
    if (!isAdmin) return;
    if (importBusyRef.current) return;
    importBusyRef.current = true;
    try {
      if (file.size > 300 * 1024 * 1024) throw new Error('备份文件过大（超过 300 MB），请拆分后导入。');
      let data: unknown;
      try {
        data = JSON.parse(await file.text());
      } catch {
        throw new Error('无法读取这个文件，请选择由「导出网站图鉴」生成的 JSON 备份。');
      }
      let result: { added: number; skipped: number };
      try {
        result = await importBackup(data);
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) {
          setIsAdmin(false);
          throw new Error('管理员登录已过期，请重新登录后再导入备份。');
        }
        throw err;
      }
      await refreshContent();
      if (result.added > 0) {
        notify(
          `已从备份恢复 ${result.added} 条影像记录${result.skipped ? `，跳过 ${result.skipped} 条重复或无效记录` : ''}。`,
          'success',
        );
      } else if (result.skipped > 0) {
        notify(`没有新增记录，已跳过 ${result.skipped} 条重复或不完整的记录。`, 'info');
      } else {
        notify('这个备份里没有可导入的照片记录。', 'info');
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : '备份文件导入失败', 'error');
    } finally {
      importBusyRef.current = false;
    }
  };

  const handleAdminLogin = async (password: string) => {
    await loginAdmin(password);
    setIsAdmin(true);
    setBackendAvailable(true);
    await refreshContent().catch(() => undefined);
    if (route.name === 'admin') navigate('/', { replace: true, scroll: false });
    notify('管理员已登录，现在可以添加与管理图鉴照片了。', 'success');
  };

  const handleAdminLogout = async () => {
    try {
      await logoutAdmin();
    } catch (err) {
      notify(err instanceof Error ? err.message : '退出登录失败，请稍后再试', 'error');
      throw err;
    }
    setIsAdmin(false);
    if (route.name === 'admin') navigate('/', { replace: true, scroll: false });
    notify('已退出管理员模式，当前为访客浏览视图。', 'info');
  };

  const toastIcon =
    toast?.kind === 'error' ? (
      <AlertCircle size={19} />
    ) : toast?.kind === 'info' ? (
      <Info size={19} />
    ) : (
      <CheckCircle2 size={19} />
    );

  const renderPage = () => {
    if (route.name === 'atlas') {
      return (
        <AtlasPage
          speciesList={allSpeciesWithSightings}
          collectedCount={collectedSpecies.length}
          config={siteConfig.pages.atlas}
        />
      );
    }
    if (route.name === 'map') {
      return (
        <MapPage
          records={allRecords}
          speciesById={speciesById}
          onOpenSighting={openSighting}
          focusRequest={mapFocus}
        />
      );
    }
    if (route.name === 'about') return <AboutPage config={siteConfig.pages.about} />;
    if (route.name === 'species') {
      const bird = allSpeciesWithSightings.find((item) => item.id === route.speciesId);
      if (bird) {
        return (
          <SpeciesPage
            species={bird}
            number={allSpecies.findIndex((item) => item.id === bird.id) + 1}
            config={siteConfig.pages.species}
            isAdmin={isAdmin}
            onOpenSighting={openSighting}
            onAddForSpecies={openNewRecord}
          />
        );
      }
      if (!initialized) {
        return (
          <div className="subpage page-loading">
            <div className="container page-loading-inner">正在翻阅图鉴…</div>
          </div>
        );
      }
      return <NotFoundPage />;
    }
    if (route.name === 'notFound') return <NotFoundPage />;
    if (!heroRecord || !heroSpecies) return <NotFoundPage />;
    // Both the home page and the admin login overlay use the homepage as backdrop.
    return (
      <HomePage
        heroRecord={heroRecord}
        heroSpecies={heroSpecies}
        heroSlides={heroSlides}
        speciesById={speciesById}
        siteConfig={siteConfig}
        settings={homeSettings}
        stats={stats}
        collectedSpecies={collectedSpecies}
        recentSpecies={recentSpecies}
        isAdmin={isAdmin}
        onOpenSighting={openSighting}
        onOpenHeroSettings={openHeroSettings}
        onAdd={() => openNewRecord()}
      />
    );
  };

  return (
    <>
      <Header progress={progress} isAdmin={isAdmin} onAdd={() => openNewRecord()} />
      <main>
        <Suspense
          fallback={
            <div className="subpage page-loading">
              <div className="container page-loading-inner">正在翻阅图鉴…</div>
            </div>
          }
        >
          {renderPage()}
        </Suspense>
      </main>
      <Footer
        recordCount={publicRemoteCount}
        isAdmin={isAdmin}
        backendAvailable={backendAvailable}
        exporting={exporting}
        onAdd={isAdmin ? () => openNewRecord() : undefined}
        onOpenAdmin={() => navigate('/admin')}
        onOpenHeroSettings={openHeroSettings}
        onLogout={() => {
          void handleAdminLogout().catch(() => undefined);
        }}
        onExport={handleExport}
        onImportFile={handleImportFile}
      />

      <Suspense fallback={null}>
        {selectedSighting && selectedSightingSpecies && (
          <SightingDetail
          key={selectedSighting.id}
          record={selectedSighting}
          species={selectedSightingSpecies}
          urls={getPhotoUrls(selectedSighting)}
          favorite={favorites.includes(selectedSighting.id)}
          index={selectedSightingIndex}
          total={siblingRecords.length}
          onPrev={() => goToSiblingSighting(-1)}
          onNext={() => goToSiblingSighting(1)}
          onClose={closePhotoModal}
          onToggleFavorite={handleToggleFavorite}
          onOpenSpecies={(id) => navigate(`/species/${encodeURIComponent(id)}`)}
          onShowOnMap={handleShowOnMap}
          onShareLink={handleShareLink}
          canEdit={isAdmin}
          isHomeHero={heroRecord?.id === selectedSighting.id}
          onSetHomeHero={isAdmin ? handleSetHomeHero : undefined}
          onEdit={openEditRecord}
          onDelete={handleDeleteRecord}
            notify={notify}
          />
        )}

        {recordModalOpen && isAdmin && (
          <RecordModal
          key={editingRecord?.id ?? `new-${newRecordSpeciesId ?? 'photo'}`}
          editing={editingRecord}
          initialSpeciesId={newRecordSpeciesId}
          allSpecies={allSpecies}
          existingPhotoUrl={editingRecord?.image.large}
          nextCatalogNo={nextCatalogNo([...SAMPLE_SIGHTINGS, ...remoteSightings])}
          onClose={closeRecordModal}
          onSubmit={handleSubmitDraft}
          onSaved={handleRecordSaved}
          placeSuggestions={allRecords.map((record) => record.location)}
          />
        )}

        {heroSettingsOpen && isAdmin && heroRecord && (
          <HeroSettingsModal
          records={allRecords}
          speciesById={speciesById}
          settings={homeSettings}
          initialHeroRecordId={heroRecord.id}
          onClose={() => setHeroSettingsOpen(false)}
            onSave={handleSaveHeroSettings}
          />
        )}

        {!STATIC_SITE && route.name === 'admin' && (
          <AdminLoginModal
          admin={isAdmin}
          backendAvailable={backendAvailable}
          onClose={() => navigate('/', { replace: true, scroll: false })}
          onLogin={handleAdminLogin}
            onLogout={handleAdminLogout}
          />
        )}
      </Suspense>

      {toast && (
        <div
          key={toast.id}
          className={cx('toast', `toast--${toast.kind}`)}
          role="status"
          aria-live="polite"
        >
          <span className="toast-icon" aria-hidden="true">
            {toastIcon}
          </span>
          <span>{toast.message}</span>
          <button type="button" aria-label="关闭提示" onClick={() => setToast(null)}>
            <X size={16} />
          </button>
        </div>
      )}
    </>
  );
}
