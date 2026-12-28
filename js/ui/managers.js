/**
 * Manager dialogs: member / faction / race / panel list views and the
 * add / edit / delete actions triggered from them.
 */
import {
    deleteFactionWithConfirm,
    deleteNodeWithConfirm,
    deletePanelWithConfirm,
    deleteRaceWithConfirm,
    deleteYearWithConfirm,
    openAddNode,
    openAddPanel,
} from "./actions.js";
import {
    DEFAULT_FACTION_COLORS,
    DEFAULT_RACE_COLORS,
} from "../core/constants.js";
import { dom } from "../core/dom.js";
import {
    openFactionEditor,
    openNodeEditor,
    openPanelEditor,
    openRaceEditor,
    openYearEditor,
} from "./editors.js";
import { esc } from "../core/html.js";
import { icon } from "../core/icons.js";
import * as model from "../data/model.js";
import { isMobileViewport, state } from "../core/state.js";

/** @typedef {import("../core/types.js").CharacterNode} CharacterNode */
/** @typedef {import("../core/types.js").KingdomDocument} KingdomDocument */
/** @typedef {import("../core/types.js").ManagerKind} ManagerKind */

/**
 * Tabs of the edit panel, in display order.
 * @type {readonly ManagerKind[]}
 */
const MANAGER_TABS = ["members", "factions", "races", "panels", "years"];

/** @type {Record<ManagerKind, string>} */
const MANAGER_LABELS = {
    members: "成員",
    factions: "陣營",
    races: "種族",
    panels: "方框",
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
    if (kind === "years") return (doc.years ?? []).length;
    return doc.panels.length;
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
     * @param {string} fill
     * @param {string} stroke
     */
    const swatch = (fill, stroke) =>
        `<span aria-hidden="true" style="display:inline-block;width:14px;height:14px;border-radius:4px;background:${esc(fill)};border:1.5px solid ${esc(stroke)};margin-right:8px;vertical-align:-2px"></span>`;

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
                    return `<div class="manager-row">
        <div class="manager-row__main">
          <div class="manager-row__title">${esc(node.name)} <span class="manager-row__id">${esc(node.id)}</span></div>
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
                .map(
                    (faction) => `<div class="manager-row">
        <div class="manager-row__main">
          <div class="manager-row__title">${swatch(faction.colors.fill, faction.colors.stroke)}${esc(faction.name)} <span class="manager-row__id">${esc(faction.id)}</span></div>
          <div class="manager-row__meta">${viewNodes.filter((node) => node.faction === faction.id).length} 位成員</div>
        </div>
        ${actions(faction.id, faction.name, { deletable: faction.id !== doc.fallbacks.faction })}
      </div>`,
                )
                .join(""),
        };
    }
    if (kind === "races") {
        return {
            addLabel: "新增種族",
            empty: "目前沒有種族。",
            rows: doc.races
                .map((race) => {
                    return `<div class="manager-row">
          <div class="manager-row__main">
            <div class="manager-row__title">${swatch(race.colors.fill, race.colors.stroke)}${esc(race.name)} <span class="manager-row__id">${esc(race.id)}</span></div>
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
                    return `<div class="manager-row">
          <div class="manager-row__main">
            <div class="manager-row__title">${esc(label)} <span class="manager-row__id">${esc(year.id)}</span></div>
            <div class="manager-row__meta">${nodeCount} 位人物 · ${edgeCount} 條連線</div>
          </div>
          ${actions(year.id, label, { deletable: years.length > 1 })}
        </div>`;
                })
                .join(""),
        };
    }
    return {
        addLabel: "新增方框",
        empty: "目前沒有方框。",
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

/**
 * @param {string | undefined} action
 * @param {string | undefined} id
 */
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
        if (kind === "years") {
            const years = doc.years ?? [];
            const lastYear = years[years.length - 1];
            openYearEditor(
                {
                    id: model.uniqueId(
                        "year-",
                        years.map((item) => item.id),
                    ),
                    era: years[0]?.era ?? "聖曆",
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
        } else if (kind === "panels") {
            const panel = doc.panels.find((item) => item.id === id);
            if (panel) openPanelEditor(panel, false);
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
        } else if (kind === "panels") {
            const panel = doc.panels.find((item) => item.id === id);
            if (panel) deletePanelWithConfirm(panel);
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
