import { Car, Clock, Footprints, Navigation, Pencil, TrainFront, X } from 'lucide-react';
import React, { useState } from 'react';
import { getActiveAdapter } from '../adapters/registry';
import type { PoiItem, TransitMode, TransitSegment } from '../types/trip';
import { savePendingAmapRoute } from '../utils/amapRouteBridge';

interface TransitCapsuleProps {
  fromPoi: PoiItem;
  toPoi: PoiItem;
  transit?: TransitSegment;
  onSaveTransit: (
    fromPoiId: string,
    toPoiId: string,
    payload: { mode: TransitMode; durationText: string; summaryText?: string },
  ) => void;
  onClearTransit: (fromPoiId: string, toPoiId: string) => void;
}

const MODE_META: Record<
  TransitMode,
  { label: string; Icon: React.FC<{ className?: string }> }
> = {
  transit: { label: '公交/地铁', Icon: TrainFront },
  walk: { label: '步行', Icon: Footprints },
  drive: { label: '驾车/打车', Icon: Car },
};

export const TransitCapsule: React.FC<TransitCapsuleProps> = ({
  fromPoi,
  toPoi,
  transit,
  onSaveTransit,
  onClearTransit,
}) => {
  const [isEditing, setIsEditing] = useState(false);
  const [mode, setMode] = useState<TransitMode>(transit?.mode ?? 'transit');
  const [durationText, setDurationText] = useState(transit?.durationText ?? '');
  const [summaryText, setSummaryText] = useState(transit?.summaryText ?? '');

  const handleOpenOfficialRoute = async (
    targetMode: TransitMode = transit?.mode ?? 'transit',
  ) => {
    const adapter = getActiveAdapter();
    const missingCoords =
      typeof fromPoi.lat !== 'number' ||
      typeof fromPoi.lng !== 'number' ||
      typeof toPoi.lat !== 'number' ||
      typeof toPoi.lng !== 'number';

    if (adapter.platform === 'amap' && missingCoords) {
      await savePendingAmapRoute(fromPoi.name, toPoi.name, targetMode);
    }

    const url = adapter.buildTransitUrl(fromPoi, toPoi, targetMode);
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!durationText.trim()) return;
    onSaveTransit(fromPoi.id, toPoi.id, {
      mode,
      durationText,
      summaryText,
    });
    setIsEditing(false);
  };

  const ActiveIcon = MODE_META[transit?.mode ?? 'transit'].Icon;

  return (
    <div className="relative my-1 flex flex-col items-center">
      {/* 纵向连接虚线 */}
      <div className="h-2 w-px border-l border-dashed border-slate-300" />

      {!isEditing ? (
        <div className="inline-flex max-w-full items-center gap-1 rounded-full border border-slate-200 bg-slate-50/90 px-2.5 py-0.5 text-[11px] text-slate-600 shadow-xs transition-colors hover:border-blue-300 hover:bg-blue-50/50">
          <button
            type="button"
            onClick={() => handleOpenOfficialRoute()}
            className="inline-flex min-w-0 items-center gap-1 font-medium text-slate-700 hover:text-blue-700"
            title={`使用当前地图免费打开「${fromPoi.name} → ${toPoi.name}」路线规划`}
          >
            {transit ? (
              <>
                <ActiveIcon className="h-3 w-3 shrink-0 text-blue-600" />
                <span className="font-semibold text-blue-700">{transit.durationText}</span>
                {transit.summaryText && (
                  <span className="max-w-[155px] truncate text-slate-500">
                    · {transit.summaryText}
                  </span>
                )}
              </>
            ) : (
              <>
                <Navigation className="h-3 w-3 shrink-0 text-blue-500" />
                <span>查换乘 / 耗时</span>
              </>
            )}
          </button>

          <span className="mx-0.5 h-2.5 w-px bg-slate-200" />

          <button
            type="button"
            onClick={() => {
              setMode(transit?.mode ?? 'transit');
              setDurationText(transit?.durationText ?? '');
              setSummaryText(transit?.summaryText ?? '');
              setIsEditing(true);
            }}
            className="rounded-full p-0.5 text-slate-400 hover:bg-white hover:text-slate-700"
            title="记录或修改换乘耗时备注"
          >
            {transit ? <Pencil className="h-2.5 w-2.5" /> : <Clock className="h-2.5 w-2.5" />}
          </button>
        </div>
      ) : (
        <form
          onSubmit={handleSave}
          className="w-full rounded-xl border border-blue-200 bg-blue-50/60 p-2 text-[11px] shadow-xs"
        >
          <div className="mb-1.5 flex items-center justify-between">
            <span className="font-semibold text-slate-700 truncate">
              换乘记录：{fromPoi.name} → {toPoi.name}
            </span>
            <button
              type="button"
              onClick={() => setIsEditing(false)}
              className="rounded p-0.5 text-slate-400 hover:text-slate-600"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="mb-1.5 flex items-center gap-1">
            {(['transit', 'walk', 'drive'] as TransitMode[]).map((m) => {
              const Icon = MODE_META[m].Icon;
              const active = mode === m;
              return (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMode(m)}
                  className={`inline-flex flex-1 items-center justify-center gap-1 rounded-md border py-1 font-medium ${
                    active
                      ? 'border-blue-500 bg-blue-600 text-white'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <Icon className="h-3 w-3" />
                  {MODE_META[m].label}
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            <input
              type="text"
              value={durationText}
              onChange={(e) => setDurationText(e.target.value)}
              placeholder="耗时 (如 25 分钟)"
              className="rounded-md border border-slate-200 bg-white px-2 py-1 text-slate-800 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none"
              autoFocus
            />
            <input
              type="text"
              value={summaryText}
              onChange={(e) => setSummaryText(e.target.value)}
              placeholder="线路 (如 银座线直达)"
              className="rounded-md border border-slate-200 bg-white px-2 py-1 text-slate-800 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none"
            />
          </div>

          <div className="mt-1.5 flex items-center justify-between">
            <button
              type="button"
              onClick={() => handleOpenOfficialRoute(mode)}
              className="inline-flex items-center gap-1 text-blue-600 hover:underline"
            >
              <Navigation className="h-3 w-3" />
              去地图查实时耗时
            </button>
            <div className="flex items-center gap-1">
              {transit && (
                <button
                  type="button"
                  onClick={() => {
                    onClearTransit(fromPoi.id, toPoi.id);
                    setIsEditing(false);
                  }}
                  className="rounded px-2 py-0.5 text-red-600 hover:bg-red-50"
                >
                  清空
                </button>
              )}
              <button
                type="submit"
                disabled={!durationText.trim()}
                className="rounded bg-blue-600 px-2.5 py-0.5 font-medium text-white hover:bg-blue-700 disabled:opacity-40"
              >
                保存
              </button>
            </div>
          </div>
        </form>
      )}

      <div className="h-2 w-px border-l border-dashed border-slate-300" />
    </div>
  );
};
