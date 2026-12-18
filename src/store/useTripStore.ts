import { arrayMove } from '@dnd-kit/sortable';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import {
  makeTransitKey,
  type CoordSystem,
  type MapPlatform,
  type PoiCategory,
  type PoiItem,
  type TransitMode,
  type TripExportPayload,
  type TripPlan,
} from '../types/trip';
import { chromeLocalStateStorage } from './chromeStorage';
import { createMockTrips } from './mockData';

/** 待选池容器在 @dnd-kit 中的固定标识 */
export const UNASSIGNED_CONTAINER_ID = 'unassigned';

export interface AddPoiInput {
  name: string;
  address?: string;
  note?: string;
  category?: PoiCategory;
  lat?: number;
  lng?: number;
  coordSystem?: CoordSystem;
  platform?: MapPlatform;
  sourceUrl?: string;
  /** 目标容器 ID：'unassigned' 或某个 day.id */
  targetContainerId?: string;
}

interface TripStoreState {
  trips: TripPlan[];
  activeTripId: string;
  isDrawerOpen: boolean;
  isDrawerExpanded: boolean;

  // UI 控制
  setDrawerOpen: (open: boolean) => void;
  toggleDrawer: () => void;
  setDrawerExpanded: (expanded: boolean) => void;
  toggleDrawerExpanded: () => void;

  // 行程管理
  selectTrip: (tripId: string) => void;
  createTrip: (name: string) => string;
  renameTrip: (tripId: string, name: string) => void;
  setTripStartDate: (startDate: string | undefined) => void;
  deleteTrip: (tripId: string) => void;
  /** 追加内置示例行程（不覆盖用户已有行程；同 ID 的旧示例会被刷新） */
  loadSampleTrips: () => void;

  // 日程（Day 1..N）管理
  addDay: (subtitle?: string) => void;
  updateDaySubtitle: (dayId: string, subtitle: string) => void;
  deleteDay: (dayId: string) => void;

  // 景点管理
  addPoi: (input: AddPoiInput) => string;
  updatePoiNote: (poiId: string, note: string) => void;
  updatePoiTime: (poiId: string, visitTime?: string, endTime?: string) => void;
  deletePoi: (poiId: string) => void;

  // 跨容器拖拽与同容器排序
  movePoiToContainer: (
    poiId: string,
    fromContainerId: string,
    toContainerId: string,
    toIndex: number,
  ) => void;
  reorderInContainer: (containerId: string, oldIndex: number, newIndex: number) => void;

  // 一键防绕路优化原子应用（支持保留原 transits 缓存）
  applyOptimizedSchedule: (
    nextUnassignedPoiIds: string[],
    nextDays: TripPlan['days'],
  ) => void;

  // 换乘耗时记录管理
  upsertTransit: (
    fromPoiId: string,
    toPoiId: string,
    payload: { mode: TransitMode; durationText: string; summaryText?: string },
  ) => void;
  clearTransit: (fromPoiId: string, toPoiId: string) => void;

  // JSON 导入与导出
  exportActiveTripJson: () => string | null;
  importTripJson: (rawJson: string) => { ok: boolean; error?: string; tripName?: string };
}

function genId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

function getContainerList(trip: TripPlan, containerId: string): string[] | null {
  if (containerId === UNASSIGNED_CONTAINER_ID) {
    return trip.unassignedPoiIds;
  }
  const day = trip.days.find((d) => d.id === containerId);
  return day ? day.poiIds : null;
}

function setContainerList(trip: TripPlan, containerId: string, nextIds: string[]): TripPlan {
  if (containerId === UNASSIGNED_CONTAINER_ID) {
    return {
      ...trip,
      updatedAt: Date.now(),
      unassignedPoiIds: nextIds,
    };
  }
  return {
    ...trip,
    updatedAt: Date.now(),
    days: trip.days.map((d) => (d.id === containerId ? { ...d, poiIds: nextIds } : d)),
  };
}

/** 首次安装时的空白初始行程（正式发布版不再默认塞入演示数据） */
function createStarterTrip(): TripPlan {
  const now = Date.now();
  return {
    id: genId('trip'),
    name: '我的第一个行程',
    createdAt: now,
    updatedAt: now,
    pois: {},
    unassignedPoiIds: [],
    days: [
      { id: genId('day'), subtitle: '第一天行程', poiIds: [] },
      { id: genId('day'), subtitle: '第二天行程', poiIds: [] },
    ],
    transits: {},
  };
}

const initialTrip = createStarterTrip();

export const useTripStore = create<TripStoreState>()(
  persist(
    (set, get) => ({
      trips: [initialTrip],
      activeTripId: initialTrip.id,
      isDrawerOpen: true,
      isDrawerExpanded: false,

      setDrawerOpen: (open) => set({ isDrawerOpen: open }),
      toggleDrawer: () => set((s) => ({ isDrawerOpen: !s.isDrawerOpen })),
      setDrawerExpanded: (expanded) => set({ isDrawerExpanded: expanded }),
      toggleDrawerExpanded: () =>
        set((s) => ({ isDrawerExpanded: !s.isDrawerExpanded })),

      selectTrip: (tripId) => {
        if (get().trips.some((t) => t.id === tripId)) {
          set({ activeTripId: tripId });
        }
      },

      createTrip: (name) => {
        const trimmed = name.trim() || '未命名行程';
        const now = Date.now();
        const newTrip: TripPlan = {
          id: genId('trip'),
          name: trimmed,
          createdAt: now,
          updatedAt: now,
          pois: {},
          unassignedPoiIds: [],
          days: [
            { id: genId('day'), subtitle: '第一天行程', poiIds: [] },
            { id: genId('day'), subtitle: '第二天行程', poiIds: [] },
          ],
          transits: {},
        };
        set((s) => ({
          trips: [newTrip, ...s.trips],
          activeTripId: newTrip.id,
        }));
        return newTrip.id;
      },

      renameTrip: (tripId, name) => {
        const trimmed = name.trim();
        if (!trimmed) return;
        set((s) => ({
          trips: s.trips.map((t) =>
            t.id === tripId ? { ...t, name: trimmed, updatedAt: Date.now() } : t,
          ),
        }));
      },

      setTripStartDate: (startDate) => {
        const normalized = startDate?.trim() || undefined;
        set((s) => ({
          trips: s.trips.map((t) =>
            t.id === s.activeTripId
              ? { ...t, startDate: normalized, updatedAt: Date.now() }
              : t,
          ),
        }));
      },

      deleteTrip: (tripId) => {
        set((s) => {
          const remaining = s.trips.filter((t) => t.id !== tripId);
          if (remaining.length === 0) {
            const fallback: TripPlan = {
              id: genId('trip'),
              name: '我的新行程',
              createdAt: Date.now(),
              updatedAt: Date.now(),
              pois: {},
              unassignedPoiIds: [],
              days: [{ id: genId('day'), poiIds: [] }],
              transits: {},
            };
            return { trips: [fallback], activeTripId: fallback.id };
          }
          const nextActive =
            s.activeTripId === tripId ? remaining[0].id : s.activeTripId;
          return { trips: remaining, activeTripId: nextActive };
        });
      },

      loadSampleTrips: () => {
        const samples = createMockTrips();
        const sampleIds = new Set(samples.map((t) => t.id));
        set((s) => ({
          trips: [...samples, ...s.trips.filter((t) => !sampleIds.has(t.id))],
          activeTripId: samples[0].id,
        }));
      },

      addDay: (subtitle) => {
        set((s) => ({
          trips: s.trips.map((t) => {
            if (t.id !== s.activeTripId) return t;
            return {
              ...t,
              updatedAt: Date.now(),
              days: [
                ...t.days,
                {
                  id: genId('day'),
                  subtitle: subtitle?.trim() || undefined,
                  poiIds: [],
                },
              ],
            };
          }),
        }));
      },

      updateDaySubtitle: (dayId, subtitle) => {
        set((s) => ({
          trips: s.trips.map((t) => {
            if (t.id !== s.activeTripId) return t;
            return {
              ...t,
              updatedAt: Date.now(),
              days: t.days.map((d) =>
                d.id === dayId ? { ...d, subtitle: subtitle.trim() || undefined } : d,
              ),
            };
          }),
        }));
      },

      deleteDay: (dayId) => {
        set((s) => ({
          trips: s.trips.map((t) => {
            if (t.id !== s.activeTripId) return t;
            const targetDay = t.days.find((d) => d.id === dayId);
            if (!targetDay) return t;
            // 删除天数时自动将该天景点回收至待选池，防止误丢数据
            const recycledIds = targetDay.poiIds.filter(
              (id) => !t.unassignedPoiIds.includes(id),
            );
            return {
              ...t,
              updatedAt: Date.now(),
              unassignedPoiIds: [...t.unassignedPoiIds, ...recycledIds],
              days: t.days.filter((d) => d.id !== dayId),
            };
          }),
        }));
      },

      addPoi: (input) => {
        const id = genId('poi');
        const newPoi: PoiItem = {
          id,
          name: input.name.trim(),
          address: input.address?.trim() || undefined,
          lat: input.lat,
          lng: input.lng,
          coordSystem: input.coordSystem ?? 'WGS84',
          platform: input.platform ?? 'manual',
          sourceUrl: input.sourceUrl,
          category: input.category ?? 'sight',
          note: input.note?.trim() ?? '',
        };

        const containerId = input.targetContainerId || UNASSIGNED_CONTAINER_ID;

        set((s) => ({
          trips: s.trips.map((t) => {
            if (t.id !== s.activeTripId) return t;
            const nextPois = { ...t.pois, [id]: newPoi };
            const currentList = getContainerList(t, containerId);
            const resolvedContainer = currentList ? containerId : UNASSIGNED_CONTAINER_ID;
            const targetList = getContainerList(t, resolvedContainer) ?? t.unassignedPoiIds;
            return setContainerList(
              { ...t, pois: nextPois },
              resolvedContainer,
              [...targetList, id],
            );
          }),
        }));

        return id;
      },

      updatePoiNote: (poiId, note) => {
        set((s) => ({
          trips: s.trips.map((t) => {
            if (t.id !== s.activeTripId || !t.pois[poiId]) return t;
            return {
              ...t,
              updatedAt: Date.now(),
              pois: {
                ...t.pois,
                [poiId]: { ...t.pois[poiId], note },
              },
            };
          }),
        }));
      },

      updatePoiTime: (poiId, visitTime, endTime) => {
        set((s) => ({
          trips: s.trips.map((t) => {
            if (t.id !== s.activeTripId || !t.pois[poiId]) return t;
            return {
              ...t,
              updatedAt: Date.now(),
              pois: {
                ...t.pois,
                [poiId]: {
                  ...t.pois[poiId],
                  visitTime: visitTime?.trim() || undefined,
                  endTime: visitTime?.trim() ? endTime?.trim() || undefined : undefined,
                },
              },
            };
          }),
        }));
      },

      deletePoi: (poiId) => {
        set((s) => ({
          trips: s.trips.map((t) => {
            if (t.id !== s.activeTripId) return t;
            const nextPois = { ...t.pois };
            delete nextPois[poiId];

            const nextTransits: typeof t.transits = {};
            for (const [k, v] of Object.entries(t.transits)) {
              if (v.fromPoiId !== poiId && v.toPoiId !== poiId) {
                nextTransits[k] = v;
              }
            }

            return {
              ...t,
              updatedAt: Date.now(),
              pois: nextPois,
              unassignedPoiIds: t.unassignedPoiIds.filter((id) => id !== poiId),
              days: t.days.map((d) => ({
                ...d,
                poiIds: d.poiIds.filter((id) => id !== poiId),
              })),
              transits: nextTransits,
            };
          }),
        }));
      },

      movePoiToContainer: (poiId, fromContainerId, toContainerId, toIndex) => {
        if (fromContainerId === toContainerId) return;
        set((s) => ({
          trips: s.trips.map((t) => {
            if (t.id !== s.activeTripId) return t;
            const fromList = getContainerList(t, fromContainerId);
            const toList = getContainerList(t, toContainerId);
            if (!fromList || !toList) return t;

            const filteredFrom = fromList.filter((id) => id !== poiId);
            const filteredTo = toList.filter((id) => id !== poiId);
            const clampedIndex = Math.max(0, Math.min(toIndex, filteredTo.length));
            const nextTo = [
              ...filteredTo.slice(0, clampedIndex),
              poiId,
              ...filteredTo.slice(clampedIndex),
            ];

            const stepOne = setContainerList(t, fromContainerId, filteredFrom);
            return setContainerList(stepOne, toContainerId, nextTo);
          }),
        }));
      },

      reorderInContainer: (containerId, oldIndex, newIndex) => {
        if (oldIndex === newIndex) return;
        set((s) => ({
          trips: s.trips.map((t) => {
            if (t.id !== s.activeTripId) return t;
            const list = getContainerList(t, containerId);
            if (!list || oldIndex < 0 || newIndex < 0) return t;
            if (oldIndex >= list.length || newIndex >= list.length) return t;
            return setContainerList(t, containerId, arrayMove(list, oldIndex, newIndex));
          }),
        }));
      },

      applyOptimizedSchedule: (nextUnassignedPoiIds, nextDays) => {
        set((s) => ({
          trips: s.trips.map((t) => {
            if (t.id !== s.activeTripId) return t;
            return {
              ...t,
              updatedAt: Date.now(),
              unassignedPoiIds: nextUnassignedPoiIds,
              days: nextDays,
            };
          }),
        }));
      },

      upsertTransit: (fromPoiId, toPoiId, payload) => {
        const key = makeTransitKey(fromPoiId, toPoiId);
        set((s) => ({
          trips: s.trips.map((t) => {
            if (t.id !== s.activeTripId) return t;
            return {
              ...t,
              updatedAt: Date.now(),
              transits: {
                ...t.transits,
                [key]: {
                  fromPoiId,
                  toPoiId,
                  mode: payload.mode,
                  durationText: payload.durationText.trim(),
                  summaryText: payload.summaryText?.trim() || undefined,
                  updatedAt: Date.now(),
                },
              },
            };
          }),
        }));
      },

      clearTransit: (fromPoiId, toPoiId) => {
        const key = makeTransitKey(fromPoiId, toPoiId);
        set((s) => ({
          trips: s.trips.map((t) => {
            if (t.id !== s.activeTripId || !t.transits[key]) return t;
            const nextTransits = { ...t.transits };
            delete nextTransits[key];
            return {
              ...t,
              updatedAt: Date.now(),
              transits: nextTransits,
            };
          }),
        }));
      },

      exportActiveTripJson: () => {
        const state = get();
        const activeTrip = state.trips.find((t) => t.id === state.activeTripId);
        if (!activeTrip) return null;
        const payload: TripExportPayload = {
          schemaVersion: 1,
          exportedAt: new Date().toISOString(),
          trip: activeTrip,
        };
        return JSON.stringify(payload, null, 2);
      },

      importTripJson: (rawJson) => {
        try {
          const parsed = JSON.parse(rawJson) as Partial<TripExportPayload> & Partial<TripPlan>;
          const candidate: Partial<TripPlan> | undefined =
            parsed && typeof parsed === 'object' && 'trip' in parsed && parsed.trip
              ? parsed.trip
              : (parsed as Partial<TripPlan>);

          if (
            !candidate ||
            typeof candidate.name !== 'string' ||
            typeof candidate.pois !== 'object' ||
            candidate.pois === null ||
            !Array.isArray(candidate.days) ||
            !Array.isArray(candidate.unassignedPoiIds)
          ) {
            return { ok: false, error: 'JSON 结构不合法：缺少 name、pois 或 days 字段' };
          }

          const now = Date.now();
          const existingIds = new Set(get().trips.map((t) => t.id));
          const resolvedId =
            candidate.id && !existingIds.has(candidate.id)
              ? candidate.id
              : genId('trip');

          const importedTrip: TripPlan = {
            id: resolvedId,
            name: existingIds.has(candidate.id ?? '')
              ? `${candidate.name}（导入副本）`
              : candidate.name,
            startDate:
              typeof candidate.startDate === 'string' &&
              /^\d{4}-\d{2}-\d{2}$/.test(candidate.startDate)
                ? candidate.startDate
                : undefined,
            createdAt: typeof candidate.createdAt === 'number' ? candidate.createdAt : now,
            updatedAt: now,
            pois: candidate.pois,
            unassignedPoiIds: candidate.unassignedPoiIds,
            days: candidate.days,
            transits:
              candidate.transits && typeof candidate.transits === 'object'
                ? candidate.transits
                : {},
          };

          set((s) => ({
            trips: [importedTrip, ...s.trips],
            activeTripId: importedTrip.id,
          }));

          return { ok: true, tripName: importedTrip.name };
        } catch (err) {
          return {
            ok: false,
            error: err instanceof Error ? `JSON 解析失败：${err.message}` : 'JSON 解析失败',
          };
        }
      },
    }),
    {
      name: 'tripmap-copilot-storage-v1',
      storage: createJSONStorage(() => chromeLocalStateStorage),
    },
  ),
);

/** 便捷 Selector：获取当前选中的行程对象 */
export function useActiveTrip(): TripPlan | undefined {
  return useTripStore((s) => s.trips.find((t) => t.id === s.activeTripId) ?? s.trips[0]);
}
