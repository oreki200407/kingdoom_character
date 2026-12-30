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
 * @property {string | null} graphYearId Active global year of the relationship graph
 * @property {string | null} mapYearId Active global year of the world map
 * @property {string | null} characterYearKey Personal year key on the character list
 * @property {string | null} characterId Selected character on the character list
 * @property {Record<string, string>} cardYearByNode Selected graph-card custom year key per character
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
    graphYearId: null,
    mapYearId: null,
    characterYearKey: null,
    characterId: null,
    cardYearByNode: {},
    search: "",
    activeFilters: new Set(),
    manager: null,
    theme: initialTheme(),
    activeView: "graph",
};

/**
 * Active global year id for the given view (defaults to the current view).
 * @param {ViewKind} [view]
 * @returns {string | null}
 */
export function viewYearId(view = state.activeView) {
    return view === "map" ? state.mapYearId : state.graphYearId;
}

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
