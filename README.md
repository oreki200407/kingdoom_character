# 《亡國之戰》．劇情圖表

《亡國之戰》的純前端劇情圖表（角色關係圖與世界地圖）。整站只用 HTML、CSS 與原生 JavaScript（ES Modules），**沒有 React、沒有建置步驟、沒有後端，也沒有任何執行期依賴套件**。

型別安全來自 `.js` 檔內的 JSDoc 註解與 `js/types.js` 的共用型別定義；`typescript` 只是開發時的型別檢查器（`tsc --noEmit`，不會編譯或輸出任何檔案）。網站部署方式完全不變，執行網站本身也不需要安裝任何套件。

網頁啟動時直接讀取 repo 根目錄的 `modification.json`。編輯模式的修改會即時暫存在瀏覽器的 `localStorage`；按「結束編輯」只會收起編輯工具，畫面上的修改與本機進度都會保留，再按一次即可繼續。完成後按「匯出 JSON」下載完整的 `modification.json`，用它替換 repo 裡的檔案，重新整理或重新部署後就是最新內容。只有在還有未匯出變更時關閉或重新整理頁面、並確認離開，才會丟棄本機進度。

## 功能

- **分頁**：頁面上方提供「角色關係圖」與「世界地圖」兩個同級分頁，共用角色資訊卡、編輯模式、主題切換與匯出 JSON。
- **關係圖**：拖曳空白處平移、滾輪縮放；點角色會在畫面右下角最上層顯示角色資訊卡（關係連線列表預設摺疊，點擊「關係連線」列即可展開），並聚焦該角色的相關連線。再點同一角色、點空白處、按 Esc 或關閉卡片即可取消篩選；「重設視野」只調整縮放與位置。關係篩選按鈕直接帶有對應的線條顏色，種族色點列在篩選列最右側，說明文字放在頁首副標（「同族／身分」不再提供篩選按鈕，但仍是有效的關係類型）。
- **世界地圖**：使用 `public/world_map.webp` 原始 802×802 像素尺寸，支援拖曳平移、滾輪與雙指縮放。縮小時以種族顏色圓點標示人物所在位置，放大至 160% 以上改為圓形人物頭貼（有圖片用大頭貼，沒有圖片顯示名字首字）；點選標記會開啟該人物的資訊卡。編輯模式可從地圖左上角的「未定位人物」清單點選人物後點擊地圖放置，也可直接拖曳已定位標記微調，或在人物編輯視窗填寫地圖座標；點選已定位人物後，資訊卡會提供「從地圖移除」按鈕，清除地圖座標並讓人物回到未定位清單，方便刪掉重放（人物本身與關係不會被刪除）。未填寫座標的人物不會顯示在地圖上。
- **年份與時間線**：全域年份可讓同一批人物定義不同年份／年齡的狀態。工具列的「年份」選單可切換要檢視的年份；選「全部年份（總覽）」時呈現基本設定，選定年份則讓關係圖、世界地圖與角色資訊卡套用該年份的人物設定、外觀與連線。人物編輯視窗的「年份資料」分區可為各年份覆寫年齡、身分／職稱、陣營、介紹、大頭貼、全身照、三視圖，或勾選「此年份不出現」隱藏該人物；未填寫的欄位沿用基本設定。連線編輯視窗可設定「套用年份」，只勾選特定年份時連線只會出現在那些年份；在選定年份下新增連線時會預設只套用該年份。刪除年份前會先確認，並一併移除所有人物的該年份設定與只屬於該年份的連線。
- **編輯模式**：不需登入，按「編輯模式」即可開啟或結束。結束編輯只會收起工具，修改仍留在畫面與 `localStorage`，可以隨時再進入編輯；編輯模式點角色同樣會開啟資訊卡，拖曳角色則只會移動位置。
- **角色與連線**：編輯模式可在資訊卡按「編輯人物」修改資料，或按「編輯連線」開啟連線編輯視窗，集中新增、編輯與刪除個別連線；編輯人物視窗的「關係圖」分區底部也提供前往連線編輯視窗的入口。編輯模式可在畫布拖曳人物、連線端點與曲線控制點。資訊卡會在有圖片時顯示「查看全身照」／「查看三視圖」，圖片預覽視窗可在大頭貼、全身照、三視圖分頁間切換；選定年份時卡片會顯示該年份名稱與年齡。
- **列表管理**：右上角「列表」下拉選單選擇「成員／陣營／種族／方框／年份」開啟對應列表。預覽時唯讀，編輯模式可新增、編輯、刪除。刪除仍有成員的陣營／種族時會先確認，受影響人物改歸「中立」／「未知」，這兩個預設項不可刪除；刪除人物會同時移除相關連線；刪除年份會先確認並清理該年份的人物覆寫與連線設定。
- **陣營方框**：可新增、編輯標題／副標與配色；編輯模式可拖曳方框、拉四角縮放，雙擊方框也能開啟文字編輯。方框永遠位於連線與人物下層。
- **匯出 JSON**：唯一下載格式，檔名固定為 `modification.json`，內容包含人物座標（關係圖與世界地圖）、角色資料、連線、方框、陣營、種族與所有配色，可直接放回 repo 使用。
- **說明**：「匯出 JSON」旁的資訊圖示集中說明 `modification.json` 的角色、年份、保存流程與圖片網址；一般瀏覽時不顯示這些技術文字。
- **本機暫存與未匯出提示**：編輯期間會自動把草稿與上次匯出基準存進 `localStorage`；「有未匯出的變更」在結束編輯後仍會顯示。按「結束編輯」不會清除進度；當還有未匯出變更而嘗試關閉或重新整理頁面時，瀏覽器會先警告，確定離開才會清除本機草稿，下次開啟回到 repo 的 `modification.json`。成功匯出後關閉頁面則不會警告。

> 編輯模式是公開的本機功能。任何訪客的修改都只留在他的瀏覽器裡（含 `localStorage` 草稿）；網站內容只會在有人匯出 JSON 並更新 repo 的 `modification.json` 後才會改變。

## 檔案

- `index.html`：頁面骨架。
- `styles.css`：全部樣式（含深色／淺色主題與響應式版面）。
- `js/app.js`：進入點；啟動 GraphView 與 MapView、載入資料、還原目前年份，以及工具列、搜尋、鍵盤與頁面生命週期的靜態事件綁定。
- `js/dom.js`：頁面元素參照（找不到 id 會立即報錯）。
- `js/state.js`：共用狀態、`graph`／`mapView` 參照、目前檢視年份 `activeYearId`、`snapshotOf` 與主題儲存鍵。
- `js/render.js`：主題與編輯模式介面、分頁／副標／工具列同步、關係篩選圖例、種族圖例、年份選單、`showToast` 與圖面狀態快照。
- `js/session.js`：`localStorage` 編輯進度草稿的讀取、暫存、排程、立即寫入與清除。
- `js/store.js`：文件套用與重繪協調：`applyDoc`、`renderEverything`、`selectNode`、`refreshGraphOnly`、`setActiveYear`、`toggleEditMode`、`exportJson`。
- `js/profile-card.js`：角色資訊卡繪製、可折疊關係列表、年份徽章、操作按鈕事件與三點拖曳把手。
- `js/dialogs.js`：通用編輯對話框外殼（支援堆疊編輯對話框）、人物圖片預覽視窗（大頭貼／全身照／三視圖分頁）與說明對話框事件。
- `js/forms.js`：表單欄位產生器與驗證。
- `js/editors.js`：人物、連線、方框、陣營、種族與年份編輯器，含人物年份資料與連線套用年份欄位。
- `js/managers.js`：成員／陣營／種族／方框／年份列表對話框、個別人物的連線管理對話框與列表操作。
- `js/actions.js`：新增人物／方框的輔助函式與刪除確認流程（人物、陣營、種族、方框、年份）。
- `js/html.js`：`esc()` HTML／SVG 跳脫輔助。
- `js/images.js`：圖片網址版本參數與載入失敗記錄，避免預填但尚未放入的圖片在每次重繪時重複請求。
- `js/icons.js`：Material Icons 內嵌 SVG 圖示（`icon()` 與靜態 HTML 的 `hydrateIcons()`），不載入外部字型或套件。
- `js/types.js`：JSDoc `@typedef` 共用型別定義（`KingdomDocument`、`CharacterNode`、`RelationEdge`、`Panel`、`Faction`、`Race`、`StoryYear`、`CharacterYearData`、`Colors` 等），只有型別、沒有執行期程式碼。
- `js/graph.js`：SVG 圖面繪製、平移縮放、雙指縮放與畫布上的拖曳互動。
- `js/map.js`：世界地圖檢視：人物標記（種族圓點／放大後的圓形頭貼）、平移縮放、雙指縮放、標記選取、編輯模式拖曳與未定位人物清單。
- `js/geometry.js`：連線路徑、視野適配與拖曳門檻計算。
- `js/model.js`：文件驗證、新增／修改／刪除的資料操作（不直接改動原物件），以及依年份套用覆寫的 `viewDocument()` 等年份輔助函式。
- `js/constants.js`：共用常數、預設配色、圖片目錄與 `isRelationType()` 型別守衛。
- `modification.json`：網站唯一資料來源，也是匯出檔的格式。
- `favicon.svg`：網站圖示。
- `public/character/`：人物圖片（`avatar/` 大頭貼、`full_body/` 全身照、`three_view/` 三視圖）；與網站一起由同一靜態主機提供，`modification.json` 以 `./public/...` 相對路徑參照，不需連到外部圖床。
- `public/world_map.webp`：世界地圖底圖，原始尺寸 802×802 像素。
- `tests/model.test.js`：`model.js` 的單元測試（使用 Node 內建 `node:test`）。
- `tests/forms.test.js`：圖片路徑輔助函式與 `optionalNumber()`（`forms.js`）的單元測試。
- `tests/images.test.js`：圖片網址版本參數與載入失敗記錄（`images.js`）的單元測試。
- `package.json`、`package-lock.json`、`tsconfig.json`：僅供開發用的型別檢查與測試設定，網站執行不需要。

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

## 部署

把 repo 根目錄的 `index.html`、`styles.css`、`js/`、`modification.json`、`favicon.svg` 與 `public/` 放到任何靜態主機，例如 GitHub Pages、Cloudflare Pages 或 Nginx。所有路徑都是相對路徑，放在網域根目錄或子路徑都可運作。`node_modules/`、`tests/`、`package*.json` 與 `tsconfig.json` 不是網站執行所需。

## 編輯與保存流程

1. 按「編輯模式」開始修改。修改立即反映在畫面上並自動暫存到瀏覽器的 `localStorage`，但不會自動寫回任何檔案。按「結束編輯」只會收起工具，修改仍會保留，可再次進入編輯繼續；在還有未匯出變更時關閉或重新整理頁面，才會在確認離開後丟棄本機進度。
2. 完成後按「匯出 JSON」，瀏覽器會下載 `modification.json`。
3. 用下載的檔案替換 repo 根目錄的 `modification.json`，提交並重新部署（本機靜態伺服器則直接重新整理即可）。
4. 匯出成功後工具列會回到「沒有未匯出的變更」；之後可以繼續編輯再匯出。關閉頁面時若已沒有未匯出變更，不會再跳出警告。

若 `modification.json` 有語法錯誤或缺少必要欄位，頁面會停在載入錯誤畫面並說明原因，不會顯示殘缺的圖。

## 資料格式

`modification.json` 是單一完整文件（`schemaVersion: 1`）：

- `nodes`：人物，含唯一 `id`、姓名、身分、`faction`（陣營 ID）、`race`（種族 ID）、`x`／`y` 座標（關係圖）、介紹與圖片網址（`image` 大頭貼、`fullBodyImage` 全身照、`threeViewImage` 三視圖）；可選填 `mapX`／`mapY` 作為世界地圖座標（以 `public/world_map.webp` 原始像素為單位，0–802，兩個欄位需同時存在）。可選填 `years`：以年份 ID 為鍵的覆寫物件，可含 `age`、`role`、`note`、`faction`、`image`、`fullBodyImage`、`threeViewImage` 與 `hidden`（該年份隱藏人物）。
- `edges`：關係，含唯一 `id`、`from`／`to`（人物 ID）、描述、`type`（`family`、`hierarchy`、`bond`、`deal`、`conflict`、`identity`）、曲線弧度 `curve`、是否雙向 `both`，以及選用的自訂端點 `anchorFrom`／`anchorTo`。可選填 `years`（年份 ID 陣列）：只在這些年份顯示；省略或空陣列代表所有年份。
- `years`：全域年份清單，每項為 `{ id, name }`，陣列順序代表時間順序；人物覆寫與連線 `years` 參照這些 ID。
- `panels`：陣營方框的 `id`、標題、副標、位置、尺寸與 `colors`。
- `factions`、`races`：穩定的 ID、名稱與 `colors`（`fill`、`stroke`、`text`）；種族可另有 `gradient` 色票陣列，節點上的 `faction`／`race` 參照這些 ID。
- `relationColors`：六種關係類型的線條顏色，皆為 `#RRGGBB`。

這份檔案已從最初只含人物與連線的格式升級；舊版原始檔可在 git 歷史中找到。若只想小幅手動修改文字或座標，直接編輯 JSON 後重新整理即可。年份相關欄位都是選填的，沒有年份設定的舊文件仍可正常載入。

`modification.json` 已依文件中的英文對照名替各角色預填 `image`／`fullBodyImage` 路徑（例如弗雷迪為 `freddie.webp`、亞絲翠為 `astrid.webp`）；尚未放入的圖片會自動退回顯示名字首字或隱藏，補上對應檔名後重新整理即可顯示。

人物圖片（`image` 大頭貼、`fullBodyImage` 全身照、`threeViewImage` 三視圖）放在 `public/character/avatar/`（大頭貼）、`public/character/full_body/`（全身照）與 `public/character/three_view/`（三視圖），`modification.json` 中存的是相對路徑，例如 `./public/character/avatar/tim.png`、`./public/character/full_body/tim.png` 與 `./public/character/three_view/tim.png`，圖片會跟網站一起從同一台靜態主機載入，不必依賴 GitHub 等外部連結。在編輯人物的視窗中只需填檔名（例如 `tim.png`），存檔時會自動補上對應目錄；既有值在表單中也只顯示檔名。外部圖片仍可使用，例如 `https://example.com/avatar.png`（`http(s)://`、`//`、`/`、`./`、`data:image/` 開頭的值會原樣保存）；其他 URL scheme 或檔名中的 `..` 會被拒絕。留空即不顯示圖片。地圖人物卡片左側是 72×72 的正方形頭貼，沒有圖片時顯示名稱首字，找不到圖片時沿用首字底色。

## 瀏覽器需求

需要支援 ES Modules、原生 `<dialog>` 與 `structuredClone` 的現代瀏覽器（近年的 Chrome、Edge、Firefox、Safari）。
