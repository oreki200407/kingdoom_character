# 技術棧演進備忘：前端框架與 TypeScript

> 2026-12-31 討論紀錄。結論：**目前維持 vanilla JS + JSDoc `checkJs`，不引入框架、不轉 TS。**
> 兩者都綁在同一個決策點上——「引入 build step」時一次到位。這份文件只記錄判斷依據與觸發條件，不是待辦清單。

## 現況快照

| 項目 | 現況 |
| --- | --- |
| JS | ~10.5k 行（`editors.js` 1.8k、`model.js` 1.8k、`graph.js`/`map.js` 各 ~0.9k） |
| CSS | ~6.4k 行（`styles.css`） |
| 頁面 | 單一 `index.html`，無路由，無後端 |
| 資料 | `data/*.json` 合計 ~35 KB |
| 型別 | `tsconfig.json` `strict` + `checkJs`；共享形狀在 `js/core/types.js` |
| 部署 | 無 build step，`static.yml` 直接發佈 `main`；本機 `python -m http.server` |
| 分層 | `model.js` 純函式邏輯；`graph.js`/`map.js`/`geometry.js` 命令式 canvas/SVG 手勢與座標 |

## 前端框架

**結論：現在不換。**

- 框架最有價值的場景（路由／多頁、深層元件狀態同步、元件庫互動原語）目前都不存在或已被原生方案解決。
- `store.js` 已扮演極簡響應式層；痛點集中在 `editors.js` / `managers.js` / `dialogs.js` 的手動 re-render。
- `graph.js` / `map.js` / `geometry.js` 的命令式繪製與手勢，換框架反而變差；`model.js` 與框架無關。**即使未來引入框架，這幾塊仍保持 vanilla。**
- 成本：違反「No frameworks」invariant、需導入 build step 與部署改造、10k 行重寫。

### 觸發條件（任一成立即認真評估）

1. **出現真正的路由需求**：如角色個人頁獨立 URL、可分享連結、多頁共用狀態（`character-page-plan.md` 的 `character.html` 是最自然的決策點）。
2. **編輯器失控**：`editors.js` + `managers.js` + `dialogs.js` 超過 ~3.5k 行，或出現跨面板不同步的手動 re-render bug。
3. **多個貢獻者**（> 2 人）：re-render 紀律靠個人自覺維持不住。
4. **狀態從「一棵文件 + 少量 UI 狀態」變成多個互相耦合的即時子視圖**。

留意：**資料量變大不算觸發條件**——那是效能問題，用增量渲染／快取解決，不必換框架。

### 若採用：漸進式 islands

- 不大爆炸重寫：保留 `model.js`、`core/*`、`views/geometry.js` 及 graph/map 核心為 vanilla 模組，框架只包新區塊（角色頁、或重寫後的編輯器），經 `store.js` 邊界銜接。
- 選型偏輕：Preact + htm 或 Lit / Web Components（符合 vendored 靜態檔精神），不用 React/Next 全餐。
- 前提：先改 AGENTS.md invariant，並把 build step 加進 CI 與 Pages 部署。

## TypeScript

**結論：現在不單獨轉 TS。**

- `strict` + `checkJs` 已拿到 TS 約 8 成安全價值（型別錯誤、null 檢查、形狀不符今天就會被 `npm run typecheck` 擋下）；剩下的是語法舒適度與重構 rename 安全。
- 瀏覽器不吃 `.ts`，沒有 build step 時只能全有或全無：需 build、改部署、調整 `node --test`，並產生 ~10.5k 行機械式大 diff。
- 一旦有 build step（Vite/esbuild），可逐檔漸進（`.ts` import `.js`），成本大幅下降。

### 觸發條件

- **與框架決策同步上 TS（首選）**：build step 反正要導入，多出的成本趨近於零。
- 無框架時獨立觸發點：
  - JSDoc 出現大量 `@type {any}` 逃生門、複雜 `@typedef` 匯入或泛型寫不下去；
  - 有新的真人貢獻者加入；
  - 需要與外部資料契約（目前無後端，不適用）。

### 不換 TS 的低成本強化

- 可在 `tsconfig` 試 `noUncheckedIndexedAccess`、`noImplicitReturns` 等更嚴選項。
- 維持 `js/core/types.js` 為唯一型別來源，新模組補齊 `@typedef`，為未來遷移鋪路。

## 共用決策點

要把「**引入 build step**」當成單一決策：要嘛維持現狀，要嘛 **框架 + TS + Vite 一起**在一輪裡做。只轉 TS 不轉框架，除非上述獨立觸發點真的出現。
