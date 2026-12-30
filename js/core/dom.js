/**
 * Cached references to the page elements declared in index.html.
 * A missing id fails loudly at startup with the element name.
 */

/**
 * @param {string} id
 * @returns {HTMLElement}
 */
function byId(id) {
    const element = document.getElementById(id);
    if (!element) {
        throw new Error(`Missing page element: #${id}`);
    }
    return element;
}

export const dom = {
    stateScreen: byId("state-screen"),
    stateTitle: byId("state-title"),
    stateMessage: byId("state-message"),
    stateRetry: /** @type {HTMLButtonElement} */ (byId("state-retry")),
    app: byId("app"),
    // getElementById is typed as HTMLElement; #graph is an <svg> element.
    svg: /** @type {SVGSVGElement} */ (/** @type {unknown} */ (byId("graph"))),
    mapView: byId("map-view"),
    characterView: byId("character-view"),
    viewTabs: byId("view-tabs"),
    graphFilterRow: byId("graph-filter-row"),
    mapInfoRow: byId("map-info-row"),
    mapTray: byId("map-tray"),
    mapTrayControls: byId("map-tray-controls"),
    mapStatus: byId("map-status"),
    raceLegend: byId("race-legend"),
    toast: byId("toast"),
    profileCard: byId("profile-card"),
    canvasHint: byId("canvas-hint"),
    zoomValue: byId("zoom-value"),
    zoomIn: /** @type {HTMLButtonElement} */ (byId("zoom-in")),
    zoomOut: /** @type {HTMLButtonElement} */ (byId("zoom-out")),
    resetView: /** @type {HTMLButtonElement} */ (byId("reset-view")),
    editStatus: byId("edit-status"),
    editSwitch: /** @type {HTMLInputElement} */ (byId("edit-switch")),
    exportJson: /** @type {HTMLButtonElement} */ (byId("export-json")),
    editAdd: /** @type {HTMLButtonElement} */ (byId("edit-add")),
    editMenuToggle: /** @type {HTMLButtonElement} */ (byId("edit-menu-toggle")),
    editMenuState: byId("edit-menu-state"),
    editDialog: /** @type {HTMLDialogElement} */ (byId("edit-dialog")),
    editTabs: byId("edit-tabs"),
    editPanel: byId("edit-panel"),
    search: /** @type {HTMLInputElement} */ (byId("search")),
    themeToggle: /** @type {HTMLButtonElement} */ (byId("theme-toggle")),
    yearLayer: byId("year-picker"),
    yearTabs: byId("year-tabs"),
    editorDialog: /** @type {HTMLDialogElement} */ (byId("editor-dialog")),
    previewDialog: /** @type {HTMLDialogElement} */ (byId("preview-dialog")),
    previewStage: byId("preview-stage"),
    infoToggle: /** @type {HTMLButtonElement} */ (byId("info-toggle")),
    infoDialog: /** @type {HTMLDialogElement} */ (byId("info-dialog")),
};
