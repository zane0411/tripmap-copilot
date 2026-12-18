import {
  Calendar,
  Compass,
  FolderPlus,
  GitBranch,
  Maximize2,
  Minimize2,
  PanelRightClose,
  Pencil,
  Share2,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import React, { useRef, useState } from 'react';
import { resolveAdapterByUrl } from '../adapters/registry';
import { useActiveTrip, useTripStore } from '../store/useTripStore';

interface TripHeaderProps {
  onOpenExportModal: () => void;
  onOpenTopologyModal: () => void;
}

export const TripHeader: React.FC<TripHeaderProps> = ({
  onOpenExportModal,
  onOpenTopologyModal,
}) => {
  const trips = useTripStore((s) => s.trips);
  const activeTrip = useActiveTrip();
  const selectTrip = useTripStore((s) => s.selectTrip);
  const createTrip = useTripStore((s) => s.createTrip);
  const renameTrip = useTripStore((s) => s.renameTrip);
  const setTripStartDate = useTripStore((s) => s.setTripStartDate);
  const deleteTrip = useTripStore((s) => s.deleteTrip);
  const loadSampleTrips = useTripStore((s) => s.loadSampleTrips);
  const importTripJson = useTripStore((s) => s.importTripJson);
  const setDrawerOpen = useTripStore((s) => s.setDrawerOpen);
  const isDrawerExpanded = useTripStore((s) => s.isDrawerExpanded);
  const toggleDrawerExpanded = useTripStore((s) => s.toggleDrawerExpanded);

  const [mode, setMode] = useState<'idle' | 'creating' | 'renaming'>('idle');
  const [inputName, setInputName] = useState('');
  const [toast, setToast] = useState<{ text: string; isError?: boolean } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const detectedAdapter = resolveAdapterByUrl(window.location.href);

  const showToast = (text: string, isError = false) => {
    setToast({ text, isError });
    window.setTimeout(() => {
      setToast((prev) => (prev?.text === text ? null : prev));
    }, 2800);
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    try {
      const content = await file.text();
      const res = importTripJson(content);
      if (res.ok) {
        showToast(`导入成功：${res.tripName}`);
      } else {
        showToast(res.error ?? '导入失败', true);
      }
    } catch {
      showToast('读取文件失败', true);
    }
  };

  const handleConfirmName = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputName.trim()) return;
    if (mode === 'creating') {
      createTrip(inputName);
      showToast('已新建行程');
    } else if (mode === 'renaming' && activeTrip) {
      renameTrip(activeTrip.id, inputName);
      showToast('已更新行程名称');
    }
    setInputName('');
    setMode('idle');
  };

  return (
    <header className="shrink-0 border-b border-slate-200 bg-white">
      {/* 顶栏品牌与收起按钮 */}
      <div className="flex items-center justify-between bg-gradient-to-r from-slate-900 via-blue-950 to-slate-900 px-3.5 py-2.5 text-white">
        <div className="flex items-center gap-2">
          <div className="flex h-6 w-6 items-center justify-center rounded-lg bg-blue-500/20 text-blue-300 ring-1 ring-blue-400/30">
            <Compass className="h-4 w-4" />
          </div>
          <span className="text-[14px] font-bold tracking-tight">TripMap Copilot</span>
          {detectedAdapter && (
            <span className="rounded-full bg-white/15 px-2 py-0.5 text-[10px] font-medium text-blue-100">
              {detectedAdapter.displayName}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={toggleDrawerExpanded}
            className="rounded-lg p-1 text-slate-300 transition-colors hover:bg-white/10 hover:text-white"
            title={isDrawerExpanded ? '还原为 380px 侧边抽屉' : '放大为全景多列看板'}
          >
            {isDrawerExpanded ? (
              <Minimize2 className="h-4 w-4" />
            ) : (
              <Maximize2 className="h-4 w-4" />
            )}
          </button>

          <button
            type="button"
            onClick={() => setDrawerOpen(false)}
            className="rounded-lg p-1 text-slate-300 transition-colors hover:bg-white/10 hover:text-white"
            title="折叠收起为右侧悬浮球"
          >
            <PanelRightClose className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* 行程切换与动作栏 */}
      <div className="space-y-2 px-3 py-2">
        {mode === 'idle' ? (
          <div className="flex items-center gap-1.5">
            <select
              value={activeTrip?.id ?? ''}
              onChange={(e) => selectTrip(e.target.value)}
              className="min-w-0 flex-1 truncate rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[12px] font-semibold text-slate-800 focus:border-blue-500 focus:bg-white focus:outline-none"
            >
              {trips.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}（{t.days.length} 天 / {Object.keys(t.pois).length} 点）
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => {
                setInputName('');
                setMode('creating');
              }}
              className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100 hover:text-blue-600"
              title="新建行程"
            >
              <FolderPlus className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              onClick={() => {
                if (!activeTrip) return;
                setInputName(activeTrip.name);
                setMode('renaming');
              }}
              className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100 hover:text-blue-600"
              title="重命名当前行程"
            >
              <Pencil className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              onClick={() => {
                if (!activeTrip) return;
                if (window.confirm(`确定删除行程「${activeTrip.name}」吗？`)) {
                  deleteTrip(activeTrip.id);
                  showToast('行程已删除');
                }
              }}
              className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:border-red-200 hover:bg-red-50 hover:text-red-600"
              title="删除当前行程"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        ) : (
          <form onSubmit={handleConfirmName} className="flex items-center gap-1.5">
            <input
              type="text"
              value={inputName}
              onChange={(e) => setInputName(e.target.value)}
              placeholder={mode === 'creating' ? '输入新行程名称...' : '输入新名称...'}
              className="min-w-0 flex-1 rounded-lg border border-blue-400 bg-white px-2.5 py-1 text-[12px] text-slate-800 focus:outline-none"
              autoFocus
            />
            <button
              type="submit"
              className="rounded-lg bg-blue-600 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-blue-700"
            >
              保存
            </button>
            <button
              type="button"
              onClick={() => setMode('idle')}
              className="rounded-lg px-2 py-1 text-[11px] text-slate-500 hover:bg-slate-100"
            >
              取消
            </button>
          </form>
        )}

        {/* 出发日期设置条（自动顺延推算 Day 1..N 年月日） */}
        <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-200/80 bg-slate-50/70 px-2.5 py-1 text-[11px]">
          <span className="flex items-center gap-1.5 font-medium text-slate-600">
            <Calendar className="h-3.5 w-3.5 text-blue-600" />
            出发日期
          </span>
          <div className="flex items-center gap-1.5">
            <input
              type="date"
              value={activeTrip?.startDate ?? ''}
              onChange={(e) => setTripStartDate(e.target.value || undefined)}
              className="rounded border border-slate-200 bg-white px-1.5 py-0.5 text-[11px] font-medium text-slate-700 focus:border-blue-500 focus:outline-none"
            />
            {activeTrip?.startDate && (
              <button
                type="button"
                onClick={() => setTripStartDate(undefined)}
                className="text-[10px] text-slate-400 hover:text-slate-600"
                title="清除出发日期"
              >
                清除
              </button>
            )}
          </div>
        </div>

        {/* 动线防绕路 / 导出交付 / 导入 JSON / 加载示例 */}
        <div className="flex items-center justify-between gap-1 text-[11px]">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={onOpenTopologyModal}
              className="inline-flex items-center gap-1 rounded-md border border-indigo-200 bg-indigo-50 px-2 py-1 font-semibold text-indigo-700 hover:border-indigo-300 hover:bg-indigo-100/70"
            >
              <GitBranch className="h-3 w-3" />
              动线/防绕路
            </button>

            <button
              type="button"
              onClick={onOpenExportModal}
              className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-2 py-1 font-semibold text-blue-700 hover:border-blue-300 hover:bg-blue-100/70"
            >
              <Share2 className="h-3 w-3" />
              导出/路书
            </button>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 font-medium text-slate-600 hover:border-slate-300 hover:bg-slate-50"
            >
              <Upload className="h-3 w-3" />
              导入
            </button>

            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              onChange={handleImportFile}
              className="hidden"
            />
          </div>

          <button
            type="button"
            onClick={() => {
              loadSampleTrips();
              showToast('已加载示例行程（东京 / 杭州），你的行程不受影响');
            }}
            className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            title="追加内置示例行程，不会覆盖你已有的行程"
          >
            <Sparkles className="h-3 w-3" />
            示例
          </button>
        </div>

        {toast && (
          <div
            className={`rounded-lg px-2.5 py-1 text-[11px] font-medium ${
              toast.isError
                ? 'bg-red-50 text-red-700 border border-red-200'
                : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
            }`}
          >
            {toast.text}
          </div>
        )}
      </div>
    </header>
  );
};
