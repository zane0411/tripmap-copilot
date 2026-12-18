import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  Clock,
  ExternalLink,
  GripVertical,
  MapPin,
  MessageSquarePlus,
  Pencil,
  Trash2,
} from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { getActiveAdapter } from '../adapters/registry';
import { formatPoiTimeRange, type MapPlatform, type PoiItem } from '../types/trip';

interface PlaceCardProps {
  poi: PoiItem;
  containerId: string;
  /** 在某一天内的排列序号（从 1 开始）；待选池内不传 */
  orderNumber?: number;
  onUpdateNote: (poiId: string, note: string) => void;
  onUpdateTime?: (poiId: string, visitTime?: string, endTime?: string) => void;
  onDelete: (poiId: string) => void;
  isOverlay?: boolean;
}

const HOURS_24 = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, '0'));
const MINUTES_STEP = Array.from({ length: 12 }, (_, i) => String(i * 5).padStart(2, '0'));

function splitTime(hhmm?: string): { h: string; m: string } {
  if (!hhmm || !/^\d{2}:\d{2}$/.test(hhmm)) {
    return { h: '09', m: '00' };
  }
  const [h, m] = hhmm.split(':');
  return { h, m };
}

const PLATFORM_BADGE: Record<
  MapPlatform,
  { label: string; className: string }
> = {
  google: {
    label: 'Google',
    className: 'bg-blue-50 text-blue-700 border-blue-200',
  },
  amap: {
    label: '高德',
    className: 'bg-sky-50 text-sky-700 border-sky-200',
  },
  baidu: {
    label: '百度',
    className: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  },
  manual: {
    label: '手动',
    className: 'bg-slate-100 text-slate-600 border-slate-200',
  },
};

export const PlaceCard: React.FC<PlaceCardProps> = ({
  poi,
  containerId,
  orderNumber,
  onUpdateNote,
  onUpdateTime,
  onDelete,
  isOverlay = false,
}) => {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: poi.id,
    data: {
      type: 'poi',
      containerId,
      poi,
    },
    disabled: isOverlay,
  });

  const [isEditingNote, setIsEditingNote] = useState(false);
  const [draftNote, setDraftNote] = useState(poi.note);

  const [isEditingTime, setIsEditingTime] = useState(false);
  const [startHour, setStartHour] = useState(() => splitTime(poi.visitTime).h);
  const [startMin, setStartMin] = useState(() => splitTime(poi.visitTime).m);
  const [useEndTime, setUseEndTime] = useState(() => Boolean(poi.endTime));
  const [endHour, setEndHour] = useState(() => splitTime(poi.endTime).h);
  const [endMin, setEndMin] = useState(() => splitTime(poi.endTime).m);

  useEffect(() => {
    setDraftNote(poi.note);
  }, [poi.note]);

  useEffect(() => {
    const s = splitTime(poi.visitTime);
    setStartHour(s.h);
    setStartMin(s.m);
    setUseEndTime(Boolean(poi.endTime));
    const e = splitTime(poi.endTime);
    setEndHour(e.h);
    setEndMin(e.m);
  }, [poi.visitTime, poi.endTime]);

  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  const badge = PLATFORM_BADGE[poi.platform] ?? PLATFORM_BADGE.manual;
  const timeLabel = formatPoiTimeRange(poi);
  const isInDayContainer = typeof orderNumber === 'number';

  const handleSaveNote = () => {
    onUpdateNote(poi.id, draftNote.trim());
    setIsEditingNote(false);
  };

  const handleSaveTime = () => {
    const startStr = `${startHour}:${startMin}`;
    const endStr = useEndTime ? `${endHour}:${endMin}` : undefined;
    onUpdateTime?.(poi.id, startStr, endStr);
    setIsEditingTime(false);
  };

  const handleClearTime = () => {
    onUpdateTime?.(poi.id, undefined, undefined);
    setIsEditingTime(false);
  };

  const handleFocusOnMap = () => {
    const adapter = getActiveAdapter();
    adapter.focusPoi(poi, true);
  };

  return (
    <div
      ref={isOverlay ? undefined : setNodeRef}
      style={isOverlay ? undefined : style}
      className={`group relative rounded-xl border bg-white p-2.5 transition-all ${
        isOverlay
          ? 'border-blue-500 shadow-xl ring-2 ring-blue-500/20 rotate-1 cursor-grabbing'
          : isDragging
            ? 'opacity-40 border-dashed border-blue-400 bg-blue-50/40'
            : 'border-slate-200/90 shadow-sm hover:border-slate-300 hover:shadow'
      }`}
    >
      <div className="flex items-start gap-2">
        {/* 拖拽手柄 */}
        <button
          type="button"
          className="mt-0.5 flex h-6 w-5 shrink-0 cursor-grab items-center justify-center rounded text-slate-400 hover:bg-slate-100 hover:text-slate-600 active:cursor-grabbing"
          title="按住拖拽排序或跨天移动"
          {...(isOverlay ? {} : attributes)}
          {...(isOverlay ? {} : listeners)}
        >
          <GripVertical className="h-4 w-4" />
        </button>

        {/* 序号徽标 */}
        {typeof orderNumber === 'number' ? (
          <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-blue-600 text-[11px] font-bold text-white">
            {orderNumber}
          </span>
        ) : (
          <span className="mt-1 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-amber-100 text-amber-700">
            <MapPin className="h-2.5 w-2.5" />
          </span>
        )}

        {/* 主体内容 */}
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-1.5">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1.5">
                {isInDayContainer && timeLabel && (
                  <button
                    type="button"
                    onClick={() => !isOverlay && setIsEditingTime((v) => !v)}
                    className="inline-flex shrink-0 items-center gap-0.5 rounded bg-blue-600/10 px-1.5 py-0.5 font-mono text-[10px] font-bold text-blue-700 hover:bg-blue-600/20"
                    title="点击修改 24 小时制时间"
                  >
                    <Clock className="h-2.5 w-2.5" />
                    {timeLabel}
                  </button>
                )}
                <h4 className="truncate text-[13px] font-semibold text-slate-800">
                  {poi.name}
                </h4>
                <span
                  className={`inline-flex shrink-0 items-center rounded border px-1.5 py-0.5 text-[10px] font-medium leading-none ${badge.className}`}
                >
                  {badge.label}
                </span>
              </div>

              {poi.address && (
                <p className="mt-0.5 truncate text-[11px] text-slate-500">
                  {poi.address}
                </p>
              )}
            </div>

            {/* 右上角操作组 */}
            {!isOverlay && (
              <div className="flex shrink-0 items-center gap-0.5 opacity-80 group-hover:opacity-100">
                {isInDayContainer && onUpdateTime && (
                  <button
                    type="button"
                    onClick={() => setIsEditingTime((v) => !v)}
                    className={`rounded p-1 hover:bg-blue-50 hover:text-blue-600 ${
                      timeLabel ? 'text-blue-600' : 'text-slate-400'
                    }`}
                    title="设置 24 小时制时间"
                  >
                    <Clock className="h-3.5 w-3.5" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleFocusOnMap}
                  className="rounded p-1 text-slate-400 hover:bg-blue-50 hover:text-blue-600"
                  title="在当前平台地图中查看此地点"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setIsEditingNote((v) => !v)}
                  className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                  title="编辑景点备注"
                >
                  {poi.note ? (
                    <Pencil className="h-3.5 w-3.5" />
                  ) : (
                    <MessageSquarePlus className="h-3.5 w-3.5" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => onDelete(poi.id)}
                  className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                  title="移除景点"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
          </div>

          {/* 24 小时制时间设置内联面板 */}
          {isEditingTime && !isOverlay && (
            <div className="mt-2 rounded-lg border border-blue-200 bg-blue-50/70 p-2 text-[11px]">
              <div className="mb-1.5 flex items-center justify-between font-semibold text-slate-700">
                <span>24 小时制时间安排</span>
                <label className="inline-flex cursor-pointer items-center gap-1 font-normal text-slate-600">
                  <input
                    type="checkbox"
                    checked={useEndTime}
                    onChange={(e) => setUseEndTime(e.target.checked)}
                    className="rounded border-slate-300 text-blue-600"
                  />
                  加结束时间
                </label>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <div className="inline-flex items-center gap-0.5 rounded border border-slate-200 bg-white px-1 py-0.5 font-mono">
                  <select
                    aria-label="开始小时"
                    value={startHour}
                    onChange={(e) => setStartHour(e.target.value)}
                    className="bg-transparent text-[11px] font-semibold text-slate-800 focus:outline-none"
                  >
                    {HOURS_24.map((h) => (
                      <option key={h} value={h}>
                        {h}
                      </option>
                    ))}
                  </select>
                  <span>:</span>
                  <select
                    aria-label="开始分钟"
                    value={startMin}
                    onChange={(e) => setStartMin(e.target.value)}
                    className="bg-transparent text-[11px] font-semibold text-slate-800 focus:outline-none"
                  >
                    {MINUTES_STEP.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>

                {useEndTime && (
                  <>
                    <span className="text-slate-400">–</span>
                    <div className="inline-flex items-center gap-0.5 rounded border border-slate-200 bg-white px-1 py-0.5 font-mono">
                      <select
                        aria-label="结束小时"
                        value={endHour}
                        onChange={(e) => setEndHour(e.target.value)}
                        className="bg-transparent text-[11px] font-semibold text-slate-800 focus:outline-none"
                      >
                        {HOURS_24.map((h) => (
                          <option key={h} value={h}>
                            {h}
                          </option>
                        ))}
                      </select>
                      <span>:</span>
                      <select
                        aria-label="结束分钟"
                        value={endMin}
                        onChange={(e) => setEndMin(e.target.value)}
                        className="bg-transparent text-[11px] font-semibold text-slate-800 focus:outline-none"
                      >
                        {MINUTES_STEP.map((m) => (
                          <option key={m} value={m}>
                            {m}
                          </option>
                        ))}
                      </select>
                    </div>
                  </>
                )}

                <div className="ml-auto flex items-center gap-1">
                  {poi.visitTime && (
                    <button
                      type="button"
                      onClick={handleClearTime}
                      className="rounded px-1.5 py-0.5 text-red-600 hover:bg-red-50"
                    >
                      清空
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setIsEditingTime(false)}
                    className="rounded px-1.5 py-0.5 text-slate-500 hover:bg-slate-200/60"
                  >
                    取消
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveTime}
                    className="rounded bg-blue-600 px-2 py-0.5 font-medium text-white hover:bg-blue-700"
                  >
                    确定
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* 备注展示或内联编辑框 */}
          {isEditingNote ? (
            <div className="mt-2 space-y-1.5">
              <textarea
                rows={2}
                value={draftNote}
                onChange={(e) => setDraftNote(e.target.value)}
                placeholder="填写预约时间、门票提醒、必吃美食等备注..."
                className="w-full resize-none rounded-lg border border-blue-300 bg-slate-50 px-2 py-1.5 text-[12px] text-slate-800 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none"
                autoFocus
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                    handleSaveNote();
                  } else if (e.key === 'Escape') {
                    setDraftNote(poi.note);
                    setIsEditingNote(false);
                  }
                }}
              />
              <div className="flex items-center justify-end gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setDraftNote(poi.note);
                    setIsEditingNote(false);
                  }}
                  className="rounded px-2 py-0.5 text-[11px] text-slate-500 hover:bg-slate-100"
                >
                  取消
                </button>
                <button
                  type="button"
                  onClick={handleSaveNote}
                  className="rounded bg-blue-600 px-2.5 py-0.5 text-[11px] font-medium text-white hover:bg-blue-700"
                >
                  保存
                </button>
              </div>
            </div>
          ) : poi.note ? (
            <div
              onClick={() => !isOverlay && setIsEditingNote(true)}
              className="mt-1.5 cursor-pointer rounded-md bg-amber-50/80 px-2 py-1 text-[11px] leading-relaxed text-amber-900/90 border border-amber-200/60 hover:bg-amber-50"
              title="点击修改备注"
            >
              {poi.note}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
};
