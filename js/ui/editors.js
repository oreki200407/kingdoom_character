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

/** @typedef {import("../core/types.js").CharacterChange} CharacterChange */
/** @typedef {import("../core/types.js").CharacterNode} CharacterNode */
/** @typedef {import("../core/types.js").CharacterStatus} CharacterStatus */
/** @typedef {import("../core/types.js").EdgeChange} EdgeChange */
/** @typedef {import("../core/types.js").Faction} Faction */
/** @typedef {import("../core/types.js").KingdomDocument} KingdomDocument */
/** @typedef {import("../core/types.js").Panel} Panel */
/** @typedef {import("../core/types.js").PersonalYearChange} PersonalYearChange */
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
        (year) => year.id === state.activeYearId,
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
 * @param {string} cardId
 * @param {string} field
 * @returns {string}
 */
function personalFieldName(cardId, field) {
    return `py_${cardId}_${field}`;
}

/**
 * @param {HTMLFormElement} form
 * @returns {string[]}
 */
function usedPersonalIds(form) {
    return Array.from(form.querySelectorAll("[data-personal-card]"))
        .map((card) =>
            card instanceof HTMLElement ? (card.dataset.personalId ?? "") : "",
        )
        .filter(Boolean);
}

/**
 * @param {HTMLFormElement} form
 */
function sortPersonalCards(form) {
    const container = form.querySelector("#node-personal-cards");
    if (!(container instanceof HTMLElement)) return;
    const cards = Array.from(
        container.querySelectorAll("[data-personal-card]"),
    );
    /** @param {Element} card */
    const yearOf = (card) => {
        const input = card.querySelector("[data-personal-year]");
        const raw = input instanceof HTMLInputElement ? input.value.trim() : "";
        const value = Number(raw);
        return raw !== "" && Number.isInteger(value)
            ? value
            : Number.MAX_SAFE_INTEGER;
    };
    cards.sort((a, b) => yearOf(a) - yearOf(b));
    for (const card of cards) container.appendChild(card);
}

/**
 * @param {HTMLFormElement} form
 */
function syncPersonalChrome(form) {
    const count = form.querySelectorAll("[data-personal-card]").length;
    const empty = form.querySelector("#personal-year-empty");
    if (empty instanceof HTMLElement) empty.hidden = count > 0;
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

const TIMELINE_HINT =
    "只記錄有改變的全局年份：每個變更點自該年份起生效，沒填的欄位沿用上一個變更點或年份預設值。種族、姓名與座標不隨年份改變。";

/**
 * @param {string} cardId
 * @param {KingdomDocument} doc
 * @param {Partial<CharacterChange> & { from: string }} data
 * @param {[string, string][]} factions
 * @param {string} baseFactionName
 * @returns {string}
 */
function timelineCardHtml(cardId, doc, data, factions, baseFactionName) {
    /** @param {string} name */
    const field = (name) => timelineFieldName(cardId, name);
    const hiddenValue =
        data.hidden === true
            ? "hidden"
            : data.hidden === false
              ? "shown"
              : "";
    const yearChoices = (doc.years ?? [])
        .map(
            (year) =>
                `<option value="${esc(year.id)}"${year.id === data.from ? " selected" : ""}>${esc(model.yearLabelShort(year))}</option>`,
        )
        .join("");
    /** @type {[string, string][]} */
    const factionOptions = [
        [
            "",
            `沿用上一個設定${baseFactionName ? `（基本：${baseFactionName}）` : ""}`,
        ],
        ...factions,
    ];
    return `<div class="timeline-card" data-timeline-card data-card-id="${esc(cardId)}">
      <div class="timeline-card__head">
        <label class="timeline-card__from">自
          <select name="${field("from")}" data-timeline-from aria-label="變更起始年份">${yearChoices}</select>
          年起
        </label>
        <button class="btn small danger" type="button" data-remove-timeline>移除</button>
      </div>
      <div class="form-grid">
        ${inputField("年齡覆寫（選填）", field("age"), data.age ?? "", { placeholder: "留空改用出生年自動換算" })}
        ${inputField("身分／職稱", field("role"), data.role ?? "", { placeholder: "留空沿用上一個設定" })}
        ${selectField("所屬陣營", field("faction"), data.faction ?? "", factionOptions)}
        ${textareaField("人物介紹", field("note"), data.note ?? "", { full: true, rows: 3 })}
        ${inputField("大頭貼", field("imageUrl"), imageFieldValue(data.image, AVATAR_IMAGE_BASE), { full: true, placeholder: "留空沿用上一個大頭貼" })}
        ${inputField("全身照（三視圖）", field("fullBodyUrl"), imageFieldValue(data.fullBodyImage, FULL_BODY_IMAGE_BASE), { full: true, placeholder: "留空沿用上一個全身照" })}
        <div class="form-field">
          <label for="f_${field("hidden")}">出現狀態</label>
          <select id="f_${field("hidden")}" name="${field("hidden")}">
            <option value=""${hiddenValue === "" ? " selected" : ""}>沿用上一個設定</option>
            <option value="hidden"${hiddenValue === "hidden" ? " selected" : ""}>自此年起不出現</option>
            <option value="shown"${hiddenValue === "shown" ? " selected" : ""}>自此年起恢復出現</option>
          </select>
        </div>
        <div class="form-field timeline-card__actions">
          <button class="btn small" type="button" data-preview-timeline="${esc(cardId)}">預覽此變更點照片</button>
        </div>
      </div>
    </div>`;
}

/**
 * @param {string} cardId
 * @param {PersonalYearChange} data
 * @param {[string, string][]} factions
 * @param {string} baseFactionName
 * @returns {string}
 */
function personalYearCardHtml(cardId, data, factions, baseFactionName) {
    /** @param {string} name */
    const field = (name) => personalFieldName(cardId, name);
    /** @type {[string, string][]} */
    const factionOptions = [
        [
            "",
            `沿用上一個設定${baseFactionName ? `（預設：${baseFactionName}）` : ""}`,
        ],
        ...factions,
    ];
    return `<div class="timeline-card personal-year-card" data-personal-card data-card-id="${esc(cardId)}" data-personal-id="${esc(data.id)}">
      <div class="timeline-card__head">
        <span class="timeline-card__from">個人年份</span>
        <button class="btn small danger" type="button" data-remove-personal>移除</button>
      </div>
      <div class="form-grid">
        ${inputField("年號", field("era"), data.era, { placeholder: "例如：聖曆" })}
        ${inputField("年份", field("year"), data.year, { type: "number", step: 1, placeholder: "例如：1820", attrs: "data-personal-year" })}
        ${inputField("年齡覆寫（選填）", field("age"), data.age ?? "", { placeholder: "留空改用出生年自動換算" })}
        ${inputField("身分／職稱", field("role"), data.role ?? "", { placeholder: "留空沿用上一個設定" })}
        ${selectField("所屬陣營", field("faction"), data.faction ?? "", factionOptions)}
        ${textareaField("人物介紹", field("note"), data.note ?? "", { full: true, rows: 3 })}
        ${inputField("大頭貼", field("imageUrl"), imageFieldValue(data.image, AVATAR_IMAGE_BASE), { full: true, placeholder: "留空沿用上一個大頭貼" })}
        ${inputField("全身照（三視圖）", field("fullBodyUrl"), imageFieldValue(data.fullBodyImage, FULL_BODY_IMAGE_BASE), { full: true, placeholder: "留空沿用上一個全身照" })}
        <div class="form-field timeline-card__actions">
          <button class="btn small" type="button" data-preview-personal="${esc(cardId)}">預覽此個人年份照片</button>
        </div>
      </div>
    </div>`;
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
    /** @param {string} name */
    const value = (name) => {
        const input = /** @type {HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement | null} */ (
            form.querySelector(`[name="${name}"]`)
        );
        return input ? input.value.trim() : "";
    };
    /** @type {CharacterNode} */
    const node = {
        id: rawNode?.id ?? "",
        name: value("name") || "（未命名）",
        role: value("role"),
        faction: value("faction") || rawNode?.faction || "",
        race: value("race") || rawNode?.race || "",
        x: 0,
        y: 0,
        note: value("introduction"),
        image: resolveImageUrl(value("imageUrl"), AVATAR_IMAGE_BASE),
        fullBodyImage: resolveImageUrl(
            value("fullBodyUrl"),
            FULL_BODY_IMAGE_BASE,
        ),
    };
    if (birth.value !== undefined) node.birthYear = birth.value;
    if (death.value !== undefined) node.deathYear = death.value;
    const order = yearOrderOf(doc);
    /** @type {CharacterChange[]} */
    const timeline = [];
    const seen = new Set();
    form.querySelectorAll("[data-timeline-card]").forEach((card) => {
        if (!(card instanceof HTMLElement)) return;
        const cardId = card.dataset.cardId ?? "";
        /** @param {string} fieldName */
        const cardValue = (fieldName) =>
            value(timelineFieldName(cardId, fieldName));
        const from = cardValue("from");
        if (!from || seen.has(from)) return;
        seen.add(from);
        /** @type {CharacterChange} */
        const change = { from };
        const age = cardValue("age");
        if (age) change.age = age;
        const role = cardValue("role");
        if (role) change.role = role;
        const faction = cardValue("faction");
        if (faction) change.faction = faction;
        const note = cardValue("note");
        if (note) change.note = note;
        const image = cardValue("imageUrl");
        if (image) change.image = resolveImageUrl(image, AVATAR_IMAGE_BASE);
        const fullBody = cardValue("fullBodyUrl");
        if (fullBody) {
            change.fullBodyImage = resolveImageUrl(
                fullBody,
                FULL_BODY_IMAGE_BASE,
            );
        }
        const hidden = cardValue("hidden");
        if (hidden === "hidden") change.hidden = true;
        else if (hidden === "shown") change.hidden = false;
        if (Object.keys(change).length > 1) timeline.push(change);
    });
    if (timeline.length > 0) {
        timeline.sort(
            (a, b) =>
                (order.get(a.from) ?? Number.MAX_SAFE_INTEGER) -
                (order.get(b.from) ?? Number.MAX_SAFE_INTEGER),
        );
        node.timeline = timeline;
    }
    /** @type {PersonalYearChange[]} */
    const personalYears = [];
    const seenPersonalIds = new Set();
    form.querySelectorAll("[data-personal-card]").forEach((card) => {
        if (!(card instanceof HTMLElement)) return;
        const cardId = card.dataset.cardId ?? "";
        const id = card.dataset.personalId || cardId;
        if (!id || seenPersonalIds.has(id)) return;
        /** @param {string} fieldName */
        const cardValue = (fieldName) =>
            value(personalFieldName(cardId, fieldName));
        const era = cardValue("era");
        const yearRaw = cardValue("year");
        const yearNumber = Number(yearRaw);
        if (!era || yearRaw === "" || !Number.isInteger(yearNumber)) return;
        /** @type {PersonalYearChange} */
        const entry = { id, era, year: yearNumber };
        const age = cardValue("age");
        if (age) entry.age = age;
        const role = cardValue("role");
        if (role) entry.role = role;
        const faction = cardValue("faction");
        if (faction) entry.faction = faction;
        const note = cardValue("note");
        if (note) entry.note = note;
        const image = cardValue("imageUrl");
        if (image) entry.image = resolveImageUrl(image, AVATAR_IMAGE_BASE);
        const fullBody = cardValue("fullBodyUrl");
        if (fullBody) {
            entry.fullBodyImage = resolveImageUrl(
                fullBody,
                FULL_BODY_IMAGE_BASE,
            );
        }
        if (Object.keys(entry).length <= 3) return;
        seenPersonalIds.add(id);
        personalYears.push(entry);
    });
    if (personalYears.length > 0) {
        personalYears.sort((a, b) => a.year - b.year);
        node.personalYears = personalYears;
    }
    return { node, error: null };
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
    const years = doc.years ?? [];
    const activeYear = model.activeYearOf(doc, state.activeYearId);
    const parsed = previewNodeFromForm(form, rawNode, doc);
    const previewNode = parsed.node;
    if (!previewNode) {
        tbody.innerHTML = `<tr><td colspan="5">${esc(parsed.error ?? "設定格式錯誤")}</td></tr>`;
        if (hint instanceof HTMLElement) hint.textContent = parsed.error ?? "";
        return;
    }
    tbody.innerHTML = years
        .map((year) => {
            const status = model.characterStatus(doc, previewNode, year.id);
            const age =
                status === "present" || status === "hidden"
                    ? model.ageTextForYear(doc, previewNode, year.id)
                    : "";
            const resolved = model.resolveNodeForYear(
                doc,
                previewNode,
                year.id,
            );
            const faction =
                doc.factions.find((item) => item.id === resolved.faction)
                    ?.name ?? resolved.faction;
            return `<tr${year.id === state.activeYearId ? ' class="is-active-year"' : ""}>
              <th scope="row">${esc(model.yearLabelShort(year))}</th>
              <td>${esc(STATUS_LABELS[status])}</td>
              <td>${esc(age || "—")}</td>
              <td>${esc(faction || "—")}</td>
              <td>${esc(resolved.role || "—")}</td>
            </tr>`;
        })
        .join("");
    if (hint instanceof HTMLElement) {
        if (!activeYear) {
            hint.textContent = "";
        } else {
            const status = model.characterStatus(
                doc,
                previewNode,
                activeYear.id,
            );
            const age = model.ageTextForYear(doc, previewNode, activeYear.id);
            const showsAge = status === "present" || status === "hidden";
            hint.textContent = `目前全局年份 ${model.yearLabelFull(activeYear)}：${STATUS_LABELS[status]}${showsAge && age ? ` · 年齡 ${age}` : ""}。未填出生年不會自動換算年齡或隱藏人物。`;
        }
    }
    syncTimelineChrome(form, doc);
    syncPersonalChrome(form);
}

/**
 * @param {HTMLFormElement} form
 * @param {HTMLElement} card
 * @param {CharacterNode | null} rawNode
 * @param {KingdomDocument} doc
 */
function previewPersonalImages(form, card, rawNode, doc) {
    const parsed = previewNodeFromForm(form, rawNode, doc);
    if (!parsed.node) {
        showToast(parsed.error ?? "無法預覽照片");
        return;
    }
    const id = card.dataset.personalId ?? "";
    if (!model.personalYearOf(parsed.node, id)) {
        showToast("請先填寫個人年份的年號與年份");
        return;
    }
    const profile = model.resolveProfileNode(
        doc,
        parsed.node,
        state.activeYearId,
        id,
    );
    openImagePreview({
        avatar: profile.node.image ?? "",
        fullbody: profile.node.fullBodyImage ?? "",
    });
}

/**
 * @param {HTMLFormElement} form
 * @param {HTMLElement} card
 * @param {CharacterNode | null} rawNode
 * @param {KingdomDocument} doc
 */
function previewTimelineImages(form, card, rawNode, doc) {
    const parsed = previewNodeFromForm(form, rawNode, doc);
    if (!parsed.node) {
        showToast(parsed.error ?? "無法預覽照片");
        return;
    }
    const select = card.querySelector("[data-timeline-from]");
    const yearId = select instanceof HTMLSelectElement ? select.value : "";
    const resolved = model.resolveNodeForYear(doc, parsed.node, yearId);
    openImagePreview({
        avatar: resolved.image ?? "",
        fullbody: resolved.fullBodyImage ?? "",
    });
}

/**
 * @param {CharacterNode} node
 * @param {boolean} isNew
 */
export function openNodeEditor(node, isNew) {
    const doc = state.doc;
    if (!doc) return;
    const intro = node.note;
    /** @type {[string, string][]} */
    const factions = doc.factions.map((item) => [item.id, item.name]);
    /** @type {[string, string][]} */
    const races = doc.races.map((item) => [item.id, item.name]);
    const imageValue = imageFieldValue(node.image, AVATAR_IMAGE_BASE);
    const fullBodyValue = imageFieldValue(
        node.fullBodyImage,
        FULL_BODY_IMAGE_BASE,
    );
    const baseFaction = doc.factions.find((item) => item.id === node.faction);
    const cardsHtml = (node.timeline ?? [])
        .map((change) =>
            timelineCardHtml(
                nextCardId(),
                doc,
                change,
                factions,
                baseFaction?.name ?? "",
            ),
        )
        .join("");
    const personalCardsHtml = (node.personalYears ?? [])
        .map((entry) =>
            personalYearCardHtml(
                nextCardId(),
                entry,
                factions,
                baseFaction?.name ?? "",
            ),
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
      </div>`,
    )}
    ${formSection(
        "預設資料",
        `<p class="dialog__hint">身分、陣營、介紹與照片的年份預設值；可於下方「年份變化」設定自某年起改變。</p>
      <div class="form-grid">
        ${inputField("身分／職稱", "role", node.role, { full: true })}
        ${selectField("所屬陣營", "faction", node.faction, factions, true)}
        ${textareaField("人物介紹", "introduction", intro, { full: true, rows: 5 })}
        ${inputField("大頭貼", "imageUrl", imageValue, { full: true, placeholder: "例如：tim.png" })}
        ${inputField("全身照（三視圖）", "fullBodyUrl", fullBodyValue, { full: true, placeholder: "例如：tim.png" })}
        <div class="form-field form-field--full node-image-preview-row">
          <span class="dialog__hint">只填檔名時，大頭貼會自動補上 ./public/character/avatar/，全身照（三視圖）補上 ./public/character/full_body/；外部圖片請填完整網址（https://…）；留空則不顯示圖片。</span>
          <button class="btn" type="button" id="open-node-image-preview">預覽照片</button>
        </div>
      </div>`,
    )}
    ${formSection(
        "年份",
        `<p class="dialog__hint">與年份時間線相關的設定：生命週期、全局年份變化、個人年份與全局年份預覽。</p>
      ${formSubsection(
          "生命週期",
          `<p class="dialog__hint" id="node-life-hint"></p>
          <div class="form-grid">
            ${inputField("出生年", "birthYear", node.birthYear ?? "", { type: "number", step: 1, placeholder: "例如：1815；留空表示不詳" })}
            ${inputField("卒年", "deathYear", node.deathYear ?? "", { type: "number", step: 1, placeholder: "留空表示未設定；卒年之後不出現" })}
          </div>`,
      )}
      ${formSubsection(
          "全局年份變化",
          `<p class="dialog__hint">${TIMELINE_HINT}</p>
          <p class="dialog__hint" id="timeline-empty">目前沒有變更點，所有年份都沿用預設資料。</p>
          <div class="timeline-cards" id="node-timeline-cards">${cardsHtml}</div>
          <div class="form-field--full timeline-section__actions">
            <button class="btn" type="button" id="add-timeline-btn">${icon("add")}新增變更點</button>
            <button class="btn" type="button" id="open-add-year">${icon("add")}新增全局年份</button>
          </div>`,
      )}
      ${formSubsection(
          "個人年份",
          `<p class="dialog__hint">個人年份只用於角色資訊卡，不會新增全局年份，也不影響關係圖、世界地圖與連線。每筆自該年份起生效，沒填的欄位沿用上一筆或預設資料；若與目前全局年份同一年，全局年份變化已改寫的欄位優先採用全局版本。</p>
          <p class="dialog__hint" id="personal-year-empty">目前沒有個人年份，角色資訊卡會跟隨全局年份。</p>
          <div class="timeline-cards personal-year-cards" id="node-personal-cards">${personalCardsHtml}</div>
          <div class="form-field--full timeline-section__actions">
            <button class="btn" type="button" id="add-personal-year-btn">${icon("add")}新增個人年份</button>
          </div>`,
      )}
      ${formSubsection(
          "全局年份預覽",
          `<p class="dialog__hint">依上方全局年份設定即時推算每個全局年份的狀態，僅供預覽。</p>
          <div class="year-preview-wrap">
            <table class="year-preview-table">
              <thead>
                <tr><th scope="col">年份</th><th scope="col">狀態</th><th scope="col">年齡</th><th scope="col">陣營</th><th scope="col">職稱</th></tr>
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
            const imageInput = /** @type {HTMLInputElement} */ (
                form.querySelector('[name="imageUrl"]')
            );
            const fullInput = /** @type {HTMLInputElement} */ (
                form.querySelector('[name="fullBodyUrl"]')
            );
            form.querySelector("#open-node-image-preview")?.addEventListener(
                "click",
                () => {
                    openImagePreview({
                        avatar: resolveImageUrl(
                            imageInput.value,
                            AVATAR_IMAGE_BASE,
                        ),
                        fullbody: resolveImageUrl(
                            fullInput.value,
                            FULL_BODY_IMAGE_BASE,
                        ),
                    });
                },
            );
            const rerender = () => {
                const current = state.doc;
                if (current) renderNodeYearPreview(form, node, current);
            };
            form.addEventListener("input", rerender);
            form.addEventListener("change", (event) => {
                if (
                    event.target instanceof HTMLSelectElement &&
                    event.target.matches("[data-timeline-from]")
                ) {
                    const current = state.doc;
                    if (current) sortTimelineCards(form, current);
                }
                if (
                    event.target instanceof HTMLInputElement &&
                    event.target.matches("[data-personal-year]")
                ) {
                    sortPersonalCards(form);
                }
                rerender();
            });
            form.addEventListener("click", (event) => {
                if (!(event.target instanceof Element)) return;
                const removeButton = event.target.closest(
                    "[data-remove-timeline]",
                );
                if (removeButton) {
                    const card = removeButton.closest("[data-timeline-card]");
                    card?.remove();
                    rerender();
                    return;
                }
                const previewButton = event.target.closest(
                    "[data-preview-timeline]",
                );
                if (previewButton) {
                    const card = previewButton.closest("[data-timeline-card]");
                    const current = state.doc;
                    if (card instanceof HTMLElement && current) {
                        previewTimelineImages(form, card, node, current);
                    }
                    return;
                }
                const removePersonal = event.target.closest(
                    "[data-remove-personal]",
                );
                if (removePersonal) {
                    const card = removePersonal.closest(
                        "[data-personal-card]",
                    );
                    card?.remove();
                    rerender();
                    return;
                }
                const previewPersonal = event.target.closest(
                    "[data-preview-personal]",
                );
                if (previewPersonal) {
                    const card = previewPersonal.closest(
                        "[data-personal-card]",
                    );
                    const current = state.doc;
                    if (card instanceof HTMLElement && current) {
                        previewPersonalImages(form, card, node, current);
                    }
                }
            });
            form.querySelector("#add-timeline-btn")?.addEventListener(
                "click",
                () => {
                    const current = state.doc;
                    const container = form.querySelector(
                        "#node-timeline-cards",
                    );
                    if (!current || !(container instanceof HTMLElement)) {
                        return;
                    }
                    const yearId = nextUnusedYearId(current, form);
                    if (!yearId) {
                        showToast("所有年份都已經有變更點了");
                        return;
                    }
                    container.insertAdjacentHTML(
                        "beforeend",
                        timelineCardHtml(
                            nextCardId(),
                            current,
                            { from: yearId },
                            current.factions.map((item) => [
                                item.id,
                                item.name,
                            ]),
                            current.factions.find(
                                (item) => item.id === node.faction,
                            )?.name ?? "",
                        ),
                    );
                    sortTimelineCards(form, current);
                    rerender();
                },
            );
            form.querySelector("#add-personal-year-btn")?.addEventListener(
                "click",
                () => {
                    const current = state.doc;
                    const container = form.querySelector(
                        "#node-personal-cards",
                    );
                    if (!current || !(container instanceof HTMLElement)) {
                        return;
                    }
                    const activeYear = model.activeYearOf(
                        current,
                        state.activeYearId,
                    );
                    const yearNumbers = Array.from(
                        form.querySelectorAll("[data-personal-year]"),
                    )
                        .map((element) =>
                            element instanceof HTMLInputElement
                                ? element.value.trim()
                                : "",
                        )
                        .filter((raw) => raw !== "")
                        .map(Number)
                        .filter(Number.isInteger);
                    const defaultEra =
                        activeYear?.era ?? current.years?.[0]?.era ?? "聖曆";
                    const defaultYear = yearNumbers.length
                        ? Math.max(...yearNumbers) + 1
                        : (activeYear?.year ??
                          current.years?.[0]?.year ??
                          1827);
                    const id = model.uniqueId("py", usedPersonalIds(form));
                    container.insertAdjacentHTML(
                        "beforeend",
                        personalYearCardHtml(
                            nextCardId(),
                            {
                                id,
                                era: defaultEra,
                                year: defaultYear,
                            },
                            current.factions.map((item) => [
                                item.id,
                                item.name,
                            ]),
                            current.factions.find(
                                (item) => item.id === node.faction,
                            )?.name ?? "",
                        ),
                    );
                    sortPersonalCards(form);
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
                            refreshTimelineYears(form, updated);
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
            /** @type {CharacterNode} */
            const next = {
                id,
                name,
                role: String(fd.get("role") ?? "").trim(),
                faction: String(fd.get("faction") ?? ""),
                race: String(fd.get("race") ?? ""),
                x: requiredNumber(fd, "x", "關係圖 X 座標"),
                y: requiredNumber(fd, "y", "關係圖 Y 座標"),
                note: String(fd.get("introduction") ?? "").trim(),
                image: requiredImageUrl(
                    fd,
                    "imageUrl",
                    "大頭貼",
                    AVATAR_IMAGE_BASE,
                ),
                fullBodyImage: requiredImageUrl(
                    fd,
                    "fullBodyUrl",
                    "全身照",
                    FULL_BODY_IMAGE_BASE,
                ),
            };
            if (mapX !== undefined && mapY !== undefined) {
                next.mapX = mapX;
                next.mapY = mapY;
            }
            if (birthYear !== undefined) next.birthYear = birthYear;
            if (deathYear !== undefined) next.deathYear = deathYear;
            const current = state.doc;
            if (!current) return;
            /** @type {CharacterChange[]} */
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
                const year = model.activeYearOf(current, from);
                const label = year ? model.yearLabelFull(year) : from;
                if (seenYears.has(from)) {
                    throw new Error(`年份「${label}」只能設定一個變更點`);
                }
                seenYears.add(from);
                /** @type {CharacterChange} */
                const change = { from };
                const age = String(fd.get(field("age")) ?? "").trim();
                if (age) change.age = age;
                const role = String(fd.get(field("role")) ?? "").trim();
                if (role) change.role = role;
                const faction = String(fd.get(field("faction")) ?? "");
                if (faction) change.faction = faction;
                const note = String(fd.get(field("note")) ?? "").trim();
                if (note) change.note = note;
                const image = requiredImageUrl(
                    fd,
                    field("imageUrl"),
                    `大頭貼（${label}）`,
                    AVATAR_IMAGE_BASE,
                );
                if (image) change.image = image;
                const fullBody = requiredImageUrl(
                    fd,
                    field("fullBodyUrl"),
                    `全身照（${label}）`,
                    FULL_BODY_IMAGE_BASE,
                );
                if (fullBody) change.fullBodyImage = fullBody;
                const hidden = String(fd.get(field("hidden")) ?? "");
                if (hidden === "hidden") change.hidden = true;
                else if (hidden === "shown") change.hidden = false;
                if (Object.keys(change).length > 1) timeline.push(change);
            });
            if (timeline.length > 0) next.timeline = timeline;
            /** @type {PersonalYearChange[]} */
            const personalYears = [];
            const seenPersonalIds = new Set();
            const seenPersonalYearNumbers = new Set();
            form.querySelectorAll("[data-personal-card]").forEach((card) => {
                if (!(card instanceof HTMLElement)) return;
                const cardId = card.dataset.cardId ?? "";
                const personalId = card.dataset.personalId || cardId;
                if (!personalId || seenPersonalIds.has(personalId)) return;
                /** @param {string} fieldName */
                const field = (fieldName) =>
                    personalFieldName(cardId, fieldName);
                const era = String(fd.get(field("era")) ?? "").trim();
                const yearRaw = String(fd.get(field("year")) ?? "").trim();
                const yearNumber = Number(yearRaw);
                if (!era && yearRaw === "") return;
                if (!era) throw new Error("個人年份的年號不可空白");
                if (yearRaw === "" || !Number.isInteger(yearNumber)) {
                    throw new Error("個人年份的年份必須是整數");
                }
                const label = `${era}${yearNumber}年`;
                if (seenPersonalYearNumbers.has(yearNumber)) {
                    throw new Error(`個人年份「${label}」重複`);
                }
                seenPersonalYearNumbers.add(yearNumber);
                seenPersonalIds.add(personalId);
                /** @type {PersonalYearChange} */
                const entry = { id: personalId, era, year: yearNumber };
                const age = String(fd.get(field("age")) ?? "").trim();
                if (age) entry.age = age;
                const role = String(fd.get(field("role")) ?? "").trim();
                if (role) entry.role = role;
                const faction = String(fd.get(field("faction")) ?? "");
                if (faction) entry.faction = faction;
                const note = String(fd.get(field("note")) ?? "").trim();
                if (note) entry.note = note;
                const image = requiredImageUrl(
                    fd,
                    field("imageUrl"),
                    `大頭貼（個人年份 ${label}）`,
                    AVATAR_IMAGE_BASE,
                );
                if (image) entry.image = image;
                const fullBody = requiredImageUrl(
                    fd,
                    field("fullBodyUrl"),
                    `全身照（個人年份 ${label}）`,
                    FULL_BODY_IMAGE_BASE,
                );
                if (fullBody) entry.fullBodyImage = fullBody;
                if (Object.keys(entry).length <= 3) return;
                personalYears.push(entry);
            });
            if (personalYears.length > 0) {
                personalYears.sort((a, b) => a.year - b.year);
                next.personalYears = personalYears;
            }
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
    const visibleNodes = model.viewDocument(doc, state.activeYearId).nodes;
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
    if (model.activeYearOf(doc, state.activeYearId)) {
        draft.fromYear = /** @type {string} */ (state.activeYearId);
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
    const visibleNodes = model.viewDocument(doc, state.activeYearId).nodes;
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
    <p class="dialog__hint">全局年份用來建立整份文件的時間線：切換畫布左上角的全局年份分頁後，關係圖、世界地圖與角色資訊卡會套用該年份的人物狀態與連線。個別角色若只需要資訊卡專用的年份（例如不同時期的照片），請在人物編輯器的「個人年份」新增，不會影響全局年份。年號與年份數字組成完整名稱（例如「聖曆1827年」），選單等精簡處只顯示年份數字。年份依數字排序，且至少要保留一個全局年份。</p>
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
            applyDoc(updated, isNew ? { activeYearId: next.id } : {});
            if (isNew) onCreated?.(next);
        },
    });
}
