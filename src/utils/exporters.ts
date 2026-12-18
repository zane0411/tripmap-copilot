import { amapAdapter, baiduMapAdapter, googleMapsAdapter } from '../adapters/registry';
import {
  formatPoiTimeRange,
  getDayDateInfo,
  makeTransitKey,
  type PoiItem,
  type TransitMode,
  type TripPlan,
} from '../types/trip';
import { convertCoord } from './coordTransform';

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escapeXml(text: string): string {
  return escapeHtml(text);
}

function escapeCsvCell(value: string): string {
  if (/[",\r\n]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

const MODE_LABEL: Record<TransitMode, string> = {
  transit: '公交/地铁',
  walk: '步行',
  drive: '驾车/打车',
};

/** 根据景点来源自动生成官方免费导航链接 */
function buildPoiNavUrl(poi: PoiItem): string {
  if (poi.platform === 'amap') {
    if (typeof poi.lat === 'number' && typeof poi.lng === 'number') {
      const gcj = convertCoord(poi.lat, poi.lng, poi.coordSystem, 'GCJ02');
      return `https://uri.amap.com/marker?position=${gcj.lng.toFixed(6)},${gcj.lat.toFixed(6)}&name=${encodeURIComponent(poi.name)}&src=tripmap-copilot&coordinate=gaode&callnative=0`;
    }
    return `https://ditu.amap.com/search?query=${encodeURIComponent(poi.name)}`;
  }
  if (poi.platform === 'baidu') {
    if (typeof poi.lat === 'number' && typeof poi.lng === 'number') {
      const bd = convertCoord(poi.lat, poi.lng, poi.coordSystem, 'BD09');
      return `https://api.map.baidu.com/marker?location=${bd.lat.toFixed(6)},${bd.lng.toFixed(6)}&title=${encodeURIComponent(poi.name)}&content=${encodeURIComponent(poi.address || poi.name)}&coord_type=bd09ll&output=html&src=webapp.tripmap.copilot`;
    }
    return `https://map.baidu.com/?newmap=1&s=con%26wd%3D${encodeURIComponent(poi.name)}`;
  }
  if (typeof poi.lat === 'number' && typeof poi.lng === 'number') {
    const wgs = convertCoord(poi.lat, poi.lng, poi.coordSystem, 'WGS84');
    return `https://www.google.com/maps/search/?api=1&query=${wgs.lat.toFixed(6)},${wgs.lng.toFixed(6)}`;
  }
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(poi.address ? `${poi.name} ${poi.address}` : poi.name)}`;
}

/** 根据起点平台选择合适的免费官方路线跳转协议 */
function buildBestTransitUrl(from: PoiItem, to: PoiItem, mode: TransitMode = 'transit'): string {
  if (from.platform === 'amap' || to.platform === 'amap') {
    return amapAdapter.buildTransitUrl(from, to, mode);
  }
  if (from.platform === 'baidu' || to.platform === 'baidu') {
    return baiduMapAdapter.buildTransitUrl(from, to, mode);
  }
  return googleMapsAdapter.buildTransitUrl(from, to, mode);
}

/** 1. 生成单文件离线便携手机路书（.html） */
export function buildOfflineMobileHtml(trip: TripPlan): string {
  const totalPois = Object.keys(trip.pois).length;
  const exportDate = new Date().toLocaleDateString('zh-CN');

  const navPills = trip.days
    .map((d, idx) => {
      const dateInfo = getDayDateInfo(trip.startDate, idx);
      const label = dateInfo ? `Day ${idx + 1} (${dateInfo.dateStr.slice(5)})` : `Day ${idx + 1}`;
      return `<a class="pill" href="#day-${idx + 1}">${label} (${d.poiIds.length})</a>`;
    })
    .join('');

  const daySections = trip.days
    .map((day, dayIdx) => {
      const dateInfo = getDayDateInfo(trip.startDate, dayIdx);
      const pois = day.poiIds
        .map((id) => trip.pois[id])
        .filter((p): p is PoiItem => Boolean(p));

      const cardsHtml =
        pois.length === 0
          ? `<div class="empty">当日暂未安排景点</div>`
          : pois
              .map((poi, idx) => {
                const navUrl = buildPoiNavUrl(poi);
                const timeStr = formatPoiTimeRange(poi);
                const nextPoi = pois[idx + 1];
                const transit = nextPoi
                  ? trip.transits[makeTransitKey(poi.id, nextPoi.id)]
                  : undefined;

                const transitHtml = nextPoi
                  ? `<div class="transit-wrap">
                      <a class="transit-pill" href="${escapeHtml(buildBestTransitUrl(poi, nextPoi, transit?.mode ?? 'transit'))}" target="_blank" rel="noopener noreferrer">
                        ${
                          transit
                            ? `🚇 ${escapeHtml(MODE_LABEL[transit.mode])} · <strong>${escapeHtml(transit.durationText)}</strong>${transit.summaryText ? ` · ${escapeHtml(transit.summaryText)}` : ''}`
                            : `🧭 点击查「${escapeHtml(poi.name)} → ${escapeHtml(nextPoi.name)}」实时路线`
                        }
                      </a>
                    </div>`
                  : '';

                return `<div class="card">
                  <div class="card-head">
                    <span class="seq">${idx + 1}</span>
                    <div class="card-main">
                      <div class="poi-name">${timeStr ? `<span class="time-badge">${escapeHtml(timeStr)}</span>` : ''}${escapeHtml(poi.name)}</div>
                      ${poi.address ? `<div class="poi-addr">${escapeHtml(poi.address)}</div>` : ''}
                    </div>
                    <a class="nav-btn" href="${escapeHtml(navUrl)}" target="_blank" rel="noopener noreferrer">导航</a>
                  </div>
                  ${poi.note ? `<div class="note">${escapeHtml(poi.note)}</div>` : ''}
                </div>${transitHtml}`;
              })
              .join('');

      return `<section class="day" id="day-${dayIdx + 1}">
        <div class="day-head">
          <h2>Day ${dayIdx + 1}</h2>
          ${dateInfo ? `<span class="day-date">${escapeHtml(dateInfo.fullLabel)}</span>` : ''}
          ${day.subtitle ? `<span class="day-sub">${escapeHtml(day.subtitle)}</span>` : ''}
        </div>
        ${cardsHtml}
      </section>`;
    })
    .join('');

  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0" />
<title>${escapeHtml(trip.name)} - 便携行程路书</title>
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif; background: #f1f5f9; color: #0f172a; line-height: 1.5; padding-bottom: 48px; }
  .hero { background: linear-gradient(135deg, #0f172a, #1e3a8a); color: #fff; padding: 24px 18px 18px; }
  .hero h1 { font-size: 20px; font-weight: 700; margin-bottom: 6px; }
  .hero-meta { font-size: 12px; color: #cbd5e1; }
  .nav-bar { position: sticky; top: 0; z-index: 10; display: flex; gap: 8px; overflow-x: auto; padding: 10px 14px; background: rgba(255,255,255,0.92); backdrop-filter: blur(8px); border-bottom: 1px solid #e2e8f0; }
  .pill { flex-shrink: 0; text-decoration: none; font-size: 12px; font-weight: 600; color: #1d4ed8; background: #eff6ff; border: 1px solid #bfdbfe; padding: 4px 12px; border-radius: 999px; }
  .container { max-width: 640px; margin: 0 auto; padding: 14px; }
  .day { margin-bottom: 22px; }
  .day-head { display: flex; flex-wrap: wrap; align-items: baseline; gap: 8px; margin-bottom: 10px; padding: 0 4px; }
  .day-head h2 { font-size: 16px; color: #1e40af; }
  .day-date { font-size: 12px; font-weight: 600; color: #1d4ed8; background: #dbeafe; padding: 1px 8px; border-radius: 6px; }
  .day-sub { font-size: 12px; color: #64748b; }
  .card { background: #fff; border: 1px solid #e2e8f0; border-radius: 14px; padding: 12px; box-shadow: 0 1px 2px rgba(15,23,42,0.04); }
  .card-head { display: flex; align-items: flex-start; gap: 10px; }
  .seq { width: 24px; height: 24px; border-radius: 999px; background: #2563eb; color: #fff; font-size: 12px; font-weight: 700; display: flex; align-items: center; justify-content: center; flex-shrink: 0; margin-top: 2px; }
  .card-main { flex: 1; min-width: 0; }
  .poi-name { font-size: 15px; font-weight: 600; color: #0f172a; }
  .time-badge { display: inline-block; margin-right: 6px; font-family: ui-monospace, monospace; font-size: 12px; font-weight: 700; color: #1d4ed8; background: #eff6ff; padding: 1px 6px; border-radius: 5px; }
  .poi-addr { font-size: 12px; color: #64748b; margin-top: 2px; }
  .nav-btn { flex-shrink: 0; text-decoration: none; font-size: 12px; font-weight: 600; color: #2563eb; background: #eff6ff; border: 1px solid #bfdbfe; padding: 4px 10px; border-radius: 8px; }
  .note { margin-top: 8px; background: #fffbeb; border: 1px solid #fde68a; color: #92400e; font-size: 12px; padding: 8px 10px; border-radius: 8px; }
  .transit-wrap { display: flex; justify-content: center; padding: 8px 0; position: relative; }
  .transit-pill { text-decoration: none; font-size: 12px; color: #334155; background: #f8fafc; border: 1px dashed #94a3b8; padding: 4px 12px; border-radius: 999px; }
  .empty { text-align: center; font-size: 12px; color: #94a3b8; background: #fff; border: 1px dashed #cbd5e1; border-radius: 12px; padding: 18px; }
  footer { text-align: center; font-size: 11px; color: #94a3b8; margin-top: 28px; }
</style>
</head>
<body>
  <div class="hero">
    <h1>${escapeHtml(trip.name)}</h1>
    <div class="hero-meta">${trip.days.length} 天行程 · 共 ${totalPois} 个地点 · 离线便携路书 (${escapeHtml(exportDate)})</div>
  </div>
  <nav class="nav-bar">${navPills}</nav>
  <main class="container">
    ${daySections}
    <footer>Planned with TripMap Copilot · 零 API 费用离线便携路书</footer>
  </main>
</body>
</html>`;
}

/** 2. 生成标准分层 KML 文件（统一转为 WGS-84，可直接导入 Google My Maps / Organic Maps） */
export function buildKmlDocument(trip: TripPlan): {
  kml: string;
  exportedCount: number;
  skippedNoCoordCount: number;
} {
  let exportedCount = 0;
  let skippedNoCoordCount = 0;

  const renderPlacemarks = (poiIds: string[]) => {
    const items: string[] = [];
    poiIds.forEach((id, idx) => {
      const poi = trip.pois[id];
      if (!poi) return;
      if (typeof poi.lat !== 'number' || typeof poi.lng !== 'number') {
        skippedNoCoordCount += 1;
        return;
      }
      exportedCount += 1;
      const wgs = convertCoord(poi.lat, poi.lng, poi.coordSystem, 'WGS84');
      const descParts = [
        poi.address ? `地址：${poi.address}` : '',
        poi.note ? `备注：${poi.note}` : '',
      ].filter(Boolean);

      items.push(`      <Placemark>
        <name>${escapeXml(`${idx + 1}. ${poi.name}`)}</name>
        <description>${escapeXml(descParts.join('\n'))}</description>
        <Point>
          <coordinates>${wgs.lng.toFixed(6)},${wgs.lat.toFixed(6)},0</coordinates>
        </Point>
      </Placemark>`);
    });
    return items.join('\n');
  };

  const dayFolders = trip.days
    .map((day, idx) => {
      const folderName = day.subtitle ? `Day ${idx + 1} - ${day.subtitle}` : `Day ${idx + 1}`;
      return `    <Folder>
      <name>${escapeXml(folderName)}</name>
${renderPlacemarks(day.poiIds)}
    </Folder>`;
    })
    .join('\n');

  const unassignedXml = renderPlacemarks(trip.unassignedPoiIds);
  const unassignedFolder = unassignedXml
    ? `\n    <Folder>
      <name>待选池</name>
${unassignedXml}
    </Folder>`
    : '';

  const kml = `<?xml version="1.0" encoding="UTF-8"?>
<kml xmlns="http://www.opengis.net/kml/2.2">
  <Document>
    <name>${escapeXml(trip.name)}</name>
    <description>Exported from TripMap Copilot (Standard WGS-84)</description>
${dayFolders}${unassignedFolder}
  </Document>
</kml>`;

  return { kml, exportedCount, skippedNoCoordCount };
}

/** 3. 生成洁净 Markdown 行程清单（适配 Notion / 飞书 / Obsidian） */
export function buildMarkdownItinerary(trip: TripPlan): string {
  const lines: string[] = [
    `# ${trip.name}`,
    '',
    `> 共 ${trip.days.length} 天行程 · ${Object.keys(trip.pois).length} 个地点 · 由 TripMap Copilot 生成`,
    '',
  ];

  trip.days.forEach((day, dayIdx) => {
    const dateInfo = getDayDateInfo(trip.startDate, dayIdx);
    const datePart = dateInfo ? ` (${dateInfo.fullLabel})` : '';
    lines.push(`## Day ${dayIdx + 1}${datePart}${day.subtitle ? `：${day.subtitle}` : ''}`);
    lines.push('');
    const pois = day.poiIds
      .map((id) => trip.pois[id])
      .filter((p): p is PoiItem => Boolean(p));

    if (pois.length === 0) {
      lines.push('- （当日暂未安排景点）');
      lines.push('');
      return;
    }

    pois.forEach((poi, idx) => {
      const addr = poi.address ? `（${poi.address}）` : '';
      const timeStr = formatPoiTimeRange(poi);
      const timePrefix = timeStr ? `\`${timeStr}\` ` : '';
      lines.push(`${idx + 1}. ${timePrefix}**${poi.name}**${addr}`);
      if (poi.note) {
        lines.push(`   - 备注：${poi.note}`);
      }
      const nextPoi = pois[idx + 1];
      if (nextPoi) {
        const transit = trip.transits[makeTransitKey(poi.id, nextPoi.id)];
        if (transit) {
          lines.push(
            `   - ↓ ${MODE_LABEL[transit.mode]}约 **${transit.durationText}**${transit.summaryText ? `（${transit.summaryText}）` : ''}`,
          );
        }
      }
    });
    lines.push('');
  });

  if (trip.unassignedPoiIds.length > 0) {
    lines.push('## 待选池');
    lines.push('');
    trip.unassignedPoiIds.forEach((id) => {
      const poi = trip.pois[id];
      if (!poi) return;
      lines.push(`- **${poi.name}**${poi.note ? `：${poi.note}` : ''}`);
    });
    lines.push('');
  }

  return lines.join('\n');
}

/** 4. 生成标准签证用 CSV 行程单（含 UTF-8 BOM 防止 Excel 打开乱码） */
export function buildVisaCsv(trip: TripPlan): string {
  const headers = [
    '日程',
    '日期',
    '当日主题',
    '序号',
    '时间(24h)',
    '地点名称',
    '详细地址',
    '经纬度(WGS84)',
    '前往下一站交通',
    '预计耗时',
    '换乘说明',
    '备注与预约信息',
  ];

  const rows: string[][] = [headers];

  trip.days.forEach((day, dayIdx) => {
    const dateInfo = getDayDateInfo(trip.startDate, dayIdx);
    const pois = day.poiIds
      .map((id) => trip.pois[id])
      .filter((p): p is PoiItem => Boolean(p));

    if (pois.length === 0) {
      rows.push([
        `Day ${dayIdx + 1}`,
        dateInfo?.fullLabel ?? '',
        day.subtitle ?? '',
        '',
        '',
        '（自由活动/未安排）',
        '',
        '',
        '',
        '',
        '',
        '',
      ]);
      return;
    }

    pois.forEach((poi, idx) => {
      const nextPoi = pois[idx + 1];
      const transit = nextPoi ? trip.transits[makeTransitKey(poi.id, nextPoi.id)] : undefined;
      const timeStr = formatPoiTimeRange(poi) ?? '';
      const coordStr =
        typeof poi.lat === 'number' && typeof poi.lng === 'number'
          ? (() => {
              const wgs = convertCoord(poi.lat, poi.lng, poi.coordSystem, 'WGS84');
              return `${wgs.lat.toFixed(5)}, ${wgs.lng.toFixed(5)}`;
            })()
          : '';

      rows.push([
        `Day ${dayIdx + 1}`,
        dateInfo?.fullLabel ?? '',
        day.subtitle ?? '',
        String(idx + 1),
        timeStr,
        poi.name,
        poi.address ?? '',
        coordStr,
        transit ? MODE_LABEL[transit.mode] : '',
        transit?.durationText ?? '',
        transit?.summaryText ?? '',
        poi.note ?? '',
      ]);
    });
  });

  const csvBody = rows.map((r) => r.map(escapeCsvCell).join(',')).join('\r\n');
  return `\uFEFF${csvBody}`;
}

export function sanitizeFilename(name: string): string {
  return name.replace(/[\\/:*?"<>|]/g, '_').trim() || 'tripmap-plan';
}

export function triggerTextDownload(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  triggerBlobDownload(filename, blob);
}

export function triggerBlobDownload(filename: string, blob: Blob): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
