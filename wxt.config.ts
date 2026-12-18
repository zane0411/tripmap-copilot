import { defineConfig } from 'wxt';

export default defineConfig({
  modules: ['@wxt-dev/module-react'],
  srcDir: 'src',
  // 关闭压缩混淆，保持产物可读，便于 Chrome 应用商店人工与自动化审核（规避可读性 / 权限误判）
  vite: () => ({
    build: { minify: false },
  }),
  manifest: {
    // 名称与描述走 public/_locales 多语言（en 为默认回退，zh_CN 为简体中文）
    name: '__MSG_extName__',
    description: '__MSG_extDescription__',
    default_locale: 'en',
    version: '0.2.1',
    permissions: ['storage'],
    icons: {
      16: 'icon/16.png',
      32: 'icon/32.png',
      48: 'icon/48.png',
      128: 'icon/128.png',
    },
  },
});
