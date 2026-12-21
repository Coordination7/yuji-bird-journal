import { useEffect, useMemo, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import { ArrowUpRight, LocateFixed, Minus, Plus } from 'lucide-react';
import type { BirdSpecies } from '../data/species';
import { clamp, cx, formatDateDot, formatTime, shortLocation } from '../lib/format';
import { CHINA_MAP, groupSightingsByCity, projectLonLat } from '../lib/map';
import { getPhotoUrls, type SightingRecord } from '../lib/types';

interface MapFocus {
  province: string;
  city: string;
  nonce: number;
}

interface BirdMapProps {
  records: SightingRecord[];
  speciesById: Map<string, BirdSpecies>;
  onOpenSighting: (id: string) => void;
  focusRequest?: MapFocus | null;
}

interface ViewState {
  scale: number;
  tx: number;
  ty: number;
}

const W = CHINA_MAP.width;
const H = CHINA_MAP.height;
const BASE_VIEW: ViewState = { scale: 1, tx: 0, ty: 0 };

function clampView(view: ViewState): ViewState {
  const scale = clamp(view.scale, 1, 4);
  const tx = scale === 1 ? 0 : clamp(view.tx, W - W * scale, 0);
  const ty = scale === 1 ? 0 : clamp(view.ty, H - H * scale, 0);
  return { scale, tx, ty };
}

const GRATICULE_LONS = [80, 90, 100, 110, 120, 130];
const GRATICULE_LATS = [20, 30, 40, 50];

function normalizeProvinceName(name: string): string {
  return name
    .replace(/(壮族自治区|回族自治区|维吾尔自治区|特别行政区|自治区|省|市)$/u, '')
    .trim();
}

export default function BirdMap({
  records,
  speciesById,
  onOpenSighting,
  focusRequest,
}: BirdMapProps) {
  const { groups, unmappedCount } = useMemo(() => groupSightingsByCity(records), [records]);
  const [selectedKey, setSelectedKey] = useState('');
  const [view, setView] = useState<ViewState>(BASE_VIEW);
  const [dragging, setDragging] = useState(false);
  const svgRef = useRef<SVGSVGElement>(null);
  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    startTx: number;
    startTy: number;
    unit: number;
  } | null>(null);

  const selected = groups.find((g) => g.key === selectedKey) ?? groups[0];

  useEffect(() => {
    if (groups.length && !groups.some((g) => g.key === selectedKey)) {
      setSelectedKey(groups[0].key);
    }
  }, [groups, selectedKey]);

  useEffect(() => {
    if (!focusRequest) return;
    const match =
      groups.find((g) => g.city === focusRequest.city && g.province === focusRequest.province) ??
      groups.find((g) => g.city === focusRequest.city);
    if (match) {
      setSelectedKey(match.key);
      setView(BASE_VIEW);
      window.setTimeout(() => {
        document.getElementById('map')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 80);
    }
  }, [focusRequest, groups]);

  const visitedProvinces = useMemo(
    () => new Set(groups.map((g) => normalizeProvinceName(g.province))),
    [groups],
  );
  const selectedProvince = selected ? normalizeProvinceName(selected.province) : undefined;

  const graticule = useMemo(() => {
    const vertical = GRATICULE_LONS.map((lon) => {
      const [x, yTop] = projectLonLat(lon, 53.8);
      const [, yBottom] = projectLonLat(lon, 17.4);
      return { key: `lon-${lon}`, x1: x, y1: yTop, x2: x, y2: yBottom };
    });
    const horizontal = GRATICULE_LATS.map((lat) => {
      const [x1, y] = projectLonLat(73.6, lat);
      const [x2] = projectLonLat(135.4, lat);
      return { key: `lat-${lat}`, x1, y1: y, x2, y2: y };
    });
    return [...vertical, ...horizontal];
  }, []);

  const zoomBy = (factor: number) => {
    setView((prev) => {
      const nextScale = clamp(Math.round(prev.scale * factor * 100) / 100, 1, 4);
      if (nextScale === prev.scale) return prev;
      const ratio = nextScale / prev.scale;
      // When entering zoom from the full-country view, focus the selected city
      // rather than the geometric middle of the map.
      let focusX = W / 2;
      let focusY = H / 2;
      if (prev.scale === 1 && nextScale > 1 && selected) {
        [focusX, focusY] = projectLonLat(selected.longitude, selected.latitude);
      }
      return clampView({
        scale: nextScale,
        tx: focusX - (focusX - prev.tx) * ratio,
        ty: focusY - (focusY - prev.ty) * ratio,
      });
    });
  };

  const resetView = () => {
    setView(BASE_VIEW);
    dragRef.current = null;
    setDragging(false);
  };

  const handlePointerDown = (event: ReactPointerEvent<SVGSVGElement>) => {
    if (event.button !== 0 || view.scale <= 1) return;
    if ((event.target as Element).closest('.map-marker')) return;
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      startTx: view.tx,
      startTy: view.ty,
      unit: W / Math.max(1, rect.width),
    };
    svg.setPointerCapture(event.pointerId);
    setDragging(true);
  };

  const handlePointerMove = (event: ReactPointerEvent<SVGSVGElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const dx = (event.clientX - drag.startX) * drag.unit;
    const dy = (event.clientY - drag.startY) * drag.unit;
    setView((prev) =>
      clampView({
        scale: prev.scale,
        tx: drag.startTx + dx,
        ty: drag.startTy + dy,
      }),
    );
  };

  const endDrag = (event: ReactPointerEvent<SVGSVGElement>) => {
    if (dragRef.current?.pointerId !== event.pointerId) return;
    dragRef.current = null;
    setDragging(false);
    if (svgRef.current?.hasPointerCapture(event.pointerId)) {
      svgRef.current.releasePointerCapture(event.pointerId);
    }
  };

  return (
    <section className="section map-section" id="map" aria-labelledby="map-title">
      <div className="container">
        <div className="section-heading">
          <div>
            <span className="eyebrow">
              <i>02</i>
              Field Map · 飞羽地图
            </span>
            <h1 id="map-title" className="section-title">
              把相遇，别在地图上<span className="title-dot">.</span>
            </h1>
          </div>
          <p className="section-desc">
            从西溪的晨雾到洱海的晚风，每一次相遇都落在一个具体的坐标里。
            点击地图上的圆点，重温那座城市的快门声。
          </p>
        </div>

        <div className="map-layout">
          <div className="map-panel">
            <div className="map-panel-head">
              <div>
                <span className="map-panel-kicker">My field coordinates</span>
                <p>
                  {groups.length} 座城市 <i /> {groups.reduce((n, g) => n + g.sites.length, 0)}{' '}
                  处观测地 <i /> {records.length} 次相遇
                </p>
              </div>
              <span className="map-panel-range">73°E — 135°E&nbsp;&nbsp;·&nbsp;&nbsp;18°N — 54°N</span>
            </div>

            <div className={cx('map-stage', view.scale > 1.02 && 'is-zoomed')}>
              <svg
                ref={svgRef}
                className={cx('map-svg', dragging && 'is-dragging')}
                viewBox={`0 0 ${W} ${H}`}
                role="group"
                aria-label="中国地图，展示观鸟记录所在城市"
                aria-roledescription="互动地图"
                style={{ touchAction: view.scale > 1 ? 'none' : 'auto' }}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={endDrag}
                onPointerCancel={endDrag}
              >
                <g
                  className="map-zoom-layer"
                  transform={`translate(${view.tx} ${view.ty}) scale(${view.scale})`}
                >
                  <g className="map-graticule" aria-hidden="true">
                    {graticule.map((line) => (
                      <line
                        key={line.key}
                        x1={line.x1}
                        y1={line.y1}
                        x2={line.x2}
                        y2={line.y2}
                      />
                    ))}
                  </g>

                  <g className="map-provinces">
                    {CHINA_MAP.features.map((feature) => (
                      <path
                        key={feature.name}
                        d={feature.d}
                        className={cx(
                          'province',
                          visitedProvinces.has(feature.short) && 'is-visited',
                          selectedProvince === feature.short && 'is-selected',
                        )}
                      />
                    ))}
                  </g>

                  <g className="map-markers">
                    {groups.map((group) => {
                      const [x, y] = projectLonLat(group.longitude, group.latitude);
                      const active = selected?.key === group.key;
                      const r = active ? 9.2 : group.records.length > 1 ? 8 : 5.8;
                      return (
                        <g
                          key={group.key}
                          className={cx('map-marker', active && 'is-active')}
                          transform={`translate(${x.toFixed(1)} ${y.toFixed(1)})`}
                          role="button"
                          tabIndex={0}
                          aria-label={`${shortLocation(group.province, group.city)}，${group.records.length} 次相遇`}
                          onClick={(event) => {
                            event.stopPropagation();
                            setSelectedKey(group.key);
                          }}
                          onKeyDown={(event) => {
                            if (event.key === 'Enter' || event.key === ' ') {
                              event.preventDefault();
                              setSelectedKey(group.key);
                            }
                          }}
                        >
                          <circle className="marker-halo" r={r + 5.5} />
                          <circle className="marker-ring" r={r + 2} />
                          <circle className="marker-dot" r={r} />
                          {group.records.length > 1 ? (
                            <text className="marker-count" textAnchor="middle" dy="0.35em">
                              {group.records.length}
                            </text>
                          ) : (
                            <circle className="marker-core" r={2.2} />
                          )}
                          <text className="marker-label" textAnchor="start" x={r + 7} y={3.5}>
                            {group.city}
                          </text>
                        </g>
                      );
                    })}
                  </g>
                </g>

                <g className="map-inset" aria-hidden="true">
                  <rect
                    x={CHINA_MAP.inset.x}
                    y={CHINA_MAP.inset.y}
                    width={CHINA_MAP.inset.w}
                    height={CHINA_MAP.inset.h}
                    rx="9"
                  />
                  <path d={CHINA_MAP.insetD} />
                  <text
                    x={CHINA_MAP.inset.x + CHINA_MAP.inset.w / 2}
                    y={CHINA_MAP.inset.y + 16}
                    textAnchor="middle"
                  >
                    南海诸岛
                  </text>
                </g>
              </svg>

              <div className="map-controls" role="group" aria-label="地图缩放控制">
                <button
                  type="button"
                  onClick={() => zoomBy(1.45)}
                  disabled={view.scale >= 3.99}
                  aria-label="放大地图"
                  title="放大地图"
                >
                  <Plus size={18} />
                </button>
                <button
                  type="button"
                  onClick={() => zoomBy(1 / 1.45)}
                  disabled={view.scale <= 1}
                  aria-label="缩小地图"
                  title="缩小地图"
                >
                  <Minus size={18} />
                </button>
                <button
                  type="button"
                  onClick={resetView}
                  disabled={view.scale === 1}
                  aria-label="重置地图视图"
                  title="重置视图"
                >
                  <LocateFixed size={17} />
                </button>
              </div>

              <div className="map-zoom-badge" aria-live="polite">
                {view.scale.toFixed(1)}×
              </div>
              <p className="map-hint">
                {view.scale > 1 ? '按住地图拖动 · 点击圆点切换城市' : '点击圆点 · 或用城市标签切换'}
              </p>
              <span className="map-credit">地图轮廓仅作位置示意</span>
            </div>
          </div>

          <aside className="map-side" aria-label="城市观鸟记录">
            {selected ? (
              <>
                <div className="map-side-head">
                  <span className="map-side-kicker">Selected place</span>
                  <div className="map-city-line">
                    <h3>{selected.city}</h3>
                    <span>{selected.province === selected.city ? '中国' : selected.province}</span>
                  </div>
                  <p className="map-city-stats">
                    <strong>{selected.records.length}</strong> 次相遇
                    <i aria-hidden="true" />
                    {selected.sites.length} 处观测地
                    <i aria-hidden="true" />
                    {selected.speciesIds.length} 种飞羽
                  </p>
                </div>

                <div className="map-records">
                  {selected.records.map((record) => {
                    const bird = speciesById.get(record.speciesId);
                    const urls = getPhotoUrls(record);
                    return (
                      <button
                        key={record.id}
                        type="button"
                        className="map-record"
                        onClick={() => onOpenSighting(record.id)}
                      >
                        <span className="map-record-thumb">
                          {urls.thumb && (
                            <img
                              src={urls.thumb}
                              alt=""
                              style={{ objectPosition: record.cropPosition ?? '50% 50%' }}
                              loading="lazy"
                              decoding="async"
                            />
                          )}
                        </span>
                        <span className="map-record-body">
                          <span className="map-record-meta">
                            <time dateTime={record.date}>{formatDateDot(record.date)}</time>
                            <i aria-hidden="true" />
                            {formatTime(record.date)}
                          </span>
                          <strong>{record.location.site}</strong>
                          <small>
                            {bird?.name ?? '未知鸟种'} · {record.location.city}
                          </small>
                        </span>
                        <ArrowUpRight size={18} className="map-record-arrow" aria-hidden="true" />
                      </button>
                    );
                  })}
                </div>

                <div className="map-all-cities">
                  <div className="map-all-cities-head">
                    <span>全部观测城市</span>
                    <small>{groups.length}</small>
                  </div>
                  <div className="map-city-chips">
                    {groups.map((group) => (
                      <button
                        key={group.key}
                        type="button"
                        className={cx('city-chip', selected.key === group.key && 'is-active')}
                        aria-pressed={selected.key === group.key}
                        onClick={() => setSelectedKey(group.key)}
                      >
                        {group.city}
                        <small>{group.records.length}</small>
                      </button>
                    ))}
                  </div>
                </div>

                {unmappedCount > 0 && (
                  <p className="map-unmapped">
                    另有 {unmappedCount} 条记录未填写坐标，暂未显示在地图上。
                  </p>
                )}
              </>
            ) : (
              <div className="map-side-empty">
                <h3>地图还在等第一个坐标</h3>
                <p>记录时填写拍摄地点与经纬度，它就会出现在这里。</p>
              </div>
            )}
          </aside>
        </div>
      </div>
    </section>
  );
}
