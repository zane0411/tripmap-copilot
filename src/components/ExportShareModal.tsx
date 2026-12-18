import {
  Check,
  Copy,
  Download,
  FileCode2,
  FileJson,
  FileSpreadsheet,
  Globe,
  Image as ImageIcon,
  Smartphone,
  X,
} from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { useActiveTrip, useTripStore } from '../store/useTripStore';
import {
  buildKmlDocument,
  buildMarkdownItinerary,
  buildOfflineMobileHtml,
  buildVisaCsv,
  sanitizeFilename,
  triggerBlobDownload,
  triggerTextDownload,
} from '../utils/exporters';
import {
  renderTripPoster,
  type PosterTheme,
  type RenderedPoster,
} from '../utils/posterRenderer';

interface ExportShareModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const ExportShareModal: React.FC<ExportShareModalProps> = ({ isOpen, onClose }) => {
  const trip = useActiveTrip();
  const exportActiveTripJson = useTripStore((s) => s.exportActiveTripJson);

  const [theme, setTheme] = useState<PosterTheme>('editorial');
  const [poster, setPoster] = useState<RenderedPoster | null>(null);
  const [rendering, setRendering] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen || !trip) return;
    let cancelled = false;
    setRendering(true);
    renderTripPoster(trip, theme)
      .then((res) => {
        if (!cancelled) {
          setPoster(res);
          setRendering(false);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setRendering(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, trip, theme]);

  if (!isOpen || !trip) {
    return null;
  }

  const baseName = sanitizeFilename(trip.name);

  const showNotice = (text: string) => {
    setNotice(text);
    window.setTimeout(() => {
      setNotice((prev) => (prev === text ? null : prev));
    }, 3000);
  };

  const handleDownloadPoster = () => {
    if (!poster) return;
    triggerBlobDownload(`${baseName}-行程长图.png`, poster.blob);
    showNotice('已下载 2x 高清行程长图 (.png)');
  };

  const handleDownloadOfflineHtml = () => {
    const html = buildOfflineMobileHtml(trip);
    triggerTextDownload(`${baseName}-离线手机路书.html`, html, 'text/html;charset=utf-8');
    showNotice('已导出离线手机路书 (.html)，发微信/AirDrop 即可手机离线打开导航');
  };

  const handleDownloadKml = () => {
    const { kml, exportedCount, skippedNoCoordCount } = buildKmlDocument(trip);
    triggerTextDownload(
      `${baseName}-WGS84分层地图.kml`,
      kml,
      'application/vnd.google-earth.kml+xml;charset=utf-8',
    );
    showNotice(
      skippedNoCoordCount > 0
        ? `已导出 KML（含 ${exportedCount} 个坐标点，跳过 ${skippedNoCoordCount} 个无坐标手填点）`
        : `已导出标准 WGS-84 分层 KML（共 ${exportedCount} 个坐标点）`,
    );
  };

  const handleCopyMarkdown = async () => {
    const md = buildMarkdownItinerary(trip);
    try {
      await navigator.clipboard.writeText(md);
      showNotice('已复制洁净 Markdown 清单，可直接粘贴进 Notion / 飞书');
    } catch {
      triggerTextDownload(`${baseName}.md`, md, 'text/markdown;charset=utf-8');
      showNotice('剪贴板受限，已改为下载 Markdown 文件 (.md)');
    }
  };

  const handleDownloadVisaCsv = () => {
    const csv = buildVisaCsv(trip);
    triggerTextDownload(`${baseName}-签证行程单.csv`, csv, 'text/csv;charset=utf-8');
    showNotice('已导出带 UTF-8 BOM 签证行程单 (.csv)，Excel 直接打开不乱码');
  };

  const handleDownloadJson = () => {
    const json = exportActiveTripJson();
    if (!json) return;
    triggerTextDownload(`tripmap-${baseName}.json`, json, 'application/json;charset=utf-8');
    showNotice('已导出标准行程数据包 (.json)');
  };

  return (
    <div className="absolute inset-0 z-30 flex flex-col bg-slate-50 text-slate-800">
      {/* 顶栏 */}
      <div className="flex shrink-0 items-center justify-between border-b border-slate-200 bg-white px-3.5 py-2.5">
        <div className="flex items-center gap-2">
          <Smartphone className="h-4 w-4 text-blue-600" />
          <span className="text-[13px] font-bold text-slate-900">
            零后端导出与手机端交付
          </span>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          title="返回行程看板"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* 状态提示条 */}
      {notice && (
        <div className="mx-3 mt-2 flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-[11px] font-medium text-emerald-700">
          <Check className="h-3.5 w-3.5 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {/* 内容区 */}
      <div className="flex-1 overflow-y-auto px-3 py-3 tripmap-scrollbar">
        <div className="mx-auto w-full max-w-[760px] space-y-3">
        {/* 1. 手机端离线交付 & 地图导入 */}
        <section className="rounded-xl border border-slate-200 bg-white p-3 shadow-xs">
          <h3 className="text-[12px] font-bold text-slate-800">
            1. 手机随身查看与地图 App 导入
          </h3>
          <p className="mt-0.5 text-[11px] text-slate-500">
            零服务器依赖，旅伴免装插件即可在手机查看与一键唤起原生导航
          </p>

          <div className="mt-2.5 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={handleDownloadOfflineHtml}
              className="flex flex-col items-start gap-1 rounded-xl border border-blue-200 bg-blue-50/70 p-2.5 text-left transition-colors hover:border-blue-400 hover:bg-blue-50"
            >
              <div className="flex items-center gap-1.5 text-[12px] font-bold text-blue-700">
                <FileCode2 className="h-4 w-4 shrink-0" />
                离线手机路书
              </div>
              <span className="text-[10px] leading-snug text-slate-600">
                单文件 .html，发微信离线可读并直调地图导航
              </span>
            </button>

            <button
              type="button"
              onClick={handleDownloadKml}
              className="flex flex-col items-start gap-1 rounded-xl border border-indigo-200 bg-indigo-50/70 p-2.5 text-left transition-colors hover:border-indigo-400 hover:bg-indigo-50"
            >
              <div className="flex items-center gap-1.5 text-[12px] font-bold text-indigo-700">
                <Globe className="h-4 w-4 shrink-0" />
                分层 KML 地图
              </div>
              <span className="text-[10px] leading-snug text-slate-600">
                标准 WGS-84，导入 Google My Maps / Organic Maps
              </span>
            </button>
          </div>
        </section>

        {/* 2. 小红书 / 微信杂志风长图 */}
        <section className="rounded-xl border border-slate-200 bg-white p-3 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="flex items-center gap-1.5 text-[12px] font-bold text-slate-800">
                <ImageIcon className="h-3.5 w-3.5 text-rose-500" />
                2. 小红书 / 微信精美行程长图
              </h3>
              <p className="mt-0.5 text-[11px] text-slate-500">
                纯前端 Canvas 2x 高清渲染，自带换乘胶囊与备注
              </p>
            </div>

            <div className="flex items-center rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-[10px] font-semibold">
              <button
                type="button"
                onClick={() => setTheme('editorial')}
                className={`rounded-md px-2 py-0.5 transition-colors ${
                  theme === 'editorial'
                    ? 'bg-white text-blue-700 shadow-xs'
                    : 'text-slate-500 hover:text-slate-700'
                }`}
              >
                晴空风
              </button>
              <button
                type="button"
                onClick={() => setTheme('midnight')}
                className={`rounded-md px-2 py-0.5 transition-colors ${
                  theme === 'midnight'
                    ? 'bg-slate-900 text-white shadow-xs'
                    : 'text-slate-500 hover:text-slate-700'
                }`}
              >
                暗夜风
              </button>
            </div>
          </div>

          <div className="mt-2.5 overflow-hidden rounded-xl border border-slate-200 bg-slate-100">
            <div className="max-h-[220px] overflow-y-auto p-2 tripmap-scrollbar">
              {rendering || !poster ? (
                <div className="flex h-36 items-center justify-center text-[11px] text-slate-400">
                  正在本地绘制高清长图预览...
                </div>
              ) : (
                <img
                  src={poster.dataUrl}
                  alt="行程长图预览"
                  className="w-full rounded-lg shadow-sm"
                />
              )}
            </div>
          </div>

          <button
            type="button"
            disabled={!poster || rendering}
            onClick={handleDownloadPoster}
            className="mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 py-2 text-[12px] font-semibold text-white shadow-xs transition-opacity hover:opacity-95 disabled:opacity-40"
          >
            <Download className="h-3.5 w-3.5" />
            下载 2x 高清长图 (.png)
          </button>
        </section>

        {/* 3. 文档归档、签证与备份 */}
        <section className="rounded-xl border border-slate-200 bg-white p-3 shadow-xs">
          <h3 className="text-[12px] font-bold text-slate-800">
            3. 文档归档、出境办签与数据备份
          </h3>

          <div className="mt-2.5 space-y-1.5">
            <button
              type="button"
              onClick={handleCopyMarkdown}
              className="flex w-full items-center justify-between rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2 text-[12px] font-medium text-slate-700 hover:border-slate-300 hover:bg-slate-100"
            >
              <span className="flex items-center gap-2">
                <Copy className="h-3.5 w-3.5 text-slate-500" />
                复制 Markdown 行程清单（Notion / 飞书）
              </span>
              <span className="text-[10px] text-blue-600">复制</span>
            </button>

            <button
              type="button"
              onClick={handleDownloadVisaCsv}
              className="flex w-full items-center justify-between rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2 text-[12px] font-medium text-slate-700 hover:border-slate-300 hover:bg-slate-100"
            >
              <span className="flex items-center gap-2">
                <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" />
                下载签证用 CSV 行程单（Excel 兼容）
              </span>
              <span className="text-[10px] text-blue-600">.csv</span>
            </button>

            <button
              type="button"
              onClick={handleDownloadJson}
              className="flex w-full items-center justify-between rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2 text-[12px] font-medium text-slate-700 hover:border-slate-300 hover:bg-slate-100"
            >
              <span className="flex items-center gap-2">
                <FileJson className="h-3.5 w-3.5 text-amber-600" />
                导出标准 JSON 备份（用于跨设备导入）
              </span>
              <span className="text-[10px] text-blue-600">.json</span>
            </button>
          </div>
        </section>
        </div>
      </div>
    </div>
  );
};
