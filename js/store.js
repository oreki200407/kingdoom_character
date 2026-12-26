/**
 * Document store: applies immutable updates from model.js to the in-memory
 * document, tracks the dirty flag and localStorage draft, and triggers the
 * UI re-renders that depend on the document, selection, or edit mode.
 */
import { dom } from "./dom.js";
import { renderEdgeManager, renderManager } from "./managers.js";
import { viewDocument } from "./model.js";
import { renderProfileCard } from "./profile-card.js";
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
} from "./render.js";
import { flushEditSessionSave, scheduleEditSessionSave } from "./session.js";
import {
    graph,
    isMobileViewport,
    mapView,
    snapshotOf,
    state,
} from "./state.js";

/** @typedef {import("./types.js").KingdomDocument} KingdomDocument */
/** @typedef {import("./types.js").ViewKind} ViewKind */

/**
 * @typedef {Object} ApplyDocOptions
 * @property {string | null} [selectedId]
 * @property {string | null} [activeYearId]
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
    if (options.activeYearId !== undefined) {
        state.activeYearId = options.activeYearId;
        state.profileYearId = options.activeYearId;
    }
    if (
        !state.activeYearId ||
        !(next.years ?? []).some((year) => year.id === state.activeYearId)
    ) {
        state.activeYearId = (next.years ?? [])[0]?.id ?? null;
    }
    if (
        !state.profileYearId ||
        !(next.years ?? []).some((year) => year.id === state.profileYearId)
    ) {
        state.profileYearId = state.activeYearId;
    }
    const view = viewDocument(next, state.activeYearId);
    if (options.selectedId !== undefined) {
        state.selectedId = options.selectedId;
    } else if (
        state.selectedId &&
        !view.nodes.some((node) => node.id === state.selectedId)
    ) {
        state.selectedId = null;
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
        if (state.manager) renderManager();
        if (state.edgeManagerNodeId) renderEdgeManager();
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
    if (state.manager) renderManager();
    if (state.edgeManagerNodeId) renderEdgeManager();
}

export function refreshGraphOnly() {
    graph?.update(graphState());
    mapView?.update(mapState());
}

/**
 * Switches the displayed timeline year layer. A year must always be shown, so
 * an unknown id falls back to the first year in the document.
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
    if (state.activeYearId === nextId) return;
    state.activeYearId = nextId;
    state.profileYearId = nextId;
    mapView?.cancelPlacing();
    if (state.selectedId) {
        const view = viewDocument(doc, state.activeYearId);
        if (!view.nodes.some((node) => node.id === state.selectedId)) {
            state.selectedId = null;
        }
    }
    renderEverything();
}

/**
 * @param {ViewKind} view
 */
export function setActiveView(view) {
    if (state.activeView === view) return;
    state.activeView = view;
    syncViewUi();
    if (view === "map") mapView?.show();
    const percent =
        view === "map"
            ? mapView?.getZoomPercent()
            : graph?.getZoomPercent();
    dom.zoomValue.textContent = `${percent ?? 100}%`;
}

/**
 * @param {string | null} id
 * @param {{ toggle?: boolean, keepProfileYear?: boolean }} [options]
 */
export function selectNode(
    id,
    { toggle = false, keepProfileYear = false } = {},
) {
    if (id === null) {
        state.selectedId = null;
    } else if (toggle && state.selectedId === id) {
        state.selectedId = null;
    } else {
        state.selectedId = id;
        if (!keepProfileYear) state.profileYearId = state.activeYearId;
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
    showToast("已匯出 JSON 檔");
}
