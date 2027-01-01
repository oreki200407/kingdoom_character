# 《亡國之戰》

《亡國之戰》官網：角色關係圖、世界地圖與角色檔案，一個純前端的靜態網站。只用 HTML、CSS 與原生 JavaScript（ES Modules），沒有建置步驟、沒有後端，也不需要安裝任何套件就能瀏覽。

## 網站有什麼

- **角色關係圖**：拖曳平移、滾輪或雙指縮放。點人物會在右下角開啟資訊卡，查看介紹與關係連線；再點同一個人物、點空白處或按 Esc 即可取消選取。
- **世界地圖**：以 `public/world_map.webp` 為底圖，標出人物所在位置。縮放至 160% 以上會從種族色點變成圓形頭貼；點標記同樣會開啟資訊卡。地圖上的資訊卡固定跟隨地圖自己的目前年份且為唯讀；編輯模式下，工具列第二列會列出未定位人物，最左側圖示開關切換「放置／刪除」模式，刪除模式會隱藏人物清單，點擊已放置標記即可把人物移出地圖（角色與連線保留）。
- **年份與時間線**：關係圖與世界地圖各自記住自己的目前年份（畫布左上角切換），互不影響。人物的身分、陣營、介紹、年齡、登場狀態存在單一「各年份變動」清單（每筆以年份為主體，可選圖表年份或自填年號／年份）；圖片另以年份圖片組獨立管理，指定年份缺圖時取最近的圖片組（距離相同取較新）。清單中離目前年份最近的一筆自動視為「預設」底稿，其他年份依時間先後套用有填寫的欄位。關係圖資訊卡另有「目前」與該角色自訂年份的分頁；切換只影響卡片，不改變目前年份、關係圖或世界地圖。
- **編輯模式**（限桌機，寬度超過 650px）：不用登入，直接新增、修改、刪除人物、連線、陣營方框、陣營、種族與圖表年份。手機版為唯讀。
- **編輯面板**：右上角「編輯模式：ON／OFF」按鈕附狀態燈，點擊開啟面板；標題列開關切換編輯模式，成員／陣營／種族／方框／圖表年份五個分頁直接列出各類資料，底部是未匯出變更指示、「新增」按鈕與「匯出 JSON」（需開啟編輯模式後才可新增與編輯）。
- **圖片預覽**：資訊卡的大頭貼可點擊開啟預覽（滑鼠移入會顯示全螢幕圖示）；全身照（同時放三視圖）欄位保留給角色檔案分頁使用。
- **使用說明**：標題與分頁之間的資訊圖示會開啟多頁圖解說明。

## 編輯與保存流程

編輯模式採「本機草稿 + 手動匯出」：修改會立即反映在畫面上，但不會自動寫回 repo。

1. 按右上角「編輯模式」開啟面板，打開標題列開關開始修改，修改會即時暫存在瀏覽器的 `localStorage`。
2. 關閉編輯模式只會收起工具，草稿仍然保留，可以隨時再進來繼續改。
3. 完成後在編輯面板按「匯出 JSON」，瀏覽器會下載合併後的 `modification.json`。
4. 在 repo 根目錄執行 `npm run split`，把它驗證後寫回 `data/` 資料夾；也可以直接指定下載檔路徑：

    ```powershell
    npm run split -- C:/Users/你/Downloads/modification.json
    ```

5. 提交 `data/` 的變更並重新部署（本機伺服器直接重新整理即可）。

> 有未匯出的變更時，關閉或重新整理頁面會先跳出警告；成功匯出後就會回到「沒有未匯出的變更」。每個訪客的修改都只留在自己的瀏覽器裡，只有寫回 repo 的 `data/` 才會改變網站內容。

## 資料放在哪裡

資料都在 `data/`，全部是純文字 JSON，沒有二進位格式。網站啟動時會把這八個檔案合併成一份文件（`KingdomDocument`，也就是以前 `modification.json` 的內容）。

| 檔案                   | 內容                                          |
| ---------------------- | --------------------------------------------- |
| `data/document.json`   | 文件版本（`schemaVersion`）與關係類型顏色     |
| `data/fallbacks.json`  | 刪除時改歸的 fallback 陣營／種族識別碼        |
| `data/nodes.json`      | 人物                                          |
| `data/edges.json`      | 人物之間的關係連線                            |
| `data/years.json`      | 圖表年份                                      |
| `data/panels.json`     | 陣營方框                                      |
| `data/factions.json`   | 陣營                                          |
| `data/races.json`      | 種族                                          |

想小幅手動修改文字或座標，直接編輯對應的 JSON 檔再重新整理就好。

<details>
<summary><strong>資料格式重點（欄位與代號）</strong></summary>

- **人物（`nodes`）**：`id`、`name`、`race`、關係圖座標 `x`／`y`，以及可選填的 `mapX`／`mapY`（世界地圖座標，0–802，需成對出現）、`birthYear`／`deathYear`（故事年份）。`changes` 是各年份變動（至少一筆，依年份排序），每筆 `{ id, era, year, globalYearId?, age?, role?, note?, faction, hidden? }`；`faction` 必填，`globalYearId` 代表連到圖表年份。`images` 是年份圖片組，每筆 `{ id, era, year, globalYearId?, image?, fullBodyImage? }`，與 `changes` 分開管理。人物不再有獨立的預設身分／陣營／介紹／圖片欄位。
- **關係（`edges`）**：`id`、`from`／`to`（人物 ID）、`label`、`type`（`family`、`hierarchy`、`bond`、`deal`、`conflict`、`identity`）、`curve`、`both`，以及可選的自訂端點 `anchorFrom`／`anchorTo`。可選填 `fromYear`／`toYear` 限制關係存在的年份，並用 `timeline` 變更描述或類型。
- **年份（`years`）**：圖表年份 `{ id, era, year }`，依年份由早到晚排列且不可重複，至少要有一個年份。人物的自訂年份直接存在 `changes`／`images` 裡（沒有 `globalYearId` 或年號年份與所有圖表年份不同者），不會新增圖表年份。
- **方框（`panels`）**：標題、副標、位置、大小與配色。
- **陣營／種族（`factions`、`races`）**：`id`、`name`、`colors`（`fill`、`stroke`、`text`）；人物的 `faction`／`race` 參照這些 ID。刪除時改歸的 fallback 陣營／種族識別碼由 `fallbacks.json` 設定（`{ faction, race }`，預設為 `neutral` 與 `unknown`），對應的項目不可刪除。
- **`relationColors`**：六種關係類型的線條顏色（`#RRGGBB`）。

更完整的欄位定義見 `js/core/types.js` 的 JSDoc 型別，驗證規則在 `js/data/model.js`。

</details>

<details>
<summary><strong>人物圖片規則（檔名、路徑與缺圖處理）</strong></summary>

- 大頭貼放在 `public/character/avatar/`，全身照／三視圖放在 `public/character/full_body/`。
- `data/nodes.json` 存的是相對路徑（例如 `./public/character/avatar/tim-1827.webp`）。圖片以年份分組存在人物的 `images`，可在人物編輯視窗的「圖片」區塊新增多組；命名慣例為「人物-年份」加上副檔名（例如大頭貼 `tim-1827.webp`、全身照 `tim-1827.png`），存檔時只填檔名會自動補上目錄；外部圖片網址也可以直接使用。
- 某年份沒有對應圖片時，大頭貼與全身照各自取離該年最近的一組，距離相同時取較新的那組。
- 找不到圖片時會退回顯示名字首字。
- 尚未出生的人物不會出現；已故人物仍留在關係圖（頭貼轉灰階、連線保留），但不會顯示在世界地圖上。姓名與種族不隨年份改變。

</details>

## 本機預覽

需要用 HTTP 伺服器開啟（直接雙擊 `index.html` 會被瀏覽器的 `file://` 限制擋住 ES Modules 與 `fetch`）：

```powershell
python -m http.server 8080
```

然後打開 http://localhost:8080/ 。執行網站不需要 `npm install`、建置或環境變數。

## 開發

需要 Node.js；`npm install` 只會安裝開發用的 TypeScript（僅用於型別檢查，不會編譯或輸出檔案）。

```powershell
npm install
npm run typecheck
npm test
```

- `npm run typecheck`：用 `tsc --noEmit` 檢查 `.js` 檔內的 JSDoc 型別。
- `npm test`：執行 `tests/` 下的 `node:test` 測試。
- `npm run split -- <路徑>`：把匯出的 `modification.json` 驗證後拆寫回 `data/`。

`node_modules/` 已列入 `.gitignore`，不需要也不應部署或提交。

<details>
<summary><strong>專案結構</strong></summary>

```
index.html、styles.css   頁面骨架與全部樣式
js/app.js                進入點
js/core/                 共用基礎：常數、型別、狀態、DOM 參照、圖示、圖片、跳脫輔助
js/data/                 資料模型、localStorage 草稿、store
js/views/                關係圖、世界地圖與繪圖計算
js/ui/                   畫面繪製、資訊卡、對話框、表單、編輯器、列表、刪除確認
data/                    網站資料（八個 JSON 檔）
public/                  世界地圖底圖、Logo 與人物圖片
tools/split-data.mjs     npm run split 的指令碼
tests/                   model／forms／images 的單元測試
```

各模組的詳細職責見 `docs/architecture.md`。

</details>

<details>
<summary><strong>CI 與分支設定（維護者）</strong></summary>

- 對 `main` 開 pull request 時，`.github/workflows/check.yml` 會執行 `npm ci`、`npm run typecheck`、`npm test`（檢查名稱 `Type Check & Test`）。
- 合併到 `main` 後，`.github/workflows/static.yml` 會自動部署到 GitHub Pages。
- 建議 repo 擁有者在 GitHub 設定：
  - Settings → General → **Automatically delete head branches**：合併後自動刪除來源分支。
  - Rules → Rulesets：為 `main` 加上規則，要求透過 pull request 合併，並把 `Type Check & Test` 設為 required status check。

</details>

## 部署

把 `index.html`、`styles.css`、`js/`、`data/`、`favicon.svg` 與 `public/` 放到任何靜態主機（GitHub Pages、Cloudflare Pages、Nginx 等）。所有路徑都是相對路徑，放在網域根目錄或子路徑都可運作。`node_modules/`、`tests/`、`tools/`、`package*.json` 與 `tsconfig.json` 不需要部署。

## 瀏覽器需求

需要支援 ES Modules、原生 `<dialog>` 與 `structuredClone` 的現代瀏覽器（近年的 Chrome、Edge、Firefox、Safari）。
