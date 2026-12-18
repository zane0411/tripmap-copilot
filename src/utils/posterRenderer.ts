import {
  formatPoiTimeRange,
  getDayDateInfo,
  makeTransitKey,
  type PoiItem,
  type TransitMode,
  type TripPlan,
} from '../types/trip';

export type PosterTheme = 'editorial' | 'midnight';

export interface RenderedPoster {
  dataUrl: string;
  blob: Blob;
  width: number;
  height: number;
}

const MODE_EMOJI: Record<TransitMode, string> = {
  transit: '🚇',
  walk: '🚶',
  drive: '🚗',
};

const THEMES = {
  editorial: {
    pageBg: '#F4F7FB',
    headerStart: '#0F172A',
    headerEnd: '#1E3A8A',
    headerTitle: '#FFFFFF',
    headerSub: '#CBD5E1',
    cardBg: '#FFFFFF',
    cardBorder: '#E2E8F0',
    dayBadgeBg: '#2563EB',
    dayBadgeText: '#FFFFFF',
    daySub: '#64748B',
    poiTitle: '#0F172A',
    poiAddr: '#64748B',
    noteBg: '#FFFBEB',
    noteBorder: '#FDE68A',
    noteText: '#92400E',
    capsuleBg: '#EFF6FF',
    capsuleBorder: '#BFDBFE',
    capsuleText: '#1D4ED8',
    lineColor: '#CBD5E1',
    footerText: '#94A3B8',
  },
  midnight: {
    pageBg: '#0B1120',
    headerStart: '#1E293B',
    headerEnd: '#312E81',
    headerTitle: '#F8FAFC',
    headerSub: '#94A3B8',
    cardBg: '#111827',
    cardBorder: '#1F2937',
    dayBadgeBg: '#3B82F6',
    dayBadgeText: '#FFFFFF',
    daySub: '#94A3B8',
    poiTitle: '#F1F5F9',
    poiAddr: '#94A3B8',
    noteBg: '#1E293B',
    noteBorder: '#334155',
    noteText: '#FCD34D',
    capsuleBg: '#172554',
    capsuleBorder: '#1D4ED8',
    capsuleText: '#93C5FD',
    lineColor: '#334155',
    footerText: '#64748B',
  },
} as const;

const FONT_FAMILY =
  '"PingFang SC", "Microsoft YaHei", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

/** 中英文混排自动换行拆分 */
function wrapText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  if (!text) return [];
  const paragraphs = text.split(/\r?\n/);
  const lines: string[] = [];

  for (const para of paragraphs) {
    let current = '';
    for (const ch of Array.from(para)) {
      const test = current + ch;
      if (ctx.measureText(test).width > maxWidth && current.length > 0) {
        lines.push(current);
        current = ch;
      } else {
        current = test;
      }
    }
    if (current) {
      lines.push(current);
    }
  }
  return lines;
}

/**
 * 纯前端 Canvas 2D 高清杂志风行程长图渲染器（无外部依赖、2x Retina 清晰度）
 */
export async function renderTripPoster(
  trip: TripPlan,
  themeName: PosterTheme = 'editorial',
): Promise<RenderedPoster> {
  const theme = THEMES[themeName];
  const logicalWidth = 750;
  const scale = 2;
  const padX = 36;
  const cardWidth = logicalWidth - padX * 2;
  const innerPad = 24;

  // 第一轮：创建临时上下文精确测量动态总高度
  const measureCanvas = document.createElement('canvas');
  const mctx = measureCanvas.getContext('2d');
  if (!mctx) {
    throw new Error('当前浏览器不支持 Canvas 2D 渲染');
  }

  interface MeasuredPoiLayout {
    poi: PoiItem;
    addrLines: string[];
    noteLines: string[];
    blockHeight: number;
    transitLabel?: string;
  }

  interface MeasuredDayLayout {
    dayIndex: number;
    subtitle?: string;
    pois: MeasuredPoiLayout[];
    cardHeight: number;
  }

  const dayLayouts: MeasuredDayLayout[] = trip.days.map((day, dayIdx) => {
    const pois = day.poiIds
      .map((id) => trip.pois[id])
      .filter((p): p is PoiItem => Boolean(p));

    if (pois.length === 0) {
      return {
        dayIndex: dayIdx,
        subtitle: day.subtitle,
        pois: [],
        cardHeight: 112,
      };
    }

    let contentH = 66; // Day 标题区高度
    const poiLayouts: MeasuredPoiLayout[] = pois.map((poi, idx) => {
      mctx.font = `400 20px ${FONT_FAMILY}`;
      const addrLines = poi.address
        ? wrapText(mctx, poi.address, cardWidth - innerPad * 2 - 48)
        : [];
      mctx.font = `400 21px ${FONT_FAMILY}`;
      const noteLines = poi.note
        ? wrapText(mctx, poi.note, cardWidth - innerPad * 2 - 72)
        : [];

      let h = 34; // 景点名行
      if (addrLines.length > 0) h += addrLines.length * 26 + 4;
      if (noteLines.length > 0) h += noteLines.length * 28 + 20;
      h += 12;

      const nextPoi = pois[idx + 1];
      let transitLabel: string | undefined;
      if (nextPoi) {
        const seg = trip.transits[makeTransitKey(poi.id, nextPoi.id)];
        transitLabel = seg
          ? `${MODE_EMOJI[seg.mode]} ${seg.durationText}${seg.summaryText ? ` · ${seg.summaryText}` : ''}`
          : '↓ 衔接下一站';
      }

      contentH += h + (transitLabel ? 48 : 8);
      return { poi, addrLines, noteLines, blockHeight: h, transitLabel };
    });

    return {
      dayIndex: dayIdx,
      subtitle: day.subtitle,
      pois: poiLayouts,
      cardHeight: contentH + 16,
    };
  });

  const headerHeight = 186;
  const footerHeight = 86;
  const daysTotalHeight = dayLayouts.reduce((sum, d) => sum + d.cardHeight + 24, 0);
  const logicalHeight = Math.max(520, headerHeight + 28 + daysTotalHeight + footerHeight);

  // 第二轮：创建正式 2x Retina 高清画布绘制
  const canvas = document.createElement('canvas');
  canvas.width = logicalWidth * scale;
  canvas.height = logicalHeight * scale;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 上下文初始化失败');
  }
  ctx.scale(scale, scale);

  // 1. 背景底色
  ctx.fillStyle = theme.pageBg;
  ctx.fillRect(0, 0, logicalWidth, logicalHeight);

  // 2. 顶部渐变海报头
  const grad = ctx.createLinearGradient(0, 0, logicalWidth, headerHeight);
  grad.addColorStop(0, theme.headerStart);
  grad.addColorStop(1, theme.headerEnd);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, logicalWidth, headerHeight);

  // 装饰微光圆圈
  ctx.save();
  ctx.globalAlpha = 0.08;
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.arc(logicalWidth - 70, 40, 120, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // 标题与统计信息
  ctx.fillStyle = theme.headerTitle;
  ctx.font = `700 36px ${FONT_FAMILY}`;
  const titleLines = wrapText(ctx, trip.name, logicalWidth - padX * 2).slice(0, 2);
  titleLines.forEach((line, i) => {
    ctx.fillText(line, padX, 74 + i * 44);
  });

  const totalPois = Object.keys(trip.pois).length;
  ctx.fillStyle = theme.headerSub;
  ctx.font = `500 21px ${FONT_FAMILY}`;
  ctx.fillText(
    `${trip.days.length} 天行程  ·  ${totalPois} 个精选地点  ·  多日路线手账`,
    padX,
    headerHeight - 30,
  );

  // 3. 逐天绘制卡片
  let cursorY = headerHeight + 28;

  for (const day of dayLayouts) {
    // 卡片主体
    drawRoundedRect(ctx, padX, cursorY, cardWidth, day.cardHeight, 20);
    ctx.fillStyle = theme.cardBg;
    ctx.fill();
    ctx.strokeStyle = theme.cardBorder;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // DAY N 徽标
    const badgeX = padX + innerPad;
    const badgeY = cursorY + 20;
    drawRoundedRect(ctx, badgeX, badgeY, 92, 34, 10);
    ctx.fillStyle = theme.dayBadgeBg;
    ctx.fill();

    ctx.fillStyle = theme.dayBadgeText;
    ctx.font = `700 19px ${FONT_FAMILY}`;
    ctx.textBaseline = 'middle';
    ctx.fillText(`DAY ${day.dayIndex + 1}`, badgeX + 16, badgeY + 17);

    // 当日日期与副标题
    const dateInfo = getDayDateInfo(trip.startDate, day.dayIndex);
    const headerDesc = [dateInfo?.fullLabel, day.subtitle].filter(Boolean).join(' · ');
    if (headerDesc) {
      ctx.fillStyle = theme.daySub;
      ctx.font = `500 20px ${FONT_FAMILY}`;
      ctx.fillText(headerDesc.slice(0, 28), badgeX + 108, badgeY + 17);
    }

    ctx.textBaseline = 'alphabetic';

    if (day.pois.length === 0) {
      ctx.fillStyle = theme.daySub;
      ctx.font = `400 20px ${FONT_FAMILY}`;
      ctx.fillText('自由机动日（暂未安排固定景点）', badgeX, cursorY + 86);
    } else {
      let itemY = cursorY + 76;

      day.pois.forEach((item, idx) => {
        const circleX = badgeX + 16;
        const circleY = itemY + 12;

        // 序号圆点
        ctx.beginPath();
        ctx.arc(circleX, circleY, 14, 0, Math.PI * 2);
        ctx.fillStyle = theme.dayBadgeBg;
        ctx.fill();

        ctx.fillStyle = '#FFFFFF';
        ctx.font = `700 17px ${FONT_FAMILY}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(idx + 1), circleX, circleY + 1);
        ctx.textAlign = 'left';
        ctx.textBaseline = 'alphabetic';

        const textX = badgeX + 44;

        // 景点名称（如有 24h 时间则在标题前展示）
        const timeStr = formatPoiTimeRange(item.poi);
        const displayTitle = timeStr ? `[${timeStr}] ${item.poi.name}` : item.poi.name;
        ctx.fillStyle = theme.poiTitle;
        ctx.font = `700 23px ${FONT_FAMILY}`;
        ctx.fillText(displayTitle, textX, itemY + 20);

        let subY = itemY + 46;

        // 地址
        if (item.addrLines.length > 0) {
          ctx.fillStyle = theme.poiAddr;
          ctx.font = `400 19px ${FONT_FAMILY}`;
          item.addrLines.forEach((line) => {
            ctx.fillText(line, textX, subY);
            subY += 26;
          });
          subY += 4;
        }

        // 备注高亮条
        if (item.noteLines.length > 0) {
          const boxH = item.noteLines.length * 28 + 14;
          const boxW = cardWidth - innerPad * 2 - 44;
          drawRoundedRect(ctx, textX, subY - 18, boxW, boxH, 10);
          ctx.fillStyle = theme.noteBg;
          ctx.fill();
          ctx.strokeStyle = theme.noteBorder;
          ctx.lineWidth = 1;
          ctx.stroke();

          ctx.fillStyle = theme.noteText;
          ctx.font = `400 20px ${FONT_FAMILY}`;
          item.noteLines.forEach((line, li) => {
            ctx.fillText(line, textX + 12, subY + 6 + li * 28);
          });
        }

        itemY += item.blockHeight;

        // 换乘胶囊连接线
        if (item.transitLabel) {
          ctx.save();
          ctx.setLineDash([4, 4]);
          ctx.strokeStyle = theme.lineColor;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(circleX, itemY - 8);
          ctx.lineTo(circleX, itemY + 42);
          ctx.stroke();
          ctx.restore();

          ctx.font = `600 18px ${FONT_FAMILY}`;
          const label = item.transitLabel.slice(0, 32);
          const pillW = Math.min(cardWidth - innerPad * 2 - 50, ctx.measureText(label).width + 28);
          drawRoundedRect(ctx, textX, itemY + 4, pillW, 30, 15);
          ctx.fillStyle = theme.capsuleBg;
          ctx.fill();
          ctx.strokeStyle = theme.capsuleBorder;
          ctx.lineWidth = 1;
          ctx.stroke();

          ctx.fillStyle = theme.capsuleText;
          ctx.textBaseline = 'middle';
          ctx.fillText(label, textX + 14, itemY + 19);
          ctx.textBaseline = 'alphabetic';

          itemY += 48;
        } else {
          itemY += 8;
        }
      });
    }

    cursorY += day.cardHeight + 24;
  }

  // 4. 克制的底部品牌角标
  ctx.fillStyle = theme.footerText;
  ctx.font = `500 18px ${FONT_FAMILY}`;
  ctx.textAlign = 'center';
  ctx.fillText(
    'Planned with TripMap Copilot  ·  零 API 免费桌面地图多日排期插件',
    logicalWidth / 2,
    logicalHeight - 36,
  );
  ctx.textAlign = 'left';

  const dataUrl = canvas.toDataURL('image/png');
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('PNG 生成失败'))), 'image/png');
  });

  return {
    dataUrl,
    blob,
    width: canvas.width,
    height: canvas.height,
  };
}
