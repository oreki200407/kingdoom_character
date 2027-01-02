# Repository Map

Per-module and per-file responsibilities for 《亡國之戰》．劇情圖表. Linked from `AGENTS.md` §2; the quick "I need to change…" map is in `AGENTS.md` §0.

## `js/core/` — shared foundations

| File | Responsibility |
| --- | --- |
| `js/core/dom.js` | Cached DOM element references; fails loudly on a missing `id`. |
| `js/core/state.js` | Shared `state`, live `graph` / `mapView` refs (`setGraph` / `setMapView`), independent `graphYearId` / `mapYearId`, character tab `characterYearKey` (personal year key) + `characterId` (null = faction index), `cardYearByNode` (keyed by `yearKeyOf()`), `viewYearId(view?)`, `snapshotOf()`, `THEME_STORAGE_KEY`, `MOBILE_VIEWPORT_QUERY`, `isMobileViewport()`. |
| `js/core/constants.js` | Shared constants, `SCHEMA_VERSION = 1`, relation types + labels, default colors, canvas/map dimensions, image bases (`AVATAR_IMAGE_BASE`, `FULL_BODY_IMAGE_BASE`), `isRelationType()`. |
| `js/core/types.js` | Shared JSDoc `@typedef`s (`KingdomDocument`, `CharacterNode`, `CharacterChange`, `EdgeChange`, `RelationEdge`, `Faction`, `FactionBox`, `Race`, `StoryYear`, `Colors`, `ViewKind`, etc.); type-only, no runtime code. |
| `js/core/html.js` | `esc()` HTML/SVG escape helper. |
| `js/core/images.js` | `imageSrc()` appends a cache-busting version query; bump `IMAGE_VERSION` when replacing a file at the same path. Failed URLs are remembered for the session (`hasImageFailed` / `markImageFailed`) so missing images are not re-requested. Keep data paths clean. |
| `js/core/icons.js` | Inline Material Icons SVG paths: `icon()` for dynamic templates, `hydrateIcons()` for `<span data-icon="…">` placeholders. No external icon fonts/packages. |
| `js/core/motion.js` | Native Web Animations helper (`animate()`) plus `prefersReducedMotion()`; returns null under reduced motion so callers keep the static final state. No animation library. |

## `js/data/` — document model & persistence

| File | Responsibility |
| --- | --- |
| `js/data/model.js` | Validation and all add/replace/delete operations (including `addYear` / `replaceYear` / `deleteYear` and faction-box helpers `chartCenterOf` / `createFactionBox` / `setFactionBoxHidden`); year and resolution helpers (`activeYearOf`, `yearLabelFull`, `yearLabelShort`, `yearKeyOf`, `isGlobalYear`, `globalYearOf`, `customYearsOf`, `resolveNodeAtYear`, `characterStatus`, `ageTextForYear`, `resolveNodeForYear`, `edgeCoversYear`, `resolveEdgeForYear`, `viewDocument`, `mapDocument`, `resolveProfileNode`); split-file helpers (`DOCUMENT_DATA_FILES`, `combineDocument`, `splitDocument`). All operations are immutable. |
| `js/data/session.js` | `localStorage` edit-session draft read/persist/schedule/flush/clear. |
| `js/data/store.js` | Orchestrates document application and re-renders: `applyDoc`, `renderEverything`, `selectNode`, `refreshGraphOnly`, `setActiveView`, `setActiveYear` (updates only the current view's year), `setCardYear`, `toggleEditMode`, `exportJson`. `applyDoc` stores the raw doc, renders the graph from `viewDocument(doc, graphYearId)` and the map from `mapDocument(doc, mapYearId)`, falls back to the first year when a view year is missing, and clears invalid `cardYearByNode` entries. `setActiveView` re-renders the year picker for the new view's year. |
| `js/data/load.js` *(planned)* | Shared `loadPublishedDocument()` extracted from `js/app.js`; see §7. |

## `js/views/` — canvases & geometry

| File | Responsibility |
| --- | --- |
| `js/views/graph.js` | SVG graph rendering (including faction boxes from `faction.box`, hidden boxes skipped), pan/zoom, two-finger pinch zoom, canvas drag interactions (nodes, edges, faction box move/resize, double-click box to edit faction). |
| `js/views/map.js` | World map over `public/world_map.webp`: renders characters at `mapX`/`mapY` (race-colored dots, switching to circular avatars from 160% zoom), pan/zoom/pinch, marker selection, edit-mode marker dragging, and the edit-mode tray with an icon switch (`role="switch"`, `data-map-mode-toggle`, location-pin / trash icons) toggling place mode (lists unplaced characters; pick one then click the map) and delete mode (hides the unplaced list; clicking a placed marker reports `onNodeRemove`). |
| `js/views/geometry.js` | Edge path, fit-to-view, and drag-threshold calculations plus shared canvas helpers (`round1`, `avatarInitial`, `clientPoint`). |
| `js/views/character-list.js` | 角色檔案 tab rendered into `#character-view`. Entering the tab lands on a faction-grouped index (`factionGroupsOf`: `doc.factions` order, empty factions hidden, cards resolve `fullBodyImage` at the first global year, deceased grayscale, no-art characters get a faction-colored initial); `state.characterId` null shows the index. Opening a character shows the read-only editorial detail page (Direction A「戰記編集」): left paper panel 45% with a 「返回一覽」 back pill (year switcher top-right without an internal-jargon label + race-outlined 「編輯人物」 pill below it in edit mode, B-style race-colored name block with role beside it, meta strip above the avatar row with rounded race/faction pills and 在世／紅色已故 status (inline label+value cells that share one row when wide enough and wrap otherwise), age cell hidden when unknown, avatar tile (no caption) + intro, `node.habits`, pager) beside an always-dark 立繪 stage 55% (giant outlined index numeral, astrolabe line-art backdrop in the race accent, maximized front-view art — legacy three-view sheets crop to the front figure, circular avatar roster rail on the right edge, bottom-right collapsible radar chart with five score numbers from `node.stats` underneath, whose frame sits under the art but chart stays above it). No relations list and no global year; personal years come from `model.personalYearsOf(node)` and live in `state.characterYearKey`. Prev/next, roster clicks, ArrowLeft/ArrowRight; hides the toolbar and shared global year layer. Showcase order follows the edit console's member order (`orderedCharacterNodes` = `doc.nodes` order). The detail rail, pager and ←/→ keys are scoped to the character's index faction (`factionPeersOf`); the profile card's 「角色檔案」 link opens the detail page directly. |
| `js/views/character-motion.js` | 角色檔案 tab motion via the Web Animations API: tab/character entrance, index entrance/exit, directional exit+enter on character switch, vertical year-switch transition, soft content refresh, radar draw-in, and the 戰力數值 collapse/expand height animation. No data or DOM rendering; settles back to base CSS and skips everything under reduced motion. |
| `js/views/character-page.js` *(planned)* | Character profile controller/entry: data mapping, rendering, URL `?id=`, prev/next & roster switching. See §7. |

## `js/ui/` — rendering, cards, dialogs, editors

| File | Responsibility |
| --- | --- |
| `js/ui/render.js` | Theme/edit-mode chrome, view-tab/subtitle/toolbar sync, year picker (`renderYearPicker` / `syncYearLayerHeight`), relation filter legend, race legends, map status, `showToast()`, graph/map state snapshots derived from `viewDocument`. |
| `js/ui/profile-card.js` | Profile card rendering, custom-year dropdown, relation list, action dispatch, three-dot-handle dragging. Detailed rules in §5.3. |
| `js/ui/dialogs.js` | Generic editor dialog shell (supports stacked editor dialogs), image preview modal (avatar / full-body tabs), paged info dialog navigation (slides, prev/next, dots, keyboard). |
| `js/ui/forms.js` | Form field builders, validators, image path helpers (`imageFieldValue`, `resolveImageUrl`, `requiredImageUrl`), `optionalNumber()`. |
| `js/ui/editors.js` | Node, edge, faction, race, and year editors. Node editor includes 「各年份變動」 change cards, 「圖片」 image-set cards, and 「各年份預覽」 table; edge editor has period/content changes; faction editor has the 「圖表方框」 section; year editor takes a year number (era is fixed to 聖曆); IDs are read-only in all editors. Layout details in §5.5. |
| `js/ui/managers.js` | Member / faction / race / year tabs and manager actions inside the edit panel (faction rows carry the edit-mode box eye toggle); edit-mode drag handles before each row's name reorder members, factions, and races (`model.reorderList`, ArrowUp/ArrowDown on the focused handle as fallback); years stay chronological. |
| `js/ui/actions.js` | Add helpers (new node) and delete-with-confirm helpers (node, edge, faction, race, year). |

## Static files, data & tooling

| Path | Responsibility |
| --- | --- |
| `index.html` | Page skeleton and `<dialog>` templates. |
| `styles.css` | All main-app styles, including dark/light themes and responsive layouts. |
| `js/app.js` | Entry point: initializes `GraphView` / `MapView`, loads data, wires static tabs, toolbar, search, keyboard, page-lifecycle events. |
| `data/*.json` | Single source of truth, split by topic: `document.json` (`schemaVersion`, `relationColors`), `fallbacks.json` (`{ faction, race }` fallback IDs), `years.json`, `factions.json` (including optional `box` per faction), `races.json`, `nodes.json`, `edges.json`. `DOCUMENT_DATA_FILES` in `model.js` lists them; app loads them in parallel and combines via `combineDocument()`. |
| `modification.json` | Single-file export format (`schemaVersion: 1`, downloaded by 「匯出 JSON」); gitignored at repo root as an intermediate file. Apply with `npm run split`. |
| `tools/split-data.mjs` | `npm run split [-- path]`: validates an exported `modification.json` and rewrites `data/*.json` via `splitDocument()`. |
| `public/character/` | Character images served with the site: `avatar/` portraits, `full_body/` full-body images (also used as three-view sheets). Reference in `data/nodes.json` as relative `./public/character/...` URLs (not external hosts). |
| `tests/model.test.js` | `node:test` tests for `model.js`: validation, immutable CRUD, year resolution/default-reference rules, nearest-year images, global/custom year helpers, view derivation. |
| `tests/forms.test.js` | Tests for image path helpers and `optionalNumber()` in `forms.js`. |
| `tests/images.test.js` | Tests for cache-busting image URLs and failed-image tracking in `images.js`. |
| `package.json`, `package-lock.json`, `tsconfig.json` | Dev-only type-check/test config; not needed to run the site. |
| `.github/workflows/check.yml` / `static.yml` | PR CI (`npm ci`, typecheck, tests) / GitHub Pages deploy of `main`. |
