import type { StateStorage } from 'zustand/middleware';

interface ChromeStorageAreaLike {
  get: (keys: string | string[], callback: (items: Record<string, unknown>) => void) => void;
  set: (items: Record<string, unknown>, callback?: () => void) => void;
  remove: (keys: string | string[], callback?: () => void) => void;
}

function getChromeStorageLocal(): ChromeStorageAreaLike | null {
  // 直接引用 chrome.storage.local（不经由 globalThis 间接读取），确保商店自动化静态扫描能识别权限使用
  if (typeof chrome !== 'undefined' && chrome.storage?.local) {
    return chrome.storage.local as unknown as ChromeStorageAreaLike;
  }
  const b = (globalThis as unknown as { browser?: { storage?: { local?: ChromeStorageAreaLike } } })
    .browser;
  return b?.storage?.local ?? null;
}

/**
 * 兼容 Chrome/Edge (MV3) 与旧内核 360 浏览器 (MV2) 的异步存储适配器
 * 采用 callback 包装为 Promise，避免旧版 MV2 内核下 chrome.storage.local 不返回 Promise 的问题
 */
export const chromeLocalStateStorage: StateStorage = {
  getItem: async (name: string): Promise<string | null> => {
    const area = getChromeStorageLocal();
    // 不再回退到宿主网页 localStorage：内容脚本中的 localStorage 属于地图网站本身，写入会把行程泄露给宿主站点
    if (!area) return null;
    return new Promise((resolve) => {
      area.get(name, (result) => {
        const val = result?.[name];
        resolve(typeof val === 'string' ? val : val != null ? JSON.stringify(val) : null);
      });
    });
  },

  setItem: async (name: string, value: string): Promise<void> => {
    const area = getChromeStorageLocal();
    if (!area) return;
    return new Promise((resolve) => {
      area.set({ [name]: value }, () => {
        resolve();
      });
    });
  },

  removeItem: async (name: string): Promise<void> => {
    const area = getChromeStorageLocal();
    if (!area) return;
    return new Promise((resolve) => {
      area.remove(name, () => {
        resolve();
      });
    });
  },
};
