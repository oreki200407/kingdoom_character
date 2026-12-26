/**
 * Add helpers (new node / panel) and delete-with-confirm actions.
 * Every destructive action asks via window.confirm() and explains what else
 * changes (related edges deleted, members falling back to defaults).
 */
import {
    DEFAULT_PANEL_COLORS,
    FALLBACK_FACTION,
    FALLBACK_RACE,
    NODE_H,
    NODE_W,
} from "./constants.js";
import { openNodeEditor, openPanelEditor } from "./editors.js";
import * as model from "./model.js";
import { showToast } from "./render.js";
import { graph, state } from "./state.js";
import { applyDoc } from "./store.js";

/** @typedef {import("./types.js").CharacterNode} CharacterNode */
/** @typedef {import("./types.js").Faction} Faction */
/** @typedef {import("./types.js").Panel} Panel */
/** @typedef {import("./types.js").Race} Race */
/** @typedef {import("./types.js").RelationEdge} RelationEdge */

export function openAddNode() {
    const doc = state.doc;
    if (!doc || !graph) return;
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

/**
 * @param {Race} race
 */
export function deleteRaceWithConfirm(race) {
    const doc = state.doc;
    if (!doc) return;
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
