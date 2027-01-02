/**
 * Generic dialogs: the editor shell, the image preview modal, and the info
 * dialog. Also wires their static DOM listeners. Editor dialogs only close via
 * their header close button or their cancel/submit buttons, never via Escape
 * or a backdrop click; read-only dialogs (image preview, info) also close on
 * Escape or backdrop click.
 */
import { dom } from "../core/dom.js";
import { esc } from "../core/html.js";
import { icon } from "../core/icons.js";
import { imageSrc } from "../core/images.js";

/**
 * @typedef {Object} EditorTab
 * @property {string} id
 * @property {string} label
 * @property {string} html
 */

/**
 * @typedef {Object} EditorOptions
 * @property {string} title
 * @property {string} formId
 * @property {string} [html]
 * @property {EditorTab[]} [tabs] When set, replaces `html` with a tab bar and
 *     one panel per tab.
 * @property {string} [tabsLabel]
 * @property {string} [submitLabel]
 * @property {(fd: FormData, form: HTMLFormElement) => void} onApply
 * @property {(form: HTMLFormElement) => void} [onMount]
 * @property {() => void} [onDelete]
 */

/* ---------------- Image preview modal (avatar / full-body) ---------------- */

/** @typedef {"avatar" | "fullbody"} PreviewTab */

/** @type {Record<PreviewTab, string>} */
const PREVIEW_LABELS = {
    avatar: "大頭貼",
    fullbody: "全身照",
};

/** @type {{ avatar: string, fullbody: string }} */
let previewSources = { avatar: "", fullbody: "" };

/** @type {PreviewTab} */
let previewTab = "avatar";

const PREVIEW_MIN_ZOOM = 1;
const PREVIEW_MAX_ZOOM = 6;
const PREVIEW_ZOOM_STEP = 1.25;

/** @type {{ zoom: number, panX: number, panY: number }} */
let previewView = { zoom: 1, panX: 0, panY: 0 };

/** @type {Map<number, { x: number, y: number }>} */
const previewPointers = new Map();

/** @type {{ pointerId: number, startX: number, startY: number, panX: number, panY: number } | null} */
let previewDrag = null;

/** @type {{ startDistance: number, startZoom: number, startMidX: number, startMidY: number, panX: number, panY: number } | null} */
let previewPinch = null;

/** @returns {HTMLImageElement | null} */
function previewImage() {
    return /** @type {HTMLImageElement | null} */ (
        dom.previewStage.querySelector("img.preview-stage__image")
    );
}

/** @returns {boolean} */
function isPreviewZoomable() {
    return (
        previewTab === "fullbody" &&
        dom.previewStage.classList.contains("preview-stage--zoomable") &&
        previewImage() !== null
    );
}

/**
 * @param {boolean} zoomable
 */
function setPreviewZoomUi(zoomable) {
    dom.previewStage.classList.toggle("preview-stage--zoomable", zoomable);
    const tools = dom.previewDialog.querySelector("#preview-tools");
    if (tools instanceof HTMLElement) tools.hidden = !zoomable;
}

/**
 * @param {number} zoom
 * @returns {number}
 */
function clampPreviewZoom(zoom) {
    return Math.min(
        PREVIEW_MAX_ZOOM,
        Math.max(PREVIEW_MIN_ZOOM, zoom),
    );
}

/**
 * @returns {{ width: number, height: number }}
 */
function previewContentSize() {
    const style = getComputedStyle(dom.previewStage);
    const padX =
        Number.parseFloat(style.paddingLeft) +
        Number.parseFloat(style.paddingRight);
    const padY =
        Number.parseFloat(style.paddingTop) +
        Number.parseFloat(style.paddingBottom);
    return {
        width: Math.max(1, dom.previewStage.clientWidth - padX),
        height: Math.max(1, dom.previewStage.clientHeight - padY),
    };
}

/**
 * Size of the image at 100% zoom (fit inside the stage, never upscaled
 * beyond its natural size).
 * @returns {{ width: number, height: number } | null}
 */
function previewFitSize() {
    const img = previewImage();
    if (!img || !img.naturalWidth || !img.naturalHeight) return null;
    const content = previewContentSize();
    const scale = Math.min(
        1,
        content.width / img.naturalWidth,
        content.height / img.naturalHeight,
    );
    return {
        width: img.naturalWidth * scale,
        height: img.naturalHeight * scale,
    };
}

/**
 * @param {number} zoom
 * @param {number} panX
 * @param {number} panY
 * @returns {{ zoom: number, panX: number, panY: number }}
 */
function clampPreviewPan(zoom, panX, panY) {
    if (zoom <= 1) return { zoom, panX: 0, panY: 0 };
    const fit = previewFitSize();
    if (!fit) return { zoom, panX: 0, panY: 0 };
    const content = previewContentSize();
    const maxX = Math.max(0, (fit.width * zoom - content.width) / 2);
    const maxY = Math.max(0, (fit.height * zoom - content.height) / 2);
    return {
        zoom,
        panX: Math.max(-maxX, Math.min(maxX, panX)),
        panY: Math.max(-maxY, Math.min(maxY, panY)),
    };
}

function updatePreviewViewUi() {
    const img = previewImage();
    if (img) {
        // Resize the element instead of scaling with CSS transform so the
        // browser re-rasterizes the image at its zoomed size instead of
        // upscaling a cached low-resolution bitmap.
        const zoomed = previewView.zoom > 1;
        const fit = zoomed ? previewFitSize() : null;
        if (fit) {
            img.style.width = `${fit.width * previewView.zoom}px`;
            img.style.height = `${fit.height * previewView.zoom}px`;
            img.style.maxWidth = "none";
            img.style.maxHeight = "none";
            img.style.left = "50%";
            img.style.top = "50%";
            img.style.transform = `translate(${previewView.panX}px, ${previewView.panY}px) translate(-50%, -50%)`;
        } else {
            img.style.width = "";
            img.style.height = "";
            img.style.maxWidth = "";
            img.style.maxHeight = "";
            img.style.left = "";
            img.style.top = "";
            img.style.transform = "";
        }
        img.classList.toggle("is-zoomed", Boolean(fit));
    }
    const value = dom.previewDialog.querySelector("#preview-zoom-value");
    if (value) value.textContent = `${Math.round(previewView.zoom * 100)}%`;
    const out = dom.previewDialog.querySelector('[data-preview-zoom="out"]');
    if (out instanceof HTMLButtonElement) {
        out.disabled = previewView.zoom <= PREVIEW_MIN_ZOOM;
    }
    const zoomIn = dom.previewDialog.querySelector(
        '[data-preview-zoom="in"]',
    );
    if (zoomIn instanceof HTMLButtonElement) {
        zoomIn.disabled = previewView.zoom >= PREVIEW_MAX_ZOOM;
    }
}

/**
 * @param {number} zoom
 * @param {number} panX
 * @param {number} panY
 */
function applyPreviewView(zoom, panX, panY) {
    previewView = clampPreviewPan(clampPreviewZoom(zoom), panX, panY);
    updatePreviewViewUi();
}

function resetPreviewView() {
    previewPointers.clear();
    previewDrag = null;
    previewPinch = null;
    dom.previewStage.classList.remove("is-dragging");
    previewView = { zoom: 1, panX: 0, panY: 0 };
    updatePreviewViewUi();
}

function renderPreviewDialog() {
    const src = previewSources[previewTab];
    const label = PREVIEW_LABELS[previewTab];
    dom.previewDialog.classList.toggle(
        "is-avatar-preview",
        previewTab === "avatar",
    );
    dom.previewStage.innerHTML = src
        ? `<img class="preview-stage__image preview-stage__image--${previewTab}" src="${esc(imageSrc(src))}" alt="${esc(label)}預覽">`
        : `<div class="empty-state">尚未設定${esc(label)}網址</div>`;
    resetPreviewView();
    setPreviewZoomUi(previewTab === "fullbody" && Boolean(src));
    const img = previewImage();
    if (img) {
        img.addEventListener("load", () => updatePreviewViewUi(), {
            once: true,
        });
        img.addEventListener(
            "error",
            () => {
                dom.previewStage.innerHTML = `<div class="empty-state">找不到${esc(label)}圖片：${esc(src)}</div>`;
                setPreviewZoomUi(false);
                resetPreviewView();
            },
            { once: true },
        );
    }
    dom.previewDialog
        .querySelectorAll("[data-preview-tab]")
        .forEach((element) => {
            const button = /** @type {HTMLElement} */ (element);
            button.hidden =
                button.dataset.previewTab === "fullbody" &&
                !previewSources.fullbody;
            const active = button.dataset.previewTab === previewTab;
            button.classList.toggle("active", active);
            button.setAttribute("aria-selected", String(active));
        });
}

/**
 * @param {{ avatar?: string, fullbody?: string }} sources
 * @param {PreviewTab} [initialTab]
 */
export function openImagePreview(sources, initialTab) {
    const avatar = sources.avatar ?? "";
    const fullbody = sources.fullbody ?? "";
    previewSources = { avatar, fullbody };
    previewTab =
        initialTab ?? (avatar || !fullbody ? "avatar" : "fullbody");
    renderPreviewDialog();
    if (!dom.previewDialog.open) dom.previewDialog.showModal();
}

/**
 * @param {number} factor
 */
function zoomPreviewAroundCenter(factor) {
    const nextZoom = clampPreviewZoom(previewView.zoom * factor);
    const ratio = nextZoom / previewView.zoom;
    applyPreviewView(
        nextZoom,
        previewView.panX * ratio,
        previewView.panY * ratio,
    );
}

dom.previewDialog.addEventListener("click", (event) => {
    if (!(event.target instanceof Element)) return;
    if (event.target === dom.previewDialog) {
        dom.previewDialog.close();
        return;
    }
    if (event.target.closest("[data-preview-close]")) {
        dom.previewDialog.close();
        return;
    }
    const zoomButton = event.target.closest("[data-preview-zoom]");
    if (zoomButton) {
        if (!isPreviewZoomable()) return;
        const action = zoomButton.getAttribute("data-preview-zoom");
        if (action === "in") zoomPreviewAroundCenter(PREVIEW_ZOOM_STEP);
        else if (action === "out") zoomPreviewAroundCenter(1 / PREVIEW_ZOOM_STEP);
        else applyPreviewView(1, 0, 0);
        return;
    }
    const tab = /** @type {HTMLElement | null} */ (
        event.target.closest("[data-preview-tab]")
    );
    const name = tab?.dataset.previewTab;
    if (name === "avatar" || name === "fullbody") {
        previewTab = name;
        renderPreviewDialog();
    }
});

dom.previewStage.addEventListener(
    "wheel",
    (event) => {
        if (!isPreviewZoomable()) return;
        event.preventDefault();
        const rect = dom.previewStage.getBoundingClientRect();
        const centerX = rect.left + rect.width / 2;
        const centerY = rect.top + rect.height / 2;
        const rX = event.clientX - centerX;
        const rY = event.clientY - centerY;
        const nextZoom = clampPreviewZoom(
            previewView.zoom * Math.exp(-event.deltaY * 0.0015),
        );
        const ratio = nextZoom / previewView.zoom;
        applyPreviewView(
            nextZoom,
            rX - ratio * (rX - previewView.panX),
            rY - ratio * (rY - previewView.panY),
        );
    },
    { passive: false },
);

dom.previewStage.addEventListener("dblclick", (event) => {
    if (!isPreviewZoomable()) return;
    event.preventDefault();
    if (previewView.zoom > 1) {
        applyPreviewView(1, 0, 0);
        return;
    }
    const rect = dom.previewStage.getBoundingClientRect();
    const rX = event.clientX - (rect.left + rect.width / 2);
    const rY = event.clientY - (rect.top + rect.height / 2);
    const targetZoom = 2.5;
    applyPreviewView(
        targetZoom,
        rX * (1 - targetZoom),
        rY * (1 - targetZoom),
    );
});

function startPreviewPinch() {
    const points = Array.from(previewPointers.values());
    if (points.length < 2) return;
    previewPinch = {
        startDistance: Math.max(
            1,
            Math.hypot(
                points[1].x - points[0].x,
                points[1].y - points[0].y,
            ),
        ),
        startZoom: previewView.zoom,
        startMidX: (points[0].x + points[1].x) / 2,
        startMidY: (points[0].y + points[1].y) / 2,
        panX: previewView.panX,
        panY: previewView.panY,
    };
    previewDrag = null;
}

dom.previewStage.addEventListener("pointerdown", (event) => {
    if (!isPreviewZoomable()) return;
    if (event.pointerType === "mouse" && event.button !== 0) return;
    previewPointers.set(event.pointerId, {
        x: event.clientX,
        y: event.clientY,
    });
    try {
        dom.previewStage.setPointerCapture(event.pointerId);
    } catch {
        // Pointer may already be gone.
    }
    if (previewPointers.size === 1) {
        previewPinch = null;
        previewDrag = {
            pointerId: event.pointerId,
            startX: event.clientX,
            startY: event.clientY,
            panX: previewView.panX,
            panY: previewView.panY,
        };
    } else if (previewPointers.size === 2) {
        startPreviewPinch();
    }
    if (previewView.zoom > 1) {
        dom.previewStage.classList.add("is-dragging");
    }
    event.preventDefault();
});

dom.previewStage.addEventListener("pointermove", (event) => {
    if (!previewPointers.has(event.pointerId)) return;
    previewPointers.set(event.pointerId, {
        x: event.clientX,
        y: event.clientY,
    });
    if (!isPreviewZoomable()) return;
    if (previewPointers.size >= 2 && previewPinch) {
        const points = Array.from(previewPointers.values());
        const distance = Math.max(
            1,
            Math.hypot(
                points[1].x - points[0].x,
                points[1].y - points[0].y,
            ),
        );
        const nextZoom = clampPreviewZoom(
            previewPinch.startZoom * (distance / previewPinch.startDistance),
        );
        const ratio = nextZoom / previewPinch.startZoom;
        const rect = dom.previewStage.getBoundingClientRect();
        const centerX = rect.left + rect.width / 2;
        const centerY = rect.top + rect.height / 2;
        const midX = (points[0].x + points[1].x) / 2 - centerX;
        const midY = (points[0].y + points[1].y) / 2 - centerY;
        const startMidX = previewPinch.startMidX - centerX;
        const startMidY = previewPinch.startMidY - centerY;
        applyPreviewView(
            nextZoom,
            midX - ratio * (startMidX - previewPinch.panX),
            midY - ratio * (startMidY - previewPinch.panY),
        );
        event.preventDefault();
        return;
    }
    if (
        previewDrag &&
        previewDrag.pointerId === event.pointerId &&
        previewView.zoom > 1
    ) {
        applyPreviewView(
            previewView.zoom,
            previewDrag.panX + (event.clientX - previewDrag.startX),
            previewDrag.panY + (event.clientY - previewDrag.startY),
        );
        event.preventDefault();
    }
});

/**
 * @param {PointerEvent} event
 */
function endPreviewPointer(event) {
    if (!previewPointers.has(event.pointerId)) return;
    previewPointers.delete(event.pointerId);
    try {
        if (dom.previewStage.hasPointerCapture(event.pointerId)) {
            dom.previewStage.releasePointerCapture(event.pointerId);
        }
    } catch {
        // Ignore browsers that already dropped capture.
    }
    if (previewPointers.size === 1) {
        previewPinch = null;
        const remaining = Array.from(previewPointers.entries())[0];
        if (remaining) {
            const [id, point] = remaining;
            previewDrag = {
                pointerId: id,
                startX: point.x,
                startY: point.y,
                panX: previewView.panX,
                panY: previewView.panY,
            };
        }
    } else if (previewPointers.size === 0) {
        previewDrag = null;
        previewPinch = null;
        dom.previewStage.classList.remove("is-dragging");
    }
}

dom.previewStage.addEventListener("pointerup", endPreviewPointer);
dom.previewStage.addEventListener("pointercancel", endPreviewPointer);

dom.previewDialog.addEventListener("close", () => {
    previewSources = { avatar: "", fullbody: "" };
    dom.previewStage.innerHTML = "";
    setPreviewZoomUi(false);
    resetPreviewView();
});

/* ---- Generic editor dialog ---- */

/** Editors can stack (e.g. node editor -> year editor). */
/** @type {HTMLDialogElement[]} */
const editorStack = [];

/**
 * @param {HTMLDialogElement} dialog
 */
function closeEditorDialog(dialog) {
    if (dialog.open) dialog.close();
}

export function closeEditor() {
    const dialog = editorStack[editorStack.length - 1];
    if (dialog) closeEditorDialog(dialog);
}

/**
 * @param {EditorOptions} options
 */
export function openEditor({
    title,
    formId,
    html = "",
    tabs,
    tabsLabel = "編輯分頁",
    submitLabel = "套用變更",
    onApply,
    onMount,
    onDelete,
}) {
    const dialog =
        editorStack.length === 0
            ? dom.editorDialog
            : document.createElement("dialog");
    if (dialog !== dom.editorDialog) {
        dialog.className = "dialog";
        document.body.appendChild(dialog);
    }
    dialog.classList.toggle("dialog--tabbed", Boolean(tabs));
    editorStack.push(dialog);
    dialog.setAttribute("aria-label", title);
    const tabsHtml = tabs
        ? `<div class="edit-tabs" role="tablist" aria-label="${esc(tabsLabel)}">${tabs
              .map(
                  (tab, index) =>
                      `<button class="edit-tab${index === 0 ? " active" : ""}" type="button" role="tab" id="editor-tab-${esc(tab.id)}" data-editor-tab="${esc(tab.id)}" aria-selected="${index === 0}" aria-controls="editor-tabpanel-${esc(tab.id)}" tabindex="${index === 0 ? "0" : "-1"}">${esc(tab.label)}</button>`,
              )
              .join("")}</div>`
        : "";
    const bodyHtml = tabs
        ? tabs
              .map(
                  (tab, index) =>
                      `<div class="editor-tab-panel" role="tabpanel" id="editor-tabpanel-${esc(tab.id)}" aria-labelledby="editor-tab-${esc(tab.id)}" data-editor-panel="${esc(tab.id)}"${index === 0 ? "" : " hidden"}>${tab.html}</div>`,
              )
              .join("")
        : html;
    dialog.innerHTML = `
    <div class="dialog__head">
      <h2 class="dialog__title">${esc(title)}</h2>
      <button class="dialog__close" type="button" data-editor-close aria-label="關閉">${icon("close")}</button>
    </div>
    ${tabsHtml}
    <div class="dialog__body">
      <form id="${formId}" novalidate>
        <p class="dialog__error" id="editor-error" role="alert" hidden></p>
        ${bodyHtml}
      </form>
    </div>
    <div class="dialog__foot">
      ${onDelete ? '<button class="btn danger dialog__delete" type="button" data-editor-delete>刪除人物</button>' : ""}
      <button class="btn" type="button" data-editor-close>取消</button>
      <button class="btn primary" type="submit" form="${formId}">${esc(submitLabel)}</button>
    </div>`;
    dialog.showModal();
    const form = /** @type {HTMLFormElement} */ (
        dialog.querySelector("form")
    );
    const errorBox = /** @type {HTMLElement} */ (
        dialog.querySelector("#editor-error")
    );
    const deleteButton = /** @type {HTMLElement | null} */ (
        dialog.querySelector("[data-editor-delete]")
    );
    const close = () => closeEditorDialog(dialog);
    const body = /** @type {HTMLElement | null} */ (
        dialog.querySelector(".dialog__body")
    );
    const tabList = /** @type {HTMLElement | null} */ (
        dialog.querySelector(".edit-tabs")
    );
    /** @param {string} id */
    const selectTab = (id) => {
        if (!tabList) return;
        tabList.querySelectorAll("[data-editor-tab]").forEach((tab) => {
            if (!(tab instanceof HTMLElement)) return;
            const active = tab.dataset.editorTab === id;
            tab.classList.toggle("active", active);
            tab.setAttribute("aria-selected", String(active));
            tab.tabIndex = active ? 0 : -1;
        });
        dialog.querySelectorAll("[data-editor-panel]").forEach((panel) => {
            if (panel instanceof HTMLElement) {
                panel.hidden = panel.dataset.editorPanel !== id;
            }
        });
        if (body) body.scrollTop = 0;
    };
    tabList?.addEventListener("keydown", (event) => {
        if (
            event.key !== "ArrowLeft" &&
            event.key !== "ArrowRight" &&
            event.key !== "Home" &&
            event.key !== "End"
        ) {
            return;
        }
        const tabButtons = /** @type {HTMLElement[]} */ (
            Array.from(tabList.querySelectorAll("[data-editor-tab]"))
        );
        const current =
            event.target instanceof Element
                ? event.target.closest("[data-editor-tab]")
                : null;
        const index = current
            ? tabButtons.findIndex((tab) => tab === current)
            : -1;
        if (index < 0) return;
        let nextIndex = index;
        if (event.key === "ArrowRight") {
            nextIndex = (index + 1) % tabButtons.length;
        } else if (event.key === "ArrowLeft") {
            nextIndex = (index - 1 + tabButtons.length) % tabButtons.length;
        } else if (event.key === "Home") {
            nextIndex = 0;
        } else {
            nextIndex = tabButtons.length - 1;
        }
        event.preventDefault();
        const next = tabButtons[nextIndex];
        if (next.dataset.editorTab) selectTab(next.dataset.editorTab);
        next.focus();
    });
    deleteButton?.addEventListener("click", () => {
        onDelete?.();
    });
    form.addEventListener("submit", (event) => {
        event.preventDefault();
        try {
            onApply(new FormData(form), form);
            close();
        } catch (error) {
            errorBox.textContent =
                error instanceof Error ? error.message : "無法套用變更";
            errorBox.hidden = false;
        }
    });
    /** @param {Event} event */
    const handleClick = (event) => {
        if (!(event.target instanceof Element)) return;
        if (event.target.closest("[data-editor-close]")) {
            close();
            return;
        }
        const tab = event.target.closest("[data-editor-tab]");
        if (tab instanceof HTMLElement && tab.dataset.editorTab) {
            selectTab(tab.dataset.editorTab);
        }
    };
    /** @param {Event} event */
    const handleCancel = (event) => {
        // Editor dialogs only close via their X / 取消 buttons, never by Esc
        // or a backdrop click.
        event.preventDefault();
    };
    dialog.addEventListener("click", handleClick);
    dialog.addEventListener("cancel", handleCancel);
    dialog.addEventListener(
        "close",
        () => {
            dialog.removeEventListener("click", handleClick);
            dialog.removeEventListener("cancel", handleCancel);
            const index = editorStack.indexOf(dialog);
            if (index >= 0) editorStack.splice(index, 1);
            dialog.innerHTML = "";
            if (dialog !== dom.editorDialog) dialog.remove();
        },
        { once: true },
    );
    onMount?.(form);
}

/* ---- Info dialog ---- */

const infoSlides = /** @type {HTMLElement[]} */ (
    Array.from(dom.infoDialog.querySelectorAll("[data-info-slide]"))
);
const infoDots = /** @type {HTMLElement | null} */ (
    dom.infoDialog.querySelector("#info-dots")
);
const infoPrev = /** @type {HTMLButtonElement | null} */ (
    dom.infoDialog.querySelector("[data-info-prev]")
);
const infoNext = /** @type {HTMLButtonElement | null} */ (
    dom.infoDialog.querySelector("[data-info-next]")
);
const infoCount = /** @type {HTMLElement | null} */ (
    dom.infoDialog.querySelector("#info-page-count")
);
let infoPageIndex = 0;

if (infoDots) {
    infoSlides.forEach((slide, index) => {
        const dot = document.createElement("button");
        dot.type = "button";
        dot.className = "info-dot";
        dot.dataset.infoDot = String(index);
        const title = slide.dataset.infoTitle ?? "";
        dot.title = title;
        dot.setAttribute(
            "aria-label",
            title ? `第 ${index + 1} 頁：${title}` : `第 ${index + 1} 頁`,
        );
        infoDots.append(dot);
    });
}

/** @param {number} index */
function showInfoPage(index) {
    if (!infoSlides.length) return;
    const next = Math.max(0, Math.min(index, infoSlides.length - 1));
    infoPageIndex = next;
    infoSlides.forEach((slide, slideIndex) => {
        slide.hidden = slideIndex !== next;
    });
    dom.infoDialog.querySelectorAll("[data-info-dot]").forEach((dot) => {
        if (!(dot instanceof HTMLElement)) return;
        if (Number(dot.dataset.infoDot) === next) {
            dot.setAttribute("aria-current", "page");
        } else {
            dot.removeAttribute("aria-current");
        }
    });
    if (infoPrev) infoPrev.disabled = next === 0;
    if (infoNext) infoNext.disabled = next === infoSlides.length - 1;
    if (infoCount) {
        infoCount.textContent = `${next + 1} / ${infoSlides.length}`;
    }
    const active = document.activeElement;
    if (active === infoPrev && infoPrev?.disabled) infoNext?.focus();
    if (active === infoNext && infoNext?.disabled) infoPrev?.focus();
}

showInfoPage(0);

dom.infoToggle.addEventListener("click", () => {
    showInfoPage(0);
    dom.infoDialog.showModal();
});

dom.infoDialog.addEventListener("click", (event) => {
    if (!(event.target instanceof Element)) return;
    if (event.target === dom.infoDialog) {
        dom.infoDialog.close();
        return;
    }
    if (event.target.closest("[data-info-close]")) {
        dom.infoDialog.close();
        return;
    }
    if (event.target.closest("[data-info-prev]")) {
        showInfoPage(infoPageIndex - 1);
        return;
    }
    if (event.target.closest("[data-info-next]")) {
        showInfoPage(infoPageIndex + 1);
        return;
    }
    const dot = event.target.closest("[data-info-dot]");
    if (dot instanceof HTMLElement) {
        showInfoPage(Number(dot.dataset.infoDot));
    }
});

dom.infoDialog.addEventListener("keydown", (event) => {
    if (event.key === "ArrowLeft") {
        event.preventDefault();
        showInfoPage(infoPageIndex - 1);
    } else if (event.key === "ArrowRight") {
        event.preventDefault();
        showInfoPage(infoPageIndex + 1);
    } else if (event.key === "Home") {
        event.preventDefault();
        showInfoPage(0);
    } else if (event.key === "End") {
        event.preventDefault();
        showInfoPage(infoSlides.length - 1);
    }
});
