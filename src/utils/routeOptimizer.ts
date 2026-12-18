import type { PoiItem, TripDay, TripPlan } from '../types/trip';
import { convertCoord, type LatLng } from './coordTransform';

const EARTH_RADIUS_KM = 6371.0088;

export interface WgsPoi {
  id: string;
  poi: PoiItem;
  coord: LatLng;
}

export interface BacktrackWarning {
  dayIndex: number;
  dayId: string;
  pivotPoiId: string;
  pivotName: string;
  fromName: string;
  toName: string;
  angleDeg: number;
}

export interface OptimizationPreview {
  mode: 'within-days' | 'recluster-all';
  beforeDistanceKm: number;
  afterDistanceKm: number;
  savedKm: number;
  savedPercent: number;
  nextUnassignedPoiIds: string[];
  nextDays: TripDay[];
  clusteredPoiCount: number;
  unlocatedCount: number;
}

/** 将景点坐标归一化为 WGS-84（无坐标返回 null） */
export function getPoiWgsCoord(poi: PoiItem): LatLng | null {
  if (typeof poi.lat !== 'number' || typeof poi.lng !== 'number') {
    return null;
  }
  return convertCoord(poi.lat, poi.lng, poi.coordSystem, 'WGS84');
}

/** Haversine 球面距离（单位：公里） */
export function haversineKm(a: LatLng, b: LatLng): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);

  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h = sinLat * sinLat + Math.cos(lat1) * Math.cos(lat2) * sinLng * sinLng;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** 计算给定景点 ID 列表的顺次直线总里程（公里） */
export function calcSequenceDistanceKm(
  poiIds: string[],
  pois: Record<string, PoiItem>,
): number {
  let total = 0;
  let prevCoord: LatLng | null = null;
  for (const id of poiIds) {
    const poi = pois[id];
    if (!poi) continue;
    const coord = getPoiWgsCoord(poi);
    if (!coord) continue;
    if (prevCoord) {
      total += haversineKm(prevCoord, coord);
    }
    prevCoord = coord;
  }
  return total;
}

/** 计算整套行程（所有 Day）的顺次直线总里程 */
export function calcTripTotalDistanceKm(
  days: TripDay[],
  pois: Record<string, PoiItem>,
): number {
  return days.reduce((sum, d) => sum + calcSequenceDistanceKm(d.poiIds, pois), 0);
}

/**
 * 诊断各天行程中的明显折返回头路（A -> B -> C 夹角 < 55° 且单段均 > 0.35km）
 */
export function detectBacktracks(trip: TripPlan): BacktrackWarning[] {
  const warnings: BacktrackWarning[] = [];

  trip.days.forEach((day, dayIndex) => {
    const located: WgsPoi[] = [];
    for (const id of day.poiIds) {
      const poi = trip.pois[id];
      if (!poi) continue;
      const coord = getPoiWgsCoord(poi);
      if (coord) {
        located.push({ id, poi, coord });
      }
    }

    for (let i = 1; i < located.length - 1; i++) {
      const a = located[i - 1];
      const b = located[i];
      const c = located[i + 1];

      const distAB = haversineKm(a.coord, b.coord);
      const distBC = haversineKm(b.coord, c.coord);
      if (distAB < 0.35 || distBC < 0.35) continue;

      const cosLat = Math.cos((b.coord.lat * Math.PI) / 180);
      const v1x = (a.coord.lng - b.coord.lng) * cosLat;
      const v1y = a.coord.lat - b.coord.lat;
      const v2x = (c.coord.lng - b.coord.lng) * cosLat;
      const v2y = c.coord.lat - b.coord.lat;

      const mag1 = Math.hypot(v1x, v1y);
      const mag2 = Math.hypot(v2x, v2y);
      if (mag1 === 0 || mag2 === 0) continue;

      const cosAngle = Math.max(-1, Math.min(1, (v1x * v2x + v1y * v2y) / (mag1 * mag2)));
      const angleDeg = (Math.acos(cosAngle) * 180) / Math.PI;

      if (angleDeg < 55) {
        warnings.push({
          dayIndex,
          dayId: day.id,
          pivotPoiId: b.id,
          pivotName: b.poi.name,
          fromName: a.poi.name,
          toName: c.poi.name,
          angleDeg: Math.round(angleDeg),
        });
      }
    }
  });

  return warnings;
}

/** 对开放路径执行 2-Opt 局部逆转优化（消除路径交叉与折返） */
function runOpenTwoOpt(items: WgsPoi[]): WgsPoi[] {
  if (items.length <= 2) return items;
  const route = [...items];
  const n = route.length;

  let improved = true;
  let iterations = 0;
  while (improved && iterations < 50) {
    improved = false;
    iterations += 1;

    for (let i = 0; i < n - 2; i++) {
      for (let j = i + 2; j < n; j++) {
        const before =
          haversineKm(route[i].coord, route[i + 1].coord) +
          (j + 1 < n ? haversineKm(route[j].coord, route[j + 1].coord) : 0);
        const after =
          haversineKm(route[i].coord, route[j].coord) +
          (j + 1 < n ? haversineKm(route[i + 1].coord, route[j + 1].coord) : 0);

        if (after + 1e-6 < before) {
          // 反转 [i + 1 .. j]
          let left = i + 1;
          let right = j;
          while (left < right) {
            const tmp = route[left];
            route[left] = route[right];
            route[right] = tmp;
            left += 1;
            right -= 1;
          }
          improved = true;
        }
      }
    }
  }
  return route;
}

/** 最近邻启发式构造 + 2-Opt 精修 */
function buildNearestNeighborRoute(items: WgsPoi[], startIndex: number): WgsPoi[] {
  const remaining = [...items];
  const ordered: WgsPoi[] = [remaining.splice(startIndex, 1)[0]];

  while (remaining.length > 0) {
    const last = ordered[ordered.length - 1];
    let bestIdx = 0;
    let bestDist = Infinity;
    for (let i = 0; i < remaining.length; i++) {
      const d = haversineKm(last.coord, remaining[i].coord);
      if (d < bestDist) {
        bestDist = d;
        bestIdx = i;
      }
    }
    ordered.push(remaining.splice(bestIdx, 1)[0]);
  }
  return runOpenTwoOpt(ordered);
}

function totalRouteDist(items: WgsPoi[]): number {
  let d = 0;
  for (let i = 0; i < items.length - 1; i++) {
    d += haversineKm(items[i].coord, items[i + 1].coord);
  }
  return d;
}

/**
 * 单日防绕路排序：
 * 点数 <= 10 时尝试所有起点取最短开放路径（近似全局最优），否则以首站为起点跑 NN + 2-Opt
 */
export function optimizeDayPoiOrder(
  poiIds: string[],
  pois: Record<string, PoiItem>,
): string[] {
  const located: WgsPoi[] = [];
  const unlocatedIds: string[] = [];

  for (const id of poiIds) {
    const poi = pois[id];
    if (!poi) continue;
    const coord = getPoiWgsCoord(poi);
    if (coord) {
      located.push({ id, poi, coord });
    } else {
      unlocatedIds.push(id);
    }
  }

  if (located.length <= 2) {
    return [...located.map((x) => x.id), ...unlocatedIds];
  }

  let bestRoute = buildNearestNeighborRoute(located, 0);
  let bestDist = totalRouteDist(bestRoute);

  if (located.length <= 10) {
    for (let s = 1; s < located.length; s++) {
      const candidate = buildNearestNeighborRoute(located, s);
      const dist = totalRouteDist(candidate);
      if (dist + 1e-6 < bestDist) {
        bestDist = dist;
        bestRoute = candidate;
      }
    }
  }

  return [...bestRoute.map((x) => x.id), ...unlocatedIds];
}

/** 模式 A：保持每天包含的景点不变，仅优化各天内部防绕路顺路顺序 */
export function previewWithinDaysOptimization(trip: TripPlan): OptimizationPreview {
  const beforeDistanceKm = calcTripTotalDistanceKm(trip.days, trip.pois);
  const nextDays: TripDay[] = trip.days.map((day) => ({
    ...day,
    poiIds: optimizeDayPoiOrder(day.poiIds, trip.pois),
  }));
  const afterDistanceKm = calcTripTotalDistanceKm(nextDays, trip.pois);
  const savedKm = Math.max(0, beforeDistanceKm - afterDistanceKm);
  const savedPercent =
    beforeDistanceKm > 0.01 ? Math.round((savedKm / beforeDistanceKm) * 100) : 0;

  let clusteredPoiCount = 0;
  let unlocatedCount = 0;
  for (const day of trip.days) {
    for (const id of day.poiIds) {
      const poi = trip.pois[id];
      if (!poi) continue;
      if (getPoiWgsCoord(poi)) clusteredPoiCount += 1;
      else unlocatedCount += 1;
    }
  }

  return {
    mode: 'within-days',
    beforeDistanceKm,
    afterDistanceKm,
    savedKm,
    savedPercent,
    nextUnassignedPoiIds: [...trip.unassignedPoiIds],
    nextDays,
    clusteredPoiCount,
    unlocatedCount,
  };
}

/**
 * 模式 B：全行程智能分天空间聚类（确定性 Farthest-First 初始化 + 容量均衡 K-Means + 天内 2-Opt）
 */
export function previewReclusterOptimization(
  trip: TripPlan,
  includeUnassigned = true,
): OptimizationPreview {
  const beforeDistanceKm = calcTripTotalDistanceKm(trip.days, trip.pois);
  const targetDayCount = Math.max(1, trip.days.length);

  const poolIds = new Set<string>();
  trip.days.forEach((d) => d.poiIds.forEach((id) => poolIds.add(id)));
  if (includeUnassigned) {
    trip.unassignedPoiIds.forEach((id) => poolIds.add(id));
  }

  const located: WgsPoi[] = [];
  const unlocatedIds: string[] = [];

  for (const id of poolIds) {
    const poi = trip.pois[id];
    if (!poi) continue;
    const coord = getPoiWgsCoord(poi);
    if (coord) {
      located.push({ id, poi, coord });
    } else {
      unlocatedIds.push(id);
    }
  }

  const remainingUnassigned = includeUnassigned
    ? unlocatedIds
    : [...new Set([...trip.unassignedPoiIds, ...unlocatedIds])];

  if (located.length === 0) {
    return {
      mode: 'recluster-all',
      beforeDistanceKm,
      afterDistanceKm: beforeDistanceKm,
      savedKm: 0,
      savedPercent: 0,
      nextUnassignedPoiIds: remainingUnassigned,
      nextDays: trip.days.map((d) => ({ ...d, poiIds: [] })),
      clusteredPoiCount: 0,
      unlocatedCount: unlocatedIds.length,
    };
  }

  const k = Math.min(targetDayCount, located.length);

  // 1. 确定性 Farthest-First 选择初始聚类中心（稳定可复现、避免空簇）
  const meanLat = located.reduce((s, p) => s + p.coord.lat, 0) / located.length;
  const meanLng = located.reduce((s, p) => s + p.coord.lng, 0) / located.length;

  let firstCenterIdx = 0;
  let maxDistFromMean = -1;
  located.forEach((p, idx) => {
    const d = haversineKm(p.coord, { lat: meanLat, lng: meanLng });
    if (d > maxDistFromMean) {
      maxDistFromMean = d;
      firstCenterIdx = idx;
    }
  });

  const centroids: LatLng[] = [{ ...located[firstCenterIdx].coord }];
  const chosenIndices = new Set<number>([firstCenterIdx]);

  while (centroids.length < k) {
    let bestIdx = -1;
    let farthestMinDist = -1;
    for (let i = 0; i < located.length; i++) {
      if (chosenIndices.has(i)) continue;
      let minDistToExisting = Infinity;
      for (const c of centroids) {
        const d = haversineKm(located[i].coord, c);
        if (d < minDistToExisting) minDistToExisting = d;
      }
      if (minDistToExisting > farthestMinDist) {
        farthestMinDist = minDistToExisting;
        bestIdx = i;
      }
    }
    if (bestIdx === -1) break;
    chosenIndices.add(bestIdx);
    centroids.push({ ...located[bestIdx].coord });
  }

  // 2. 带容量上限的均衡 K-Means 迭代
  const maxPerDay = Math.max(1, Math.ceil(located.length / k));
  let clusters: WgsPoi[][] = Array.from({ length: k }, () => []);

  for (let iter = 0; iter < 12; iter++) {
    clusters = Array.from({ length: k }, () => []);

    // 为每个点计算到各中心的距离并按最近距离排序，优先分配确定性最强的点
    const scored = located.map((item) => {
      const dists = centroids
        .map((c, idx) => ({ idx, dist: haversineKm(item.coord, c) }))
        .sort((a, b) => a.dist - b.dist);
      return { item, dists };
    });

    scored.sort((a, b) => a.dists[0].dist - b.dists[0].dist);

    for (const entry of scored) {
      let assigned = false;
      for (const cand of entry.dists) {
        if (clusters[cand.idx].length < maxPerDay) {
          clusters[cand.idx].push(entry.item);
          assigned = true;
          break;
        }
      }
      if (!assigned) {
        clusters[entry.dists[0].idx].push(entry.item);
      }
    }

    // 更新质心
    for (let ci = 0; ci < k; ci++) {
      const members = clusters[ci];
      if (members.length === 0) continue;
      centroids[ci] = {
        lat: members.reduce((s, p) => s + p.coord.lat, 0) / members.length,
        lng: members.reduce((s, p) => s + p.coord.lng, 0) / members.length,
      };
    }
  }

  // 3. 过滤空簇并按质心经度从西向东排序，再对每簇执行天内 2-Opt 防绕路排序
  const orderedClusters = clusters
    .filter((c) => c.length > 0)
    .sort((a, b) => {
      const lngA = a.reduce((s, p) => s + p.coord.lng, 0) / a.length;
      const lngB = b.reduce((s, p) => s + p.coord.lng, 0) / b.length;
      return lngA - lngB;
    });

  const nextDays: TripDay[] = trip.days.map((day, idx) => {
    const cluster = orderedClusters[idx] ?? [];
    const sortedIds = optimizeDayPoiOrder(
      cluster.map((c) => c.id),
      trip.pois,
    );
    return {
      ...day,
      poiIds: sortedIds,
    };
  });

  const afterDistanceKm = calcTripTotalDistanceKm(nextDays, trip.pois);
  const savedKm = Math.max(0, beforeDistanceKm - afterDistanceKm);
  const savedPercent =
    beforeDistanceKm > 0.01 ? Math.round((savedKm / beforeDistanceKm) * 100) : 0;

  return {
    mode: 'recluster-all',
    beforeDistanceKm,
    afterDistanceKm,
    savedKm,
    savedPercent,
    nextUnassignedPoiIds: remainingUnassigned,
    nextDays,
    clusteredPoiCount: located.length,
    unlocatedCount: unlocatedIds.length,
  };
}
