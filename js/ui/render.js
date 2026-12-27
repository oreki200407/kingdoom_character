/**
 * Shared view updates: theme, edit-mode chrome, relation/race legends, and
 * toast notifications. These helpers only read state and write to the DOM.
 */
import {
    RELATION_TYPES,
    RELATION_TYPE_LABELS,
    isRelationType,
} from "../core/constants.js";
import { dom } from "../core/dom.js";
import { esc } from "../core/html.js";
import { icon } from "../core/icons.js";
import {
    characterStatus,
    hasMapPosition,
    mapDocument,
    viewDocument,
    yearLabelFull,
    yearLabelShort,
} from "../data/model.js";
import { isMobileViewport, state, viewYearId } from "../core/state.js";

/** @typedef {import("../core/types.js").GraphState} GraphState */
/** @typedef {import("../core/types.js").MapState} MapState */
/** @typedef {import("../core/types.js").ViewKind} ViewKind */

/** @type {Record<ViewKind, { main: string, note: string }>} */
const VIEW_COPY = {
    graph: {
        main: "點選人物查看角色資訊與相關連線，再點同一人物、點空白處或按 Esc 即可取消篩選。",
        note: "人物卡片顏色代表種族；連線顏色代表關係類型。箭頭表示關係方向。",
    },
    map: {
        main: "點選地圖上的人物標記開啟角色資訊卡；拖曳空白處平移、滾輪或雙指縮放。",
        note: "縮小時以種族顏色圓點標示所在位置，放大至 160% 以上改為圓形人物頭貼。",
    },
};

/** @type {Record<ViewKind, { edit: string, browse: string }>} */
const CANVAS_HINTS = {
    graph: {
        edit: "編輯模式：拖曳人物、連線與方框；雙擊方框可修改文字",
        browse: "拖曳空白處平移・滾輪縮放・點選人物查看資訊",
    },
    map: {
        edit: "編輯模式：左上角清單可切換放置／刪除模式；放置模式點選人物後點擊地圖放置，拖曳標記調整位置；刪除模式點擊標記從地圖移除",
        browse: "拖曳空白處平移・滾輪縮放・點選人物標記查看資訊卡",
    },
};

/** @type {number | null} */
let toastTimer = null;

/** @param {string} message */
export function showToast(message) {
    dom.toast.textContent = message;
    dom.toast.classList.add("show");
    if (toastTimer !== null) window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => {
        toastTimer = null;
        dom.toast.classList.remove("show");
    }, 3800);
}

/**
 * @param {import("../core/types.js").KingdomDocument} doc
 * @returns {Set<string>}
 */
function deadNodeIds(doc) {
    const yearId = state.graphYearId;
    return new Set(
        doc.nodes
            .filter(
                (node) => characterStatus(doc, node, yearId) === "dead",
            )
            .map((node) => node.id),
    );
}

/** @returns {GraphState} */
export function graphState() {
    const doc = state.doc;
    return {
        doc: doc ? viewDocument(doc, state.graphYearId) : null,
        selectedId: state.selectedId,
        activeFilters: state.activeFilters,
        search: state.search,
        editMode: state.editMode,
        dark: state.theme === "dark",
        deadIds: doc ? deadNodeIds(doc) : new Set(),
    };
}

/** @returns {MapState} */
export function mapState() {
    return {
        doc: state.doc ? mapDocument(state.doc, state.mapYearId) : null,
        selectedId: state.selectedId,
        editMode: state.editMode,
        dark: state.theme === "dark",
    };
}

export function renderYearPicker() {
    const doc = state.doc;
    const years = doc?.years ?? [];
    const currentId = viewYearId();
    const activeId =
        years.find((year) => year.id === currentId)?.id ??
        years[0]?.id ??
        "";
    dom.yearTabs.innerHTML = years.length
        ? years
              .map((year) => {
                  const active = year.id === activeId;
                  const fullLabel = yearLabelFull(year);
                  return `<button class="year-layer__tab${active ? " active" : ""}" type="button" role="tab" aria-selected="${active}" tabindex="${active ? "0" : "-1"}" title="${esc(fullLabel)}" aria-label="${esc(fullLabel)}" data-year-id="${esc(year.id)}">${esc(yearLabelShort(year))}</button>`;
              })
              .join("")
        : '<span class="year-layer__empty">尚未設定年份</span>';
    syncYearLayerHeight();
}

/** Keeps the map tray below the year layer when its size changes. */
export function syncYearLayerHeight() {
    const shell = dom.yearLayer.parentElement;
    if (shell instanceof HTMLElement) {
        shell.style.setProperty(
            "--year-layer-height",
            `${dom.yearLayer.offsetHeight}px`,
        );
    }
}

export function applyTheme() {
    const dark = state.theme === "dark";
    document.body.classList.toggle("dark", dark);
    dom.themeToggle.innerHTML = dark
        ? `${icon("light_mode")}淺色模式`
        : `${icon("dark_mode")}黑暗模式`;
    dom.themeToggle.setAttribute("aria-pressed", String(dark));
}

export function updateEditUi() {
    document.body.classList.toggle("edit-mode", state.editMode);
    dom.editToggle.innerHTML = `${icon("edit")}編輯模式：${state.editMode ? "ON" : "OFF"}`;
    dom.editToggle.classList.toggle("active", state.editMode);
    dom.editToggle.setAttribute("aria-pressed", String(state.editMode));
    dom.editToggle.title = isMobileViewport()
        ? "手機版不支援編輯，請到電腦版編輯"
        : "";
    // Keep the unsaved badge visible after leaving edit mode too, until the
    // changes are exported or the page is closed.
    dom.editStatus.hidden = !state.editMode && !state.dirty;
    dom.editStatus.textContent = state.dirty
        ? "有未匯出的變更"
        : "沒有未匯出的變更";
    dom.editStatus.className = `save-status ${state.dirty ? "dirty" : "saved"}`;
    const hints = CANVAS_HINTS[state.activeView];
    dom.canvasHint.textContent = state.editMode ? hints.edit : hints.browse;
}

/** Synchronises the tab bar, per-view toolbar rows, header copy, and hints. */
export function syncViewUi() {
    const view = state.activeView;
    document.querySelectorAll("[data-view]").forEach((element) => {
        const tab = /** @type {HTMLElement} */ (element);
        const active = tab.dataset.view === view;
        tab.classList.toggle("active", active);
        tab.setAttribute("aria-selected", String(active));
        tab.tabIndex = active ? 0 : -1;
    });
    const isMap = view === "map";
    dom.svg.toggleAttribute("hidden", isMap);
    dom.graphFilterRow.hidden = isMap;
    dom.mapView.hidden = !isMap;
    dom.mapInfoRow.hidden = !isMap;
    const copy = VIEW_COPY[view];
    dom.viewSubMain.textContent = copy.main;
    dom.viewSubNote.textContent = copy.note;
    updateEditUi();
}

/**
 * Colour hints live in the filter row itself: each relation filter carries its
 * edge colour, and the race dots sit at the far right. Filters are multi-select
 * toggles; identity stays a valid edge type but intentionally has no button.
 */
export function renderLegend() {
    const doc = state.doc;
    if (!doc) return;
    const filterTypes = RELATION_TYPES.filter((type) => type !== "identity");
    document.querySelectorAll("[data-filter]").forEach((element) => {
        const button = /** @type {HTMLElement} */ (element);
        const type = button.dataset.filter;
        if (!type || !isRelationType(type)) return;
        button.innerHTML = `<i class="filter-swatch" style="background:${esc(doc.relationColors[type])}"></i>${esc(RELATION_TYPE_LABELS[type])}`;
    });
    /** @type {Set<string>} */
    const shown = new Set(filterTypes);
    document.querySelectorAll("[data-filter]").forEach((element) => {
        const button = /** @type {HTMLElement} */ (element);
        if (!shown.has(button.dataset.filter ?? "")) button.remove();
    });
    const raceHtml = doc.races
        .map(
            (race) =>
                `<span class="race-legend-item"><i class="race-swatch" style="background:${esc(race.colors.fill)};border-color:${esc(race.colors.stroke)}"></i>${esc(race.name)}</span>`,
        )
        .join("");
    dom.raceLegend.innerHTML = raceHtml;
    dom.mapRaceLegend.innerHTML = raceHtml;
    renderMapStatus();
}

/** Updates the map toolbar count; cheap enough to run while dragging. */
export function renderMapStatus() {
    const doc = state.doc
        ? mapDocument(state.doc, state.mapYearId)
        : null;
    if (!doc) return;
    const placed = doc.nodes.filter(hasMapPosition).length;
    dom.mapStatus.textContent = placed
        ? `已在地圖上標記 ${placed} / ${doc.nodes.length} 位人物`
        : "尚未在地圖上標記任何人物";
}

export function syncFilterButtons() {
    document.querySelectorAll("[data-filter]").forEach((element) => {
        const button = /** @type {HTMLElement} */ (element);
        const active = state.activeFilters.has(button.dataset.filter ?? "");
        button.classList.toggle("active", active);
        button.setAttribute("aria-pressed", String(active));
    });
}
