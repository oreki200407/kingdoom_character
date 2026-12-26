/**
 * Profile card: renders the selected character, dispatches card actions
 * (edit/add/delete/open), and supports dragging via the three-dot handle.
 */
import { removeNodeFromMap } from "./actions.js";
import { openImagePreview } from "./dialogs.js";
import { dom } from "./dom.js";
import { openNodeEditor } from "./editors.js";
import { esc } from "./html.js";
import { icon } from "./icons.js";
import { hasImageFailed, imageSrc, markImageFailed } from "./images.js";
import { openEdgeManager } from "./managers.js";
import * as model from "./model.js";
import { state } from "./state.js";
import { selectNode } from "./store.js";

/** @typedef {import("./types.js").CharacterNode} CharacterNode */

/** Nodes whose relation list the user has expanded; collapsed by default. */
/** @type {Set<string>} */
const expandedRelations = new Set();

/**
 * @param {HTMLElement} container
 */
function wireImageFallback(container) {
    container.querySelectorAll("img").forEach((img) => {
        img.addEventListener(
            "error",
            () => {
                markImageFailed(
                    img.getAttribute("data-image-url") ??
                        img.getAttribute("src") ??
                        "",
                );
                img.style.display = "none";
            },
            { once: true },
        );
    });
}

export function renderProfileCard() {
    const rawDoc = state.doc;
    const rawNode =
        rawDoc && state.selectedId
            ? rawDoc.nodes.find((item) => item.id === state.selectedId)
            : null;
    const doc = rawDoc
        ? model.viewDocument(rawDoc, state.activeYearId)
        : null;
    const node =
        doc && rawNode
            ? doc.nodes.find((item) => item.id === rawNode.id)
            : null;
    if (!rawDoc || !doc || !rawNode || !node) {
        dom.profileCard.hidden = true;
        dom.profileCard.innerHTML = "";
        return;
    }
    const race = doc.races.find((item) => item.id === node.race);
    const faction = doc.factions.find((item) => item.id === node.faction);
    const intro = [node.background, node.note]
        .filter((value) => value && value.trim())
        .join("\n\n");
    const relations = model.relatedEdges(doc, node.id);
    /** @type {Record<string, CharacterNode | undefined>} */
    const nodeById = Object.fromEntries(
        doc.nodes.map((item) => [item.id, item]),
    );

    const photo =
        node.image && !hasImageFailed(node.image)
            ? `<img class="profile-card__photo" data-image-url="${esc(node.image)}" src="${esc(imageSrc(node.image))}" alt="${esc(node.name)}">`
            : "";
    const fullPhoto =
        node.fullBodyImage && !hasImageFailed(node.fullBodyImage)
            ? `<button class="profile-card__image-btn" type="button" data-profile-action="show-fullphoto"><span>查看全身照</span></button>`
            : "";
    const threeViewPhoto =
        node.threeViewImage && !hasImageFailed(node.threeViewImage)
            ? `<button class="profile-card__image-btn" type="button" data-profile-action="show-threeview"><span>查看三視圖</span></button>`
            : "";
    const photoActions =
        fullPhoto || threeViewPhoto
            ? `<div class="profile-card__photo-actions">${fullPhoto}${threeViewPhoto}</div>`
            : "";
    const activeYear = model.activeYearOf(rawDoc, state.activeYearId);
    const age = model
        .yearDataOf(rawNode, state.activeYearId)
        ?.age?.trim();
    const yearBadge = activeYear
        ? `<span class="badge badge--year">${esc(activeYear.name)}${age ? ` · 年齡 ${esc(age)}` : ""}</span>`
        : "";
    const badges = [
        yearBadge,
        race
            ? `<span class="badge" style="background:${esc(race.colors.fill)};border-color:${esc(race.colors.stroke)};color:${esc(race.colors.text)}">${esc(race.name)}</span>`
            : "",
        faction
            ? `<span class="badge" style="background:${esc(faction.colors.fill)};border-color:${esc(faction.colors.stroke)};color:${esc(faction.colors.text)}">${esc(faction.name)}</span>`
            : "",
    ].join("");

    const removeMapButton =
        state.editMode && model.hasMapPosition(node)
            ? `<button class="btn small" type="button" data-profile-action="remove-map" data-node-id="${esc(node.id)}">${icon("delete")}從地圖移除</button>`
            : "";
    const editActions = state.editMode
        ? `<div class="profile-card__name-actions">
         <button class="btn small" type="button" data-profile-action="edit-node" data-node-id="${esc(node.id)}">${icon("edit")}編輯人物</button>
         ${removeMapButton}
       </div>`
        : "";

    const relationsExpanded = expandedRelations.has(node.id);
    const relationRows = relations
        .map((edge) => {
            const outgoing = edge.from === node.id;
            const otherId = outgoing ? edge.to : edge.from;
            const other = nodeById[otherId];
            const arrowIcon = edge.both
                ? "swap_horiz"
                : outgoing
                  ? "arrow_forward"
                  : "arrow_back";
            const color = doc.relationColors[edge.type];
            return `<div class="link-item">
            <div class="link-item__head">
              <span class="link-item__arrow" style="color:${esc(color)}">${icon(arrowIcon)}</span>
              <button class="link-item__name" type="button" data-profile-action="select-node" data-node-id="${esc(otherId)}">${esc(other?.name ?? "未知角色")}</button>
              <span class="link-item__type">${esc(edge.label)}</span>
            </div>
          </div>`;
        })
        .join("");
    const relationHtml = relations.length
        ? `<div class="link-list">${relationRows}</div>`
        : '<div class="profile-card__empty">目前沒有其他連線。</div>';
    const relationsHead = `<div class="profile-card__section-head">
      <button class="profile-card__relations-toggle" type="button" data-profile-action="toggle-relations" aria-expanded="${relationsExpanded}" aria-controls="profile-relations-list">
        <span>關係連線 · ${relations.length}</span>
        <span class="profile-card__relations-chevron" aria-hidden="true">${icon("arrow_drop_down")}</span>
      </button>
      ${
          state.editMode
              ? `<button class="btn small profile-card__edges-btn" type="button" data-profile-action="manage-edges" data-node-id="${esc(node.id)}">${icon("edit")}編輯連線</button>`
              : ""
      }
    </div>`;

    dom.profileCard.setAttribute("aria-label", `${node.name} 的角色資訊`);
    dom.profileCard.innerHTML = `
    <div class="profile-card__drag-handle" data-profile-drag-handle title="拖曳移動卡片" aria-hidden="true"><span></span><span></span><span></span></div>
    <button class="profile-card__close" type="button" data-profile-action="close" aria-label="關閉角色資訊並取消篩選">${icon("close")}</button>
    <div class="profile-card__head">
      ${photo}
      <div class="profile-card__kicker">CHARACTER PROFILE</div>
      <div class="profile-card__name-row">
        <h2 class="profile-card__name">${esc(node.name)}</h2>
        ${editActions}
      </div>
      <div class="profile-card__role">${esc(node.role || "未填寫身分")}</div>
      <div class="profile-card__badges">${badges}</div>
    </div>
    ${photoActions}
    <div class="profile-card__desc">${esc(intro || "目前尚未填寫人物介紹。")}</div>
    <section class="profile-card__section">
      ${relationsHead}
      <div class="profile-card__relations" id="profile-relations-list"${relationsExpanded ? "" : " hidden"}>${relationHtml}</div>
    </section>`;
    dom.profileCard.hidden = false;
    wireImageFallback(dom.profileCard);
    /** @type {[string | undefined, string][]} */
    const imageChecks = [
        [node.fullBodyImage, "show-fullphoto"],
        [node.threeViewImage, "show-threeview"],
    ];
    for (const [url, action] of imageChecks) {
        if (!url || hasImageFailed(url)) continue;
        const probe = new Image();
        probe.addEventListener(
            "error",
            () => {
                markImageFailed(url);
                dom.profileCard
                    .querySelector(`[data-profile-action="${action}"]`)
                    ?.remove();
                const container = dom.profileCard.querySelector(
                    ".profile-card__photo-actions",
                );
                if (container && !container.children.length) container.remove();
            },
            { once: true },
        );
        probe.src = imageSrc(url);
    }
}

dom.profileCard.addEventListener("click", (event) => {
    if (!(event.target instanceof Element)) return;
    const button = /** @type {HTMLElement | null} */ (
        event.target.closest("[data-profile-action]")
    );
    const doc = state.doc;
    if (!button || !doc) return;
    const action = button.dataset.profileAction;
    if (action === "close") {
        selectNode(null);
        return;
    }
    if (action === "select-node") {
        selectNode(button.dataset.nodeId ?? null);
        return;
    }
    if (action === "show-fullphoto" || action === "show-threeview") {
        const view = model.viewDocument(doc, state.activeYearId);
        const node = view.nodes.find((item) => item.id === state.selectedId);
        if (!node) return;
        openImagePreview(
            {
                avatar: node.image ?? "",
                fullbody: node.fullBodyImage ?? "",
                threeview: node.threeViewImage ?? "",
            },
            action === "show-fullphoto" ? "fullbody" : "threeview",
        );
        return;
    }
    if (action === "edit-node") {
        const node = doc.nodes.find(
            (item) => item.id === button.dataset.nodeId,
        );
        if (node) openNodeEditor(node, false);
        return;
    }
    if (action === "remove-map") {
        const node = doc.nodes.find(
            (item) => item.id === button.dataset.nodeId,
        );
        if (node) removeNodeFromMap(node);
        return;
    }
    if (action === "toggle-relations") {
        const id = state.selectedId;
        if (!id) return;
        const expanded = !expandedRelations.has(id);
        if (expanded) expandedRelations.add(id);
        else expandedRelations.delete(id);
        button.setAttribute("aria-expanded", String(expanded));
        const list = dom.profileCard.querySelector("#profile-relations-list");
        if (list instanceof HTMLElement) list.hidden = !expanded;
        return;
    }
    if (action === "manage-edges") {
        const nodeId = button.dataset.nodeId ?? state.selectedId;
        if (nodeId) openEdgeManager(nodeId);
    }
});

/* --------------------------- Profile card drag ---------------------------- */

/** @typedef {{ pointerId: number, offsetX: number, offsetY: number }} ProfileDrag */

/** @type {ProfileDrag | null} */
let profileDrag = null;

/**
 * @param {number} left
 * @param {number} top
 */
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
    if (!(event.target instanceof Element)) return;
    // Only the three-dot handle drags the card, so text stays selectable.
    if (!event.target.closest("[data-profile-drag-handle]")) return;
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

/**
 * @param {PointerEvent} event
 */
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
