import { Compass } from 'lucide-react';
import React, { useState } from 'react';
import { useActiveTrip, useTripStore } from '../store/useTripStore';
import { ContextActionBar } from './ContextActionBar';
import { ExportShareModal } from './ExportShareModal';
import { KanbanBoard } from './KanbanBoard';
import { QuickAddPlaceForm } from './QuickAddPlaceForm';
import { RouteTopologyModal } from './RouteTopologyModal';
import { TripHeader } from './TripHeader';

interface FloatingDrawerProps {
  portalContainer: HTMLElement | null;
}

export const FloatingDrawer: React.FC<FloatingDrawerProps> = ({ portalContainer }) => {
  const isDrawerOpen = useTripStore((s) => s.isDrawerOpen);
  const isDrawerExpanded = useTripStore((s) => s.isDrawerExpanded);
  const setDrawerOpen = useTripStore((s) => s.setDrawerOpen);
  const activeTrip = useActiveTrip();
  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [topologyModalOpen, setTopologyModalOpen] = useState(false);

  const totalPoiCount = activeTrip ? Object.keys(activeTrip.pois).length : 0;

  /**
   * 阻止抽屉内的键盘快捷键与滚轮事件冒泡至宿主地图页面
   * 避免在备注框打字或滚动看板时误触发底层地图缩放/平移/搜索快捷键
   */
  const stopHostPropagation = (e: React.SyntheticEvent) => {
    e.stopPropagation();
  };

  if (!isDrawerOpen) {
    return (
      <div
        className="pointer-events-auto fixed right-4 top-24 z-[2147483640]"
        onKeyDown={stopHostPropagation}
      >
        <button
          type="button"
          onClick={() => setDrawerOpen(true)}
          className="group relative flex h-12 w-12 items-center justify-center rounded-full bg-gradient-to-br from-blue-600 to-indigo-700 text-white shadow-lg shadow-blue-900/30 ring-2 ring-white transition-transform hover:scale-105 active:scale-95"
          title="展开 TripMap Copilot 行程规划抽屉"
        >
          <Compass className="h-6 w-6 transition-transform duration-300 group-hover:rotate-45" />
          {totalPoiCount > 0 && (
            <span className="absolute -left-1 -top-1 flex h-5 min-w-[20px] items-center justify-center rounded-full bg-amber-500 px-1 text-[10px] font-bold text-white shadow">
              {totalPoiCount}
            </span>
          )}
        </button>
      </div>
    );
  }

  return (
    <aside
      onKeyDown={stopHostPropagation}
      onKeyUp={stopHostPropagation}
      onKeyPress={stopHostPropagation}
      onWheel={stopHostPropagation}
      className={`pointer-events-auto fixed bottom-0 right-0 top-0 z-[2147483640] flex flex-col overflow-hidden border-l border-slate-200/90 bg-slate-100/95 text-slate-800 shadow-2xl backdrop-blur-md transition-[width] duration-200 ease-out ${
        isDrawerExpanded ? 'w-[min(94vw,1180px)]' : 'w-[380px]'
      }`}
    >
      <TripHeader
        onOpenExportModal={() => {
          setTopologyModalOpen(false);
          setExportModalOpen(true);
        }}
        onOpenTopologyModal={() => {
          setExportModalOpen(false);
          setTopologyModalOpen(true);
        }}
      />

      <ContextActionBar />

      {activeTrip && <QuickAddPlaceForm days={activeTrip.days} />}

      <KanbanBoard portalContainer={portalContainer} isExpanded={isDrawerExpanded} />

      <RouteTopologyModal
        isOpen={topologyModalOpen}
        onClose={() => setTopologyModalOpen(false)}
      />

      <ExportShareModal
        isOpen={exportModalOpen}
        onClose={() => setExportModalOpen(false)}
      />

      <footer className="shrink-0 border-t border-slate-200/80 bg-white px-3 py-1.5 text-center text-[10px] text-slate-400">
        零 API 费用 · Google Maps™ 一键书签排期 · 离线手机路书交付
      </footer>
    </aside>
  );
};
