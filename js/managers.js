/**
 * Manager dialogs: member / faction / race / panel list views and the
 * add / edit / delete actions triggered from them.
 */
import {
    deleteEdgeWithConfirm,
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
    FALLBACK_FACTION,
} from "./constants.js";
import { dom } from "./dom.js";
import {
    openEdgeEditor,
    openFactionEditor,
    openNewEdge,
    openNodeEditor,
    openPanelEditor,
    openRaceEditor,
    openYearEditor,
} from "./editors.js";
import { esc } from "./html.js";
import { icon } from "./icons.js";
import * as model from "./model.js";
import { isMobileViewport, state } from "./state.js";

/** @typedef {import("./types.js").CharacterNode} CharacterNode */
/** @typedef {import("./types.js").KingdomDocument} KingdomDocument */
/** @typedef {import("./types.js").ManagerKind} ManagerKind */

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

    const viewNodes = model.viewDocument(doc, state.activeYearId).nodes;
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
            if (!model.activeYearOf(doc, state.activeYearId)) return "";
            const status = model.characterStatus(doc, node, state.activeYearId);
            if (status === "unborn") return "尚未出生";
            if (status === "dead") return "已故";
            if (status === "hidden") return "此年未登場";
            return "";
        };
        return {
            title: `成員列表 · ${doc.nodes.length}`,
            addLabel: "新增成員",
            empty: "目前沒有任何成員。",
            rows: doc.nodes
                .map((node) => {
                    const resolved = model.resolveNodeForYear(
                        doc,
                        node,
                        state.activeYearId,
                    );
                    const meta = [
                        resolved.role,
                        factionName(resolved.faction),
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
            title: `陣營列表 · ${doc.factions.length}`,
            addLabel: "新增陣營",
            empty: "目前沒有任何陣營。",
            rows: doc.factions
                .map(
                    (faction) => `<div class="manager-row">
        <div class="manager-row__main">
          <div class="manager-row__title">${swatch(faction.colors.fill, faction.colors.stroke)}${esc(faction.name)} <span class="manager-row__id">${esc(faction.id)}</span></div>
          <div class="manager-row__meta">${viewNodes.filter((node) => node.faction === faction.id).length} 位成員</div>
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
            addLabel: "新增種族",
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
            <div class="manager-row__meta">${viewNodes.filter((node) => node.race === race.id).length} 位成員${race.gradient ? " · 彩虹漸層" : ""}</div>
          </div>
          ${actions(race.id, race.name)}
        </div>`;
                })
                .join(""),
        };
    }
    if (kind === "years") {
        const years = doc.years ?? [];
        return {
            title: `年份列表 · ${years.length}`,
            addLabel: "新增年份",
            empty: "目前沒有任何年份。新增後可在畫布左上角切換不同時間線檢視。",
            rows: years
                .map((year) => {
                    const nodeCount = doc.nodes.filter((node) =>
                        node.timeline?.some(
                            (change) => change.from === year.id,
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
            <div class="manager-row__meta">${nodeCount} 位人物有變更點 · ${edgeCount} 條連線有期間或內容設定</div>
          </div>
          ${actions(year.id, label, { deletable: years.length > 1 })}
        </div>`;
                })
                .join(""),
        };
    }
    return {
        title: `陣營方框列表 · ${doc.panels.length}`,
        addLabel: "新增方框",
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

export function renderManager() {
    const kind = state.manager;
    const doc = state.doc;
    if (!kind || !doc) return;
    const view = managerView(kind, doc);
    dom.managerDialog.setAttribute("aria-label", view.title);
    const previewHint = state.editMode
        ? ""
        : isMobileViewport()
          ? '<p class="dialog__hint">目前是預覽模式，只能查看列表。手機版不支援編輯，請到電腦版編輯。</p>'
          : '<p class="dialog__hint">目前是預覽模式，只能查看列表。開啟編輯模式後可新增、編輯與刪除。</p>';
    dom.managerDialog.innerHTML = `
    <div class="dialog__head">
      <h2 class="dialog__title">${esc(view.title)}</h2>
      <button class="dialog__close" type="button" data-manager-close aria-label="關閉">${icon("close")}</button>
    </div>
    <div class="dialog__body">
      ${previewHint}
      ${view.rows ? `<div class="manager-list">${view.rows}</div>` : `<div class="empty-state">${esc(view.empty)}</div>`}
    </div>
    <div class="dialog__foot">
      <button class="btn" type="button" data-manager-close>關閉</button>
      ${state.editMode ? `<button class="btn primary" type="button" data-manager-action="add">${icon("add")}${esc(view.addLabel)}</button>` : ""}
    </div>`;
}

/**
 * @param {ManagerKind} kind
 */
export function openManager(kind) {
    if (!state.doc) return;
    state.manager = kind;
    renderManager();
    if (!dom.managerDialog.open) dom.managerDialog.showModal();
}

export function closeManager() {
    state.manager = null;
    if (dom.managerDialog.open) dom.managerDialog.close();
    dom.managerDialog.innerHTML = "";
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

dom.managerDialog.addEventListener("click", (event) => {
    if (!(event.target instanceof Element)) return;
    if (event.target.closest("[data-manager-close]")) {
        closeManager();
        return;
    }
    const button = /** @type {HTMLElement | null} */ (
        event.target.closest("[data-manager-action]")
    );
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

/* ---- Edge manager dialog (opened from the profile card or node editor) --- */

export function renderEdgeManager() {
    const nodeId = state.edgeManagerNodeId;
    const rawDoc = state.doc;
    if (!nodeId || !rawDoc) return;
    const doc = model.viewDocument(rawDoc, state.activeYearId);
    const node = doc.nodes.find((item) => item.id === nodeId);
    if (!node) {
        closeEdgeManager();
        return;
    }
    const relations = model.relatedEdges(doc, node.id);
    /** @type {Record<string, CharacterNode | undefined>} */
    const nodeById = Object.fromEntries(
        doc.nodes.map((item) => [item.id, item]),
    );
    const canAdd = doc.nodes.length >= 2;
    const activeYear = model.activeYearOf(rawDoc, state.activeYearId);
    const rows = relations
        .map((edge) => {
            const outgoing = edge.from === node.id;
            const otherId = outgoing ? edge.to : edge.from;
            const otherName = nodeById[otherId]?.name ?? "未知角色";
            const arrowIcon = edge.both
                ? "swap_horiz"
                : outgoing
                  ? "arrow_forward"
                  : "arrow_back";
            const color = doc.relationColors[edge.type];
            const summary = `${otherName} — ${edge.label}`;
            return `<div class="edge-row">
        <span class="edge-row__arrow" style="color:${esc(color)}">${icon(arrowIcon)}</span>
        <span class="edge-row__text" title="${esc(summary)}"><span class="edge-row__other">${esc(otherName)}</span><span class="edge-row__sep">·</span><span class="edge-row__label">${esc(edge.label)}</span></span>
        <span class="edge-row__actions">
          <button class="btn small" type="button" data-edge-action="edit" data-edge-id="${esc(edge.id)}">編輯</button>
          <button class="btn small danger" type="button" data-edge-action="delete" data-edge-id="${esc(edge.id)}">刪除</button>
        </span>
      </div>`;
        })
        .join("");
    const title = `編輯連線｜${node.name}`;
    const hintParts = [];
    if (activeYear) {
        hintParts.push(
            `目前顯示「${model.yearLabelFull(activeYear)}」的連線；新增連線會預設自這個年份起生效。`,
        );
    }
    hintParts.push(
        canAdd
            ? "點選連線右側按鈕即可編輯或刪除；修改會立即套用。"
            : "至少需要兩位成員才能新增連線；修改會立即套用。",
    );
    dom.edgeManagerDialog.setAttribute("aria-label", title);
    dom.edgeManagerDialog.innerHTML = `
    <div class="dialog__head">
      <h2 class="dialog__title">${esc(title)}</h2>
      <button class="dialog__close" type="button" data-edge-close aria-label="關閉">${icon("close")}</button>
    </div>
    <div class="dialog__body">
      <p class="dialog__hint">${esc(hintParts.join(" "))}</p>
      ${
          relations.length
              ? `<div class="edge-list">${rows}</div>`
              : '<div class="empty-state">目前沒有其他連線。</div>'
      }
    </div>
    <div class="dialog__foot">
      <button class="btn" type="button" data-edge-close>關閉</button>
      <button class="btn primary" type="button" data-edge-action="add"${canAdd ? "" : " disabled"}>${icon("add")}新增連線</button>
    </div>`;
}

/**
 * @param {string} nodeId
 */
export function openEdgeManager(nodeId) {
    const doc = state.doc;
    if (!doc || !doc.nodes.some((item) => item.id === nodeId)) return;
    state.edgeManagerNodeId = nodeId;
    renderEdgeManager();
    if (!dom.edgeManagerDialog.open) dom.edgeManagerDialog.showModal();
}

export function closeEdgeManager() {
    state.edgeManagerNodeId = null;
    if (dom.edgeManagerDialog.open) dom.edgeManagerDialog.close();
    dom.edgeManagerDialog.innerHTML = "";
}

dom.edgeManagerDialog.addEventListener("click", (event) => {
    if (!(event.target instanceof Element)) return;
    if (event.target.closest("[data-edge-close]")) {
        closeEdgeManager();
        return;
    }
    const button = /** @type {HTMLElement | null} */ (
        event.target.closest("[data-edge-action]")
    );
    const doc = state.doc;
    const nodeId = state.edgeManagerNodeId;
    if (!button || !doc || !nodeId) return;
    const action = button.dataset.edgeAction;
    if (action === "add") {
        openNewEdge(nodeId);
        return;
    }
    const edge = doc.edges.find((item) => item.id === button.dataset.edgeId);
    if (!edge) return;
    if (action === "edit") openEdgeEditor(edge, false);
    if (action === "delete") deleteEdgeWithConfirm(edge);
});
dom.edgeManagerDialog.addEventListener("cancel", (event) => {
    event.preventDefault();
});
dom.edgeManagerDialog.addEventListener("close", () => {
    state.edgeManagerNodeId = null;
    dom.edgeManagerDialog.innerHTML = "";
});
