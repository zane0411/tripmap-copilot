import type { PoiItem } from '../types/trip';
import { convertCoord } from '../utils/coordTransform';
import type {
  ExtractedPoi,
  ExtractedTransit,
  MapSiteAdapter,
  TravelMode,
} from './base';

/**
 * 百度地图 DOM 选择器配置常量（占位）
 * 硬性约束：严禁盲猜国内地图混淆类名，待提供真实页面 HTML 片段后再填入
 */
export const BAIDU_SELECTORS = {
  /** 景点详情卡片主标题选择器（待提供真实 DOM 后补全） */
  poiTitle: '',
  /** 景点详情卡片地址文本选择器（待提供真实 DOM 后补全） */
  poiAddress: '',
  /** 路线规划面板首条方案耗时选择器（待提供真实 DOM 后补全） */
  transitDuration: '',
  /** 路线规划面板首条方案换乘线路摘要选择器（待提供真实 DOM 后补全） */
  transitSummary: '',
} as const;

function mapBaiduMode(mode: TravelMode): string {
  switch (mode) {
    case 'walk':
      return 'walking';
    case 'drive':
      return 'driving';
    default:
      return 'transit';
  }
}

function formatBaiduEndpoint(poi: PoiItem): string {
  if (typeof poi.lat === 'number' && typeof poi.lng === 'number') {
    const bd = convertCoord(poi.lat, poi.lng, poi.coordSystem, 'BD09');
    return `latlng:${bd.lat.toFixed(6)},${bd.lng.toFixed(6)}|name:${poi.name}`;
  }
  return poi.name;
}

export const baiduMapAdapter: MapSiteAdapter = {
  platform: 'baidu',
  coordSystem: 'BD09',
  displayName: '百度地图',

  matches(url: URL): boolean {
    return url.hostname.toLowerCase() === 'map.baidu.com';
  },

  extractCurrentPoi(): ExtractedPoi | null {
    // 尚未配置真实 DOM 选择器前直接返回 null，交由面板手动输入框兜底
    if (!BAIDU_SELECTORS.poiTitle) {
      return null;
    }
    return null;
  },

  buildTransitUrl(from: PoiItem, to: PoiItem, mode: TravelMode = 'transit'): string {
    // 百度地图官方公开免密钥网页跳转 URI 协议（设置 output=html 直接重定向至百度地图网页端，零 API Key）
    const params = new URLSearchParams({
      origin: formatBaiduEndpoint(from),
      destination: formatBaiduEndpoint(to),
      mode: mapBaiduMode(mode),
      region: '全国',
      coord_type: 'bd09ll',
      output: 'html',
      src: 'webapp.tripmap.copilot',
    });
    return `https://api.map.baidu.com/direction?${params.toString()}`;
  },

  extractTransitSummary(): ExtractedTransit | null {
    if (!BAIDU_SELECTORS.transitDuration) {
      return null;
    }
    return null;
  },

  focusPoi(poi: PoiItem, openInNewTab = true): void {
    let targetUrl = poi.sourceUrl;

    if (!targetUrl || poi.platform !== 'baidu') {
      if (typeof poi.lat === 'number' && typeof poi.lng === 'number') {
        const bd = convertCoord(poi.lat, poi.lng, poi.coordSystem, 'BD09');
        const params = new URLSearchParams({
          location: `${bd.lat.toFixed(6)},${bd.lng.toFixed(6)}`,
          title: poi.name,
          content: poi.address || poi.name,
          coord_type: 'bd09ll',
          output: 'html',
          src: 'webapp.tripmap.copilot',
        });
        targetUrl = `https://api.map.baidu.com/marker?${params.toString()}`;
      } else {
        targetUrl = `https://map.baidu.com/?newmap=1&s=con%26wd%3D${encodeURIComponent(poi.name)}`;
      }
    }

    if (openInNewTab) {
      window.open(targetUrl, '_blank', 'noopener,noreferrer');
    } else {
      window.location.assign(targetUrl);
    }
  },
};
