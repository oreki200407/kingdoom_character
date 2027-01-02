/**
 * Document store: applies immutable updates from model.js to the in-memory
 * document, tracks the dirty flag and localStorage draft, and triggers the
 * UI re-renders that depend on the document, selection, or edit mode.
 */
import { dom } from "../core/dom.js";
import { renderManager } from "../ui/managers.js";
import { renderProfileCard } from "../ui/profile-card.js";
import { renderCharacterView } from "../views/character-list.js";
import {
    applyTheme,
    graphState,
    mapState,
    renderLegend,
    renderMapStatus,
    renderYearPicker,
    showToast,
    syncFilterButtons,
    syncViewUi,
    updateEditUi,
} from "../ui/render.js";
import { flushEditSessionSave, scheduleEditSessionSave } from "./session.js";
import * as model from "./model.js";
import {
    graph,
    isMobileViewport,
    mapView,
    snapshotOf,
    state,
} from "../core/state.js";

/** @typedef {import("../core/types.js").KingdomDocument} KingdomDocument */
/** @typedef {import("../core/types.js").ViewKind} ViewKind */

/**
 * @typedef {Object} ApplyDocOptions
 * @property {string | null} [selectedId]
 * @property {string | null} [graphYearId]
 * @property {string | null} [mapYearId]
 * @property {boolean} [transient]
 */

/**
 * Apply a new document in memory. `transient` skips card/manager rerenders
 * while dragging so an open info card does not flicker.
 * @param {KingdomDocument} next
 * @param {ApplyDocOptions} [options]
 */
export function applyDoc(next, options = {}) {
    state.doc = next;
    if (options.graphYearId !== undefined) {
        state.graphYearId = options.graphYearId;
    }
    if (options.mapYearId !== undefined) {
        state.mapYearId = options.mapYearId;
    }
    const firstYearId = (next.years ?? [])[0]?.id ?? null;
    const hasYear = (/** @type {string | null} */ id) =>
        Boolean(id) && (next.years ?? []).some((year) => year.id === id);
    if (!hasYear(state.graphYearId)) state.graphYearId = firstYearId;
    if (!hasYear(state.mapYearId)) state.mapYearId = firstYearId;
    if (options.selectedId !== undefined) {
        state.selectedId = options.selectedId;
    } else if (
        state.selectedId &&
        !next.nodes.some((node) => node.id === state.selectedId)
    ) {
        state.selectedId = null;
    }
    if (
        state.characterId &&
        !next.nodes.some((node) => node.id === state.characterId)
    ) {
        state.characterId = null;
    }
    const characterNode = next.nodes.find(
        (node) => node.id === state.characterId,
    );
    if (
        characterNode &&
        state.characterYearKey &&
        !model
            .personalYearsOf(characterNode)
            .some((year) => model.yearKeyOf(year) === state.characterYearKey)
    ) {
        state.characterYearKey = null;
    }
    for (const [nodeId, yearKey] of Object.entries(state.cardYearByNode)) {
        const node = next.nodes.find((item) => item.id === nodeId);
        if (!node) {
            delete state.cardYearByNode[nodeId];
            continue;
        }
        if (
            yearKey &&
            !model
                .customYearsOf(next, node)
                .some((year) => model.yearKeyOf(year) === yearKey)
        ) {
            delete state.cardYearByNode[nodeId];
        }
    }
    state.dirty = snapshotOf(next) !== state.baselineSnapshot;
    scheduleEditSessionSave();
    if (!options.transient) renderLegend();
    else renderMapStatus();
    graph?.update(graphState());
    mapView?.update(mapState());
    updateEditUi();
    if (!options.transient) {
        renderYearPicker();
        renderProfileCard();
        renderCharacterView();
        if (state.manager) renderManager();
    }
}

/** Re-renders every data-dependent surface. Used after structural changes. */
export function renderEverything() {
    if (!state.doc) return;
    applyTheme();
    renderLegend();
    renderYearPicker();
    syncFilterButtons();
    dom.search.value = state.search;
    graph?.update(graphState());
    mapView?.update(mapState());
    updateEditUi();
    renderProfileCard();
    renderCharacterView();
    if (state.manager) renderManager();
}

export function refreshGraphOnly() {
    graph?.update(graphState());
    mapView?.update(mapState());
}

/**
 * Switches the current view's global year layer. The graph and map years are
 * independent; a year must always be shown, so an unknown id falls back to the
 * first year in the document.
 * @param {string | null} yearId
 */
export function setActiveYear(yearId) {
    const doc = state.doc;
    if (!doc) return;
    const years = doc.years ?? [];
    const nextId =
        yearId && years.some((year) => year.id === yearId)
            ? yearId
            : (years[0]?.id ?? null);
    const view = state.activeView;
    if (view === "map") {
        if (state.mapYearId === nextId) return;
        state.mapYearId = nextId;
        mapView?.cancelPlacing();
    } else {
        if (state.graphYearId === nextId) return;
        state.graphYearId = nextId;
    }
    // Keep the profile card open across year switches, including years where
    // the selected character is absent, so the card can show that status.
    renderEverything();
}

/**
 * Switch the active view. Entering the 角色檔案 tab lands on the character
 * index unless the caller already chose a character (profile card link).
 * @param {ViewKind} view
 * @param {{ keepCharacter?: boolean }} [options]
 */
export function setActiveView(view, options = {}) {
    if (state.activeView === view) return;
    if (view === "characters" && !options.keepCharacter) {
        state.characterId = null;
    }
    state.activeView = view;
    syncViewUi();
    renderYearPicker();
    renderProfileCard();
    renderCharacterView();
    if (view === "map") mapView?.show();
    if (view === "graph" || view === "map") {
        const percent =
            view === "map"
                ? mapView?.getZoomPercent()
                : graph?.getZoomPercent();
        dom.zoomValue.textContent = `${percent ?? 100}%`;
    }
}

/**
 * Selects a graph-card custom year for a character by year key. Passing null
 * returns the card to following the graph's global year. This never changes
 * the global year, graph, or map.
 * @param {string} nodeId
 * @param {string | null} yearKey
 */
export function setCardYear(nodeId, yearKey) {
    const doc = state.doc;
    if (!doc || !nodeId) return;
    const node = doc.nodes.find((item) => item.id === nodeId);
    if (!node) return;
    if (yearKey) {
        const valid = model
            .customYearsOf(doc, node)
            .some((year) => model.yearKeyOf(year) === yearKey);
        if (!valid) return;
        state.cardYearByNode[nodeId] = yearKey;
    } else {
        delete state.cardYearByNode[nodeId];
    }
    renderProfileCard();
}

/**
 * @param {string | null} id
 * @param {{ toggle?: boolean }} [options]
 */
export function selectNode(id, { toggle = false } = {}) {
    if (id === null) {
        state.selectedId = null;
    } else if (toggle && state.selectedId === id) {
        state.selectedId = null;
    } else {
        state.selectedId = id;
    }
    refreshGraphOnly();
    renderProfileCard();
}

export function toggleEditMode() {
    if (!state.editMode && isMobileViewport()) {
        showToast("手機版不支援編輯，請到電腦版編輯");
        return;
    }
    if (state.editMode) {
        // Leaving edit mode only hides the editing tools. The edited document stays
        // on screen and in localStorage, and re-entering edit mode continues it.
        state.editMode = false;
    } else {
        state.editMode = true;
        state.editSessionActive = true;
        flushEditSessionSave();
    }
    renderEverything();
}

export function exportJson() {
    if (!state.doc) return;
    const snapshot = snapshotOf(state.doc);
    const text = `${JSON.stringify(state.doc, null, 2)}\n`;
    const blob = new Blob([text], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "modification.json";
    link.style.display = "none";
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    state.baselineSnapshot = snapshot;
    state.dirty = false;
    if (state.editSessionActive) flushEditSessionSave();
    updateEditUi();
    showToast("已匯出 JSON 檔（可用 npm run split 寫回 data/）");
}
