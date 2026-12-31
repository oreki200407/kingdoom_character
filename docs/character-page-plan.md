# Character Profile Pages & GSAP Motion (research notes, planned)

Linked from `AGENTS.md` §7. Read this before starting character-page work.

> The standalone `character.html` plan below is superseded by the third tab 「角色檔案」 (`js/views/character-list.js`, Direction A「戰記編集」). The GSAP motion research remains reference material.
>
> **Implemented (2026-12-31):** tab motion uses the browser's native Web Animations API instead of a vendored library — `js/core/motion.js` (helper + reduced-motion guard) and `js/views/character-motion.js` (initial/character entrance, directional exit+enter, year-switch transition, radar draw-in, 戰力數值 collapse/expand), wired from `js/views/character-list.js`. No `vendor/gsap/` is present; keep it that way unless a future task explicitly needs GSAP-only features.

## Scope

- Do **not** force animations into `graph.js` / `map.js`: their SVG/HTML is re-rendered on every selection, drag, search, filter, and year change; per-render animation would fight interactions and replay constantly.
- The motion showcase will be dedicated full-page character profile pages styled after `https://kinioto-anime.com/character/mitsuki.html` (full-screen hero, directional character-switch transitions, sticky character roster).
- Use the reference for layout rhythm and motion study only. Never copy its images, fonts, CSS files, or copy. All UI copy here is Traditional Chinese and uses existing theme tokens and Material Icons.

## Reference page breakdown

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

## Planned files & implementation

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

## Motion & implementation rules

- Animate **transform and opacity only** (`x`, `y`, `scale`, `scaleX`, `rotation`, `autoAlpha`). Avoid the reference's layout-animating `width` / `height` / `flex-basis` grow/shrink — use fixed roster slots and animate `scale` instead (no layout thrash). Use `will-change` sparingly only on elements that actually animate; use CSS `overflow: hidden` masks for index/name reveals.
- Use **one GSAP timeline per entrance** with position parameters/labels and `defaults: { ease, duration }`, not chained `delay`s.
- Lock rapid prev/next clicks or use `overwrite` so overlapping timelines cannot leave elements mid-state; end with clean final styles (`clearProps` for temporary transforms if CSS hover states must resume).
- Avoid flash before JS runs: initial hidden states only when motion is active (early class or CSS gated by `prefers-reduced-motion`); if JS fails, content must remain visible/readable. On `prefers-reduced-motion: reduce`, skip timelines and render final state immediately.
- Below-the-fold sections use `ScrollTrigger` with `once` / batch reveals and `ScrollTrigger.refresh()` after swapping character content; kill/revert contexts on switch; never create ScrollTriggers inside a parent timeline.
- Accessibility & layout: prev/next and roster entries are real `<button>`/`<a>` elements with `aria-label`, `aria-current` or `aria-pressed`, visible `:focus-visible`; decorative duplicate background/exit cards are `aria-hidden="true"`; text stays selectable; character page itself is read-only.

## Quick start checklist for the first character page

1. Read `.claude/skills/gsap-core/SKILL.md`, `gsap-timeline`, `gsap-scrolltrigger`, `gsap-performance`.
2. Vendor GSAP 3.15.1 ESM into `vendor/gsap/` and add `js/core/motion.js`; move the loader from `js/app.js` into `js/data/load.js`.
3. Add `js/views/character-motion.js`, `js/views/character-page.js`, `character.html`, `character.css` for hero + roster + info + relation/history sections from `data/nodes.json` via model helpers.
4. Verify like `verify-ui`: `npm run typecheck`, `npm test`, `node --check` on new/changed JS, serve with `python -m http.server 8080`, check `/character.html` at 390 / 768 / 1440 widths in both themes; test initial entrance, prev/next both directions (art rotation continues ±50°), roster/counter updates, keyboard arrows, reduced-motion final state, missing-image fallback, no console errors or horizontal overflow.
