/**
 * App entry point: state, rendering, dialogs, and event wiring.
 *
 * Sections (in order):
 * 1. App setup (DOM refs, constants, state)
 * 2. Utilities
 * 3. Local edit session
 * 4. Rendering
 * 5. Selection & profile card
 * 6. Profile card dragging
 * 7. Edit mode & JSON export
 * 8. Dialog helpers (managers, editors, image previews, form fields)
 * 9. Editors
 * 10. Managers
 * 11. Add / delete helpers
 * 12. Boot & graph initialization
 * 13. Static event wiring
 */
import {
    DEFAULT_FACTION_COLORS,
    DEFAULT_PANEL_COLORS,
    DEFAULT_RACE_COLORS,
    FALLBACK_FACTION,
    FALLBACK_RACE,
    NODE_H,
    NODE_W,
    RAINBOW_STOPS,
    RELATION_TYPES,
    RELATION_TYPE_LABELS,
} from "./constants.js";
import { GraphView } from "./graph.js";
import * as model from "./model.js";

/* ------------------------------ App setup -------------------------------- */

const $ = (id) => document.getElementById(id);

const dom = {
    stateScreen: $("state-screen"),
    stateTitle: $("state-title"),
    stateMessage: $("state-message"),
    stateRetry: $("state-retry"),
    app: $("app"),
    svg: $("graph"),
    raceLegend: $("race-legend"),
    toast: $("toast"),
    profileCard: $("profile-card"),
    canvasHint: $("canvas-hint"),
    zoomValue: $("zoom-value"),
    editStatus: $("edit-status"),
    editToggle: $("edit-toggle"),
    exportJson: $("export-json"),
    search: $("search"),
    themeToggle: $("theme-toggle"),
    managerDialog: $("manager-dialog"),
    editorDialog: $("editor-dialog"),
    previewDialog: $("preview-dialog"),
    previewStage: $("preview-stage"),
    fullbodyDialog: $("fullbody-dialog"),
    fullbodyImage: $("fullbody-image"),
    fullbodyTitle: $("fullbody-title"),
    addMenuWrap: $("add-menu-wrap"),
    addMenuToggle: $("add-menu-toggle"),
    addMenu: $("add-menu"),
    infoToggle: $("info-toggle"),
    infoDialog: $("info-dialog"),
};

const THEME_STORAGE_KEY = "kingdom-theme";
const EDIT_SESSION_KEY = "kingdom-edit-session-v1";
const EDIT_SESSION_VERSION = 1;
const CHARACTER_IMAGE_PREFIX = "/assets/character/";

const state = {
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

let graph = null;
let toastTimer = null;
let draftSaveTimer = null;
let draftStorageWarningShown = false;

/* ------------------------------- Utilities ------------------------------- */

function esc(value) {
    return String(value ?? "").replace(
        /[&<>"']/g,
        (ch) =>
            ({
                "&": "&amp;",
                "<": "&lt;",
                ">": "&gt;",
                '"': "&quot;",
                "'": "&#39;",
            })[ch],
    );
}

function initialTheme() {
    try {
        return localStorage.getItem(THEME_STORAGE_KEY) === "light"
            ? "light"
            : "dark";
    } catch {
        return "dark";
    }
}

function snapshotOf(doc) {
    return JSON.stringify(doc);
}

function showToast(message) {
    dom.toast.textContent = message;
    dom.toast.classList.add("show");
    if (toastTimer !== null) window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => {
        toastTimer = null;
        dom.toast.classList.remove("show");
    }, 3800);
}

function wireImageFallback(container) {
    container.querySelectorAll("img").forEach((img) => {
        img.addEventListener(
            "error",
            () => {
                img.style.display = "none";
            },
            { once: true },
        );
    });
}

/* -------------------------- Local edit session --------------------------- */

/**
 * The working document and the last exported/loaded baseline live in
 * localStorage while an edit session is open. Ending edit mode keeps both, so
 * the preview still shows the edits and re-entering edit mode continues them.
 * Only leaving/closing the page clears the session (after the unexported-change
 * warning when needed).
 */
function readEditSession() {
    let raw;
    try {
        raw = localStorage.getItem(EDIT_SESSION_KEY);
    } catch {
        return null;
    }
    if (!raw) return null;
    let parsed;
    try {
        parsed = JSON.parse(raw);
    } catch {
        return null;
    }
    if (!parsed || parsed.version !== EDIT_SESSION_VERSION) return null;
    try {
        if (model.validateDocument(parsed.doc) !== null) return null;
    } catch {
        return null;
    }
    let baselineSnapshot = null;
    if (typeof parsed.baselineSnapshot === "string") {
        try {
            const baselineDoc = JSON.parse(parsed.baselineSnapshot);
            if (model.validateDocument(baselineDoc) === null) {
                baselineSnapshot = snapshotOf(baselineDoc);
            }
        } catch {
            // Fall back to the published modification.json baseline.
        }
    }
    return { doc: parsed.doc, baselineSnapshot };
}

function persistEditSession() {
    if (!state.editSessionActive || !state.doc) return;
    try {
        localStorage.setItem(
            EDIT_SESSION_KEY,
            JSON.stringify({
                version: EDIT_SESSION_VERSION,
                doc: state.doc,
                baselineSnapshot: state.baselineSnapshot,
                savedAt: Date.now(),
            }),
        );
    } catch {
        if (!draftStorageWarningShown) {
            draftStorageWarningShown = true;
            showToast("此瀏覽器無法暫存編輯進度，離開頁面可能會遺失變更");
        }
    }
}

/** Batch rapid drag updates; tab switches and export flush the latest state. */
function scheduleEditSessionSave() {
    if (!state.editMode) return;
    if (draftSaveTimer !== null) window.clearTimeout(draftSaveTimer);
    draftSaveTimer = window.setTimeout(() => {
        draftSaveTimer = null;
        persistEditSession();
    }, 150);
}

function flushEditSessionSave() {
    if (draftSaveTimer !== null) {
        window.clearTimeout(draftSaveTimer);
        draftSaveTimer = null;
    }
    persistEditSession();
}

function clearEditSession() {
    if (draftSaveTimer !== null) {
        window.clearTimeout(draftSaveTimer);
        draftSaveTimer = null;
    }
    draftStorageWarningShown = false;
    state.editSessionActive = false;
    try {
        localStorage.removeItem(EDIT_SESSION_KEY);
    } catch {
        // Storage can be unavailable in private modes; nothing else to clear.
    }
}

/* ------------------------------ Rendering -------------------------------- */

function graphState() {
    return {
        doc: state.doc,
        selectedId: state.selectedId,
        activeFilter: state.activeFilter,
        search: state.search,
        editMode: state.editMode,
        dark: state.theme === "dark",
    };
}

function applyTheme() {
    const dark = state.theme === "dark";
    document.body.classList.toggle("dark", dark);
    dom.themeToggle.textContent = dark ? "☀ 淺色模式" : "☾ 黑暗模式";
    dom.themeToggle.setAttribute("aria-pressed", String(dark));
}

function updateEditUi() {
    document.body.classList.toggle("edit-mode", state.editMode);
    dom.editToggle.textContent = state.editMode
        ? "✎ 編輯模式：ON"
        : "✎ 編輯模式：OFF";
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
function renderLegend() {
    if (!state.doc) return;
    const filterTypes = RELATION_TYPES.filter((type) => type !== "identity");
    document.querySelectorAll("[data-filter]").forEach((button) => {
        const type = button.dataset.filter;
        if (type === "all" || !RELATION_TYPES.includes(type)) return;
        button.innerHTML = `<i class="filter-swatch" style="background:${esc(state.doc.relationColors[type])}"></i>${esc(RELATION_TYPE_LABELS[type])}`;
    });
    const shown = new Set(["all", ...filterTypes]);
    document.querySelectorAll("[data-filter]").forEach((button) => {
        if (!shown.has(button.dataset.filter)) button.remove();
    });
    dom.raceLegend.innerHTML = state.doc.races
        .map((race) => {
            const fill =
                race.gradient && race.gradient.length >= 2
                    ? `linear-gradient(90deg, ${race.gradient.join(", ")})`
                    : race.colors.fill;
            return `<span class="race-legend-item"><i class="race-swatch" style="background:${esc(fill)};border-color:${esc(race.colors.stroke)}"></i>${esc(race.name)}</span>`;
        })
        .join("");
}

function syncFilterButtons() {
    document.querySelectorAll("[data-filter]").forEach((button) => {
        button.classList.toggle(
            "active",
            button.dataset.filter === state.activeFilter,
        );
    });
}

/** Re-renders every data-dependent surface. Used after structural changes. */
function renderEverything() {
    if (!state.doc) return;
    applyTheme();
    renderLegend();
    syncFilterButtons();
    dom.search.value = state.search;
    graph.update(graphState());
    updateEditUi();
    renderProfileCard();
    if (state.manager) renderManager();
}

/**
 * Apply a new document in memory. `transient` skips card/manager rerenders
 * while dragging so an open info card does not flicker.
 */
function applyDoc(next, options = {}) {
    state.doc = next;
    if (options.selectedId !== undefined) {
        state.selectedId = options.selectedId;
    } else if (
        state.selectedId &&
        !next.nodes.some((node) => node.id === state.selectedId)
    ) {
        state.selectedId = null;
    }
    state.dirty = snapshotOf(next) !== state.baselineSnapshot;
    scheduleEditSessionSave();
    if (!options.transient) renderLegend();
    graph.update(graphState());
    updateEditUi();
    if (!options.transient) {
        renderProfileCard();
        if (state.manager) renderManager();
    }
}

function refreshGraphOnly() {
    graph.update(graphState());
}

/* ------------------------ Selection & profile card ------------------------ */

function selectNode(id, { toggle = false } = {}) {
    if (id === null) {
        state.selectedId = null;
    } else if (toggle && state.selectedId === id) {
        state.selectedId = null;
    } else {
        state.selectedId = id;
    }
    refreshGraphOnly();
    renderProfileCard();
}

function renderProfileCard() {
    const node =
        state.doc && state.selectedId
            ? state.doc.nodes.find((item) => item.id === state.selectedId)
            : null;
    if (!node) {
        dom.profileCard.hidden = true;
        dom.profileCard.innerHTML = "";
        return;
    }
    const doc = state.doc;
    const race = doc.races.find((item) => item.id === node.race);
    const faction = doc.factions.find((item) => item.id === node.faction);
    const intro = [node.background, node.note]
        .filter((value) => value && value.trim())
        .join("\n\n");
    const relations = model.relatedEdges(doc, node.id);
    const nodeById = Object.fromEntries(
        doc.nodes.map((item) => [item.id, item]),
    );

    const photo = node.image
        ? `<img class="profile-card__photo" src="${esc(node.image)}" alt="${esc(node.name)}">`
        : "";
    const fullPhoto = node.fullBodyImage
        ? `<button class="profile-card__fullbody-btn" type="button" data-profile-action="show-fullphoto"><span>查看全身照</span></button>`
        : "";
    const badges = [
        race
            ? `<span class="badge" style="background:${esc(race.colors.fill)};border-color:${esc(race.colors.stroke)};color:${esc(race.colors.text)}">${esc(race.name)}</span>`
            : "",
        faction
            ? `<span class="badge" style="background:${esc(faction.colors.fill)};border-color:${esc(faction.colors.stroke)};color:${esc(faction.colors.text)}">${esc(faction.name)}</span>`
            : "",
    ].join("");

    const actions = state.editMode
        ? `<div class="profile-card__actions">
         <button class="btn small" type="button" data-profile-action="edit-node" data-node-id="${esc(node.id)}">✎ 編輯人物</button>
         <button class="btn small primary" type="button" data-profile-action="add-edge" data-node-id="${esc(node.id)}">＋ 新增連線</button>
       </div>`
        : "";

    const relationHtml = relations.length
        ? `<div class="link-list">${relations
              .map((edge) => {
                  const outgoing = edge.from === node.id;
                  const otherId = outgoing ? edge.to : edge.from;
                  const other = nodeById[otherId];
                  const arrow = edge.both ? "↔" : outgoing ? "→" : "←";
                  const color = doc.relationColors[edge.type];
                  const tools = state.editMode
                      ? `<div class="link-actions">
               <button class="link-action" type="button" data-profile-action="edit-edge" data-edge-id="${esc(edge.id)}">編輯</button>
               <button class="link-action" type="button" data-profile-action="delete-edge" data-edge-id="${esc(edge.id)}">刪除</button>
             </div>`
                      : "";
                  return `<div class="link-item">
            <div class="link-item__head">
              <span class="link-item__arrow" style="color:${esc(color)}">${arrow}</span>
              <button class="link-item__name" type="button" data-profile-action="select-node" data-node-id="${esc(otherId)}">${esc(other?.name ?? "未知角色")}</button>
              <span class="link-item__type">${esc(edge.label)}</span>
            </div>
            ${tools}
          </div>`;
              })
              .join("")}</div>`
        : '<div class="profile-card__empty">目前沒有其他連線。</div>';

    dom.profileCard.setAttribute("aria-label", `${node.name} 的角色資訊`);
    dom.profileCard.innerHTML = `
    <div class="profile-card__drag-handle" data-profile-drag-handle title="拖曳移動卡片" aria-hidden="true"><span></span><span></span><span></span></div>
    <button class="profile-card__close" type="button" data-profile-action="close" aria-label="關閉角色資訊並取消篩選">✕</button>
    <div class="profile-card__head">
      ${photo}
      <div class="profile-card__kicker">CHARACTER PROFILE</div>
      <div class="profile-card__name-row">
        <h2 class="profile-card__name">${esc(node.name)}</h2>
        ${fullPhoto}
      </div>
      <div class="profile-card__role">${esc(node.role || "未填寫身分")}</div>
      <div class="profile-card__badges">${badges}</div>
    </div>
    <div class="profile-card__desc">${esc(intro || "目前尚未填寫人物介紹。")}</div>
    ${actions}
    <h3 class="profile-card__section">關係連線 · ${relations.length}</h3>
    ${relationHtml}`;
    dom.profileCard.hidden = false;
    wireImageFallback(dom.profileCard);
    if (node.fullBodyImage) {
        const probe = new Image();
        probe.addEventListener(
            "error",
            () => {
                dom.profileCard
                    .querySelector('[data-profile-action="show-fullphoto"]')
                    ?.remove();
            },
            { once: true },
        );
        probe.src = node.fullBodyImage;
    }
}

dom.profileCard.addEventListener("click", (event) => {
    const button = event.target.closest("[data-profile-action]");
    if (!button || !state.doc) return;
    const action = button.dataset.profileAction;
    if (action === "close") {
        selectNode(null);
        return;
    }
    if (action === "select-node") {
        selectNode(button.dataset.nodeId);
        return;
    }
    if (action === "show-fullphoto") {
        const node = state.doc.nodes.find(
            (item) => item.id === state.selectedId,
        );
        if (node?.fullBodyImage) openFullbodyModal(node);
        return;
    }
    if (action === "edit-node") {
        const node = state.doc.nodes.find(
            (item) => item.id === button.dataset.nodeId,
        );
        if (node) openNodeEditor(node, false);
        return;
    }
    if (action === "add-edge") {
        openNewEdge(button.dataset.nodeId);
        return;
    }
    if (action === "edit-edge") {
        const edge = state.doc.edges.find(
            (item) => item.id === button.dataset.edgeId,
        );
        if (edge) openEdgeEditor(edge, false);
        return;
    }
    if (action === "delete-edge") {
        const edge = state.doc.edges.find(
            (item) => item.id === button.dataset.edgeId,
        );
        if (edge) deleteEdgeWithConfirm(edge);
    }
});

/* --------------------------- Profile card drag ---------------------------- */

let profileDrag = null;

function setProfileCardPosition(left, top) {
    if (dom.profileCard.hidden) return;
    // Keep the entrance animation from replaying once the card has been moved.
    dom.profileCard.classList.add("is-positioned");
    const rect = dom.profileCard.getBoundingClientRect();
    const margin = 8;
    const maxLeft = Math.max(margin, window.innerWidth - rect.width - margin);
    const maxTop = Math.max(margin, window.innerHeight - rect.height - margin);
    dom.profileCard.style.left = `${Math.min(Math.max(left, margin), maxLeft)}px`;
    dom.profileCard.style.top = `${Math.min(Math.max(top, margin), maxTop)}px`;
    dom.profileCard.style.right = "auto";
    dom.profileCard.style.bottom = "auto";
}

dom.profileCard.addEventListener("pointerdown", (event) => {
    if (event.button !== 0 || dom.profileCard.hidden) return;
    // Only the three-dot handle drags the card, so text stays selectable.
    if (!event.target.closest?.("[data-profile-drag-handle]")) return;
    const rect = dom.profileCard.getBoundingClientRect();
    profileDrag = {
        pointerId: event.pointerId,
        offsetX: event.clientX - rect.left,
        offsetY: event.clientY - rect.top,
    };
    event.preventDefault();
    setProfileCardPosition(rect.left, rect.top);
    dom.profileCard.classList.add("is-dragging");
    try {
        dom.profileCard.setPointerCapture(event.pointerId);
    } catch {
        // Pointer may already be gone.
    }
});

dom.profileCard.addEventListener("pointermove", (event) => {
    if (!profileDrag || profileDrag.pointerId !== event.pointerId) return;
    event.preventDefault();
    setProfileCardPosition(
        event.clientX - profileDrag.offsetX,
        event.clientY - profileDrag.offsetY,
    );
});

function endProfileDrag(event) {
    if (!profileDrag || profileDrag.pointerId !== event.pointerId) return;
    const { pointerId } = profileDrag;
    profileDrag = null;
    dom.profileCard.classList.remove("is-dragging");
    try {
        if (dom.profileCard.hasPointerCapture(pointerId)) {
            dom.profileCard.releasePointerCapture(pointerId);
        }
    } catch {
        // Ignore browsers that already dropped capture.
    }
}

dom.profileCard.addEventListener("pointerup", endProfileDrag);
dom.profileCard.addEventListener("pointercancel", endProfileDrag);

window.addEventListener("resize", () => {
    if (dom.profileCard.hidden || !dom.profileCard.style.left) return;
    setProfileCardPosition(
        Number.parseFloat(dom.profileCard.style.left) || 0,
        Number.parseFloat(dom.profileCard.style.top) || 0,
    );
});

/* -------------------------- Edit mode & export --------------------------- */

function toggleEditMode() {
    if (state.editMode) {
        // Leaving edit mode only hides the editing tools. The edited document stays
        // on screen and in localStorage, and re-entering edit mode continues it.
        state.editMode = false;
    } else {
        state.editMode = true;
        state.editSessionActive = true;
        flushEditSessionSave();
    }
    renderEverything();
}

function exportJson() {
    if (!state.doc) return;
    const snapshot = snapshotOf(state.doc);
    const text = `${JSON.stringify(state.doc, null, 2)}\n`;
    const blob = new Blob([text], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "modification.json";
    link.style.display = "none";
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    state.baselineSnapshot = snapshot;
    state.dirty = false;
    if (state.editSessionActive) flushEditSessionSave();
    updateEditUi();
    showToast("已匯出 JSON 檔");
}

/* ----------------------------- Dialog helpers ----------------------------- */

/* ---- Manager dialog ---- */

function openManager(kind) {
    if (!state.doc) return;
    state.manager = kind;
    renderManager();
    if (!dom.managerDialog.open) dom.managerDialog.showModal();
}

function closeManager() {
    state.manager = null;
    if (dom.managerDialog.open) dom.managerDialog.close();
    dom.managerDialog.innerHTML = "";
}

/* ---- Node editor image preview modal (avatar / full-body tabs) ---- */

let previewSources = { avatar: "", fullbody: "" };
let previewTab = "avatar";

function renderPreviewDialog() {
    const src = previewSources[previewTab];
    const label = previewTab === "avatar" ? "大頭貼" : "全身照";
    dom.previewStage.innerHTML = src
        ? `<img class="preview-stage__image preview-stage__image--${previewTab}" src="${esc(src)}" alt="${esc(label)}預覽">`
        : `<div class="empty-state">尚未設定${esc(label)}路徑</div>`;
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
        .forEach((button) => {
            const active = button.dataset.previewTab === previewTab;
            button.classList.toggle("active", active);
            button.setAttribute("aria-selected", String(active));
        });
}

function openImagePreview({ avatar, fullbody }) {
    previewSources = { avatar, fullbody };
    previewTab = avatar || !fullbody ? "avatar" : "fullbody";
    renderPreviewDialog();
    if (!dom.previewDialog.open) dom.previewDialog.showModal();
}

dom.previewDialog.addEventListener("click", (event) => {
    if (event.target.closest("[data-preview-close]")) {
        dom.previewDialog.close();
        return;
    }
    const tab = event.target.closest("[data-preview-tab]");
    if (tab) {
        previewTab = tab.dataset.previewTab;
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

function openFullbodyModal(node) {
    dom.fullbodyTitle.textContent = `${node.name} 全身照`;
    dom.fullbodyDialog.setAttribute("aria-label", `${node.name} 全身照`);
    dom.fullbodyImage.src = node.fullBodyImage;
    dom.fullbodyImage.alt = `${node.name} 全身照`;
    if (!dom.fullbodyDialog.open) dom.fullbodyDialog.showModal();
}

dom.fullbodyDialog.addEventListener("click", (event) => {
    if (event.target.closest("[data-fullbody-close]"))
        dom.fullbodyDialog.close();
});
dom.fullbodyDialog.addEventListener("cancel", (event) => {
    event.preventDefault();
});
dom.fullbodyDialog.addEventListener("close", () => {
    dom.fullbodyImage.removeAttribute("src");
});

/* ---- Generic editor dialog ---- */

function closeEditor() {
    if (dom.editorDialog.open) dom.editorDialog.close();
}

function openEditor({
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
      <button class="dialog__close" type="button" data-editor-close aria-label="關閉">✕</button>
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
    const form = dom.editorDialog.querySelector("form");
    const errorBox = dom.editorDialog.querySelector("#editor-error");
    dom.editorDialog
        .querySelector("[data-editor-delete]")
        ?.addEventListener("click", () => {
            onDelete();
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
    if (event.target.closest("[data-editor-close]")) {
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

/* ---- Manager dialog events ---- */

dom.managerDialog.addEventListener("click", (event) => {
    if (event.target.closest("[data-manager-close]")) {
        closeManager();
        return;
    }
    const button = event.target.closest("[data-manager-action]");
    if (!button || !state.manager) return;
    handleManagerAction(button.dataset.managerAction, button.dataset.id);
});
dom.managerDialog.addEventListener("cancel", (event) => {
    event.preventDefault();
});
dom.managerDialog.addEventListener("close", () => {
    state.manager = null;
    dom.managerDialog.innerHTML = "";
});

/* ---- Form field builders & validators ---- */

function fieldId(name) {
    return `f_${name}`;
}

function inputField(label, name, value, options = {}) {
    const {
        type = "text",
        full = false,
        step,
        min,
        disabled = false,
        placeholder = "",
        attrs = "",
    } = options;
    const cls = `form-field${full ? " form-field--full" : ""}`;
    return `<div class="${cls}">
    <label for="${fieldId(name)}">${esc(label)}</label>
    <input id="${fieldId(name)}" name="${esc(name)}" type="${esc(type)}" value="${esc(value ?? "")}"${type === "number" ? ` step="${step ?? "any"}"` : ""}${min !== undefined ? ` min="${min}"` : ""}${disabled ? " disabled" : ""}${placeholder ? ` placeholder="${esc(placeholder)}"` : ""} ${attrs}>
  </div>`;
}

function textareaField(label, name, value, options = {}) {
    const { full = false, rows = 5 } = options;
    const cls = `form-field${full ? " form-field--full" : ""}`;
    return `<div class="${cls}">
    <label for="${fieldId(name)}">${esc(label)}</label>
    <textarea id="${fieldId(name)}" name="${esc(name)}" rows="${rows}">${esc(value ?? "")}</textarea>
  </div>`;
}

function selectField(label, name, value, options, full = false) {
    const cls = `form-field${full ? " form-field--full" : ""}`;
    const opts = options
        .map(
            ([optionValue, optionLabel]) =>
                `<option value="${esc(optionValue)}"${optionValue === value ? " selected" : ""}>${esc(optionLabel)}</option>`,
        )
        .join("");
    return `<div class="${cls}">
    <label for="${fieldId(name)}">${esc(label)}</label>
    <select id="${fieldId(name)}" name="${esc(name)}">${opts}</select>
  </div>`;
}

function requiredText(fd, name, label) {
    const value = String(fd.get(name) ?? "").trim();
    if (!value) throw new Error(`${label}不可空白`);
    return value;
}

function requiredNumber(fd, name, label) {
    const raw = String(fd.get(name) ?? "").trim();
    const value = Number(raw);
    if (raw === "" || !Number.isFinite(value))
        throw new Error(`${label}必須是有效數字`);
    return value;
}

function normalizeHex(value, fallback) {
    const text = String(value ?? "").trim();
    return /^#[0-9a-fA-F]{6}$/.test(text) ? text : fallback;
}

function normalizeCharacterAssetPath(value) {
    let text = String(value ?? "").trim();
    if (
        !text ||
        text === CHARACTER_IMAGE_PREFIX ||
        text === CHARACTER_IMAGE_PREFIX.slice(0, -1)
    )
        return "";
    if (/^(?:https?:)?\/\//i.test(text)) return text;
    if (text.startsWith("/")) return text;
    if (/^\.?\/?assets\//.test(text)) return text.replace(/^\.\//, "");
    text = text.replace(/^\.?\/*assets\/character\//, "");
    return `${CHARACTER_IMAGE_PREFIX}${text}`;
}

/* ------------------------------- Editors --------------------------------- */

function openNodeEditor(node, isNew) {
    const doc = state.doc;
    const intro = [node.background, node.note]
        .filter((text) => text && text.trim())
        .join("\n\n");
    const factions = doc.factions.map((item) => [item.id, item.name]);
    const races = doc.races.map((item) => [item.id, item.name]);
    const imageValue =
        normalizeCharacterAssetPath(node.image) || CHARACTER_IMAGE_PREFIX;
    const fullBodyValue =
        normalizeCharacterAssetPath(node.fullBodyImage) ||
        CHARACTER_IMAGE_PREFIX;
    const html = `
    <p class="dialog__hint">修改會立即反映在圖面上。若修改識別碼，既有連線也會同步更新。</p>
    <div class="form-grid">
      ${inputField("識別碼", "id", node.id)}
      ${inputField("姓名", "name", node.name)}
      ${inputField("身分／職稱", "role", node.role, { full: true })}
      ${selectField("所屬陣營", "faction", node.faction, factions)}
      ${selectField("種族", "race", node.race, races)}
      ${textareaField("人物介紹", "introduction", intro, { full: true, rows: 5 })}
      ${inputField("大頭貼路徑", "imagePath", imageValue, { full: true, placeholder: `${CHARACTER_IMAGE_PREFIX}Tim.PNG` })}
      ${inputField("全身照路徑", "fullBodyPath", fullBodyValue, { full: true, placeholder: `${CHARACTER_IMAGE_PREFIX}Tim-full.PNG` })}
      <div class="form-field form-field--full node-image-preview-row">
        <span class="dialog__hint">路徑預設目錄為 ${esc(CHARACTER_IMAGE_PREFIX)}，只填檔名會自動補上目錄；留空或只有目錄則不顯示圖片。</span>
        <button class="btn" type="button" id="open-node-image-preview">預覽照片</button>
      </div>
      ${inputField("X 座標", "x", node.x, { type: "number" })}
      ${inputField("Y 座標", "y", node.y, { type: "number" })}
    </div>`;
    openEditor({
        title: isNew ? "新增人物" : `編輯人物｜${node.name}`,
        formId: "node-editor-form",
        html,
        onDelete: isNew
            ? undefined
            : () => {
                  if (deleteNodeWithConfirm(node)) closeEditor();
              },
        onMount(form) {
            const imageInput = form.querySelector('[name="imagePath"]');
            const fullInput = form.querySelector('[name="fullBodyPath"]');
            form.querySelector("#open-node-image-preview").addEventListener(
                "click",
                () => {
                    openImagePreview({
                        avatar: normalizeCharacterAssetPath(imageInput.value),
                        fullbody: normalizeCharacterAssetPath(fullInput.value),
                    });
                },
            );
        },
        onApply(fd) {
            const id = requiredText(fd, "id", "識別碼");
            const name = requiredText(fd, "name", "姓名");
            const next = {
                id,
                name,
                role: String(fd.get("role") ?? "").trim(),
                faction: String(fd.get("faction") ?? ""),
                race: String(fd.get("race") ?? ""),
                x: requiredNumber(fd, "x", "X 座標"),
                y: requiredNumber(fd, "y", "Y 座標"),
                background: "",
                note: String(fd.get("introduction") ?? "").trim(),
                image: normalizeCharacterAssetPath(fd.get("imagePath")),
                fullBodyImage: normalizeCharacterAssetPath(
                    fd.get("fullBodyPath"),
                ),
            };
            const current = state.doc;
            let updated;
            let selectedId;
            if (isNew) {
                updated = model.addNode(current, next);
                selectedId = next.id;
            } else {
                updated = model.replaceNode(current, node.id, next);
                if (state.selectedId === node.id) selectedId = next.id;
            }
            applyDoc(updated, selectedId !== undefined ? { selectedId } : {});
        },
    });
}

function openNewEdge(sourceId) {
    const doc = state.doc;
    if (!doc || !sourceId) return;
    if (!doc.nodes.some((node) => node.id === sourceId)) return;
    if (doc.nodes.length < 2) {
        showToast("至少需要兩位成員才能新增連線");
        return;
    }
    const target = doc.nodes.find((node) => node.id !== sourceId);
    if (!target) return;
    openEdgeEditor(
        {
            id: model.uniqueId(
                "e-",
                doc.edges.map((edge) => edge.id),
            ),
            from: sourceId,
            to: target.id,
            label: "",
            type: "bond",
            curve: 0,
            both: false,
        },
        true,
    );
}

function openEdgeEditor(edge, isNew) {
    const doc = state.doc;
    const nodeOptions = doc.nodes.map((node) => [
        node.id,
        `${node.name}（${node.id}）`,
    ]);
    const html = `
    <p class="dialog__hint">設定關係描述、類型、方向與曲線。雙向關係會在兩端都顯示箭頭；連線位置也可在編輯模式直接拖曳控制點微調。</p>
    <div class="form-grid">
      ${inputField("關係描述", "label", edge.label, { full: true, placeholder: "例如：父子、上司／部下" })}
      ${selectField(
          "關係類型",
          "type",
          edge.type,
          RELATION_TYPES.map((type) => [type, RELATION_TYPE_LABELS[type]]),
      )}
      ${inputField("曲線弧度", "curve", edge.curve, { type: "number" })}
      ${selectField("起點人物", "from", edge.from, nodeOptions)}
      ${selectField("終點人物", "to", edge.to, nodeOptions)}
      <div class="form-field form-field--full">
        <label class="form-check"><input type="checkbox" name="both"${edge.both ? " checked" : ""}> 雙向關係（顯示起點箭頭）</label>
      </div>
    </div>`;
    openEditor({
        title: isNew ? "新增人物連線" : `編輯人物連線｜${edge.label}`,
        formId: "edge-editor-form",
        html,
        onApply(fd) {
            const next = {
                ...edge,
                label: requiredText(fd, "label", "關係描述"),
                type: String(fd.get("type") ?? "bond"),
                from: String(fd.get("from") ?? ""),
                to: String(fd.get("to") ?? ""),
                curve: requiredNumber(fd, "curve", "曲線弧度"),
                both: fd.get("both") === "on",
            };
            if (!RELATION_TYPES.includes(next.type))
                throw new Error("關係類型無效");
            const updated = isNew
                ? model.addEdge(state.doc, next)
                : model.replaceEdge(state.doc, next);
            applyDoc(updated);
        },
    });
}

function openPanelEditor(panel, isNew) {
    const html = `
    <p class="dialog__hint">方框總是畫在連線與人物下層。編輯模式可直接拖曳邊框或標題移動、拉四角縮放，雙擊方框也能開啟這個視窗。</p>
    <div class="form-grid">
      ${inputField("標題", "title", panel.title, { full: true, placeholder: "例如：北方王國" })}
      ${inputField("副標（可留空）", "subtitle", panel.subtitle, { full: true, placeholder: "例如：NORTHERN KINGDOM" })}
      ${inputField("底色", "fill", panel.colors.fill, { type: "color" })}
      ${inputField("虛線邊框色", "stroke", panel.colors.stroke, { type: "color" })}
      ${inputField("文字色", "textColor", panel.colors.text, { type: "color" })}
      <div class="form-field"></div>
      ${inputField("X 座標", "x", panel.x, { type: "number" })}
      ${inputField("Y 座標", "y", panel.y, { type: "number" })}
      ${inputField("寬度", "width", panel.width, { type: "number", min: 80 })}
      ${inputField("高度", "height", panel.height, { type: "number", min: 60 })}
    </div>`;
    openEditor({
        title: isNew ? "新增陣營方框" : `編輯方框｜${panel.title}`,
        formId: "panel-editor-form",
        html,
        onApply(fd) {
            const next = {
                id: panel.id,
                title: requiredText(fd, "title", "方框標題"),
                subtitle: String(fd.get("subtitle") ?? "").trim(),
                x: requiredNumber(fd, "x", "X 座標"),
                y: requiredNumber(fd, "y", "Y 座標"),
                width: requiredNumber(fd, "width", "寬度"),
                height: requiredNumber(fd, "height", "高度"),
                colors: {
                    fill: normalizeHex(fd.get("fill"), panel.colors.fill),
                    stroke: normalizeHex(fd.get("stroke"), panel.colors.stroke),
                    text: normalizeHex(fd.get("textColor"), panel.colors.text),
                },
            };
            const updated = isNew
                ? model.addPanel(state.doc, next)
                : model.replacePanel(state.doc, next);
            applyDoc(updated);
        },
    });
}

function openFactionEditor(faction, isNew) {
    const html = `
    <p class="dialog__hint">陣營用於人物資訊卡上的標籤。刪除仍有人員所屬的陣營時，那些人會自動改歸「中立」。</p>
    <div class="form-grid">
      ${inputField("識別碼", "id", faction.id, { disabled: !isNew })}
      ${inputField("名稱", "name", faction.name)}
      ${inputField("底色", "fill", faction.colors.fill, { type: "color" })}
      ${inputField("邊框色", "stroke", faction.colors.stroke, { type: "color" })}
      ${inputField("文字色", "textColor", faction.colors.text, { type: "color" })}
    </div>`;
    openEditor({
        title: isNew ? "新增陣營" : `編輯陣營｜${faction.name}`,
        formId: "faction-editor-form",
        html,
        onApply(fd) {
            const next = {
                id: isNew ? requiredText(fd, "id", "陣營識別碼") : faction.id,
                name: requiredText(fd, "name", "陣營名稱"),
                colors: {
                    fill: normalizeHex(fd.get("fill"), faction.colors.fill),
                    stroke: normalizeHex(
                        fd.get("stroke"),
                        faction.colors.stroke,
                    ),
                    text: normalizeHex(
                        fd.get("textColor"),
                        faction.colors.text,
                    ),
                },
            };
            const updated = isNew
                ? model.addFaction(state.doc, next)
                : model.replaceFaction(state.doc, faction.id, next);
            applyDoc(updated);
        },
    });
}

function openRaceEditor(race, isNew) {
    const rainbow = Boolean(race.gradient && race.gradient.length >= 2);
    const html = `
    <p class="dialog__hint">種族決定人物卡片的配色與圖例。刪除仍有人員所屬的種族時，那些人會自動改歸「未知」。</p>
    <div class="form-grid">
      ${inputField("識別碼", "id", race.id, { disabled: !isNew })}
      ${inputField("名稱", "name", race.name)}
      ${inputField("卡片底色", "fill", race.colors.fill, { type: "color" })}
      ${inputField("邊框與強調色", "stroke", race.colors.stroke, { type: "color" })}
      ${inputField("文字色", "textColor", race.colors.text, { type: "color" })}
      <div class="form-field">
        <label class="form-check"><input type="checkbox" name="rainbow"${rainbow ? " checked" : ""}> 使用彩虹漸層底色</label>
      </div>
    </div>`;
    openEditor({
        title: isNew ? "新增種族" : `編輯種族｜${race.name}`,
        formId: "race-editor-form",
        html,
        onApply(fd) {
            const next = {
                id: isNew ? requiredText(fd, "id", "種族識別碼") : race.id,
                name: requiredText(fd, "name", "種族名稱"),
                colors: {
                    fill: normalizeHex(fd.get("fill"), race.colors.fill),
                    stroke: normalizeHex(fd.get("stroke"), race.colors.stroke),
                    text: normalizeHex(fd.get("textColor"), race.colors.text),
                },
            };
            if (fd.get("rainbow") === "on") {
                next.gradient =
                    race.gradient && race.gradient.length >= 2
                        ? [...race.gradient]
                        : [...RAINBOW_STOPS];
            }
            const updated = isNew
                ? model.addRace(state.doc, next)
                : model.replaceRace(state.doc, race.id, next);
            applyDoc(updated);
        },
    });
}

/* ------------------------------- Managers -------------------------------- */

function managerView(kind) {
    const doc = state.doc;
    const canEdit = state.editMode;
    const actions = (id, label, { deletable = true } = {}) =>
        canEdit
            ? `<div class="manager-row__actions">
         <button class="btn small" type="button" data-manager-action="edit" data-id="${esc(id)}">編輯</button>
         ${deletable ? `<button class="btn small danger" type="button" data-manager-action="delete" data-id="${esc(id)}" aria-label="刪除${esc(label)}">刪除</button>` : ""}
       </div>`
            : "";
    const swatch = (fill, stroke) =>
        `<span aria-hidden="true" style="display:inline-block;width:14px;height:14px;border-radius:4px;background:${esc(fill)};border:1.5px solid ${esc(stroke)};margin-right:8px;vertical-align:-2px"></span>`;

    if (kind === "members") {
        const factionName = (id) =>
            doc.factions.find((item) => item.id === id)?.name ?? id;
        const raceName = (id) =>
            doc.races.find((item) => item.id === id)?.name ?? id;
        return {
            title: `成員列表 · ${doc.nodes.length}`,
            addLabel: "＋ 新增成員",
            empty: "目前沒有任何成員。",
            rows: doc.nodes
                .map(
                    (node) => `<div class="manager-row">
        <div class="manager-row__main">
          <div class="manager-row__title">${esc(node.name)} <span class="manager-row__id">${esc(node.id)}</span></div>
          <div class="manager-row__meta">${esc([node.role, factionName(node.faction), raceName(node.race)].filter(Boolean).join(" · "))}</div>
        </div>
        ${actions(node.id, node.name)}
      </div>`,
                )
                .join(""),
        };
    }
    if (kind === "factions") {
        return {
            title: `陣營列表 · ${doc.factions.length}`,
            addLabel: "＋ 新增陣營",
            empty: "目前沒有任何陣營。",
            rows: doc.factions
                .map(
                    (faction) => `<div class="manager-row">
        <div class="manager-row__main">
          <div class="manager-row__title">${swatch(faction.colors.fill, faction.colors.stroke)}${esc(faction.name)} <span class="manager-row__id">${esc(faction.id)}</span></div>
          <div class="manager-row__meta">${doc.nodes.filter((node) => node.faction === faction.id).length} 位成員</div>
        </div>
        ${actions(faction.id, faction.name, { deletable: faction.id !== FALLBACK_FACTION })}
      </div>`,
                )
                .join(""),
        };
    }
    if (kind === "races") {
        return {
            title: `種族列表 · ${doc.races.length}`,
            addLabel: "＋ 新增種族",
            empty: "目前沒有任何種族。",
            rows: doc.races
                .map((race) => {
                    const fill =
                        race.gradient && race.gradient.length >= 2
                            ? `linear-gradient(90deg, ${race.gradient.join(", ")})`
                            : race.colors.fill;
                    return `<div class="manager-row">
          <div class="manager-row__main">
            <div class="manager-row__title">${swatch(fill, race.colors.stroke)}${esc(race.name)} <span class="manager-row__id">${esc(race.id)}</span></div>
            <div class="manager-row__meta">${doc.nodes.filter((node) => node.race === race.id).length} 位成員${race.gradient ? " · 彩虹漸層" : ""}</div>
          </div>
          ${actions(race.id, race.name)}
        </div>`;
                })
                .join(""),
        };
    }
    return {
        title: `陣營方框列表 · ${doc.panels.length}`,
        addLabel: "＋ 新增方框",
        empty: "目前沒有任何方框。",
        rows: doc.panels
            .map(
                (panel) => `<div class="manager-row">
      <div class="manager-row__main">
        <div class="manager-row__title">${swatch(panel.colors.fill, panel.colors.stroke)}${esc(panel.title)}</div>
        <div class="manager-row__meta">${esc(panel.subtitle || "（無副標）")} · ${Math.round(panel.width)} × ${Math.round(panel.height)}</div>
      </div>
      ${actions(panel.id, panel.title)}
    </div>`,
            )
            .join(""),
    };
}

function renderManager() {
    const kind = state.manager;
    if (!kind || !state.doc) return;
    const view = managerView(kind);
    dom.managerDialog.setAttribute("aria-label", view.title);
    dom.managerDialog.innerHTML = `
    <div class="dialog__head">
      <h2 class="dialog__title">${esc(view.title)}</h2>
      <button class="dialog__close" type="button" data-manager-close aria-label="關閉">✕</button>
    </div>
    <div class="dialog__body">
      ${state.editMode ? "" : '<p class="dialog__hint">目前是預覽模式，只能查看列表。開啟編輯模式後可新增、編輯與刪除。</p>'}
      ${view.rows ? `<div class="manager-list">${view.rows}</div>` : `<div class="empty-state">${esc(view.empty)}</div>`}
    </div>
    <div class="dialog__foot">
      <button class="btn" type="button" data-manager-close>關閉</button>
      ${state.editMode ? `<button class="btn primary" type="button" data-manager-action="add">${esc(view.addLabel)}</button>` : ""}
    </div>`;
}

function handleManagerAction(action, id) {
    const doc = state.doc;
    if (!doc || !state.manager) return;
    const kind = state.manager;
    if (action === "add") {
        if (kind === "members") openAddNode();
        if (kind === "factions")
            openFactionEditor(
                {
                    id: model.uniqueId(
                        "faction-",
                        doc.factions.map((item) => item.id),
                    ),
                    name: "",
                    colors: { ...DEFAULT_FACTION_COLORS },
                },
                true,
            );
        if (kind === "races")
            openRaceEditor(
                {
                    id: model.uniqueId(
                        "race-",
                        doc.races.map((item) => item.id),
                    ),
                    name: "",
                    colors: { ...DEFAULT_RACE_COLORS },
                },
                true,
            );
        if (kind === "panels") openAddPanel();
        return;
    }
    if (action === "edit") {
        if (kind === "members") {
            const node = doc.nodes.find((item) => item.id === id);
            if (node) openNodeEditor(node, false);
        } else if (kind === "factions") {
            const faction = doc.factions.find((item) => item.id === id);
            if (faction) openFactionEditor(faction, false);
        } else if (kind === "races") {
            const race = doc.races.find((item) => item.id === id);
            if (race) openRaceEditor(race, false);
        } else if (kind === "panels") {
            const panel = doc.panels.find((item) => item.id === id);
            if (panel) openPanelEditor(panel, false);
        }
        return;
    }
    if (action === "delete") {
        if (kind === "members") {
            const node = doc.nodes.find((item) => item.id === id);
            if (node) deleteNodeWithConfirm(node);
        } else if (kind === "factions") {
            const faction = doc.factions.find((item) => item.id === id);
            if (faction) deleteFactionWithConfirm(faction);
        } else if (kind === "races") {
            const race = doc.races.find((item) => item.id === id);
            if (race) deleteRaceWithConfirm(race);
        } else if (kind === "panels") {
            const panel = doc.panels.find((item) => item.id === id);
            if (panel) deletePanelWithConfirm(panel);
        }
    }
}

/* ------------------------------- Add / delete ----------------------------- */

function openAddNode() {
    const doc = state.doc;
    if (!doc) return;
    const center = graph.getViewportCenter();
    const id = model.uniqueId(
        "NEW",
        doc.nodes.map((node) => node.id),
    );
    const faction = doc.factions.some((item) => item.id === FALLBACK_FACTION)
        ? FALLBACK_FACTION
        : (doc.factions[0]?.id ?? FALLBACK_FACTION);
    const race = doc.races.some((item) => item.id === FALLBACK_RACE)
        ? FALLBACK_RACE
        : (doc.races[0]?.id ?? FALLBACK_RACE);
    openNodeEditor(
        {
            id,
            name: "",
            role: "",
            faction,
            race,
            x: Math.round(center.x - NODE_W / 2),
            y: Math.round(center.y - NODE_H / 2),
            background: "",
            note: "",
            image: "",
            fullBodyImage: "",
        },
        true,
    );
}

function deleteNodeWithConfirm(node) {
    const doc = state.doc;
    const relations = model.relatedEdges(doc, node.id);
    const preview = relations
        .slice(0, 6)
        .map((edge) => `・${edge.label}`)
        .join("\n");
    const more =
        relations.length > 6 ? `\n…以及其他 ${relations.length - 6} 條` : "";
    const message =
        `確定刪除成員「${node.name}」嗎？` +
        (relations.length
            ? `\n\n這會一併刪除 ${relations.length} 條相關連線：\n${preview}${more}`
            : "\n\n目前沒有相關連線。");
    if (!window.confirm(message)) return false;
    applyDoc(model.deleteNode(doc, node.id));
    showToast(`已刪除成員「${node.name}」`);
    return true;
}

function deleteEdgeWithConfirm(edge) {
    const doc = state.doc;
    const from =
        doc.nodes.find((node) => node.id === edge.from)?.name ?? edge.from;
    const to = doc.nodes.find((node) => node.id === edge.to)?.name ?? edge.to;
    if (
        !window.confirm(
            `確定刪除「${from} — ${edge.label} — ${to}」這條連線嗎？`,
        )
    )
        return;
    applyDoc(model.deleteEdge(doc, edge.id));
    showToast("已刪除連線");
}

function openAddPanel() {
    const doc = state.doc;
    if (!doc) return;
    const center = graph.getViewportCenter();
    openPanelEditor(
        {
            id: model.uniqueId(
                "panel-",
                doc.panels.map((panel) => panel.id),
            ),
            title: "新陣營方框",
            subtitle: "",
            x: Math.round(center.x - 280),
            y: Math.round(center.y - 180),
            width: 560,
            height: 360,
            colors: { ...DEFAULT_PANEL_COLORS },
        },
        true,
    );
}

function deletePanelWithConfirm(panel) {
    if (
        !window.confirm(
            `確定刪除方框「${panel.title}」嗎？方框內的人物與連線不會被刪除。`,
        )
    )
        return;
    applyDoc(model.deletePanel(state.doc, panel.id));
    showToast("已刪除方框");
}

function deleteFactionWithConfirm(faction) {
    const doc = state.doc;
    if (faction.id === FALLBACK_FACTION) {
        showToast("「中立」是刪除時的預設歸屬，不能刪除");
        return;
    }
    const affected = doc.nodes.filter(
        (node) => node.faction === faction.id,
    ).length;
    const fallback =
        doc.factions.find((item) => item.id === FALLBACK_FACTION)?.name ??
        "中立";
    const note = affected
        ? `\n\n目前有 ${affected} 位成員屬於這個陣營，刪除後會改歸「${fallback}」。`
        : "\n\n目前沒有成員屬於這個陣營。";
    if (!window.confirm(`確定刪除陣營「${faction.name}」嗎？${note}`)) return;
    applyDoc(model.deleteFaction(doc, faction.id));
    showToast(`已刪除陣營「${faction.name}」`);
}

function deleteRaceWithConfirm(race) {
    const doc = state.doc;
    if (race.id === FALLBACK_RACE) {
        showToast("「未知」是刪除時的預設歸屬，不能刪除");
        return;
    }
    const affected = doc.nodes.filter((node) => node.race === race.id).length;
    const fallback =
        doc.races.find((item) => item.id === FALLBACK_RACE)?.name ?? "未知";
    const note = affected
        ? `\n\n目前有 ${affected} 位成員屬於這個種族，刪除後會改歸「${fallback}」。`
        : "\n\n目前沒有成員屬於這個種族。";
    if (!window.confirm(`確定刪除種族「${race.name}」嗎？${note}`)) return;
    applyDoc(model.deleteRace(doc, race.id));
    showToast(`已刪除種族「${race.name}」`);
}

/* --------------------------------- Boot ---------------------------------- */

function showStateError(message) {
    dom.stateTitle.textContent = "無法載入角色關係圖";
    dom.stateMessage.textContent = message;
    dom.stateMessage.hidden = false;
    dom.stateRetry.hidden = false;
    dom.stateScreen.hidden = false;
    dom.app.hidden = true;
}

function initGraph() {
    graph = new GraphView(dom.svg, {
        onSelect(id) {
            selectNode(id, { toggle: true });
        },
        onNodeMove(id, x, y) {
            const next = {
                ...state.doc,
                nodes: state.doc.nodes.map((node) =>
                    node.id === id ? { ...node, x, y } : node,
                ),
            };
            applyDoc(next, { transient: true });
        },
        onEdgeChange(id, patch) {
            const next = {
                ...state.doc,
                edges: state.doc.edges.map((edge) =>
                    edge.id === id ? { ...edge, ...patch } : edge,
                ),
            };
            applyDoc(next, { transient: true });
        },
        onPanelChange(id, patch) {
            const next = {
                ...state.doc,
                panels: state.doc.panels.map((panel) =>
                    panel.id === id ? { ...panel, ...patch } : panel,
                ),
            };
            applyDoc(next, { transient: true });
        },
        onPanelEdit(panel) {
            openPanelEditor(panel, false);
        },
        onZoomChange(percent) {
            dom.zoomValue.textContent = `${percent}%`;
        },
    });
}

async function boot() {
    dom.stateTitle.textContent = "正在載入角色關係圖…";
    dom.stateMessage.hidden = true;
    dom.stateRetry.hidden = true;
    dom.stateScreen.hidden = false;
    dom.app.hidden = true;
    try {
        let response;
        try {
            response = await fetch("./modification.json", {
                cache: "no-store",
            });
        } catch {
            throw new Error(
                "無法讀取 modification.json。請透過 HTTP 伺服器開啟這個資料夾，不要直接雙擊 index.html。",
            );
        }
        if (!response.ok) {
            throw new Error(
                `無法讀取 modification.json（HTTP ${response.status}）。`,
            );
        }
        let parsed;
        try {
            parsed = JSON.parse(await response.text());
        } catch {
            throw new Error("modification.json 不是有效的 JSON。");
        }
        const problem = model.validateDocument(parsed);
        if (problem) throw new Error(`modification.json 格式不符：${problem}`);

        const savedSession = readEditSession();
        const publishedSnapshot = snapshotOf(parsed);
        if (savedSession) {
            state.doc = savedSession.doc;
            state.baselineSnapshot =
                savedSession.baselineSnapshot ?? publishedSnapshot;
            state.dirty = snapshotOf(state.doc) !== state.baselineSnapshot;
            state.editMode = true;
            state.editSessionActive = true;
        } else {
            state.doc = parsed;
            state.baselineSnapshot = publishedSnapshot;
            state.dirty = false;
            state.editMode = false;
            state.editSessionActive = false;
        }
        state.selectedId = null;
        state.search = "";
        state.activeFilter = "all";

        if (!graph) initGraph();
        applyTheme();
        dom.stateScreen.hidden = true;
        dom.app.hidden = false;
        renderLegend();
        syncFilterButtons();
        dom.search.value = "";
        graph.update(graphState(), { fit: true });
        updateEditUi();
        renderProfileCard();
        if (savedSession) {
            flushEditSessionSave();
            showToast(
                state.dirty
                    ? "已還原上次未結束的編輯進度"
                    : "已還原上次的編輯模式",
            );
        }
    } catch (error) {
        showStateError(error instanceof Error ? error.message : "無法載入資料");
    }
}

/* ------------------------------ Static events ----------------------------- */

/* ---- Add / list menu ---- */

function setAddMenuOpen(open) {
    dom.addMenu.hidden = !open;
    dom.addMenuToggle.setAttribute("aria-expanded", String(open));
}

dom.addMenuToggle.addEventListener("click", (event) => {
    event.stopPropagation();
    setAddMenuOpen(dom.addMenu.hidden);
});

dom.addMenu.addEventListener("click", (event) => {
    const item = event.target.closest("[data-manager]");
    if (!item) return;
    setAddMenuOpen(false);
    openManager(item.dataset.manager);
});

document.addEventListener("pointerdown", (event) => {
    if (!dom.addMenu.hidden && !dom.addMenuWrap.contains(event.target)) {
        setAddMenuOpen(false);
    }
});

/* ---- Info dialog ---- */

dom.infoToggle.addEventListener("click", () => {
    dom.infoDialog.showModal();
});

dom.infoDialog.addEventListener("click", (event) => {
    if (event.target.closest("[data-info-close]")) {
        dom.infoDialog.close();
    }
});
dom.infoDialog.addEventListener("cancel", (event) => {
    event.preventDefault();
});

/* ---- Relation filters & search ---- */

document.querySelectorAll("[data-filter]").forEach((button) => {
    button.addEventListener("click", () => {
        state.activeFilter = button.dataset.filter;
        syncFilterButtons();
        refreshGraphOnly();
    });
});

dom.search.addEventListener("input", () => {
    state.search = dom.search.value;
    refreshGraphOnly();
});

/* ---- Zoom, theme & edit controls ---- */

$("zoom-in").addEventListener("click", () => graph?.zoomIn());
$("zoom-out").addEventListener("click", () => graph?.zoomOut());
$("reset-view").addEventListener("click", () => {
    graph?.resetView();
    showToast("已重設視野");
});

dom.themeToggle.addEventListener("click", () => {
    state.theme = state.theme === "dark" ? "light" : "dark";
    try {
        localStorage.setItem(THEME_STORAGE_KEY, state.theme);
    } catch {
        // A blocked localStorage should not break the page.
    }
    applyTheme();
    if (state.doc) refreshGraphOnly();
});

dom.editToggle.addEventListener("click", toggleEditMode);
dom.exportJson.addEventListener("click", exportJson);
dom.stateRetry.addEventListener("click", () => {
    void boot();
});

/* ---- Keyboard shortcuts ---- */

window.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    if (!dom.addMenu.hidden) {
        setAddMenuOpen(false);
        return;
    }
    if (!state.selectedId) return;
    if (document.querySelector("dialog[open]")) return;
    selectNode(null);
});

/* ---- Draft persistence & page lifecycle ---- */

// While the page stays open, the edit session lives in localStorage. Switching
// tabs flushes the latest draft; actually leaving the page clears it, so an
// unexported session is discarded after the warning below (if there was one).
document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden" && state.editSessionActive) {
        flushEditSessionSave();
    }
});
window.addEventListener("pagehide", () => {
    if (state.editSessionActive) clearEditSession();
});
window.addEventListener("pageshow", (event) => {
    // Returning via the back/forward cache keeps the in-memory edits; resume the
    // local session so they are persisted again.
    if (event.persisted && state.doc && (state.editMode || state.dirty)) {
        state.editSessionActive = true;
        flushEditSessionSave();
        updateEditUi();
    }
});
window.addEventListener("beforeunload", (event) => {
    if (!state.dirty) return;
    // The browser shows its standard "leave site?" prompt. If the user leaves,
    // pagehide discards the local draft; if they stay, it remains untouched.
    event.preventDefault();
    event.returnValue = "";
});

/* ---- Start app ---- */

applyTheme();
void boot();
