/**
 * Profile card: renders the selected character, dispatches card actions
 * (edit/add/delete/open), and supports dragging via the three-dot handle.
 */
import { deleteEdgeWithConfirm, removeNodeFromMap } from "./actions.js";
import { openImagePreview } from "./dialogs.js";
import { dom } from "../core/dom.js";
import { openEdgeEditor, openNewEdge, openNodeEditor } from "./editors.js";
import { esc } from "../core/html.js";
import { icon } from "../core/icons.js";
import { hasImageFailed, imageSrc, markImageFailed } from "../core/images.js";
import * as model from "../data/model.js";
import { state } from "../core/state.js";
import { selectNode, setPersonalYear } from "../data/store.js";

/** @typedef {import("../core/types.js").CharacterNode} CharacterNode */
/** @typedef {import("../core/types.js").CharacterStatus} CharacterStatus */
/** @typedef {import("../core/types.js").KingdomDocument} KingdomDocument */
/** @typedef {import("../core/types.js").ProfileResolution} ProfileResolution */

/** Nodes whose relation list the user has expanded; collapsed by default. */
/** @type {Set<string>} */
const expandedRelations = new Set();

/** @type {Record<CharacterStatus, string>} */
const STATUS_LABELS = {
    present: "",
    unborn: "尚未出生",
    dead: "已故",
    hidden: "此年未登場",
};

/**
 * @param {CharacterStatus} status
 * @param {string} yearLabel
 * @returns {string}
 */
function statusMessage(status, yearLabel) {
    if (status === "unborn") return `這位人物在${yearLabel}尚未出生。`;
    if (status === "dead") {
        return `這位人物在${yearLabel}已故，仍會留在關係圖，但不會出現在世界地圖。`;
    }
    if (status === "hidden") {
        return `這位人物已設定為在${yearLabel}未登場。`;
    }
    return "";
}

/**
 * Year displayed by the profile card when following the global timeline,
 * shared with the canvas year selector.
 * @param {KingdomDocument} rawDoc
 * @returns {string | null}
 */
function cardYearIdFor(rawDoc) {
    const years = rawDoc.years ?? [];
    if (
        state.activeYearId &&
        years.some((year) => year.id === state.activeYearId)
    ) {
        return state.activeYearId;
    }
    return years[0]?.id ?? null;
}

/**
 * Selected personal year id for a character, or null when following the
 * global year.
 * @param {CharacterNode} node
 * @returns {string | null}
 */
function personalYearIdFor(node) {
    const yearId = state.personalYearByNode[node.id];
    if (!yearId) return null;
    return model.personalYearOf(node, yearId) ? yearId : null;
}

/**
 * @param {KingdomDocument} rawDoc
 * @param {CharacterNode} rawNode
 * @param {string} globalYearId
 * @returns {ProfileResolution}
 */
function cardProfileFor(rawDoc, rawNode, globalYearId) {
    return model.resolveProfileNode(
        rawDoc,
        rawNode,
        globalYearId,
        personalYearIdFor(rawNode),
    );
}

/**
 * @param {string} nodeId
 * @param {string | null} personalYearId
 */
function selectPersonalYear(nodeId, personalYearId) {
    const doc = state.doc;
    if (!doc) return;
    const node = doc.nodes.find((item) => item.id === nodeId);
    if (!node) return;
    if (personalYearId && !model.personalYearOf(node, personalYearId)) return;
    if ((personalYearIdFor(node) ?? null) === (personalYearId || null)) return;
    setPersonalYear(nodeId, personalYearId || null);
    const activeTab = /** @type {HTMLElement | null} */ (
        dom.profileCard.querySelector(".profile-card__year-tab.active")
    );
    activeTab?.focus({ preventScroll: true });
}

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
    const cardYearId = rawDoc ? cardYearIdFor(rawDoc) : null;
    const cardYear =
        rawDoc && cardYearId
            ? model.activeYearOf(rawDoc, cardYearId)
            : null;
    if (!rawDoc || !rawNode || !cardYearId || !cardYear) {
        dom.profileCard.hidden = true;
        dom.profileCard.innerHTML = "";
        return;
    }
    const doc = model.viewDocument(rawDoc, cardYearId);
    const profile = cardProfileFor(rawDoc, rawNode, cardYearId);
    const selectedPersonalYearId = personalYearIdFor(rawNode);
    const resolved = profile.node;
    const status = profile.status;
    const isPresent = status === "present";
    const isDead = status === "dead";
    const showsCharacter = isPresent || isDead;
    const displayedYear = profile.personalYear ?? cardYear;
    const fullYearLabel = model.yearLabelFull(displayedYear);
    const race = rawDoc.races.find((item) => item.id === rawNode.race);
    const faction = showsCharacter
        ? rawDoc.factions.find((item) => item.id === resolved.faction)
        : undefined;
    const intro = isPresent
        ? resolved.note
        : statusMessage(status, fullYearLabel);
    const relations = showsCharacter
        ? model.relatedEdges(doc, rawNode.id)
        : [];
    /** @type {Record<string, CharacterNode | undefined>} */
    const nodeById = Object.fromEntries(
        doc.nodes.map((item) => [item.id, item]),
    );

    const photo =
        showsCharacter &&
        resolved.image &&
        !hasImageFailed(resolved.image)
            ? `<img class="profile-card__photo${isDead ? " profile-card__photo--dead" : ""}" data-image-url="${esc(resolved.image)}" src="${esc(imageSrc(resolved.image))}" alt="${esc(rawNode.name)}">`
            : "";
    const fullPhoto =
        isPresent &&
        resolved.fullBodyImage &&
        !hasImageFailed(resolved.fullBodyImage)
            ? `<button class="profile-card__image-btn" type="button" data-profile-action="show-fullphoto"><span>查看全身照</span></button>`
            : "";
    const photoActions = fullPhoto
        ? `<div class="profile-card__photo-actions">${fullPhoto}</div>`
        : "";
    const age = isPresent ? profile.age : "";
    const globalTabTitle = `跟隨全局年份：${model.yearLabelFull(cardYear)}`;
    const globalTabActive = selectedPersonalYearId === null;
    const yearTabs = [
        `<button class="profile-card__year-tab profile-card__year-tab--global${globalTabActive ? " active" : ""}" type="button" role="tab" aria-selected="${globalTabActive}" tabindex="${globalTabActive ? "0" : "-1"}" title="${esc(globalTabTitle)}" aria-label="${esc(globalTabTitle)}" data-profile-action="select-personal-year" data-personal-year-id="">全局</button>`,
        ...(rawNode.personalYears ?? []).map((entry) => {
            const active = entry.id === selectedPersonalYearId;
            const fullLabel = `個人年份：${model.yearLabelFull(entry)}`;
            return `<button class="profile-card__year-tab${active ? " active" : ""}" type="button" role="tab" aria-selected="${active}" tabindex="${active ? "0" : "-1"}" title="${esc(fullLabel)}" aria-label="${esc(fullLabel)}" data-profile-action="select-personal-year" data-personal-year-id="${esc(entry.id)}">${esc(model.yearLabelShort(entry))}</button>`;
        }),
    ].join("");
    const raceBadge = race
        ? `<span class="badge profile-card__race" style="background:${esc(race.colors.fill)};border-color:${esc(race.colors.stroke)};color:${esc(race.colors.text)}">${esc(race.name)}</span>`
        : "";
    const factionBadge = faction
        ? `<span class="badge" style="background:${esc(faction.colors.fill)};border-color:${esc(faction.colors.stroke)};color:${esc(faction.colors.text)}">${esc(faction.name)}</span>`
        : "";

    const editActions = state.editMode
        ? state.activeView === "map"
            ? model.hasMapPosition(rawNode)
                ? `<div class="profile-card__name-actions">
         <button class="btn small" type="button" data-profile-action="remove-map" data-node-id="${esc(rawNode.id)}">${icon("delete")}從地圖移除</button>
       </div>`
                : ""
            : `<div class="profile-card__name-actions">
         <button class="btn small" type="button" data-profile-action="edit-node" data-node-id="${esc(rawNode.id)}">${icon("edit")}編輯人物</button>
       </div>`
        : "";

    const relationsExpanded = expandedRelations.has(rawNode.id);
    const relationRows = relations
        .map((edge) => {
            const outgoing = edge.from === rawNode.id;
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
              <span class="link-item__type" title="${esc(edge.label)}">${esc(edge.label)}</span>
              ${
                  state.editMode
                      ? `<div class="link-item__actions">
              <button class="btn small" type="button" data-profile-action="edit-edge" data-edge-id="${esc(edge.id)}" aria-label="編輯與${esc(other?.name ?? "未知角色")}的連線" title="編輯連線">${icon("edit")}</button>
              <button class="btn small danger" type="button" data-profile-action="delete-edge" data-edge-id="${esc(edge.id)}" aria-label="刪除與${esc(other?.name ?? "未知角色")}的連線" title="刪除連線">${icon("delete")}</button>
            </div>`
                      : ""
              }
            </div>
          </div>`;
        })
        .join("");
    const relationHtml = relations.length
        ? `<div class="link-list">${relationRows}</div>`
        : `<div class="profile-card__empty">${showsCharacter ? "目前沒有其他連線。" : "此年份沒有可顯示的關係連線。"}</div>`;
    const canAddEdge = doc.nodes.length >= 2;
    const addEdgeButton =
        state.editMode && showsCharacter
            ? `<button class="btn small profile-card__edges-btn" type="button" data-profile-action="add-edge" data-node-id="${esc(rawNode.id)}"${canAddEdge ? "" : " disabled"} title="新增連線自${esc(model.yearLabelFull(cardYear))}起生效">${icon("add")}新增連線</button>`
            : "";
    const relationsHead = `<div class="profile-card__section-head">
      <button class="profile-card__relations-toggle" type="button" data-profile-action="toggle-relations" aria-expanded="${relationsExpanded}" aria-controls="profile-relations-list">
        <span>關係連線 · ${relations.length}</span>
        <span class="profile-card__relations-chevron" aria-hidden="true">${icon("arrow_drop_down")}</span>
      </button>
      ${addEdgeButton}
    </div>`;

    dom.profileCard.setAttribute("aria-label", `${rawNode.name} 的角色資訊`);
    dom.profileCard.innerHTML = `
    <div class="profile-card__drag-handle" data-profile-drag-handle title="拖曳移動卡片" aria-hidden="true"><span></span><span></span><span></span></div>
    <button class="profile-card__close" type="button" data-profile-action="close" aria-label="關閉角色資訊並取消篩選">${icon("close")}</button>
    <div class="profile-card__head">
      ${photo}
      <div class="profile-card__kicker">CHARACTER PROFILE</div>
      <div class="profile-card__name-row">
        <div class="profile-card__name-group">
          <h2 class="profile-card__name">${esc(rawNode.name)}</h2>
          ${raceBadge}
          ${editActions}
        </div>
      </div>
      <div class="profile-card__role">${esc(isPresent ? resolved.role || "未填寫身分" : STATUS_LABELS[status])}</div>
      <div class="profile-card__year-row">
        <div class="profile-card__year-tabs" role="tablist" aria-label="角色個人年份">${yearTabs}</div>
        ${age ? `<span class="profile-card__age">年齡 ${esc(age)}</span>` : ""}
        ${factionBadge}
      </div>
    </div>
    ${photoActions}
    <div class="profile-card__desc">${esc(intro || "目前尚未填寫人物介紹。")}</div>
    <section class="profile-card__section">
      ${relationsHead}
      <div class="profile-card__relations" id="profile-relations-list"${relationsExpanded ? "" : " hidden"}>${relationHtml}</div>
    </section>`;
    dom.profileCard.hidden = false;
    wireImageFallback(dom.profileCard);
    const imageChecks = [
        [isPresent ? resolved.fullBodyImage : undefined, "show-fullphoto"],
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
    if (action === "select-personal-year") {
        if (state.selectedId) {
            selectPersonalYear(
                state.selectedId,
                button.dataset.personalYearId || null,
            );
        }
        return;
    }
    if (action === "show-fullphoto") {
        const cardYearId = cardYearIdFor(doc);
        const rawNode = doc.nodes.find(
            (item) => item.id === state.selectedId,
        );
        if (!rawNode || !cardYearId) return;
        const profile = cardProfileFor(doc, rawNode, cardYearId);
        if (profile.status !== "present") return;
        openImagePreview(
            {
                avatar: profile.node.image ?? "",
                fullbody: profile.node.fullBodyImage ?? "",
            },
            "fullbody",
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
    if (action === "add-edge") {
        const nodeId = button.dataset.nodeId ?? state.selectedId;
        if (nodeId) openNewEdge(nodeId);
        return;
    }
    if (action === "edit-edge" || action === "delete-edge") {
        const edge = doc.edges.find(
            (item) => item.id === button.dataset.edgeId,
        );
        if (!edge) return;
        if (action === "edit-edge") openEdgeEditor(edge, false);
        else deleteEdgeWithConfirm(edge);
    }
});

dom.profileCard.addEventListener("keydown", (event) => {
    if (
        event.key !== "ArrowLeft" &&
        event.key !== "ArrowRight" &&
        event.key !== "Home" &&
        event.key !== "End"
    ) {
        return;
    }
    if (!(event.target instanceof Element)) return;
    const tab = event.target.closest(".profile-card__year-tab");
    if (!(tab instanceof HTMLElement)) return;
    const tabs = Array.from(
        dom.profileCard.querySelectorAll(".profile-card__year-tab"),
    );
    if (!tabs.length) return;
    const currentIndex = tabs.indexOf(tab);
    let nextIndex = currentIndex < 0 ? 0 : currentIndex;
    if (event.key === "ArrowRight") {
        nextIndex = (nextIndex + 1) % tabs.length;
    } else if (event.key === "ArrowLeft") {
        nextIndex = (nextIndex - 1 + tabs.length) % tabs.length;
    } else if (event.key === "Home") {
        nextIndex = 0;
    } else {
        nextIndex = tabs.length - 1;
    }
    event.preventDefault();
    const next = /** @type {HTMLElement} */ (tabs[nextIndex]);
    const personalYearId = next.dataset.personalYearId ?? "";
    const doc = state.doc;
    const nodeId = state.selectedId;
    if (!doc || !nodeId) return;
    const node = doc.nodes.find((item) => item.id === nodeId);
    if (!node) return;
    if ((personalYearIdFor(node) ?? "") === personalYearId) {
        next.focus();
        return;
    }
    selectPersonalYear(nodeId, personalYearId || null);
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
