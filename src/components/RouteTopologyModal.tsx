import {
  AlertTriangle,
  Check,
  Compass,
  GitBranch,
  RotateCcw,
  Sparkles,
  X,
} from 'lucide-react';
import React, { useMemo, useState } from 'react';
import { useActiveTrip, useTripStore } from '../store/useTripStore';
import type { PoiItem, TripDay } from '../types/trip';
import {
  calcSequenceDistanceKm,
  calcTripTotalDistanceKm,
  detectBacktracks,
  getPoiWgsCoord,
  previewReclusterOptimization,
  previewWithinDaysOptimization,
  type OptimizationPreview,
} from '../utils/routeOptimizer';

interface RouteTopologyModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const DAY_COLORS = [
  '#2563EB', // Day 1 蓝
  '#059669', // Day 2 绿
  '#D97706', // Day 3 琥珀
  '#7C3AED', // Day 4 紫
  '#E11D48', // Day 5 玫红
  '#0891B2', // Day 6 青
];

function getDayColor(dayIndex: number): string {
  return DAY_COLORS[dayIndex % DAY_COLORS.length];
}

interface ProjectedPoint {
  id: string;
  name: string;
  x: number;
  y: number;
  dayIndex: number; // -1 表示待选池
  orderInDay?: number;
}

export const RouteTopologyModal: React.FC<RouteTopologyModalProps> = ({
  isOpen,
  onClose,
}) => {
  const trip = useActiveTrip();
  const applyOptimizedSchedule = useTripStore((s) => s.applyOptimizedSchedule);

  const [selectedDayFilter, setSelectedDayFilter] = useState<'all' | number>('all');
  const [includeUnassigned, setIncludeUnassigned] = useState(true);
  const [preview, setPreview] = useState<OptimizationPreview | null>(null);
  const [undoSnapshot, setUndoSnapshot] = useState<{
    unassignedPoiIds: string[];
    days: TripDay[];
  } | null>(null);
  const [hoveredPoiId, setHoveredPoiId] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const displayDays = preview ? preview.nextDays : (trip?.days ?? []);
  const displayUnassigned = preview
    ? preview.nextUnassignedPoiIds
    : (trip?.unassignedPoiIds ?? []);

  const effectiveTripForWarnings = useMemo(() => {
    if (!trip) return null;
    return {
      ...trip,
      days: displayDays,
      unassignedPoiIds: displayUnassigned,
    };
  }, [trip, displayDays, displayUnassigned]);

  const backtracks = useMemo(
    () => (effectiveTripForWarnings ? detectBacktracks(effectiveTripForWarnings) : []),
    [effectiveTripForWarnings],
  );

  const backtrackPivotIds = useMemo(
    () => new Set(backtracks.map((w) => w.pivotPoiId)),
    [backtracks],
  );

  const totalDistanceKm = useMemo(
    () => (trip ? calcTripTotalDistanceKm(displayDays, trip.pois) : 0),
    [trip, displayDays],
  );

  // 将所有参与展示的带坐标景点按余弦校正等比例投影至 340x240 SVG 画布
  const topology = useMemo(() => {
    const width = 340;
    const height = 240;
    const padX = 36;
    const padY = 30;

    if (!trip) {
      return {
        width,
        height,
        points: [] as ProjectedPoint[],
        dayPolylines: [] as Array<{ dayIndex: number; points: ProjectedPoint[] }>,
      };
    }

    const rawItems: Array<{
      id: string;
      poi: PoiItem;
      lat: number;
      lng: number;
      dayIndex: number;
      orderInDay?: number;
    }> = [];

    displayDays.forEach((day, dayIndex) => {
      if (selectedDayFilter !== 'all' && selectedDayFilter !== dayIndex) return;
      day.poiIds.forEach((id, orderIdx) => {
        const poi = trip.pois[id];
        if (!poi) return;
        const coord = getPoiWgsCoord(poi);
        if (!coord) return;
        rawItems.push({
          id,
          poi,
          lat: coord.lat,
          lng: coord.lng,
          dayIndex,
          orderInDay: orderIdx + 1,
        });
      });
    });

    if (selectedDayFilter === 'all') {
      displayUnassigned.forEach((id) => {
        const poi = trip.pois[id];
        if (!poi) return;
        const coord = getPoiWgsCoord(poi);
        if (!coord) return;
        rawItems.push({
          id,
          poi,
          lat: coord.lat,
          lng: coord.lng,
          dayIndex: -1,
        });
      });
    }

    if (rawItems.length === 0) {
      return { width, height, points: [], dayPolylines: [] };
    }

    const avgLat = rawItems.reduce((s, p) => s + p.lat, 0) / rawItems.length;
    const cosLat = Math.max(0.2, Math.cos((avgLat * Math.PI) / 180));

    const xs = rawItems.map((p) => p.lng * cosLat);
    const ys = rawItems.map((p) => p.lat);
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const minY = Math.min(...ys);
    const maxY = Math.max(...ys);

    const spanX = maxX - minX;
    const spanY = maxY - minY;
    const innerW = width - padX * 2;
    const innerH = height - padY * 2;

    const scale =
      spanX < 1e-6 && spanY < 1e-6
        ? 1
        : Math.min(
            spanX > 1e-6 ? innerW / spanX : innerH / spanY,
            spanY > 1e-6 ? innerH / spanY : innerW / spanX,
          );

    const projectedW = spanX * scale;
    const projectedH = spanY * scale;
    const offsetX = padX + (innerW - projectedW) / 2;
    const offsetY = padY + (innerH - projectedH) / 2;

    const points: ProjectedPoint[] = rawItems.map((item) => {
      const x =
        spanX < 1e-6
          ? width / 2
          : offsetX + (item.lng * cosLat - minX) * scale;
      // 纬度越高越靠北（SVG y 越小）
      const y =
        spanY < 1e-6
          ? height / 2
          : offsetY + (maxY - item.lat) * scale;
      return {
        id: item.id,
        name: item.poi.name,
        x,
        y,
        dayIndex: item.dayIndex,
        orderInDay: item.orderInDay,
      };
    });

    const dayMap = new Map<number, ProjectedPoint[]>();
    points.forEach((pt) => {
      if (pt.dayIndex < 0) return;
      const arr = dayMap.get(pt.dayIndex) ?? [];
      arr.push(pt);
      dayMap.set(pt.dayIndex, arr);
    });

    const dayPolylines = Array.from(dayMap.entries())
      .sort((a, b) => a[0] - b[0])
      .map(([dayIndex, pts]) => ({ dayIndex, points: pts }));

    return { width, height, points, dayPolylines };
  }, [trip, displayDays, displayUnassigned, selectedDayFilter]);

  if (!isOpen || !trip) {
    return null;
  }

  const showStatus = (text: string) => {
    setStatusMsg(text);
    window.setTimeout(() => {
      setStatusMsg((prev) => (prev === text ? null : prev));
    }, 3000);
  };

  const handlePreviewWithinDays = () => {
    const res = previewWithinDaysOptimization(trip);
    setPreview(res);
  };

  const handlePreviewRecluster = () => {
    const res = previewReclusterOptimization(trip, includeUnassigned);
    setPreview(res);
  };

  const handleApplyPreview = () => {
    if (!preview) return;
    setUndoSnapshot({
      unassignedPoiIds: [...trip.unassignedPoiIds],
      days: trip.days.map((d) => ({ ...d, poiIds: [...d.poiIds] })),
    });
    applyOptimizedSchedule(preview.nextUnassignedPoiIds, preview.nextDays);
    setPreview(null);
    showStatus('已应用防绕路优化方案，可随时点击上方按钮撤销');
  };

  const handleUndo = () => {
    if (!undoSnapshot) return;
    applyOptimizedSchedule(undoSnapshot.unassignedPoiIds, undoSnapshot.days);
    setUndoSnapshot(null);
    setPreview(null);
    showStatus('已撤销回优化前的行程排期');
  };

  const hoveredPoint = topology.points.find((p) => p.id === hoveredPoiId) ?? null;

  return (
    <div className="absolute inset-0 z-30 flex flex-col bg-slate-50 text-slate-800">
      {/* 顶栏 */}
      <div className="flex shrink-0 items-center justify-between border-b border-slate-200 bg-white px-3.5 py-2.5">
        <div className="flex items-center gap-2">
          <GitBranch className="h-4 w-4 text-indigo-600" />
          <span className="text-[13px] font-bold text-slate-900">
            离线拓扑动线图 & 防绕路
          </span>
        </div>
        <div className="flex items-center gap-1">
          {undoSnapshot && (
            <button
              type="button"
              onClick={handleUndo}
              className="inline-flex items-center gap-1 rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800 hover:bg-amber-100"
              title="恢复优化前的原始顺序"
            >
              <RotateCcw className="h-3 w-3" />
              撤销
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setPreview(null);
              onClose();
            }}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            title="返回行程看板"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* 状态提示 */}
      {statusMsg && (
        <div className="mx-3 mt-2 flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-[11px] font-medium text-emerald-700">
          <Check className="h-3.5 w-3.5 shrink-0" />
          <span>{statusMsg}</span>
        </div>
      )}

      {/* 滚动主内容 */}
      <div className="flex-1 overflow-y-auto px-3 py-2.5 tripmap-scrollbar">
        <div className="mx-auto w-full max-w-[760px] space-y-3">
        {/* 日期过滤胶囊 */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
          <button
            type="button"
            onClick={() => setSelectedDayFilter('all')}
            className={`shrink-0 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
              selectedDayFilter === 'all'
                ? 'border-slate-800 bg-slate-800 text-white'
                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
            }`}
          >
            全行程 ({totalDistanceKm.toFixed(1)} km)
          </button>

          {displayDays.map((day, idx) => {
            const dist = calcSequenceDistanceKm(day.poiIds, trip.pois);
            const active = selectedDayFilter === idx;
            return (
              <button
                key={day.id}
                type="button"
                onClick={() => setSelectedDayFilter(idx)}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                  active
                    ? 'border-blue-500 bg-blue-50 text-blue-700'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
                }`}
              >
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: getDayColor(idx) }}
                />
                Day {idx + 1} · {dist.toFixed(1)}km
              </button>
            );
          })}
        </div>

        {/* 离线 SVG 地理拓扑动线画布 */}
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
          <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/70 px-3 py-1.5 text-[11px]">
            <span className="flex items-center gap-1 font-semibold text-slate-700">
              <Compass className="h-3.5 w-3.5 text-blue-600" />
              {preview ? '优化后动线预览（未保存）' : '当前行程相对空间动线（N ↑）'}
            </span>
            <span className="text-[10px] text-slate-400">纯离线 WGS-84 投影</span>
          </div>

          {topology.points.length === 0 ? (
            <div className="flex h-[220px] items-center justify-center text-[12px] text-slate-400">
              当前视图暂无带经纬度坐标的景点
            </div>
          ) : (
            <div className="relative bg-slate-50/40 p-2">
              <svg
                viewBox={`0 0 ${topology.width} ${topology.height}`}
                className="h-[240px] w-full rounded-xl border border-slate-100 bg-white"
              >
                <defs>
                  {/* 轻网格背景 */}
                  <pattern
                    id="tripmap-grid"
                    width="24"
                    height="24"
                    patternUnits="userSpaceOnUse"
                  >
                    <path
                      d="M 24 0 L 0 0 0 24"
                      fill="none"
                      stroke="#F1F5F9"
                      strokeWidth="1"
                    />
                  </pattern>
                  {DAY_COLORS.map((color, idx) => (
                    <marker
                      key={color}
                      id={`arrow-day-${idx}`}
                      viewBox="0 0 10 10"
                      refX="16"
                      refY="5"
                      markerWidth="5"
                      markerHeight="5"
                      orient="auto-start-reverse"
                    >
                      <path d="M 0 1 L 10 5 L 0 9 z" fill={color} />
                    </marker>
                  ))}
                </defs>

                <rect
                  width={topology.width}
                  height={topology.height}
                  fill="url(#tripmap-grid)"
                />

                {/* 每天连线 */}
                {topology.dayPolylines.map(({ dayIndex, points }) => {
                  const color = getDayColor(dayIndex);
                  const markerId = `url(#arrow-day-${dayIndex % DAY_COLORS.length})`;
                  return (
                    <g key={`poly-${dayIndex}`}>
                      {points.slice(0, -1).map((pt, i) => {
                        const next = points[i + 1];
                        return (
                          <line
                            key={`${pt.id}-${next.id}`}
                            x1={pt.x}
                            y1={pt.y}
                            x2={next.x}
                            y2={next.y}
                            stroke={color}
                            strokeWidth={2.2}
                            strokeOpacity={0.85}
                            strokeDasharray={preview ? '5 3' : undefined}
                            markerEnd={markerId}
                          />
                        );
                      })}
                    </g>
                  );
                })}

                {/* 景点节点与名称标签 */}
                {topology.points.map((pt) => {
                  const isUnassigned = pt.dayIndex < 0;
                  const color = isUnassigned ? '#94A3B8' : getDayColor(pt.dayIndex);
                  const isBacktrack = backtrackPivotIds.has(pt.id);
                  const isHovered = hoveredPoiId === pt.id;
                  const shortName =
                    pt.name.length > 7 ? `${pt.name.slice(0, 7)}…` : pt.name;
                  const labelOnLeft = pt.x > topology.width - 95;

                  return (
                    <g
                      key={pt.id}
                      className="cursor-pointer"
                      onMouseEnter={() => setHoveredPoiId(pt.id)}
                      onMouseLeave={() => setHoveredPoiId(null)}
                    >
                      {/* 折返告警外圈 */}
                      {isBacktrack && (
                        <circle
                          cx={pt.x}
                          cy={pt.y}
                          r={14}
                          fill="#FEF2F2"
                          stroke="#EF4444"
                          strokeWidth={1.5}
                          strokeDasharray="3 2"
                        />
                      )}

                      <circle
                        cx={pt.x}
                        cy={pt.y}
                        r={isUnassigned ? 6 : isHovered ? 10 : 8.5}
                        fill={color}
                        stroke="#FFFFFF"
                        strokeWidth={2}
                      />

                      {!isUnassigned && pt.orderInDay && (
                        <text
                          x={pt.x}
                          y={pt.y + 3.2}
                          textAnchor="middle"
                          fontSize="9"
                          fontWeight="700"
                          fill="#FFFFFF"
                        >
                          {pt.orderInDay}
                        </text>
                      )}

                      <text
                        x={labelOnLeft ? pt.x - 12 : pt.x + 12}
                        y={pt.y + 3}
                        textAnchor={labelOnLeft ? 'end' : 'start'}
                        fontSize="10"
                        fontWeight={isHovered ? '700' : '500'}
                        fill={isBacktrack ? '#DC2626' : '#334155'}
                      >
                        {shortName}
                      </text>
                    </g>
                  );
                })}
              </svg>

              {/* 悬停提示或图例条 */}
              <div className="mt-1.5 flex items-center justify-between px-1 text-[10px] text-slate-500">
                {hoveredPoint ? (
                  <span className="font-semibold text-blue-700">
                    {hoveredPoint.dayIndex >= 0
                      ? `Day ${hoveredPoint.dayIndex + 1} · 第 ${hoveredPoint.orderInDay} 站：`
                      : '待选池：'}
                    {hoveredPoint.name}
                  </span>
                ) : (
                  <span>灰点为待选池 · 红虚圈表示检测到明显折返</span>
                )}
                <span>共 {topology.points.length} 个坐标点</span>
              </div>
            </div>
          )}
        </section>

        {/* 折返诊断卡片 */}
        {backtracks.length > 0 ? (
          <div className="rounded-xl border border-rose-200 bg-rose-50/70 p-2.5 text-[11px] text-rose-800">
            <div className="flex items-center gap-1.5 font-bold">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-rose-600" />
              检测到 {backtracks.length} 处明显折返回头路
            </div>
            <ul className="mt-1 space-y-0.5 pl-5 list-disc text-rose-700">
              {backtracks.map((w) => (
                <li key={`${w.dayId}-${w.pivotPoiId}`}>
                  Day {w.dayIndex + 1} 在「{w.pivotName}」处转向夹角仅 {w.angleDeg}°（
                  {w.fromName} → {w.pivotName} → {w.toName}）
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <div className="flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50/60 px-3 py-2 text-[11px] font-medium text-emerald-700">
            <Check className="h-3.5 w-3.5 shrink-0" />
            当前各天动线顺畅，未检测到明显锐角折返回头路。
          </div>
        )}

        {/* 纯前端数学防绕路优化控制台 */}
        <section className="rounded-xl border border-slate-200 bg-white p-3 shadow-xs">
          <div className="flex items-center justify-between">
            <h3 className="flex items-center gap-1.5 text-[12px] font-bold text-slate-800">
              <Sparkles className="h-3.5 w-3.5 text-blue-600" />
              纯前端数学一键防绕路（零 AI / 毫秒级）
            </h3>
          </div>

          <label className="mt-2 flex cursor-pointer items-center gap-1.5 text-[11px] text-slate-600">
            <input
              type="checkbox"
              checked={includeUnassigned}
              onChange={(e) => setIncludeUnassigned(e.target.checked)}
              className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
            />
            全行程分天聚类时，将「待选池」带坐标景点一并自动编排入 Day 1..{trip.days.length}
          </label>

          <div className="mt-2.5 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={handlePreviewWithinDays}
              className="rounded-xl border border-blue-200 bg-blue-50/70 px-2.5 py-2 text-left transition-colors hover:border-blue-400 hover:bg-blue-50"
            >
              <div className="text-[12px] font-bold text-blue-700">仅优化天内顺序</div>
              <div className="mt-0.5 text-[10px] text-slate-500">
                保留每天景点，2-Opt 消除天内绕路
              </div>
            </button>

            <button
              type="button"
              onClick={handlePreviewRecluster}
              className="rounded-xl border border-indigo-200 bg-indigo-50/70 px-2.5 py-2 text-left transition-colors hover:border-indigo-400 hover:bg-indigo-50"
            >
              <div className="text-[12px] font-bold text-indigo-700">全行程智能分天</div>
              <div className="mt-0.5 text-[10px] text-slate-500">
                空间聚类按区划天 + 天内顺路排序
              </div>
            </button>
          </div>

          {/* 优化预览对比卡片 */}
          {preview && (
            <div className="mt-3 rounded-xl border border-blue-300 bg-blue-50/50 p-2.5 text-[11px]">
              <div className="flex items-center justify-between font-bold text-slate-800">
                <span>
                  {preview.mode === 'recluster-all'
                    ? '智能分天聚类预览'
                    : '天内防绕路排序预览'}
                </span>
                {preview.savedKm > 0.05 ? (
                  <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] text-emerald-700">
                    减少绕路 {preview.savedKm.toFixed(1)} km (-{preview.savedPercent}%)
                  </span>
                ) : (
                  <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[10px] text-slate-600">
                    总直线距离 {preview.afterDistanceKm.toFixed(1)} km
                  </span>
                )}
              </div>

              <div className="mt-2 space-y-1 text-slate-600">
                {preview.nextDays.map((day, idx) => {
                  const names = day.poiIds
                    .map((id) => trip.pois[id]?.name)
                    .filter(Boolean);
                  return (
                    <div key={day.id} className="truncate">
                      <span
                        className="mr-1 inline-block h-2 w-2 rounded-full"
                        style={{ backgroundColor: getDayColor(idx) }}
                      />
                      <strong>Day {idx + 1}</strong>：
                      {names.length > 0 ? names.join(' → ') : '（空）'}
                    </div>
                  );
                })}
                {preview.unlocatedCount > 0 && (
                  <p className="text-[10px] text-amber-700">
                    注：{preview.unlocatedCount} 个无经纬度手填景点已安全保留在待选池/末尾。
                  </p>
                )}
              </div>

              <div className="mt-2.5 flex items-center justify-end gap-1.5">
                <button
                  type="button"
                  onClick={() => setPreview(null)}
                  className="rounded-lg px-2.5 py-1 text-slate-500 hover:bg-slate-200/60"
                >
                  取消预览
                </button>
                <button
                  type="button"
                  onClick={handleApplyPreview}
                  className="rounded-lg bg-blue-600 px-3 py-1 font-semibold text-white hover:bg-blue-700"
                >
                  确认应用至行程
                </button>
              </div>
            </div>
          )}
        </section>
        </div>
      </div>
    </div>
  );
};
