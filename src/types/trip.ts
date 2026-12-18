/** 坐标系枚举：WGS84(Google海外/GPS)、GCJ02(高德/国内火星坐标)、BD09(百度坐标) */
export type CoordSystem = 'WGS84' | 'GCJ02' | 'BD09';

/** 地点来源平台 */
export type MapPlatform = 'google' | 'amap' | 'baidu' | 'manual';

/** 景点分类 */
export type PoiCategory = 'sight' | 'food' | 'hotel' | 'transport' | 'shopping' | 'other';

/** 出行交通方式 */
export type TransitMode = 'transit' | 'walk' | 'drive';

/** 单个景点/地点卡片模型 */
export interface PoiItem {
  id: string;
  name: string;
  address?: string;
  lat?: number;
  lng?: number;
  coordSystem: CoordSystem;
  platform: MapPlatform;
  /** 来源地图链接（手动添加的地点可为空） */
  sourceUrl?: string;
  category: PoiCategory;
  note: string;
  /** 24 小时制开始时间（HH:MM，如 "09:30"） */
  visitTime?: string;
  /** 可选 24 小时制结束时间（HH:MM，如 "11:00"） */
  endTime?: string;
}

/** 相邻两景点之间的换乘与耗时记录 */
export interface TransitSegment {
  fromPoiId: string;
  toPoiId: string;
  mode: TransitMode;
  durationText: string;
  summaryText?: string;
  updatedAt: number;
}

/** 单日行程容器 */
export interface TripDay {
  id: string;
  /** 可选当日主题备注，如 "浅草・晴空塔线" */
  subtitle?: string;
  poiIds: string[];
}

/** 一套完整的多日旅游行程计划 */
export interface TripPlan {
  id: string;
  name: string;
  /** 行程出发日期（YYYY-MM-DD），设置后 Day 1..N 自动顺延推算具体年月日 */
  startDate?: string;
  createdAt: number;
  updatedAt: number;
  /** 景点实体字典（按 poiId 索引） */
  pois: Record<string, PoiItem>;
  /** 待选池景点 ID 列表 */
  unassignedPoiIds: string[];
  /** Day 1 .. Day N 有序数组 */
  days: TripPlanDayList;
  /** 换乘耗时缓存字典，Key 为 `${fromPoiId}->${toPoiId}` */
  transits: Record<string, TransitSegment>;
}

export type TripPlanDayList = TripDay[];

/** JSON 导入/导出文件结构 */
export interface TripExportPayload {
  schemaVersion: 1;
  exportedAt: string;
  trip: TripPlan;
}

/** 生成相邻景点换乘字典的唯一 Key */
export function makeTransitKey(fromPoiId: string, toPoiId: string): string {
  return `${fromPoiId}->${toPoiId}`;
}

const WEEKDAYS_ZH = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'] as const;

/**
 * 根据出发日期 (YYYY-MM-DD) 与第 N 天索引 (0-based) 计算本地精确年月日与星期
 */
export function getDayDateInfo(
  startDate: string | undefined,
  dayIndex: number,
): { dateStr: string; weekday: string; fullLabel: string } | null {
  if (!startDate || !/^\d{4}-\d{2}-\d{2}$/.test(startDate)) {
    return null;
  }
  const [y, m, d] = startDate.split('-').map(Number);
  const dt = new Date(y, m - 1, d + dayIndex);
  if (Number.isNaN(dt.getTime())) return null;

  const yy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const dd = String(dt.getDate()).padStart(2, '0');
  const dateStr = `${yy}-${mm}-${dd}`;
  const weekday = WEEKDAYS_ZH[dt.getDay()];
  return {
    dateStr,
    weekday,
    fullLabel: `${dateStr} ${weekday}`,
  };
}

/** 格式化景点的 24 小时制时间显示 */
export function formatPoiTimeRange(poi: Pick<PoiItem, 'visitTime' | 'endTime'>): string | null {
  if (!poi.visitTime) return null;
  if (poi.endTime) {
    return `${poi.visitTime}–${poi.endTime}`;
  }
  return poi.visitTime;
}
