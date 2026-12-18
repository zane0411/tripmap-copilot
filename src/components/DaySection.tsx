import { useDroppable } from '@dnd-kit/core';
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CalendarDays, ChevronDown, ChevronRight, Inbox, Pencil, Trash2 } from 'lucide-react';
import React, { useState } from 'react';
import { UNASSIGNED_CONTAINER_ID } from '../store/useTripStore';
import {
  makeTransitKey,
  type PoiItem,
  type TransitMode,
  type TransitSegment,
} from '../types/trip';
import { PlaceCard } from './PlaceCard';
import { TransitCapsule } from './TransitCapsule';

interface DaySectionProps {
  containerId: string;
  title: string;
  /** 对应年月日与星期标签，如 "2026-12-10 周四" */
  dateLabel?: string;
  subtitle?: string;
  pois: PoiItem[];
  transits: Record<string, TransitSegment>;
  isUnassigned?: boolean;
  /** 由上层 DndContext 传入的跨容器拖拽悬停高亮状态 */
  isDropTarget?: boolean;
  onUpdateSubtitle?: (subtitle: string) => void;
  onDeleteDay?: () => void;
  onUpdatePoiNote: (poiId: string, note: string) => void;
  onUpdatePoiTime?: (poiId: string, visitTime?: string, endTime?: string) => void;
  onDeletePoi: (poiId: string) => void;
  onSaveTransit: (
    fromPoiId: string,
    toPoiId: string,
    payload: { mode: TransitMode; durationText: string; summaryText?: string },
  ) => void;
  onClearTransit: (fromPoiId: string, toPoiId: string) => void;
}

export const DaySection: React.FC<DaySectionProps> = ({
  containerId,
  title,
  dateLabel,
  subtitle,
  pois,
  transits,
  isUnassigned = containerId === UNASSIGNED_CONTAINER_ID,
  isDropTarget = false,
  onUpdateSubtitle,
  onDeleteDay,
  onUpdatePoiNote,
  onUpdatePoiTime,
  onDeletePoi,
  onSaveTransit,
  onClearTransit,
}) => {
  const [collapsed, setCollapsed] = useState(false);
  const [editingSubtitle, setEditingSubtitle] = useState(false);
  const [draftSubtitle, setDraftSubtitle] = useState(subtitle ?? '');

  const { setNodeRef, isOver } = useDroppable({
    id: containerId,
    data: {
      type: 'container',
      containerId,
    },
  });

  const handleSaveSubtitle = () => {
    onUpdateSubtitle?.(draftSubtitle);
    setEditingSubtitle(false);
  };

  return (
    <section
      ref={setNodeRef}
      className={`rounded-2xl border transition-colors ${
        isOver || isDropTarget
          ? 'border-blue-500 bg-blue-50/60 ring-2 ring-blue-500/25'
          : isUnassigned
            ? 'border-amber-200/80 bg-amber-50/30'
            : 'border-slate-200/90 bg-slate-50/70'
      }`}
    >
      {/* 分组头部 */}
      <div className="flex items-center justify-between gap-2 px-3 py-2">
        <button
          type="button"
          onClick={() => setCollapsed((v) => !v)}
          className="flex min-w-0 flex-1 items-center gap-1.5 text-left"
        >
          {collapsed ? (
            <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
          ) : (
            <ChevronDown className="h-4 w-4 shrink-0 text-slate-400" />
          )}

          {isUnassigned ? (
            <Inbox className="h-4 w-4 shrink-0 text-amber-600" />
          ) : (
            <CalendarDays className="h-4 w-4 shrink-0 text-blue-600" />
          )}

          <span className="shrink-0 text-[13px] font-bold text-slate-800">{title}</span>

          {dateLabel && (
            <span className="shrink-0 rounded-md bg-blue-100/80 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-blue-800">
              {dateLabel}
            </span>
          )}

          {subtitle && !editingSubtitle && (
            <span className="truncate text-[11px] text-slate-500">· {subtitle}</span>
          )}

          <span
            className={`ml-auto shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${
              isUnassigned
                ? 'bg-amber-100 text-amber-800'
                : 'bg-blue-100 text-blue-700'
            }`}
          >
            {pois.length}
          </span>
        </button>

        {!isUnassigned && (
          <div className="flex shrink-0 items-center gap-0.5">
            <button
              type="button"
              onClick={() => {
                setDraftSubtitle(subtitle ?? '');
                setEditingSubtitle((v) => !v);
              }}
              className="rounded p-1 text-slate-400 hover:bg-slate-200/60 hover:text-slate-700"
              title="编辑当日主题备注"
            >
              <Pencil className="h-3.5 w-3.5" />
            </button>
            {onDeleteDay && (
              <button
                type="button"
                onClick={onDeleteDay}
                className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                title="删除该天（当天景点将自动移回待选池）"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        )}
      </div>

      {/* 编辑当日副标题输入条 */}
      {editingSubtitle && !isUnassigned && (
        <div className="mx-3 mb-2 flex items-center gap-1.5">
          <input
            type="text"
            value={draftSubtitle}
            onChange={(e) => setDraftSubtitle(e.target.value)}
            placeholder="例如：浅草・晴空塔经典线"
            className="flex-1 rounded-lg border border-blue-300 bg-white px-2 py-1 text-[12px] text-slate-800 focus:border-blue-500 focus:outline-none"
            autoFocus
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleSaveSubtitle();
              if (e.key === 'Escape') setEditingSubtitle(false);
            }}
          />
          <button
            type="button"
            onClick={handleSaveSubtitle}
            className="rounded-lg bg-blue-600 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-blue-700"
          >
            确定
          </button>
        </div>
      )}

      {/* 卡片列表区 */}
      {!collapsed && (
        <div className="px-2.5 pb-2.5">
          <SortableContext
            id={containerId}
            items={pois.map((p) => p.id)}
            strategy={verticalListSortingStrategy}
          >
            {pois.length === 0 ? (
              <div className="flex h-14 items-center justify-center rounded-xl border border-dashed border-slate-300/80 bg-white/50 text-[11px] text-slate-400">
                {isUnassigned
                  ? '暂无待选景点，可通过上方「+ 手动加点」添加'
                  : '将景点卡片拖拽至此安排当日路线'}
              </div>
            ) : (
              <div>
                {pois.map((poi, idx) => {
                  const nextPoi = !isUnassigned ? pois[idx + 1] : undefined;
                  const transit = nextPoi
                    ? transits[makeTransitKey(poi.id, nextPoi.id)]
                    : undefined;

                  return (
                    <React.Fragment key={poi.id}>
                      <PlaceCard
                        poi={poi}
                        containerId={containerId}
                        orderNumber={isUnassigned ? undefined : idx + 1}
                        onUpdateNote={onUpdatePoiNote}
                        onUpdateTime={onUpdatePoiTime}
                        onDelete={onDeletePoi}
                      />
                      {nextPoi && (
                        <TransitCapsule
                          fromPoi={poi}
                          toPoi={nextPoi}
                          transit={transit}
                          onSaveTransit={onSaveTransit}
                          onClearTransit={onClearTransit}
                        />
                      )}
                    </React.Fragment>
                  );
                })}
              </div>
            )}
          </SortableContext>
        </div>
      )}
    </section>
  );
};
