import React, { useState } from 'react';
import { FloatingDrawer } from '../../components/FloatingDrawer';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

class DrawerErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || '界面渲染遇到意外异常',
    };
  }

  override componentDidCatch(error: Error) {
    console.error('[TripMap Copilot] UI ErrorBoundary caught:', error);
  }

  override render() {
    if (this.state.hasError) {
      return (
        <aside className="pointer-events-auto fixed bottom-0 right-0 top-0 z-[2147483640] flex w-[380px] flex-col items-center justify-center border-l border-slate-200 bg-white p-6 text-center text-slate-800 shadow-2xl">
          <div className="mb-2 text-[14px] font-bold text-slate-900">
            TripMap Copilot 遇到短暂异常
          </div>
          <p className="mb-4 text-[12px] text-slate-500">{this.state.message}</p>
          <button
            type="button"
            onClick={() => this.setState({ hasError: false, message: '' })}
            className="rounded-lg bg-blue-600 px-4 py-1.5 text-[12px] font-semibold text-white hover:bg-blue-700"
          >
            恢复插件界面
          </button>
        </aside>
      );
    }
    return this.props.children;
  }
}

export const App: React.FC = () => {
  const [portalRoot, setPortalRoot] = useState<HTMLDivElement | null>(null);

  return (
    <div
      ref={setPortalRoot}
      className="pointer-events-none fixed inset-0 z-[2147483640] font-sans text-slate-800 antialiased"
    >
      <DrawerErrorBoundary>
        <FloatingDrawer portalContainer={portalRoot} />
      </DrawerErrorBoundary>
    </div>
  );
};

export default App;
