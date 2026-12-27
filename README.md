# 《亡國之戰》．劇情圖表

《亡國之戰》的純前端劇情圖表（角色關係圖與世界地圖）。整站只用 HTML、CSS 與原生 JavaScript（ES Modules），**沒有 React、沒有建置步驟、沒有後端，也沒有任何執行期依賴套件**。

型別安全來自 `.js` 檔內的 JSDoc 註解與 `js/core/types.js` 的共用型別定義；`typescript` 只是開發時的型別檢查器（`tsc --noEmit`，不會編譯或輸出任何檔案）。網站部署方式完全不變，執行網站本身也不需要安裝任何套件。

網頁啟動時直接讀取 repo 中 `data/` 資料夾的 JSON 檔（啟動時合併成一份文件）。編輯模式的修改會即時暫存在瀏覽器的 `localStorage`；按「結束編輯」只會收起編輯工具，畫面上的修改與本機進度都會保留，再按一次即可繼續。手機版（寬度 650px 以下）不提供編輯功能，按「編輯模式」會提示請到電腦版編輯。完成後按「匯出 JSON」下載完整的 `modification.json`，在 repo 根目錄執行 `npm run split` 把它寫回 `data/` 資料夾，重新整理或重新部署後就是最新內容。只有在還有未匯出變更時關閉或重新整理頁面、並確認離開，才會丟棄本機進度。

## 功能

- **分頁**：頁面上方提供「角色關係圖」與「世界地圖」兩個同級分頁，共用角色資訊卡、編輯模式、主題切換與匯出 JSON。
- **關係圖**：拖曳空白處平移、滾輪縮放；點角色會在畫面右下角最上層顯示角色資訊卡（關係連線列表預設摺疊，點擊「關係連線」列即可展開），並聚焦該角色的相關連線。再點同一角色、點空白處、按 Esc 或關閉卡片即可取消篩選；「重設視野」只調整縮放與位置。關係類型篩選按鈕直接帶有對應的線條顏色，可同時複選多種類型，再按一次已選取的類型即可取消；沒有選取任何類型時顯示全部關係。篩選列沒有「全部關係」按鈕，種族色點列在篩選列最右側，說明文字放在頁首副標（「同族／身分」不提供篩選按鈕，但仍是有效的關係類型）。
- **世界地圖**：使用 `public/world_map.webp` 原始 802×802 像素尺寸，支援拖曳平移、滾輪與雙指縮放。縮小時以種族顏色圓點標示人物所在位置，放大至 160% 以上改為圓形人物頭貼（有圖片用大頭貼，沒有圖片顯示名字首字）；點選標記會開啟該人物的資訊卡。編輯模式可從地圖左上角的「未定位人物」清單點選人物後點擊地圖放置，也可直接拖曳已定位標記微調，或在人物編輯視窗填寫地圖座標；點選已定位人物後，資訊卡在編輯模式只顯示「從地圖移除」按鈕（角色關係圖分頁則是「編輯人物」，兩者不會同時出現），清除地圖座標並讓人物回到未定位清單，方便刪掉重放（人物本身與關係不會被刪除）。未填寫座標的人物不會顯示在地圖上。
- **年份與時間線**：全域年份讓同一批人物與連線在不同年份呈現不同狀態。每個年份由年號與年份數字組成（例如「聖曆1827年」），畫布左上角的直列年份圖層分頁只顯示精簡年份（例如「1827」，滑鼠停留可看完整年號，也可用方向鍵切換）；切換年份後，關係圖、世界地圖與角色資訊卡會套用該年份的人物狀態與連線；文件至少要保留一個顯示年份，沒有「全部年份」總覽選項，最後一個年份不可刪除。角色資訊卡上方也有與圖表分頁同樣形式的年份分頁（顯示「1827」「1830」等精簡年份，滑鼠停留可看完整年號，也可用方向鍵切換），和畫布左上角的年份分頁共用同一個目前年份：切換任一邊都會同步更新關係圖、世界地圖、資訊卡的大頭貼／身分／陣營／年齡／介紹／全身照與關係連線；切到人物尚未出生、已故或未登場的年份時，資訊卡會保持開啟並顯示狀態訊息。姓名與種族不隨年份切換（種族視為永久設定，劇情揭露變更時直接改基本資料），並顯示在名字旁。人物編輯視窗分為可各自摺疊的「基本資料」（識別碼、姓名、種族）、「預設資料」（身分、陣營、介紹與大頭貼／全身照）、「年份」與「關係圖」；「年份」內含可摺疊的「生命週期」、「年份變化」與「各年份預覽」，各分區與子區塊以獨立卡片與標題底色清楚區分。未出生的人物不出現；卒年後的人物仍會留在關係圖（頭貼轉灰階、連線保留），但不會出現在世界地圖，年齡由出生年換算（可手動覆寫），陣營、身分／職稱、介紹、大頭貼、全身照與出現狀態可設定「自某年起」改變，未填欄位沿用上一個變更點或年份預設值；座標不隨年份改變。連線編輯視窗可設定關係期間（起始／結束年份）與關係內容變更（描述、類型隨年改變），新連線預設自目前選定年份起生效。刪除年份前會先確認，並移除該年份開始的變更點、調整連線期間與刪除只屬於該年份的連線。
- **編輯模式**：不需登入，按「編輯模式」即可開啟或結束。結束編輯只會收起工具，修改仍留在畫面與 `localStorage`，可以隨時再進入編輯；編輯模式點角色同樣會開啟資訊卡，拖曳角色則只會移動位置。手機版（寬度 650px 以下）不提供編輯功能：按「編輯模式」會顯示「手機版不支援編輯，請到電腦版編輯」，既有的本機草稿會以唯讀方式還原，列表也只能查看。
- **角色與連線**：「角色關係圖」分頁的編輯模式可在資訊卡按「編輯人物」修改資料（「世界地圖」分頁改為顯示「從地圖移除」），展開「關係連線」後每列以單行顯示人物與關係，直接按右側的鉛筆（編輯）／垃圾桶（刪除）圖示，或按「新增連線」建立連線（新增連線自目前顯示年份起生效）。編輯模式可在畫布拖曳人物、連線端點與曲線控制點。資訊卡會在有圖片時顯示「查看全身照」（全身照欄位同時用來放三視圖），圖片預覽視窗可在大頭貼、全身照分頁間切換：大頭貼使用較小的緊湊視窗，全身照固定在較大的顯示區內並支援滾輪／雙指縮放、拖曳、雙擊快速放大與縮放按鈕；視窗背景採透明毛玻璃效果。卡片以年份分頁顯示各年份 profile，並在名字旁顯示種族徽章。
- **資料管理**：右上角「資料管理」下拉選單選擇「成員／陣營／種族／方框／年份」開啟對應列表。預覽時唯讀，編輯模式可新增、編輯、刪除。刪除仍有成員的陣營／種族時會先確認，受影響人物改歸「中立」／「未知」，這兩個預設項不可刪除；刪除人物會同時移除相關連線；刪除年份會先確認並清理該年份的變更點與連線設定。
- **陣營方框**：可新增、編輯標題／副標與配色；編輯模式可拖曳方框、拉四角縮放，雙擊方框也能開啟文字編輯。方框永遠位於連線與人物下層。
- **匯出 JSON**：唯一下載格式，檔名固定為 `modification.json`，內容包含人物座標（關係圖與世界地圖）、角色資料、連線、方框、陣營、種族與所有配色；下載後在 repo 執行 `npm run split` 即可拆回 `data/` 資料夾的資料檔。
- **說明**：「匯出 JSON」旁的資訊圖示會開啟多頁圖解說明視窗，以圖示與短句說明畫面總覽、角色資訊卡、編輯與保存、世界地圖、年份與時間線、人物圖片；可用「上一頁／下一頁」、頁碼圓點或方向鍵切換頁面（Home／End 跳到首尾頁）；資料格式等技術細節見本文件。
- **本機暫存與未匯出提示**：編輯期間會自動把草稿與上次匯出基準存進 `localStorage`；「有未匯出的變更」在結束編輯後仍會顯示。按「結束編輯」不會清除進度；當還有未匯出變更而嘗試關閉或重新整理頁面時，瀏覽器會先警告，確定離開才會清除本機草稿，下次開啟回到 repo 的 `data/` 資料檔。成功匯出後關閉頁面則不會警告。

> 編輯模式是公開的本機功能。任何訪客的修改都只留在他的瀏覽器裡（含 `localStorage` 草稿）；網站內容只會在有人匯出 JSON 並更新 repo 的 `data/` 資料檔後才會改變。

## 檔案

- `index.html`：頁面骨架。
- `styles.css`：全部樣式（含深色／淺色主題與響應式版面）。
- `js/app.js`：進入點；啟動 GraphView 與 MapView、載入資料、還原目前年份，以及工具列、搜尋、鍵盤與頁面生命週期的靜態事件綁定。
- `js/core/`：共用基礎設施與工具。
  - `js/core/constants.js`：共用常數、預設配色、圖片目錄與 `isRelationType()` 型別守衛。
  - `js/core/types.js`：JSDoc `@typedef` 共用型別定義（`KingdomDocument`、`CharacterNode`、`CharacterChange`、`EdgeChange`、`RelationEdge`、`Panel`、`Faction`、`Race`、`StoryYear`、`Colors` 等），只有型別、沒有執行期程式碼。
  - `js/core/state.js`：共用狀態、`graph`／`mapView` 參照、目前檢視年份 `activeYearId`、`snapshotOf` 與主題儲存鍵。
  - `js/core/dom.js`：頁面元素參照（找不到 id 會立即報錯）。
  - `js/core/html.js`：`esc()` HTML／SVG 跳脫輔助。
  - `js/core/icons.js`：Material Icons 內嵌 SVG 圖示（`icon()` 與靜態 HTML 的 `hydrateIcons()`），不載入外部字型或套件。
  - `js/core/images.js`：圖片網址版本參數與載入失敗記錄，避免預填但尚未放入的圖片在每次重繪時重複請求。
- `js/data/`：文件模型、草稿保存與 store。
  - `js/data/model.js`：文件驗證、新增／修改／刪除的資料操作（不直接改動原物件）、依年份解析人物狀態與變更點的 `viewDocument()` 等年份輔助函式，以及 `data/` 資料檔與完整文件互轉的 `DOCUMENT_DATA_FILES`／`combineDocument()`／`splitDocument()`。
  - `js/data/session.js`：`localStorage` 編輯進度草稿的讀取、暫存、排程、立即寫入與清除。
  - `js/data/store.js`：文件套用與重繪協調：`applyDoc`、`renderEverything`、`selectNode`、`refreshGraphOnly`、`setActiveView`、`setActiveYear`、`toggleEditMode`、`exportJson`。
- `js/views/`：畫布檢視與繪圖計算。
  - `js/views/graph.js`：SVG 圖面繪製、平移縮放、雙指縮放與畫布上的拖曳互動。
  - `js/views/map.js`：世界地圖檢視：人物標記（種族圓點／放大後的圓形頭貼）、平移縮放、雙指縮放、標記選取、編輯模式拖曳與未定位人物清單。
  - `js/views/geometry.js`：連線路徑、視野適配、拖曳門檻計算，以及圖面共用輔助函式（`round1`、`avatarInitial`、`clientPoint`）。
- `js/ui/`：介面繪製、對話框與編輯流程。
  - `js/ui/render.js`：主題與編輯模式介面、分頁／副標／工具列同步、關係篩選圖例、種族圖例、年份圖層分頁、`showToast` 與圖面狀態快照。
  - `js/ui/profile-card.js`：角色資訊卡繪製、各年份的 profile 與年份分頁（與畫布年份圖層同步）、名字旁的種族徽章、依分頁顯示的編輯操作（關係圖「編輯人物」／地圖「從地圖移除」）、可折疊的單行關係列表（編輯模式含鉛筆／垃圾桶圖示與新增連線按鈕）、操作按鈕事件與三點拖曳把手。
  - `js/ui/dialogs.js`：通用編輯對話框外殼（支援堆疊編輯對話框）、人物圖片預覽視窗（大頭貼／全身照分頁）與多頁說明對話框的翻頁操作。
  - `js/ui/forms.js`：表單欄位產生器與驗證。
  - `js/ui/editors.js`：人物、連線、方框、陣營、種族與年份編輯器；人物編輯器含可折疊分區的「基本資料／預設資料／年份／關係圖」，年份內含「生命週期／年份變化時間軸／各年份預覽」，連線編輯器含連線期間／內容變更欄位。
  - `js/ui/managers.js`：成員／陣營／種族／方框／年份列表對話框與列表操作。
  - `js/ui/actions.js`：新增人物／方框的輔助函式與刪除確認流程（人物、連線、陣營、種族、方框、年份）。
- `data/`：網站唯一資料來源，依類型拆分的 JSON 檔：`document.json`（`schemaVersion` 與 `relationColors`）、`years.json`、`factions.json`、`races.json`、`panels.json`、`nodes.json`、`edges.json`；網頁啟動時會平行讀取並合併成一份完整文件。
- `tools/split-data.mjs`：`npm run split` 的指令碼，把匯出的 `modification.json` 驗證後拆寫成 `data/` 下的各個資料檔（repo 根目錄的 `modification.json` 只是中繼檔，已列入 `.gitignore`）。
- `favicon.svg`：網站圖示。
- `public/character/`：人物圖片（`avatar/` 大頭貼、`full_body/` 全身照，也就是三視圖）；與網站一起由同一靜態主機提供，`data/nodes.json` 以 `./public/...` 相對路徑參照，不需連到外部圖床。
- `public/world_map.webp`：世界地圖底圖，原始尺寸 802×802 像素。
- `public/kingdom_logo.png`：頁首的《亡國之戰》Logo。
- `tests/model.test.js`：`model.js` 的單元測試（使用 Node 內建 `node:test`）。
- `tests/forms.test.js`：圖片路徑輔助函式與 `optionalNumber()`（`forms.js`）的單元測試。
- `tests/images.test.js`：圖片網址版本參數與載入失敗記錄（`images.js`）的單元測試。
- `package.json`、`package-lock.json`、`tsconfig.json`：僅供開發用的型別檢查與測試設定，網站執行不需要。
- `.github/workflows/check.yml`：PR 檢查（型別檢查與測試）；`.github/workflows/static.yml`：推送 `main` 後部署到 GitHub Pages。

## 本機預覽

需要透過 HTTP(S) 開啟（瀏覽器的 `file://` 限制會阻擋 ES Modules 與 `fetch`）。在 repo 根目錄執行任一靜態伺服器即可，例如：

```powershell
python -m http.server 8080
```

然後開啟 http://localhost:8080/ 。執行網站不需要 `npm install`、建置或環境變數。

### 型別檢查與測試（選用）

需要 Node.js；`npm install` 只會安裝開發用的 TypeScript：

```powershell
npm install
npm run typecheck
npm test
```

`npm run typecheck` 會用 `tsc --noEmit` 檢查 `.js` 檔裡的 JSDoc 型別，`npm test` 則執行 `tests/` 下的 `node:test` 測試。`node_modules/` 已列入 `.gitignore`，不需要也不應部署或提交。

### CI 與分支設定

- `.github/workflows/check.yml` 會在所有對 `main` 的 pull request（開啟、更新、重新開啟）執行 `npm ci`、`npm run typecheck` 與 `npm test`，任何一步失敗即視為檢查未通過。
- 合併到 `main` 後，`.github/workflows/static.yml` 會自動部署到 GitHub Pages。
- 建議 repo 擁有者在 GitHub 網頁開啟「Settings → General → Automatically delete head branches」（合併後自動刪除來源分支），並在「Rules → Rulesets」為 `main` 加上規則：要求透過 pull request 合併、required status check 選擇 `Type Check & Test`，避免未通過檢查的變更進入 `main`。

## 部署

把 repo 根目錄的 `index.html`、`styles.css`、`js/`、`data/`、`favicon.svg` 與 `public/` 放到任何靜態主機，例如 GitHub Pages、Cloudflare Pages 或 Nginx。所有路徑都是相對路徑，放在網域根目錄或子路徑都可運作。`node_modules/`、`tests/`、`tools/`、`package*.json` 與 `tsconfig.json` 不是網站執行所需。

## 編輯與保存流程

1. 按「編輯模式」開始修改。修改立即反映在畫面上並自動暫存到瀏覽器的 `localStorage`，但不會自動寫回任何檔案。按「結束編輯」只會收起工具，修改仍會保留，可再次進入編輯繼續；在還有未匯出變更時關閉或重新整理頁面，才會在確認離開後丟棄本機進度。
2. 完成後按「匯出 JSON」，瀏覽器會下載 `modification.json`。
3. 在 repo 根目錄執行 `npm run split`（預設讀取根目錄的 `modification.json`；也可指定下載檔路徑，例如 `npm run split -- C:/Users/你/Downloads/modification.json`），指令碼會先驗證文件再更新 `data/` 下的七個資料檔；提交並重新部署（本機靜態伺服器則直接重新整理即可）。
4. 匯出成功後工具列會回到「沒有未匯出的變更」；之後可以繼續編輯再匯出。關閉頁面時若已沒有未匯出變更，不會再跳出警告。

若 `data/` 下的資料檔有語法錯誤或缺少必要欄位，頁面會停在載入錯誤畫面並說明是哪個檔案與原因，不會顯示殘缺的圖。

## 資料格式

`data/` 下的資料檔合起來是一份完整文件（`schemaVersion: 1`），匯出的 `modification.json` 是同一份文件合併後的單一檔案，欄位與下列相同。`document.json` 提供文件層級的 `schemaVersion` 與 `relationColors`，其餘每個欄位各存一個同名檔案（`nodes.json`、`edges.json`、`years.json`、`panels.json`、`factions.json`、`races.json`）：

- `nodes`：人物，含唯一 `id`、姓名、身分、`faction`（陣營 ID）、`race`（種族 ID）、`x`／`y` 座標（關係圖）、介紹與圖片網址（`image` 大頭貼、`fullBodyImage` 全身照／三視圖）；可選填 `mapX`／`mapY` 作為世界地圖座標（以 `public/world_map.webp` 原始像素為單位，0–802，兩個欄位需同時存在）。可選填 `birthYear`、`deathYear`（故事年份數字，早於出生年視為尚未出生，卒年之後仍留在關係圖（頭貼轉灰階）但不出現在世界地圖），以及 `timeline`：依 `years` 順序排列的變更點陣列，每項為 `{ from: 年份 ID, age?, role?, note?, faction?, image?, fullBodyImage?, hidden? }`；每個欄位取不晚於目前年份的最新變更點，沒有則沿用人物基本欄位（`hidden: true` 自該年起隱藏，`hidden: false` 恢復出現）。種族、姓名與座標不隨年份改變。
- `edges`：關係，含唯一 `id`、`from`／`to`（人物 ID）、描述、`type`（`family`、`hierarchy`、`bond`、`deal`、`conflict`、`identity`）、曲線弧度 `curve`、是否雙向 `both`，以及選用的自訂端點 `anchorFrom`／`anchorTo`。可選填 `fromYear`／`toYear`（起始與結束年份 ID，皆包含在內；省略代表不限）與 `timeline`（`{ from: 年份 ID, label?, type? }` 變更點陣列，讓關係描述或類型隨年改變）；新連線在編輯器預設 `fromYear` 為目前顯示年份。
- `years`：全域年份清單，每項為 `{ id, era, year }`（例如 `era: "聖曆"`、`year: 1827`），依 `year` 由早到晚排列且數字不可重複，至少需要一個顯示年份（第一個年份為預設顯示年份，目前資料為「聖曆1827年」）；`id` 供人物 `timeline` 與連線 `fromYear`／`toYear`／`timeline` 參照。完整顯示為「聖曆1827年」，精簡顯示為「1827」。
- `panels`：陣營方框的 `id`、標題、副標、位置、尺寸與 `colors`。
- `factions`、`races`：穩定的 ID、名稱與 `colors`（`fill`、`stroke`、`text`）；節點上的 `faction`／`race` 參照這些 ID。
- `relationColors`：六種關係類型的線條顏色，皆為 `#RRGGBB`。

這份檔案已從最初只含人物與連線的格式升級；舊版原始檔可在 git 歷史中找到。若只想小幅手動修改文字或座標，直接編輯 JSON 後重新整理即可。人物變更點與連線期間欄位是選填的，但文件必須至少包含一個 `years` 項目。

`data/nodes.json` 已依文件中的英文對照名替各角色預填 `image`／`fullBodyImage` 路徑（例如弗雷迪為 `freddie.webp`、亞絲翠為 `astrid.webp`）；尚未放入的圖片會自動退回顯示名字首字或隱藏，補上對應檔名後重新整理即可顯示。

人物圖片（`image` 大頭貼、`fullBodyImage` 全身照／三視圖）放在 `public/character/avatar/`（大頭貼）與 `public/character/full_body/`（全身照／三視圖），`data/nodes.json` 中存的是相對路徑，例如 `./public/character/avatar/tim.png` 與 `./public/character/full_body/tim_1827.webp`，圖片會跟網站一起從同一台靜態主機載入，不必依賴 GitHub 等外部連結。在編輯人物的視窗中只需填檔名（例如 `tim.png`），存檔時會自動補上對應目錄；既有值在表單中也只顯示檔名。外部圖片仍可使用，例如 `https://example.com/avatar.png`（`http(s)://`、`//`、`/`、`./`、`data:image/` 開頭的值會原樣保存）；其他 URL scheme 或檔名中的 `..` 會被拒絕。留空即不顯示圖片。地圖人物卡片左側是 72×72 的正方形頭貼，沒有圖片時顯示名稱首字，找不到圖片時沿用首字底色。

## 瀏覽器需求

需要支援 ES Modules、原生 `<dialog>` 與 `structuredClone` 的現代瀏覽器（近年的 Chrome、Edge、Firefox、Safari）。
