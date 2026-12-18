# TripMap Copilot

跨平台、零 API 费用的多日旅游路线规划浏览器插件（支持 **Google Maps**、**高德地图**、**百度地图**）。

## 核心特性（Milestone 1 & 2）
- **零付费 API**：绝不引入付费地图 SDK/Key，路线查询均通过各平台免费官方 Web URI 跳转协议，内置 `WGS-84 / GCJ-02 / BD-09` 纯前端高精度互转。
- **Shadow DOM 无侵入抽屉**：基于 WXT `createShadowRootUi` 将 `380px` 侧边抽屉与宿主页面样式完全隔离（Tailwind 全量 `rem -> px` 防宿主缩放污染），支持收起为右侧悬浮球，不遮挡或阻塞地图平移缩放。
- **多日拖拽看板**：基于 `Zustand` + `chrome.storage.local` + `@dnd-kit`，支持多套行程切换、待选池、`Day 1..N` 增删、同日与跨天拖拽排序、内联备注、相邻景点「查换乘 / 耗时」胶囊、JSON 导入/导出；首次打开提供干净的空白行程，也可点击顶栏「示例」一键体验东京 / 杭州路线。
- **MV3 / MV2 双模构建**：一套源码同时产出 Chrome/Edge MV3 安装包与国内 360 浏览器 MV2 安装包。

## 本地开发与构建

```bash
# 安装依赖
npm install

# 开发模式（热更新）
npm run dev

# 构建 Chrome / Microsoft Edge (MV3) 扩展包 -> .output/chrome-mv3
npm run build

# 构建 360 浏览器兼容 (MV2) 扩展包 -> .output/chrome-mv2
npm run build:mv2

# 生成商店提审 ZIP 压缩包（Chrome Web Store / Edge Add-ons 共用）
npm run zip

# 生成 MV2 提审 ZIP 压缩包（360 扩展中心等）
npm run zip:mv2
```

## 商店上架资料（`store/`）
- [STORE_LISTING.md](./store/STORE_LISTING.md)：中英双语商店详情文案、权限申请理由、隐私表单勾选指南与审核员测试说明。
- [PRIVACY_POLICY.md](./store/PRIVACY_POLICY.md) / [privacy-policy.html](./store/privacy-policy.html)：中英双语隐私权政策（可直接部署至 GitHub Pages 或 Notion 公开页获取 URL）。
- `store/assets/`：300×300 / 512×512 商店徽标、440×280 Chrome 小宣传图及 5 张 1280×800 标准商店截图。

## 在 Microsoft Edge 中加载验收
1. 打开 Edge 地址栏输入 `edge://extensions/`，开启左下角 **「开发人员模式」**。
2. 点击 **「加载解压缩的扩展」**，选择本目录下的 `.output/chrome-mv3` 文件夹。
3. 打开以下任一地图网站即可在右侧看到展开的 **TripMap Copilot** 抽屉与内置演示行程：
   - Google Maps: `https://www.google.com/maps`
   - 高德地图: `https://ditu.amap.com`
   - 百度地图: `https://map.baidu.com`
