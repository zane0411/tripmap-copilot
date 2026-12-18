# TripMap Copilot 商店上架填报指南与现成文案

本目录包含 Chrome Web Store、Microsoft Edge 外接程序商店及 360 扩展中心上架所需的全套资料，直接复制粘贴即可完成提审。

---

## 一、打包产物对照表

| 目标商店 | 上传文件 | 费用 | 审核周期参考 |
|---|---|---|---|
| **Chrome Web Store** | `.output/tripmap-copilot-0.2.1-chrome.zip` | 一次性 $5 注册费 | 通常 1–3 个工作日 |
| **Microsoft Edge Add-ons** | `.output/tripmap-copilot-0.2.1-chrome.zip`（与 Chrome 共用同一包） | **免费** | 通常 2–7 个工作日 |
| **360 扩展中心（可选）** | `.output/tripmap-copilot-0.2.1-chrome-mv2.zip`（`npm run zip:mv2`） | 免费（需实名） | 视平台审核进度 |

### 美术与截图素材清单（位于 `store/assets/`）
- 插件内置图标：`src/public/icon/16.png`、`32.png`、`48.png`、`128.png`（已自动打入 zip 包）
- Edge 商店徽标：`store/assets/logo-300x300.png`（300×300 PNG）
- 高清备用徽标：`store/assets/logo-512x512.png`（512×512 PNG）
- Chrome 商店小宣传图（Small Promo Tile）：`store/assets/promo-small-440x280.png`（440×280 无透明通道 PNG）
- 商店详情页截图（1280×800 PNG）：位于 `store/assets/screenshots/`

---

## 二、商店详情页文案（直接复制）

### 1. 基本分类建议
- **主要类别（Category）**：
  - Chrome Web Store：`Workflow & Planning`（工作流与规划）或 `Travel` / `Lifestyle`
  - Edge Add-ons：`Productivity`（效率）或 `Lifestyle`（生活方式）
- **支持语言**：简体中文（`zh_CN`）、English（`en`，默认回退语言）

---

### 2. 中文商店详情（简体中文）

**名称**：`TripMap Copilot`

**简短描述（132 字以内，已写入 `_locales/zh_CN`）**：
> 零 API 费用的多日旅游行程看板与离线手机路书（适配 Google Maps™ / 高德 / 百度地图）

**详细说明（复制粘贴到商店“详细说明”框）**：
```text
在查地图时顺手排好每天的旅行路线——不用在地图网页、备忘录和表格之间来回切窗口。

TripMap Copilot 会在 Google Maps™、高德地图和百度地图右侧注入一个轻量级悬浮行程抽屉（Shadow DOM 样式隔离，不遮挡地图缩放与拖拽），帮你把零散的收藏地点整理成清晰的多日路线。

【核心功能】
• 跨平台一键采点：浏览 Google Maps、高德地图或百度地图时，一键将当前查看的景点/餐厅/酒店收入「待选池」或指定日期，内置 WGS-84 / GCJ-02 / BD-09 坐标系纯前端互转。
• 多日拖拽看板：支持多套行程管理、出发日期自动顺延推算（Day 1..N）、同日排序与跨天拖拽、时间段安排与内联备注，还支持一键展开「全景多列看板」。
• 相邻景点查换乘：自动串联上下游景点，一键跳转当前地图官方路线页查询公交/驾车/步行耗时，并支持将耗时回填至行程胶囊。
• 动线拓扑与防绕路优化：可视化检测每天路线是否存在折返绕路，纯本地聚类与最近邻排序一键重排更顺路的日程（预览确认后才生效）。
• 多格式离线交付：支持一键导出「离线单文件 HTML 手机路书」（旅途中没网也能打开查看，点按钮直拉手机地图导航）、高清行程长图海报、Markdown 文档以及 JSON 完整备份/导入。
• 内置示例行程：点击顶栏「示例」即可加载东京 / 杭州示例路线快速体验，不会覆盖你已有的行程。

【隐私与安全承诺】
• 100% 纯本地存储：无需注册账号，无任何后端服务器，不接入任何统计或追踪代码。所有行程仅保存在你浏览器的本地存储（chrome.storage.local）中。

免责声明：Google Maps™ 是 Google LLC 的商标。高德地图、百度地图分别为其各自权利人的商标。本扩展为独立第三方工具，与上述地图服务商无隶属或背书关系。
```

---

### 3. English Store Listing

**Name**: `TripMap Copilot`

**Short Description (max 132 chars, included in `_locales/en`)**:
> Multi-day trip planner on Google Maps™, Amap & Baidu Maps: drag-and-drop itinerary board, transit lookup, offline trip book.

**Detailed Description**:
```text
Plan your multi-day travel itinerary right next to the map — without juggling tabs, spreadsheets, and notes.

TripMap Copilot adds a lightweight, collapsible Shadow DOM drawer to Google Maps™, Amap (高德地图), and Baidu Maps (百度地图), turning scattered map pins into an organized day-by-day travel plan.

KEY FEATURES
• One-Click Place Capture: Save places you are viewing on Google Maps, Amap, or Baidu Maps straight into your Unassigned Pool or Day 1..N, with built-in offline coordinate conversion (WGS-84 / GCJ-02 / BD-09).
• Multi-Day Drag-and-Drop Board: Manage multiple trips, auto-calculate dates from your departure date, drag cards across days, add visit times and inline notes, or expand into a full panoramic multi-column Kanban view.
• Point-to-Point Transit Capsules: Open official transit/driving/walking directions between consecutive stops with one click and record travel durations right between cards.
• Route Topology & Anti-Backtrack Optimizer: Visually inspect daily route geometry, detect detours, and optimize stop order locally before applying changes.
• Offline Mobile Trip Book & Exports: Export a self-contained offline HTML mobile trip book (works without internet and deep-links to map navigation), shareable itinerary poster image, Markdown notes, or full JSON backup.

PRIVACY FIRST
• Interface language: Simplified Chinese (store listing available in English and Chinese).
• 100% Local Storage: No account required, zero backend servers, zero analytics or tracking. All itinerary data stays exclusively on your device inside chrome.storage.local.

Disclaimer: Google Maps™ is a trademark of Google LLC. TripMap Copilot is an independent extension and is not affiliated with or endorsed by Google, Amap, or Baidu.
```

---

## 三、Chrome / Edge「隐私权规范」后台表单填报答案

审核最容易卡在权限理由填写不清，按下面现成答案逐项粘贴即可：

### 1. 单一用途说明（Single Purpose Description）
- **中文**：在支持的地图网站（Google Maps、高德地图、百度地图）侧边提供本地多日旅游行程规划看板与离线手机路书导出功能。
- **English**: Provides a local multi-day travel itinerary Kanban board and offline trip book exporter alongside supported map websites (Google Maps, Amap, and Baidu Maps).

### 2. 各权限申请理由（Permission Justifications）

- **`storage` 权限理由**：
  > Used exclusively to save the user's travel itineraries, saved places, notes, and UI drawer preferences locally on their own device via `chrome.storage.local`. No data is sent to any external server.  
  > （仅用于通过 `chrome.storage.local` 在用户本机持久化保存旅游行程、地点备注及抽屉折叠状态，不向任何外部服务器发送数据。）

- **主机权限 / Content Script Matches 理由**（`google.com/maps*`、`ditu.amap.com/*`、`www.amap.com/*`、`map.baidu.com/*`）：
  > Required to inject the isolated Shadow DOM itinerary planning drawer on supported map websites (Google Maps, Amap, and Baidu Maps) and allow the user to capture the currently viewed map place into their local itinerary with one click. The extension does not run on any other websites.  
  > （用于在支持的地图网站上注入 Shadow DOM 隔离的行程规划抽屉，并在用户主动点击时读取当前查看的地图地点加入本地行程，不会在任何其他网站运行。）

- **是否使用远程代码（Remote Code）**：
  - 选择 **否（No, I am not using Remote code）**。所有脚本均由 WXT / Vite 在构建时静态打包在扩展包内，无任何外部 `<script>`、`eval()` 或远程模块加载。

### 3. 数据使用披露勾选（Data Usage Checkboxes）
- 数据类别勾选（保守披露，避免「实际行为与披露不符」被拒）：
  - **网站内容（Website content）：勾选**。理由：内容脚本会在本地读取地图页面上的地点名称、地址与路线耗时文字。
  - **位置（Location）：勾选**。理由：行程中保存了用户收藏地点的经纬度（非用户自身 GPS，但保守起见一并披露）。
  - 其余（个人身份、健康、财务、身份验证、个人通讯、网页浏览记录、用户活动）：**不勾选**。
  - Chrome 官方 FAQ 明确：即使数据只在本地处理/存储、不上传服务器，也需要披露。之前建议的「全部不勾选」存在被拒风险，已更正。
- 三个合规承诺复选框（不出售数据、不用于无关用途、不用于信用评估）：**全部勾选同意**。

---

## 四、如何获取免费「隐私政策 URL」

Chrome Web Store 与 Edge 商店均接受托管在 GitHub Pages 或公开页面的隐私政策链接，二选一即可（2 分钟搞定）：

1. **方式 A（推荐 · GitHub Pages）**：
   - 将本项目推到 GitHub 仓库（若仓库为私有，可单独建一个公开小仓库放 `store/privacy-policy.html`，重命名为 `index.html`）。
   - 在仓库 `Settings -> Pages` 开启 GitHub Pages，获得形如 `https://<你的用户名>.github.io/<仓库名>/privacy-policy.html` 的 HTTPS 链接，填入商店后台的 **Privacy Policy URL**。
2. **方式 B（Notion 公开页）**：
   - 将 `store/PRIVACY_POLICY.md` 的内容粘贴到一个新建的 Notion 页面，右上角点击 `Share -> Publish to web`，复制生成的公开链接填入商店后台即可。

---

## 五、给审核员的测试说明（Notes for Reviewers，强烈建议填写）

在 Edge Partner Center 与 Chrome 提审页都有“测试说明 / Notes for Reviewer”输入框，贴入以下说明可以显著加快过审速度：

```text
How to test TripMap Copilot:
1. Open https://www.google.com/maps (or https://ditu.amap.com / https://map.baidu.com).
2. The TripMap Copilot itinerary drawer appears on the right side of the map page (rendered inside an isolated Shadow DOM; can be collapsed into a floating button).
3. Click "示例" (Sample) in the top toolbar to load sample Tokyo/Hangzhou itineraries, or search any place on the map and click "+ 待选池" to capture it into your itinerary.
4. Drag place cards across days, click "动线/防绕路" to inspect route topology, or click "导出/路书" to export an offline HTML trip book / poster / JSON backup.
5. No login, API key, or external network request is required; all data is stored strictly locally in chrome.storage.local.
```
