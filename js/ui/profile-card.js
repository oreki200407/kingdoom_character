/**
 * Profile card: renders the selected character, dispatches card actions
 * (edit/add/delete/open), and supports dragging via the three-dot handle.
 */
import { deleteEdgeWithConfirm } from "./actions.js";
import { openImagePreview } from "./dialogs.js";
import { dom } from "../core/dom.js";
import { openEdgeEditor, openNewEdge, openNodeEditor } from "./editors.js";
import { esc } from "../core/html.js";
import { icon } from "../core/icons.js";
import { hasImageFailed, imageSrc, markImageFailed } from "../core/images.js";
import * as model from "../data/model.js";
import { state, viewYearId } from "../core/state.js";
import { selectNode, setCardYear } from "../data/store.js";

/** @typedef {import("../core/types.js").CharacterNode} CharacterNode */
/** @typedef {import("../core/types.js").CharacterStatus} CharacterStatus */
/** @typedef {import("../core/types.js").KingdomDocument} KingdomDocument */
/** @typedef {import("../core/types.js").ProfileResolution} ProfileResolution */

/** Nodes whose relation list the user has expanded; collapsed by default. */
/** @type {Set<string>} */
const expandedRelations = new Set();

/** @type {Record<Exclude<CharacterStatus, "present" | "dead">, string>} */
const STATUS_LABELS = {
    unborn: "尚未出生",
    hidden: "此年未登場",
};

/**
 * @param {Exclude<CharacterStatus, "present" | "dead">} status
 * @param {string} yearLabel
 * @returns {string}
 */
function statusMessage(status, yearLabel) {
    if (status === "unborn") return `這位人物在${yearLabel}尚未出生。`;
    return `這位人物已設定為在${yearLabel}未登場。`;
}

/**
 * Global year of the current view (graph or map), shared with the canvas year
 * selector.
 * @param {KingdomDocument} rawDoc
 * @returns {string | null}
 */
function cardYearIdFor(rawDoc) {
    const years = rawDoc.years ?? [];
    const current = viewYearId();
    if (current && years.some((year) => year.id === current)) {
        return current;
    }
    return years[0]?.id ?? null;
}

/**
 * Selected card custom-year key for a character on the graph, or null when
 * following the graph's global year.
 * @param {KingdomDocument} rawDoc
 * @param {CharacterNode} rawNode
 * @returns {string | null}
 */
function customYearKeyFor(rawDoc, rawNode) {
    if (state.activeView !== "graph") return null;
    const key = state.cardYearByNode[rawNode.id];
    if (!key) return null;
    return model
        .customYearsOf(rawDoc, rawNode)
        .some((year) => model.yearKeyOf(year) === key)
        ? key
        : null;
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
        customYearKeyFor(rawDoc, rawNode),
    );
}

/**
 * @param {string} nodeId
 * @param {string | null} yearKey
 */
function selectCardYear(nodeId, yearKey) {
    const doc = state.doc;
    if (!doc) return;
    const node = doc.nodes.find((item) => item.id === nodeId);
    if (!node) return;
    if (yearKey && !model.customYearsOf(doc, node).some((y) => model.yearKeyOf(y) === yearKey)) {
        return;
    }
    if ((customYearKeyFor(doc, node) ?? null) !== (yearKey || null)) {
        setCardYear(nodeId, yearKey || null);
    }
    setYearMenuOpen(false);
    const trigger = /** @type {HTMLElement | null} */ (
        dom.profileCard.querySelector(".profile-card__year-trigger")
    );
    trigger?.focus({ preventScroll: true });
}

/**
 * @returns {HTMLElement | null}
 */
function yearMenuOf() {
    const menu = dom.profileCard.querySelector(".profile-card__year-menu");
    return menu instanceof HTMLElement ? menu : null;
}

/**
 * @param {boolean} open
 * @param {{ focusActive?: boolean }} [options]
 */
function setYearMenuOpen(open, options = {}) {
    const menu = yearMenuOf();
    const trigger = dom.profileCard.querySelector(
        ".profile-card__year-trigger",
    );
    if (!menu || !(trigger instanceof HTMLElement)) return;
    menu.hidden = !open;
    trigger.setAttribute("aria-expanded", String(open));
    if (open && options.focusActive) {
        const active = menu.querySelector(".profile-card__year-option.active");
        if (active instanceof HTMLElement) {
            active.focus({ preventScroll: true });
        }
    }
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
                img.closest(".profile-card__photo-btn")?.remove();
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
    const isMap = state.activeView === "map";
    const doc = model.viewDocument(rawDoc, cardYearId);
    const profile = cardProfileFor(rawDoc, rawNode, cardYearId);
    const selectedYearKey = customYearKeyFor(rawDoc, rawNode);
    const resolved = profile.node;
    const status = profile.status;
    const isDead = status === "dead";
    const showsCharacter = status === "present" || isDead;
    const displayedYear = profile.customYear ?? cardYear;
    const fullYearLabel = model.yearLabelFull(displayedYear);
    const lastRecord =
        isDead && rawNode.deathYear !== undefined
            ? model.resolveNodeAtYear(
                  rawNode,
                  { era: "", year: rawNode.deathYear },
                  { era: "", year: rawNode.deathYear },
              )
            : null;
    const shown = lastRecord?.node ?? resolved;
    const shownAge = lastRecord?.age ?? profile.age;
    const race = rawDoc.races.find((item) => item.id === rawNode.race);
    const faction = showsCharacter
        ? rawDoc.factions.find((item) => item.id === shown.faction)
        : undefined;
    const intro =
        status === "unborn" || status === "hidden"
            ? statusMessage(status, fullYearLabel)
            : shown.note;
    const relations = showsCharacter
        ? model.relatedEdges(doc, rawNode.id)
        : [];
    /** @type {Record<string, CharacterNode | undefined>} */
    const nodeById = Object.fromEntries(
        doc.nodes.map((item) => [item.id, item]),
    );

    const photo =
        showsCharacter &&
        shown.image &&
        !hasImageFailed(shown.image)
            ? `<button class="profile-card__photo-btn" type="button" data-profile-action="open-preview" aria-label="檢視${esc(rawNode.name)}的圖片" title="檢視圖片"><img class="profile-card__photo${isDead ? " profile-card__photo--dead" : ""}" data-image-url="${esc(shown.image)}" src="${esc(imageSrc(shown.image))}" alt="${esc(rawNode.name)}"><span class="profile-card__photo-icon" aria-hidden="true">${icon("expand_content")}</span></button>`
            : "";
    const age = showsCharacter ? shownAge : "";
    const customYears = model.customYearsOf(rawDoc, rawNode);
    const yearOptions = [
        {
            key: "",
            label: "目前",
            title: `跟隨目前年份：${model.yearLabelFull(cardYear)}`,
            active: selectedYearKey === null,
        },
        ...customYears.map((year) => {
            const key = model.yearKeyOf(year);
            return {
                key,
                label: model.yearLabelShort(year),
                title: `自訂年份：${model.yearLabelFull(year)}`,
                active: key === selectedYearKey,
            };
        }),
    ];
    const selectedOption =
        yearOptions.find((option) => option.active) ?? yearOptions[0];
    const yearSelector =
        !isMap && customYears.length
            ? `<div class="profile-card__year-select">
        <button class="profile-card__year-trigger" type="button" aria-haspopup="listbox" aria-expanded="false" aria-controls="profile-card-year-menu" aria-label="角色年份：${esc(selectedOption.title)}" title="${esc(selectedOption.title)}" data-profile-action="toggle-card-year"><span>${esc(selectedOption.label)}</span><span class="profile-card__year-trigger-icon" aria-hidden="true">${icon("arrow_drop_down")}</span></button>
        <div class="profile-card__year-menu" id="profile-card-year-menu" role="listbox" aria-label="角色年份" hidden>
          ${yearOptions
              .map(
                  (option) =>
                      `<button class="profile-card__year-option${option.active ? " active" : ""}" type="button" role="option" aria-selected="${option.active}" title="${esc(option.title)}" aria-label="${esc(option.title)}" data-profile-action="select-card-year" data-year-key="${esc(option.key)}">${esc(option.label)}</button>`,
              )
              .join("")}
        </div>
      </div>`
            : "";
    const raceBadge = race
        ? `<span class="badge profile-card__race" style="background:${esc(race.colors.fill)};border-color:${esc(race.colors.stroke)};color:${esc(race.colors.text)}">${esc(race.name)}</span>`
        : "";
    const factionBadge = faction
        ? `<span class="profile-card__faction"><span class="profile-card__faction-label">隸屬於</span><span class="badge" style="background:${esc(faction.colors.fill)};border-color:${esc(faction.colors.stroke)};color:${esc(faction.colors.text)}">${esc(faction.name)}</span></span>`
        : "";

    const canEdit = state.editMode && !isMap;
    const editActions = canEdit
        ? `<div class="profile-card__edit-row">
         <button class="profile-card__edit-btn" type="button" data-profile-action="edit-node" data-node-id="${esc(rawNode.id)}"><span>${icon("edit")}編輯人物</span></button>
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
                  canEdit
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
        canEdit && showsCharacter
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
      <div class="profile-card__top-row">
        <div class="profile-card__kicker">CHARACTER PROFILE</div>
        ${yearSelector}
      </div>
      <div class="profile-card__body">
        <div class="profile-card__name-row">
          <div class="profile-card__name-group">
            <h2 class="profile-card__name">${esc(rawNode.name)}</h2>
            ${raceBadge}
          </div>
        </div>
        <div class="profile-card__role">${esc(status === "unborn" || status === "hidden" ? STATUS_LABELS[status] : `${isDead ? "已故．" : ""}${shown.role || "未填寫身分"}`)}</div>
        ${
            age || factionBadge
                ? `<div class="profile-card__year-row">
          ${age ? `<span class="profile-card__age">${isDead ? "終年" : "年齡"} ${esc(age)}</span>` : ""}
          ${factionBadge}
        </div>`
                : ""
        }
      </div>
    </div>
    <div class="profile-card__desc">${esc(intro || "目前尚未填寫人物介紹。")}</div>
    ${editActions}
    <section class="profile-card__section">
      ${relationsHead}
      <div class="profile-card__relations" id="profile-relations-list"${relationsExpanded ? "" : " hidden"}>${relationHtml}</div>
    </section>`;
    dom.profileCard.hidden = false;
    wireImageFallback(dom.profileCard);
    const fullBodyUrl = showsCharacter ? shown.fullBodyImage : undefined;
    if (fullBodyUrl && !hasImageFailed(fullBodyUrl)) {
        const probe = new Image();
        probe.addEventListener(
            "error",
            () => markImageFailed(fullBodyUrl),
            { once: true },
        );
        probe.src = imageSrc(fullBodyUrl);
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
    if (action === "toggle-card-year") {
        const menu = yearMenuOf();
        if (menu) setYearMenuOpen(Boolean(menu.hidden));
        return;
    }
    if (action === "select-card-year") {
        if (state.selectedId) {
            selectCardYear(state.selectedId, button.dataset.yearKey || null);
        }
        return;
    }
    if (action === "open-preview") {
        const cardYearId = cardYearIdFor(doc);
        const rawNode = doc.nodes.find(
            (item) => item.id === state.selectedId,
        );
        if (!rawNode || !cardYearId) return;
        const profile = cardProfileFor(doc, rawNode, cardYearId);
        const avatar = profile.node.image ?? "";
        const fullbody =
            profile.status === "present"
                ? profile.node.fullBodyImage ?? ""
                : "";
        if (!avatar && !fullbody) return;
        const showFullbody =
            Boolean(fullbody) && !hasImageFailed(fullbody);
        openImagePreview(
            { avatar, fullbody },
            showFullbody ? "fullbody" : "avatar",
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
    if (!(event.target instanceof Element)) return;
    const menu = yearMenuOf();
    if (!menu) return;
    const trigger = event.target.closest(".profile-card__year-trigger");
    const option = event.target.closest(".profile-card__year-option");
    if (event.key === "Escape" && !menu.hidden) {
        event.preventDefault();
        event.stopPropagation();
        setYearMenuOpen(false);
        const triggerButton = dom.profileCard.querySelector(
            ".profile-card__year-trigger",
        );
        if (triggerButton instanceof HTMLElement) triggerButton.focus();
        return;
    }
    if (trigger instanceof HTMLElement) {
        if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            setYearMenuOpen(true, { focusActive: true });
        }
        return;
    }
    if (!(option instanceof HTMLElement)) return;
    if (
        event.key !== "ArrowDown" &&
        event.key !== "ArrowUp" &&
        event.key !== "Home" &&
        event.key !== "End"
    ) {
        return;
    }
    const options = Array.from(
        menu.querySelectorAll(".profile-card__year-option"),
    ).filter((item) => item instanceof HTMLElement);
    if (!options.length) return;
    const currentIndex = options.indexOf(option);
    let nextIndex = currentIndex < 0 ? 0 : currentIndex;
    if (event.key === "ArrowDown") {
        nextIndex = (nextIndex + 1) % options.length;
    } else if (event.key === "ArrowUp") {
        nextIndex = (nextIndex - 1 + options.length) % options.length;
    } else if (event.key === "Home") {
        nextIndex = 0;
    } else {
        nextIndex = options.length - 1;
    }
    event.preventDefault();
    options[nextIndex].focus({ preventScroll: true });
});

dom.profileCard.addEventListener("focusout", (event) => {
    const menu = yearMenuOf();
    if (!menu || menu.hidden) return;
    const wrap = menu.closest(".profile-card__year-select");
    const next = event.relatedTarget;
    if (next instanceof Node && wrap?.contains(next)) return;
    setYearMenuOpen(false);
});

document.addEventListener("pointerdown", (event) => {
    const menu = yearMenuOf();
    if (!menu || menu.hidden) return;
    const wrap = menu.closest(".profile-card__year-select");
    if (event.target instanceof Node && wrap?.contains(event.target)) return;
    setYearMenuOpen(false);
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
