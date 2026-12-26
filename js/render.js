/**
 * Shared view updates: theme, edit-mode chrome, relation/race legends, and
 * toast notifications. These helpers only read state and write to the DOM.
 */
import {
    RELATION_TYPES,
    RELATION_TYPE_LABELS,
    isRelationType,
} from "./constants.js";
import { dom } from "./dom.js";
import { esc } from "./html.js";
import { icon } from "./icons.js";
import {
    hasMapPosition,
    viewDocument,
    yearLabelFull,
    yearLabelShort,
} from "./model.js";
import { isMobileViewport, state } from "./state.js";

/** @typedef {import("./types.js").GraphState} GraphState */
/** @typedef {import("./types.js").MapState} MapState */
/** @typedef {import("./types.js").ViewKind} ViewKind */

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
        edit: "編輯模式：從左上角清單點選人物後點擊地圖放置；拖曳標記調整位置，點選標記可開啟資訊卡並從地圖移除",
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

/** @returns {GraphState} */
export function graphState() {
    return {
        doc: state.doc
            ? viewDocument(state.doc, state.activeYearId)
            : null,
        selectedId: state.selectedId,
        activeFilter: state.activeFilter,
        search: state.search,
        editMode: state.editMode,
        dark: state.theme === "dark",
    };
}

/** @returns {MapState} */
export function mapState() {
    return {
        doc: state.doc
            ? viewDocument(state.doc, state.activeYearId)
            : null,
        selectedId: state.selectedId,
        editMode: state.editMode,
        dark: state.theme === "dark",
    };
}

export function renderYearPicker() {
    const doc = state.doc;
    const years = doc?.years ?? [];
    const activeId =
        years.find((year) => year.id === state.activeYearId)?.id ??
        years[0]?.id ??
        "";
    dom.yearSelect.innerHTML = years
        .map(
            (year) =>
                `<option value="${esc(year.id)}" title="${esc(yearLabelFull(year))}"${year.id === activeId ? " selected" : ""}>${esc(yearLabelShort(year))}</option>`,
        )
        .join("");
    dom.yearSelect.value = activeId;
    dom.yearSelect.disabled = years.length === 0;
    const activeYear = years.find((year) => year.id === activeId);
    dom.yearSelect.title = activeYear
        ? `切換顯示年份圖層（目前：${yearLabelFull(activeYear)}）`
        : "切換顯示年份圖層";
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
 * edge colour, and the race dots sit at the far right. Identity stays a valid
 * edge type but intentionally has no filter button.
 */
export function renderLegend() {
    const doc = state.doc;
    if (!doc) return;
    const filterTypes = RELATION_TYPES.filter((type) => type !== "identity");
    document.querySelectorAll("[data-filter]").forEach((element) => {
        const button = /** @type {HTMLElement} */ (element);
        const type = button.dataset.filter;
        if (!type || type === "all" || !isRelationType(type)) return;
        button.innerHTML = `<i class="filter-swatch" style="background:${esc(doc.relationColors[type])}"></i>${esc(RELATION_TYPE_LABELS[type])}`;
    });
    const shown = new Set(["all", ...filterTypes]);
    document.querySelectorAll("[data-filter]").forEach((element) => {
        const button = /** @type {HTMLElement} */ (element);
        if (!shown.has(button.dataset.filter ?? "")) button.remove();
    });
    const raceHtml = doc.races
        .map((race) => {
            const fill =
                race.gradient && race.gradient.length >= 2
                    ? `linear-gradient(90deg, ${race.gradient.join(", ")})`
                    : race.colors.fill;
            return `<span class="race-legend-item"><i class="race-swatch" style="background:${esc(fill)};border-color:${esc(race.colors.stroke)}"></i>${esc(race.name)}</span>`;
        })
        .join("");
    dom.raceLegend.innerHTML = raceHtml;
    dom.mapRaceLegend.innerHTML = raceHtml;
    renderMapStatus();
}

/** Updates the map toolbar count; cheap enough to run while dragging. */
export function renderMapStatus() {
    const doc = state.doc
        ? viewDocument(state.doc, state.activeYearId)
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
        button.classList.toggle(
            "active",
            button.dataset.filter === state.activeFilter,
        );
    });
}
