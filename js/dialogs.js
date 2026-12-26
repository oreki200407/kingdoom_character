/**
 * Generic dialogs: the editor shell, the image preview modal, the full-body
 * photo modal, and the info dialog. Also wires their static DOM listeners.
 * A dialog may only be closed via its header close button or its cancel/close
 * buttons, never via Escape or a backdrop click.
 */
import { dom } from "./dom.js";
import { esc } from "./html.js";
import { icon } from "./icons.js";
import { imageSrc } from "./images.js";

/** @typedef {import("./types.js").CharacterNode} CharacterNode */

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

/* ---------------- Node editor image preview modal (avatar/full-body) ------ */

/** @type {{ avatar: string, fullbody: string }} */
let previewSources = { avatar: "", fullbody: "" };

/** @type {"avatar" | "fullbody"} */
let previewTab = "avatar";

function renderPreviewDialog() {
    const src = previewSources[previewTab];
    const label = previewTab === "avatar" ? "大頭貼" : "全身照";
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
 * @param {{ avatar: string, fullbody: string }} sources
 */
export function openImagePreview({ avatar, fullbody }) {
    previewSources = { avatar, fullbody };
    previewTab = avatar || !fullbody ? "avatar" : "fullbody";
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
    if (tab) {
        previewTab = /** @type {"avatar" | "fullbody"} */ (
            tab.dataset.previewTab
        );
        renderPreviewDialog();
    }
});
dom.previewDialog.addEventListener("cancel", (event) => {
    event.preventDefault();
});
dom.previewDialog.addEventListener("close", () => {
    previewSources = { avatar: "", fullbody: "" };
    dom.previewStage.innerHTML = "";
});

/* ---- Full-body photo modal (opened from the profile card) ---- */

/**
 * @param {CharacterNode} node
 */
export function openFullbodyModal(node) {
    const src = node.fullBodyImage;
    if (!src) return;
    dom.fullbodyTitle.textContent = `${node.name} 全身照`;
    dom.fullbodyDialog.setAttribute("aria-label", `${node.name} 全身照`);
    dom.fullbodyImage.src = imageSrc(src);
    dom.fullbodyImage.alt = `${node.name} 全身照`;
    if (!dom.fullbodyDialog.open) dom.fullbodyDialog.showModal();
}

dom.fullbodyDialog.addEventListener("click", (event) => {
    if (
        event.target instanceof Element &&
        event.target.closest("[data-fullbody-close]")
    ) {
        dom.fullbodyDialog.close();
    }
});
dom.fullbodyDialog.addEventListener("cancel", (event) => {
    event.preventDefault();
});
dom.fullbodyDialog.addEventListener("close", () => {
    dom.fullbodyImage.removeAttribute("src");
});

/* ---- Generic editor dialog ---- */

export function closeEditor() {
    if (dom.editorDialog.open) dom.editorDialog.close();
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
    dom.editorDialog.setAttribute("aria-label", title);
    dom.editorDialog.innerHTML = `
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
    dom.editorDialog.showModal();
    const form = /** @type {HTMLFormElement} */ (
        dom.editorDialog.querySelector("form")
    );
    const errorBox = /** @type {HTMLElement} */ (
        dom.editorDialog.querySelector("#editor-error")
    );
    const deleteButton = /** @type {HTMLElement | null} */ (
        dom.editorDialog.querySelector("[data-editor-delete]")
    );
    deleteButton?.addEventListener("click", () => {
        onDelete?.();
    });
    form.addEventListener("submit", (event) => {
        event.preventDefault();
        try {
            onApply(new FormData(form), form);
            closeEditor();
        } catch (error) {
            errorBox.textContent =
                error instanceof Error ? error.message : "無法套用變更";
            errorBox.hidden = false;
        }
    });
    onMount?.(form);
}

dom.editorDialog.addEventListener("click", (event) => {
    if (
        event.target instanceof Element &&
        event.target.closest("[data-editor-close]")
    ) {
        closeEditor();
    }
});
dom.editorDialog.addEventListener("cancel", (event) => {
    // Dialogs only close via their X / 取消 buttons, never by Esc or backdrop.
    event.preventDefault();
});
dom.editorDialog.addEventListener("close", () => {
    dom.editorDialog.innerHTML = "";
});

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
