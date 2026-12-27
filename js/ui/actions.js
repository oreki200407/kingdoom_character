/**
 * Add helpers (new node / panel) and delete-with-confirm actions.
 * Every destructive action asks via window.confirm() and explains what else
 * changes (related edges deleted, members falling back to defaults).
 */
import {
    DEFAULT_PANEL_COLORS,
    NODE_H,
    NODE_W,
} from "../core/constants.js";
import { openNodeEditor, openPanelEditor } from "./editors.js";
import * as model from "../data/model.js";
import { showToast } from "./render.js";
import { graph, state } from "../core/state.js";
import { applyDoc } from "../data/store.js";

/** @typedef {import("../core/types.js").CharacterNode} CharacterNode */
/** @typedef {import("../core/types.js").Faction} Faction */
/** @typedef {import("../core/types.js").Panel} Panel */
/** @typedef {import("../core/types.js").Race} Race */
/** @typedef {import("../core/types.js").RelationEdge} RelationEdge */
/** @typedef {import("../core/types.js").StoryYear} StoryYear */

export function openAddNode() {
    const doc = state.doc;
    if (!doc || !graph) return;
    const activeYear =
        model.activeYearOf(doc, state.graphYearId) ?? doc.years?.[0];
    if (!activeYear) return;
    const center = graph.getViewportCenter();
    const id = model.uniqueId(
        "NEW",
        doc.nodes.map((node) => node.id),
    );
    const fallbackFactionId = doc.fallbacks.faction;
    const fallbackRaceId = doc.fallbacks.race;
    const faction = doc.factions.some((item) => item.id === fallbackFactionId)
        ? fallbackFactionId
        : (doc.factions[0]?.id ?? fallbackFactionId);
    const race = doc.races.some((item) => item.id === fallbackRaceId)
        ? fallbackRaceId
        : (doc.races[0]?.id ?? fallbackRaceId);
    openNodeEditor(
        {
            id,
            name: "",
            race,
            x: Math.round(center.x - NODE_W / 2),
            y: Math.round(center.y - NODE_H / 2),
            changes: [
                {
                    id: "c1",
                    era: String(activeYear.era).trim(),
                    year: activeYear.year,
                    globalYearId: activeYear.id,
                    faction,
                },
            ],
        },
        true,
    );
}

/**
 * @param {CharacterNode} node
 * @returns {boolean} whether the node was deleted
 */
export function deleteNodeWithConfirm(node) {
    const doc = state.doc;
    if (!doc) return false;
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

/**
 * Clears a character's world map position so they go back to the unplaced
 * tray. The character and their relations are kept.
 * @param {CharacterNode} node
 */
export function removeNodeFromMap(node) {
    const doc = state.doc;
    if (!doc) return;
    const next = {
        ...doc,
        nodes: doc.nodes.map((item) => {
            if (item.id !== node.id) return item;
            const copy = { ...item };
            delete copy.mapX;
            delete copy.mapY;
            return copy;
        }),
    };
    applyDoc(next, { selectedId: null });
    showToast(
        `已從地圖移除「${node.name}」，可從未定位人物清單重新放置`,
    );
}

/**
 * @param {RelationEdge} edge
 */
export function deleteEdgeWithConfirm(edge) {
    const doc = state.doc;
    if (!doc) return;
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

export function openAddPanel() {
    const doc = state.doc;
    if (!doc || !graph) return;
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

/**
 * @param {Panel} panel
 */
export function deletePanelWithConfirm(panel) {
    if (
        !window.confirm(
            `確定刪除方框「${panel.title}」嗎？方框內的人物與連線不會被刪除。`,
        )
    )
        return;
    const doc = state.doc;
    if (!doc) return;
    applyDoc(model.deletePanel(doc, panel.id));
    showToast("已刪除方框");
}

/**
 * @param {Faction} faction
 */
export function deleteFactionWithConfirm(faction) {
    const doc = state.doc;
    if (!doc) return;
    const fallbackId = doc.fallbacks.faction;
    const fallback =
        doc.factions.find((item) => item.id === fallbackId)?.name ??
        fallbackId;
    if (faction.id === fallbackId) {
        showToast(`「${fallback}」是刪除時的預設歸屬，不能刪除`);
        return;
    }
    const affected = doc.nodes.filter((node) =>
        node.changes.some((entry) => entry.faction === faction.id),
    ).length;
    const note = affected
        ? `\n\n目前有 ${affected} 位成員的年份資料使用這個陣營，刪除後會改歸「${fallback}」。`
        : "\n\n目前沒有成員屬於這個陣營。";
    if (!window.confirm(`確定刪除陣營「${faction.name}」嗎？${note}`)) return;
    applyDoc(model.deleteFaction(doc, faction.id));
    showToast(`已刪除陣營「${faction.name}」`);
}

/**
 * @param {Race} race
 */
export function deleteRaceWithConfirm(race) {
    const doc = state.doc;
    if (!doc) return;
    const fallbackId = doc.fallbacks.race;
    const fallback =
        doc.races.find((item) => item.id === fallbackId)?.name ?? fallbackId;
    if (race.id === fallbackId) {
        showToast(`「${fallback}」是刪除時的預設歸屬，不能刪除`);
        return;
    }
    const affected = doc.nodes.filter((node) => node.race === race.id).length;
    const note = affected
        ? `\n\n目前有 ${affected} 位成員屬於這個種族，刪除後會改歸「${fallback}」。`
        : "\n\n目前沒有成員屬於這個種族。";
    if (!window.confirm(`確定刪除種族「${race.name}」嗎？${note}`)) return;
    applyDoc(model.deleteRace(doc, race.id));
    showToast(`已刪除種族「${race.name}」`);
}

/**
 * @param {StoryYear} year
 */
export function deleteYearWithConfirm(year) {
    const doc = state.doc;
    if (!doc) return;
    if ((doc.years ?? []).length <= 1) {
        showToast("至少需要保留一個顯示年份");
        return;
    }
    let next;
    try {
        next = model.deleteYear(doc, year.id);
    } catch (error) {
        showToast(error instanceof Error ? error.message : "無法刪除年份");
        return;
    }
    const label = model.yearLabelFull(year);
    const nodeCount = doc.nodes.filter(
        (node) =>
            node.changes.some((entry) => entry.globalYearId === year.id) ||
            (node.images ?? []).some(
                (entry) => entry.globalYearId === year.id,
            ),
    ).length;
    const removedEdges = doc.edges.filter(
        (edge) => !next.edges.some((item) => item.id === edge.id),
    ).length;
    const adjustedEdges = doc.edges.filter((edge) => {
        const after = next.edges.find((item) => item.id === edge.id);
        if (!after) return false;
        return (
            after.fromYear !== edge.fromYear ||
            after.toYear !== edge.toYear ||
            JSON.stringify(after.timeline) !== JSON.stringify(edge.timeline)
        );
    }).length;
    const details = [];
    if (nodeCount) {
        details.push(
            `${nodeCount} 位人物連結到這個年份的變更或圖片會改為自訂年份保留。`,
        );
    }
    if (removedEdges) {
        details.push(`${removedEdges} 條只屬於這個年份的連線會被刪除。`);
    }
    if (adjustedEdges) {
        details.push(
            `${adjustedEdges} 條連線的期間或內容變更會一併移除或調整。`,
        );
    }
    const note = details.length
        ? `\n\n${details.join("\n")}`
        : "\n\n目前沒有使用這個年份的設定。";
    if (!window.confirm(`確定刪除年份「${label}」嗎？${note}`)) return;
    applyDoc(next);
    showToast(`已刪除年份「${label}」`);
}
