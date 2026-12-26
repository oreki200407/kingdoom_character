/**
 * Generic dialogs: the editor shell, the image preview modal, and the info
 * dialog. Also wires their static DOM listeners. A dialog may only be closed
 * via its header close button or its cancel/close buttons, never via Escape or
 * a backdrop click.
 */
import { dom } from "./dom.js";
import { esc } from "./html.js";
import { icon } from "./icons.js";
import { imageSrc } from "./images.js";

/**
 * @typedef {Object} EditorOptions
 * @property {string} title
 * @property {string} formId
 * @property {string} html
 * @property {string} [submitLabel]
 * @property {(fd: FormData, form: HTMLFormElement) => void} onApply
 * @property {(form: HTMLFormElement) => void} [onMount]
 * @property {() => void} [onDelete]
 */

/* ---------------- Image preview modal (avatar / full-body / three-view) --- */

/** @typedef {"avatar" | "fullbody" | "threeview"} PreviewTab */

/** @type {Record<PreviewTab, string>} */
const PREVIEW_LABELS = {
    avatar: "大頭貼",
    fullbody: "全身照",
    threeview: "三視圖",
};

/** @type {{ avatar: string, fullbody: string, threeview: string }} */
let previewSources = { avatar: "", fullbody: "", threeview: "" };

/** @type {PreviewTab} */
let previewTab = "avatar";

function renderPreviewDialog() {
    const src = previewSources[previewTab];
    const label = PREVIEW_LABELS[previewTab];
    dom.previewStage.innerHTML = src
        ? `<img class="preview-stage__image preview-stage__image--${previewTab}" src="${esc(imageSrc(src))}" alt="${esc(label)}預覽">`
        : `<div class="empty-state">尚未設定${esc(label)}網址</div>`;
    const img = dom.previewStage.querySelector("img");
    if (img) {
        img.addEventListener(
            "error",
            () => {
                dom.previewStage.innerHTML = `<div class="empty-state">找不到${esc(label)}圖片：${esc(src)}</div>`;
            },
            { once: true },
        );
    }
    dom.previewDialog
        .querySelectorAll("[data-preview-tab]")
        .forEach((element) => {
            const button = /** @type {HTMLElement} */ (element);
            const active = button.dataset.previewTab === previewTab;
            button.classList.toggle("active", active);
            button.setAttribute("aria-selected", String(active));
        });
}

/**
 * @param {{ avatar?: string, fullbody?: string, threeview?: string }} sources
 * @param {PreviewTab} [initialTab]
 */
export function openImagePreview(sources, initialTab) {
    const avatar = sources.avatar ?? "";
    const fullbody = sources.fullbody ?? "";
    const threeview = sources.threeview ?? "";
    previewSources = { avatar, fullbody, threeview };
    previewTab =
        initialTab ??
        (avatar ? "avatar" : fullbody ? "fullbody" : threeview ? "threeview" : "avatar");
    renderPreviewDialog();
    if (!dom.previewDialog.open) dom.previewDialog.showModal();
}

dom.previewDialog.addEventListener("click", (event) => {
    if (!(event.target instanceof Element)) return;
    if (event.target.closest("[data-preview-close]")) {
        dom.previewDialog.close();
        return;
    }
    const tab = /** @type {HTMLElement | null} */ (
        event.target.closest("[data-preview-tab]")
    );
    const name = tab?.dataset.previewTab;
    if (name === "avatar" || name === "fullbody" || name === "threeview") {
        previewTab = name;
        renderPreviewDialog();
    }
});
dom.previewDialog.addEventListener("cancel", (event) => {
    event.preventDefault();
});
dom.previewDialog.addEventListener("close", () => {
    previewSources = { avatar: "", fullbody: "", threeview: "" };
    dom.previewStage.innerHTML = "";
});

/* ---- Generic editor dialog ---- */

/** Editors can stack (e.g. node editor -> edge manager -> edge editor). */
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
    html,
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
    editorStack.push(dialog);
    dialog.setAttribute("aria-label", title);
    dialog.innerHTML = `
    <div class="dialog__head">
      <h2 class="dialog__title">${esc(title)}</h2>
      <button class="dialog__close" type="button" data-editor-close aria-label="關閉">${icon("close")}</button>
    </div>
    <div class="dialog__body">
      <form id="${formId}" novalidate>
        <p class="dialog__error" id="editor-error" role="alert" hidden></p>
        ${html}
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
        if (
            event.target instanceof Element &&
            event.target.closest("[data-editor-close]")
        ) {
            close();
        }
    };
    /** @param {Event} event */
    const handleCancel = (event) => {
        // Dialogs only close via their X / 取消 buttons, never by Esc or backdrop.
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

dom.infoToggle.addEventListener("click", () => {
    dom.infoDialog.showModal();
});

dom.infoDialog.addEventListener("click", (event) => {
    if (
        event.target instanceof Element &&
        event.target.closest("[data-info-close]")
    ) {
        dom.infoDialog.close();
    }
});
dom.infoDialog.addEventListener("cancel", (event) => {
    event.preventDefault();
});
