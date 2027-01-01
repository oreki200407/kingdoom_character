/**
 * App entry point: boots the graph view, loads the data/*.json files, and wires
 * the static toolbar, search, keyboard, and page-lifecycle events.
 * Dialogs, the profile card, managers, and the graph canvas each own their
 * own DOM listeners in their feature modules.
 */
import { dom } from "./core/dom.js";
import { openFactionEditor, openNodeEditor } from "./ui/editors.js";
import { GraphView } from "./views/graph.js";
import { hydrateIcons } from "./core/icons.js";
import { openManager } from "./ui/managers.js";
import { MapView } from "./views/map.js";
import { removeNodeFromMap } from "./ui/actions.js";
import * as model from "./data/model.js";
import {
    defaultCharacterId,
    initCharacterView,
    orderedCharacterNodes,
    setCharacter,
} from "./views/character-list.js";
import { renderProfileCard } from "./ui/profile-card.js";
import {
    applyTheme,
    graphState,
    mapState,
    renderLegend,
    renderYearPicker,
    showToast,
    syncFilterButtons,
    syncViewUi,
    updateEditUi,
} from "./ui/render.js";
import {
    clearEditSession,
    flushEditSessionSave,
    readEditSession,
} from "./data/session.js";
import {
    MOBILE_VIEWPORT_QUERY,
    THEME_STORAGE_KEY,
    graph,
    isMobileViewport,
    mapView,
    setGraph,
    setMapView,
    snapshotOf,
    state,
} from "./core/state.js";
import {
    applyDoc,
    exportJson,
    refreshGraphOnly,
    selectNode,
    setActiveView,
    setActiveYear,
    toggleEditMode,
} from "./data/store.js";

/** @typedef {import("./core/types.js").ViewKind} ViewKind */

/* --------------------------------- Boot ---------------------------------- */

/**
 * @param {string} message
 */
function showStateError(message) {
    dom.stateTitle.textContent = "無法載入劇情圖表";
    dom.stateMessage.textContent = message;
    dom.stateMessage.hidden = false;
    dom.stateRetry.hidden = false;
    dom.stateScreen.hidden = false;
    dom.app.hidden = true;
}

function initGraph() {
    setGraph(
        new GraphView(dom.svg, {
            onSelect(id) {
                selectNode(id, { toggle: true });
            },
            onNodeMove(id, x, y) {
                const doc = state.doc;
                if (!doc) return;
                const next = {
                    ...doc,
                    nodes: doc.nodes.map((node) =>
                        node.id === id ? { ...node, x, y } : node,
                    ),
                };
                applyDoc(next, { transient: true });
            },
            onEdgeChange(id, patch) {
                const doc = state.doc;
                if (!doc) return;
                const next = {
                    ...doc,
                    edges: doc.edges.map((edge) =>
                        edge.id === id ? { ...edge, ...patch } : edge,
                    ),
                };
                applyDoc(next, { transient: true });
            },
            onBoxChange(factionId, patch) {
                const doc = state.doc;
                if (!doc) return;
                const next = {
                    ...doc,
                    factions: doc.factions.map((faction) =>
                        faction.id === factionId && faction.box
                            ? {
                                  ...faction,
                                  box: { ...faction.box, ...patch },
                              }
                            : faction,
                    ),
                };
                applyDoc(next, { transient: true });
            },
            onBoxEdit(faction) {
                const current =
                    state.doc?.factions.find(
                        (item) => item.id === faction.id,
                    ) ?? faction;
                openFactionEditor(current, false);
            },
            onZoomChange(percent) {
                if (state.activeView !== "graph") return;
                dom.zoomValue.textContent = `${percent}%`;
            },
        }),
    );
}

function initMap() {
    setMapView(
        new MapView(dom.mapView, dom.mapTray, dom.mapTrayControls, {
            onSelect(id) {
                selectNode(id, { toggle: true });
            },
            onNodeMove(id, mapX, mapY) {
                const doc = state.doc;
                if (!doc) return;
                const next = {
                    ...doc,
                    nodes: doc.nodes.map((node) =>
                        node.id === id ? { ...node, mapX, mapY } : node,
                    ),
                };
                applyDoc(next, { transient: true });
            },
            onNodeRemove(id) {
                const node = state.doc?.nodes.find((item) => item.id === id);
                if (node) removeNodeFromMap(node);
            },
            onZoomChange(percent) {
                if (state.activeView !== "map") return;
                dom.zoomValue.textContent = `${percent}%`;
            },
        }),
    );
}

/** @returns {Promise<import("./core/types.js").KingdomDocument>} */
async function loadPublishedDocument() {
    /** @type {import("./core/types.js").DocumentParts} */
    const parts = {};
    await Promise.all(
        model.DOCUMENT_DATA_FILES.map(async ({ key, file, array }) => {
            let response;
            try {
                response = await fetch(`./data/${file}`, {
                    cache: "no-store",
                });
            } catch {
                throw new Error(
                    `無法讀取 data/${file}。請透過 HTTP 伺服器開啟這個資料夾，不要直接雙擊 index.html。`,
                );
            }
            if (!response.ok) {
                throw new Error(
                    `無法讀取 data/${file}（HTTP ${response.status}）。`,
                );
            }
            let content;
            try {
                content = JSON.parse(await response.text());
            } catch {
                throw new Error(`data/${file} 不是有效的 JSON。`);
            }
            if (array && !Array.isArray(content)) {
                throw new Error(`data/${file} 必須是 JSON 陣列。`);
            }
            parts[key] = content;
        }),
    );
    const doc = model.combineDocument(parts);
    const problem = model.validateDocument(doc);
    if (problem) throw new Error(`資料檔格式不符：${problem}`);
    return doc;
}

async function boot() {
    dom.stateTitle.textContent = "正在載入劇情圖表…";
    dom.stateMessage.hidden = true;
    dom.stateRetry.hidden = true;
    dom.stateScreen.hidden = false;
    dom.app.hidden = true;
    try {
        const parsed = await loadPublishedDocument();

        const savedSession = readEditSession(parsed);
        const publishedSnapshot = snapshotOf(parsed);
        const mobileViewport = isMobileViewport();
        if (savedSession) {
            state.doc = savedSession.doc;
            state.baselineSnapshot =
                savedSession.baselineSnapshot ?? publishedSnapshot;
            state.dirty = snapshotOf(state.doc) !== state.baselineSnapshot;
            state.editMode = !mobileViewport;
            state.editSessionActive = true;
        } else {
            state.doc = parsed;
            state.baselineSnapshot = publishedSnapshot;
            state.dirty = false;
            state.editMode = false;
            state.editSessionActive = false;
        }
        state.selectedId = null;
        state.search = "";
        state.activeFilters.clear();
        const firstYearId = (state.doc?.years ?? [])[0]?.id ?? null;
        state.graphYearId = firstYearId;
        state.mapYearId = firstYearId;
        state.characterYearKey = null;
        state.characterId = state.doc ? defaultCharacterId(state.doc) : null;
        state.cardYearByNode = {};

        if (!graph) initGraph();
        if (!mapView) initMap();
        applyTheme();
        dom.stateScreen.hidden = true;
        dom.app.hidden = false;
        renderLegend();
        renderYearPicker();
        syncFilterButtons();
        dom.search.value = "";
        syncViewUi();
        graph?.update(graphState(), { fit: true });
        mapView?.update(mapState(), { fit: true });
        renderProfileCard();
        if (savedSession) {
            flushEditSessionSave();
            showToast(
                mobileViewport
                    ? "已還原上次編輯進度；手機版不支援編輯，請到電腦版編輯"
                    : state.dirty
                      ? "已還原上次未結束的編輯進度"
                      : "已還原上次的編輯模式",
            );
        }
    } catch (error) {
        showStateError(
            error instanceof Error ? error.message : "無法載入資料",
        );
    }
}

/* ------------------------------ Static events ----------------------------- */

/* ---- Edit panel ---- */

dom.editMenuToggle.addEventListener("click", () => {
    openManager();
});

dom.characterView.addEventListener("click", (event) => {
    if (!(event.target instanceof Element)) return;
    const button = event.target.closest("[data-character-edit]");
    if (!button || !state.editMode) return;
    const nodeId = button.getAttribute("data-character-edit");
    const node = state.doc?.nodes.find((item) => item.id === nodeId);
    if (node) openNodeEditor(node, false);
});

dom.editDialog.addEventListener("click", (event) => {
    if (!(event.target instanceof Element)) return;
    if (
        event.target === dom.editDialog ||
        event.target.closest("[data-edit-panel-close]")
    ) {
        dom.editDialog.close();
    }
});

/* ---- Relation filters & search ---- */

document.querySelectorAll("[data-filter]").forEach((element) => {
    const button = /** @type {HTMLElement} */ (element);
    button.addEventListener("click", () => {
        const type = button.dataset.filter;
        if (!type) return;
        if (state.activeFilters.has(type)) state.activeFilters.delete(type);
        else state.activeFilters.add(type);
        syncFilterButtons();
        refreshGraphOnly();
    });
});

dom.search.addEventListener("input", () => {
    state.search = dom.search.value;
    refreshGraphOnly();
});

/* ---- View tabs ---- */

/**
 * @param {string | undefined} value
 * @returns {ViewKind}
 */
function viewFromValue(value) {
    if (value === "map") return "map";
    if (value === "characters") return "characters";
    return "graph";
}

dom.viewTabs.addEventListener("click", (event) => {
    if (!(event.target instanceof Element)) return;
    const tab = event.target.closest("[data-view]");
    if (!(tab instanceof HTMLElement)) return;
    setActiveView(viewFromValue(tab.dataset.view));
});

dom.viewTabs.addEventListener("keydown", (event) => {
    if (
        event.key !== "ArrowLeft" &&
        event.key !== "ArrowRight" &&
        event.key !== "Home" &&
        event.key !== "End"
    ) {
        return;
    }
    const tabs = Array.from(dom.viewTabs.querySelectorAll("[data-view]")).map(
        (element) => /** @type {HTMLElement} */ (element),
    );
    if (!tabs.length) return;
    const current =
        event.target instanceof Element
            ? event.target.closest("[data-view]")
            : null;
    const currentIndex = tabs.findIndex((tab) => tab === current);
    let nextIndex = currentIndex < 0 ? 0 : currentIndex;
    if (event.key === "ArrowRight") {
        nextIndex = (nextIndex + 1) % tabs.length;
    } else if (event.key === "ArrowLeft") {
        nextIndex = (nextIndex - 1 + tabs.length) % tabs.length;
    } else if (event.key === "Home") {
        nextIndex = 0;
    } else if (event.key === "End") {
        nextIndex = tabs.length - 1;
    }
    event.preventDefault();
    const next = tabs[nextIndex];
    next.focus();
    setActiveView(viewFromValue(next.dataset.view));
});

/* ---- Zoom, theme & edit controls ---- */

function activeCanvas() {
    return state.activeView === "map" ? mapView : graph;
}

dom.zoomIn.addEventListener("click", () => activeCanvas()?.zoomIn());
dom.zoomOut.addEventListener("click", () => activeCanvas()?.zoomOut());
dom.resetView.addEventListener("click", () => {
    activeCanvas()?.resetView();
    showToast("已重設視野");
});

dom.themeToggle.addEventListener("click", () => {
    state.theme = state.theme === "dark" ? "light" : "dark";
    try {
        localStorage.setItem(THEME_STORAGE_KEY, state.theme);
    } catch {
        // A blocked localStorage should not break the page.
    }
    applyTheme();
    if (state.doc) refreshGraphOnly();
});

dom.editSwitch.addEventListener("change", () => {
    toggleEditMode();
    // A blocked toggle on mobile leaves edit mode off; put the switch back.
    updateEditUi();
});
dom.exportJson.addEventListener("click", exportJson);
dom.yearTabs.addEventListener("click", (event) => {
    if (!(event.target instanceof Element)) return;
    const tab = /** @type {HTMLElement | null} */ (
        event.target.closest("[data-year-id]")
    );
    if (tab?.dataset.yearId) setActiveYear(tab.dataset.yearId);
});
dom.yearTabs.addEventListener("keydown", (event) => {
    if (!(event.target instanceof Element)) return;
    const tab = /** @type {HTMLElement | null} */ (
        event.target.closest("[data-year-id]")
    );
    if (!tab) return;
    const tabs = [...dom.yearTabs.querySelectorAll("[data-year-id]")];
    const index = tabs.indexOf(tab);
    if (index < 0) return;
    let next = index;
    if (event.key === "ArrowDown" || event.key === "ArrowRight") {
        next = (index + 1) % tabs.length;
    } else if (event.key === "ArrowUp" || event.key === "ArrowLeft") {
        next = (index - 1 + tabs.length) % tabs.length;
    } else if (event.key === "Home") {
        next = 0;
    } else if (event.key === "End") {
        next = tabs.length - 1;
    } else {
        return;
    }
    event.preventDefault();
    const target = /** @type {HTMLElement} */ (tabs[next]);
    setActiveYear(target.dataset.yearId ?? "");
    const active = dom.yearTabs.querySelector(".year-layer__tab.active");
    if (active instanceof HTMLElement) active.focus();
});
dom.stateRetry.addEventListener("click", () => {
    void boot();
});

window
    .matchMedia(MOBILE_VIEWPORT_QUERY)
    .addEventListener("change", (event) => {
        if (event.matches && state.editMode) {
            toggleEditMode();
            showToast("手機版不支援編輯，請到電腦版編輯");
            return;
        }
        updateEditUi();
    });

/* ---- Keyboard shortcuts ---- */

window.addEventListener("keydown", (event) => {
    if (state.activeView !== "characters") return;
    if (
        event.key !== "ArrowLeft" &&
        event.key !== "ArrowRight"
    ) {
        return;
    }
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) {
        return;
    }
    if (document.querySelector("dialog[open]")) return;
    if (
        event.target instanceof Element &&
        event.target.closest(
            "input, textarea, select, [contenteditable='true'], #year-picker, .cv-years",
        )
    ) {
        return;
    }
    const doc = state.doc;
    if (!doc || !doc.nodes.length) return;
    const ordered = orderedCharacterNodes(doc);
    const index = ordered.findIndex((node) => node.id === state.characterId);
    if (index < 0) return;
    const step = event.key === "ArrowLeft" ? -1 : 1;
    const next = ordered[(index + step + ordered.length) % ordered.length];
    event.preventDefault();
    setCharacter(next.id);
});

window.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    if (state.activeView === "map" && mapView?.cancelPlacing()) return;
    if (!state.selectedId) return;
    if (document.querySelector("dialog[open]")) return;
    selectNode(null);
});

/* ---- Draft persistence & page lifecycle ---- */

// While the page stays open, the edit session lives in localStorage. Switching
// tabs flushes the latest draft; actually leaving the page clears it, so an
// unexported session is discarded after the warning below (if there was one).
document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden" && state.editSessionActive) {
        flushEditSessionSave();
    }
});
window.addEventListener("pagehide", () => {
    if (state.editSessionActive) clearEditSession();
});
window.addEventListener("pageshow", (event) => {
    // Returning via the back/forward cache keeps the in-memory edits; resume the
    // local session so they are persisted again.
    if (event.persisted && state.doc && (state.editMode || state.dirty)) {
        state.editSessionActive = true;
        flushEditSessionSave();
        updateEditUi();
    }
});
window.addEventListener("beforeunload", (event) => {
    if (!state.dirty) return;
    // The browser shows its standard "leave site?" prompt. If the user leaves,
    // pagehide discards the local draft; if they stay, it remains untouched.
    event.preventDefault();
    event.returnValue = "";
});

/* ---- Start app ---- */

hydrateIcons();
applyTheme();
initCharacterView();
void boot();
