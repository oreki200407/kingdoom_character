# AGENTS.md — Project Guidelines

《亡國之戰》．劇情圖表 (character relationship map + world map) is a pure static frontend site with no build step or backend. Follow these guidelines to keep the project consistent.

## Tech Stack and File Responsibilities

- Use only HTML, CSS, and vanilla JavaScript (ES Modules). Do not introduce frameworks, external fonts, or runtime third-party dependencies.
- Dev-only tooling is limited to `typescript` (type checking with `tsc --noEmit` over JSDoc annotations in `.js` files; nothing is compiled or shipped) and the Node built-in test runner. `node_modules/` is gitignored and must never be committed or deployed.
- `index.html`: Page skeleton and `<dialog>` templates.
- `styles.css`: All styles, including dark/light themes and responsive layouts.
- `js/app.js`: Entry point; initializes GraphView and MapView, loads data, and wires static tabs, toolbar, search, keyboard, and page-lifecycle events.
- `js/dom.js`: Cached DOM element references (fails loudly on missing id).
- `js/state.js`: Shared app state, live `graph`/`mapView` references (`setGraph`/`setMapView`), active year (`activeYearId`), `snapshotOf`, and theme storage key.
- `js/render.js`: Theme and edit-mode UI chrome, view-tab/subtitle/toolbar sync, year layer picker (`renderYearPicker`), relation filter legend, race legends, map status, `showToast`, and graph/map state snapshots (all derived from `viewDocument`).
- `js/session.js`: `localStorage` edit-session draft read/persist/schedule/flush/clear.
- `js/store.js`: Document application and re-render orchestration: `applyDoc`, `renderEverything`, `selectNode`, `refreshGraphOnly`, `setActiveView`, `setActiveYear`, `toggleEditMode`, `exportJson`. `applyDoc` writes the raw document while rendering from `viewDocument(doc, activeYearId)`.
- `js/profile-card.js`: Profile card rendering (resolved for the active year, including the year badge and photo action buttons), collapsible read-only relation list, action click dispatch, and three-dot-handle dragging.
- `js/dialogs.js`: Generic editor dialog shell (supports stacked editor dialogs), image preview modal (avatar / full-body / three-view tabs), and info dialog wiring.
- `js/forms.js`: Form field builders and validators.
- `js/editors.js`: Node, edge, panel, faction, race, and year editors, including the per-year node data section and per-edge year scoping.
- `js/managers.js`: Member/faction/race/panel/year list dialogs, the per-character edge manager dialog (rendered from the active-year view), and manager actions.
- `js/actions.js`: Add helpers (new node/panel) and delete-with-confirm helpers (node, faction, race, panel, year).
- `js/html.js`: `esc()` HTML/SVG escape helper.
- `js/images.js`: Shared image helpers: `imageSrc()` appends a cache-busting version query (keep data paths clean; bump `IMAGE_VERSION` when replacing files at the same path), and failed URLs are remembered for the session so prefilled-but-missing images are not requested repeatedly by graph/map/profile re-renders.
- `js/icons.js`: Inline Material Icons SVG paths (`icon()` for dynamic templates, `hydrateIcons()` for `<span data-icon="…">` placeholders in static HTML). No external icon fonts or packages.
- `js/types.js`: Shared JSDoc `@typedef`s (`KingdomDocument`, `CharacterNode`, `CharacterYearData`, `RelationEdge`, `Panel`, `Faction`, `Race`, `StoryYear`, `Colors`, `ViewKind`, etc.); type-only, no runtime code.
- `js/graph.js`: SVG graph rendering, pan/zoom, two-finger pinch zoom, and canvas drag interactions.
- `js/map.js`: World map view over `public/world_map.webp`: renders characters at `mapX`/`mapY` (race-colored dots, switching to circular avatars at 160% zoom), pan/zoom/pinch, marker selection, edit-mode marker dragging, and the unplaced-character tray.
- `js/geometry.js`: Edge path, fit-to-view, and drag-threshold calculations.
- `js/model.js`: Document validation and all add/replace/delete data operations (including `addYear`/`replaceYear`/`deleteYear`), plus year helpers (`activeYearOf`, `resolveNodeForYear`, `isHiddenInYear`, `edgeAppliesToYear`, `viewDocument`). Data operations must return new objects and must not mutate the existing document.
- `js/constants.js`: Shared constants, default colors, map dimensions, image base directories (`AVATAR_IMAGE_BASE`, `FULL_BODY_IMAGE_BASE`), and the `isRelationType()` type guard.
- `tests/model.test.js`: Unit tests for `model.js` using the built-in `node:test` runner.
- `tests/forms.test.js`: Unit tests for the image path helpers and `optionalNumber()` in `forms.js`.
- `tests/images.test.js`: Unit tests for cache-busting image URLs and failed-image tracking in `images.js`.
- `package.json`, `package-lock.json`, `tsconfig.json`: Dev-only type checking and test configuration; not needed to run the site.
- `modification.json`: Single source of truth and export format (`schemaVersion: 1`).
- `public/character/`: Character images served with the site (`avatar/` portraits, `full_body/` full-body photos, which also serve as three-view sheets). Reference them in `modification.json` with relative `./public/character/...` URLs so they load from the same static host instead of external hosts.

## Code Style

- Format HTML and JavaScript with Prettier: 4-space indentation, double quotes, semicolons, trailing commas, and a print width of about 80.
- Use 2-space indentation in CSS and keep the existing BEM class naming (e.g. `.profile-card__name`, `.profile-card__btn`).
- All user-visible text must be in Traditional Chinese.
- Escape values before inserting HTML; reuse `esc()` and never interpolate unescaped data into `innerHTML`.
- Use Material Icons only, via `icon()` / `hydrateIcons()` from `js/icons.js`; do not add emoji or bare Unicode glyphs for UI icons (existing arrows inside data labels are fine).
- JS modules carry JSDoc types checked by `npm run typecheck` (strict `checkJs`). Shared data shapes live in `js/types.js`; annotate new exported functions and objects.
- Do not leave `console.log` calls or dead code behind.

## Data and Behavior Rules

- Every document change must pass `model.validateDocument()`; `faction` and `race` on nodes must reference existing IDs.
- `neutral` (中立) and `unknown` (未知) are fallback ownership values and cannot be deleted. Do not show a delete button for the neutral faction in the faction manager.
- World map positions are optional `mapX`/`mapY` on nodes, in native `public/world_map.webp` pixels (`MAP_W`/`MAP_H`, 0–802). Both fields must be present together; nodes without them are simply not shown on the map.
- Years (`doc.years`, ordered by time) overlay the base document without changing it. A document must contain at least one year (`validateDocument` rejects an empty or missing `years`); there is no all-years view. `state.activeYearId` is always a valid year ID once a document is loaded (the first year in the document is the default; `modification.json` starts with `聖曆1827年`), and `viewDocument(doc, yearId)` returns the derived view used for the graph, map, profile card, and edge manager. Per-node overrides live in `node.years[yearId]` (`age`, `role`, `note`, `faction`, `image`, `fullBodyImage`, `hidden`; missing fields fall back to the base node, and `hidden: true` hides the node in that year). Per-edge scoping lives in `edge.years` (a list of year IDs; absent or empty means all years; `normalizeEdgeYears` drops empty lists and orders by `doc.years`). Always edit and persist the raw `state.doc` (IDs stay stable) and derive views with `viewDocument`; new edges default to the active year. `deleteYear` refuses to remove the last remaining year (`至少需要保留一個顯示年份`), otherwise removes the year, all node overrides for it (and `node.years` when empty), trims it from edge year lists, and deletes edges that belonged only to that year. When the active year is removed, `applyDoc` falls back to the first remaining year. Keep `SCHEMA_VERSION = 1`.
- Character image fields:
  - `image`: avatar/portrait used on map nodes and in the profile card.
  - `fullBodyImage`: full-body photo used by the profile card button and preview modal; the full-body slot also holds the character's three-view sheet (there is no separate three-view field).
  - Repo images live under `public/character/avatar/` (avatar) and `public/character/full_body/` (full-body / three-view) and are stored in `modification.json` as relative `./public/character/...` URLs. The node editor accepts just the filename (e.g. `tim.png`) and prefixes `AVATAR_IMAGE_BASE` / `FULL_BODY_IMAGE_BASE` from `js/constants.js` on save; the editor displays the short filename for values under those directories. Full URLs (`http(s)://`, `//`, `/`, `./`, `data:image/`) are kept as-is so external images still work. Other URL schemes and `..` path segments are rejected. Empty input means no image. Use `imageFieldValue()` / `resolveImageUrl()` / `requiredImageUrl()` from `js/forms.js`; never prefix ad hoc.
- Edits in edit mode apply immediately and are persisted to `localStorage` as a draft. Leaving edit mode keeps the draft; only page close discards it after the existing warning flow. Do not break draft restore or the unexported-changes indicator.
- Deleting a node, faction, race, or year must show a `window.confirm()` dialog describing the consequences (e.g. related edges are deleted, members fall back to the default value, a deleted year removes node overrides and edges that belonged only to it). The last remaining year cannot be deleted and its delete button is hidden.

## UI and Interaction Rules

- A `<dialog>` may only be closed via its header close button (Material `close` icon) or its "取消 / 關閉" button. Clicking the backdrop or pressing Escape must not close it (use `cancel` event with `preventDefault()`).
- Node editor footer button order: "刪除人物" on the left, then "取消" and the submit button on the right. Do not show the delete button for newly created nodes.
- The profile card can be dragged freely, but only via the three-dot handle centered at its top edge, so text selection and list scrolling are not affected. Keep the card clamped inside the viewport and do not replay its entrance animation after it has been moved.
- The graph supports mouse wheel zoom, drag-to-pan, and two-finger pinch zoom on touch devices. Do not hijack scrolling inside scrollable UI regions on touch devices.
- The world map shares the profile card and selection with the graph. Markers are constant screen size: race-colored dots below 160% zoom, circular avatars (image or initial) at 160% and above; clicking a marker toggles the profile card. In edit mode, placed markers are draggable, the unplaced-character tray lets you pick a character then click the map to place them, and the profile card shows a "從地圖移除" action that clears `mapX`/`mapY` (keeping the character) so they return to the tray for re-placement.
- The image preview modal places its tab selector in the title bar (大頭貼 / 全身照) and gives the remaining space to the image; tall images scroll inside the preview area.
- The year layer selector (`.year-layer`, `#year-picker` / `#year-select`) overlays the top-left of the canvas (`.graph-shell`) for both the graph and map views, with the map's unplaced-character tray shifted below it. It lists only configured years (no all-years option) and must always show one year; the first year in `modification.json` is the default (currently `聖曆1827年`). Switching years updates the graph, world map, profile card, and edge manager. The profile card shows the displayed year badge (`year name` + optional `· 年齡 N`); the node editor's 「年份資料」 section lets the user pick a year from `#node-year-picker`, override fields, clear that year's settings, or preview that year's photos with base-image fallback. Edge editors expose an 「套用年份」 checkbox list (`yearAll` + `edgeYear_<id>`); selecting specific years is required unless 全部年份 is checked (edges without years simply appear in every year). The node editor's year section also has a 「新增年份」 button (`#open-add-year`) that opens the year editor stacked on top and appends the new year's panel to the open form.
- New styles must remain legible in both dark and light themes and respect `prefers-reduced-motion`.
- Below 650px viewport width, keep the mobile layout usable (wrapping toolbar, single-column dialogs).

## Local Skills (gitignored, not committed)

`.claude/` is local-only and listed in `.gitignore`; it is not shared across clones or devices. Before UI work, check `.claude/skills/<name>/SKILL.md` and use the relevant skills if present — if missing, fetch/install the skill yourself or proceed with the rules in this file:

- `verify-ui`: run once at the end of a UI milestone for a batched check (types, tests, and the page at 390 / 768 / 1440 widths). Adapt its template to this repo: use `npm run typecheck` (not `vue-tsc`), `npm test`, and `python -m http.server 8080` (not port 5173); skip checklist items that do not exist here (tabs, statistics, tab rail).
- `ui-ux-pro-max`: use for UI/UX reviews of layout, accessibility, interaction, responsive behavior, typography, and color in both themes.
- `ui-styling`: reference for accessibility, theming, and layout patterns only; ignore its Tailwind / shadcn / Radix recommendations because this repo is plain CSS and vanilla JS.

The other locally installed skills (`banner-design`, `brand`, `design`, `design-system`, `slides`) target branding, slides, or frameworks not used here — do not apply them, and ignore the `.claude/design-system/` and `.claude/ux-refinement/` data. Never commit `.claude/` or add packages suggested by those skills to this project.

## Verification

- After editing JavaScript, run: `npm run typecheck`, `node --check js/app.js`, `node --check js/graph.js`, and `node --check js/model.js`.
- After editing `model.js` or its tests, run `npm test`.
- After editing `modification.json`, confirm it parses with `JSON.parse` and passes `model.validateDocument()`.
- Start the site with `python -m http.server 8080` and open `http://localhost:8080/`. Verify touch gestures on a real device or device emulation.
- Before handing off, confirm `git diff` contains only intended changes and no temporary files or screenshots.

## Git and Commit Conventions

- One commit per logical change. Do not mix formatting-only changes with feature changes.
- Use English conventional commit messages: `feat:`, `fix:`, `style:`, `docs:`, `data:`, `chore:`, optionally with a scope, e.g. `feat(graph): support pinch zoom on touch devices`.
- Never commit secrets or local temporary files (e.g. `.env`, temporary screenshots).
- Only commit, push, or open a pull request when the user explicitly asks.
