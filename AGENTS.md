# AGENTS.md — Project Guidelines

《亡國之戰》 Character Relationship Map is a pure static frontend site with no build step, package manager, or backend. Follow these guidelines to keep the project consistent.

## Tech Stack and File Responsibilities

- Use only HTML, CSS, and vanilla JavaScript (ES Modules). Do not introduce frameworks, external fonts, or third-party dependencies.
- `index.html`: Page skeleton and `<dialog>` templates.
- `styles.css`: All styles, including dark/light themes and responsive layouts.
- `js/app.js`: Data loading, state management, toolbar, profile card, managers, edit dialogs, image preview, and JSON export.
- `js/graph.js`: SVG graph rendering, pan/zoom, two-finger pinch zoom, and canvas drag interactions.
- `js/geometry.js`: Edge path and fit-to-view calculations.
- `js/model.js`: Document validation and all add/replace/delete data operations. Data operations must return new objects and must not mutate the existing document.
- `js/constants.js`: Shared constants and default colors.
- `modification.json`: Single source of truth and export format (`schemaVersion: 1`).
- `assets/character/`: Character image directory.

## Code Style

- Format HTML and JavaScript with Prettier: 4-space indentation, double quotes, semicolons, trailing commas, and a print width of about 80.
- Use 2-space indentation in CSS and keep the existing BEM class naming (e.g. `.profile-card__name`, `.profile-card__btn`).
- All user-visible text must be in Traditional Chinese.
- Escape values before inserting HTML; reuse `esc()` and never interpolate unescaped data into `innerHTML`.
- Do not leave `console.log` calls or dead code behind.

## Data and Behavior Rules

- Every document change must pass `model.validateDocument()`; `faction` and `race` on nodes must reference existing IDs.
- `neutral` (中立) and `unknown` (未知) are fallback ownership values and cannot be deleted. Do not show a delete button for the neutral faction in the faction manager.
- Character image fields:
  - `image`: avatar/portrait used on map nodes and in the profile card.
  - `fullBodyImage`: full-body photo used by the profile card button and modal.
  - Both fields take a full image URL (e.g. `https://example.com/avatar.png`); the app never prefixes a directory. Accepted forms: `http(s)://`, protocol-relative `//`, root-relative `/`, `./`, or `data:image/`; anything else is rejected in the form. Empty input means no image.
- Edits in edit mode apply immediately and are persisted to `localStorage` as a draft. Leaving edit mode keeps the draft; only page close discards it after the existing warning flow. Do not break draft restore or the unexported-changes indicator.
- Deleting a node, faction, or race must show a `window.confirm()` dialog describing the consequences (e.g. related edges are deleted, members fall back to the default value).

## UI and Interaction Rules

- A `<dialog>` may only be closed via its header ✕ button or its "取消 / 關閉" button. Clicking the backdrop or pressing Escape must not close it (use `cancel` event with `preventDefault()`).
- Node editor footer button order: "刪除人物" on the left, then "取消" and the submit button on the right. Do not show the delete button for newly created nodes.
- The profile card can be dragged freely, but only via the three-dot handle centered at its top edge, so text selection and list scrolling are not affected. Keep the card clamped inside the viewport and do not replay its entrance animation after it has been moved.
- The graph supports mouse wheel zoom, drag-to-pan, and two-finger pinch zoom on touch devices. Do not hijack scrolling inside scrollable UI regions on touch devices.
- The image preview modal places its tab selector in the title bar and gives the remaining space to the image; tall images scroll inside the preview area.
- New styles must remain legible in both dark and light themes and respect `prefers-reduced-motion`.
- Below 650px viewport width, keep the mobile layout usable (wrapping toolbar, single-column dialogs).

## Verification

- After editing JavaScript, run: `node --check js/app.js`, `node --check js/graph.js`, and `node --check js/model.js`.
- After editing `modification.json`, confirm it parses with `JSON.parse` and passes `model.validateDocument()`.
- Start the site with `python -m http.server 8080` and open `http://localhost:8080/`. Verify touch gestures on a real device or device emulation.
- Before handing off, confirm `git diff` contains only intended changes and no temporary files or screenshots.

## Git and Commit Conventions

- One commit per logical change. Do not mix formatting-only changes with feature changes.
- Use English conventional commit messages: `feat:`, `fix:`, `style:`, `docs:`, `data:`, `chore:`, optionally with a scope, e.g. `feat(graph): support pinch zoom on touch devices`.
- Never commit secrets or local temporary files (e.g. `.env`, temporary screenshots).
- Only commit, push, or open a pull request when the user explicitly asks.
