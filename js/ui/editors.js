/**
 * Edit dialogs for nodes, edges, panels, factions, races, and years.
 * Each editor builds its form HTML, validates input in `onApply`, and commits
 * the change through `model` + `applyDoc`.
 */
import {
    AVATAR_IMAGE_BASE,
    FULL_BODY_IMAGE_BASE,
    MAP_H,
    MAP_W,
    RELATION_TYPES,
    RELATION_TYPE_LABELS,
    isRelationType,
} from "../core/constants.js";
import { openEditor, closeEditor, openImagePreview } from "./dialogs.js";
import {
    imageFieldValue,
    inputField,
    normalizeHex,
    optionalNumber,
    requiredImageUrl,
    requiredNumber,
    requiredText,
    resolveImageUrl,
    selectField,
    textareaField,
} from "./forms.js";
import { esc } from "../core/html.js";
import { icon } from "../core/icons.js";
import * as model from "../data/model.js";
import { showToast } from "./render.js";
import { state } from "../core/state.js";
import { applyDoc } from "../data/store.js";
import { deleteNodeWithConfirm } from "./actions.js";

/** @typedef {import("../core/types.js").CharacterImageSet} CharacterImageSet */
/** @typedef {import("../core/types.js").CharacterNode} CharacterNode */
/** @typedef {import("../core/types.js").CharacterStatus} CharacterStatus */
/** @typedef {import("../core/types.js").CharacterYearChange} CharacterYearChange */
/** @typedef {import("../core/types.js").EdgeChange} EdgeChange */
/** @typedef {import("../core/types.js").Faction} Faction */
/** @typedef {import("../core/types.js").KingdomDocument} KingdomDocument */
/** @typedef {import("../core/types.js").Panel} Panel */
/** @typedef {import("../core/types.js").Race} Race */
/** @typedef {import("../core/types.js").RelationEdge} RelationEdge */
/** @typedef {import("../core/types.js").StoryYear} StoryYear */

/* --------------------------- Year timeline helpers ------------------------- */

/**
 * @param {string} cardId
 * @param {string} field
 * @returns {string}
 */
function timelineFieldName(cardId, field) {
    return `cp_${cardId}_${field}`;
}

let timelineCardSeq = 0;

/** @returns {string} */
function nextCardId() {
    timelineCardSeq += 1;
    return `c${timelineCardSeq}`;
}

/** @type {Record<CharacterStatus, string>} */
const STATUS_LABELS = {
    present: "在世",
    unborn: "尚未出生",
    dead: "已故（地圖不顯示）",
    hidden: "此年未登場",
};

/**
 * @param {KingdomDocument} doc
 * @returns {Map<string, number>}
 */
function yearOrderOf(doc) {
    return new Map(
        (doc.years ?? []).map((year, index) => [year.id, index]),
    );
}

/**
 * Rebuilds every timeline card's year <select> from the current document
 * years while keeping the selected value, then sorts cards chronologically.
 * Used by the edge editor.
 * @param {HTMLFormElement} form
 * @param {KingdomDocument} doc
 */
function refreshTimelineYears(form, doc) {
    const years = doc.years ?? [];
    form.querySelectorAll("[data-timeline-from]").forEach((element) => {
        if (!(element instanceof HTMLSelectElement)) return;
        const selected = element.value;
        element.innerHTML = years
            .map(
                (year) =>
                    `<option value="${esc(year.id)}">${esc(model.yearLabelShort(year))}</option>`,
            )
            .join("");
        if (years.some((year) => year.id === selected)) {
            element.value = selected;
        }
    });
    sortTimelineCards(form, doc);
}

/**
 * @param {HTMLFormElement} form
 * @param {KingdomDocument} doc
 */
function sortTimelineCards(form, doc) {
    const container = form.querySelector(".timeline-cards");
    if (!(container instanceof HTMLElement)) return;
    const order = yearOrderOf(doc);
    const cards = Array.from(
        container.querySelectorAll("[data-timeline-card]"),
    );
    cards.sort((a, b) => {
        const aSelect = a.querySelector("[data-timeline-from]");
        const bSelect = b.querySelector("[data-timeline-from]");
        const aId = aSelect instanceof HTMLSelectElement ? aSelect.value : "";
        const bId = bSelect instanceof HTMLSelectElement ? bSelect.value : "";
        return (
            (order.get(aId) ?? Number.MAX_SAFE_INTEGER) -
            (order.get(bId) ?? Number.MAX_SAFE_INTEGER)
        );
    });
    for (const card of cards) container.appendChild(card);
}

/**
 * @param {KingdomDocument} doc
 * @param {HTMLFormElement} form
 * @returns {string | null}
 */
function nextUnusedYearId(doc, form) {
    const used = new Set(
        Array.from(form.querySelectorAll("[data-timeline-from]"))
            .map((element) =>
                element instanceof HTMLSelectElement ? element.value : "",
            )
            .filter(Boolean),
    );
    const years = doc.years ?? [];
    const activeIndex = years.findIndex(
        (year) => year.id === state.graphYearId,
    );
    const start = Math.max(activeIndex, 0);
    const ordered = [...years.slice(start), ...years.slice(0, start)];
    return ordered.find((year) => !used.has(year.id))?.id ?? null;
}

/**
 * @param {HTMLFormElement} form
 * @param {KingdomDocument} doc
 */
function syncTimelineChrome(form, doc) {
    const cardCount = form.querySelectorAll("[data-timeline-card]").length;
    const empty = form.querySelector("#timeline-empty");
    if (empty instanceof HTMLElement) empty.hidden = cardCount > 0;
    const addButton = /** @type {HTMLButtonElement | null} */ (
        form.querySelector("#add-timeline-btn")
    );
    if (addButton) {
        const hasUnused = nextUnusedYearId(doc, form) !== null;
        addButton.disabled = !hasUnused;
        addButton.title = hasUnused ? "" : "所有年份都已經有變更點了";
    }
}

/**
 * @param {HTMLFormElement} form
 * @param {string} name
 * @returns {{ value: number | undefined, invalid: boolean }}
 */
function readIntegerField(form, name) {
    const input = /** @type {HTMLInputElement | null} */ (
        form.querySelector(`[name="${name}"]`)
    );
    const raw = input?.value.trim() ?? "";
    if (raw === "") return { value: undefined, invalid: false };
    const value = Number(raw);
    return Number.isInteger(value)
        ? { value, invalid: false }
        : { value: undefined, invalid: true };
}

/**
 * @param {HTMLFormElement} form
 * @param {string} name
 * @returns {string}
 */
function formString(form, name) {
    const element = /** @type {HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement | null} */ (
        form.querySelector(`[name="${name}"]`)
    );
    return element ? element.value.trim() : "";
}

/**
 * Collapsible top-level editor section.
 * @param {string} title
 * @param {string} body
 * @param {{ open?: boolean }} [options]
 * @returns {string}
 */
function formSection(title, body, options = {}) {
    const open = options.open === false ? "" : " open";
    return `<details class="form-section"${open}>
      <summary class="form-section__title">
        <span>${esc(title)}</span>
        <span class="form-section__chevron" aria-hidden="true">${icon("expand_more")}</span>
      </summary>
      <div class="form-section__body">${body}</div>
    </details>`;
}

/**
 * Collapsible block nested inside a top-level editor section.
 * @param {string} title
 * @param {string} body
 * @param {{ open?: boolean }} [options]
 * @returns {string}
 */
function formSubsection(title, body, options = {}) {
    const open = options.open === false ? "" : " open";
    return `<details class="form-subsection"${open}>
      <summary class="form-subsection__title">
        <span>${esc(title)}</span>
        <span class="form-section__chevron" aria-hidden="true">${icon("expand_more")}</span>
      </summary>
      <div class="form-subsection__body">${body}</div>
    </details>`;
}

/* ------------------------------- Node editor ------------------------------ */

const NODE_CHANGES_HINT =
    "以年份為主體：每筆可選擇全域年份或自訂年號／年份，陣營需明確選擇；年齡、身分與介紹留空時沿用前一個設定。清單中離目前全域年份最近的一筆會自動標記為「預設」，作為其他年份的底稿；切換全域年份時「預設」也會跟著移動。種族、姓名與座標不隨年份改變。";

const NODE_IMAGES_HINT =
    "圖片與年份變動分開管理：每組自行填寫年份與大頭貼／全身照。某年份沒有圖片時，使用離該年最近的一組，距離相同時取較新的那組。只填檔名時，大頭貼自動補上 ./public/character/avatar/，全身照（三視圖）補上 ./public/character/full_body/；外部圖片請填完整網址（https://…）；留空則該欄不顯示圖片。";

/**
 * @param {string} cardId
 * @param {string} field
 * @returns {string}
 */
function changeFieldName(cardId, field) {
    return `ch_${cardId}_${field}`;
}

/**
 * @param {string} cardId
 * @param {string} field
 * @returns {string}
 */
function imageSetFieldName(cardId, field) {
    return `im_${cardId}_${field}`;
}

/**
 * @param {KingdomDocument} doc
 * @param {string} selectedValue
 * @returns {string}
 */
function yearSourceOptions(doc, selectedValue) {
    return [
        `<option value="custom"${selectedValue === "custom" ? " selected" : ""}>自訂年份</option>`,
        ...(doc.years ?? []).map(
            (year) =>
                `<option value="${esc(year.id)}"${year.id === selectedValue ? " selected" : ""}>全域：${esc(model.yearLabelFull(year))}</option>`,
        ),
    ].join("");
}

/**
 * Shared year picker header for change cards and image cards.
 * @param {(name: string) => string} fieldName
 * @param {KingdomDocument} doc
 * @param {{ era: string, year: number, globalYearId?: string }} data
 * @returns {string}
 */
function yearSourceHeadHtml(fieldName, doc, data) {
    const source = data.globalYearId ? data.globalYearId : "custom";
    const custom = source === "custom";
    return `<label class="timeline-card__from">年份
          <select name="${fieldName("source")}" data-year-source aria-label="年份來源">${yearSourceOptions(doc, source)}</select>
        </label>
        <span class="timeline-card__custom-year" data-custom-year-fields${custom ? "" : " hidden"}>
          <input name="${fieldName("era")}" data-year-era value="${esc(data.era)}" placeholder="年號" aria-label="年號"${custom ? "" : " disabled"}>
          <input name="${fieldName("year")}" data-year-number type="number" step="1" value="${esc(data.year)}" placeholder="年份" aria-label="年份"${custom ? "" : " disabled"}>
        </span>
        <span class="timeline-card__badge" data-default-badge hidden>預設</span>`;
}

/**
 * @param {string} cardId
 * @param {KingdomDocument} doc
 * @param {CharacterYearChange} data
 * @param {[string, string][]} factions
 * @returns {string}
 */
function changeCardHtml(cardId, doc, data, factions) {
    /** @param {string} name */
    const field = (name) => changeFieldName(cardId, name);
    const hiddenValue =
        data.hidden === true
            ? "hidden"
            : data.hidden === false
              ? "shown"
              : "";
    return `<div class="timeline-card change-card" data-change-card data-card-id="${esc(cardId)}" data-entry-id="${esc(data.id)}">
      <div class="timeline-card__head">
        ${yearSourceHeadHtml(field, doc, data)}
        <button class="btn small danger" type="button" data-remove-change>移除</button>
      </div>
      <div class="form-grid">
        ${inputField("年齡覆寫（選填）", field("age"), data.age ?? "", { placeholder: "留空沿用前一個設定或出生年" })}
        ${inputField("身分／職稱", field("role"), data.role ?? "", { placeholder: "留空沿用前一個設定" })}
        ${selectField("所屬陣營", field("faction"), data.faction ?? "", factions, true)}
        ${textareaField("人物介紹", field("note"), data.note ?? "", { full: true, rows: 3 })}
        <div class="form-field">
          <label for="f_${field("hidden")}">出現狀態</label>
          <select id="f_${field("hidden")}" name="${field("hidden")}">
            <option value=""${hiddenValue === "" ? " selected" : ""}>沿用前一個設定</option>
            <option value="hidden"${hiddenValue === "hidden" ? " selected" : ""}>自此年起不出現</option>
            <option value="shown"${hiddenValue === "shown" ? " selected" : ""}>自此年起恢復出現</option>
          </select>
        </div>
        <div class="form-field timeline-card__actions">
          <button class="btn small" type="button" data-preview-change="${esc(cardId)}">預覽此年份照片</button>
        </div>
      </div>
    </div>`;
}

/**
 * @param {string} cardId
 * @param {KingdomDocument} doc
 * @param {CharacterImageSet} data
 * @returns {string}
 */
function imageCardHtml(cardId, doc, data) {
    /** @param {string} name */
    const field = (name) => imageSetFieldName(cardId, name);
    return `<div class="timeline-card image-card" data-image-card data-card-id="${esc(cardId)}" data-entry-id="${esc(data.id)}">
      <div class="timeline-card__head">
        ${yearSourceHeadHtml(field, doc, data)}
        <button class="btn small danger" type="button" data-remove-image>移除</button>
      </div>
      <div class="form-grid">
        ${inputField("大頭貼", field("imageUrl"), imageFieldValue(data.image, AVATAR_IMAGE_BASE), { full: true, placeholder: "例如：tim-1827.webp" })}
        ${inputField("全身照（三視圖）", field("fullBodyUrl"), imageFieldValue(data.fullBodyImage, FULL_BODY_IMAGE_BASE), { full: true, placeholder: "例如：tim-1827.png" })}
        <div class="form-field timeline-card__actions">
          <button class="btn small" type="button" data-preview-image="${esc(cardId)}">預覽此年份照片</button>
        </div>
      </div>
    </div>`;
}

/**
 * @param {Element} card
 */
function syncYearSourceFields(card) {
    const select = card.querySelector("[data-year-source]");
    if (!(select instanceof HTMLSelectElement)) return;
    const custom = select.value === "custom";
    const wrap = card.querySelector("[data-custom-year-fields]");
    if (wrap instanceof HTMLElement) wrap.hidden = !custom;
    card.querySelectorAll("[data-custom-year-fields] input").forEach((input) => {
        if (input instanceof HTMLInputElement) input.disabled = !custom;
    });
}

/**
 * Reads the effective year of a change or image card. Linked global years
 * resolve to the current document year; custom years matching a global year
 * are linked automatically.
 * @param {Element} card
 * @param {KingdomDocument} doc
 * @returns {{ era: string, year: number, globalYearId?: string } | null}
 */
function readCardYear(card, doc) {
    const select = card.querySelector("[data-year-source]");
    const source =
        select instanceof HTMLSelectElement ? select.value : "custom";
    if (source !== "custom") {
        const global = model.activeYearOf(doc, source);
        if (global) {
            return {
                era: String(global.era).trim(),
                year: global.year,
                globalYearId: global.id,
            };
        }
    }
    const eraInput = card.querySelector("[data-year-era]");
    const yearInput = card.querySelector("[data-year-number]");
    const era = eraInput instanceof HTMLInputElement ? eraInput.value.trim() : "";
    const raw = yearInput instanceof HTMLInputElement ? yearInput.value.trim() : "";
    const year = Number(raw);
    if (!era || raw === "" || !Number.isInteger(year)) return null;
    const match = model.globalYearOf(doc, { era, year });
    return match
        ? {
              era: String(match.era).trim(),
              year: match.year,
              globalYearId: match.id,
          }
        : { era, year };
}

/**
 * @param {CharacterYearChange} entry
 * @param {KingdomDocument} doc
 * @returns {{ era: string, year: number, globalYearId?: string }}
 */
function changeYearData(entry, doc) {
    const linked = entry.globalYearId
        ? model.activeYearOf(doc, entry.globalYearId)
        : model.globalYearOf(doc, entry);
    if (linked) {
        return {
            era: String(linked.era).trim(),
            year: linked.year,
            globalYearId: linked.id,
        };
    }
    return { era: entry.era, year: entry.year };
}

/**
 * @param {CharacterImageSet} entry
 * @param {KingdomDocument} doc
 * @returns {{ era: string, year: number, globalYearId?: string }}
 */
function imageYearData(entry, doc) {
    const linked = entry.globalYearId
        ? model.activeYearOf(doc, entry.globalYearId)
        : model.globalYearOf(doc, entry);
    if (linked) {
        return {
            era: String(linked.era).trim(),
            year: linked.year,
            globalYearId: linked.id,
        };
    }
    return { era: entry.era, year: entry.year };
}

/**
 * @param {HTMLElement | null} container
 * @param {KingdomDocument} doc
 */
function sortNodeCards(container, doc) {
    if (!container) return;
    const cards = Array.from(container.children);
    /** @param {Element} card */
    const yearOf = (card) => {
        const year = readCardYear(card, doc);
        return year ? year.year : Number.MAX_SAFE_INTEGER;
    };
    cards.sort((a, b) => yearOf(a) - yearOf(b));
    for (const card of cards) container.appendChild(card);
}

/**
 * Marks the card nearest the current graph global year as the default.
 * @param {HTMLFormElement} form
 * @param {KingdomDocument} doc
 * @param {string} selector
 */
function markDefaultCards(form, doc, selector) {
    const cards = Array.from(form.querySelectorAll(selector)).filter(
        (element) => element instanceof HTMLElement,
    );
    const active =
        model.activeYearOf(doc, state.graphYearId) ?? doc.years?.[0];
    /** @type {Element | null} */
    let best = null;
    let bestDistance = Infinity;
    let bestYear = Infinity;
    for (const card of cards) {
        const year = readCardYear(card, doc);
        if (!year) continue;
        const distance = active ? Math.abs(year.year - active.year) : 0;
        if (
            distance < bestDistance ||
            (distance === bestDistance && year.year < bestYear)
        ) {
            best = card;
            bestDistance = distance;
            bestYear = year.year;
        }
    }
    for (const card of cards) {
        const isDefault = card === best;
        card.classList.toggle("is-default", isDefault);
        const badge = card.querySelector("[data-default-badge]");
        if (badge instanceof HTMLElement) badge.hidden = !isDefault;
    }
}

/**
 * @param {HTMLFormElement} form
 * @param {KingdomDocument} doc
 */
function syncNodeYearChrome(form, doc) {
    const changeCount = form.querySelectorAll("[data-change-card]").length;
    const changeEmpty = form.querySelector("#change-empty");
    if (changeEmpty instanceof HTMLElement) changeEmpty.hidden = changeCount > 0;
    const imageCount = form.querySelectorAll("[data-image-card]").length;
    const imageEmpty = form.querySelector("#image-empty");
    if (imageEmpty instanceof HTMLElement) imageEmpty.hidden = imageCount > 0;
    markDefaultCards(form, doc, "[data-change-card]");
    markDefaultCards(form, doc, "[data-image-card]");
}

/**
 * Rebuilds year-source selects after the global year list changes.
 * @param {HTMLFormElement} form
 * @param {KingdomDocument} doc
 */
function refreshNodeYearSources(form, doc) {
    form.querySelectorAll("[data-year-source]").forEach((element) => {
        if (!(element instanceof HTMLSelectElement)) return;
        const card = element.closest("[data-change-card], [data-image-card]");
        if (!(card instanceof HTMLElement)) return;
        const previous = element.value;
        const keep =
            previous !== "custom" && model.activeYearOf(doc, previous)
                ? previous
                : "custom";
        element.innerHTML = yearSourceOptions(doc, keep);
        element.value = keep;
        syncYearSourceFields(card);
    });
}

/**
 * @param {string} prefix
 * @param {string[]} used
 * @returns {string}
 */
function nextEntryId(prefix, used) {
    return model.uniqueId(prefix, used);
}

/**
 * @param {HTMLFormElement} form
 * @param {string} attr
 * @param {string} entryAttr
 * @returns {string[]}
 */
function cardEntryIds(form, attr, entryAttr) {
    return Array.from(form.querySelectorAll(attr))
        .map((card) =>
            card instanceof HTMLElement ? (card.dataset[entryAttr] ?? "") : "",
        )
        .filter(Boolean);
}

/**
 * @param {string} raw
 * @param {string} label
 * @param {string} base
 * @returns {string}
 */
function resolveCardImage(raw, label, base) {
    if (!raw.trim()) return "";
    const fd = new FormData();
    fd.set("value", raw);
    return requiredImageUrl(fd, "value", label, base);
}

/**
 * Parses change cards. In strict mode throws on the first problem; otherwise
 * skips invalid cards so live previews keep working while editing.
 * @param {HTMLFormElement} form
 * @param {KingdomDocument} doc
 * @param {boolean} strict
 * @returns {CharacterYearChange[]}
 */
function readNodeChangeCards(form, doc, strict) {
    /** @type {CharacterYearChange[]} */
    const changes = [];
    const seenYears = new Set();
    for (const card of form.querySelectorAll("[data-change-card]")) {
        if (!(card instanceof HTMLElement)) continue;
        const cardId = card.dataset.cardId ?? "";
        const entryId = card.dataset.entryId || cardId;
        /** @param {string} name */
        const field = (name) => formString(form, changeFieldName(cardId, name));
        const year = readCardYear(card, doc);
        if (!year) {
            if (strict) throw new Error("年份變動需要完整的年號與整數年份");
            continue;
        }
        const label = `${year.era}${year.year}年`;
        if (seenYears.has(year.year)) {
            if (strict) throw new Error(`年份「${label}」重複`);
            continue;
        }
        const faction = field("faction");
        if (!faction) {
            if (strict) throw new Error(`「${label}」的年份變動需要選擇陣營`);
            continue;
        }
        seenYears.add(year.year);
        /** @type {CharacterYearChange} */
        const entry = {
            id: entryId,
            era: year.era,
            year: year.year,
            faction,
        };
        if (year.globalYearId) entry.globalYearId = year.globalYearId;
        const age = field("age");
        if (age) entry.age = age;
        const role = field("role");
        if (role) entry.role = role;
        const note = field("note");
        if (note) entry.note = note;
        const hidden = field("hidden");
        if (hidden === "hidden") entry.hidden = true;
        else if (hidden === "shown") entry.hidden = false;
        changes.push(entry);
    }
    if (strict && changes.length === 0) {
        throw new Error("至少需要一筆年份變動");
    }
    return changes.sort((a, b) => a.year - b.year);
}

/**
 * @param {HTMLFormElement} form
 * @param {KingdomDocument} doc
 * @param {boolean} strict
 * @returns {CharacterImageSet[]}
 */
function readNodeImageCards(form, doc, strict) {
    /** @type {CharacterImageSet[]} */
    const images = [];
    const seenYears = new Set();
    for (const card of form.querySelectorAll("[data-image-card]")) {
        if (!(card instanceof HTMLElement)) continue;
        const cardId = card.dataset.cardId ?? "";
        const entryId = card.dataset.entryId || cardId;
        /** @param {string} name */
        const field = (name) => formString(form, imageSetFieldName(cardId, name));
        const rawImage = field("imageUrl");
        const rawFullBody = field("fullBodyUrl");
        if (!rawImage && !rawFullBody) continue;
        const year = readCardYear(card, doc);
        if (!year) {
            if (strict) throw new Error("圖片需要完整的年號與整數年份");
            continue;
        }
        const label = `${year.era}${year.year}年`;
        if (seenYears.has(year.year)) {
            if (strict) throw new Error(`圖片年份「${label}」重複`);
            continue;
        }
        let image = "";
        let fullBodyImage = "";
        try {
            image = resolveCardImage(rawImage, `大頭貼（${label}）`, AVATAR_IMAGE_BASE);
            fullBodyImage = resolveCardImage(
                rawFullBody,
                `全身照（${label}）`,
                FULL_BODY_IMAGE_BASE,
            );
        } catch (error) {
            if (strict) throw error;
            continue;
        }
        if (!image && !fullBodyImage) continue;
        seenYears.add(year.year);
        /** @type {CharacterImageSet} */
        const entry = { id: entryId, era: year.era, year: year.year };
        if (year.globalYearId) entry.globalYearId = year.globalYearId;
        if (image) entry.image = image;
        if (fullBodyImage) entry.fullBodyImage = fullBodyImage;
        images.push(entry);
    }
    return images.sort((a, b) => a.year - b.year);
}

/**
 * Builds a preview node from the unsaved form state so the per-year table and
 * photo previews update live.
 * @param {HTMLFormElement} form
 * @param {CharacterNode | null} rawNode
 * @param {KingdomDocument} doc
 * @returns {{ node: CharacterNode | null, error: string | null }}
 */
function previewNodeFromForm(form, rawNode, doc) {
    const birth = readIntegerField(form, "birthYear");
    const death = readIntegerField(form, "deathYear");
    if (birth.invalid || death.invalid) {
        return { node: null, error: "出生年與卒年必須是整數" };
    }
    if (
        birth.value !== undefined &&
        death.value !== undefined &&
        death.value < birth.value
    ) {
        return { node: null, error: "卒年不可早於出生年" };
    }
    const changes = readNodeChangeCards(form, doc, false);
    const images = readNodeImageCards(form, doc, false);
    /** @type {CharacterNode} */
    const node = {
        id: rawNode?.id ?? "",
        name: formString(form, "name") || "（未命名）",
        race: formString(form, "race") || rawNode?.race || "",
        x: 0,
        y: 0,
        changes,
    };
    if (images.length > 0) node.images = images;
    if (birth.value !== undefined) node.birthYear = birth.value;
    if (death.value !== undefined) node.deathYear = death.value;
    return { node, error: null };
}

/**
 * @param {KingdomDocument} doc
 * @param {CharacterNode} previewNode
 * @param {{ era: string, year: number }} activeYear
 * @returns {{ era: string, year: number }[]}
 */
function previewYearsFor(doc, previewNode, activeYear) {
    /** @type {Map<string, { era: string, year: number }>} */
    const years = new Map();
    /** @param {{ era: string, year: number }} year */
    const add = (year) => {
        const value = { era: String(year.era).trim(), year: year.year };
        years.set(model.yearKeyOf(value), value);
    };
    for (const year of doc.years ?? []) add(year);
    for (const entry of previewNode.changes) add(entry);
    for (const entry of previewNode.images ?? []) add(entry);
    if (years.size === 0) add(activeYear);
    return [...years.values()].sort(
        (a, b) => a.year - b.year || a.era.localeCompare(b.era),
    );
}

/**
 * @param {HTMLFormElement} form
 * @param {CharacterNode | null} rawNode
 * @param {KingdomDocument} doc
 */
function renderNodeYearPreview(form, rawNode, doc) {
    const tbody = form.querySelector("#node-year-preview-body");
    const hint = form.querySelector("#node-life-hint");
    if (!(tbody instanceof HTMLElement)) return;
    syncNodeYearChrome(form, doc);
    const activeYear =
        model.activeYearOf(doc, state.graphYearId) ?? doc.years?.[0];
    const parsed = previewNodeFromForm(form, rawNode, doc);
    const previewNode = parsed.node;
    if (!previewNode) {
        tbody.innerHTML = `<tr><td colspan="6">${esc(parsed.error ?? "設定格式錯誤")}</td></tr>`;
        if (hint instanceof HTMLElement) hint.textContent = parsed.error ?? "";
        return;
    }
    if (hint instanceof HTMLElement) {
        if (!activeYear) {
            hint.textContent = "";
        } else {
            const resolved = model.resolveNodeAtYear(
                previewNode,
                activeYear,
                activeYear,
            );
            const showsAge =
                resolved.status === "present" ||
                resolved.status === "hidden";
            hint.textContent = `目前全域年份 ${model.yearLabelFull(activeYear)}：${STATUS_LABELS[resolved.status]}${showsAge && resolved.age ? ` · 年齡 ${resolved.age}` : ""}。未填出生年不會自動換算年齡或隱藏人物。`;
        }
    }
    const rows = previewYearsFor(doc, previewNode, activeYear ?? {
        era: "",
        year: 0,
    });
    tbody.innerHTML = rows
        .map((year) => {
            const reference = activeYear ?? year;
            const resolved = model.resolveNodeAtYear(
                previewNode,
                year,
                reference,
            );
            const status = resolved.status;
            const age =
                status === "present" || status === "hidden"
                    ? resolved.age
                    : "";
            const faction =
                doc.factions.find(
                    (item) => item.id === resolved.node.faction,
                )?.name ?? resolved.node.faction ?? "";
            const global = model.isGlobalYear(doc, year);
            const active =
                Boolean(activeYear) &&
                String(activeYear?.era).trim() === year.era &&
                activeYear?.year === year.year;
            return `<tr${active ? ' class="is-active-year"' : ""}>
              <th scope="row" title="${esc(model.yearLabelFull(year))}">${esc(model.yearLabelShort(year))}</th>
              <td><span class="year-kind-badge${global ? " is-global" : ""}">${global ? "全域" : "自訂"}</span></td>
              <td>${esc(STATUS_LABELS[status])}</td>
              <td>${esc(age || "—")}</td>
              <td>${esc(faction || "—")}</td>
              <td>${esc(resolved.node.role || "—")}</td>
            </tr>`;
        })
        .join("");
}

/**
 * @param {HTMLFormElement} form
 * @param {HTMLElement} card
 * @param {CharacterNode | null} rawNode
 * @param {KingdomDocument} doc
 */
function previewChangeImages(form, card, rawNode, doc) {
    const parsed = previewNodeFromForm(form, rawNode, doc);
    if (!parsed.node) {
        showToast(parsed.error ?? "無法預覽照片");
        return;
    }
    const year = readCardYear(card, doc);
    if (!year) {
        showToast("請先填寫完整的年份");
        return;
    }
    const reference =
        model.activeYearOf(doc, state.graphYearId) ?? doc.years?.[0] ?? year;
    const resolved = model.resolveNodeAtYear(parsed.node, year, reference);
    openImagePreview({
        avatar: resolved.node.image ?? "",
        fullbody: resolved.node.fullBodyImage ?? "",
    });
}

/**
 * @param {HTMLFormElement} form
 * @param {HTMLElement} card
 * @param {CharacterNode | null} rawNode
 * @param {KingdomDocument} doc
 */
function previewImageCard(form, card, rawNode, doc) {
    const parsed = previewNodeFromForm(form, rawNode, doc);
    if (!parsed.node) {
        showToast(parsed.error ?? "無法預覽照片");
        return;
    }
    const year = readCardYear(card, doc);
    if (!year) {
        showToast("請先填寫完整的年份");
        return;
    }
    const reference =
        model.activeYearOf(doc, state.graphYearId) ?? doc.years?.[0] ?? year;
    const resolved = model.resolveNodeAtYear(parsed.node, year, reference);
    openImagePreview({
        avatar: resolved.node.image ?? "",
        fullbody: resolved.node.fullBodyImage ?? "",
    });
}

/**
 * Default year for a newly added card: the next unused global year near the
 * active one, otherwise a custom year after the latest used year.
 * @param {KingdomDocument} doc
 * @param {HTMLFormElement} form
 * @param {string} cardSelector
 * @returns {{ era: string, year: number, globalYearId?: string }}
 */
function defaultNewCardYear(doc, form, cardSelector) {
    const active =
        model.activeYearOf(doc, state.graphYearId) ?? doc.years?.[0];
    const usedIds = new Set();
    const usedNumbers = new Set();
    for (const card of form.querySelectorAll(cardSelector)) {
        const year = readCardYear(card, doc);
        if (!year) continue;
        usedNumbers.add(year.year);
        if (year.globalYearId) usedIds.add(year.globalYearId);
    }
    const years = doc.years ?? [];
    const start = Math.max(
        years.findIndex((year) => year.id === active?.id),
        0,
    );
    const ordered = [...years.slice(start), ...years.slice(0, start)];
    const unusedGlobal = ordered.find(
        (year) => !usedIds.has(year.id) && !usedNumbers.has(year.year),
    );
    if (unusedGlobal) {
        return {
            era: String(unusedGlobal.era).trim(),
            year: unusedGlobal.year,
            globalYearId: unusedGlobal.id,
        };
    }
    const baseYear = active?.year ?? years[0]?.year ?? 1827;
    let next = baseYear + 1;
    for (const number of usedNumbers) {
        if (number >= next) next = number + 1;
    }
    return { era: active?.era ?? years[0]?.era ?? "聖曆", year: next };
}

/**
 * Faction prefilled into a new change card: the nearest existing entry's
 * faction relative to the active global year, else the fallback faction.
 * @param {HTMLFormElement} form
 * @param {KingdomDocument} doc
 * @returns {string}
 */
function defaultNewCardFaction(form, doc) {
    const active =
        model.activeYearOf(doc, state.graphYearId) ?? doc.years?.[0];
    let best = "";
    let bestDistance = Infinity;
    for (const card of form.querySelectorAll("[data-change-card]")) {
        if (!(card instanceof HTMLElement)) continue;
        const year = readCardYear(card, doc);
        const faction = formString(
            form,
            changeFieldName(card.dataset.cardId ?? "", "faction"),
        );
        if (!year || !faction) continue;
        const distance = active ? Math.abs(year.year - active.year) : 0;
        if (distance < bestDistance) {
            best = faction;
            bestDistance = distance;
        }
    }
    return (
        best || doc.fallbacks?.faction || doc.factions[0]?.id || ""
    );
}

/**
 * @param {CharacterNode} node
 * @param {boolean} isNew
 */
export function openNodeEditor(node, isNew) {
    const doc = state.doc;
    if (!doc) return;
    /** @type {[string, string][]} */
    const factions = doc.factions.map((item) => [item.id, item.name]);
    /** @type {[string, string][]} */
    const races = doc.races.map((item) => [item.id, item.name]);
    const changeCardsHtml = (node.changes ?? [])
        .map((entry) =>
            changeCardHtml(
                nextCardId(),
                doc,
                { ...entry, ...changeYearData(entry, doc) },
                factions,
            ),
        )
        .join("");
    const imageCardsHtml = (node.images ?? [])
        .map((entry) =>
            imageCardHtml(nextCardId(), doc, {
                ...entry,
                ...imageYearData(entry, doc),
            }),
        )
        .join("");
    const html = `
    <p class="dialog__hint">修改會立即反映在圖面上。若修改識別碼，既有連線也會同步更新。</p>
    ${formSection(
        "基本資料",
        `<p class="dialog__hint">姓名與種族屬於永久設定，不隨年份切換；若劇情日後揭露不同種族，直接修改種族即可。</p>
      <div class="form-grid">
        ${inputField("識別碼", "id", node.id, { full: true })}
        ${inputField("姓名", "name", node.name)}
        ${selectField("種族", "race", node.race, races)}
        ${inputField("出生年", "birthYear", node.birthYear ?? "", { type: "number", step: 1, placeholder: "例如：1815；留空表示不詳" })}
        ${inputField("卒年", "deathYear", node.deathYear ?? "", { type: "number", step: 1, placeholder: "留空表示未設定；卒年之後不出現" })}
        <div class="form-field form-field--full">
          <span class="dialog__hint" id="node-life-hint"></span>
        </div>
      </div>`,
    )}
    ${formSection(
        "圖片",
        `<p class="dialog__hint">${NODE_IMAGES_HINT}</p>
      <p class="dialog__hint" id="image-empty">目前沒有圖片組，請新增一組。</p>
      <div class="timeline-cards" id="node-image-cards">${imageCardsHtml}</div>
      <div class="form-field--full timeline-section__actions">
        <button class="btn" type="button" id="add-image-btn">${icon("add")}新增圖片</button>
      </div>`,
    )}
    ${formSection(
        "各年份變動",
        `<p class="dialog__hint">${NODE_CHANGES_HINT}</p>
      <p class="dialog__hint" id="change-empty">目前沒有年份變動，請新增一筆。</p>
      <div class="timeline-cards" id="node-change-cards">${changeCardsHtml}</div>
      <div class="form-field--full timeline-section__actions">
        <button class="btn" type="button" id="add-change-btn">${icon("add")}新增年份變動</button>
        <button class="btn" type="button" id="open-add-year">${icon("add")}新增全域年份</button>
      </div>
      ${formSubsection(
          "各年份預覽",
          `<p class="dialog__hint">依年份變動與圖片設定即時推算各年份狀態；清單來自全域年份與自訂年份，並自動標記哪些年份屬於全域年份。</p>
      <div class="year-preview-wrap">
        <table class="year-preview-table">
          <thead>
            <tr><th scope="col">年份</th><th scope="col">類型</th><th scope="col">狀態</th><th scope="col">年齡</th><th scope="col">陣營</th><th scope="col">職稱</th></tr>
          </thead>
          <tbody id="node-year-preview-body"></tbody>
        </table>
      </div>`,
          { open: false },
      )}`,
    )}
    ${formSection(
        "關係圖",
        `<div class="form-grid">
          ${inputField("關係圖 X 座標", "x", node.x, { type: "number" })}
          ${inputField("關係圖 Y 座標", "y", node.y, { type: "number" })}
          ${inputField("地圖 X 座標", "mapX", node.mapX ?? "", { type: "number", min: 0, max: MAP_W })}
          ${inputField("地圖 Y 座標", "mapY", node.mapY ?? "", { type: "number", min: 0, max: MAP_H })}
          <div class="form-field form-field--full">
            <span class="dialog__hint map-coord-hint">世界地圖座標以地圖左上角為原點（X 0–${MAP_W}、Y 0–${MAP_H}）。兩個欄位都留空表示不顯示在世界地圖；也可以在「世界地圖」編輯模式從未定位人物清單點選後點擊地圖放置，或直接拖曳已定位的標記微調。</span>
          </div>
        </div>`,
        { open: false },
    )}`;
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
            form.querySelectorAll("[data-year-source]").forEach((select) => {
                if (!(select instanceof HTMLSelectElement)) return;
                const card = select.closest(
                    "[data-change-card], [data-image-card]",
                );
                if (card) syncYearSourceFields(card);
            });
            const rerender = () => {
                const current = state.doc;
                if (current) renderNodeYearPreview(form, node, current);
            };
            form.addEventListener("input", rerender);
            form.addEventListener("change", (event) => {
                if (!(event.target instanceof Element)) return;
                const current = state.doc;
                if (
                    event.target instanceof HTMLSelectElement &&
                    event.target.matches("[data-year-source]")
                ) {
                    const card = event.target.closest(
                        "[data-change-card], [data-image-card]",
                    );
                    if (card instanceof HTMLElement) {
                        syncYearSourceFields(card);
                        if (current) {
                            const container = card.closest(
                                "#node-change-cards, #node-image-cards",
                            );
                            if (container instanceof HTMLElement) {
                                sortNodeCards(container, current);
                            }
                        }
                    }
                }
                if (
                    event.target instanceof HTMLInputElement &&
                    event.target.matches("[data-year-number]") &&
                    current
                ) {
                    const container = event.target.closest(
                        "#node-change-cards, #node-image-cards",
                    );
                    if (container instanceof HTMLElement) {
                        sortNodeCards(container, current);
                    }
                }
                rerender();
            });
            form.addEventListener("click", (event) => {
                if (!(event.target instanceof Element)) return;
                const removeButton = event.target.closest(
                    "[data-remove-change]",
                );
                if (removeButton) {
                    removeButton.closest("[data-change-card]")?.remove();
                    rerender();
                    return;
                }
                const removeImage = event.target.closest(
                    "[data-remove-image]",
                );
                if (removeImage) {
                    removeImage.closest("[data-image-card]")?.remove();
                    rerender();
                    return;
                }
                const previewButton = event.target.closest(
                    "[data-preview-change]",
                );
                if (previewButton) {
                    const card = previewButton.closest("[data-change-card]");
                    const current = state.doc;
                    if (card instanceof HTMLElement && current) {
                        previewChangeImages(form, card, node, current);
                    }
                    return;
                }
                const previewImage = event.target.closest(
                    "[data-preview-image]",
                );
                if (previewImage) {
                    const card = previewImage.closest("[data-image-card]");
                    const current = state.doc;
                    if (card instanceof HTMLElement && current) {
                        previewImageCard(form, card, node, current);
                    }
                }
            });
            form.querySelector("#add-change-btn")?.addEventListener(
                "click",
                () => {
                    const current = state.doc;
                    const container = form.querySelector(
                        "#node-change-cards",
                    );
                    if (!current || !(container instanceof HTMLElement)) {
                        return;
                    }
                    const year = defaultNewCardYear(
                        current,
                        form,
                        "[data-change-card]",
                    );
                    const used = cardEntryIds(
                        form,
                        "[data-change-card]",
                        "entryId",
                    );
                    /** @type {CharacterYearChange} */
                    const draft = {
                        id: nextEntryId("c", used),
                        era: year.era,
                        year: year.year,
                        faction: defaultNewCardFaction(form, current),
                    };
                    if (year.globalYearId) draft.globalYearId = year.globalYearId;
                    container.insertAdjacentHTML(
                        "beforeend",
                        changeCardHtml(
                            nextCardId(),
                            current,
                            draft,
                            current.factions.map((item) => [
                                item.id,
                                item.name,
                            ]),
                        ),
                    );
                    sortNodeCards(container, current);
                    rerender();
                },
            );
            form.querySelector("#add-image-btn")?.addEventListener(
                "click",
                () => {
                    const current = state.doc;
                    const container = form.querySelector(
                        "#node-image-cards",
                    );
                    if (!current || !(container instanceof HTMLElement)) {
                        return;
                    }
                    const year = defaultNewCardYear(
                        current,
                        form,
                        "[data-image-card]",
                    );
                    const used = cardEntryIds(
                        form,
                        "[data-image-card]",
                        "entryId",
                    );
                    /** @type {CharacterImageSet} */
                    const draft = {
                        id: nextEntryId("im", used),
                        era: year.era,
                        year: year.year,
                    };
                    if (year.globalYearId) draft.globalYearId = year.globalYearId;
                    container.insertAdjacentHTML(
                        "beforeend",
                        imageCardHtml(nextCardId(), current, draft),
                    );
                    sortNodeCards(container, current);
                    rerender();
                },
            );
            form.querySelector("#open-add-year")?.addEventListener(
                "click",
                () => {
                    const current = state.doc;
                    if (!current) return;
                    const years = current.years ?? [];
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
                        () => {
                            const updated = state.doc;
                            if (!updated) return;
                            refreshNodeYearSources(form, updated);
                            renderNodeYearPreview(form, node, updated);
                        },
                    );
                },
            );
            rerender();
        },
        onApply(fd, form) {
            const id = requiredText(fd, "id", "識別碼");
            const name = requiredText(fd, "name", "姓名");
            const race = String(fd.get("race") ?? "");
            const mapX = optionalNumber(fd, "mapX", "地圖 X 座標");
            const mapY = optionalNumber(fd, "mapY", "地圖 Y 座標");
            if (mapX !== undefined || mapY !== undefined) {
                if (mapX === undefined || mapY === undefined) {
                    throw new Error(
                        "地圖 X 與 Y 座標需同時填寫，或兩個欄位都留空",
                    );
                }
                if (mapX < 0 || mapX > MAP_W) {
                    throw new Error(`地圖 X 座標需介於 0–${MAP_W}`);
                }
                if (mapY < 0 || mapY > MAP_H) {
                    throw new Error(`地圖 Y 座標需介於 0–${MAP_H}`);
                }
            }
            const birthYear = optionalNumber(fd, "birthYear", "出生年");
            if (birthYear !== undefined && !Number.isInteger(birthYear)) {
                throw new Error("出生年必須是整數");
            }
            const deathYear = optionalNumber(fd, "deathYear", "卒年");
            if (deathYear !== undefined && !Number.isInteger(deathYear)) {
                throw new Error("卒年必須是整數");
            }
            if (
                birthYear !== undefined &&
                deathYear !== undefined &&
                deathYear < birthYear
            ) {
                throw new Error("卒年不可早於出生年");
            }
            const current = state.doc;
            if (!current) return;
            const changes = readNodeChangeCards(form, current, true);
            const images = readNodeImageCards(form, current, true);
            /** @type {CharacterNode} */
            const next = {
                id,
                name,
                race,
                x: requiredNumber(fd, "x", "關係圖 X 座標"),
                y: requiredNumber(fd, "y", "關係圖 Y 座標"),
                changes,
            };
            if (images.length > 0) next.images = images;
            if (mapX !== undefined && mapY !== undefined) {
                next.mapX = mapX;
                next.mapY = mapY;
            }
            if (birthYear !== undefined) next.birthYear = birthYear;
            if (deathYear !== undefined) next.deathYear = deathYear;
            let updated;
            /** @type {string | undefined} */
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

/* ------------------------------- Edge editor ------------------------------ */

/**
 * @param {string} cardId
 * @param {KingdomDocument} doc
 * @param {Partial<EdgeChange> & { from: string }} data
 * @param {[string, string][]} typeOptions
 * @returns {string}
 */
function edgeTimelineCardHtml(cardId, doc, data, typeOptions) {
    /** @param {string} name */
    const field = (name) => timelineFieldName(cardId, name);
    const yearChoices = (doc.years ?? [])
        .map(
            (year) =>
                `<option value="${esc(year.id)}"${year.id === data.from ? " selected" : ""}>${esc(model.yearLabelShort(year))}</option>`,
        )
        .join("");
    const typeChoices = [
        `<option value=""${data.type === undefined ? " selected" : ""}>沿用上一個設定</option>`,
        ...typeOptions.map(
            ([value, label]) =>
                `<option value="${esc(value)}"${data.type === value ? " selected" : ""}>${esc(label)}</option>`,
        ),
    ].join("");
    return `<div class="timeline-card" data-timeline-card data-card-id="${esc(cardId)}">
      <div class="timeline-card__head">
        <label class="timeline-card__from">自
          <select name="${field("from")}" data-timeline-from aria-label="變更起始年份">${yearChoices}</select>
          年起
        </label>
        <button class="btn small danger" type="button" data-remove-timeline>移除</button>
      </div>
      <div class="form-grid">
        ${inputField("關係描述", field("label"), data.label ?? "", { full: true, placeholder: "留空沿用上一個描述" })}
        <div class="form-field">
          <label for="f_${field("type")}">關係類型</label>
          <select id="f_${field("type")}" name="${field("type")}">${typeChoices}</select>
        </div>
      </div>
    </div>`;
}

/**
 * @param {string | undefined} sourceId
 */
export function openNewEdge(sourceId) {
    const doc = state.doc;
    if (!doc || !sourceId) return;
    const visibleNodes = model.viewDocument(doc, state.graphYearId).nodes;
    if (!visibleNodes.some((node) => node.id === sourceId)) return;
    if (visibleNodes.length < 2) {
        showToast("至少需要兩位成員才能新增連線");
        return;
    }
    const target = visibleNodes.find((node) => node.id !== sourceId);
    if (!target) return;
    /** @type {RelationEdge} */
    const draft = {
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
    };
    if (model.activeYearOf(doc, state.graphYearId)) {
        draft.fromYear = /** @type {string} */ (state.graphYearId);
    }
    openEdgeEditor(draft, true);
}

/**
 * @param {RelationEdge} edge
 * @param {boolean} isNew
 */
export function openEdgeEditor(edge, isNew) {
    const doc = state.doc;
    if (!doc) return;
    const visibleNodes = model.viewDocument(doc, state.graphYearId).nodes;
    const docYears = doc.years ?? [];
    /** @type {[string, string][]} */
    const nodeOptions = visibleNodes.map((node) => [
        node.id,
        `${node.name}（${node.id}）`,
    ]);
    /** @type {[string, string][]} */
    const typeOptions = RELATION_TYPES.map((type) => [
        type,
        RELATION_TYPE_LABELS[type],
    ]);
    /** @type {[string, string][]} */
    const fromYearOptions = [["", "不限（最初年份）"]];
    /** @type {[string, string][]} */
    const toYearOptions = [["", "不限（持續）"]];
    for (const year of docYears) {
        fromYearOptions.push([year.id, model.yearLabelShort(year)]);
        toYearOptions.push([year.id, model.yearLabelShort(year)]);
    }
    const cardsHtml = (edge.timeline ?? [])
        .map((change) =>
            edgeTimelineCardHtml(nextCardId(), doc, change, typeOptions),
        )
        .join("");
    const html = `
    <p class="dialog__hint">設定關係描述、類型、方向與曲線。雙向關係會在兩端都顯示箭頭；連線位置也可在編輯模式直接拖曳控制點微調。</p>
    <div class="form-grid">
      ${inputField("關係描述", "label", edge.label, { full: true, placeholder: "例如：父子、上司／部下" })}
      ${selectField("關係類型", "type", edge.type, typeOptions)}
      ${inputField("曲線弧度", "curve", edge.curve, { type: "number" })}
      ${selectField("起點人物", "from", edge.from, nodeOptions)}
      ${selectField("終點人物", "to", edge.to, nodeOptions)}
      <div class="form-field form-field--full">
        <label class="form-check"><input type="checkbox" name="both"${edge.both ? " checked" : ""}> 雙向關係（顯示起點箭頭）</label>
      </div>
    </div>
    ${formSection(
        "關係期間",
        `<div class="form-grid">
          ${selectField("起始年份", "fromYear", edge.fromYear ?? "", fromYearOptions)}
          ${selectField("結束年份", "toYear", edge.toYear ?? "", toYearOptions)}
        </div>
        <p class="dialog__hint">起始與結束年份都包含在內；留空表示不限制。新連線會預設自目前全局年份起生效。</p>`,
    )}
    ${formSection(
        "關係內容變更",
        `<p class="dialog__hint">可讓關係描述或類型隨年份改變（例如自 1830 年起由上司／部下改為敵人）；沒填的欄位沿用上一個變更點或上方的基本設定。</p>
        <p class="dialog__hint" id="timeline-empty">目前沒有內容變更，關係期間內都沿用上方的基本設定。</p>
        <div class="timeline-cards" id="edge-timeline-cards">${cardsHtml}</div>
        <div class="form-field--full timeline-section__actions">
          <button class="btn" type="button" id="add-timeline-btn">${icon("add")}新增內容變更</button>
        </div>`,
    )}`;
    openEditor({
        title: isNew ? "新增人物連線" : `編輯人物連線｜${edge.label}`,
        formId: "edge-editor-form",
        html,
        onMount(form) {
            const syncChrome = () => {
                const current = state.doc;
                if (current) syncTimelineChrome(form, current);
            };
            form.addEventListener("change", (event) => {
                if (
                    event.target instanceof HTMLSelectElement &&
                    event.target.matches("[data-timeline-from]")
                ) {
                    const current = state.doc;
                    if (current) sortTimelineCards(form, current);
                }
            });
            form.addEventListener("click", (event) => {
                if (!(event.target instanceof Element)) return;
                const removeButton = event.target.closest(
                    "[data-remove-timeline]",
                );
                if (removeButton) {
                    removeButton.closest("[data-timeline-card]")?.remove();
                    syncChrome();
                }
            });
            form.querySelector("#add-timeline-btn")?.addEventListener(
                "click",
                () => {
                    const current = state.doc;
                    const container = form.querySelector(
                        "#edge-timeline-cards",
                    );
                    if (!current || !(container instanceof HTMLElement)) {
                        return;
                    }
                    const yearId = nextUnusedYearId(current, form);
                    if (!yearId) {
                        showToast("所有年份都已經有內容變更了");
                        return;
                    }
                    container.insertAdjacentHTML(
                        "beforeend",
                        edgeTimelineCardHtml(
                            nextCardId(),
                            current,
                            { from: yearId },
                            typeOptions,
                        ),
                    );
                    sortTimelineCards(form, current);
                    syncChrome();
                },
            );
            syncChrome();
        },
        onApply(fd, form) {
            const type = String(fd.get("type") ?? "bond");
            if (!isRelationType(type)) throw new Error("關係類型無效");
            /** @type {RelationEdge} */
            const next = {
                ...edge,
                label: requiredText(fd, "label", "關係描述"),
                type,
                from: String(fd.get("from") ?? ""),
                to: String(fd.get("to") ?? ""),
                curve: requiredNumber(fd, "curve", "曲線弧度"),
                both: fd.get("both") === "on",
            };
            const fromYear = String(fd.get("fromYear") ?? "");
            const toYear = String(fd.get("toYear") ?? "");
            if (fromYear) next.fromYear = fromYear;
            else delete next.fromYear;
            if (toYear) next.toYear = toYear;
            else delete next.toYear;
            const current = state.doc;
            /** @type {EdgeChange[]} */
            const timeline = [];
            const seenYears = new Set();
            form.querySelectorAll("[data-timeline-card]").forEach((card) => {
                if (!(card instanceof HTMLElement)) return;
                const cardId = card.dataset.cardId ?? "";
                /** @param {string} fieldName */
                const field = (fieldName) =>
                    timelineFieldName(cardId, fieldName);
                const from = String(fd.get(field("from")) ?? "");
                if (!from) return;
                const year =
                    current && model.activeYearOf(current, from);
                const label = year ? model.yearLabelFull(year) : from;
                if (seenYears.has(from)) {
                    throw new Error(`年份「${label}」只能設定一個內容變更`);
                }
                seenYears.add(from);
                /** @type {EdgeChange} */
                const change = { from };
                const changeLabel = String(fd.get(field("label")) ?? "").trim();
                if (changeLabel) change.label = changeLabel;
                const changeType = String(fd.get(field("type")) ?? "");
                if (changeType) {
                    if (!isRelationType(changeType)) {
                        throw new Error("關係類型無效");
                    }
                    change.type = changeType;
                }
                if (Object.keys(change).length > 1) timeline.push(change);
            });
            if (timeline.length > 0) next.timeline = timeline;
            else delete next.timeline;
            const updated = isNew
                ? model.addEdge(doc, next)
                : model.replaceEdge(doc, next);
            applyDoc(updated);
        },
    });
}

/**
 * @param {Panel} panel
 * @param {boolean} isNew
 */
export function openPanelEditor(panel, isNew) {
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
            const doc = state.doc;
            if (!doc) return;
            const updated = isNew
                ? model.addPanel(doc, next)
                : model.replacePanel(doc, next);
            applyDoc(updated);
        },
    });
}

/**
 * @param {Faction} faction
 * @param {boolean} isNew
 */
export function openFactionEditor(faction, isNew) {
    const doc = state.doc;
    const fallbackId = doc?.fallbacks.faction;
    const fallbackName =
        doc?.factions.find((item) => item.id === fallbackId)?.name ??
        fallbackId ??
        "預設陣營";
    const fallbackNote =
        !isNew && faction.id === fallbackId
            ? "<br>此陣營目前是 fallback 預設歸屬，識別碼可在 data/fallbacks.json 設定。"
            : "";
    const html = `
    <p class="dialog__hint">陣營用於人物資訊卡上的標籤。刪除仍有人員所屬的陣營時，那些人會自動改歸「${esc(fallbackName)}」。識別碼建立後不可修改。${fallbackNote}</p>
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
            const doc = state.doc;
            if (!doc) return;
            const updated = isNew
                ? model.addFaction(doc, next)
                : model.replaceFaction(doc, faction.id, next);
            applyDoc(updated);
        },
    });
}

/**
 * @param {Race} race
 * @param {boolean} isNew
 */
export function openRaceEditor(race, isNew) {
    const doc = state.doc;
    const fallbackId = doc?.fallbacks.race;
    const fallbackName =
        doc?.races.find((item) => item.id === fallbackId)?.name ??
        fallbackId ??
        "預設種族";
    const fallbackNote =
        !isNew && race.id === fallbackId
            ? "<br>此種族目前是 fallback 預設歸屬，識別碼可在 data/fallbacks.json 設定。"
            : "";
    const html = `
    <p class="dialog__hint">種族決定人物卡片的配色與圖例。刪除仍有人員所屬的種族時，那些人會自動改歸「${esc(fallbackName)}」。識別碼建立後不可修改。${fallbackNote}</p>
    <div class="form-grid">
      ${inputField("識別碼", "id", race.id, { disabled: !isNew })}
      ${inputField("名稱", "name", race.name)}
      ${inputField("卡片底色", "fill", race.colors.fill, { type: "color" })}
      ${inputField("邊框與強調色", "stroke", race.colors.stroke, { type: "color" })}
      ${inputField("文字色", "textColor", race.colors.text, { type: "color" })}
    </div>`;
    openEditor({
        title: isNew ? "新增種族" : `編輯種族｜${race.name}`,
        formId: "race-editor-form",
        html,
        onApply(fd) {
            /** @type {Race} */
            const next = {
                id: isNew ? requiredText(fd, "id", "種族識別碼") : race.id,
                name: requiredText(fd, "name", "種族名稱"),
                colors: {
                    fill: normalizeHex(fd.get("fill"), race.colors.fill),
                    stroke: normalizeHex(fd.get("stroke"), race.colors.stroke),
                    text: normalizeHex(fd.get("textColor"), race.colors.text),
                },
            };
            const doc = state.doc;
            if (!doc) return;
            const updated = isNew
                ? model.addRace(doc, next)
                : model.replaceRace(doc, race.id, next);
            applyDoc(updated);
        },
    });
}

/**
 * @param {StoryYear} year
 * @param {boolean} isNew
 * @param {(year: StoryYear) => void} [onCreated]
 */
export function openYearEditor(year, isNew, onCreated) {
    const html = `
    <p class="dialog__hint">全域年份是整份文件的時間線分頁：關係圖與世界地圖各自記住自己選取的全域年份，互不影響，切換後會套用該年份的人物狀態、圖片與連線。人物在各年份的身分、陣營、介紹與圖片，請在人物編輯器的「各年份變動」與「圖片」設定，可選擇全域年份或自填年號／年份。年號與年份數字組成完整名稱（例如「聖曆1827年」），選單等精簡處只顯示年份數字。年份依數字排序，且至少要保留一個全域年份。</p>
    <div class="form-grid">
      ${inputField("識別碼", "id", year.id, { disabled: !isNew })}
      ${inputField("年號", "era", year.era, { placeholder: "例如：聖曆" })}
      ${inputField("年份", "year", year.year, { type: "number", step: 1, placeholder: "例如：1827" })}
      <div class="form-field form-field--full">
        <span class="dialog__hint" id="year-label-preview"></span>
      </div>
    </div>`;
    openEditor({
        title: isNew ? "新增年份" : `編輯年份｜${model.yearLabelFull(year)}`,
        formId: "year-editor-form",
        html,
        onMount(form) {
            const eraInput = /** @type {HTMLInputElement} */ (
                form.querySelector('[name="era"]')
            );
            const yearInput = /** @type {HTMLInputElement} */ (
                form.querySelector('[name="year"]')
            );
            const preview = /** @type {HTMLElement} */ (
                form.querySelector("#year-label-preview")
            );
            const update = () => {
                const era = eraInput.value.trim() || "（年號）";
                const number = yearInput.value.trim() || "（年份）";
                preview.textContent = `完整顯示：${era}${number}年；選擇器顯示：${number}`;
            };
            eraInput.addEventListener("input", update);
            yearInput.addEventListener("input", update);
            update();
        },
        onApply(fd) {
            const doc = state.doc;
            if (!doc) return;
            const yearNumber = requiredNumber(fd, "year", "年份");
            if (!Number.isInteger(yearNumber)) {
                throw new Error("年份必須是整數");
            }
            /** @type {StoryYear} */
            const next = {
                id: isNew ? requiredText(fd, "id", "年份識別碼") : year.id,
                era: requiredText(fd, "era", "年號"),
                year: yearNumber,
            };
            const updated = isNew
                ? model.addYear(doc, next)
                : model.replaceYear(doc, year.id, next);
            applyDoc(
                updated,
                isNew
                    ? state.activeView === "map"
                        ? { mapYearId: next.id }
                        : { graphYearId: next.id }
                    : {},
            );
            if (isNew) onCreated?.(next);
        },
    });
}
