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
import { state } from "./state.js";

/** @typedef {import("./types.js").GraphState} GraphState */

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
        doc: state.doc,
        selectedId: state.selectedId,
        activeFilter: state.activeFilter,
        search: state.search,
        editMode: state.editMode,
        dark: state.theme === "dark",
    };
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
    // Keep the unsaved badge visible after leaving edit mode too, until the
    // changes are exported or the page is closed.
    dom.editStatus.hidden = !state.editMode && !state.dirty;
    dom.editStatus.textContent = state.dirty
        ? "有未匯出的變更"
        : "沒有未匯出的變更";
    dom.editStatus.className = `save-status ${state.dirty ? "dirty" : "saved"}`;
    dom.canvasHint.textContent = state.editMode
        ? "編輯模式：拖曳人物、連線與方框；雙擊方框可修改文字"
        : "拖曳空白處平移・滾輪縮放・點選人物查看資訊";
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
    dom.raceLegend.innerHTML = doc.races
        .map((race) => {
            const fill =
                race.gradient && race.gradient.length >= 2
                    ? `linear-gradient(90deg, ${race.gradient.join(", ")})`
                    : race.colors.fill;
            return `<span class="race-legend-item"><i class="race-swatch" style="background:${esc(fill)};border-color:${esc(race.colors.stroke)}"></i>${esc(race.name)}</span>`;
        })
        .join("");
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
