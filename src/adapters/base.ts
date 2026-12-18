import type { CoordSystem, MapPlatform, PoiItem, TransitMode, TransitSegment } from '../types/trip';

/** 从当前地图网页提取出的未入库景点信息 */
export type ExtractedPoi = Omit<PoiItem, 'id' | 'category' | 'note'>;

/** 从当前路线页提取出的换乘概要 */
export type ExtractedTransit = Pick<
  TransitSegment,
  'durationText' | 'summaryText' | 'mode'
>;

export type TravelMode = TransitMode;

/** 各大地图网站的统一适配器接口 */
export interface MapSiteAdapter {
  readonly platform: Exclude<MapPlatform, 'manual'>;
  readonly coordSystem: CoordSystem;
  readonly displayName: string;

  /** 判断当前页面 URL 是否归属本适配器 */
  matches(url: URL): boolean;

  /** 读取当前选中的景点卡片信息（未选中有效地点时返回 null） */
  extractCurrentPoi(): ExtractedPoi | null;

  /** 拼接零 API 费用的官方路线查询 URL */
  buildTransitUrl(from: PoiItem, to: PoiItem, mode?: TravelMode): string;

  /** 读取当前路线规划面板的首选换乘耗时与线路概要（非路线页返回 null） */
  extractTransitSummary(): ExtractedTransit | null;

  /** 在地图中定位并打开目标景点 */
  focusPoi(poi: PoiItem, openInNewTab?: boolean): void;

  /**
   * 监听单页应用（SPA）内部路由或详情面板切换
   * 返回清理函数，供 React useEffect 卸载时调用
   */
  watchContextChange?(onChange: () => void): () => void;
}
