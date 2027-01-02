# AGENTS.md — Project Guidelines

《亡國之戰》．劇情圖表 is a pure static frontend site: a character relationship graph, a world map, and a 角色檔案 character showcase tab (direction A「戰記編集」). There is no build step and no backend. Read the Quick Start first, then jump to the section you need.

## 0. Quick Start (read this first)

### Commands

| Task | Command |
| --- | --- |
| Type-check JS/JSDoc | `npm run typecheck` |
| Run unit tests | `npm test` |
| Apply an exported `modification.json` to `data/` | `npm run split -- <path>` |
| Serve locally | `python -m http.server 8080` then open `http://localhost:8080/` |
| Syntax-check changed JS (minimum) | `node --check js/app.js`, `node --check js/views/graph.js`, `node --check js/data/model.js` |

### Non-negotiable invariants

- **No frameworks, external fonts, CDNs, or npm runtime dependencies.** The only allowed exception is locally vendored GSAP under `vendor/gsap/` (see `docs/character-page-plan.md`), and only once character-profile work starts.
- **Static files only:** HTML, CSS, vanilla JS (ES Modules). `npm` packages are dev-only (`typescript`, Node test runner); never commit `node_modules/`.
- **Never mutate the raw document.** All model operations return new objects; `state.doc` stays raw and views are derived with `viewDocument()` / `mapDocument()`.
- **Every document change must pass `model.validateDocument()`.** Faction/race IDs must exist; years must stay valid.
- **Escape all HTML.** Use `esc()` from `js/core/html.js`; never interpolate unescaped data into `innerHTML`.
- **User-visible text is Traditional Chinese.** UI icons are Material Icons only, via `icon()` / `hydrateIcons()`; no emoji or bare Unicode glyphs.
- **No `console.log` or dead code.** Annotate new exported functions/objects with JSDoc so `npm run typecheck` stays green.
- **Branch & push policy:** after finishing requested work, commit and push to a feature branch; open a PR only when the user explicitly asks; never commit or push to `main`.

### Context budget

- **Delegate large reads and broad searches to a subagent** (Explore for locating code, general-purpose for reading/summarizing). This covers `story.txt`, full files over ~20 KB (`styles.css`, `js/ui/editors.js`, `js/data/model.js`), images (`public/character/**`, screenshots), and multi-file sweeps. Ask for file:line references and a short summary, not long excerpts.
- Read directly only small files or targeted excerpts: `Grep` first, then `Read` with `offset`/`limit` (~200 lines max). Never `Read` a large file or more than one image without delegating.
- **Batch UI checks**: accumulate small visual fixes into one list and apply them in one batch; run `verify-ui` at milestones, not after every edit. Use `preview_inspect` / `preview_snapshot` / `preview_eval` text output for routine checks and take `preview_screenshot` sparingly — screenshots and images stay in the context for the rest of the session.
- **Session hygiene is the agent's job too**: start a new session per feature/PR and avoid bare "go ahead" approvals in an already-large (>100K token) context. When the context is already large or a feature/PR wraps up, the agent should say so and suggest continuing in a fresh session with a short spec — don't wait for auto-compaction. Group git housekeeping (commit/push/PR) into one short step, ideally in a fresh session. On routine tweak-only sessions, suggest lowering reasoning effort.
- **Re-discussion means discussion only.** When the user says they want to reconsider or redesign something (「重新商量」「重新設計」), stay in planning: compare options, agree on decisions, and write them down (short spec or memory); do not start editing in the same turn. Implement from that spec in a fresh session.
- **Keep AGENTS.md lean** (target under ~30 KB): durable rules only; research notes, long plans, and per-file reference live in `docs/` and are linked from here. When adding a rule, merge it into the existing section instead of appending; drop anything the code already makes obvious.

### "I need to change…" map

| Area | Files |
| --- | --- |
| Page shell, dialogs, info guide | `index.html`, `styles.css` |
| Boot, toolbar, tabs, search, keyboard | `js/app.js` |
| Shared state / constants / helpers | `js/core/*` |
| Document validation, CRUD, year logic | `js/data/model.js` |
| Local edit-session draft | `js/data/session.js` |
| Re-render orchestration | `js/data/store.js` |
| Graph / map / geometry | `js/views/graph.js`, `js/views/map.js`, `js/views/geometry.js` |
| 角色檔案 tab（陣營一覽＋A 戰記編集詳情頁） | `js/views/character-list.js`, `styles.css`（`.cv-*`）, `data/nodes.json`（`stats`／`habits`） |
| Chrome, legends, year picker, toast | `js/ui/render.js` |
| Profile card | `js/ui/profile-card.js` |
| Dialogs, preview, info pager | `js/ui/dialogs.js` |
| Editors & forms | `js/ui/editors.js`, `js/ui/forms.js` |
| Manager lists, add/delete actions | `js/ui/managers.js`, `js/ui/actions.js` |
| Data files | `data/*.json` (split format) |
| Character images | `public/character/` |
| 角色檔案 motion (entrance, switches, radar collapse) | `js/views/character-motion.js`, `js/core/motion.js` |
| Tests & CI | `tests/*.test.js`, `.github/workflows/` |

## 1. Tech Stack & Constraints

- HTML, CSS, vanilla JavaScript (ES Modules), no build step, no backend.
- The only runtime dependency allowance is the future vendored GSAP ESM files under `vendor/gsap/` (no CDN, no `gsap` entry in `package.json`). See `docs/character-page-plan.md`.
- Dev-only tooling: `typescript` (`tsc --noEmit` with strict `checkJs` over JSDoc in `.js` files; nothing compiled or shipped) and the built-in `node:test` runner.
- `node_modules/` is gitignored and must never be committed or deployed.
- CI (`.github/workflows/check.yml`) runs `npm ci`, `npm run typecheck`, and `npm test` on PRs to `main`; keep `Type Check & Test` green. `static.yml` deploys `main` to GitHub Pages.
- `.claude/` is local-only and gitignored (skills, config); never commit it.

## 2. Repository Map

Per-module and per-file responsibilities live in [`docs/architecture.md`](docs/architecture.md) — read the relevant section before touching a module. The quick "I need to change…" map is in §0.

## 3. Code Style

- Prettier for HTML/JS: 4-space indentation, double quotes, semicolons, trailing commas, print width ~80.
- CSS: 2-space indentation, BEM naming (`.profile-card__name`, `.profile-card__btn`).
- User-visible text in Traditional Chinese; escape via `esc()`; Material Icons only.
- JSDoc types on new exported functions/objects; shared shapes in `js/core/types.js`; strict `checkJs` must pass.
- No `console.log` or dead code.
- Comments only for non-obvious *why*; avoid restating what code does.

## 4. Data Model & Behavior Rules

### 4.1 Validation & fallbacks

- Every document change must pass `model.validateDocument()`; node `faction` and `race` must reference existing IDs.
- World map positions are optional `mapX` / `mapY` on nodes, in native `public/world_map.webp` pixels (`MAP_W` / `MAP_H`, 0–802). Both fields must be present together; nodes without them are simply not shown on the map.
- Fallback IDs live in `data/fallbacks.json` (`doc.fallbacks = { faction, race }`), not hardcoded in JS; both referenced entries must exist.
- Fallback faction and fallback race cannot be deleted: `deleteFaction` / `deleteRace` reject them and remap affected characters to the configured fallback ID. `deleteFaction` remaps every `changes[].faction` to `doc.fallbacks.faction`; `deleteRace` remaps race IDs to `doc.fallbacks.race`. Their managers must not show a delete button. Resolve via `fallbackFactionOf()` / `fallbackRaceOf()`.

### 4.2 Global years & timeline

- Era is fixed to `聖曆` (`ERA_NAME` in `js/core/constants.js`): data stores only year numbers, and labels always read `聖曆1827年`. No `era` field exists in data; validation rejects legacy `era` fields.
- `doc.years` is sorted chronologically by `year`; each entry is `{ id, year }` (e.g. `1827`). At least one global year is required; year numbers must be unique and strictly increasing. There is no all-years view.
- Graph and map have independent active global years (`state.graphYearId` / `state.mapYearId`), both always valid once loaded (fall back to first year; `data/years.json` starts with `聖曆1827年`). `viewYearId()` returns the current view's year.
- `viewDocument(doc, yearId)` / `mapDocument(doc, yearId)` return derived views for graph/map. Always edit and persist raw `state.doc` (IDs stay stable) and derive views with these helpers.
- Display years:
  - `yearLabelFull()` (`聖曆1827年`) in managers, dialogs, confirmations, hints, profile-card status messages.
  - `yearLabelShort()` (`1827`) in compact controls (canvas year tabs, profile-card custom-year trigger/menu, change/image cards, edge period selects).
- Race, name, coordinates, map position, and faction boxes never change by year. Race is a permanent character attribute.
- Year operations:
  - `addYear` inserts in chronological order.
  - `replaceYear` syncs linked change/image entry `year`, re-sorts entries, and rejects renumbering that duplicates entry years or inverts any edge period.
  - `deleteYear` refuses to remove the last remaining year (`至少需要保留一個顯示年份`); converts linked character change/image entries into custom-year entries (drops `globalYearId`, keeps year/data); shrinks edge period bounds pointing at it to the nearest surviving year (deleting edges whose period becomes empty); removes edge timeline entries anchored on it; deletes edges that belonged only to that year.
  - When the active graph/map year is removed, `applyDoc` falls back to the first remaining year and clears `cardYearByNode` selections that no longer exist.

### 4.3 Character data & resolution

- Character data is stored in two independent year-keyed lists on each node, each normalized sorted by `year` with unique IDs and unique year numbers:
  - `node.changes` (required, at least one): `{ id, year, globalYearId?, age?, role?, note?, faction, hidden? }`. `faction` is required; optional `globalYearId` links to a global year and mirrors its year.
  - `node.images` (optional): `{ id, year, globalYearId?, image?, fullBodyImage? }`.
- Legacy base fields (`role`, `faction`, `note`, `image`, `fullBodyImage`, `timeline`, `personalYears`) are rejected by validation.
- An entry whose year matches a global year is global (`isGlobalYear` / `globalYearOf`); `customYearsOf(doc, node)` returns the character's sorted non-global change years.
- Resolution: `resolveNodeAtYear(node, target, reference)`:
  1. The change entry nearest the reference year (tie keeps the earlier entry) supplies default/base data — switching the active global year changes the default; future entries never act as base.
  2. Every entry with `year <= target.year` then overrides only the fields it defines (blank role/note/age inherits; `hidden: true` hides from that year; explicit `false` restores).
- Status: `unborn` before `birthYear`; `dead` at or after `deathYear` (already deceased in the death year; deceased characters stay in the graph with grayscale avatars and relations but are omitted from the map); `hidden` when resolved hidden is true; otherwise `present`.
- Age: manual `age` override, else `target.year - birthYear`.
- Images resolve **per field** (avatar / full body independently) to the nearest non-empty image set to the target year; ties choose the newer set.
- Wrappers: `resolveNodeForYear(doc, node, yearId, referenceYearId)`, `characterStatus`, `ageTextForYear`.
- Card year selection: `state.cardYearByNode[nodeId]` stores a custom-year key (`yearKeyOf()`; absent = follow graph global year). `setCardYear()` only re-renders the profile card.
- `resolveProfileNode(doc, node, globalYearId, customYearKey)` drives the profile card: target is a valid custom year from `customYearsOf()` or the view's global year; reference is always the view's global year; relation lists follow the view's global year only. On the map the card never allows custom years and is read-only.

### 4.4 Edges

- Per-edge periods: `edge.fromYear` / `edge.toYear` are inclusive global year IDs (omitted = unbounded).
- `edge.timeline` change points can override `label` / `type`; new edges default to starting at `state.graphYearId`.

### 4.5 Character images

- `image`: avatar/portrait used on map nodes and in the profile card.
- `fullBodyImage`: full-body photo used by the profile card button and preview modal; the full-body slot also holds the character's three-view sheet (no separate three-view field).
- Repo images live in `public/character/avatar/` and `public/character/full_body/`, stored in `data/nodes.json` as `./public/character/...` URLs.
- Node editor accepts just a filename following repo convention `name-year.ext` (e.g. `tim-1827.webp` avatar, `tim-1827.png` full body) and prefixes `AVATAR_IMAGE_BASE` / `FULL_BODY_IMAGE_BASE` from `js/core/constants.js` on save; displays the short filename for values under those directories.
- Full URLs (`http(s)://`, `//`, `/`, `./`, `data:image/`) are kept as-is so external images work. Other URL schemes and `..` path segments are rejected. Empty input = no image.
- Use `imageFieldValue()` / `resolveImageUrl()` / `requiredImageUrl()` from `js/ui/forms.js`; never prefix ad hoc.

### 4.6 Editing, persistence & destructive actions

- View state vs. document state: display-only state (e.g. active year, zoom, profile-card custom year) is view behavior — its controls live on the graph/map and it is not persisted in data. Anything that changes document data (e.g. box position, box visibility) is edit behavior — its controls live in 編輯中控台 (or edit mode) and persist to the document (`localStorage` draft → 匯出 JSON → `data/*.json`).
- Edit mode edits apply immediately and persist to `localStorage` as a draft. Leaving edit mode keeps the draft; only page close discards it after the existing warning flow. Do not break draft restore or the unexported-changes indicator.
- Deleting a node, edge, faction, race, or year must ask via `window.confirm()` describing consequences:
  - Node: related edges deleted.
  - Faction/race: affected members/change entries fall back to configured default; a faction's chart box is deleted with it.
  - Year: linked character changes/images become custom years, edge periods adjust, edges belonging only to that year are deleted.
  - The last remaining year cannot be deleted and its delete button is hidden.

### 4.7 Faction boxes

- A faction may carry an optional graph box `faction.box = { x, y, width, height, hidden?, colors }`. Its title is always the faction name (no title override or subtitle), and box `colors` are independent of the faction colors (new boxes seed them from the faction colors). There is no `doc.panels` / `data/panels.json`; validation rejects legacy `panels`.
- Boxes render behind edges/nodes in `doc.factions` order (later = topmost); hidden boxes don't render and are ignored by fit bounds. Default new box: 750×550 centered on the chart (`model.createFactionBox`; chart center = all node cards' bounding-box center via `chartCenterOf`).
- Adding a box (faction editor 「圖表方框」 section: 新增方框／移除方框 + box colors only) or re-showing a hidden box (`model.setFactionBoxHidden(doc, id, false)`) moves the faction to the end of `doc.factions` (topmost); re-showing also recenters the box. Hiding keeps its position. No overlap detection.
- 陣營 tab rows show an edit-mode-only eye toggle for factions that have a box; toggling writes `box.hidden` into the document draft. In graph edit mode boxes can be dragged/resized; double-clicking a box opens the faction editor.
- No raw coordinate/size/curve/ID inputs: box X/Y/width/height, node graph/map coordinates (「圖表座標」 section removed; drag node on graph, place/drag/delete on map), edge curve (「曲線弧度」 removed; drag curve handles on graph), and IDs are not hand-typed. Editor IDs are read-only displays; new items auto-generate their IDs.

## 5. UI & Interaction Rules

### 5.1 Dialogs & editors

- Editor dialogs may close **only** via their header close button (Material `close` icon) or 「取消」; backdrop click and Escape must not close them (use `cancel` event + `preventDefault()`).
- Read-only dialogs (image preview, edit panel) also close via backdrop click or Escape.
- Read-only modals (preview) have no footer 「關閉」 button — the header X (and backdrop/Escape) closes them. Only the info guide keeps a footer 關閉 button; the edit panel footer holds the unsaved-changes indicator and 匯出 JSON, while its edit-mode-only add button sits in the title bar beside the X.
- Node editor footer order: 「刪除人物」 on the left, then 「取消」 and submit on the right. Never show delete for newly created nodes.

### 5.2 Top chrome, graph & map

- Header layout: title row = brand logo + view tabs; top-right actions = 使用說明 (info), theme toggle, 「編輯模式：ON／OFF」 button with a status lamp (primary style, opens `#edit-dialog`), WEBTOON link. No description copy under the title (help lives in the info dialog).
- Edit panel (`#edit-dialog`, title 編輯中控台): the edit-mode switch (`#edit-switch`, `role="switch"`) sits in the title bar; four tabs (成員／陣營／種族／圖表年份) render the manager lists inline (read-only preview with a short hint outside edit mode); the active tab's add button (edit mode only) sits in the title bar beside the X, and the footer holds the unsaved-changes indicator and 匯出 JSON. Closes via header X, backdrop, or Escape; there is no separate manager dialog.
- Toolbar row 1 = zoom controls/reset on the left, race legend on the right. Graph row 2 = search + relation filters. Map row 2 = edit-mode placement candidates (switch + hint + unplaced list) on the left, map status pinned right. The 角色檔案 tab hides the toolbar and shared global year layer; it has no global year, only the selected character's personal years (`state.characterYearKey`, `model.personalYearsOf`). Entering the tab lands on the character index (`state.characterId` null): factions in `doc.factions` order with standing-art cards grouped by each character's faction resolved at the first global year (empty factions hidden, deceased art grayscale, no-art characters get a faction-colored initial card). Opening a character shows the detail page; its rail, pager and ←／→ keys cycle only within that character's index faction, and 「返回一覽」 clears `state.characterId`. The profile card's 「角色檔案」 link still opens the detail page directly (`setActiveView("characters", { keepCharacter: true })`).
- Graph supports mouse wheel zoom, drag-to-pan, two-finger pinch zoom on touch. Do not hijack scrolling inside scrollable UI regions on touch devices.
- Relation type filters are multi-select toggle buttons (`state.activeFilters`, `aria-pressed`), no 「全部關係」 button. Clicking an active type clears it; empty selection shows all relation types (including `identity`, which has no filter button).
- World map shares selection/profile card with the graph, but its card is read-only: follows the map's own global year, no custom-year selector, no edit actions (even in edit mode).
- Map markers are constant screen size: race-colored dots below 160% zoom, circular avatars (image or initial) from 160% and above. Clicking a marker toggles the profile card.
- Edit-mode map candidates row (inside the toolbar, not overlaying the canvas): icon-only switch (`role="switch"`, location pin = place mode, trash = delete mode) with a short hint.
  - Place mode lists unplaced characters; pick one, click the map to place; placed markers can be dragged to adjust.
  - Delete mode hides the unplaced list entirely, disables dragging, and clicking/activating a placed marker immediately removes it from the map by clearing `mapX`/`mapY` (keeps character and edges, shows toast, returns them to unplaced list).
- The profile card never shows edit/remove-character actions. Graph edit mode edits connections only (add/edit/delete edge, node drag); node editing is reached through the edit panel → 成員 tab until the character-list tab provides the dedicated edit entry.
- The info dialog's world-map diagram wraps its side tiles below the map when the figure is too narrow instead of squeezing or overlapping them.

### 5.3 Profile card & year layer

- Profile card layout: own full-width top row with `CHARACTER PROFILE` eyebrow; permanent name/race header below with avatar on the left; clickable avatar whose hover overlay shows a fullscreen icon opening an avatar-only image preview modal (full-body preview belongs to the future character-list tab).
- Graph custom-year dropdown (`aria-label="角色年份"`) sits in the top row beside `CHARACTER PROFILE`, rendered only when `customYearsOf()` is non-empty:
  - Trigger shows 「目前」 (follows `state.graphYearId`) or the selected custom year's short number.
  - Indicator-style menu lists 「目前」 plus one option per non-global change year (short numbers with full `自訂年份：…` titles).
  - Keyboard: ArrowUp/ArrowDown/Home/End navigate; Escape/outside click/focus loss closes.
  - Selecting a custom year only re-renders the profile card and never changes `state.graphYearId`, graph, map, or edges; relations always follow the graph's global year.
- Relation list is collapsible, single-line rows with inline pencil/trash icon buttons; add-edge button only on the graph in edit mode.
- Card drag: only via the three-dot handle centered at its top edge (so text selection/list scrolling is unaffected). Keep card clamped inside viewport; do not replay entrance animation after it has been moved.
- Switching the global year to one where the selected character is `unborn`, `dead`, or `hidden` keeps the profile card open (selection persists across year switches):
  - Follow-global mode: `unborn` / `hidden` show the status message instead of photo, intro, and relations.
  - `dead` shows the grayscale photo and keeps the relation list; renders the character's content (role prefixed 「已故．」, intro, age labelled 「終年」, faction, photo) as resolved at the death year (last record before death), with no deceased status message.
- Global year layer (`.year-layer`, `#year-picker` / `#year-tabs`):
  - Vertical tab list with active indicator overlaying the top-left of the canvas (`.graph-shell`) for both graph and map.
  - Always rendered for both views (empty `<span class="year-layer__empty">` if a document somehow has no years).
  - Lists only configured global years (no all-years option, no `<select>`); compact year number (`yearLabelShort`) shown, full label in `title` and `aria-label`; always one active year.
  - Each view keeps its own active year (`state.graphYearId` / `state.mapYearId`), both defaulting to the first year in `data/years.json` (currently `聖曆1827年`).
  - Clicking a tab or Arrow keys / Home / End switches the current view's global year and updates that view (switching views re-renders the picker with that view's year), without affecting the other view.

### 5.4 Preview modal & info dialog

- Image preview modal:
  - Tab selector in the title bar (大頭貼 / 全身照); the full-body tab is hidden when the caller passes no full-body source (the profile card opens avatar-only). Image constrained to a size-limited stage (no scrolling).
  - Avatar tab uses compact dialog (`is-avatar-preview`) with a larger avatar.
  - Full-body tab uses a larger fixed stage with wheel/pinch zoom, drag panning, double-click toggle, and zoom controls (`#preview-tools`) overlaid inside the stage bottom edge (no extra footer row), plus a short wheel/double-click hint hidden on touch/mobile.
  - Backdrop and panel use light translucent frosted blur; stage/image backgrounds stay transparent so transparent-background artwork remains visible in both themes.
- Info dialog (`#info-dialog`, `dialog--info`):
  - Paged illustrated guide: slides marked `[data-info-slide]`, switched with `[data-info-prev]` / `[data-info-next]`, clickable dots in `#info-dots`, counter `#info-page-count`, ArrowLeft/ArrowRight/Home/End keys.
  - Resets to first page each time it opens; closes via header close button, 「關閉」, Escape, or backdrop click.
  - Diagram-first: inline HTML/SVG mockups using theme tokens with only short captions and a few bullet points, legible in both themes, not long paragraphs.

### 5.5 Node, edge & year editor layout

- Node editor mirrors the edit panel shell: a tab bar (`.edit-tabs` via `openEditor({ tabs })`) above the body with tabs 基本資料／個人特徵／圖片／年份. Tab content carries no duplicate heading or wrapper card; collapsible `<details>` cards (bordered, tinted header bar, accent marker) are only for sub-sections inside a tab:
  - 「基本資料」: read-only id, name, race, lifecycle `birthYear`/`deathYear` with live status indicator (color dot + label; green blinking `present`, red static `dead`, muted/warn dots for other states).
  - 「個人特徵」: holds two collapsible sub-sections — 「戰力數值」 (five ability scores, all-or-nothing for the radar chart) and 「習慣」 (habits, one per line).
  - 「圖片」: independent collapsible image-set cards for `images`, collapsed by default with newly added cards open. Summary row: year label, eye-icon 「預覽」 button beside it (`title` / `aria-label` 「預覽本年照片」; opens image preview without toggling card), derived 「預設」 badge nearest the current graph global year. Expanded: year source select / custom year number, avatar filename, full-body filename, remove. Default card pinned first; remaining cards newest→oldest. Button `#add-image-btn` 新增圖片.
  - 「年份」: holds two collapsible sub-sections — 「各年份變動」 (open by default) and 「各年份預覽」 (collapsed by default).
    - 「各年份變動」: change-card list for `changes`, collapsed by default with newly added cards open. Summary row: year label + derived 「預設」 badge on the card nearest the current graph global year. Expanded: year source select (自訂年份 or global year), custom year number input, age override, role, required faction select, intro, tri-state appearance (inherit / hide from this year / show again from this year), remove. Default card pinned first; remaining newest→oldest. Buttons `#add-change-btn` 新增年份變動 and `#open-add-year` 新增圖表年份.
    - 「各年份預覽」: table rows cover the union of global years + change/image years sorted chronologically; automatic 圖表年份/自訂年份 badges; status, age, faction, role; current graph global year highlighted.
- Change/image cards default new years to the next unused global year near the active one, otherwise a custom year after the latest used year. Changing a year source links entries automatically when the year matches a global year.
- Edge editor shows collapsible 「關係期間」 (`fromYear`/`toYear` selects) and 「關係內容變更」 change-point cards (`label`/`type`) for every document; new edges default to starting at `state.graphYearId`. There is no curve input — adjust curves by dragging handles on the graph in edit mode.
- Faction editor includes a 「圖表方框」 section (新增方框／移除方框 + box colors only; see §4.7).
- Faction, race, and year editors show the ID as a read-only field; year editor takes a year number with a live full/short preview.

### 5.6 Themes, responsive & motion

- New styles must remain legible in both dark and light themes and respect `prefers-reduced-motion`.
- Below 650px viewport, keep mobile layout usable (wrapping toolbar, single-column dialogs).
- Editing is disabled on mobile (`MOBILE_VIEWPORT_QUERY` / `isMobileViewport()`, max-width 650px):
  - Tapping 「編輯模式」 keeps edit mode off and shows toast 「手機版不支援編輯，請到電腦版編輯」.
  - Saved edit sessions restore read-only on mobile; crossing into mobile while editing exits edit mode.
  - Manager dialogs show the mobile read-only hint.
  - Edit-only UI stays hidden because `state.editMode` remains false.
- Do not force animations into the graph/map views; see `docs/character-page-plan.md`.

## 6. Design Principles

These came out of UI review discussions and apply to every view, dialog, editor, and doc:

- **Show, don't tell.** Explain with diagrams, mockups, icons, and visual examples rather than paragraphs. Info dialog and README are diagram-first: inline HTML/SVG mockups with short captions and a few bullets, split into short pages/sections.
- **Keep copy short and plain.** User-facing text must be understandable at first glance: short labels, no long instructions, no stacked parentheses or hard-to-parse phrasing, no internal jargon. If a control needs a paragraph, rename or redesign it (e.g. gray 「隸屬於」 between year and faction, 「目前」 for following the active year). Keep technical details users don't need (export format, IDs, data rules) behind the info icon or a collapsed section.
- **Prefer intuitive controls to instructions.** Let controls explain themselves: clear labels, icons, switches, defaults, live previews, derived badges like 「預設」 or automatic 圖表年份/自訂年份. No helper paragraphs around form fields; at most one short hint where interaction isn't obvious (map tray place/delete hint, full-body preview zoom hint).
- **Icons over words for compact controls.** Use Material Icons with `title` and `aria-label` and switches for small actions/mode toggles. No emoji or bare Unicode glyphs.
- **Reduce repeated UI work.** Defaults/previews follow current context: change/image cards default to next unused global year near the active one; new edges start at `state.graphYearId`; node editor's 「各年份預覽」 highlights active graph year. One source of truth per fact; avoid redundant/restated controls.
- **Keep layouts honest.** Never squeeze, crop, or overlap content to fit one row: wrap onto its own line when needed (e.g. info dialog world-map diagram wrapping side tiles). In dense editors, put top-level groups in tabs and keep secondary/advanced content one step away (e.g. 「各年份預覽」 collapsed inside the 「年份」 tab); use collapsible cards only for sub-sections inside a tab, never to wrap a tab's whole content. A tab with merged content shows one heading card per part (e.g. 「年份」 → 各年份變動 + 各年份預覽).
- **Make scope and state obvious at a glance.** Visual signals convey meaning without extra text: grayscale avatars for deceased characters, 「預設」 badges on the entry nearest the active year, highlighted active row, controls placed where their scope reads naturally (year selector in the profile card's top row because the card is year-scoped). A first-time viewer should understand each control without a manual.
- **Docs follow the same rules.** README and other user-facing docs: short introduction, diagrams/tables where they help, long technical detail folded into `<details>` instead of a text wall.

## 7. Character Profile Pages & GSAP Motion (planned)

Research notes, reference-page breakdown, planned files (`js/core/motion.js`, `js/data/load.js`, `js/views/character-motion.js`, `js/views/character-page.js`, `character.html`, `character.css`), motion rules, and the quick-start checklist live in [`docs/character-page-plan.md`](docs/character-page-plan.md). Read it before starting character-page work.

Official-site rework (site-wide 「戰記編集」 visual system, hash routing, landing page, `?edit` editor entry; mockup-first gate) is specified in [`docs/official-site-plan.md`](docs/official-site-plan.md). Read it before visual-restyle or routing work; visual details are not final until the UI mockup is approved.

## 8. Local Skills (gitignored, not committed)

`.claude/` is local-only and listed in `.gitignore`; not shared across clones or devices. Before UI work, check `.claude/skills/<name>/SKILL.md`; if missing, fetch/install it yourself or proceed with the rules in this file:

- `verify-ui`: run once at the end of a UI milestone for a batched check (types, tests, page at 390 / 768 / 1440 widths). Adapt to this repo: use `npm run typecheck` (not `vue-tsc`), `npm test`, and `python -m http.server 8080` (not port 5173); skip checklist items that do not exist here (tabs, statistics, tab rail).
- `frontend-design`: design-direction guidance (aesthetic thesis, typography, anti-templated defaults) from `anthropics/skills`; read before visual redesign or landing-page work.
- `unslop`: anti-AI-look audit/polish pass (`/unslop audit|polish`) with a CJK typography reference; use to review new UI in both themes.
- `ui-ux-pro-max`: UI/UX reviews of layout, accessibility, interaction, responsive behavior, typography, and color in both themes.
- `ui-styling`: reference for accessibility, theming, and layout patterns only; ignore Tailwind / shadcn / Radix recommendations (plain CSS + vanilla JS repo).
- `gsap-core`, `gsap-timeline`, `gsap-scrolltrigger`, `gsap-plugins`, `gsap-utils`, `gsap-performance` (plus `gsap-react` / `gsap-frameworks` for reference): official GreenSock skills from `https://github.com/greensock/gsap-skills`; use for any GSAP motion work (see `docs/character-page-plan.md`). If missing, copy the repo's `skills/*` folders into `.claude/skills/` or run `npx skills add https://github.com/greensock/gsap-skills`.

The other locally installed skills (`banner-design`, `brand`, `design`, `design-system`, `slides`) target branding, slides, or frameworks not used here — do not apply them, and ignore `.claude/design-system/` and `.claude/ux-refinement/` data. Never commit `.claude/` or add packages suggested by those skills to this project (GSAP is the only allowed motion dependency, and only as vendored files in `vendor/gsap/`).

## 9. Verification

- After editing JavaScript: run `npm run typecheck`, `node --check js/app.js`, `node --check js/views/graph.js`, `node --check js/data/model.js` (also `node --check` any new/changed JS files).
- CI (`.github/workflows/check.yml`) runs `npm run typecheck` and `npm test` on PRs to `main`; keep `Type Check & Test` green.
- After editing `model.js` or its tests: run `npm test`.
- After editing anything under `data/`: run `npm test` (it reads and combines `data/*.json` and validates with `model.validateDocument()`). To apply an exported `modification.json`, run `npm run split -- <path>`.
- Start with `python -m http.server 8080` and open `http://localhost:8080/`. Verify touch gestures on a real device or device emulation.
- Before handing off, confirm `git diff` contains only intended changes and no temporary files or screenshots.

## 10. Git & Commit Conventions

- Commit in logical units. Small closely related changes (including their docs updates) can be bundled into one commit; do not mix formatting-only changes with feature changes.
- English conventional commit messages: `feat:`, `fix:`, `style:`, `docs:`, `data:`, `chore:`, optionally with a scope, e.g. `feat(graph): support pinch zoom on touch devices`.
- Never commit secrets or local temporary files (`.env`, temporary screenshots).
- After finishing requested work, commit and push to a feature branch automatically; open a PR only when the user explicitly asks. Never commit or push to `main` — if currently on `main`, create a feature branch first.
