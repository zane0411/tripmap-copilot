import type { PoiItem } from '../types/trip';
import { convertCoord } from '../utils/coordTransform';
import type {
  ExtractedPoi,
  ExtractedTransit,
  MapSiteAdapter,
  TravelMode,
} from './base';

const GOOGLE_HOST_REGEX = /^(www\.|maps\.)?google\.[a-z.]+$/i;
const IGNORED_TITLES = new Set([
  'google maps',
  'google 地图',
  'google マップ',
  'directions',
  '路线',
  'ルート',
  'results',
  '搜索结果',
  '検索結果',
]);

/** 从 Google Maps URL 解析精确坐标：优先 !3d!4d 图钉坐标，次选 @ 视野中心 */
function parseCoordsFromUrl(url: string): { lat: number; lng: number } | null {
  const pinMatches = [...url.matchAll(/!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/g)];
  if (pinMatches.length > 0) {
    const last = pinMatches[pinMatches.length - 1];
    return { lat: Number(last[1]), lng: Number(last[2]) };
  }

  // 仅在地点详情页兜底读取视野中心，避免空地图误抓取
  if (url.includes('/maps/place/')) {
    const centerMatch = url.match(/@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?),/);
    if (centerMatch) {
      return { lat: Number(centerMatch[1]), lng: Number(centerMatch[2]) };
    }
  }

  return null;
}

/** 从 URL 路径解析地名作为 DOM 未就绪时的兜底 */
function parseNameFromUrl(url: string): string | null {
  const match = url.match(/\/maps\/place\/([^/?#]+)/);
  if (!match) return null;
  try {
    return decodeURIComponent(match[1].replace(/\+/g, ' ')).trim();
  } catch {
    return null;
  }
}

/** 清理 Google Maps 文本前的图标符号及多余空白 */
function cleanDomText(raw?: string | null): string | undefined {
  if (!raw) return undefined;
  const cleaned = raw
    .replace(/^[^\p{L}\p{N}]+/u, '')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned || undefined;
}

/** 清理地址按钮 aria-label 中的语种前缀（如 "Address: " / "地址：" / "住所: "） */
function extractSemanticAddress(): string | undefined {
  const addressBtn = document.querySelector<HTMLElement>(
    'button[data-item-id="address"], [data-item-id="address"]',
  );
  if (!addressBtn) return undefined;

  const aria = addressBtn.getAttribute('aria-label');
  if (aria) {
    const stripped = aria
      .replace(/^(?:Address|地址|住所)\s*[:：]\s*/i, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (stripped) return stripped;
  }
  return cleanDomText(addressBtn.textContent);
}

/** 通过稳定语义节点提取地点主标题（不依赖混淆 CSS 类名） */
function extractSemanticHeading(): string | undefined {
  const candidates = [
    ...Array.from(document.querySelectorAll<HTMLElement>('div[role="main"] h1')),
    ...Array.from(document.querySelectorAll<HTMLElement>('main h1')),
  ];

  for (const el of candidates) {
    const text = cleanDomText(el.textContent);
    if (text && !IGNORED_TITLES.has(text.toLowerCase())) {
      return text;
    }
  }
  return undefined;
}

/** 将 PoiItem 格式化为 Google Maps Directions URL 可识别的起终点参数 */
function formatPointParam(poi: PoiItem): string {
  if (typeof poi.lat === 'number' && typeof poi.lng === 'number') {
    const { lat, lng } = convertCoord(poi.lat, poi.lng, poi.coordSystem, 'WGS84');
    return `${lat.toFixed(6)},${lng.toFixed(6)}`;
  }
  return poi.address ? `${poi.name} ${poi.address}` : poi.name;
}

function mapTravelMode(mode: TravelMode): string {
  switch (mode) {
    case 'walk':
      return 'walking';
    case 'drive':
      return 'driving';
    default:
      return 'transit';
  }
}

/** 检测路线页面当前选中的出行方式 */
function detectActiveTravelMode(): TravelMode {
  const activeBtn = document.querySelector<HTMLElement>(
    '[data-travel_mode][aria-checked="true"], [data-travel_mode] button[aria-checked="true"]',
  );
  const modeCode =
    activeBtn?.getAttribute('data-travel_mode') ??
    activeBtn?.closest('[data-travel_mode]')?.getAttribute('data-travel_mode');

  if (modeCode === '2') return 'walk';
  if (modeCode === '0') return 'drive';
  return 'transit';
}

export const googleMapsAdapter: MapSiteAdapter = {
  platform: 'google',
  coordSystem: 'WGS84',
  displayName: 'Google Maps',

  matches(url: URL): boolean {
    return (
      GOOGLE_HOST_REGEX.test(url.hostname) &&
      (url.pathname.startsWith('/maps') || url.hostname.startsWith('maps.'))
    );
  },

  extractCurrentPoi(): ExtractedPoi | null {
    const currentUrl = window.location.href;
    // 路线规划页不作为单个景点收录
    if (window.location.pathname.startsWith('/maps/dir')) {
      return null;
    }

    const domName = extractSemanticHeading();
    const urlName = parseNameFromUrl(currentUrl);
    const name = domName ?? urlName;

    // 避免空地图页或仅搜索列表页误触发
    if (!name) return null;
    const coords = parseCoordsFromUrl(currentUrl);
    if (!coords && !currentUrl.includes('/maps/place/')) {
      return null;
    }

    return {
      name,
      address: extractSemanticAddress(),
      lat: coords?.lat,
      lng: coords?.lng,
      coordSystem: 'WGS84',
      platform: 'google',
      sourceUrl: currentUrl,
    };
  },

  buildTransitUrl(from: PoiItem, to: PoiItem, mode: TravelMode = 'transit'): string {
    const params = new URLSearchParams({
      api: '1',
      origin: formatPointParam(from),
      destination: formatPointParam(to),
      travelmode: mapTravelMode(mode),
    });
    return `https://www.google.com/maps/dir/?${params.toString()}`;
  },

  extractTransitSummary(): ExtractedTransit | null {
    if (!window.location.pathname.startsWith('/maps/dir')) {
      return null;
    }

    const firstTrip = document.querySelector<HTMLElement>(
      '#section-directions-trip-0, [id^="section-directions-trip-"], [data-trip-index="0"]',
    );
    if (!firstTrip) return null;

    const rawText = firstTrip.innerText || '';
    // 兼容 "24 min", "1 hr", "1 hr 10 min", "2 小时", "32 分钟", "1 時間 5 分"
    const durationMatch = rawText.match(
      /(?:\d+\s*(?:hr|hrs|hour|hours|小时|小時|時間)(?:\s*\d+\s*(?:min|mins|分钟|分鐘|分))?|\d+\s*(?:min|mins|分钟|分鐘|分))/i,
    );
    if (!durationMatch) return null;

    const durationText = durationMatch[0].replace(/\s+/g, ' ').trim();

    // 仅基于语义叶子节点提取真实线路短标签（剔除 Google Material 图标私有区字符 U+E000-U+F8FF）
    const PUA_REGEX = /[\uE000-\uF8FF]/g;
    const IGNORED_LINE_TOKENS = /^(?:details|詳細|详情|詳情|walk|步行|徒歩|from|から|每|every)$/i;

    const lineCandidates = Array.from(firstTrip.querySelectorAll<HTMLElement>('span'))
      .filter((el) => el.children.length === 0)
      .map((el) => (el.textContent ?? '').replace(PUA_REGEX, '').replace(/\s+/g, ' ').trim())
      .filter(
        (t) =>
          t.length >= 2 &&
          t.length <= 18 &&
          !/^\d+$/.test(t) &&
          !/^\d{1,2}:\d{2}/.test(t) &&
          !/^(?:¥|￥|\$|€|£)?\d+(?:[.,]\d+)?\s*(?:円|元|円|USD|JPY|EUR)?$/i.test(t) &&
          !/(?:min|mins|hr|hrs|分|分钟|分鐘|小时|時間|遅れ|延迟|delay)/i.test(t) &&
          !t.includes(durationText) &&
          !IGNORED_LINE_TOKENS.test(t),
      );

    const uniqueLines = [...new Set(lineCandidates)].slice(0, 4);

    return {
      durationText,
      summaryText: uniqueLines.length > 0 ? uniqueLines.join(' → ') : undefined,
      mode: detectActiveTravelMode(),
    };
  },

  focusPoi(poi: PoiItem, openInNewTab = false): void {
    let targetUrl = poi.sourceUrl;

    // 若无原始链接或来源不是 Google Maps，自动改拼 Google Maps 官方免费搜索链接
    if (!targetUrl || poi.platform !== 'google' || !targetUrl.includes('google.')) {
      const query = formatPointParam(poi);
      targetUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
    }

    if (openInNewTab) {
      window.open(targetUrl, '_blank', 'noopener,noreferrer');
    } else {
      window.location.assign(targetUrl);
    }
  },

  watchContextChange(onChange: () => void): () => void {
    let lastSignature = '';
    let timerId: number | undefined;

    const getSignature = () => {
      const heading = extractSemanticHeading() ?? '';
      const firstTrip = document.querySelector<HTMLElement>(
        '#section-directions-trip-0, [id^="section-directions-trip-"]',
      );
      const tripSnippet = (firstTrip?.innerText ?? '').slice(0, 40);
      return `${window.location.href}|${heading}|${tripSnippet}`;
    };

    const check = () => {
      const sig = getSignature();
      if (sig !== lastSignature) {
        lastSignature = sig;
        if (timerId !== undefined) {
          window.clearTimeout(timerId);
        }
        timerId = window.setTimeout(onChange, 220);
      }
    };

    // 初次挂载立即检测一次
    check();
    const pollId = window.setInterval(check, 500);
    window.addEventListener('popstate', check);

    return () => {
      window.clearInterval(pollId);
      if (timerId !== undefined) {
        window.clearTimeout(timerId);
      }
      window.removeEventListener('popstate', check);
    };
  },
};
