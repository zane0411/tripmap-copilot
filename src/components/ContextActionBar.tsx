import { BookmarkPlus, Check, MapPin, RefreshCw, Route } from 'lucide-react';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type { ExtractedPoi, ExtractedTransit } from '../adapters/base';
import { resolveAdapterByUrl } from '../adapters/registry';
import {
  UNASSIGNED_CONTAINER_ID,
  useActiveTrip,
  useTripStore,
} from '../store/useTripStore';
import { makeTransitKey } from '../types/trip';

export const ContextActionBar: React.FC = () => {
  const activeTrip = useActiveTrip();
  const addPoi = useTripStore((s) => s.addPoi);
  const upsertTransit = useTripStore((s) => s.upsertTransit);

  const [detectedPoi, setDetectedPoi] = useState<ExtractedPoi | null>(null);
  const [detectedTransit, setDetectedTransit] = useState<ExtractedTransit | null>(null);
  const [targetContainerId, setTargetContainerId] = useState<string>(
    UNASSIGNED_CONTAINER_ID,
  );
  const [selectedPairKey, setSelectedPairKey] = useState<string>('');
  const [feedback, setFeedback] = useState<string | null>(null);

  // 切换行程或删除天数时，若原目标容器不存在则自动重置回待选池
  useEffect(() => {
    if (!activeTrip || targetContainerId === UNASSIGNED_CONTAINER_ID) return;
    if (!activeTrip.days.some((d) => d.id === targetContainerId)) {
      setTargetContainerId(UNASSIGNED_CONTAINER_ID);
    }
  }, [activeTrip, targetContainerId]);

  const adapter = useMemo(() => resolveAdapterByUrl(window.location.href), []);

  const refreshContext = useCallback(() => {
    if (!adapter) return;
    const transit = adapter.extractTransitSummary();
    if (transit) {
      setDetectedTransit(transit);
      setDetectedPoi(null);
      return;
    }
    setDetectedTransit(null);
    const poi = adapter.extractCurrentPoi();
    setDetectedPoi(poi);
  }, [adapter]);

  useEffect(() => {
    refreshContext();
    if (!adapter?.watchContextChange) return;
    return adapter.watchContextChange(refreshContext);
  }, [adapter, refreshContext]);

  /** 枚举当前行程中所有相邻景点路段，供路线页耗时一键回填选择 */
  const adjacentPairs = useMemo(() => {
    if (!activeTrip) return [];
    const pairs: Array<{
      key: string;
      fromId: string;
      toId: string;
      label: string;
      hasTransit: boolean;
    }> = [];

    activeTrip.days.forEach((day, dayIdx) => {
      for (let i = 0; i < day.poiIds.length - 1; i++) {
        const fromId = day.poiIds[i];
        const toId = day.poiIds[i + 1];
        const fromPoi = activeTrip.pois[fromId];
        const toPoi = activeTrip.pois[toId];
        if (!fromPoi || !toPoi) continue;
        const key = makeTransitKey(fromId, toId);
        pairs.push({
          key,
          fromId,
          toId,
          label: `Day ${dayIdx + 1}: ${fromPoi.name} → ${toPoi.name}`,
          hasTransit: Boolean(activeTrip.transits[key]),
        });
      }
    });
    return pairs;
  }, [activeTrip]);

  useEffect(() => {
    if (adjacentPairs.length === 0) {
      setSelectedPairKey('');
      return;
    }
    if (!adjacentPairs.some((p) => p.key === selectedPairKey)) {
      const firstEmpty = adjacentPairs.find((p) => !p.hasTransit) ?? adjacentPairs[0];
      setSelectedPairKey(firstEmpty.key);
    }
  }, [adjacentPairs, selectedPairKey]);

  const isDuplicatePoi = useMemo(() => {
    if (!detectedPoi || !activeTrip) return false;
    const normalized = detectedPoi.name.trim().toLowerCase();
    return Object.values(activeTrip.pois).some(
      (p) => p.name.trim().toLowerCase() === normalized,
    );
  }, [detectedPoi, activeTrip]);

  const showFeedback = (msg: string) => {
    setFeedback(msg);
    window.setTimeout(() => {
      setFeedback((prev) => (prev === msg ? null : prev));
    }, 2400);
  };

  const handleBookmarkCurrentPoi = () => {
    if (!detectedPoi) return;
    addPoi({
      name: detectedPoi.name,
      address: detectedPoi.address,
      lat: detectedPoi.lat,
      lng: detectedPoi.lng,
      coordSystem: detectedPoi.coordSystem,
      platform: detectedPoi.platform,
      sourceUrl: detectedPoi.sourceUrl,
      targetContainerId,
    });
    showFeedback(`已将「${detectedPoi.name}」收入行程`);
  };

  const handleApplyTransit = () => {
    if (!detectedTransit || !selectedPairKey) return;
    const matched = adjacentPairs.find((p) => p.key === selectedPairKey);
    if (!matched) return;
    upsertTransit(matched.fromId, matched.toId, {
      mode: detectedTransit.mode,
      durationText: detectedTransit.durationText,
      summaryText: detectedTransit.summaryText,
    });
    showFeedback(`已回填耗时：${detectedTransit.durationText}`);
  };

  if (!activeTrip || (!detectedPoi && !detectedTransit)) {
    return null;
  }

  // 场景 A：路线规划页 —— 耗时半自动回填卡片
  if (detectedTransit) {
    return (
      <div className="mx-3 mt-2 rounded-xl border border-emerald-200 bg-emerald-50/80 p-2.5 text-[12px] shadow-xs">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 font-semibold text-emerald-800">
            <Route className="h-3.5 w-3.5 shrink-0" />
            <span>识别到路线方案：{detectedTransit.durationText}</span>
          </div>
          <button
            type="button"
            onClick={refreshContext}
            className="rounded p-1 text-emerald-600 hover:bg-emerald-100"
            title="重新检测当前页面路线"
          >
            <RefreshCw className="h-3 w-3" />
          </button>
        </div>

        {detectedTransit.summaryText && (
          <p className="mt-1 truncate text-[11px] text-emerald-700">
            换乘：{detectedTransit.summaryText}
          </p>
        )}

        {adjacentPairs.length > 0 ? (
          <div className="mt-2 flex items-center gap-1.5">
            <select
              value={selectedPairKey}
              onChange={(e) => setSelectedPairKey(e.target.value)}
              className="min-w-0 flex-1 truncate rounded-lg border border-emerald-200 bg-white px-2 py-1 text-[11px] text-slate-700 focus:border-emerald-500 focus:outline-none"
            >
              {adjacentPairs.map((pair) => (
                <option key={pair.key} value={pair.key}>
                  {pair.label}
                  {pair.hasTransit ? ' (覆盖)' : ''}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={handleApplyTransit}
              className="shrink-0 rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-700"
            >
              一键回填
            </button>
          </div>
        ) : (
          <p className="mt-1 text-[11px] text-emerald-700/80">
            当前行程尚无同日相邻景点，拖入两个景点后即可一键回填。
          </p>
        )}

        {feedback && (
          <div className="mt-1.5 flex items-center gap-1 text-[11px] font-medium text-emerald-700">
            <Check className="h-3 w-3" />
            {feedback}
          </div>
        )}
      </div>
    );
  }

  // 场景 B：景点详情页 —— 一键书签收入行程卡片
  return (
    <div className="mx-3 mt-2 rounded-xl border border-blue-200 bg-gradient-to-br from-blue-50 to-indigo-50/60 p-2.5 text-[12px] shadow-xs">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-blue-600">
            <MapPin className="h-3 w-3 shrink-0" />
            <span>当前浏览地点</span>
            {typeof detectedPoi?.lat === 'number' && (
              <span className="rounded bg-blue-100 px-1 py-0.5 text-[9px] text-blue-700">
                含精准坐标
              </span>
            )}
          </div>
          <div className="mt-0.5 truncate text-[13px] font-bold text-slate-900">
            {detectedPoi?.name}
          </div>
          {detectedPoi?.address && (
            <div className="truncate text-[11px] text-slate-500">
              {detectedPoi.address}
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={refreshContext}
          className="rounded p-1 text-blue-500 hover:bg-blue-100"
          title="重新检测当前选中地点"
        >
          <RefreshCw className="h-3 w-3" />
        </button>
      </div>

      <div className="mt-2 flex items-center gap-1.5">
        <select
          value={targetContainerId}
          onChange={(e) => setTargetContainerId(e.target.value)}
          className="w-[116px] shrink-0 rounded-lg border border-blue-200 bg-white px-2 py-1 text-[11px] text-slate-700 focus:border-blue-500 focus:outline-none"
        >
          <option value={UNASSIGNED_CONTAINER_ID}>收入：待选池</option>
          {activeTrip.days.map((d, idx) => (
            <option key={d.id} value={d.id}>
              收入：Day {idx + 1}
            </option>
          ))}
        </select>

        <button
          type="button"
          onClick={handleBookmarkCurrentPoi}
          className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg bg-blue-600 px-2.5 py-1 text-[11px] font-semibold text-white shadow-xs transition-colors hover:bg-blue-700"
        >
          <BookmarkPlus className="h-3.5 w-3.5" />
          {isDuplicatePoi ? '已在行程中（再加一条）' : '一键收入行程'}
        </button>
      </div>

      {feedback && (
        <div className="mt-1.5 flex items-center gap-1 text-[11px] font-medium text-emerald-700">
          <Check className="h-3 w-3" />
          {feedback}
        </div>
      )}
    </div>
  );
};
