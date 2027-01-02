# 官網化規劃：全站視覺統一・Hash 路由・Landing Page

> 2027-01-02 討論定案。視覺細節以 **UI mockup 審核** 為準；實作從新 session 依本規格進行。

## 已定案決策

| 項目 | 決定 |
| --- | --- |
| 路由架構 | 單頁 App ＋ **Hash 路由**（`#/...`）。GitHub Pages 專案子路徑與本機 `python -m http.server` 零設定可用，不破壞深層連結。 |
| 首頁主視覺 | **編輯排版風**：書名襯線大字＋聖曆年份＋地圖／紙紋＋編號入口列，不用照片主視覺。 |
| 預設主題 | **亮色紙面**；深色「夜舞台」保留、可切換（現況預設深色，需翻轉）。 |
| 編輯入口 | **只在網址開啟**：`?edit` query（如 `?edit#/graph`）。公開導覽列不出現編輯按鈕。 |
| 流程門檻 | **先做 UI mockup → 用戶看過 → 定案 → 才動手改碼**（避免 token 浪費在反覆對齊）。 |

## 0. 流程（Mockup-first）

- **Phase 0（先做）Mockup**：單一自我包含的靜態 HTML（純 HTML/CSS、不接資料與 JS），放 `.claude/mockups/`（gitignored）或以 Artifact 連結給用戶看；含：
  - landing 首頁全頁（明／暗兩主題）
  - 共用殼層：導覽列、工具列、年份層
  - 元件皮膚：資訊卡、對話框、編輯器欄位（改造前後對照）
  - 用戶審核、批評、迭代；定案的 token／元件規則回寫本文件，才進 Phase 1。
- **Phase 1 視覺統一**：設計 token 落地＋殼層與各元件皮膚，不改功能邏輯。
- **Phase 2 Hash 路由＋landing＋`?edit` 入口**。
- **Phase 3 打磨驗證**：`verify-ui`（390／768／1440、兩主題、reduced-motion）、`npm run typecheck`、`npm test`。
- 每個 Phase 一個獨立 PR／session；一個 session 只做一個 Phase。

## 1. 視覺方向：「戰記編集」紙面系統（mockup 基準草案）

**Thesis**：網站是一本可以互動的戰記編年史——暖紙、墨字、朱砂印章作唯一強調色，立繪陳列在夜舞台。

**參考系**：日本文庫／檔案印刷（岩波文庫、筑摩書房）、戰記編年史抄本（欄線、朱印、年份領頭）、瑞士編輯格線（細線、不對稱左欄）、博物館圖錄（夜舞台上的展品＋紙面展籤）。

**為何不是 AI 套路**：暖紙＋明體是角色檔案（`.cv-*`）既有的設計語言，不是模板預設；辨識度來自 14px 點陣紙紋、朱砂、細線編年與真實的陣營／種族資料色。

### 1.1 Tokens（草案）

亮色「紙面」（預設）：

| Token | 值 | 用途 |
| --- | --- | --- |
| `--paper` / `--panel` / `--canvas` | `#f3ecdc` / `#f8f2e5` / `#efe7d5` | 紙底／面板／畫布 |
| `--stage` | `#0b0a09` | 立繪舞台 |
| `--ink` / `--ink-soft` / `--muted` / `--faint` | `#1f1a14` / `#3b342a` / `#6f6557` / `#978c7b` | 墨色階 |
| `--rule` / `--rule-strong` | `#cfc3ab` / `#a8987a` | 細線／強線 |
| `--accent` / `--accent-hover` / `--accent-ink` | `#a33024` / `#842419` / `#f8f2e5` | 朱砂印章色（僅用於介面強調，不用於資料） |
| `--success` / `--warn` / danger | `#3d6b46` / `#9a6b1e` / `#a33024` | 語意色 |

深色「夜舞台」（`body.dark`）：

| Token | 值 |
| --- | --- |
| `--paper` / `--panel` / `--canvas` / `--stage` | `#12100d` / `#1a1713` / `#100e0b` / `#0a0908` |
| `--ink` / `--ink-soft` / `--muted` / `--faint` | `#ece4d3` / `#cfc5b1` / `#9a907e` / `#6d6456` |
| `--rule` / `--rule-strong` | `#3a332a` / `#5a5042` |
| `--accent` / `--accent-ink` | `#d0574a` / `#12100d` |
| `--success` / `--warn` / `--danger` | `#7fbc8e` / `#dbb066` / `#e07268` |

- 質感：紙面 14px 點陣紙紋（`rgba(31,26,20,.10)`／深色 `rgba(236,228,211,.06)`）；畫布 24px 細方格線（6% ink／5% paper）。除此之外不用其他花紋或漸層。
- 線寬：1px `--rule` 日常細線；2px ink 區段線；3px 朱砂僅限 active 標記。不得更粗。
- 圓角：面板、卡片、輸入框、按鈕、分頁、對話框、徽章一律 **0**；微小 chip 最多 2px；圓形只限圓點、開關、頭像、拖曳把手。**與既有 `indicator-dropdown-standard`（pill trigger＋active-bar menu）衝突：預設改為方角指示線下拉，mockup 定案。**
- 層次：平面優先；浮層（對話框、toast、資訊卡）只用唯一陰影配方：`0 14px 36px rgba(20,15,10,.18), 0 0 0 1px var(--rule-strong)`（深色 `0 18px 44px rgba(0,0,0,.55), 0 0 0 1px var(--rule-strong)`）。
- 資料色（`faction` / `race` 色）：只作點綴——4px 左線、名牌底、底線、6px 色條、地圖標記；不做大面積色塊或玻璃染色。亮色混合 88% 墨、深色混合 62% 白以保對比。朱砂只屬於介面 chrome，不屬於資料。

### 1.2 字體與字級（系統字為主，不加外部字體）

- `--font-serif`: `"Noto Serif TC", "Songti TC", "PMingLiU", "Source Han Serif TC", "Times New Roman", Georgia, serif`
- `--font-sans`: `system-ui, -apple-system, "Segoe UI", "Noto Sans TC", "PingFang TC", "Microsoft JhengHei", sans-serif`（移除 Inter 優先）
- `--font-mono`: `ui-monospace, "Cascadia Mono", Consolas, monospace`（ID、座標）
- 角色：明體＝標題、展示字、年份數字、敘事文字、對話框標題、卡片人名；無襯線＝介面 chrome、按鈕、表單、表格、工具列；等寬＝ID 與座標。
- 字級：Hero `clamp(64px, 10vw, 148px)` serif 900／0.06em／LH 0.9；Eyebrow 10.5px sans 700／0.28em 全大寫；區段 h2 `clamp(26px, 3vw, 38px)` serif 700；角色名 `clamp(44px, 5.2vw, 82px)` serif 900；正文 15px serif 400／LH 1.8；UI 13px sans 500；Metadata 11.5px sans 600／0.06em；數字 `tabular-nums`。

### 1.3 版面與招牌裝置

- 12 欄格線、最大寬 1280px、32–48px 溝槽；不對稱 45/55、5/7 分割（沿用 `.cv-page`）。
- 編號區段「01／人物關係」型式；細線分隔的列，不是卡片堆。
- 年份保持左側垂直軌（`.year-layer` 位置不變），明體大數字、方形 active 色塊。
- 每個視圖只留一個大膽元素：landing＝放大的「亡國之戰」字標壓半出血世界地圖；關係圖＝圖本身；地圖＝地圖；角色檔案＝資料色名牌；對話框＝安靜。
- Landing hero 線框：

```
┌────────────────────────────────────────────────────────────┐
│ [logo] 亡國之戰  首頁 角色檔案 世界地圖 關係圖   說明 ◐ WEBTOON │ 細線
├────────────────────────────────────────────────────────────┤
│ 聖曆 1827                              CHRONICLE  VOL.01   │
│ ═══════════════════════════════════════════════════════════│ 2px ink
│  亡國之戰                                  ┌─────────────┐ │
│  ▌劇情圖表  (朱砂 6px 色條)                 │ world_map   │ │
│  CHRONICLE OF A FALLEN KINGDOM             │ ink 疊印     │ │
│                                            │ 右側 52%     │ │
│  ▸ 01  人物關係圖                           │             │ │
│  ▸ 02  世界地圖                             └─────────────┘ │
│  ▸ 03  角色檔案                                             │
├────────────────────────────────────────────────────────────┤
│ 聖曆1827 · 王國編年          WEBTOON ↗                      │
└────────────────────────────────────────────────────────────┘
```

- 世界地圖以 `mix-blend-mode: multiply` 作 ~20% 墨洗（亮色）／反轉 12% 紙洗（深色）；入口是編號文字列＋細線頂框＋hover 底線，不是卡片。

### 1.4 元件改造對照

- **導覽列**：紙面條、1px 墨底線、平面方形 logo（無陰影）、文字分頁＋active 3px 朱砂底線；「編輯模式 ON」方角朱砂框按鈕、OFF 為安靜文字；主題切換只留圖示。
- **工具列**：直接坐在紙上，無浮動白條與圓角；群組用細線分隔；搜尋框 1px 底線；關係篩選＝方角 toggle tag，active 填墨。
- **年份層**：方形堆疊明體年份分頁，細線框，active＝墨色塊＋紙色數字，無陰影。
- **資訊卡**：紙面＋點陣紙紋、1px `--rule-strong` 框、0 圓角、明體人名、陣營標籤 4px 色線；唯一浮層陰影。
- **對話框／編輯器**：同 token 安靜下來——`--panel` 紙面、1px 墨框、平面標題列＋2px 底線、底線式分頁列、方角 1px 框輸入（focus＝2px 強調底線，無光暈）、平面按鈕（primary＝墨填、danger＝朱砂框）；遮罩純色 `rgba(31,26,20,.5)`（深色 `rgba(0,0,0,.65)`），無模糊。
- **預覽視窗**：chrome 用紙面 token，舞台 `--stage` 滿版；縮放工具改方角平面按鈕。
- **地圖畫布**：`--canvas` 紙＋24px 細方格線；邊標籤紙色標籤＋1px 框。**關係圖畫布**：`--canvas`＋14px 點陣；陣營方框＝1px 資料色框＋6% 淡洗、方角；邊緣把手方角。
- **使用說明／README**：紙面頁面、01–05 編號 eyebrow、細線圖解。

### 1.5 反「AI 塑膠感」禁用清單

1. 表面不用 CSS 漸層（點陣是唯一重複紋理；SVG 圖解可用平塗色帶，不用光暈）。
2. 不用 `backdrop-filter` 模糊或半透明玻璃面板；遮罩是純色。
3. 分頁、按鈕、輸入框、chip 不做 999px 膠囊；只有圓點／開關／頭像圓。
4. 卡片、工具列、按鈕、輸入框靜止時無投影。
5. 不用冷板岩色、不用 `#fff`／`#000` 底、不用粉彩圖示底磚、不用漸層文字、不用置中行銷式 hero。
6. 每個視口最多一個朱砂填色；不做多彩狀態 chip。
7. Material Icons 保留（ligature、20px、`currentColor`、方形無底磚）；不用 emoji 或裸 Unicode 符號。
8. 不加說明段落，標籤簡短繁中。

### 1.6 動態

只用現有 `js/core/motion.js`（原生 WAAPI，不用 GSAP）。

- 每個視圖一次編排好的進場：eyebrow 細線畫開（`scaleX` 0→1，300ms）、標題上浮 12px＋淡入（500ms）、入口列交錯 50ms。
- 時長 180–550ms，緩動 `cubic-bezier(0.22, 0.61, 0.36, 1)`。
- 互動只改色／底線／邊框（≤140ms），不位移、不縮放、不變陰影；年份切換 140ms 淡入淡出，不滑動；對話框 160ms 淡入＋上浮 6px。
- `prefers-reduced-motion: reduce`：全部 0 時長、直接到終態。

## 2. 路由與頁面結構

### 2.1 路由表

節點 ID 是 27 個兩位大寫 ASCII 碼（如 `TM`、`HW`、`RM`），本身 URL-safe，不加 slug 層；連結用 `encodeURIComponent()`，比對大小寫不敏感並正規化為儲存 ID。

| Hash | 狀態映射 | `document.title` |
| --- | --- | --- |
| `#/` | 首頁 landing（`activeView: "home"`） | 《亡國之戰》．劇情圖表 |
| `#/characters` | `activeView: "characters"`，`characterId: null`（一覽） | 角色檔案｜《亡國之戰》 |
| `#/characters/:id` | `characterId = id`（須存在） | {name}｜角色檔案｜《亡國之戰》 |
| `#/map` | `activeView: "map"` | 世界地圖｜《亡國之戰》 |
| `#/graph` | `activeView: "graph"` | 關係圖｜《亡國之戰》 |

- 未知 hash → `replaceState` 回 `#/`；未知角色 ID → `replaceState` 回 `#/characters`；`?edit` 保留。未知路由不推入歷史。
- 深層連結：boot 先載入文件，再套用路由，最後才第一次 fit；`#/characters/TM` 直接渲染詳情；`#/graph`／`#/map` 先讓 `syncViewUi` 顯示視圖再 `graph.update(..., {fit:true})`。
- 返回鍵：只監聽 `hashchange`；連結用 `<a href="#/...">`。套用路由時同時設定 `activeView` 與 `characterId`（`setActiveView()` 同視圖會提早 return）。資訊卡「角色檔案」連結、角色軌／翻頁／方向鍵都同步推入歷史（Back 回上一位角色）；「返回一覽」→ `#/characters`；一覽→詳情沿用 `setActiveView("characters", {keepCharacter: true})`。
- `body` class：`view-home`／`view-graph`／`view-map`／`view-characters` 四選一（取代現有切換）。`view-home` 隱藏工具列、年份層、資訊卡、畫布提示；landing 讓頁面滾動（關係圖／地圖維持全視口殼層）；換路由滾回頂端。
- 只留記憶體、不進 URL：`graphYearId`、`mapYearId`、`cardYearByNode`、`characterYearKey`、`selectedId`、搜尋字、`activeFilters`。目前只有 `year-1827`，重新載入回首年即可。

### 2.2 編輯入口（`?edit`）

- 形式：`/kingdoom_character/?edit#/graph`、`?edit#/characters/TM`；不佔用 hash 路由，hash 導覽時自動保留，分享時刪掉 query 即恢復公開。
- boot 時 `editOptIn = new URLSearchParams(location.search).has("edit")`。
- `#edit-menu-toggle` 只有 `editOptIn` 才顯示；有 `?edit` 且桌機：照現況還原已存 session 並進入編輯模式；沒有 `?edit`：忽略草稿但不清除，隱藏按鈕。
- 手機維持唯讀：有 `?edit` 也不自動進編輯，點擊顯示 toast「手機版不支援編輯，請到電腦版編輯」；跨到行動寬度仍退出編輯。`pagehide` 只在編輯 session 啟用時清草稿。

### 2.3 導覽列、頁尾、使用說明

- 標題列：logo → `#/`｜首頁（`#/`）· 角色檔案（`#/characters`）· 世界地圖（`#/map`）· 關係圖（`#/graph`）｜使用說明（對話框）· 主題切換（圖示，亮色預設時顯示切換到深色）· WEBTOON 外部連結（`target="_blank" rel="noopener"`）· 編輯模式（僅 `?edit`）。
- 真正的 `<a>` 連結、`aria-current="page"`（`#/characters` 與 `#/characters/:id` 皆算 active）；移除 tablist 方向鍵循環邏輯。
- 手機（<650px）：兩列——第一列 logo＋圖示動作（使用說明、主題、WEBTOON），第二列橫向可捲的路由連結（沿用現有 `.view-tabs` 模式）；不做漢堡選單；觸控目標 44px。
- 使用說明維持現有 `#info-dialog` 對話框，不佔路由（短幫助，非可分享目的地）；每次開啟重置到第 1 頁。
- 頁尾：「《亡國之戰》．劇情圖表」＋連結：角色檔案／世界地圖／關係圖／使用說明／WEBTOON 連載。

## 3. Landing 內容藍圖

素材：`public/kingdom_logo.png` 作字標；`public/world_map.webp` 作淡墨／等高線紙洗；系統明體、細線與留白；不用外部字體，不用照片主視覺；深色主題同樣成立。

1. **Hero**：eyebrow「聖曆1827年」；大標「亡國之戰」；副標「人物、關係與世界的劇情資料庫」。簡介：「布利茲與克里格對立，戰爭的陰影仍在。少年提姆被派往西北部礦坑，準備精英騎士團的測試；一枚寶石，牽動政府、家族、傭兵與黑市的盤算。」CTA：「翻開角色檔案」→ `#/characters`；「查看世界地圖」→ `#/map`；文字連結「先看關係圖」→ `#/graph`。
2. **數字帶**（即時由文件計算，不寫死）：人物數、關係數、已標記地圖數、起始年份（目前 27 位人物／38 條關係／起始 聖曆1827年）。
3. **入口列 01–03**（文字列非卡片）：
   - 01 角色檔案——「依陣營分組的人物一覽；立繪、能力雷達與關聯人物。」
   - 02 世界地圖——「在地圖上找出人物位置，點選標記查看角色。」
   - 03 關係圖——「家族、上下關係、羈絆、衝突與交易，一線看清。」
4. **精選人物**：只用**磁碟上確實存在**立繪檔案的三位——提姆（`TM`）、霍華德（`HW`）、雷蒙（`RM`），用 avatar webp（約 55KB），不用 fullBody PNG（單張 2.4–2.6MB）：
   - 提姆｜主角——「沃爾特之子、安娜的弟弟；被派往西北部礦坑，目標是加入精英騎士團。」
   - 霍華德｜鐵匠鋪主人——「曾上過戰場的克里格人；指導提姆劍術，並保護他。」
   - 雷蒙｜邊境偵察團團長——「奉沃爾特之命調查克里格人。」
   各連到 `#/characters/TM`、`/HW`、`/RM`。
5. **陣營帶**（取自文件，略過「中立」「測試」）：布利茲政府、沃爾特家族、西北部礦坑、諾娃傭兵團、馬庫斯陣營、鼠窩、克里格國、西格爾國，各附資料色色票；caption「聖曆1827年．陣營一覽」。
6. **收尾帶**：淡世界地圖，句「世界不只一張關係圖。」＋連結 世界地圖／關係圖；頁尾。

## 4. 實作接觸點（Phase 2）

- 新增：`js/core/router.js`（parse／serialize／normalize、`startRouter`、`navigate`、`titleFor`）、`js/views/landing.js`（`renderLanding(doc)` 填數字、陣營、精選人物）。
- 修改：`js/core/state.js`（`ViewKind` 加 `"home"`；預設 `activeView: "home"`；`initialTheme()` 預設 light）、`js/core/types.js`（ViewKind 型別）、`index.html`（移除寫死 `body.dark`、標題列 nav 重寫、新增 `#landing-view` 與頁尾、主題標籤）、`js/ui/render.js`（`syncViewUi` 的 home／body class、隱藏工具列年份層資訊卡、nav active 狀態）、`js/data/store.js`（路由感知的視圖／角色轉換）、`js/app.js`（boot 載入後先套路由再 fit、`hashchange`、移除分頁方向鍵、`?edit` 控制按鈕與 session 還原、行動 toast）、`js/views/character-list.js` 與 `js/ui/profile-card.js`（開角色／返回／翻頁同步 hash、防重入）、`styles.css`（`.view-home`、landing 樣式、兩主題、手機）。

## 5. 風險與注意

- **立繪素材**：目前磁碟上只有 TM／HW／RM 三位的立繪檔；`nodes.json` 另有許多指向不存在檔案的圖片路徑（現況既有）。landing 只使用已驗證存在的素材；logo PNG 1.6MB（6934×2367）只重用一次、加尺寸與 `decoding="async"`，不要在 hero 重複載入。
- `setActiveView()` 同視圖提早 return：路由套用要同時設定 `characterId`。
- 預設主題翻轉：移除 `index.html:13` 寫死 `body.dark`、`js/core/state.js:95` `initialTheme()` 改預設 light；確認主題切換按鈕文字／icon 同步。
- 草稿還原（`js/app.js:213–219` 現況會自動進編輯模式）不可在沒有 `?edit` 的公開 URL 洩漏編輯入口。
- 既有 `indicator-dropdown-standard`（pill trigger）與 0 圓角政策的衝突，在 mockup 階段定案。
- 使用說明投影片內容（`index.html` 內嵌 HTML/SVG）需要另外一輪套用新 token（可放 Phase 3 或另開 PR）。
- 既有行為不可退步：地圖唯讀資訊卡、年份互不影響、編輯草稿／未匯出指示、手機唯讀、reduced-motion。

## 6. 本地設計 Skills（`.claude/skills/`，gitignored，不進 repo）

- **frontend-design**（anthropics/skills，Apache-2.0，SKILL.md 9.4KB）——設計方向、字體與反模板預設指引；做 mockup 與 Phase 1 前先讀。
- **unslop**（heydamir/unslop，CC-BY-4.0，含 `references/cjk.md` 中文排版參考）——`/unslop audit|polish` 反 AI 感檢查與修正。
- 略過：impeccable（需 Rust 引擎二進位）、hallmark（6.9MB＋puppeteer）、taste-skill（114MB）。既有 `ui-ux-pro-max`、`ui-styling`、`verify-ui` 保留。
