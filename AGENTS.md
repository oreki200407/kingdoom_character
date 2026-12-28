# AGENTS.md — Project Guidelines

《亡國之戰》．劇情圖表 is a pure static frontend site: a character relationship graph, a world map, and (planned) full-page character profiles. There is no build step and no backend. Read the Quick Start first, then jump to the section you need.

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

- **No frameworks, external fonts, CDNs, or npm runtime dependencies.** The only allowed exception is locally vendored GSAP under `vendor/gsap/` (see §7), and only once character-profile work starts.
- **Static files only:** HTML, CSS, vanilla JS (ES Modules). `npm` packages are dev-only (`typescript`, Node test runner); never commit `node_modules/`.
- **Never mutate the raw document.** All model operations return new objects; `state.doc` stays raw and views are derived with `viewDocument()` / `mapDocument()`.
- **Every document change must pass `model.validateDocument()`.** Faction/race IDs must exist; years must stay valid.
- **Escape all HTML.** Use `esc()` from `js/core/html.js`; never interpolate unescaped data into `innerHTML`.
- **User-visible text is Traditional Chinese.** UI icons are Material Icons only, via `icon()` / `hydrateIcons()`; no emoji or bare Unicode glyphs.
- **No `console.log` or dead code.** Annotate new exported functions/objects with JSDoc so `npm run typecheck` stays green.
- **Do not commit, push, or open a PR unless the user explicitly asks.**

### Context budget

- **Delegate large reads and broad searches to a subagent** (Explore for locating code, general-purpose for reading/summarizing). This covers `story.txt`, full files over ~20 KB (`styles.css`, `js/ui/editors.js`, `js/data/model.js`), images (`public/character/**`, screenshots), and multi-file sweeps. Ask for file:line references and a short summary, not long excerpts.
- Read directly only small files or targeted excerpts: `Grep` first, then `Read` with `offset`/`limit` (~200 lines max). Never `Read` a large file or more than one image without delegating.
- Use `preview_inspect` / `preview_snapshot` / `preview_eval` for routine UI checks instead of `preview_screenshot`; screenshots and images stay in the context for the rest of the session.
- Start a new session per feature/PR and avoid bare "go ahead" approvals in an already-large (>100K token) context.
- **Re-discussion means discussion only.** When the user says they want to reconsider or redesign something (「重新商量」「重新設計」), stay in planning: compare options, agree on decisions, and write them down (short spec or memory); do not start editing in the same turn. Implement from that spec in a fresh session.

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
| Chrome, legends, year picker, toast | `js/ui/render.js` |
| Profile card | `js/ui/profile-card.js` |
| Dialogs, preview, info pager | `js/ui/dialogs.js` |
| Editors & forms | `js/ui/editors.js`, `js/ui/forms.js` |
| Manager lists, add/delete actions | `js/ui/managers.js`, `js/ui/actions.js` |
| Data files | `data/*.json` (split format) |
| Character images | `public/character/` |
| Character profile pages + GSAP motion (planned) | See §7 |
| Tests & CI | `tests/*.test.js`, `.github/workflows/` |

## 1. Tech Stack & Constraints

- HTML, CSS, vanilla JavaScript (ES Modules), no build step, no backend.
- The only runtime dependency allowance is the future vendored GSAP ESM files under `vendor/gsap/` (no CDN, no `gsap` entry in `package.json`). See §7.
- Dev-only tooling: `typescript` (`tsc --noEmit` with strict `checkJs` over JSDoc in `.js` files; nothing compiled or shipped) and the built-in `node:test` runner.
- `node_modules/` is gitignored and must never be committed or deployed.
- CI (`.github/workflows/check.yml`) runs `npm ci`, `npm run typecheck`, and `npm test` on PRs to `main`; keep `Type Check & Test` green. `static.yml` deploys `main` to GitHub Pages.
- `.claude/` is local-only and gitignored (skills, config); never commit it.

## 2. Repository Map

### `js/core/` — shared foundations

| File | Responsibility |
| --- | --- |
| `js/core/dom.js` | Cached DOM element references; fails loudly on a missing `id`. |
| `js/core/state.js` | Shared `state`, live `graph` / `mapView` refs (`setGraph` / `setMapView`), independent `graphYearId` / `mapYearId`, `cardYearByNode` (keyed by `yearKeyOf()`), `viewYearId(view?)`, `snapshotOf()`, `THEME_STORAGE_KEY`, `MOBILE_VIEWPORT_QUERY`, `isMobileViewport()`. |
| `js/core/constants.js` | Shared constants, `SCHEMA_VERSION = 1`, relation types + labels, default colors, canvas/map dimensions, image bases (`AVATAR_IMAGE_BASE`, `FULL_BODY_IMAGE_BASE`), `isRelationType()`. |
| `js/core/types.js` | Shared JSDoc `@typedef`s (`KingdomDocument`, `CharacterNode`, `CharacterChange`, `EdgeChange`, `RelationEdge`, `Panel`, `Faction`, `Race`, `StoryYear`, `Colors`, `ViewKind`, etc.); type-only, no runtime code. |
| `js/core/html.js` | `esc()` HTML/SVG escape helper. |
| `js/core/images.js` | `imageSrc()` appends a cache-busting version query; bump `IMAGE_VERSION` when replacing a file at the same path. Failed URLs are remembered for the session (`hasImageFailed` / `markImageFailed`) so missing images are not re-requested. Keep data paths clean. |
| `js/core/icons.js` | Inline Material Icons SVG paths: `icon()` for dynamic templates, `hydrateIcons()` for `<span data-icon="…">` placeholders. No external icon fonts/packages. |

### `js/data/` — document model & persistence

| File | Responsibility |
| --- | --- |
| `js/data/model.js` | Validation and all add/replace/delete operations (including `addYear` / `replaceYear` / `deleteYear`); year and resolution helpers (`activeYearOf`, `yearLabelFull`, `yearLabelShort`, `yearKeyOf`, `isGlobalYear`, `globalYearOf`, `customYearsOf`, `resolveNodeAtYear`, `characterStatus`, `ageTextForYear`, `resolveNodeForYear`, `edgeCoversYear`, `resolveEdgeForYear`, `viewDocument`, `mapDocument`, `resolveProfileNode`); split-file helpers (`DOCUMENT_DATA_FILES`, `combineDocument`, `splitDocument`). All operations are immutable. |
| `js/data/session.js` | `localStorage` edit-session draft read/persist/schedule/flush/clear. |
| `js/data/store.js` | Orchestrates document application and re-renders: `applyDoc`, `renderEverything`, `selectNode`, `refreshGraphOnly`, `setActiveView`, `setActiveYear` (updates only the current view's year), `setCardYear`, `toggleEditMode`, `exportJson`. `applyDoc` stores the raw doc, renders the graph from `viewDocument(doc, graphYearId)` and the map from `mapDocument(doc, mapYearId)`, falls back to the first year when a view year is missing, and clears invalid `cardYearByNode` entries. `setActiveView` re-renders the year picker for the new view's year. |
| `js/data/load.js` *(planned)* | Shared `loadPublishedDocument()` extracted from `js/app.js`; see §7. |

### `js/views/` — canvases & geometry

| File | Responsibility |
| --- | --- |
| `js/views/graph.js` | SVG graph rendering, pan/zoom, two-finger pinch zoom, canvas drag interactions. |
| `js/views/map.js` | World map over `public/world_map.webp`: renders characters at `mapX`/`mapY` (race-colored dots, switching to circular avatars from 160% zoom), pan/zoom/pinch, marker selection, edit-mode marker dragging, and the edit-mode tray with an icon switch (`role="switch"`, `data-map-mode-toggle`, location-pin / trash icons) toggling place mode (lists unplaced characters; pick one then click the map) and delete mode (hides the unplaced list; clicking a placed marker reports `onNodeRemove`). |
| `js/views/geometry.js` | Edge path, fit-to-view, and drag-threshold calculations plus shared canvas helpers (`round1`, `avatarInitial`, `clientPoint`). |
| `js/views/character-motion.js` *(planned)* | GSAP timelines for character-page entrance/switch/roster/reveal; no data or DOM rendering. See §7. |
| `js/views/character-page.js` *(planned)* | Character profile controller/entry: data mapping, rendering, URL `?id=`, prev/next & roster switching. See §7. |

### `js/ui/` — rendering, cards, dialogs, editors

| File | Responsibility |
| --- | --- |
| `js/ui/render.js` | Theme/edit-mode chrome, view-tab/subtitle/toolbar sync, year picker (`renderYearPicker` / `syncYearLayerHeight`), relation filter legend, race legends, map status, `showToast()`, graph/map state snapshots derived from `viewDocument`. |
| `js/ui/profile-card.js` | Profile card rendering, custom-year dropdown, relation list, action dispatch, three-dot-handle dragging. Detailed rules in §5.3. |
| `js/ui/dialogs.js` | Generic editor dialog shell (supports stacked editor dialogs), image preview modal (avatar / full-body tabs), paged info dialog navigation (slides, prev/next, dots, keyboard). |
| `js/ui/forms.js` | Form field builders, validators, image path helpers (`imageFieldValue`, `resolveImageUrl`, `requiredImageUrl`), `optionalNumber()`. |
| `js/ui/editors.js` | Node, edge, panel, faction, race, and year editors. Node editor includes 「各年份變動」 change cards, 「圖片」 image-set cards, and 「各年份預覽」 table; edge editor has period/content changes; year editor takes era + year number. Layout details in §5.5. |
| `js/ui/managers.js` | Member / faction / race / panel / year list dialogs and manager actions. |
| `js/ui/actions.js` | Add helpers (new node/panel) and delete-with-confirm helpers (node, edge, faction, race, panel, year). |

### Static files, data & tooling

| Path | Responsibility |
| --- | --- |
| `index.html` | Page skeleton and `<dialog>` templates. |
| `styles.css` | All main-app styles, including dark/light themes and responsive layouts. |
| `js/app.js` | Entry point: initializes `GraphView` / `MapView`, loads data, wires static tabs, toolbar, search, keyboard, page-lifecycle events. |
| `data/*.json` | Single source of truth, split by topic: `document.json` (`schemaVersion`, `relationColors`), `fallbacks.json` (`{ faction, race }` fallback IDs), `years.json`, `factions.json`, `races.json`, `panels.json`, `nodes.json`, `edges.json`. `DOCUMENT_DATA_FILES` in `model.js` lists them; app loads them in parallel and combines via `combineDocument()`. |
| `modification.json` | Single-file export format (`schemaVersion: 1`, downloaded by 「匯出 JSON」); gitignored at repo root as an intermediate file. Apply with `npm run split`. |
| `tools/split-data.mjs` | `npm run split [-- path]`: validates an exported `modification.json` and rewrites `data/*.json` via `splitDocument()`. |
| `public/character/` | Character images served with the site: `avatar/` portraits, `full_body/` full-body images (also used as three-view sheets). Reference in `data/nodes.json` as relative `./public/character/...` URLs (not external hosts). |
| `tests/model.test.js` | `node:test` tests for `model.js`: validation, immutable CRUD, year resolution/default-reference rules, nearest-year images, global/custom year helpers, view derivation. |
| `tests/forms.test.js` | Tests for image path helpers and `optionalNumber()` in `forms.js`. |
| `tests/images.test.js` | Tests for cache-busting image URLs and failed-image tracking in `images.js`. |
| `package.json`, `package-lock.json`, `tsconfig.json` | Dev-only type-check/test config; not needed to run the site. |
| `.github/workflows/check.yml` / `static.yml` | PR CI (`npm ci`, typecheck, tests) / GitHub Pages deploy of `main`. |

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

- `doc.years` is sorted chronologically by `year`; each entry is `{ id, era, year }` (e.g. `聖曆` + `1827`). At least one global year is required; year numbers must be unique and strictly increasing. There is no all-years view.
- Graph and map have independent active global years (`state.graphYearId` / `state.mapYearId`), both always valid once loaded (fall back to first year; `data/years.json` starts with `聖曆1827年`). `viewYearId()` returns the current view's year.
- `viewDocument(doc, yearId)` / `mapDocument(doc, yearId)` return derived views for graph/map. Always edit and persist raw `state.doc` (IDs stay stable) and derive views with these helpers.
- Display years:
  - `yearLabelFull()` (`聖曆1827年`) in managers, dialogs, confirmations, hints, profile-card status messages.
  - `yearLabelShort()` (`1827`) in compact controls (canvas year tabs, profile-card custom-year trigger/menu, change/image cards, edge period selects).
- Race, name, coordinates, map position, and panels never change by year. Race is a permanent character attribute.
- Year operations:
  - `addYear` inserts in chronological order.
  - `replaceYear` syncs linked change/image entry `era`/`year`, re-sorts entries, and rejects renumbering that duplicates entry years or inverts any edge period.
  - `deleteYear` refuses to remove the last remaining year (`至少需要保留一個顯示年份`); converts linked character change/image entries into custom-year entries (drops `globalYearId`, keeps era/year/data); shrinks edge period bounds pointing at it to the nearest surviving year (deleting edges whose period becomes empty); removes edge timeline entries anchored on it; deletes edges that belonged only to that year.
  - When the active graph/map year is removed, `applyDoc` falls back to the first remaining year and clears `cardYearByNode` selections that no longer exist.

### 4.3 Character data & resolution

- Character data is stored in two independent year-keyed lists on each node, each normalized sorted by `year` with unique IDs and unique year numbers:
  - `node.changes` (required, at least one): `{ id, era, year, globalYearId?, age?, role?, note?, faction, hidden? }`. `faction` is required; optional `globalYearId` links to a global year and mirrors its era/year.
  - `node.images` (optional): `{ id, era, year, globalYearId?, image?, fullBodyImage? }`.
- Legacy base fields (`role`, `faction`, `note`, `image`, `fullBodyImage`, `timeline`, `personalYears`) are rejected by validation.
- An entry whose era + year matches a global year is global (`isGlobalYear` / `globalYearOf`); `customYearsOf(doc, node)` returns the character's sorted non-global change years.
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

- Edit mode edits apply immediately and persist to `localStorage` as a draft. Leaving edit mode keeps the draft; only page close discards it after the existing warning flow. Do not break draft restore or the unexported-changes indicator.
- Deleting a node, edge, faction, race, panel, or year must ask via `window.confirm()` describing consequences:
  - Node: related edges deleted.
  - Faction/race: affected members/change entries fall back to configured default.
  - Year: linked character changes/images become custom years, edge periods adjust, edges belonging only to that year are deleted.
  - The last remaining year cannot be deleted and its delete button is hidden.

## 5. UI & Interaction Rules

### 5.1 Dialogs & editors

- Editor dialogs may close **only** via their header close button (Material `close` icon) or 「取消」; backdrop click and Escape must not close them (use `cancel` event + `preventDefault()`).
- Read-only dialogs (image preview, info guide, manager lists) also close via backdrop click or Escape.
- Node editor footer order: 「刪除人物」 on the left, then 「取消」 and submit on the right. Never show delete for newly created nodes.

### 5.2 Graph & map

- Graph supports mouse wheel zoom, drag-to-pan, two-finger pinch zoom on touch. Do not hijack scrolling inside scrollable UI regions on touch devices.
- Relation type filters are multi-select toggle buttons (`state.activeFilters`, `aria-pressed`), no 「全部關係」 button. Clicking an active type clears it; empty selection shows all relation types (including `identity`, which has no filter button).
- World map shares selection/profile card with the graph, but its card is read-only: follows the map's own global year, no custom-year selector, no edit actions (even in edit mode).
- Map markers are constant screen size: race-colored dots below 160% zoom, circular avatars (image or initial) from 160% and above. Clicking a marker toggles the profile card.
- Edit-mode map tray: icon-only switch (`role="switch"`, location pin = place mode, trash = delete mode) with a short hint.
  - Place mode lists unplaced characters; pick one, click the map to place; placed markers can be dragged to adjust.
  - Delete mode hides the unplaced list entirely, disables dragging, and clicking/activating a placed marker immediately removes it from the map by clearing `mapX`/`mapY` (keeps character and edges, shows toast, returns them to unplaced list).
- The graph view shows only 「編輯人物」 in edit mode; the map card never shows edit/remove actions.
- The info dialog's world-map diagram wraps its side tiles below the map when the figure is too narrow instead of squeezing or overlapping them.

### 5.3 Profile card & year layer

- Profile card layout: own full-width top row with `CHARACTER PROFILE` eyebrow; permanent name/race header below with avatar on the left; clickable avatar whose hover overlay shows a fullscreen icon opening the image preview modal; edit action 「編輯人物」 as a gradient pill button below the description only on the graph in edit mode.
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
  - Vertical tab list with active indicator overlaying the top-left of the canvas (`.graph-shell`) for both graph and map; the map's unplaced-character tray sits below it using `--year-layer-height`.
  - Always rendered for both views (empty `<span class="year-layer__empty">` if a document somehow has no years).
  - Lists only configured global years (no all-years option, no `<select>`); compact year number (`yearLabelShort`) shown, full label in `title` and `aria-label`; always one active year.
  - Each view keeps its own active year (`state.graphYearId` / `state.mapYearId`), both defaulting to the first year in `data/years.json` (currently `聖曆1827年`).
  - Clicking a tab or Arrow keys / Home / End switches the current view's global year and updates that view (switching views re-renders the picker with that view's year), without affecting the other view.

### 5.4 Preview modal & info dialog

- Image preview modal:
  - Tab selector in the title bar (大頭貼 / 全身照); image constrained to a size-limited stage (no scrolling).
  - Avatar tab uses compact dialog (`is-avatar-preview`) with a larger avatar.
  - Full-body tab uses a larger fixed stage with wheel/pinch zoom, drag panning, double-click toggle, and zoom controls (`#preview-tools`) overlaid inside the stage bottom edge (no extra footer row), plus a short wheel/double-click hint hidden on touch/mobile.
  - Backdrop and panel use light translucent frosted blur; stage/image backgrounds stay transparent so transparent-background artwork remains visible in both themes.
- Info dialog (`#info-dialog`, `dialog--info`):
  - Paged illustrated guide: slides marked `[data-info-slide]`, switched with `[data-info-prev]` / `[data-info-next]`, clickable dots in `#info-dots`, counter `#info-page-count`, ArrowLeft/ArrowRight/Home/End keys.
  - Resets to first page each time it opens; closes via header close button, 「關閉」, Escape, or backdrop click.
  - Diagram-first: inline HTML/SVG mockups using theme tokens with only short captions and a few bullet points, legible in both themes, not long paragraphs.

### 5.5 Node, edge & year editor layout

- Node editor sections are collapsible `<details>`, regardless of how many years exist; top-level sections use bordered cards with tinted header bars and accent markers:
  - 「基本資料」: id, name, race, lifecycle `birthYear`/`deathYear` with live status indicator (color dot + label; green blinking `present`, red static `dead`, muted/warn dots for other states).
  - 「圖片」: independent collapsible image-set cards for `images`, collapsed by default with newly added cards open. Summary row: year label, eye-icon 「預覽」 button beside it (`title` / `aria-label` 「預覽本年照片」; opens image preview without toggling card), derived 「預設」 badge nearest the current graph global year. Expanded: year source select / custom era+year, avatar filename, full-body filename, remove. Default card pinned first; remaining cards newest→oldest. Button `#add-image-btn` 新增圖片.
  - 「各年份變動」: collapsible change-card list for `changes`, collapsed by default with newly added cards open. Summary row: year label + derived 「預設」 badge on the card nearest the current graph global year. Expanded: year source select (自訂年份 or global year), custom era + year number inputs, age override, role, required faction select, intro, tri-state appearance (inherit / hide from this year / show again from this year), remove. Default card pinned first; remaining newest→oldest. Buttons `#add-change-btn` 新增年份變動 and `#open-add-year` 新增圖表年份.
  - 「各年份預覽」: same-level collapsible section directly after 「各年份變動」, collapsed by default. Table rows for union of global years + change/image years sorted chronologically; automatic 圖表年份/自訂年份 badges; status, age, faction, role; current graph global year highlighted.
  - 「圖表座標」: collapsed by default; graph and map coordinates.
- Change/image cards default new years to the next unused global year near the active one, otherwise a custom year after the latest used year. Changing a year source links entries automatically when era+year matches a global year.
- Edge editor shows collapsible 「關係期間」 (`fromYear`/`toYear` selects) and 「關係內容變更」 change-point cards (`label`/`type`) for every document; new edges default to starting at `state.graphYearId`.
- Year editor takes era + year number with a live full/short preview.

### 5.6 Themes, responsive & motion

- New styles must remain legible in both dark and light themes and respect `prefers-reduced-motion`.
- Below 650px viewport, keep mobile layout usable (wrapping toolbar, single-column dialogs).
- Editing is disabled on mobile (`MOBILE_VIEWPORT_QUERY` / `isMobileViewport()`, max-width 650px):
  - Tapping 「編輯模式」 keeps edit mode off and shows toast 「手機版不支援編輯，請到電腦版編輯」.
  - Saved edit sessions restore read-only on mobile; crossing into mobile while editing exits edit mode.
  - Manager dialogs show the mobile read-only hint.
  - Edit-only UI stays hidden because `state.editMode` remains false.
- Do not force animations into the graph/map views; see §7 for the character-page motion plan.

## 6. Design Principles

These came out of UI review discussions and apply to every view, dialog, editor, and doc:

- **Show, don't tell.** Explain with diagrams, mockups, icons, and visual examples rather than paragraphs. Info dialog and README are diagram-first: inline HTML/SVG mockups with short captions and a few bullets, split into short pages/sections.
- **Keep copy short and plain.** User-facing text must be understandable at first glance: short labels, no long instructions, no stacked parentheses or hard-to-parse phrasing, no internal jargon. If a control needs a paragraph, rename or redesign it (e.g. gray 「隸屬於」 between year and faction, 「目前」 for following the active year). Keep technical details users don't need (export format, IDs, data rules) behind the info icon or a collapsed section.
- **Prefer intuitive controls to instructions.** Let controls explain themselves: clear labels, icons, switches, defaults, live previews, derived badges like 「預設」 or automatic 圖表年份/自訂年份. No helper paragraphs around form fields; at most one short hint where interaction isn't obvious (map tray place/delete hint, full-body preview zoom hint).
- **Icons over words for compact controls.** Use Material Icons with `title` and `aria-label` and switches for small actions/mode toggles. No emoji or bare Unicode glyphs.
- **Reduce repeated UI work.** Defaults/previews follow current context: change/image cards default to next unused global year near the active one; new edges start at `state.graphYearId`; node editor's 「各年份預覽」 highlights active graph year. One source of truth per fact; avoid redundant/restated controls.
- **Keep layouts honest.** Never squeeze, crop, or overlap content to fit one row: wrap onto its own line when needed (e.g. info dialog world-map diagram wrapping side tiles). In dense editors, group related settings into clearly separated collapsible sections; keep secondary/advanced sections collapsed by default (「各年份預覽」, 「圖表座標」).
- **Make scope and state obvious at a glance.** Visual signals convey meaning without extra text: grayscale avatars for deceased characters, 「預設」 badges on the entry nearest the active year, highlighted active row, controls placed where their scope reads naturally (year selector in the profile card's top row because the card is year-scoped). A first-time viewer should understand each control without a manual.
- **Docs follow the same rules.** README and other user-facing docs: short introduction, diagrams/tables where they help, long technical detail folded into `<details>` instead of a text wall.

## 7. Character Profile Pages & GSAP Motion (research notes, planned)

### 7.1 Scope

- Do **not** force animations into `graph.js` / `map.js`: their SVG/HTML is re-rendered on every selection, drag, search, filter, and year change; per-render animation would fight interactions and replay constantly.
- The motion showcase will be dedicated full-page character profile pages styled after `https://kinioto-anime.com/character/mitsuki.html` (full-screen hero, directional character-switch transitions, sticky character roster).
- Use the reference for layout rhythm and motion study only. Never copy its images, fonts, CSS files, or copy. All UI copy here is Traditional Chinese and uses existing theme tokens and Material Icons.

### 7.2 Reference page breakdown

- **Layout (desktop):** full-viewport hero with (1) centered strip of tall character cards behind everything, (2) current character's full-body visual + circular "switch visual" button, (3) info column with huge index number (`01`), name, role/CV, meta list, profile text, (4) sticky vertical roster at right showing current/previous/next characters with active item enlarged and a rolling `01/07` counter between prev/next arrow buttons. Mobile narrows the card strip and turns roster into a compact row.
- **Entrance sequence** (initial load and switch-in). The reference uses CSS keyframes; GSAP should reproduce the rhythm with timelines, not chained delays:

| Element | Motion | Reference timing / easing |
| --- | --- | --- |
| Background card strip | On `next` slides in from the right; on `prev` from the left; no slide on initial load | `0.9s`, `cubic-bezier(0.645, 0.045, 0.355, 1)` |
| Rotating card art | Continuous rotation: initial `0° → 50°`; each `next` adds `+50°`, each `prev` subtracts `-50°` | `1.5s`; initial `cubic-bezier(0.22, 1, 0.36, 1)`; switch `cubic-bezier(0.4, 0.6, 0.4, 1)` delayed `0.1s` |
| Big index number | Mask reveal from bottom (`translateY(100%) → 0`) in `overflow: hidden` | `0.6s`, delay `0.5s`, `cubic-bezier(0.86, 0, 0.07, 1)` |
| Main visual | Slides slightly from the right (`translateX(5%) → 0`) while fading in | `0.4s`, delay `0.3s`, `cubic-bezier(0.455, 0.03, 0.515, 0.955)` |
| Name / role (CV) | Two-layer `scaleX(0) → 1` wipe with overlay sweeping away | `0.5s` reveal / `0.3s` overlay sweep, `cubic-bezier(0.86, 0, 0.07, 1)`; role starts slightly earlier than name |
| Info list / meta rows | Unroll from left + fade | `0.5s`, delay `0.3s`, `cubic-bezier(1, 0, 0, 1)` |
| Roster column | Items shift one step from travel direction to `0`; new active grows, old shrinks; exiting off-screen card slides out opposite travel direction | Movement `0.5s cubic-bezier(0.645, 0.045, 0.355, 1)`; size `0.5s ease`; exit `0.5s ease` |
| Pagination counter | Old number rolls out, new rolls in vertically | `0.5s ease` |
| Visual switch button | Rotates `180°` per click; visuals crossfade | Button `0.35s cubic-bezier(0.86, 0, 0.07, 1)`, visuals `0.4s ease` |
| Scroll gesture | Each scroll gesture adds another `+50°` to card art, eased ~`1.5s` (reference tracks `--cd-scroll-rotation`) | Custom rAF cubic ease-out; optional for our page |

  Reference keyframe names for matching feel: `cdBgInNext` / `cdBgInPrev`, `cdBgRollingIn`, `charaInR`, `charaNumIn`, `characterTextInScaleX`, `itemOutScaleX`, `characterListMoveNext` / `characterListMovePrev`, `characterListGrow` / `characterListShrink`, `characterListExitNext` / `characterListExitPrev`, `characterPaginationCurrentEnter` / `characterPaginationCurrentExit`.

- **Direction & rotation handoff (key trick):** the reference is multi-page.
  - On prev/next click it stores `{ direction, fromRotation, toRotation, targetPath }` in `sessionStorage` (`direction` = `prev` or `next`; `toRotation = fromRotation ± 50`).
  - The next page reads and clears it before first paint, sets a body state class (`-chara-initial` / `-chara-from-prev` / `-chara-from-next`) and CSS variables (`--cd-rotation-from`, `--cd-rotation-to`) so it enters from the right side/angle instead of replaying a neutral intro.
  - It also sets `data-character-transition`, `data-character-rotation-from`, `data-character-rotation`, `data-character-rotation-count`.
  - Card arts continue the same rotation chain across pages, making separate HTML pages feel like one continuous slide.
- **Our approach:** prefer **in-page character switching** first (update DOM, swap content, play directional entrance with GSAP; no reload/flash; keep URL in sync with `?id=…` via `history.replaceState`).
  - Keep `rotation` in page state (initial `50`, `+50` per next, `-50` per prev) and pass `direction`, `rotationFrom`, `rotationTo` into the entrance timeline.
  - If separate static character pages are ever needed, reuse the `sessionStorage` handoff with a project key (e.g. `kingdom-character-transition`) and same validation (direction, finite rotations, matching target path); read before page becomes visible so there is no neutral-intro flash.
  - Reference guards rapid navigation and locks body position during mobile Chrome navigation; our in-page version must lock or use `overwrite` during the ~0.8s entrance and ignore clicks until it settles.

### 7.3 Planned files & implementation

- **Skills:** official GSAP skills are installed locally under `.claude/skills/gsap-core`, `gsap-timeline`, `gsap-scrolltrigger`, `gsap-plugins`, `gsap-utils`, `gsap-performance` (+ `gsap-react` / `gsap-frameworks` for reference). `.claude/` is gitignored; in a fresh clone reinstall with `npx skills add https://github.com/greensock/gsap-skills` or copy the repo's `skills/*` folders into `.claude/skills/`. Read `gsap-core`, `gsap-timeline`, `gsap-scrolltrigger`, `gsap-performance`, and `gsap-plugins` before motion work.
- **Vendor GSAP locally:** copy GSAP `3.15.1` ESM files from the npm `gsap` package into `vendor/gsap/`: `index.js` (entry), `gsap-core.js`, `CSSPlugin.js`, `Observer.js`, `ScrollTrigger.js`, plus `README.md` with version/license note (GreenSock standard "no charge" license, https://gsap.com/standard-license). Do not add `gsap` to `package.json`, do not use a CDN, no build step. If `tsc` walks into vendor JS, add `// @ts-nocheck` at the top of each vendored file rather than excluding project modules. Import as `../../vendor/gsap/index.js` and `../../vendor/gsap/ScrollTrigger.js`; register only plugins actually used.
- **`js/core/motion.js`** (shared foundation, no page-specific selectors): import/export `gsap` and `ScrollTrigger`, call `gsap.registerPlugin(ScrollTrigger)` once, export shared eases/durations and helpers:
  - `prefersReducedMotion()` (media query).
  - `revealOnScroll(targets, options)` using `ScrollTrigger.batch` / `once` for below-the-fold sections.
  - Optional small generic helpers (`animateDialogOpen`, etc.) only if a future task asks for main-app polish.
  - Respect `prefers-reduced-motion` via `gsap.matchMedia()` or an early duration-0 branch; never leave content hidden when motion is reduced.
- **`js/data/load.js`:** extract `loadPublishedDocument()` from `js/app.js` (uses `DOCUMENT_DATA_FILES`, `combineDocument()`, `validateDocument()`), import from both `js/app.js` and the character page entry. Keep error messages Traditional Chinese.
- **`js/views/character-motion.js`** (timelines only, no data/DOM rendering):
  - `playCharacterEntrance(root, { direction, rotationFrom, rotationTo, reducedMotion })` → timeline; animates via semantic hooks `data-character-bg-track`, `data-character-card-art`, `data-character-visual`, `data-character-index`, `data-character-name`, `data-character-meta`, `data-character-roster`, `data-character-counter`.
  - `playRosterShift(...)`, `playCharacterExit(...)` if an out-transition is wanted, and `revealCharacterSections(root)` for ScrollTrigger sections.
  - Wrap work in `gsap.context(..., root)`; revert/kill previous context before each switch.
- **`js/views/character-page.js`** (entry + controller):
  - Load combined document via `js/data/load.js`; roster order = `doc.nodes` order; current index shown `01 / NN`.
  - Use `model.resolveProfileNode(doc, node, yearId, null)` or `resolveNodeForYear` for role/faction/age/note/images at active global year (for now first `doc.years` entry, e.g. `聖曆1827年`); `model.viewDocument(doc, yearId)` + `model.relatedEdges()` for relations; `doc.races` / `doc.factions` for badges.
  - Map from data model, not hardcoded content: name, role, race, faction, note, `image` / `fullBodyImage`, `changes` history (`node.changes`), `birthYear` / `deathYear`.
  - Use `esc()` for all HTML, `imageSrc()` for URLs, `hasImageFailed()` / `onerror` fallback to initial-letter monogram. Most nodes have no image file in `public/character/` yet, so missing art must still look intentional.
  - Default URL to `?id=TM` when present, otherwise first node; keep `?id=` synced with `history.replaceState`; wrap prev/next; roster items and relation rows switch characters in-page; support ArrowLeft/ArrowRight; theme follows `THEME_STORAGE_KEY` and reuses existing dark/light tokens.
- **`character.html` + `character.css`:** new static page linking `./styles.css` for tokens/base and `./character.css` for page styles (`character-page__…` / `cp-…` BEM classes, 2-space CSS). Keep 650px mobile / 768px tablet / 1440px desktop breakpoints in mind; no horizontal overflow; use `styles.css` color tokens, not a separate palette.
- **Optional later hook:** once the prototype is accepted, add a 「角色頁」 link from the graph profile card; do not modify graph/map animation behavior as part of that.

### 7.4 Motion & implementation rules

- Animate **transform and opacity only** (`x`, `y`, `scale`, `scaleX`, `rotation`, `autoAlpha`). Avoid the reference's layout-animating `width` / `height` / `flex-basis` grow/shrink — use fixed roster slots and animate `scale` instead (no layout thrash). Use `will-change` sparingly only on elements that actually animate; use CSS `overflow: hidden` masks for index/name reveals.
- Use **one GSAP timeline per entrance** with position parameters/labels and `defaults: { ease, duration }`, not chained `delay`s.
- Lock rapid prev/next clicks or use `overwrite` so overlapping timelines cannot leave elements mid-state; end with clean final styles (`clearProps` for temporary transforms if CSS hover states must resume).
- Avoid flash before JS runs: initial hidden states only when motion is active (early class or CSS gated by `prefers-reduced-motion`); if JS fails, content must remain visible/readable. On `prefers-reduced-motion: reduce`, skip timelines and render final state immediately.
- Below-the-fold sections use `ScrollTrigger` with `once` / batch reveals and `ScrollTrigger.refresh()` after swapping character content; kill/revert contexts on switch; never create ScrollTriggers inside a parent timeline.
- Accessibility & layout: prev/next and roster entries are real `<button>`/`<a>` elements with `aria-label`, `aria-current` or `aria-pressed`, visible `:focus-visible`; decorative duplicate background/exit cards are `aria-hidden="true"`; text stays selectable; character page itself is read-only.

### 7.5 Quick start checklist for the first character page

1. Read `.claude/skills/gsap-core/SKILL.md`, `gsap-timeline`, `gsap-scrolltrigger`, `gsap-performance`.
2. Vendor GSAP 3.15.1 ESM into `vendor/gsap/` and add `js/core/motion.js`; move the loader from `js/app.js` into `js/data/load.js`.
3. Add `js/views/character-motion.js`, `js/views/character-page.js`, `character.html`, `character.css` for hero + roster + info + relation/history sections from `data/nodes.json` via model helpers.
4. Verify like `verify-ui`: `npm run typecheck`, `npm test`, `node --check` on new/changed JS, serve with `python -m http.server 8080`, check `/character.html` at 390 / 768 / 1440 widths in both themes; test initial entrance, prev/next both directions (art rotation continues ±50°), roster/counter updates, keyboard arrows, reduced-motion final state, missing-image fallback, no console errors or horizontal overflow.

## 8. Local Skills (gitignored, not committed)

`.claude/` is local-only and listed in `.gitignore`; not shared across clones or devices. Before UI work, check `.claude/skills/<name>/SKILL.md`; if missing, fetch/install it yourself or proceed with the rules in this file:

- `verify-ui`: run once at the end of a UI milestone for a batched check (types, tests, page at 390 / 768 / 1440 widths). Adapt to this repo: use `npm run typecheck` (not `vue-tsc`), `npm test`, and `python -m http.server 8080` (not port 5173); skip checklist items that do not exist here (tabs, statistics, tab rail).
- `ui-ux-pro-max`: UI/UX reviews of layout, accessibility, interaction, responsive behavior, typography, and color in both themes.
- `ui-styling`: reference for accessibility, theming, and layout patterns only; ignore Tailwind / shadcn / Radix recommendations (plain CSS + vanilla JS repo).
- `gsap-core`, `gsap-timeline`, `gsap-scrolltrigger`, `gsap-plugins`, `gsap-utils`, `gsap-performance` (plus `gsap-react` / `gsap-frameworks` for reference): official GreenSock skills from `https://github.com/greensock/gsap-skills`; use for any GSAP motion work (see §7). If missing, copy the repo's `skills/*` folders into `.claude/skills/` or run `npx skills add https://github.com/greensock/gsap-skills`.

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
- Only commit, push, or open a pull request when the user explicitly asks.
