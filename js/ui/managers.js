/**
 * Manager dialogs: member / faction / race / year list views and the
 * add / edit / delete / box-visibility actions triggered from them.
 */
import {
    deleteFactionWithConfirm,
    deleteNodeWithConfirm,
    deleteRaceWithConfirm,
    deleteYearWithConfirm,
    openAddNode,
} from "./actions.js";
import {
    DEFAULT_FACTION_COLORS,
    DEFAULT_RACE_COLORS,
} from "../core/constants.js";
import { dom } from "../core/dom.js";
import {
    openFactionEditor,
    openNodeEditor,
    openRaceEditor,
    openYearEditor,
} from "./editors.js";
import { esc } from "../core/html.js";
import { icon } from "../core/icons.js";
import * as model from "../data/model.js";
import { applyDoc } from "../data/store.js";
import { isMobileViewport, state } from "../core/state.js";

/** @typedef {import("../core/types.js").CharacterNode} CharacterNode */
/** @typedef {import("../core/types.js").KingdomDocument} KingdomDocument */
/** @typedef {import("../core/types.js").ManagerKind} ManagerKind */

/**
 * Tabs of the edit panel, in display order.
 * @type {readonly ManagerKind[]}
 */
const MANAGER_TABS = ["members", "factions", "races", "years"];

/** @type {Record<ManagerKind, string>} */
const MANAGER_LABELS = {
    members: "成員",
    factions: "陣營",
    races: "種族",
    years: "圖表年份",
};

/**
 * @param {ManagerKind} kind
 * @param {KingdomDocument} doc
 * @returns {number}
 */
function managerCount(kind, doc) {
    if (kind === "members") return doc.nodes.length;
    if (kind === "factions") return doc.factions.length;
    if (kind === "races") return doc.races.length;
    return (doc.years ?? []).length;
}

/**
 * @param {ManagerKind} kind
 * @param {KingdomDocument} doc
 */
function managerView(kind, doc) {
    const canEdit = state.editMode;
    /**
     * @param {string} id
     * @param {string} label
     * @param {{ deletable?: boolean }} [options]
     */
    const actions = (id, label, { deletable = true } = {}) =>
        canEdit
            ? `<div class="manager-row__actions">
         <button class="btn small" type="button" data-manager-action="edit" data-id="${esc(id)}">編輯</button>
         ${deletable ? `<button class="btn small danger" type="button" data-manager-action="delete" data-id="${esc(id)}" aria-label="刪除${esc(label)}">刪除</button>` : ""}
       </div>`
            : "";
    /**
     * Drag handle placed before the row's name (edit mode only).
     * @param {string} id
     * @param {string} label
     */
    const handle = (id, label) =>
        canEdit
            ? `<button class="manager-row__handle" type="button" data-manager-handle data-id="${esc(id)}" title="拖曳排序" aria-label="拖曳排序：${esc(label)}">${icon("drag_indicator")}</button>`
            : "";
    /**
     * @param {string} fill
     * @param {string} stroke
     */
    const swatch = (fill, stroke) =>
        `<span aria-hidden="true" style="display:inline-block;width:14px;height:14px;border-radius:4px;background:${esc(fill)};border:1.5px solid ${esc(stroke)};margin-right:2px;flex:none"></span>`;

    const viewNodes = model.viewDocument(doc, state.graphYearId).nodes;
    if (kind === "members") {
        /**
         * @param {string} id
         */
        const factionName = (id) =>
            doc.factions.find((item) => item.id === id)?.name ?? id;
        /**
         * @param {string} id
         */
        const raceName = (id) =>
            doc.races.find((item) => item.id === id)?.name ?? id;
        /** @param {CharacterNode} node */
        const statusSuffix = (node) => {
            if (!model.activeYearOf(doc, state.graphYearId)) return "";
            const status = model.characterStatus(doc, node, state.graphYearId);
            if (status === "unborn") return "尚未出生";
            if (status === "dead") return "已故";
            if (status === "hidden") return "此年未登場";
            return "";
        };
        return {
            addLabel: "新增成員",
            empty: "目前沒有成員。",
            rows: doc.nodes
                .map((node) => {
                    const resolved = model.resolveNodeForYear(
                        doc,
                        node,
                        state.graphYearId,
                    );
                    const meta = [
                        resolved.role,
                        factionName(resolved.faction ?? ""),
                        raceName(resolved.race),
                        statusSuffix(node),
                    ]
                        .filter(Boolean)
                        .join(" · ");
                    return `<div class="manager-row" data-manager-item="${esc(node.id)}">
        <div class="manager-row__main">
          <div class="manager-row__title">${handle(node.id, node.name)}<span class="manager-row__name">${esc(node.name)}</span><span class="manager-row__id">${esc(node.id)}</span></div>
          <div class="manager-row__meta">${esc(meta)}</div>
        </div>
        ${actions(node.id, node.name)}
      </div>`;
                })
                .join(""),
        };
    }
    if (kind === "factions") {
        return {
            addLabel: "新增陣營",
            empty: "目前沒有陣營。",
            rows: doc.factions
                .map((faction) => {
                    const box = faction.box;
                    const boxHidden = Boolean(box?.hidden);
                    const eye =
                        canEdit && box
                            ? `<button class="manager-row__eye" type="button" data-manager-action="toggle-box" data-id="${esc(faction.id)}" aria-pressed="${!boxHidden}" title="${boxHidden ? "顯示方框" : "隱藏方框"}" aria-label="${boxHidden ? "顯示" : "隱藏"}${esc(faction.name)}的圖表方框">${icon(boxHidden ? "visibility_off" : "visibility")}</button>`
                            : "";
                    return `<div class="manager-row" data-manager-item="${esc(faction.id)}">
        <div class="manager-row__main">
          <div class="manager-row__title">${handle(faction.id, faction.name)}${swatch(faction.colors.fill, faction.colors.stroke)}<span class="manager-row__name">${esc(faction.name)}</span><span class="manager-row__id">${esc(faction.id)}</span>${eye}</div>
          <div class="manager-row__meta">${viewNodes.filter((node) => node.faction === faction.id).length} 位成員</div>
        </div>
        ${actions(faction.id, faction.name, { deletable: faction.id !== doc.fallbacks.faction })}
      </div>`;
                })
                .join(""),
        };
    }
    if (kind === "races") {
        return {
            addLabel: "新增種族",
            empty: "目前沒有種族。",
            rows: doc.races
                .map((race) => {
                    return `<div class="manager-row" data-manager-item="${esc(race.id)}">
          <div class="manager-row__main">
            <div class="manager-row__title">${handle(race.id, race.name)}${swatch(race.colors.fill, race.colors.stroke)}<span class="manager-row__name">${esc(race.name)}</span><span class="manager-row__id">${esc(race.id)}</span></div>
            <div class="manager-row__meta">${viewNodes.filter((node) => node.race === race.id).length} 位成員</div>
          </div>
          ${actions(race.id, race.name, { deletable: race.id !== doc.fallbacks.race })}
        </div>`;
                })
                .join(""),
        };
    }
    if (kind === "years") {
        const years = doc.years ?? [];
        return {
            addLabel: "新增圖表年份",
            empty: "目前沒有圖表年份。",
            rows: years
                .map((year) => {
                    const nodeCount = doc.nodes.filter(
                        (node) =>
                            node.changes.some(
                                (entry) => entry.globalYearId === year.id,
                            ) ||
                            (node.images ?? []).some(
                                (entry) => entry.globalYearId === year.id,
                            ),
                    ).length;
                    const edgeCount = doc.edges.filter(
                        (edge) =>
                            edge.timeline?.some(
                                (change) => change.from === year.id,
                            ) ||
                            edge.fromYear === year.id ||
                            edge.toYear === year.id,
                    ).length;
                    const label = model.yearLabelFull(year);
                    return `<div class="manager-row" data-manager-item="${esc(year.id)}">
          <div class="manager-row__main">
            <div class="manager-row__title"><span class="manager-row__name">${esc(label)}</span><span class="manager-row__id">${esc(year.id)}</span></div>
            <div class="manager-row__meta">${nodeCount} 位人物 · ${edgeCount} 條連線</div>
          </div>
          ${actions(year.id, label, { deletable: years.length > 1 })}
        </div>`;
                })
                .join(""),
        };
    }
    return {
        addLabel: `新增${MANAGER_LABELS[kind]}`,
        empty: "目前沒有資料。",
        rows: "",
    };
}

export function renderManager() {
    const kind = state.manager ?? "members";
    const doc = state.doc;
    if (!doc) return;
    state.manager = kind;
    const view = managerView(kind, doc);
    dom.editTabs.innerHTML = MANAGER_TABS.map((tabKind) => {
        const active = tabKind === kind;
        return `<button class="edit-tab${active ? " active" : ""}" type="button" role="tab" id="edit-tab-${tabKind}" data-manager="${tabKind}" aria-selected="${active}" aria-controls="edit-panel" tabindex="${active ? "0" : "-1"}">${esc(MANAGER_LABELS[tabKind])}<span class="edit-tab__count">${managerCount(tabKind, doc)}</span></button>`;
    }).join("");
    const previewHint = state.editMode
        ? ""
        : isMobileViewport()
          ? '<p class="dialog__hint">手機版不支援編輯，請到電腦版編輯。</p>'
          : '<p class="dialog__hint">預覽模式僅供檢視；開啟編輯模式後可編輯。</p>';
    dom.editPanel.setAttribute("aria-labelledby", `edit-tab-${kind}`);
    dom.editPanel.innerHTML = `${previewHint}${
        view.rows
            ? `<div class="manager-list">${view.rows}</div>`
            : `<div class="empty-state">${esc(view.empty)}</div>`
    }`;
    dom.editAdd.hidden = !state.editMode;
    dom.editAdd.innerHTML = `${icon("add")}${esc(view.addLabel)}`;
}

/**
 * Opens the edit panel, optionally on a specific manager tab.
 * @param {ManagerKind} [kind]
 */
export function openManager(kind) {
    if (!state.doc) return;
    state.manager = kind ?? state.manager ?? "members";
    renderManager();
    if (!dom.editDialog.open) dom.editDialog.showModal();
}

/**
 * @param {string | undefined} kind
 */
function switchManagerTab(kind) {
    if (!MANAGER_TABS.includes(/** @type {ManagerKind} */ (kind))) return;
    if (state.manager === kind) return;
    state.manager = /** @type {ManagerKind} */ (kind);
    renderManager();
}

/** @type {Partial<Record<ManagerKind, "nodes" | "factions" | "races">>} */
const MOVABLE_LISTS = {
    members: "nodes",
    factions: "factions",
    races: "races",
};

/**
 * Keyboard reorder fallback for the drag handle (ArrowUp / ArrowDown).
 * @param {-1 | 1} delta
 * @param {string} id
 */
function moveManagerEntry(delta, id) {
    const doc = state.doc;
    const kind = state.manager;
    if (!doc || !kind) return;
    const listKey = MOVABLE_LISTS[kind];
    if (!listKey) return;
    const next = model.moveListItem(doc, listKey, id, delta);
    if (next === doc) return;
    const scrollTop = dom.editPanel.scrollTop;
    applyDoc(next);
    dom.editPanel.scrollTop = scrollTop;
    const handle = dom.editPanel.querySelector(
        `[data-manager-handle][data-id="${CSS.escape(id)}"]`,
    );
    if (handle instanceof HTMLElement) handle.focus({ preventScroll: true });
}

/**
 * @typedef {Object} RowDragState
 * @property {number} pointerId
 * @property {HTMLElement} row
 * @property {HTMLElement} list
 * @property {number} startX
 * @property {number} startY
 * @property {boolean} started
 */

/** @type {RowDragState | null} */
let rowDrag = null;

/**
 * Current on-screen vertical offset of a row's active FLIP animation.
 * @param {HTMLElement} element
 * @returns {number}
 */
function currentTranslateY(element) {
    const value = getComputedStyle(element).transform;
    if (!value || value === "none") return 0;
    try {
        return new DOMMatrixReadOnly(value).m42;
    } catch {
        return 0;
    }
}

/**
 * Reinserts `row` before `before` (or at the end) and slides every row whose
 * slot changed from its previous on-screen position so neighbouring rows are
 * pushed aside smoothly.
 * @param {HTMLElement} list
 * @param {HTMLElement} row
 * @param {Element | null} before
 */
function moveRowWithFlip(list, row, before) {
    const rows = [...list.querySelectorAll(".manager-row")].filter(
        (element) => element instanceof HTMLElement,
    );
    /** @type {Map<HTMLElement, number>} */
    const previousTops = new Map();
    for (const element of rows) {
        previousTops.set(
            element,
            element.offsetTop + currentTranslateY(element),
        );
    }
    if (before) list.insertBefore(row, before);
    else list.appendChild(row);
    const reduceMotion = window.matchMedia(
        "(prefers-reduced-motion: reduce)",
    ).matches;
    if (reduceMotion) return;
    for (const element of rows) {
        const delta = (previousTops.get(element) ?? element.offsetTop) - element.offsetTop;
        if (Math.abs(delta) < 0.5) continue;
        for (const animation of element.getAnimations()) animation.cancel();
        element.animate(
            [
                { transform: `translateY(${delta}px)` },
                { transform: "translateY(0)" },
            ],
            { duration: 190, easing: "cubic-bezier(0.2, 0, 0, 1)" },
        );
    }
}

/**
 * @param {PointerEvent} event
 */
function onRowDragMove(event) {
    if (!rowDrag || event.pointerId !== rowDrag.pointerId) return;
    if (!rowDrag.started) {
        const moved = Math.hypot(
            event.clientX - rowDrag.startX,
            event.clientY - rowDrag.startY,
        );
        if (moved < 4) return;
        rowDrag.started = true;
        rowDrag.row.classList.add("is-dragging");
        dom.editDialog.classList.add("is-sorting");
        document.body.classList.add("is-sorting-rows");
    }
    event.preventDefault();
    const { row, list } = rowDrag;
    const panelRect = dom.editPanel.getBoundingClientRect();
    if (event.clientY < panelRect.top + 48) dom.editPanel.scrollTop -= 18;
    else if (event.clientY > panelRect.bottom - 48) {
        dom.editPanel.scrollTop += 18;
    }
    const listTop = list.getBoundingClientRect().top;
    const rows = [...list.querySelectorAll(".manager-row")].filter(
        (element) => element !== row,
    );
    const before = rows.find((element) => {
        if (!(element instanceof HTMLElement)) return false;
        const middle =
            listTop + element.offsetTop + element.offsetHeight / 2;
        return event.clientY < middle;
    });
    if (before) {
        if (row.nextElementSibling !== before) {
            moveRowWithFlip(list, row, before);
        }
    } else if (list.lastElementChild !== row) {
        moveRowWithFlip(list, row, null);
    }
}

/**
 * @param {PointerEvent} event
 */
function onRowDragEnd(event) {
    if (!rowDrag || event.pointerId !== rowDrag.pointerId) return;
    const { row, list, started } = rowDrag;
    rowDrag = null;
    document.removeEventListener("pointermove", onRowDragMove);
    document.removeEventListener("pointerup", onRowDragEnd);
    document.removeEventListener("pointercancel", onRowDragEnd);
    row.classList.remove("is-dragging");
    dom.editDialog.classList.remove("is-sorting");
    document.body.classList.remove("is-sorting-rows");
    const id = row.dataset.managerItem;
    if (!started || !id) return;
    const doc = state.doc;
    const kind = state.manager;
    const listKey = kind ? MOVABLE_LISTS[kind] : undefined;
    if (!doc || !listKey) return;
    /** @type {string[]} */
    const orderedIds = [];
    for (const element of list.querySelectorAll(".manager-row")) {
        const itemId = /** @type {HTMLElement} */ (element).dataset
            .managerItem;
        if (itemId) orderedIds.push(itemId);
    }
    const next = model.reorderList(doc, listKey, orderedIds);
    if (next === doc) return;
    const scrollTop = dom.editPanel.scrollTop;
    applyDoc(next);
    dom.editPanel.scrollTop = scrollTop;
    const handle = dom.editPanel.querySelector(
        `[data-manager-handle][data-id="${CSS.escape(id)}"]`,
    );
    if (handle instanceof HTMLElement) handle.focus({ preventScroll: true });
}

dom.editDialog.addEventListener("pointerdown", (event) => {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    if (!(event.target instanceof Element) || !state.editMode) return;
    const handle = event.target.closest("[data-manager-handle]");
    if (!(handle instanceof HTMLElement)) return;
    const row = handle.closest(".manager-row");
    const list = handle.closest(".manager-list");
    if (!(row instanceof HTMLElement) || !(list instanceof HTMLElement)) return;
    event.preventDefault();
    handle.focus({ preventScroll: true });
    rowDrag = {
        pointerId: event.pointerId,
        row,
        list,
        startX: event.clientX,
        startY: event.clientY,
        started: false,
    };
    document.addEventListener("pointermove", onRowDragMove);
    document.addEventListener("pointerup", onRowDragEnd);
    document.addEventListener("pointercancel", onRowDragEnd);
});

dom.editDialog.addEventListener("keydown", (event) => {
    if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
    if (!(event.target instanceof Element)) return;
    const handle = event.target.closest("[data-manager-handle]");
    if (!(handle instanceof HTMLElement) || !handle.dataset.id) return;
    event.preventDefault();
    moveManagerEntry(event.key === "ArrowUp" ? -1 : 1, handle.dataset.id);
});

/**
 * @param {string | undefined} action
 * @param {string | undefined} id
 */
function handleManagerAction(action, id) {
    const doc = state.doc;
    if (!doc || !state.manager) return;
    const kind = state.manager;
    if (action === "toggle-box") {
        const faction = doc.factions.find((item) => item.id === id);
        if (!faction?.box) return;
        const scrollTop = dom.editPanel.scrollTop;
        applyDoc(
            model.setFactionBoxHidden(doc, faction.id, !faction.box.hidden),
        );
        dom.editPanel.scrollTop = scrollTop;
        const eye = dom.editPanel.querySelector(
            `[data-manager-action="toggle-box"][data-id="${CSS.escape(faction.id)}"]`,
        );
        if (eye instanceof HTMLElement) eye.focus({ preventScroll: true });
        return;
    }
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
        if (kind === "years") {
            const years = doc.years ?? [];
            const lastYear = years[years.length - 1];
            openYearEditor(
                {
                    id: model.uniqueId(
                        "year-",
                        years.map((item) => item.id),
                    ),
                    year: (lastYear?.year ?? 1826) + 1,
                },
                true,
            );
        }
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
        } else if (kind === "years") {
            const year = (doc.years ?? []).find((item) => item.id === id);
            if (year) openYearEditor(year, false);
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
        } else if (kind === "years") {
            const year = (doc.years ?? []).find((item) => item.id === id);
            if (year) deleteYearWithConfirm(year);
        }
    }
}

dom.editDialog.addEventListener("click", (event) => {
    if (!(event.target instanceof Element)) return;
    const tab = event.target.closest("[data-manager]");
    if (tab instanceof HTMLElement && tab.dataset.manager) {
        switchManagerTab(tab.dataset.manager);
        const active = dom.editTabs.querySelector(".edit-tab.active");
        if (active instanceof HTMLElement) active.focus();
        return;
    }
    const button = /** @type {HTMLElement | null} */ (
        event.target.closest("[data-manager-action]")
    );
    if (!button || !state.manager) return;
    handleManagerAction(button.dataset.managerAction, button.dataset.id);
});

dom.editTabs.addEventListener("keydown", (event) => {
    if (
        event.key !== "ArrowLeft" &&
        event.key !== "ArrowRight" &&
        event.key !== "Home" &&
        event.key !== "End"
    ) {
        return;
    }
    const tabs = [...dom.editTabs.querySelectorAll("[data-manager]")];
    const current =
        event.target instanceof Element
            ? event.target.closest("[data-manager]")
            : null;
    const index = current ? tabs.indexOf(current) : -1;
    if (index < 0) return;
    let nextIndex = index;
    if (event.key === "ArrowRight") {
        nextIndex = (index + 1) % tabs.length;
    } else if (event.key === "ArrowLeft") {
        nextIndex = (index - 1 + tabs.length) % tabs.length;
    } else if (event.key === "Home") {
        nextIndex = 0;
    } else {
        nextIndex = tabs.length - 1;
    }
    event.preventDefault();
    const next = /** @type {HTMLElement} */ (tabs[nextIndex]);
    switchManagerTab(next.dataset.manager);
    const active = dom.editTabs.querySelector(".edit-tab.active");
    if (active instanceof HTMLElement) active.focus();
});
