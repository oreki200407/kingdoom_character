/**
 * 角色檔案 tab: a read-only, full-page editorial character showcase.
 * Landing screen is a faction-grouped index of standing-art cards; opening a
 * character shows Direction A「戰記編集」: a paper editorial panel beside an
 * always-dark 立繪 stage (giant outlined numeral, full-height front-view art,
 * circular avatar roster rail scoped to that character's faction). Each
 * character follows its own personal years (change/image entry years), never
 * the document's global year list.
 */
import { STAT_KEYS, STAT_LABELS, STAT_MAX } from "../core/constants.js";
import { dom } from "../core/dom.js";
import { esc } from "../core/html.js";
import { icon } from "../core/icons.js";
import { hasImageFailed, imageSrc, markImageFailed } from "../core/images.js";
import * as model from "../data/model.js";
import { state } from "../core/state.js";
import {
    animateAbilityPanel,
    cancelCharacterMotion,
    playCharacterEnter,
    playCharacterExit,
    playIndexEnter,
    playIndexExit,
} from "./character-motion.js";

/** @typedef {import("../core/types.js").CharacterNode} CharacterNode */
/** @typedef {import("../core/types.js").CharacterStats} CharacterStats */
/** @typedef {import("../core/types.js").Faction} Faction */
/** @typedef {import("../core/types.js").KingdomDocument} KingdomDocument */
/** @typedef {import("../core/types.js").RelationEdge} RelationEdge */
/** @typedef {import("../core/types.js").StoryYear} StoryYear */
/** @typedef {import("../core/icons.js").IconName} IconName */

/** @param {number} value */
function pad2(value) {
    return String(value).padStart(2, "0");
}

/**
 * Dark or light ink (black/white) that stays legible on the faction accent,
 * used for the B-style highlighted name block.
 * @param {string} hex
 * @returns {string}
 */
function inkOn(hex) {
    const match = /^#([0-9a-fA-F]{6})$/.exec(hex);
    if (!match) return "#ffffff";
    const value = parseInt(match[1], 16);
    const r = (value >> 16) & 255;
    const g = (value >> 8) & 255;
    const b = value & 255;
    const luminance = 0.299 * r + 0.587 * g + 0.114 * b;
    return luminance > 150 ? "#17130c" : "#ffffff";
}

/**
 * @param {string | null} key
 * @returns {number | null}
 */
function yearOfKey(key) {
    if (!key) return null;
    const index = key.lastIndexOf("|");
    if (index < 0) return null;
    const year = Number(key.slice(index + 1));
    return Number.isInteger(year) ? year : null;
}

/**
 * @param {{ year: number }[]} years
 * @param {number} reference
 * @returns {{ year: number } | undefined}
 */
function nearestYear(years, reference) {
    /** @type {{ year: number } | undefined} */
    let best;
    let bestDistance = Infinity;
    for (const year of years) {
        const distance = Math.abs(year.year - reference);
        if (
            distance < bestDistance ||
            (distance === bestDistance && best && year.year > best.year)
        ) {
            best = year;
            bestDistance = distance;
        }
    }
    return best;
}

/**
 * Global year whose edge periods/change points best represent a story year:
 * the exact matching global year, otherwise the closest one.
 * @param {StoryYear[]} years
 * @param {{ year: number }} target
 * @returns {StoryYear | undefined}
 */
function nearestGlobalYear(years, target) {
    let best = years[0];
    for (const year of years) {
        if (
            Math.abs(year.year - target.year) <
            Math.abs(best.year - target.year)
        ) {
            best = year;
        }
    }
    return best;
}

/**
 * Relation edges of `node` visible at the character's active story year.
 * Edge periods and label/type change points are evaluated against the closest
 * global year, so the character file follows the same relation rules as the
 * graph without duplicating the graph's relation list layout.
 * @param {KingdomDocument} doc
 * @param {CharacterNode} node
 * @param {{ year: number }} activeYear
 * @returns {RelationEdge[]}
 */
function relationsAtYear(doc, node, activeYear) {
    const years = doc.years ?? [];
    const context =
        model.globalYearOf(doc, activeYear) ??
        nearestGlobalYear(years, activeYear);
    if (!context?.id) return model.relatedEdges(doc, node.id);
    return model.relatedEdges(model.viewDocument(doc, context.id), node.id);
}

/**
 * Character showcase order: follows the member order of the edit console
 * (`doc.nodes`).
 * @param {KingdomDocument} doc
 * @returns {CharacterNode[]}
 */
export function orderedCharacterNodes(doc) {
    return [...doc.nodes];
}

/**
 * Primary faction of a character on the index: the faction resolved at the
 * document's default (first) global year.
 * @param {KingdomDocument} doc
 * @param {CharacterNode} node
 * @returns {string}
 */
function primaryFactionId(doc, node) {
    const defaultYear = doc.years?.[0];
    if (!defaultYear) return "";
    return model.resolveNodeForYear(doc, node, defaultYear.id).faction ?? "";
}

/**
 * Character index groups: every faction in `doc.factions` order with its
 * members in showcase order. Factions without members are omitted.
 * @param {KingdomDocument} doc
 * @returns {{ faction: Faction, nodes: CharacterNode[] }[]}
 */
export function factionGroupsOf(doc) {
    /** @type {Map<string, CharacterNode[]>} */
    const members = new Map();
    for (const node of orderedCharacterNodes(doc)) {
        const factionId = primaryFactionId(doc, node);
        const list = members.get(factionId);
        if (list) list.push(node);
        else members.set(factionId, [node]);
    }
    return doc.factions
        .map((faction) => ({
            faction,
            nodes: members.get(faction.id) ?? [],
        }))
        .filter((group) => group.nodes.length > 0);
}

/**
 * Characters sharing a character's primary faction, in showcase order. The
 * detail rail, pager and arrow keys navigate only inside this list.
 * @param {KingdomDocument} doc
 * @param {string} nodeId
 * @returns {CharacterNode[]}
 */
export function factionPeersOf(doc, nodeId) {
    const node = doc.nodes.find((item) => item.id === nodeId);
    if (!node) return [];
    const factionId = primaryFactionId(doc, node);
    return orderedCharacterNodes(doc).filter(
        (item) => primaryFactionId(doc, item) === factionId,
    );
}

/**
 * @param {string} nodeId
 */
export function setCharacter(nodeId) {
    const doc = state.doc;
    if (!doc || !doc.nodes.some((node) => node.id === nodeId)) return;
    if (state.characterId === nodeId) return;
    state.characterId = nodeId;
    renderCharacterView();
}

/**
 * @param {CharacterStats} stats
 * @returns {string}
 */
function radarSvg(stats) {
    const cx = 150;
    const cy = 144;
    const radius = 98;
    const angles = STAT_KEYS.map(
        (_, index) => -Math.PI / 2 + (index * Math.PI * 2) / 5,
    );
    /**
     * @param {number} index
     * @param {number} ratio
     * @returns {string}
     */
    const point = (index, ratio) => {
        const x = cx + Math.cos(angles[index]) * radius * ratio;
        const y = cy + Math.sin(angles[index]) * radius * ratio;
        return `${x.toFixed(1)},${y.toFixed(1)}`;
    };
    const rings = [0.2, 0.4, 0.6, 0.8, 1]
        .map((ratio) => {
            const points = STAT_KEYS.map((_, index) =>
                point(index, ratio),
            ).join(" ");
            return `<polygon class="cv-radar__ring" points="${points}"/>`;
        })
        .join("");
    const axes = STAT_KEYS.map(
        (_, index) =>
            `<line class="cv-radar__axis" x1="${cx}" y1="${cy}" x2="${cx + Math.cos(angles[index]) * radius}" y2="${cy + Math.sin(angles[index]) * radius}"/>`,
    ).join("");
    const values = STAT_KEYS.map((key) =>
        Math.max(0, Math.min(STAT_MAX, stats[key])),
    );
    const area = STAT_KEYS.map((_, index) =>
        point(index, values[index] / STAT_MAX),
    ).join(" ");
    const dots = STAT_KEYS.map((_, index) => {
        const [x, y] = point(index, values[index] / STAT_MAX).split(",");
        return `<circle class="cv-radar__dot" cx="${x}" cy="${y}" r="3.2"/>`;
    }).join("");
    const labels = STAT_KEYS.map((key, index) => {
        const x = cx + Math.cos(angles[index]) * (radius + 27);
        const y = cy + Math.sin(angles[index]) * (radius + 24);
        const anchor =
            Math.abs(x - cx) < 8 ? "middle" : x > cx ? "start" : "end";
        return `<text class="cv-radar__label" x="${x.toFixed(1)}" y="${(y + 4).toFixed(1)}" text-anchor="${anchor}">${esc(STAT_LABELS[key])}</text>`;
    }).join("");
    const summary = STAT_KEYS.map(
        (key) => `${STAT_LABELS[key]} ${stats[key]}`,
    ).join("、");
    return `<svg class="cv-radar__svg" viewBox="0 0 300 288" role="img" aria-label="能力雷達：${esc(summary)}">
        <g class="cv-radar__grid">${rings}${axes}</g>
        <polygon class="cv-radar__area" points="${area}"/>
        <g class="cv-radar__dots">${dots}</g>
        <g class="cv-radar__labels">${labels}</g>
      </svg>`;
}

/** Collapsed state of the stage ability panel, kept across re-renders. */
const abilityPanelState = { collapsed: false };

/** Collapsed state and faction filter of the character file relations block. */
const relationsPanelState = { collapsed: true, faction: "" };

/**
 * @typedef {"index" | "detail" | "none"} CharacterRenderKind
 * @typedef {Object} RenderedCharacter
 * @property {string | null} id Character currently mounted in the view.
 * @property {string | null} yearKey Personal year currently mounted.
 * @property {CharacterRenderKind} kind Which screen is mounted.
 * @property {string} html Markup currently mounted.
 * @property {boolean} visible Whether the tab was visible at that mount.
 */

/** @type {RenderedCharacter} */
let lastRender = {
    id: null,
    yearKey: null,
    kind: "none",
    html: "",
    visible: false,
};

/** Scroll position of the index, restored when returning to it. */
let indexScrollTop = 0;

/** Bumped on every render so a superseded exit continuation becomes a no-op. */
let transitionToken = 0;

/**
 * @param {string | null} previousId
 * @param {string} nextId
 * @param {CharacterNode[]} nodes
 * @returns {"next" | "prev" | "none"}
 */
function characterDirection(previousId, nextId, nodes) {
    if (!previousId || previousId === nextId) return "none";
    const previousIndex = nodes.findIndex((node) => node.id === previousId);
    const nextIndex = nodes.findIndex((node) => node.id === nextId);
    if (previousIndex < 0 || nextIndex < 0) return "none";
    const forward = (nextIndex - previousIndex + nodes.length) % nodes.length;
    return forward <= nodes.length / 2 ? "next" : "prev";
}

/**
 * @param {string | null} previousKey
 * @param {string | null} nextKey
 * @returns {"newer" | "older"}
 */
function yearDirection(previousKey, nextKey) {
    const previousYear = yearOfKey(previousKey);
    const nextYear = yearOfKey(nextKey);
    if (previousYear !== null && nextYear !== null && nextYear < previousYear) {
        return "older";
    }
    return "newer";
}

/**
 * Bind image fallbacks and sheet cropping on freshly mounted markup.
 * @param {HTMLElement} view
 */
function bindCharacterView(view) {
    view.querySelectorAll("img[data-image-url]").forEach((element) => {
        const img = /** @type {HTMLImageElement} */ (element);
        img.addEventListener(
            "error",
            () => {
                const url = img.getAttribute("data-image-url") ?? "";
                markImageFailed(url);
                const ringItem = img.closest(".cv-ring__item");
                if (ringItem) {
                    // Swap just this roster avatar to its initial so missing
                    // roster images never trigger a full re-render storm.
                    const initial = document.createElement("span");
                    initial.className = "cv-ring__initial";
                    initial.setAttribute("aria-hidden", "true");
                    initial.textContent =
                        (ringItem.getAttribute("title") ?? "").trim().slice(0, 1) ||
                        "？";
                    img.replaceWith(initial);
                    return;
                }
                renderCharacterView({ instant: true });
            },
            { once: true },
        );
    });
    view.querySelectorAll(".cv-stage__art, .cv-card__art").forEach((element) => {
        const img = /** @type {HTMLImageElement} */ (element);
        const markSheet = () => {
            if (img.naturalWidth > img.naturalHeight * 1.05) {
                if (img.classList.contains("cv-card__art")) {
                    img.classList.add("cv-card__art--sheet");
                    img.closest(".cv-card")?.classList.add("cv-card--sheet");
                    return;
                }
                img.classList.add("cv-stage__art--sheet");
                img.closest(".cv-stage__frame")?.classList.add(
                    "cv-stage__frame--sheet",
                );
            }
        };
        if (img.complete && img.naturalWidth > 0) {
            markSheet();
        } else {
            img.addEventListener("load", markSheet, { once: true });
            // Some engines report complete before dimensions are decoded.
            requestAnimationFrame(() => {
                if (img.isConnected && img.complete && img.naturalWidth > 0) {
                    markSheet();
                }
            });
        }
    });
}

/**
 * Replace the view markup with the freshly computed page and restore scroll.
 * @param {HTMLElement} view
 * @param {string} html
 * @param {string | null} nextId
 */
function mountCharacterHtml(view, html, nextId) {
    const displayedId = lastRender.id;
    const previousPanel = view.querySelector(".cv-panel");
    const panelScroll =
        previousPanel instanceof HTMLElement ? previousPanel.scrollTop : 0;
    const previousIndex = view.querySelector(".cv-index");
    if (previousIndex instanceof HTMLElement) {
        indexScrollTop = previousIndex.scrollTop;
    }
    view.innerHTML = html;
    bindCharacterView(view);
    const ringActive = view.querySelector(".cv-ring__item.is-active");
    if (ringActive instanceof HTMLElement) {
        ringActive.scrollIntoView({ block: "nearest", inline: "nearest" });
    }
    const panel = view.querySelector(".cv-panel");
    if (panel instanceof HTMLElement) {
        panel.scrollTop = displayedId === nextId ? panelScroll : 0;
    }
    const index = view.querySelector(".cv-index");
    if (index instanceof HTMLElement) {
        index.scrollTop = indexScrollTop;
    }
    if (displayedId !== nextId) view.scrollTop = 0;
}

/**
 * @typedef {Object} CharacterRenderRequest
 * @property {string} html
 * @property {string | null} id Character id, or null for the index.
 * @property {CharacterRenderKind} kind
 * @property {string | null} yearKey
 * @property {boolean} visible
 * @property {boolean} instant
 * @property {CharacterNode[]} nodes Faction peers for switch direction.
 */

/**
 * Play the outgoing screen's exit, then mount and enter the new screen.
 * @param {HTMLElement} view
 * @param {CharacterRenderRequest} request
 * @param {"character" | "year" | "index-to-detail" | "detail-to-index"} mode
 * @param {string} direction
 */
function startCharacterTransition(view, request, mode, direction) {
    const token = ++transitionToken;
    cancelCharacterMotion();
    clearLeaving(view);
    const leavingIndex = view.querySelector(".cv-index") !== null;
    const swap = () => {
        mountCharacterHtml(view, request.html, request.id);
        lastRender = {
            id: request.id,
            yearKey: request.yearKey,
            kind: request.kind,
            html: request.html,
            visible: true,
        };
        if (request.kind === "index") {
            playIndexEnter(view, "detail-to-index");
        } else if (leavingIndex) {
            playCharacterEnter(view, { mode: "character", direction: "none" });
        } else {
            playCharacterEnter(view, {
                mode: mode === "year" ? "year" : "character",
                direction,
            });
        }
    };
    const exit = leavingIndex
        ? playIndexExit(view)
        : playCharacterExit(view, {
              mode: mode === "year" ? "year" : "character",
              direction:
                  mode === "index-to-detail" || mode === "detail-to-index"
                      ? "none"
                      : direction,
          });
    exit.then(() => {
        if (token !== transitionToken) return;
        swap();
    });
}

/**
 * @param {HTMLElement} view
 */
function clearLeaving(view) {
    view.querySelector("[data-cv-leaving]")?.removeAttribute(
        "data-cv-leaving",
    );
}

/**
 * Swap markup directly or play an exit/enter transition depending on what
 * changed since the last mount.
 * @param {HTMLElement} view
 * @param {CharacterRenderRequest} request
 */
function commitCharacterRender(view, request) {
    const { html, id, kind, yearKey, visible, instant, nodes } = request;
    const previous = lastRender;
    const sameHtml = previous.html === html && Boolean(view.firstElementChild);
    const wasVisible = previous.visible && previous.kind !== "none";
    /** @param {boolean} isVisible */
    const record = (isVisible) => {
        lastRender = { id, yearKey, kind, html, visible: isVisible };
    };

    if (!visible || instant) {
        transitionToken += 1;
        cancelCharacterMotion();
        if (!sameHtml) mountCharacterHtml(view, html, id);
        clearLeaving(view);
        record(visible);
        return;
    }

    if (!wasVisible) {
        // Entering the tab: mount silently, then play the initial entrance.
        transitionToken += 1;
        cancelCharacterMotion();
        if (!sameHtml) mountCharacterHtml(view, html, id);
        clearLeaving(view);
        record(true);
        if (kind === "index") {
            playIndexEnter(view, "initial");
        } else {
            playCharacterEnter(view, { mode: "initial", direction: "none" });
        }
        return;
    }

    if (sameHtml) {
        // Same screen and same markup: just stop any in-flight transition
        // (e.g. the visitor navigated back before an exit finished).
        transitionToken += 1;
        cancelCharacterMotion();
        clearLeaving(view);
        record(true);
        return;
    }

    if (kind === "index") {
        if (previous.kind === "detail") {
            startCharacterTransition(
                view,
                request,
                "detail-to-index",
                "none",
            );
            return;
        }
        // Index markup changed (edit-mode toggle or data edit): soft refresh.
        transitionToken += 1;
        cancelCharacterMotion();
        mountCharacterHtml(view, html, id);
        record(true);
        playIndexEnter(view, "refresh");
        return;
    }

    if (previous.kind === "index") {
        startCharacterTransition(view, request, "index-to-detail", "none");
        return;
    }
    if (previous.id !== id && id !== null) {
        startCharacterTransition(
            view,
            request,
            "character",
            characterDirection(previous.id, id, nodes),
        );
        return;
    }
    if (previous.yearKey !== yearKey) {
        startCharacterTransition(
            view,
            request,
            "year",
            yearDirection(previous.yearKey, yearKey),
        );
        return;
    }
    // Same profile, new markup (edit-mode toggle or data edit): soft refresh.
    transitionToken += 1;
    cancelCharacterMotion();
    mountCharacterHtml(view, html, id);
    record(true);
    playCharacterEnter(view, { mode: "refresh" });
}

/**
 * Stage bottom-right radar panel: collapsible chart with five score cells
 * underneath.
 * @param {CharacterStats | undefined} stats
 * @returns {string}
 */
function abilityPanelHtml(stats) {
    if (!stats) return "";
    const scores = STAT_KEYS.map(
        (key) =>
            `<li><span>${esc(STAT_LABELS[key])}</span><strong>${esc(String(stats[key]))}</strong></li>`,
    ).join("");
    const collapsed = abilityPanelState.collapsed;
    const toggleTitle = collapsed ? "展開戰力數值" : "收合戰力數值";
    return `<section class="cv-ability${collapsed ? " is-collapsed" : ""}" aria-label="戰力雷達">
          <h3 class="cv-ability__title">
            <button class="cv-ability__toggle" type="button" data-ability-toggle aria-expanded="${!collapsed}" title="${toggleTitle}">
              <span class="cv-ability__heading"><span>戰力數值</span><small>· ABILITIES</small></span>
              <span class="cv-ability__chevron" aria-hidden="true">${icon("expand_more")}</span>
            </button>
          </h3>
          <div class="cv-ability__body">
            <div class="cv-ability__radar">${radarSvg(stats)}</div>
            <ul class="cv-ability__scores">${scores}</ul>
          </div>
        </section>`;
}

/**
 * Landing index markup: standing-art cards grouped under faction-colored
 * title bars. Card art resolves at the document's default (first) global year.
 * @param {KingdomDocument} doc
 * @returns {string}
 */
function characterIndexHtml(doc) {
    const defaultYear = doc.years?.[0] ?? null;
    const sections = factionGroupsOf(doc)
        .map(({ faction, nodes }) => {
            const style = `--cv-faction-fill:${esc(faction.colors.fill)};--cv-faction-stroke:${esc(faction.colors.stroke)};--cv-faction-text:${esc(faction.colors.text)}`;
            const cards = nodes
                .map((node) => {
                    const resolved = defaultYear
                        ? model.resolveNodeForYear(doc, node, defaultYear.id)
                        : node;
                    const status = defaultYear
                        ? model.characterStatus(doc, node, defaultYear.id)
                        : "present";
                    const dead = status === "dead";
                    const art =
                        resolved.fullBodyImage &&
                        !hasImageFailed(resolved.fullBodyImage)
                            ? resolved.fullBodyImage
                            : "";
                    const initial = esc(node.name.trim().slice(0, 1) || "？");
                    const media = art
                        ? `<img class="cv-card__art${dead ? " cv-card__art--dead" : ""}" data-image-url="${esc(art)}" src="${esc(imageSrc(art))}" alt="">`
                        : `<span class="cv-card__initial" aria-hidden="true">${initial}</span>`;
                    return `<li><button class="cv-card${art ? "" : " cv-card--fallback"}" type="button" data-character-id="${esc(node.id)}" title="${esc(node.name)}">
                        <span class="cv-card__name">${esc(node.name)}</span>
                        <span class="cv-card__media">${media}</span>
                      </button></li>`;
                })
                .join("");
            return `<section class="cv-faction" style="${style}" aria-labelledby="cv-faction-${esc(faction.id)}">
                <header class="cv-faction__bar">
                  <h3 class="cv-faction__name" id="cv-faction-${esc(faction.id)}">${esc(faction.name)}</h3>
                  <span class="cv-faction__count">${pad2(nodes.length)} 位</span>
                </header>
                <ul class="cv-faction__grid">${cards}</ul>
              </section>`;
        })
        .join("");
    return `<div class="cv-index">
        <header class="cv-index__head">
          <p class="cv-eyebrow">CHARACTER ARCHIVE <span>· 角色檔案</span></p>
          <h2 class="cv-index__title">角色一覽</h2>
        </header>
        <div class="cv-index__sections">${sections}</div>
      </div>`;
}

/**
 * @param {{ instant?: boolean }} [options] `instant` skips transitions (used
 *     when repairing a failed image so the fallback swaps without a flash).
 */
export function renderCharacterView(options = {}) {
    const view = dom.characterView;
    const doc = state.doc;
    if (!doc) {
        transitionToken += 1;
        cancelCharacterMotion();
        view.innerHTML = "";
        lastRender = {
            id: null,
            yearKey: null,
            kind: "none",
            html: "",
            visible: false,
        };
        return;
    }
    const visible = !view.hidden && state.activeView === "characters";
    if (!doc.nodes.length) {
        transitionToken += 1;
        cancelCharacterMotion();
        view.innerHTML = '<div class="cv-empty">尚未建立人物資料。</div>';
        lastRender = {
            id: null,
            yearKey: null,
            kind: "none",
            html: "",
            visible: false,
        };
        return;
    }
    const rawNode = state.characterId
        ? doc.nodes.find((node) => node.id === state.characterId)
        : undefined;
    if (!rawNode) {
        state.characterId = null;
        commitCharacterRender(view, {
            html: characterIndexHtml(doc),
            id: null,
            kind: "index",
            yearKey: null,
            visible,
            instant: Boolean(options.instant),
            nodes: [],
        });
        return;
    }
    const peers = factionPeersOf(doc, rawNode.id);
    const nodes = peers.length ? peers : [rawNode];
    const index = Math.max(
        0,
        nodes.findIndex((node) => node.id === rawNode.id),
    );

    const personalYears = model.personalYearsOf(rawNode);
    let activeYear = personalYears.find(
        (year) => model.yearKeyOf(year) === state.characterYearKey,
    );
    if (!activeYear) {
        const reference =
            yearOfKey(state.characterYearKey) ??
            doc.years?.[0]?.year ??
            personalYears[personalYears.length - 1]?.year ??
            0;
        activeYear = nearestYear(personalYears, reference) ?? {
            year: reference,
        };
        state.characterYearKey = model.yearKeyOf(activeYear);
    }

    const profile = model.resolveNodeAtYear(
        rawNode,
        activeYear,
        activeYear,
    );
    const status = profile.status;
    const isDead = status === "dead";
    const showsCharacter = status === "present" || isDead;
    const lastRecord =
        isDead && rawNode.deathYear !== undefined
            ? model.resolveNodeAtYear(
                  rawNode,
                  { year: rawNode.deathYear },
                  { year: rawNode.deathYear },
              )
            : null;
    const shown = lastRecord?.node ?? profile.node;
    const shownAge = lastRecord?.age ?? profile.age;
    const race = doc.races.find((item) => item.id === rawNode.race);
    const faction = showsCharacter
        ? doc.factions.find((item) => item.id === shown.faction)
        : undefined;
    const accent = race?.colors.stroke ?? "#6f8aa3";
    const fullYearLabel = model.yearLabelFull(activeYear);
    const indexLabel = pad2(index + 1);
    const totalLabel = pad2(nodes.length);
    const statusLabel =
        status === "unborn"
            ? "尚未出生"
            : status === "hidden"
              ? "此年未登場"
              : isDead
                ? "已故"
                : "在世";
    const roleText =
        status === "unborn" || status === "hidden"
            ? statusLabel
            : shown.role || "未填寫身分";
    const intro =
        status === "unborn"
            ? `這位人物在${fullYearLabel}尚未出生。`
            : status === "hidden"
              ? `這位人物已設定為在${fullYearLabel}未登場。`
              : shown.note || "目前尚未填寫人物介紹。";
    const avatarSrc =
        showsCharacter &&
        shown.image &&
        !hasImageFailed(shown.image)
            ? shown.image
            : "";
    const avatarHtml = avatarSrc
        ? `<img class="cv-avatar__img${isDead ? " cv-avatar__img--dead" : ""}" data-image-url="${esc(avatarSrc)}" src="${esc(imageSrc(avatarSrc))}" alt="${esc(rawNode.name)} 大頭貼">`
        : `<span class="cv-avatar__monogram" aria-hidden="true">${showsCharacter ? esc(rawNode.name.trim().slice(0, 1) || "？") : esc(icon("history"))}</span>`;
    const fullBody =
        showsCharacter &&
        shown.fullBodyImage &&
        !hasImageFailed(shown.fullBodyImage)
            ? shown.fullBodyImage
            : "";
    const visualHtml = fullBody
        ? `<img class="cv-stage__art${isDead ? " cv-stage__art--dead" : ""}" data-image-url="${esc(fullBody)}" src="${esc(imageSrc(fullBody))}" alt="${esc(rawNode.name)} 立繪">`
        : `<div class="cv-stage__fallback${showsCharacter ? "" : " cv-stage__fallback--status"}">
            <span class="cv-stage__monogram" aria-hidden="true">${showsCharacter ? esc(rawNode.name.trim().slice(0, 1) || "？") : esc(icon("history"))}</span>
            <span class="cv-stage__fallback-text">${showsCharacter ? "立繪尚未收錄" : statusLabel}</span>
          </div>`;
    const racePill = race
        ? `<span class="cv-pill" style="background:${esc(race.colors.fill)};border-color:${esc(race.colors.stroke)};color:${esc(race.colors.text)}">${esc(race.name)}</span>`
        : "—";
    const factionPill = faction
        ? `<span class="cv-pill" style="background:${esc(faction.colors.fill)};border-color:${esc(faction.colors.stroke)};color:${esc(faction.colors.text)}">${esc(faction.name)}</span>`
        : "—";
    /** @type {[string, string, string?][]} */
    const metaCells = [
        ["種族", racePill],
        ["陣營", factionPill],
    ];
    if (showsCharacter && shownAge) {
        metaCells.push([isDead ? "終年" : "年齡", esc(shownAge)]);
    }
    metaCells.push([
        "狀態",
        esc(statusLabel),
        isDead ? " cv-meta__value--dead" : "",
    ]);
    const metaRows = metaCells
        .map(
            ([label, value, extra = ""]) =>
                `<div class="cv-meta__row"><dt>${esc(label)}</dt><dd class="cv-meta__value${extra}">${value}</dd></div>`,
        )
        .join("");
    const habits = rawNode.habits ?? [];
    const habitsBlock = habits.length
        ? `<ul class="cv-habits">${habits.map((habit) => `<li>${esc(habit)}</li>`).join("")}</ul>`
        : '<p class="cv-empty-line">尚未記錄習慣。</p>';
    const relationEdges = showsCharacter
        ? relationsAtYear(doc, rawNode, activeYear)
        : [];
    /** @type {{ id: string, name: string, factionId: string, avatar: string, arrowIcon: IconName, color: string, label: string }[]} */
    const relationEntries = [];
    for (const edge of relationEdges) {
        const outgoing = edge.from === rawNode.id;
        const otherId = outgoing ? edge.to : edge.from;
        const otherRaw = doc.nodes.find((item) => item.id === otherId);
        if (!otherRaw) continue;
        const otherResolved = model.resolveNodeAtYear(
            otherRaw,
            activeYear,
            activeYear,
        );
        const otherShown = otherResolved.node;
        const otherAvatar =
            otherShown.image && !hasImageFailed(otherShown.image)
                ? otherShown.image
                : "";
        const otherIsDead = otherResolved.status === "dead";
        /** @type {IconName} */
        const arrowIcon = edge.both
            ? "swap_horiz"
            : outgoing
              ? "arrow_forward"
              : "arrow_back";
        const avatar = otherAvatar
            ? `<img class="cv-relations__img${otherIsDead ? " cv-relations__img--dead" : ""}" data-image-url="${esc(otherAvatar)}" src="${esc(imageSrc(otherAvatar))}" alt="">`
            : `<span class="cv-relations__initial" aria-hidden="true">${esc(otherRaw.name.trim().slice(0, 1) || "？")}</span>`;
        relationEntries.push({
            id: otherRaw.id,
            name: otherRaw.name,
            factionId: otherShown.faction || "",
            avatar,
            arrowIcon,
            color: doc.relationColors[edge.type] ?? "",
            label: edge.label,
        });
    }
    const relationFactionIds = new Set(
        relationEntries.map((entry) => entry.factionId).filter(Boolean),
    );
    const relationFactions = doc.factions.filter((faction) =>
        relationFactionIds.has(faction.id),
    );
    if (
        relationsPanelState.faction &&
        !relationFactionIds.has(relationsPanelState.faction)
    ) {
        relationsPanelState.faction = "";
    }
    const activeRelationFaction = relationsPanelState.faction;
    const filteredRelations = activeRelationFaction
        ? relationEntries.filter(
              (entry) => entry.factionId === activeRelationFaction,
          )
        : relationEntries;
    const relationItems = filteredRelations
        .map(
            (entry) => `<li class="cv-relations__item">
              <button class="cv-relations__avatar" type="button" data-character-id="${esc(entry.id)}" aria-label="前往${esc(entry.name)}的角色檔案" title="前往${esc(entry.name)}的角色檔案">${entry.avatar}</button>
              <span class="cv-relations__name">${esc(entry.name)}</span>
              <span class="cv-relations__relation">
                <span class="cv-relations__arrow"${entry.color ? ` style="color:${esc(entry.color)}"` : ""}>${icon(entry.arrowIcon)}</span>
                <span class="cv-relations__label" title="${esc(entry.label)}">${esc(entry.label)}</span>
              </span>
            </li>`,
        )
        .join("");
    const relationsCollapsed = relationsPanelState.collapsed;
    const activeFactionName =
        relationFactions.find(
            (faction) => faction.id === activeRelationFaction,
        )?.name ?? "全部陣營";
    const factionOptions = [
        { id: "", name: "全部陣營" },
        ...relationFactions.map((faction) => ({
            id: faction.id,
            name: faction.name,
        })),
    ];
    const relationFilter =
        !relationsCollapsed && relationFactions.length > 1
            ? `<div class="cv-relations__filter-wrap">
                <button class="cv-relations__filter-trigger" type="button" aria-haspopup="listbox" aria-expanded="false" aria-controls="cv-relations-filter-menu" aria-label="依陣營篩選關聯人物：${esc(activeFactionName)}" title="依陣營篩選" data-relations-filter-trigger>
                  <span>${esc(activeFactionName)}</span>
                  <span class="cv-relations__filter-caret" aria-hidden="true">${icon("arrow_drop_down")}</span>
                </button>
                <div class="cv-relations__filter-menu" id="cv-relations-filter-menu" role="listbox" aria-label="依陣營篩選" hidden>
                  ${factionOptions
                      .map((option) => {
                          const active = option.id === activeRelationFaction;
                          return `<button class="cv-relations__filter-option${active ? " active" : ""}" type="button" role="option" aria-selected="${active}" data-relations-filter-option data-faction-id="${esc(option.id)}">${esc(option.name)}</button>`;
                      })
                      .join("")}
                </div>
              </div>`
            : "";
    const relationsBlock = `<section class="cv-block cv-relations" aria-label="關聯人物">
          <div class="cv-relations__head">
            <h3 class="cv-section-label cv-relations__title">
              <button class="cv-relations__toggle" type="button" data-relations-toggle aria-expanded="${!relationsCollapsed}" aria-controls="cv-relations-list" title="${relationsCollapsed ? "展開關聯人物" : "收合關聯人物"}">
                <span>關聯人物 · RELATIONS</span>
                <span class="cv-count">${filteredRelations.length}</span>
                <span class="cv-relations__chevron" aria-hidden="true">${icon("expand_more")}</span>
              </button>
            </h3>
            ${relationFilter}
          </div>
          <div class="cv-relations__body" id="cv-relations-list"${relationsCollapsed ? " hidden" : ""}>
            ${
                filteredRelations.length
                    ? `<ul class="cv-relations__list">${relationItems}</ul>`
                    : '<p class="cv-empty-line">此年份沒有可顯示的關係。</p>'
            }
          </div>
        </section>`;
    const prev = nodes[(index - 1 + nodes.length) % nodes.length];
    const next = nodes[(index + 1) % nodes.length];
    const yearTabs = personalYears
        .map((year) => {
            const key = model.yearKeyOf(year);
            const active = key === state.characterYearKey;
            const full = model.yearLabelFull(year);
            const title = `年份：${full}`;
            return `<button class="cv-years__tab${active ? " active" : ""}" type="button" role="tab" aria-selected="${active}" tabindex="${active ? "0" : "-1"}" data-character-year="${esc(key)}" title="${esc(title)}" aria-label="${esc(title)}">${esc(model.yearLabelShort(year))}</button>`;
        })
        .join("");
    const rosterHtml = nodes
        .map((node, itemIndex) => {
            const active = node.id === rawNode.id;
            const resolved = model.resolveNodeAtYear(
                node,
                { year: activeYear.year },
                { year: activeYear.year },
            ).node;
            const avatar =
                resolved.image && !hasImageFailed(resolved.image)
                    ? resolved.image
                    : "";
            const nodeRace = doc.races.find(
                (item) => item.id === node.race,
            );
            const ringColor = nodeRace?.colors.stroke ?? "#8a95a1";
            const label = `${pad2(itemIndex + 1)} ${node.name}`;
            return `<li><button class="cv-ring__item${active ? " is-active" : ""}" type="button" data-character-id="${esc(node.id)}"${active ? ' aria-current="true"' : ""} aria-label="${esc(label)}" title="${esc(node.name)}" style="--cv-ring-color:${esc(ringColor)}">
                ${
                    avatar
                        ? `<img class="cv-ring__img" data-image-url="${esc(avatar)}" src="${esc(imageSrc(avatar))}" alt="">`
                        : `<span class="cv-ring__initial" aria-hidden="true">${esc(node.name.trim().slice(0, 1) || "？")}</span>`
                }
              </button></li>`;
        })
        .join("");

    const html = `<div class="cv-page" style="--cv-accent:${esc(accent)};--cv-accent-ink:${esc(inkOn(accent))}">
      <section class="cv-panel" aria-label="${esc(rawNode.name)}的角色檔案">
        <header class="cv-panel__top">
          <div class="cv-panel__lead">
            <button class="cv-back" type="button" data-character-back title="返回角色一覽">${icon("arrow_back")}<span>返回一覽</span></button>
            <p class="cv-eyebrow">CHARACTER FILE <span>· 角色檔案</span></p>
          </div>
          <div class="cv-panel__tools">
            <div class="cv-years" role="group" aria-label="角色年份">
              <div class="cv-years__tabs" role="tablist" aria-label="角色年份">${yearTabs}</div>
            </div>
          </div>
        </header>
        <div class="cv-titleblock">
          <p class="cv-label">NAME</p>
          <div class="cv-name-row">
            <h2 class="cv-name">${esc(rawNode.name)}</h2>
            <span class="cv-role">${esc(roleText)}</span>
            ${
                state.editMode
                    ? `<button class="cv-edit-btn" type="button" data-character-edit="${esc(rawNode.id)}" title="編輯${esc(rawNode.name)}">${icon("edit")}<span>編輯人物</span></button>`
                    : ""
            }
          </div>
        </div>
        <dl class="cv-meta">${metaRows}</dl>
        <div class="cv-about">
          <figure class="cv-avatar">
            ${avatarHtml}
          </figure>
          <div class="cv-about__body">
            <p class="cv-section-label">ABOUT</p>
            <p class="cv-note">${esc(intro)}</p>
          </div>
        </div>
        <section class="cv-block" aria-label="習慣">
          <h3 class="cv-section-label">習慣 · HABITS</h3>
          ${habitsBlock}
        </section>
        ${relationsBlock}
        <footer class="cv-panel__footer">
          <div class="cv-pager-group">
            <button class="cv-pager" type="button" data-character-id="${esc(prev.id)}" aria-label="上一位：${esc(prev.name)}" title="上一位：${esc(prev.name)}">${icon("arrow_back")}</button>
            <span class="cv-counter" aria-label="同陣營第 ${index + 1} 位，共 ${nodes.length} 位"><strong>${indexLabel}</strong><span>/ ${totalLabel}</span></span>
            <button class="cv-pager cv-pager--next" type="button" data-character-id="${esc(next.id)}" aria-label="下一位：${esc(next.name)}" title="下一位：${esc(next.name)}">${icon("arrow_forward")}</button>
          </div>
          <span class="cv-panel__hint"><kbd>←</kbd><kbd>→</kbd> 切換人物</span>
        </footer>
      </section>
      <section class="cv-stage" aria-label="${esc(rawNode.name)}的立繪">
        <span class="cv-stage__numeral" aria-hidden="true">${indexLabel}</span>
        <figure class="cv-stage__figure">
          <svg class="cv-stage__backdrop" viewBox="0 0 900 720" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
            <g fill="none" stroke="currentColor" stroke-linecap="round">
              <circle cx="450" cy="360" r="330" stroke-width="1.2" opacity="0.30"/>
              <circle cx="450" cy="360" r="292" stroke-width="1" opacity="0.24" stroke-dasharray="2 10"/>
              <circle cx="450" cy="360" r="222" stroke-width="1" opacity="0.16"/>
              <circle cx="450" cy="360" r="152" stroke-width="1" opacity="0.14" stroke-dasharray="44 14 6 14"/>
              <path d="M700 -40 A420 420 0 0 1 940 380" stroke-width="1.6" opacity="0.30"/>
              <path d="M-80 420 A360 360 0 0 0 260 800" stroke-width="1.4" opacity="0.28"/>
              <path d="M120 -60 A380 380 0 0 0 -40 300" stroke-width="1" opacity="0.18" stroke-dasharray="3 9"/>
              <ellipse cx="450" cy="380" rx="392" ry="150" transform="rotate(-18 450 380)" opacity="0.20" stroke-width="1"/>
              <ellipse cx="450" cy="380" rx="356" ry="116" transform="rotate(24 450 380)" opacity="0.14" stroke-width="1" stroke-dasharray="1 8"/>
              <g stroke-dasharray="3 7" opacity="0.26">
                <line x1="450" y1="360" x2="450" y2="-40"/>
                <line x1="450" y1="360" x2="820" y2="120"/>
                <line x1="450" y1="360" x2="900" y2="420"/>
                <line x1="450" y1="360" x2="760" y2="740"/>
                <line x1="450" y1="360" x2="140" y2="740"/>
                <line x1="450" y1="360" x2="-20" y2="430"/>
                <line x1="450" y1="360" x2="90" y2="130"/>
              </g>
              <circle cx="770" cy="170" r="14" opacity="0.32"/>
              <circle cx="770" cy="170" r="5" fill="currentColor" stroke="none" opacity="0.62"/>
              <circle cx="165" cy="560" r="11" opacity="0.28"/>
              <circle cx="165" cy="560" r="4" fill="currentColor" stroke="none" opacity="0.52"/>
              <circle cx="712" cy="592" r="3" fill="currentColor" stroke="none" opacity="0.48"/>
              <circle cx="262" cy="148" r="2.5" fill="currentColor" stroke="none" opacity="0.48"/>
              <circle cx="622" cy="640" r="2" fill="currentColor" stroke="none" opacity="0.4"/>
              <circle cx="336" cy="96" r="2" fill="currentColor" stroke="none" opacity="0.4"/>
              <path d="M822 250 l4 12 12 4 -12 4 -4 12 -4 -12 -12 -4 12 -4 z" fill="currentColor" stroke="none" opacity="0.55"/>
              <path d="M142 322 l3 8 8 3 -8 3 -3 8 -3 -8 -8 -3 8 -3 z" fill="currentColor" stroke="none" opacity="0.38"/>
              <path d="M676 92 l2.5 7 7 2.5 -7 2.5 -2.5 7 -2.5 -7 -7 -2.5 7 -2.5 z" fill="currentColor" stroke="none" opacity="0.45"/>
            </g>
          </svg>
          <div class="cv-stage__frame">
            ${visualHtml}
          </div>
        </figure>
        <nav class="cv-ring" aria-label="同陣營人物切換">
          <button class="cv-ring__nav cv-ring__nav--up" type="button" data-character-id="${esc(prev.id)}" aria-label="上一位：${esc(prev.name)}" title="上一位：${esc(prev.name)}">${icon("expand_more")}</button>
          <ol class="cv-ring__list">${rosterHtml}</ol>
          <button class="cv-ring__nav" type="button" data-character-id="${esc(next.id)}" aria-label="下一位：${esc(next.name)}" title="下一位：${esc(next.name)}">${icon("expand_more")}</button>
          <span class="cv-ring__count">${indexLabel} / ${totalLabel}</span>
        </nav>
        ${abilityPanelHtml(rawNode.stats)}
      </section>
    </div>`;

    commitCharacterRender(view, {
        html,
        id: rawNode.id,
        kind: "detail",
        yearKey: state.characterYearKey,
        visible,
        instant: Boolean(options.instant),
        nodes,
    });
}

/** @returns {HTMLElement | null} */
function relationsFilterMenu() {
    const menu = dom.characterView.querySelector(
        ".cv-relations__filter-menu",
    );
    return menu instanceof HTMLElement ? menu : null;
}

/**
 * @param {boolean} open
 * @param {boolean} [focusActive]
 */
function setRelationsFilterMenuOpen(open, focusActive = false) {
    const menu = relationsFilterMenu();
    const trigger = dom.characterView.querySelector(
        "[data-relations-filter-trigger]",
    );
    if (!menu || !(trigger instanceof HTMLElement)) return;
    menu.hidden = !open;
    trigger.setAttribute("aria-expanded", String(open));
    if (open && focusActive) {
        const active = menu.querySelector(
            ".cv-relations__filter-option.active",
        );
        if (active instanceof HTMLElement) {
            active.focus({ preventScroll: true });
        }
    }
}

export function initCharacterView() {
    dom.characterView.addEventListener("click", (event) => {
        if (!(event.target instanceof Element)) return;
        const backButton = /** @type {HTMLElement | null} */ (
            event.target.closest("[data-character-back]")
        );
        if (backButton) {
            state.characterId = null;
            renderCharacterView();
            return;
        }
        const filterTrigger = /** @type {HTMLElement | null} */ (
            event.target.closest("[data-relations-filter-trigger]")
        );
        if (filterTrigger) {
            const menu = relationsFilterMenu();
            if (menu) setRelationsFilterMenuOpen(menu.hidden === true);
            return;
        }
        const filterOption = /** @type {HTMLElement | null} */ (
            event.target.closest("[data-relations-filter-option]")
        );
        if (filterOption) {
            relationsPanelState.faction = filterOption.dataset.factionId ?? "";
            renderCharacterView({ instant: true });
            return;
        }
        const abilityToggle = /** @type {HTMLElement | null} */ (
            event.target.closest("[data-ability-toggle]")
        );
        if (abilityToggle) {
            const panel = abilityToggle.closest(".cv-ability");
            abilityPanelState.collapsed = !abilityPanelState.collapsed;
            const collapsed = abilityPanelState.collapsed;
            abilityToggle.setAttribute("aria-expanded", String(!collapsed));
            abilityToggle.setAttribute(
                "title",
                collapsed ? "展開戰力數值" : "收合戰力數值",
            );
            if (panel) animateAbilityPanel(panel, collapsed);
            return;
        }
        const relationsToggle = /** @type {HTMLElement | null} */ (
            event.target.closest("[data-relations-toggle]")
        );
        if (relationsToggle) {
            relationsPanelState.collapsed = !relationsPanelState.collapsed;
            renderCharacterView({ instant: true });
            return;
        }
        const yearButton = /** @type {HTMLElement | null} */ (
            event.target.closest("[data-character-year]")
        );
        if (yearButton?.dataset.characterYear) {
            if (state.characterYearKey === yearButton.dataset.characterYear) {
                return;
            }
            state.characterYearKey = yearButton.dataset.characterYear;
            renderCharacterView();
            return;
        }
        const button = /** @type {HTMLElement | null} */ (
            event.target.closest("[data-character-id]")
        );
        if (!button?.dataset.characterId) return;
        setCharacter(button.dataset.characterId);
    });
    dom.characterView.addEventListener("keydown", (event) => {
        if (!(event.target instanceof Element)) return;
        const menu = relationsFilterMenu();
        if (!menu) return;
        const trigger = dom.characterView.querySelector(
            "[data-relations-filter-trigger]",
        );
        if (event.key === "Escape" && !menu.hidden) {
            event.preventDefault();
            event.stopPropagation();
            setRelationsFilterMenuOpen(false);
            if (trigger instanceof HTMLElement) trigger.focus();
            return;
        }
        if (event.target === trigger) {
            if (event.key === "ArrowDown" || event.key === "ArrowUp") {
                event.preventDefault();
                setRelationsFilterMenuOpen(true, true);
            }
            return;
        }
        if (
            !(event.target instanceof HTMLElement) ||
            !event.target.matches("[data-relations-filter-option]") ||
            !["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)
        ) {
            return;
        }
        const options = Array.from(
            menu.querySelectorAll("[data-relations-filter-option]"),
        ).filter((item) => item instanceof HTMLElement);
        if (!options.length) return;
        const currentIndex = options.indexOf(event.target);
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
    dom.characterView.addEventListener("focusout", (event) => {
        const menu = relationsFilterMenu();
        if (!menu || menu.hidden) return;
        const wrap = menu.closest(".cv-relations__filter-wrap");
        const next = event.relatedTarget;
        if (next instanceof Node && wrap?.contains(next)) return;
        setRelationsFilterMenuOpen(false);
    });
    document.addEventListener("pointerdown", (event) => {
        const menu = relationsFilterMenu();
        if (!menu || menu.hidden) return;
        const wrap = menu.closest(".cv-relations__filter-wrap");
        if (event.target instanceof Node && wrap?.contains(event.target)) {
            return;
        }
        setRelationsFilterMenuOpen(false);
    });
}
