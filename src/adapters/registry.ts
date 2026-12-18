import { amapAdapter } from './amap';
import type { MapSiteAdapter } from './base';
import { baiduMapAdapter } from './baiduMap';
import { googleMapsAdapter } from './googleMaps';

export const ALL_MAP_ADAPTERS: readonly MapSiteAdapter[] = [
  googleMapsAdapter,
  amapAdapter,
  baiduMapAdapter,
];

/** 根据给定 URL 查找匹配的地图站点适配器 */
export function resolveAdapterByUrl(rawUrl: string): MapSiteAdapter | null {
  try {
    const parsed = new URL(rawUrl);
    return ALL_MAP_ADAPTERS.find((adapter) => adapter.matches(parsed)) ?? null;
  } catch {
    return null;
  }
}

/** 获取当前浏览器标签页命中的适配器（兜底返回 Google Maps 适配器以保证路线链接始终可用） */
export function getActiveAdapter(): MapSiteAdapter {
  return resolveAdapterByUrl(window.location.href) ?? googleMapsAdapter;
}

export { amapAdapter, baiduMapAdapter, googleMapsAdapter };
export * from './base';
