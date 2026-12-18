import React from 'react';
import ReactDOM from 'react-dom/client';
import { consumePendingAmapRouteIfOnDirPage } from '../../utils/amapRouteBridge';
import { App } from './App';
import './style.css';

export default defineContentScript({
  matches: [
    '*://*.google.com/maps*',
    '*://*.google.co.jp/maps*',
    '*://*.google.com.hk/maps*',
    '*://*.google.com.tw/maps*',
    '*://maps.google.com/*',
    '*://ditu.amap.com/*',
    '*://www.amap.com/*',
    '*://map.baidu.com/*',
  ],
  cssInjectionMode: 'ui',

  async main(ctx) {
    const ui = await createShadowRootUi(ctx, {
      name: 'tripmap-copilot-root',
      position: 'inline',
      anchor: 'body',
      append: 'last',
      onMount: (container) => {
        const wrapper = document.createElement('div');
        wrapper.id = 'tripmap-copilot-app';
        container.append(wrapper);

        const root = ReactDOM.createRoot(wrapper);
        root.render(
          <React.StrictMode>
            <App />
          </React.StrictMode>,
        );
        return root;
      },
      onRemove: (root) => {
        root?.unmount();
      },
    });

    ui.mount();
    void consumePendingAmapRouteIfOnDirPage();
  },
});
