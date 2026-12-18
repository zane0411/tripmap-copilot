import type { PoiItem } from '../types/trip';
import { convertCoord } from '../utils/coordTransform';
import type {
  ExtractedPoi,
  ExtractedTransit,
  MapSiteAdapter,
  TravelMode,
} from './base';

const AMAP_HOSTS = new Set(['ditu.amap.com', 'www.amap.com']);

/**
 * 高德地图 DOM 选择器配置常量（可选精确覆盖）
 * 遵守约束：不盲猜混淆类名；默认采用下方语义锚点识别，若提供真实 HTML 片段可在此填入精确选择器
 */
export const AMAP_SELECTORS = {
  poiTitle: '',
  poiAddress: '',
  transitDuration: '',
  transitSummary: '',
} as const;

function mapAmapMode(mode: TravelMode): string {
  switch (mode) {
    case 'walk':
      return 'walk';
    case 'drive':
      return 'car';
    default:
      return 'bus';
  }
}

/** 从左侧面板锚点（「路线」+「分享」/「收藏」按钮）定位高德详情卡片容器 */
function findAmapDetailPanel(): HTMLElement | null {
  if (
    window.location.pathname.startsWith('/dir') ||
    window.location.pathname.startsWith('/ssr/dir')
  ) {
    return null;
  }

  const routeBtns = Array.from(
    document.querySelectorAll<HTMLElement>('button, a, div[role="button"]'),
  ).filter((el) => {
    const t = (el.textContent ?? '').trim();
    const r = el.getBoundingClientRect();
    return t === '路线' && r.left < 500 && r.width > 20 && r.height > 15;
  });

  for (const btn of routeBtns) {
    let cur: HTMLElement | null = btn.parentElement;
    for (let depth = 0; depth < 8 && cur && cur !== document.body; depth++) {
      const rect = cur.getBoundingClientRect();
      const text = cur.innerText ?? '';
      if (
        rect.left < 120 &&
        rect.width >= 260 &&
        rect.width <= 520 &&
        rect.height >= 160 &&
        (text.includes('分享') || text.includes('收藏') || text.includes('发到手机'))
      ) {
        return cur;
      }
      cur = cur.parentElement;
    }
  }
  return null;
}

/** 清理无意义前缀并从详情卡片提取地点标题与地址 */
function extractFromDetailPanel(panel: HTMLElement): {
  name: string;
  address?: string;
} | null {
  const leafTexts: Array<{ text: string; fontSize: number; top: number }> = [];
  const ignored = new Set([
    '路线',
    '周边',
    '收藏',
    '分享',
    '发到手机',
    '概览',
    '评价',
    '简介',
    '提出修改建议',
  ]);

  const walker = document.createTreeWalker(panel, NodeFilter.SHOW_ELEMENT);
  let node = walker.nextNode() as HTMLElement | null;
  while (node) {
    if (node.children.length === 0) {
      const text = (node.textContent ?? '').replace(/\s+/g, ' ').trim();
      const rect = node.getBoundingClientRect();
      if (
        text.length >= 2 &&
        text.length <= 60 &&
        rect.height > 0 &&
        rect.width > 0 &&
        !ignored.has(text) &&
        !/^照片\s*\d+/.test(text) &&
        !/^\d+\.\d+分?$/.test(text)
      ) {
        const fontSize = parseFloat(window.getComputedStyle(node).fontSize || '14');
        leafTexts.push({ text, fontSize, top: rect.top });
      }
    }
    node = walker.nextNode() as HTMLElement | null;
  }

  if (leafTexts.length === 0) return null;

  // 标题：字号最大且位置靠上的文本（如 >= 16px）
  const titleCandidates = leafTexts
    .filter((item) => item.fontSize >= 16 && item.top >= 80)
    .sort((a, b) => b.fontSize - a.fontSize || a.top - b.top);

  const name = titleCandidates[0]?.text;
  if (!name) return null;

  // 地址：位于标题下方、包含省市区路街号等常见地址词的短文本
  const titleTop = titleCandidates[0].top;
  const addrCandidate = leafTexts.find(
    (item) =>
      item.top > titleTop &&
      item.text !== name &&
      item.fontSize <= 15 &&
      item.text.length >= 4 &&
      /(?:省|市|区|县|镇|乡|街|路|道|巷|弄|号|幢|栋|楼|室|村)/.test(item.text) &&
      !/(?:评价|评论|营业|电话|人均)/.test(item.text),
  );

  return {
    name,
    address: addrCandidate?.text,
  };
}

/** 兜底从 URL 或页面标题提取当前浏览地名 */
function extractFallbackNameFromUrlOrTitle(): string | null {
  try {
    const url = new URL(window.location.href);
    const query = url.searchParams.get('query')?.trim();
    if (query && query.length <= 40) {
      return query;
    }
  } catch {}

  const titleMatch = document.title.match(/^(.+?)查询_地址电话营业时间-高德地图$/);
  if (titleMatch?.[1]) {
    return titleMatch[1].trim();
  }
  return null;
}

/** 尝试从 URL 提取经纬度（部分高德详情/分享 URL 含 lng,lat 参数） */
function extractCoordsFromAmapUrl(): { lat: number; lng: number } | null {
  try {
    const url = new URL(window.location.href);
    const pos = url.searchParams.get('position') ?? url.searchParams.get('lnglat');
    if (pos) {
      const [lngStr, latStr] = pos.split(',');
      const lng = Number(lngStr);
      const lat = Number(latStr);
      if (Number.isFinite(lat) && Number.isFinite(lng) && lat !== 0 && lng !== 0) {
        return { lat, lng };
      }
    }
  } catch {}
  return null;
}

export const amapAdapter: MapSiteAdapter = {
  platform: 'amap',
  coordSystem: 'GCJ02',
  displayName: '高德地图',

  matches(url: URL): boolean {
    return AMAP_HOSTS.has(url.hostname.toLowerCase());
  },

  extractCurrentPoi(): ExtractedPoi | null {
    if (
      window.location.pathname.startsWith('/dir') ||
      window.location.pathname.startsWith('/ssr/dir')
    ) {
      return null;
    }

    // 1. 优先使用显式配置的选择器
    if (AMAP_SELECTORS.poiTitle) {
      const titleEl = document.querySelector<HTMLElement>(AMAP_SELECTORS.poiTitle);
      const name = titleEl?.textContent?.trim();
      if (name) {
        const addrEl = AMAP_SELECTORS.poiAddress
          ? document.querySelector<HTMLElement>(AMAP_SELECTORS.poiAddress)
          : null;
        const coords = extractCoordsFromAmapUrl();
        return {
          name,
          address: addrEl?.textContent?.trim() || undefined,
          lat: coords?.lat,
          lng: coords?.lng,
          coordSystem: 'GCJ02',
          platform: 'amap',
          sourceUrl: window.location.href,
        };
      }
    }

    // 2. 基于高德详情页稳定语义按钮锚点（「路线」+「分享/收藏」）读取标题与地址
    const panel = findAmapDetailPanel();
    const extracted = panel ? extractFromDetailPanel(panel) : null;
    const name = extracted?.name ?? extractFallbackNameFromUrlOrTitle();
    if (!name) return null;

    const coords = extractCoordsFromAmapUrl();
    return {
      name,
      address: extracted?.address,
      lat: coords?.lat,
      lng: coords?.lng,
      coordSystem: 'GCJ02',
      platform: 'amap',
      sourceUrl: window.location.href,
    };
  },

  buildTransitUrl(from: PoiItem, to: PoiItem, mode: TravelMode = 'transit'): string {
    const amapMode = mapAmapMode(mode);

    // 若起终点均具备经纬度，使用高德官方免费 Web URI 导航协议（免 Key，一步直达路线结果）
    if (
      typeof from.lat === 'number' &&
      typeof from.lng === 'number' &&
      typeof to.lat === 'number' &&
      typeof to.lng === 'number'
    ) {
      const fromGcj = convertCoord(from.lat, from.lng, from.coordSystem, 'GCJ02');
      const toGcj = convertCoord(to.lat, to.lng, to.coordSystem, 'GCJ02');
      const params = new URLSearchParams({
        from: `${fromGcj.lng.toFixed(6)},${fromGcj.lat.toFixed(6)},${from.name}`,
        to: `${toGcj.lng.toFixed(6)},${toGcj.lat.toFixed(6)},${to.name}`,
        mode: amapMode,
        src: 'tripmap-copilot',
        coordinate: 'gaode',
        callnative: '0',
      });
      return `https://uri.amap.com/navigation?${params.toString()}`;
    }

    // 无精确坐标时直接跳转至高德新版路线规划页（由 amapRouteBridge 自动填入起终点）
    return `https://ditu.amap.com/ssr/dir?type=${encodeURIComponent(amapMode)}`;
  },

  extractTransitSummary(): ExtractedTransit | null {
    const path = window.location.pathname;
    if (!path.startsWith('/dir') && !path.startsWith('/ssr/dir')) {
      return null;
    }

    if (AMAP_SELECTORS.transitDuration) {
      const durEl = document.querySelector<HTMLElement>(AMAP_SELECTORS.transitDuration);
      const durText = durEl?.textContent?.trim();
      if (durText) {
        const sumEl = AMAP_SELECTORS.transitSummary
          ? document.querySelector<HTMLElement>(AMAP_SELECTORS.transitSummary)
          : null;
        return {
          durationText: durText,
          summaryText: sumEl?.textContent?.trim() || undefined,
          mode: 'transit',
        };
      }
    }

    // 语义扫描左侧路线方案区首条耗时（如 "1小时15分钟" / "42分钟"）
    const leftContainers = Array.from(
      document.querySelectorAll<HTMLElement>('div, li'),
    ).filter((el) => {
      const r = el.getBoundingClientRect();
      return r.left < 460 && r.top > 140 && r.height >= 40 && r.height <= 220;
    });

    for (const box of leftContainers) {
      const text = (box.innerText ?? '').replace(/\s+/g, ' ').trim();
      const match = text.match(
        /(?:\d+\s*小时(?:\s*\d+\s*分钟?)?|\d+\s*分钟)/,
      );
      if (match) {
        return {
          durationText: match[0].trim(),
          mode: 'transit',
        };
      }
    }
    return null;
  },

  focusPoi(poi: PoiItem, openInNewTab = true): void {
    let targetUrl = poi.sourceUrl;

    if (!targetUrl || poi.platform !== 'amap') {
      if (typeof poi.lat === 'number' && typeof poi.lng === 'number') {
        const gcj = convertCoord(poi.lat, poi.lng, poi.coordSystem, 'GCJ02');
        const params = new URLSearchParams({
          position: `${gcj.lng.toFixed(6)},${gcj.lat.toFixed(6)}`,
          name: poi.name,
          src: 'tripmap-copilot',
          coordinate: 'gaode',
          callnative: '0',
        });
        targetUrl = `https://uri.amap.com/marker?${params.toString()}`;
      } else {
        targetUrl = `https://ditu.amap.com/search?query=${encodeURIComponent(poi.name)}`;
      }
    }

    if (openInNewTab) {
      window.open(targetUrl, '_blank', 'noopener,noreferrer');
    } else {
      window.location.assign(targetUrl);
    }
  },

  watchContextChange(onChange: () => void): () => void {
    let lastSig = '';
    let timerId: number | undefined;

    const getSig = () => {
      const panel = findAmapDetailPanel();
      const snippet = (panel?.innerText ?? '').slice(0, 60);
      return `${window.location.href}|${document.title}|${snippet}`;
    };

    const check = () => {
      const sig = getSig();
      if (sig !== lastSig) {
        lastSig = sig;
        if (timerId !== undefined) window.clearTimeout(timerId);
        timerId = window.setTimeout(onChange, 250);
      }
    };

    check();
    const pollId = window.setInterval(check, 600);
    window.addEventListener('popstate', check);

    return () => {
      window.clearInterval(pollId);
      if (timerId !== undefined) window.clearTimeout(timerId);
      window.removeEventListener('popstate', check);
    };
  },
};
