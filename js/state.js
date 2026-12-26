/**
 * Shared application state and the GraphView instance.
 * Modules read `state` / `graph` directly; only this module writes the graph
 * reference so the live binding stays consistent.
 */

/** @typedef {import("./types.js").KingdomDocument} KingdomDocument */
/** @typedef {import("./types.js").ManagerKind} ManagerKind */
/** @typedef {import("./graph.js").GraphView} GraphView */
/** @typedef {"dark" | "light"} Theme */

export const THEME_STORAGE_KEY = "kingdom-theme";

/**
 * @typedef {Object} AppState
 * @property {KingdomDocument | null} doc
 * @property {string} baselineSnapshot
 * @property {boolean} dirty
 * @property {boolean} editMode
 * @property {boolean} editSessionActive
 * @property {string | null} selectedId
 * @property {string} search
 * @property {string} activeFilter
 * @property {ManagerKind | null} manager
 * @property {Theme} theme
 */

/** @type {AppState} */
export const state = {
    doc: null,
    baselineSnapshot: "",
    dirty: false,
    editMode: false,
    editSessionActive: false,
    selectedId: null,
    search: "",
    activeFilter: "all",
    manager: null,
    theme: initialTheme(),
};

/** @type {GraphView | null} */
export let graph = null;

/** @param {GraphView} value */
export function setGraph(value) {
    graph = value;
}

/** @param {KingdomDocument} doc */
export function snapshotOf(doc) {
    return JSON.stringify(doc);
}

/** @returns {Theme} */
function initialTheme() {
    try {
        return localStorage.getItem(THEME_STORAGE_KEY) === "light"
            ? "light"
            : "dark";
    } catch {
        return "dark";
    }
}
