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
    viewTabs: byId("view-tabs"),
    viewSubMain: byId("view-sub-main"),
    viewSubNote: byId("view-sub-note"),
    graphFilterRow: byId("graph-filter-row"),
    mapInfoRow: byId("map-info-row"),
    mapStatus: byId("map-status"),
    raceLegend: byId("race-legend"),
    mapRaceLegend: byId("map-race-legend"),
    toast: byId("toast"),
    profileCard: byId("profile-card"),
    canvasHint: byId("canvas-hint"),
    zoomValue: byId("zoom-value"),
    zoomIn: /** @type {HTMLButtonElement} */ (byId("zoom-in")),
    zoomOut: /** @type {HTMLButtonElement} */ (byId("zoom-out")),
    resetView: /** @type {HTMLButtonElement} */ (byId("reset-view")),
    editStatus: byId("edit-status"),
    editToggle: /** @type {HTMLButtonElement} */ (byId("edit-toggle")),
    exportJson: /** @type {HTMLButtonElement} */ (byId("export-json")),
    search: /** @type {HTMLInputElement} */ (byId("search")),
    themeToggle: /** @type {HTMLButtonElement} */ (byId("theme-toggle")),
    managerDialog: /** @type {HTMLDialogElement} */ (byId("manager-dialog")),
    edgeManagerDialog: /** @type {HTMLDialogElement} */ (
        byId("edge-manager-dialog")
    ),
    editorDialog: /** @type {HTMLDialogElement} */ (byId("editor-dialog")),
    previewDialog: /** @type {HTMLDialogElement} */ (byId("preview-dialog")),
    previewStage: byId("preview-stage"),
    fullbodyDialog: /** @type {HTMLDialogElement} */ (byId("fullbody-dialog")),
    fullbodyImage: /** @type {HTMLImageElement} */ (byId("fullbody-image")),
    fullbodyTitle: byId("fullbody-title"),
    addMenuWrap: byId("add-menu-wrap"),
    addMenuToggle: /** @type {HTMLButtonElement} */ (byId("add-menu-toggle")),
    addMenu: byId("add-menu"),
    infoToggle: /** @type {HTMLButtonElement} */ (byId("info-toggle")),
    infoDialog: /** @type {HTMLDialogElement} */ (byId("info-dialog")),
};
