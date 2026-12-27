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
- `js/profile-card.js`: Profile card rendering (per-year profile selected by its own compact year tab selector, permanent name/race header, photo action buttons, per-view edit action: 「編輯人物」 on the graph vs 「從地圖移除」 on the map), collapsible relation list (single-line rows with inline pencil/trash icon buttons and an add-edge button in edit mode), action click dispatch, and three-dot-handle dragging.
- `js/dialogs.js`: Generic editor dialog shell (supports stacked editor dialogs), image preview modal (avatar / full-body tabs), and info dialog wiring.
- `js/forms.js`: Form field builders and validators.
- `js/editors.js`: Node, edge, panel, faction, race, and year editors, including the node lifecycle/change-point timeline editor, edge period/content change editor, and year editor (era + year number).
- `js/managers.js`: Member/faction/race/panel/year list dialogs and manager actions.
- `js/actions.js`: Add helpers (new node/panel) and delete-with-confirm helpers (node, edge, faction, race, panel, year).
- `js/html.js`: `esc()` HTML/SVG escape helper.
- `js/images.js`: Shared image helpers: `imageSrc()` appends a cache-busting version query (keep data paths clean; bump `IMAGE_VERSION` when replacing files at the same path), and failed URLs are remembered for the session so prefilled-but-missing images are not requested repeatedly by graph/map/profile re-renders.
- `js/icons.js`: Inline Material Icons SVG paths (`icon()` for dynamic templates, `hydrateIcons()` for `<span data-icon="…">` placeholders in static HTML). No external icon fonts or packages.
- `js/types.js`: Shared JSDoc `@typedef`s (`KingdomDocument`, `CharacterNode`, `CharacterChange`, `EdgeChange`, `RelationEdge`, `Panel`, `Faction`, `Race`, `StoryYear`, `Colors`, `ViewKind`, etc.); type-only, no runtime code.
- `js/graph.js`: SVG graph rendering, pan/zoom, two-finger pinch zoom, and canvas drag interactions.
- `js/map.js`: World map view over `public/world_map.webp`: renders characters at `mapX`/`mapY` (race-colored dots, switching to circular avatars at 160% zoom), pan/zoom/pinch, marker selection, edit-mode marker dragging, and the unplaced-character tray.
- `js/geometry.js`: Edge path, fit-to-view, and drag-threshold calculations, plus shared canvas helpers (`round1`, `avatarInitial`, `clientPoint`).
- `js/model.js`: Document validation and all add/replace/delete data operations (including `addYear`/`replaceYear`/`deleteYear`), plus year helpers (`activeYearOf`, `yearLabelFull`, `yearLabelShort`, `characterStatus`, `ageTextForYear`, `resolveNodeForYear`, `edgeCoversYear`, `resolveEdgeForYear`, `viewDocument`). Data operations must return new objects and must not mutate the existing document.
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
- Years (`doc.years`, sorted chronologically by `year`) overlay the base document without changing it. Each year is `{ id, era, year }` (e.g. `聖曆` + `1827`); display it with `yearLabelFull()` (`聖曆1827年`) in managers, dialogs, confirmations, hints, and profile-card status messages, and with `yearLabelShort()` (`1827`) in compact controls (canvas year tabs, profile-card year tabs, timeline cards, edge period selects). A document must contain at least one year (`validateDocument` rejects an empty or missing `years`); year numbers must be unique and strictly increasing, and there is no all-years view. Year-specific UI (the canvas year layer, profile-card year tabs, node editor 年份/lifecycle/change-point/per-year preview sections, and edge editor period/content-change sections) is always shown, even when the document has only one year, so years and characters stay visibly linked. `state.activeYearId` is always a valid year ID once a document is loaded (the first year in the document is the default; `modification.json` starts with `聖曆1827年`), and `viewDocument(doc, yearId)` returns the derived view used for the graph, map, and profile card. Characters have optional `birthYear`/`deathYear` (story year numbers): before `birthYear` is `unborn`, after `deathYear` is `dead` (the death year itself still appears), and age is derived as `year - birthYear` unless a change point sets a manual `age` text. Per-node changes live in `node.timeline`, an array of `{ from: yearId, age?, role?, note?, faction?, image?, fullBodyImage?, hidden? }` sorted by `doc.years`; each field comes from the latest applicable change point that defines it, falling back to the base node (`hidden: true` hides from that year, an explicit `hidden: false` restores). Race, name, coordinates, map position, and panels never change by year; race is treated as a permanent character attribute (plot reveals change the base field, not a timeline change point). Per-edge periods use `edge.fromYear`/`edge.toYear` (inclusive year ids; omitted = unbounded), and `edge.timeline` change points can override `label`/`type`; new edges default to starting at the active year. Always edit and persist the raw `state.doc` (IDs stay stable) and derive views with `viewDocument`. Mutators normalize change-point order by `doc.years`. `deleteYear` refuses to remove the last remaining year (`至少需要保留一個顯示年份`), otherwise removes change points anchored on it, shrinks edge period bounds pointing to it to the nearest surviving year (deleting edges whose period becomes empty), and deletes edges that belonged only to that year. `deleteFaction` remaps base and change-point faction ids to `neutral`. When the active year is removed, `applyDoc` falls back to the first remaining year. `replaceYear` re-sorts timeline change points and rejects a renumbering that would invert any edge period. Keep `SCHEMA_VERSION = 1`.
- Character image fields:
  - `image`: avatar/portrait used on map nodes and in the profile card.
  - `fullBodyImage`: full-body photo used by the profile card button and preview modal; the full-body slot also holds the character's three-view sheet (there is no separate three-view field).
  - Repo images live under `public/character/avatar/` (avatar) and `public/character/full_body/` (full-body / three-view) and are stored in `modification.json` as relative `./public/character/...` URLs. The node editor accepts just the filename (e.g. `tim.png`) and prefixes `AVATAR_IMAGE_BASE` / `FULL_BODY_IMAGE_BASE` from `js/constants.js` on save; the editor displays the short filename for values under those directories. Full URLs (`http(s)://`, `//`, `/`, `./`, `data:image/`) are kept as-is so external images still work. Other URL schemes and `..` path segments are rejected. Empty input means no image. Use `imageFieldValue()` / `resolveImageUrl()` / `requiredImageUrl()` from `js/forms.js`; never prefix ad hoc.
- Edits in edit mode apply immediately and are persisted to `localStorage` as a draft. Leaving edit mode keeps the draft; only page close discards it after the existing warning flow. Do not break draft restore or the unexported-changes indicator.
- Deleting a node, faction, race, or year must show a `window.confirm()` dialog describing the consequences (e.g. related edges are deleted, members fall back to the default value, a deleted year removes change points anchored on it, adjusts edge periods, and deletes edges that belonged only to it). The last remaining year cannot be deleted and its delete button is hidden.

## UI and Interaction Rules

- A `<dialog>` may only be closed via its header close button (Material `close` icon) or its "取消 / 關閉" button. Clicking the backdrop or pressing Escape must not close it (use `cancel` event with `preventDefault()`).
- Node editor footer button order: "刪除人物" on the left, then "取消" and the submit button on the right. Do not show the delete button for newly created nodes.
- The profile card can be dragged freely, but only via the three-dot handle centered at its top edge, so text selection and list scrolling are not affected. Keep the card clamped inside the viewport and do not replay its entrance animation after it has been moved.
- The graph supports mouse wheel zoom, drag-to-pan, and two-finger pinch zoom on touch devices. Do not hijack scrolling inside scrollable UI regions on touch devices.
- Relation type filters are multi-select toggle buttons (`state.activeFilters`, `aria-pressed`); there is no 全部關係 button. Clicking an active type again clears it, and an empty selection shows all relation types (including identity, which has no filter button).
- The world map shares the profile card and selection with the graph. Markers are constant screen size: race-colored dots below 160% zoom, circular avatars (image or initial) at 160% and above; clicking a marker toggles the profile card. In edit mode, placed markers are draggable, the unplaced-character tray lets you pick a character then click the map to place them, and the profile card shows only the 「從地圖移除」 edit action (when the character has a map position) that clears `mapX`/`mapY` (keeping the character) so they return to the tray for re-placement; the graph view shows only 「編輯人物」 instead, so the two actions never appear together.
- The image preview modal places its tab selector in the title bar (大頭貼 / 全身照) and constrains the image to a size-limited stage (no scrolling). The avatar tab uses a compact dialog (`is-avatar-preview`) with a larger avatar, while the full-body tab uses a larger fixed stage with wheel/pinch zoom, drag panning, double-click toggle, and zoom controls (`#preview-tools`) overlaid inside the stage bottom edge (no extra footer row), plus a short wheel/double-click hint hidden on touch/mobile. Its backdrop and panel use a light translucent frosted blur and the stage/image backgrounds stay transparent so transparent-background artwork remains visible in both themes.
- The year layer selector (`.year-layer`, `#year-picker` / `#year-tabs`) is a vertical tab list with an active indicator overlaying the top-left of the canvas (`.graph-shell`) for both the graph and map views; the map's unplaced-character tray is positioned below it using `--year-layer-height`. It is always rendered for both views (an empty `<span class="year-layer__empty">` is shown if a document somehow has no years). It lists only configured years (no all-years option and no `<select>`), shows the compact year number (`yearLabelShort`) with the full label in each tab's `title` and `aria-label`, and always has one active year; the first year in `modification.json` is the default (currently `聖曆1827年`). Clicking a tab or using the arrow keys/Home/End switches the year and updates the graph, world map, and profile card. The profile card keeps the character name and race badge together at the top (race is permanent and not year-scoped) and has its own compact year tab selector (short labels with the full label in each tab's `title`/`aria-label`, arrow keys/Home/End supported) that shares `state.activeYearId` with the canvas year layer; switching either one updates the graph, world map, profile card, and relation list together. Switching to a year where the selected character is `unborn`, `dead`, or `hidden` keeps the profile card open (selection persists across year switches) and shows the status message instead of photo, intro, and relations. The node editor's 「各年份預覽」 table highlights the same `state.activeYearId`. The node editor is organized into collapsible `<details>` sections: 「基本資料」 (id, name, race), 「預設資料」 (default role/faction/intro and avatar/full-body images), 「年份」 (nested collapsible blocks: 「生命週期」 for `birthYear`/`deathYear`, 「年份變化」 for the change-point card list, and 「各年份預覽」), and 「關係圖」 (collapsed by default with graph and map coordinates), regardless of how many years exist. Top-level sections use bordered cards with tinted header bars and accent markers, and nested subsections use separate bordered cards so adjacent sections stay clearly separated. Each change-point card has a start year select, age override, role, faction, intro, avatar, full body, tri-state appearance (inherit / hide from this year / show again from this year), photo preview, and remove; 「新增變更點」 (`#add-timeline-btn`) adds a card for the next unused year, and 「新增年份」 (`#open-add-year`) opens the year editor stacked on top and refreshes the selects/preview. The edge editor shows collapsible 「關係期間」 (`fromYear`/`toYear` selects) and 「關係內容變更」 change-point cards (`label`/`type`) for every document; new edges default to starting at the active year. The year editor takes an era + year number with a live full/short preview.
- New styles must remain legible in both dark and light themes and respect `prefers-reduced-motion`.
- Below 650px viewport width, keep the mobile layout usable (wrapping toolbar, single-column dialogs).
- Editing is disabled on mobile viewports (`MOBILE_VIEWPORT_QUERY` / `isMobileViewport()` in `js/state.js`, max-width 650px): tapping 「編輯模式」 keeps edit mode off and shows the toast 「手機版不支援編輯，請到電腦版編輯」; saved edit sessions restore read-only on mobile, crossing into mobile while editing exits edit mode, and manager dialogs show the mobile read-only hint. Edit-only UI stays hidden because `state.editMode` remains false.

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
