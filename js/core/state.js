/**
 * Shared application state and the GraphView instance.
 * Modules read `state` / `graph` directly; only this module writes the graph
 * reference so the live binding stays consistent.
 */

/** @typedef {import("./types.js").KingdomDocument} KingdomDocument */
/** @typedef {import("./types.js").ManagerKind} ManagerKind */
/** @typedef {import("./types.js").ViewKind} ViewKind */
/** @typedef {import("../views/graph.js").GraphView} GraphView */
/** @typedef {import("../views/map.js").MapView} MapView */
/** @typedef {"dark" | "light"} Theme */

export const THEME_STORAGE_KEY = "kingdom-theme";
export const MOBILE_VIEWPORT_QUERY = "(max-width: 650px)";

/** @returns {boolean} */
export function isMobileViewport() {
    return window.matchMedia(MOBILE_VIEWPORT_QUERY).matches;
}

/**
 * @typedef {Object} AppState
 * @property {KingdomDocument | null} doc
 * @property {string} baselineSnapshot
 * @property {boolean} dirty
 * @property {boolean} editMode
 * @property {boolean} editSessionActive
 * @property {string | null} selectedId
 * @property {string | null} activeYearId
 * @property {Record<string, string>} personalYearByNode Selected card-only personal year id per character
 * @property {string} search
 * @property {Set<string>} activeFilters
 * @property {ManagerKind | null} manager
 * @property {Theme} theme
 * @property {ViewKind} activeView
 */

/** @type {AppState} */
export const state = {
    doc: null,
    baselineSnapshot: "",
    dirty: false,
    editMode: false,
    editSessionActive: false,
    selectedId: null,
    activeYearId: null,
    personalYearByNode: {},
    search: "",
    activeFilters: new Set(),
    manager: null,
    theme: initialTheme(),
    activeView: "graph",
};

/** @type {GraphView | null} */
export let graph = null;

/** @param {GraphView} value */
export function setGraph(value) {
    graph = value;
}

/** @type {MapView | null} */
export let mapView = null;

/** @param {MapView} value */
export function setMapView(value) {
    mapView = value;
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
