/**
 * Edit dialogs for nodes, edges, panels, factions, and races.
 * Each editor builds its form HTML, validates input in `onApply`, and commits
 * the change through `model` + `applyDoc`.
 */
import {
    AVATAR_IMAGE_BASE,
    FULL_BODY_IMAGE_BASE,
    MAP_H,
    MAP_W,
    RAINBOW_STOPS,
    RELATION_TYPES,
    RELATION_TYPE_LABELS,
    isRelationType,
} from "./constants.js";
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
import { icon } from "./icons.js";
import { openEdgeManager } from "./managers.js";
import * as model from "./model.js";
import { showToast } from "./render.js";
import { state } from "./state.js";
import { applyDoc } from "./store.js";
import { deleteNodeWithConfirm } from "./actions.js";

/** @typedef {import("./types.js").CharacterNode} CharacterNode */
/** @typedef {import("./types.js").Faction} Faction */
/** @typedef {import("./types.js").Panel} Panel */
/** @typedef {import("./types.js").Race} Race */
/** @typedef {import("./types.js").RelationEdge} RelationEdge */

/**
 * @param {CharacterNode} node
 * @param {boolean} isNew
 */
export function openNodeEditor(node, isNew) {
    const doc = state.doc;
    if (!doc) return;
    const intro = [node.background, node.note]
        .filter((text) => text && text.trim())
        .join("\n\n");
    /** @type {[string, string][]} */
    const factions = doc.factions.map((item) => [item.id, item.name]);
    /** @type {[string, string][]} */
    const races = doc.races.map((item) => [item.id, item.name]);
    const imageValue = imageFieldValue(node.image, AVATAR_IMAGE_BASE);
    const fullBodyValue = imageFieldValue(
        node.fullBodyImage,
        FULL_BODY_IMAGE_BASE,
    );
    const edgesHint = isNew
        ? "儲存人物後即可新增或編輯這位人物的連線。"
        : "開啟連線編輯視窗，可新增、編輯或刪除這位人物的連線。";
    const edgesEntry = isNew
        ? ""
        : `<button class="btn" type="button" id="open-node-edges">${icon("edit")}編輯連線</button>`;
    const html = `
    <p class="dialog__hint">修改會立即反映在圖面上。若修改識別碼，既有連線也會同步更新。</p>
    <section class="form-section">
      <h3 class="form-section__title">個人資料</h3>
      <div class="form-grid">
        ${inputField("識別碼", "id", node.id)}
        ${inputField("姓名", "name", node.name)}
        ${inputField("身分／職稱", "role", node.role, { full: true })}
        ${selectField("所屬陣營", "faction", node.faction, factions)}
        ${selectField("種族", "race", node.race, races)}
        ${textareaField("人物介紹", "introduction", intro, { full: true, rows: 5 })}
      </div>
    </section>
    <section class="form-section">
      <h3 class="form-section__title">照片</h3>
      <div class="form-grid">
        ${inputField("大頭貼", "imageUrl", imageValue, { full: true, placeholder: "例如：tim.png" })}
        ${inputField("全身照", "fullBodyUrl", fullBodyValue, { full: true, placeholder: "例如：tim.png" })}
        <div class="form-field form-field--full node-image-preview-row">
          <span class="dialog__hint">只填檔名時，大頭貼會自動補上 ./public/character/avatar/，全身照補上 ./public/character/full_body/；外部圖片請填完整網址（https://…）；留空則不顯示圖片。</span>
          <button class="btn" type="button" id="open-node-image-preview">預覽照片</button>
        </div>
      </div>
    </section>
    <section class="form-section">
      <h3 class="form-section__title">關係圖</h3>
      <div class="form-grid">
        ${inputField("關係圖 X 座標", "x", node.x, { type: "number" })}
        ${inputField("關係圖 Y 座標", "y", node.y, { type: "number" })}
        ${inputField("地圖 X 座標", "mapX", node.mapX ?? "", { type: "number", min: 0, max: MAP_W })}
        ${inputField("地圖 Y 座標", "mapY", node.mapY ?? "", { type: "number", min: 0, max: MAP_H })}
        <div class="form-field form-field--full">
          <span class="dialog__hint map-coord-hint">世界地圖座標以地圖左上角為原點（X 0–${MAP_W}、Y 0–${MAP_H}）。兩個欄位都留空表示不顯示在世界地圖；也可以在「世界地圖」編輯模式從未定位人物清單點選後點擊地圖放置，或直接拖曳已定位的標記微調。</span>
        </div>
        <div class="form-field form-field--full editor-section__action">
          <span class="dialog__hint">${edgesHint}</span>
          ${edgesEntry}
        </div>
      </div>
    </section>`;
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
            form.querySelector("#open-node-edges")?.addEventListener(
                "click",
                () => {
                    openEdgeManager(node.id);
                },
            );
        },
        onApply(fd) {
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
            /** @type {CharacterNode} */
            const next = {
                id,
                name,
                role: String(fd.get("role") ?? "").trim(),
                faction: String(fd.get("faction") ?? ""),
                race: String(fd.get("race") ?? ""),
                x: requiredNumber(fd, "x", "關係圖 X 座標"),
                y: requiredNumber(fd, "y", "關係圖 Y 座標"),
                background: "",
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
            const current = state.doc;
            if (!current) return;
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

/**
 * @param {string | undefined} sourceId
 */
export function openNewEdge(sourceId) {
    const doc = state.doc;
    if (!doc || !sourceId) return;
    if (!doc.nodes.some((node) => node.id === sourceId)) return;
    if (doc.nodes.length < 2) {
        showToast("至少需要兩位成員才能新增連線");
        return;
    }
    const target = doc.nodes.find((node) => node.id !== sourceId);
    if (!target) return;
    openEdgeEditor(
        {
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
        },
        true,
    );
}

/**
 * @param {RelationEdge} edge
 * @param {boolean} isNew
 */
export function openEdgeEditor(edge, isNew) {
    const doc = state.doc;
    if (!doc) return;
    /** @type {[string, string][]} */
    const nodeOptions = doc.nodes.map((node) => [
        node.id,
        `${node.name}（${node.id}）`,
    ]);
    /** @type {[string, string][]} */
    const typeOptions = RELATION_TYPES.map((type) => [
        type,
        RELATION_TYPE_LABELS[type],
    ]);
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
    </div>`;
    openEditor({
        title: isNew ? "新增人物連線" : `編輯人物連線｜${edge.label}`,
        formId: "edge-editor-form",
        html,
        onApply(fd) {
            const type = String(fd.get("type") ?? "bond");
            if (!isRelationType(type)) throw new Error("關係類型無效");
            const next = {
                ...edge,
                label: requiredText(fd, "label", "關係描述"),
                type,
                from: String(fd.get("from") ?? ""),
                to: String(fd.get("to") ?? ""),
                curve: requiredNumber(fd, "curve", "曲線弧度"),
                both: fd.get("both") === "on",
            };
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
    const html = `
    <p class="dialog__hint">陣營用於人物資訊卡上的標籤。刪除仍有人員所屬的陣營時，那些人會自動改歸「中立」。</p>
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
    const rainbow = Boolean(race.gradient && race.gradient.length >= 2);
    const html = `
    <p class="dialog__hint">種族決定人物卡片的配色與圖例。刪除仍有人員所屬的種族時，那些人會自動改歸「未知」。</p>
    <div class="form-grid">
      ${inputField("識別碼", "id", race.id, { disabled: !isNew })}
      ${inputField("名稱", "name", race.name)}
      ${inputField("卡片底色", "fill", race.colors.fill, { type: "color" })}
      ${inputField("邊框與強調色", "stroke", race.colors.stroke, { type: "color" })}
      ${inputField("文字色", "textColor", race.colors.text, { type: "color" })}
      <div class="form-field">
        <label class="form-check"><input type="checkbox" name="rainbow"${rainbow ? " checked" : ""}> 使用彩虹漸層底色</label>
      </div>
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
            if (fd.get("rainbow") === "on") {
                next.gradient =
                    race.gradient && race.gradient.length >= 2
                        ? [...race.gradient]
                        : [...RAINBOW_STOPS];
            }
            const doc = state.doc;
            if (!doc) return;
            const updated = isNew
                ? model.addRace(doc, next)
                : model.replaceRace(doc, race.id, next);
            applyDoc(updated);
        },
    });
}
