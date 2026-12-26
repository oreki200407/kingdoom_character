/**
 * App entry point: boots the graph view, loads modification.json, and wires
 * the static toolbar, search, keyboard, and page-lifecycle events.
 * Dialogs, the profile card, managers, and the graph canvas each own their
 * own DOM listeners in their feature modules.
 */
import { dom } from "./dom.js";
import { openPanelEditor } from "./editors.js";
import { GraphView } from "./graph.js";
import { hydrateIcons } from "./icons.js";
import { openManager } from "./managers.js";
import * as model from "./model.js";
import { renderProfileCard } from "./profile-card.js";
import {
    applyTheme,
    graphState,
    renderLegend,
    showToast,
    syncFilterButtons,
    updateEditUi,
} from "./render.js";
import {
    clearEditSession,
    flushEditSessionSave,
    readEditSession,
} from "./session.js";
import {
    THEME_STORAGE_KEY,
    graph,
    setGraph,
    snapshotOf,
    state,
} from "./state.js";
import {
    applyDoc,
    exportJson,
    refreshGraphOnly,
    selectNode,
    toggleEditMode,
} from "./store.js";

/* --------------------------------- Boot ---------------------------------- */

/**
 * @param {string} message
 */
function showStateError(message) {
    dom.stateTitle.textContent = "無法載入角色關係圖";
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
            onPanelChange(id, patch) {
                const doc = state.doc;
                if (!doc) return;
                const next = {
                    ...doc,
                    panels: doc.panels.map((panel) =>
                        panel.id === id ? { ...panel, ...patch } : panel,
                    ),
                };
                applyDoc(next, { transient: true });
            },
            onPanelEdit(panel) {
                openPanelEditor(panel, false);
            },
            onZoomChange(percent) {
                dom.zoomValue.textContent = `${percent}%`;
            },
        }),
    );
}

async function boot() {
    dom.stateTitle.textContent = "正在載入角色關係圖…";
    dom.stateMessage.hidden = true;
    dom.stateRetry.hidden = true;
    dom.stateScreen.hidden = false;
    dom.app.hidden = true;
    try {
        let response;
        try {
            response = await fetch("./modification.json", {
                cache: "no-store",
            });
        } catch {
            throw new Error(
                "無法讀取 modification.json。請透過 HTTP 伺服器開啟這個資料夾，不要直接雙擊 index.html。",
            );
        }
        if (!response.ok) {
            throw new Error(
                `無法讀取 modification.json（HTTP ${response.status}）。`,
            );
        }
        let parsed;
        try {
            parsed = JSON.parse(await response.text());
        } catch {
            throw new Error("modification.json 不是有效的 JSON。");
        }
        const problem = model.validateDocument(parsed);
        if (problem) throw new Error(`modification.json 格式不符：${problem}`);

        const savedSession = readEditSession();
        const publishedSnapshot = snapshotOf(parsed);
        if (savedSession) {
            state.doc = savedSession.doc;
            state.baselineSnapshot =
                savedSession.baselineSnapshot ?? publishedSnapshot;
            state.dirty = snapshotOf(state.doc) !== state.baselineSnapshot;
            state.editMode = true;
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
        state.activeFilter = "all";

        if (!graph) initGraph();
        applyTheme();
        dom.stateScreen.hidden = true;
        dom.app.hidden = false;
        renderLegend();
        syncFilterButtons();
        dom.search.value = "";
        graph?.update(graphState(), { fit: true });
        updateEditUi();
        renderProfileCard();
        if (savedSession) {
            flushEditSessionSave();
            showToast(
                state.dirty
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

/* ---- Add / list menu ---- */

/**
 * @param {boolean} open
 */
function setAddMenuOpen(open) {
    dom.addMenu.hidden = !open;
    dom.addMenuToggle.setAttribute("aria-expanded", String(open));
}

dom.addMenuToggle.addEventListener("click", (event) => {
    event.stopPropagation();
    setAddMenuOpen(Boolean(dom.addMenu.hidden));
});

dom.addMenu.addEventListener("click", (event) => {
    if (!(event.target instanceof Element)) return;
    const item = /** @type {HTMLElement | null} */ (
        event.target.closest("[data-manager]")
    );
    if (!item) return;
    setAddMenuOpen(false);
    // The menu only carries data-manager="members" | "factions" | "races" | "panels".
    openManager(/** @type {import("./types.js").ManagerKind} */ (
        item.dataset.manager
    ));
});

document.addEventListener("pointerdown", (event) => {
    if (
        !dom.addMenu.hidden &&
        event.target instanceof Node &&
        !dom.addMenuWrap.contains(event.target)
    ) {
        setAddMenuOpen(false);
    }
});

/* ---- Relation filters & search ---- */

document.querySelectorAll("[data-filter]").forEach((element) => {
    const button = /** @type {HTMLElement} */ (element);
    button.addEventListener("click", () => {
        state.activeFilter = button.dataset.filter ?? "all";
        syncFilterButtons();
        refreshGraphOnly();
    });
});

dom.search.addEventListener("input", () => {
    state.search = dom.search.value;
    refreshGraphOnly();
});

/* ---- Zoom, theme & edit controls ---- */

dom.zoomIn.addEventListener("click", () => graph?.zoomIn());
dom.zoomOut.addEventListener("click", () => graph?.zoomOut());
dom.resetView.addEventListener("click", () => {
    graph?.resetView();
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

dom.editToggle.addEventListener("click", toggleEditMode);
dom.exportJson.addEventListener("click", exportJson);
dom.stateRetry.addEventListener("click", () => {
    void boot();
});

/* ---- Keyboard shortcuts ---- */

window.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    if (!dom.addMenu.hidden) {
        setAddMenuOpen(false);
        return;
    }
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
void boot();
