import { chromeLocalStateStorage } from '../store/chromeStorage';
import type { TransitMode } from '../types/trip';

const PENDING_AMAP_ROUTE_KEY = 'tripmap_pending_amap_route_v1';
const TTL_MS = 30_000;

export interface PendingAmapRoute {
  fromName: string;
  toName: string;
  mode: TransitMode;
  createdAt: number;
}

export async function savePendingAmapRoute(
  fromName: string,
  toName: string,
  mode: TransitMode,
): Promise<void> {
  const payload: PendingAmapRoute = {
    fromName: fromName.trim(),
    toName: toName.trim(),
    mode,
    createdAt: Date.now(),
  };
  await chromeLocalStateStorage.setItem(
    PENDING_AMAP_ROUTE_KEY,
    JSON.stringify(payload),
  );
}

const sleep = (ms: number) => new Promise((r) => window.setTimeout(r, ms));

/**
 * 通过原生 focus + execCommand('insertText') 模拟真实用户输入，
 * 确保高德 Ant Design / React 路线输入框稳定触发联想下拉请求。
 */
function triggerReactInputChange(input: HTMLInputElement, value: string): void {
  input.click();
  input.focus();
  input.select();

  let inserted = false;
  try {
    inserted = document.execCommand('insertText', false, value);
  } catch {
    inserted = false;
  }

  if (!inserted) {
    const setter = Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value',
    )?.set;
    if (setter) {
      setter.call(input, value);
    } else {
      input.value = value;
    }
    const tracker = (
      input as unknown as { _valueTracker?: { setValue: (v: string) => void } }
    )._valueTracker;
    if (tracker) {
      tracker.setValue('');
    }
    input.dispatchEvent(
      new InputEvent('input', {
        inputType: 'insertText',
        data: value,
        bubbles: true,
        cancelable: true,
      }),
    );
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }
}

function waitForAmapDirInputs(timeoutMs = 12_000): Promise<{
  fromInput: HTMLInputElement;
  toInput: HTMLInputElement;
} | null> {
  return new Promise((resolve) => {
    const start = Date.now();
    const timer = window.setInterval(() => {
      const fromInput = document.querySelector<HTMLInputElement>(
        'input[placeholder="请输入起点"]',
      );
      const toInput = document.querySelector<HTMLInputElement>(
        'input[placeholder="请输入终点"]',
      );
      if (fromInput && toInput) {
        window.clearInterval(timer);
        resolve({ fromInput, toInput });
        return;
      }
      if (Date.now() - start >= timeoutMs) {
        window.clearInterval(timer);
        resolve(null);
      }
    }, 200);
  });
}

/**
 * 等待高德联想建议列表出现，并自动点击第一条匹配的 POI 选项
 */
function waitAndPickFirstSuggestion(
  keyword: string,
  timeoutMs = 4_000,
): Promise<boolean> {
  return new Promise((resolve) => {
    const start = Date.now();
    const firstWord = keyword.slice(0, 2);

    const timer = window.setInterval(() => {
      const items = Array.from(
        document.querySelectorAll<HTMLElement>('[class*="suggestionItem"]'),
      ).filter((el) => {
        const rect = el.getBoundingClientRect();
        return rect.width > 80 && rect.height > 15 && (el.innerText || '').trim().length > 0;
      });

      if (items.length > 0) {
        const matched =
          items.find((el) => (el.innerText || '').includes(firstWord)) ?? items[0];
        window.clearInterval(timer);
        matched.click();
        resolve(true);
        return;
      }

      if (Date.now() - start >= timeoutMs) {
        window.clearInterval(timer);
        resolve(false);
      }
    }, 200);
  });
}

/**
 * 若当前处于高德路线规划页且存在 30 秒内待填充的路线任务，
 * 自动将起终点填入输入框并点选联想首项触发自动算路
 */
export async function consumePendingAmapRouteIfOnDirPage(): Promise<void> {
  const host = window.location.hostname.toLowerCase();
  const path = window.location.pathname;
  if (
    (host !== 'ditu.amap.com' && host !== 'www.amap.com') ||
    (!path.startsWith('/dir') && !path.startsWith('/ssr/dir'))
  ) {
    return;
  }

  const raw = await chromeLocalStateStorage.getItem(PENDING_AMAP_ROUTE_KEY);
  if (!raw) return;

  await chromeLocalStateStorage.removeItem(PENDING_AMAP_ROUTE_KEY);

  let task: PendingAmapRoute | null = null;
  try {
    task = JSON.parse(raw) as PendingAmapRoute;
  } catch {
    return;
  }
  if (!task || Date.now() - task.createdAt > TTL_MS) {
    return;
  }

  const inputs = await waitForAmapDirInputs();
  if (!inputs) return;

  // 等待 SSR hydration 与高德地图 JS 完全就绪，防止先填入的值被水合覆盖或未绑定联想事件
  await sleep(1400);

  // 1. 填入起点并自动选中第一条高德联想 POI（若首次未触发联想则重触发一次）
  triggerReactInputChange(inputs.fromInput, task.fromName);
  let pickedFrom = await waitAndPickFirstSuggestion(task.fromName, 2500);
  if (!pickedFrom) {
    inputs.fromInput.blur();
    await sleep(300);
    triggerReactInputChange(inputs.fromInput, task.fromName);
    pickedFrom = await waitAndPickFirstSuggestion(task.fromName, 3000);
  }
  await sleep(500);

  // 2. 填入终点并自动选中第一条高德联想 POI，触发高德自动算路
  const freshToInput =
    document.querySelector<HTMLInputElement>('input[placeholder="请输入终点"]') ??
    inputs.toInput;
  triggerReactInputChange(freshToInput, task.toName);
  let pickedTo = await waitAndPickFirstSuggestion(task.toName, 2500);
  if (!pickedTo) {
    freshToInput.blur();
    await sleep(300);
    triggerReactInputChange(freshToInput, task.toName);
    await waitAndPickFirstSuggestion(task.toName, 3000);
  }
}
