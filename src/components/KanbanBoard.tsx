import {
  closestCorners,
  DndContext,
  DragOverlay,
  PointerSensor,
  pointerWithin,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
} from '@dnd-kit/core';
import { CalendarPlus } from 'lucide-react';
import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import {
  UNASSIGNED_CONTAINER_ID,
  useActiveTrip,
  useTripStore,
} from '../store/useTripStore';
import { getDayDateInfo, type PoiItem, type TripPlan } from '../types/trip';
import { DaySection } from './DaySection';
import { PlaceCard } from './PlaceCard';

interface KanbanBoardProps {
  /** Shadow DOM 内的挂载根节点，确保 DragOverlay 保留 Tailwind 隔离样式 */
  portalContainer: HTMLElement | null;
  /** 是否处于宽屏全景看板模式 */
  isExpanded?: boolean;
}

/** 查找某个景点或容器 ID 归属的容器 ID */
function findContainerId(trip: TripPlan, itemOrContainerId: string): string | null {
  if (itemOrContainerId === UNASSIGNED_CONTAINER_ID) {
    return UNASSIGNED_CONTAINER_ID;
  }
  if (trip.days.some((d) => d.id === itemOrContainerId)) {
    return itemOrContainerId;
  }
  if (trip.unassignedPoiIds.includes(itemOrContainerId)) {
    return UNASSIGNED_CONTAINER_ID;
  }
  const matchedDay = trip.days.find((d) => d.poiIds.includes(itemOrContainerId));
  return matchedDay ? matchedDay.id : null;
}

function getIdsInContainer(trip: TripPlan, containerId: string): string[] {
  if (containerId === UNASSIGNED_CONTAINER_ID) {
    return trip.unassignedPoiIds;
  }
  return trip.days.find((d) => d.id === containerId)?.poiIds ?? [];
}

export const KanbanBoard: React.FC<KanbanBoardProps> = ({
  portalContainer,
  isExpanded = false,
}) => {
  const trip = useActiveTrip();
  const addDay = useTripStore((s) => s.addDay);
  const updateDaySubtitle = useTripStore((s) => s.updateDaySubtitle);
  const deleteDay = useTripStore((s) => s.deleteDay);
  const updatePoiNote = useTripStore((s) => s.updatePoiNote);
  const updatePoiTime = useTripStore((s) => s.updatePoiTime);
  const deletePoi = useTripStore((s) => s.deletePoi);
  const movePoiToContainer = useTripStore((s) => s.movePoiToContainer);
  const reorderInContainer = useTripStore((s) => s.reorderInContainer);
  const upsertTransit = useTripStore((s) => s.upsertTransit);
  const clearTransit = useTripStore((s) => s.clearTransit);

  const [activePoi, setActivePoi] = useState<PoiItem | null>(null);
  const [overContainerId, setOverContainerId] = useState<string | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 5,
      },
    }),
  );

  // 优先使用 pointerWithin 命中真实指针所在容器/卡片，未命中时再回退到 closestCorners
  const collisionDetection: CollisionDetection = (args) => {
    const pointerCollisions = pointerWithin(args);
    if (pointerCollisions.length > 0) {
      return pointerCollisions;
    }
    return closestCorners(args);
  };

  if (!trip) {
    return null;
  }

  const mapPois = (ids: string[]): PoiItem[] =>
    ids.map((id) => trip.pois[id]).filter((p): p is PoiItem => Boolean(p));

  const handleDragStart = (event: DragStartEvent) => {
    const id = String(event.active.id);
    const poi = trip.pois[id];
    if (poi) {
      setActivePoi(poi);
    }
  };

  /**
   * 仅在拖拽悬停时记录高亮的目标容器，不在 onDragOver 中修改 Zustand 列表，
   * 避免容器高度塌缩/节点中途卸载重挂载引起边界震荡与 React 崩溃。
   */
  const handleDragOver = (event: DragOverEvent) => {
    const { active, over } = event;
    if (!over) {
      setOverContainerId(null);
      return;
    }
    const activeContainer = findContainerId(trip, String(active.id));
    const targetContainer = findContainerId(trip, String(over.id));
    if (targetContainer && targetContainer !== activeContainer) {
      setOverContainerId(targetContainer);
    } else {
      setOverContainerId(null);
    }
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    setActivePoi(null);
    setOverContainerId(null);
    if (!over) return;

    const activeId = String(active.id);
    const overId = String(over.id);

    const activeContainer = findContainerId(trip, activeId);
    const overContainer = findContainerId(trip, overId);

    if (!activeContainer || !overContainer) return;

    if (activeContainer === overContainer) {
      const items = getIdsInContainer(trip, activeContainer);
      const oldIndex = items.indexOf(activeId);
      const newIndex = items.indexOf(overId);
      if (oldIndex !== -1 && newIndex !== -1 && oldIndex !== newIndex) {
        reorderInContainer(activeContainer, oldIndex, newIndex);
      }
    } else {
      const overItems = getIdsInContainer(trip, overContainer);
      const overIndex = overItems.indexOf(overId);
      const targetIndex = overIndex >= 0 ? overIndex : overItems.length;
      movePoiToContainer(activeId, activeContainer, overContainer, targetIndex);
    }
  };

  const overlayContent = (
    <DragOverlay dropAnimation={null}>
      {activePoi ? (
        <div className="w-[340px]">
          <PlaceCard
            poi={activePoi}
            containerId={UNASSIGNED_CONTAINER_ID}
            onUpdateNote={() => {}}
            onDelete={() => {}}
            isOverlay
          />
        </div>
      ) : null}
    </DragOverlay>
  );

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={collisionDetection}
      onDragStart={handleDragStart}
      onDragOver={handleDragOver}
      onDragEnd={handleDragEnd}
      onDragCancel={() => {
        setActivePoi(null);
        setOverContainerId(null);
      }}
    >
      <div className="flex-1 overflow-y-auto px-3 py-2.5 tripmap-scrollbar">
        <div
          className={
            isExpanded
              ? 'grid grid-cols-1 items-start gap-3 md:grid-cols-2 lg:grid-cols-3'
              : 'space-y-3'
          }
        >
          {/* 待选池（全景模式下横跨首行或作为第一列，方便拖入各天） */}
          <div className={isExpanded ? 'md:col-span-2 lg:col-span-3' : undefined}>
            <DaySection
              containerId={UNASSIGNED_CONTAINER_ID}
              title="待选池"
              subtitle="尚未分配日期的备选地点"
              pois={mapPois(trip.unassignedPoiIds)}
              transits={trip.transits}
              isUnassigned
              isDropTarget={overContainerId === UNASSIGNED_CONTAINER_ID}
              onUpdatePoiNote={updatePoiNote}
              onDeletePoi={deletePoi}
              onSaveTransit={upsertTransit}
              onClearTransit={clearTransit}
            />
          </div>

          {/* Day 1 .. Day N */}
          {trip.days.map((day, index) => {
            const dateInfo = getDayDateInfo(trip.startDate, index);
            return (
              <DaySection
                key={day.id}
                containerId={day.id}
                title={`Day ${index + 1}`}
                dateLabel={dateInfo?.fullLabel}
                subtitle={day.subtitle}
                pois={mapPois(day.poiIds)}
                transits={trip.transits}
                isDropTarget={overContainerId === day.id}
                onUpdateSubtitle={(sub) => updateDaySubtitle(day.id, sub)}
                onDeleteDay={() => deleteDay(day.id)}
                onUpdatePoiNote={updatePoiNote}
                onUpdatePoiTime={updatePoiTime}
                onDeletePoi={deletePoi}
                onSaveTransit={upsertTransit}
                onClearTransit={clearTransit}
              />
            );
          })}

          {/* 新增一天按钮 */}
          <button
            type="button"
            onClick={() => addDay()}
            className={`flex w-full items-center justify-center gap-1.5 rounded-2xl border border-dashed border-slate-300 bg-white/80 text-[12px] font-semibold text-slate-600 transition-colors hover:border-blue-400 hover:bg-blue-50/40 hover:text-blue-700 ${
              isExpanded ? 'min-h-[88px]' : 'py-2.5'
            }`}
          >
            <CalendarPlus className="h-4 w-4" />
            新增 Day {trip.days.length + 1}
          </button>
        </div>
      </div>

      {portalContainer ? createPortal(overlayContent, portalContainer) : overlayContent}
    </DndContext>
  );
};
