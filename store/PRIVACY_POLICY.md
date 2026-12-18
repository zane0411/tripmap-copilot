# TripMap Copilot 隐私权政策 / Privacy Policy

**生效日期 / Effective Date:** 2026-12-17  
**适用产品 / Product:** TripMap Copilot 浏览器扩展（Chrome / Microsoft Edge / Chromium 内核浏览器）

---

## 中文版

### 1. 核心承诺：零服务器、纯本地存储
TripMap Copilot **不拥有、不运营任何后端服务器，也不接入任何第三方统计、广告或遥测 SDK**。你创建的全部旅游行程、地点收藏、备注、出发日期及换乘耗时记录，**100% 仅保存在你当前浏览器的本地存储（`chrome.storage.local`）中**，绝不会自动上传或传输至开发者及任何第三方。

### 2. 我们处理的数据及用途
1. **你主动创建的行程数据**：包括行程名称、日程安排、地点名称/地址/经纬度、备注、换乘记录。这些数据仅存储在你本机浏览器的 `chrome.storage.local` 中，用于在你下次打开地图网页时恢复行程看板。
2. **当前地图网页的地点信息（仅在支持的地图域名下）**：在 Google Maps、高德地图或百度地图页面上，内容脚本会在浏览器本地读取当前页面展示的地点名称、地址、URL 中的坐标参数以及路线耗时摘要，用于在抽屉中提示「当前浏览地点」。只有当你主动点击「加入待选池 / 加入某天」等按钮时，这些信息才会写入你本机的行程列表。插件不会记录或保存你的浏览历史，也不会在上述地图网站以外的任何页面运行。
3. **导入与导出文件**：当你主动点击导出（JSON 备份、Markdown、离线 HTML 手机路书、长图海报）或导入 JSON 时，所有文件均在浏览器本地生成或解析，不经过任何远程服务器。

### 3. 权限最小化说明
- `storage`：唯一申请的浏览器扩展权限，仅用于在本机持久化保存你的旅游行程数据。
- **主机访问范围（Content Scripts）**：仅匹配 Google Maps（`google.com/maps*` 等区域域名）、高德地图（`ditu.amap.com` / `www.amap.com`）和百度地图（`map.baidu.com`），用于渲染右侧行程抽屉并辅助提取当前查看的地点。插件无法访问任何其他网站。

### 4. 第三方网站跳转
当你点击插件中的「查换乘」或地点定位链接时，浏览器会直接打开对应官方地图网站（Google Maps、高德地图或百度地图）的标准网页链接。跳转后你在该地图网站上的操作受对应地图服务商自身的隐私政策约束。

### 5. 数据删除与控制权
你拥有对本地数据的完全控制权：
- 可随时在插件内删除任意地点或整套行程；
- 卸载 TripMap Copilot 扩展程序时，浏览器会自动彻底清除 `chrome.storage.local` 中保存的全部行程数据。

### 6. 联系方式
如对本隐私权政策有任何疑问，请通过扩展商店详情页公示的支持邮箱或项目主页与开发者联系。

---

## English Version

### 1. Core Commitment: Zero Servers, 100% Local Storage
TripMap Copilot **does not operate any backend servers and does not include any analytics, tracking, advertising, or telemetry SDKs**. All travel itineraries, saved places, notes, dates, and transit records you create are stored **exclusively on your own device using your browser's local extension storage (`chrome.storage.local`)**. None of your data is ever transmitted to the developer or any third party.

### 2. Data Processed & Purpose
1. **User-Created Itinerary Data**: Trip names, day schedules, place names/addresses/coordinates, notes, and transit durations. Stored strictly locally in `chrome.storage.local` to persist your itinerary board across sessions.
2. **Active Map Page Place Details (Supported Map Sites Only)**: On supported map websites (Google Maps, Amap, or Baidu Maps), the content script locally reads the currently displayed place title, address, URL coordinates, and route duration summary to show a "current place" hint in the drawer. This information is saved to your itinerary only when you actively click an add button. We never record, store, or transmit your browsing history, and the extension does not run on any other website.
3. **Local Exports & Imports**: JSON backups, Markdown files, offline HTML trip books, and itinerary poster images are generated and parsed entirely offline inside your browser.

### 3. Permissions Justification
- `storage`: The sole extension permission requested, used exclusively to save your itineraries locally on your device.
- **Host Matches (Content Scripts)**: Restricted strictly to Google Maps (`google.com/maps*` regional domains), Amap (`ditu.amap.com`, `www.amap.com`), and Baidu Maps (`map.baidu.com`) to render the Shadow DOM itinerary drawer and assist with one-click place capture. The extension has zero access to other websites.

### 4. External Map Links
Clicking transit lookup or place navigation buttons opens official web URLs of Google Maps, Amap, or Baidu Maps in your browser. Your interaction with those map websites is governed by their respective privacy policies.

### 5. Data Retention & Deletion
You retain full control over your data at all times. You may delete individual places or entire trips within the extension UI, or uninstall TripMap Copilot to automatically purge all local extension storage from your browser.

### 6. Contact
If you have any questions regarding this Privacy Policy, please contact the developer via the support email or repository URL listed on the browser extension store page.
