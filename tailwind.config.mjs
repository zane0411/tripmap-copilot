import defaultTheme from 'tailwindcss/defaultTheme';

/**
 * 将 Tailwind 默认的 rem 单位递归转换为 px（1rem = 16px）
 * 彻底杜绝宿主地图页面（如百度/高德修改 html font-size）导致 Shadow DOM 内 UI 缩放错乱
 */
function remToPx(input) {
  if (input == null) return input;
  if (typeof input === 'string') {
    return input.replace(/(-?\d*\.?\d+)rem/g, (_, val) => `${parseFloat(val) * 16}px`);
  }
  if (Array.isArray(input)) {
    return input.map(remToPx);
  }
  if (typeof input === 'object') {
    const out = {};
    for (const [key, value] of Object.entries(input)) {
      out[key] = remToPx(value);
    }
    return out;
  }
  return input;
}

/** @type {import('tailwindcss').Config} */
export default {
  content: ['./src/**/*.{ts,tsx,html}'],
  theme: {
    spacing: remToPx(defaultTheme.spacing),
    fontSize: remToPx(defaultTheme.fontSize),
    borderRadius: remToPx(defaultTheme.borderRadius),
    lineHeight: remToPx(defaultTheme.lineHeight),
    maxWidth: ({ theme, breakpoints }) => ({
      ...remToPx(defaultTheme.maxWidth({ theme, breakpoints })),
    }),
    extend: {},
  },
  plugins: [],
};
