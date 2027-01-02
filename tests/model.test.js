import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import * as model from "../js/data/model.js";

const COLORS = {
    fill: "#eef5fc",
    stroke: "#9fc2e3",
    text: "#365b7d",
};

/**
 * @param {Partial<import("../js/core/types.js").CharacterYearChange>} overrides
 */
function baseChange(overrides = {}) {
    return {
        id: "c1",
        year: 1827,
        globalYearId: "base",
        faction: "f1",
        role: "主角",
        note: "備註",
        ...overrides,
    };
}

function makeDoc() {
    return {
        schemaVersion: 1,
        nodes: [
            {
                id: "a",
                name: "甲",
                race: "r1",
                x: 100,
                y: 120,
                changes: [baseChange()],
                images: [
                    {
                        id: "im1",
                        year: 1827,
                        globalYearId: "base",
                        image: "",
                        fullBodyImage: "",
                    },
                ],
            },
            {
                id: "b",
                name: "乙",
                race: "unknown",
                x: 400,
                y: 240,
                changes: [
                    {
                        id: "c1",
                        year: 1827,
                        globalYearId: "base",
                        faction: "neutral",
                        role: "配角",
                        note: "",
                    },
                ],
            },
            {
                id: "c",
                name: "丙",
                race: "r1",
                x: 700,
                y: 360,
                changes: [
                    {
                        id: "c1",
                        year: 1827,
                        globalYearId: "base",
                        faction: "f1",
                        note: "",
                    },
                ],
            },
        ],
        edges: [
            {
                id: "e1",
                from: "a",
                to: "b",
                label: "朋友",
                type: "bond",
                curve: 12,
                both: false,
            },
            {
                id: "e2",
                from: "b",
                to: "c",
                label: "家人",
                type: "family",
                curve: 0,
                both: true,
            },
        ],
        factions: [
            { id: "neutral", name: "中立", colors: { ...COLORS } },
            { id: "f1", name: "陣營一", colors: { ...COLORS } },
        ],
        races: [
            { id: "unknown", name: "未知", colors: { ...COLORS } },
            { id: "r1", name: "種族一", colors: { ...COLORS } },
        ],
        relationColors: {
            family: "#e05656",
            hierarchy: "#d98c2b",
            bond: "#4f9b76",
            deal: "#3b82c4",
            conflict: "#c43b3b",
            identity: "#8a83d5",
        },
        fallbacks: { faction: "neutral", race: "unknown" },
        years: [{ id: "base", year: 1827 }],
    };
}

function snapshot(doc) {
    return JSON.stringify(doc);
}

/**
 * @param {(doc: ReturnType<typeof makeDoc>) => any} mutate
 */
function withFixture(mutate) {
    const doc = makeDoc();
    assert.equal(model.validateDocument(doc), null);
    const before = snapshot(doc);
    const result = mutate(doc);
    assert.equal(snapshot(doc), before);
    return { doc, result };
}

function makeYearDoc() {
    const doc = makeDoc();
    doc.years = [
        { id: "y1", year: 1818 },
        { id: "y2", year: 1827 },
        { id: "y3", year: 1835 },
    ];
    for (const node of doc.nodes) {
        node.changes = node.changes.map((entry) => ({
            ...entry,
            year: 1827,
            globalYearId: "y2",
        }));
    }
    for (const node of doc.nodes) {
        if (node.images) {
            node.images = node.images.map((entry) => ({
                ...entry,
                year: 1827,
                globalYearId: "y2",
            }));
        }
    }
    return doc;
}

/* ------------------------------ Data files ------------------------------- */

test("published data files combine into a valid document", () => {
    const parts = {};
    for (const { key, file, array } of model.DOCUMENT_DATA_FILES) {
        const content = JSON.parse(readFileSync(`data/${file}`, "utf8"));
        if (array) assert.ok(Array.isArray(content), `data/${file}`);
        parts[key] = content;
    }
    const doc = model.combineDocument(parts);
    assert.equal(model.validateDocument(doc), null);
    assert.ok(doc.nodes.length > 0);
    assert.ok(doc.years.length > 0);
    for (const node of doc.nodes) {
        assert.ok(Array.isArray(node.changes) && node.changes.length > 0);
    }
});

test("splitDocument and combineDocument round-trip a document", () => {
    const doc = makeDoc();
    const parts = model.splitDocument(doc);
    assert.deepEqual(model.combineDocument(parts), doc);
});

/* ------------------------------ Validation ------------------------------- */

test("validateDocument accepts the fixture document", () => {
    assert.equal(model.validateDocument(makeDoc()), null);
});

test("validateDocument rejects non-object and wrong top-level shapes", () => {
    for (const value of [null, undefined, 1, "x", [], true]) {
        assert.equal(
            model.validateDocument(value),
            "JSON 最外層必須是完整文件物件",
        );
    }
    const wrongVersion = makeDoc();
    wrongVersion.schemaVersion = 2;
    assert.match(model.validateDocument(wrongVersion), /不支援的文件版本/);

    const missingArrays = makeDoc();
    delete missingArrays.nodes;
    assert.match(model.validateDocument(missingArrays), /缺少 nodes/);

    const missingColors = makeDoc();
    delete missingColors.relationColors;
    assert.match(model.validateDocument(missingColors), /relationColors/);

    const missingFallbacks = makeDoc();
    delete missingFallbacks.fallbacks;
    assert.match(model.validateDocument(missingFallbacks), /fallbacks/);

    const badFallback = makeDoc();
    badFallback.fallbacks = { faction: "bad id!", race: "unknown" };
    assert.match(model.validateDocument(badFallback), /fallbacks 設定格式錯誤/);

    const missingFallbackEntry = makeDoc();
    missingFallbackEntry.fallbacks = { faction: "missing", race: "unknown" };
    assert.match(model.validateDocument(missingFallbackEntry), /fallback 陣營/);
});

test("validateDocument rejects invalid factions", () => {
    const noNeutral = makeDoc();
    noNeutral.factions = noNeutral.factions.filter(
        (item) => item.id !== "neutral",
    );
    assert.match(model.validateDocument(noNeutral), /fallback 陣營/);

    const dupId = makeDoc();
    dupId.factions.push({
        id: "f1",
        name: "別名",
        colors: { ...COLORS },
    });
    assert.match(model.validateDocument(dupId), /陣營識別碼重複/);

    const dupName = makeDoc();
    dupName.factions.push({
        id: "f2",
        name: "陣營一",
        colors: { ...COLORS },
    });
    assert.match(model.validateDocument(dupName), /陣營名稱重複/);

    const badColors = makeDoc();
    badColors.factions[1].colors.fill = "red";
    assert.match(model.validateDocument(badColors), /顏色格式錯誤/);

    const badId = makeDoc();
    badId.factions[1].id = "bad id!";
    assert.match(model.validateDocument(badId), /陣營資料格式錯誤/);

    const emptyName = makeDoc();
    emptyName.factions[1].name = "   ";
    assert.match(model.validateDocument(emptyName), /陣營資料格式錯誤/);
});

test("validateDocument rejects invalid races", () => {
    const noUnknown = makeDoc();
    noUnknown.races = noUnknown.races.filter((item) => item.id !== "unknown");
    assert.match(model.validateDocument(noUnknown), /fallback 種族/);

    const dupId = makeDoc();
    dupId.races.push({ id: "r1", name: "別名", colors: { ...COLORS } });
    assert.match(model.validateDocument(dupId), /種族識別碼重複/);

    const dupName = makeDoc();
    dupName.races.push({ id: "r2", name: "種族一", colors: { ...COLORS } });
    assert.match(model.validateDocument(dupName), /種族名稱重複/);

    const badColors = makeDoc();
    badColors.races[1].colors.stroke = "#zzzzzz";
    assert.match(model.validateDocument(badColors), /顏色格式錯誤/);
});

test("validateDocument rejects invalid nodes and legacy fields", () => {
    const dup = makeDoc();
    dup.nodes[1].id = "a";
    assert.match(model.validateDocument(dup), /人物識別碼重複/);

    const badId = makeDoc();
    badId.nodes[0].id = "bad id!";
    assert.match(model.validateDocument(badId), /人物資料格式錯誤/);

    const badRace = makeDoc();
    badRace.nodes[0].race = "missing";
    assert.match(model.validateDocument(badRace), /不存在的種族/);

    const badCoords = makeDoc();
    badCoords.nodes[0].x = Number.NaN;
    assert.match(model.validateDocument(badCoords), /座標無效/);

    const legacy = makeDoc();
    legacy.nodes[0].role = "舊資料";
    assert.match(model.validateDocument(legacy), /舊版資料欄位/);

    const legacyTimeline = makeDoc();
    legacyTimeline.nodes[0].timeline = [{ from: "base" }];
    assert.match(model.validateDocument(legacyTimeline), /舊版資料欄位/);

    const missingChanges = makeDoc();
    delete missingChanges.nodes[0].changes;
    assert.match(model.validateDocument(missingChanges), /年份變動設定必須是陣列/);

    const emptyChanges = makeDoc();
    emptyChanges.nodes[0].changes = [];
    assert.match(model.validateDocument(emptyChanges), /至少需要一筆年份變動/);

    const badChangeShape = makeDoc();
    badChangeShape.nodes[0].changes[0].year = "1827";
    assert.match(model.validateDocument(badChangeShape), /年份變動格式錯誤/);

    const legacyEraChange = makeDoc();
    /** @type {Record<string, unknown>} */ (legacyEraChange.nodes[0].changes[0]).era = "聖曆";
    assert.match(model.validateDocument(legacyEraChange), /舊版年號欄位/);

    const legacyEraYear = makeDoc();
    /** @type {Record<string, unknown>} */ (legacyEraYear.years[0]).era = "聖曆";
    assert.match(model.validateDocument(legacyEraYear), /舊版年號欄位/);

    const dupChangeId = makeDoc();
    dupChangeId.nodes[0].changes = [
        baseChange({ id: "c1", year: 1820, globalYearId: undefined }),
        baseChange({ id: "c1" }),
    ];
    assert.match(model.validateDocument(dupChangeId), /年份變動識別碼重複/);

    const dupChangeYear = makeDoc();
    dupChangeYear.nodes[0].changes = [
        baseChange({ id: "c1", year: 1827 }),
        baseChange({ id: "c2", year: 1827 }),
    ];
    // Second entry is at 1827 without global link but same year number.
    assert.match(model.validateDocument(dupChangeYear), /年份變動重複|數字重複/);

    const unordered = makeDoc();
    unordered.nodes[0].changes = [
        baseChange({ id: "c2", year: 1827 }),
        baseChange({
            id: "c1",
            year: 1818,
            globalYearId: undefined,
        }),
    ];
    assert.match(model.validateDocument(unordered), /依時間先後排列/);

    const missingFaction = makeDoc();
    delete missingFaction.nodes[0].changes[0].faction;
    assert.match(model.validateDocument(missingFaction), /必須選擇陣營/);

    const badFaction = makeDoc();
    badFaction.nodes[0].changes[0].faction = "missing";
    assert.match(model.validateDocument(badFaction), /不存在的陣營/);

    const badLinked = makeDoc();
    badLinked.nodes[0].changes[0].globalYearId = "nope";
    assert.match(model.validateDocument(badLinked), /不存在的圖表年份/);

    const mismatchedLinked = makeDoc();
    mismatchedLinked.nodes[0].changes[0].year = 1820;
    assert.match(model.validateDocument(mismatchedLinked), /不一致/);

    const badHidden = makeDoc();
    badHidden.nodes[0].changes[0].hidden = "yes";
    assert.match(model.validateDocument(badHidden), /hidden 必須是布林值/);

    const badNote = makeDoc();
    badNote.nodes[0].changes[0].note = 5;
    assert.match(model.validateDocument(badNote), /必須是文字/);

    const badLifecycle = makeDoc();
    badLifecycle.nodes[0].birthYear = 1830;
    badLifecycle.nodes[0].deathYear = 1820;
    assert.match(model.validateDocument(badLifecycle), /卒年不可早於出生年/);

    const badBirth = makeDoc();
    badBirth.nodes[0].birthYear = 1.5;
    assert.match(model.validateDocument(badBirth), /出生年必須是整數/);
});

test("validateDocument validates image sets", () => {
    const badShape = makeDoc();
    badShape.nodes[0].images = {};
    assert.match(model.validateDocument(badShape), /圖片設定必須是陣列/);

    const badEntry = makeDoc();
    badEntry.nodes[0].images[0].year = "1827";
    assert.match(model.validateDocument(badEntry), /圖片資料格式錯誤/);

    const dupId = makeDoc();
    dupId.nodes[0].images.push({
        id: "im1",
        year: 1830,
        image: "x",
    });
    assert.match(model.validateDocument(dupId), /圖片識別碼重複/);

    const dupYear = makeDoc();
    dupYear.nodes[0].images.push({
        id: "im2",
        year: 1827,
        fullBodyImage: "x",
    });
    assert.match(model.validateDocument(dupYear), /圖片年份重複|數字重複/);

    const unordered = makeDoc();
    unordered.nodes[0].images = [
        { id: "im2", year: 1830 },
        { id: "im1", year: 1827 },
    ];
    assert.match(model.validateDocument(unordered), /圖片必須依時間先後排列/);

    const badImage = makeDoc();
    badImage.nodes[0].images[0].image = 42;
    assert.match(model.validateDocument(badImage), /圖片欄位 image 必須是文字/);

    const badLinked = makeDoc();
    badLinked.nodes[0].images[0].globalYearId = "missing";
    assert.match(model.validateDocument(badLinked), /圖片指向不存在的圖表年份/);
});

test("validateDocument accepts optional map positions within map bounds", () => {
    const doc = makeDoc();
    doc.nodes[0].mapX = 0;
    doc.nodes[0].mapY = 802;
    assert.equal(model.validateDocument(doc), null);
});

test("validateDocument rejects invalid map positions", () => {
    for (const [mapX, mapY, pattern] of [
        [10, undefined, /地圖座標無效/],
        [-1, 10, /地圖座標無效/],
        [10, 900, /地圖座標無效/],
    ]) {
        const doc = makeDoc();
        /** @type {any} */ (doc.nodes[0]).mapX = mapX;
        /** @type {any} */ (doc.nodes[0]).mapY = mapY;
        assert.match(model.validateDocument(doc), pattern);
    }
});

test("validateDocument accepts optional ability stats and habits", () => {
    const doc = makeDoc();
    doc.nodes[0].stats = {
        intelligence: 6,
        agility: 10,
        stamina: 7,
        strength: 6,
        defense: 7,
    };
    doc.nodes[0].habits = ["晨練", "早起"];
    assert.equal(model.validateDocument(doc), null);
});

test("validateDocument rejects invalid ability stats and habits", () => {
    const missing = makeDoc();
    /** @type {any} */ (missing.nodes[0]).stats = {
        intelligence: 6,
        agility: 10,
        stamina: 7,
        strength: 6,
    };
    assert.match(model.validateDocument(missing), /能力「防禦」需為 0–10 的數字/);

    const outOfRange = makeDoc();
    /** @type {any} */ (outOfRange.nodes[0]).stats = {
        intelligence: 11,
        agility: 10,
        stamina: 7,
        strength: 6,
        defense: 7,
    };
    assert.match(model.validateDocument(outOfRange), /能力「智力」需為 0–10 的數字/);

    const badHabits = makeDoc();
    /** @type {any} */ (badHabits.nodes[0]).habits = ["晨練", " "];
    assert.match(model.validateDocument(badHabits), /習慣項目必須是非空文字/);
});

test("addNode trims habits and drops an empty list", () => {
    const doc = makeDoc();
    const base = {
        id: "z",
        name: "己",
        race: "r1",
        x: 10,
        y: 10,
        changes: [baseChange()],
    };
    const added = model.addNode(doc, { ...base, habits: [" 晨練 ", "", "  "] });
    assert.deepEqual(added.nodes.at(-1).habits, ["晨練"]);
    const dropped = model.addNode(doc, { ...base, habits: [" ", ""] });
    assert.equal("habits" in dropped.nodes.at(-1), false);
});

test("personalYearsOf merges change and image years without duplicates", () => {
    const node = makeDoc().nodes[0];
    node.changes = [
        baseChange({ id: "c1", year: 1827, globalYearId: "base" }),
        baseChange({ id: "c2", year: 1818, globalYearId: undefined }),
    ];
    node.images = [
        {
            id: "im2",
            year: 1830,
            image: "b.png",
        },
        {
            id: "im1",
            year: 1827,
            globalYearId: "base",
            image: "a.png",
        },
    ];
    assert.deepEqual(
        model.personalYearsOf(node).map((year) => year.year),
        [1818, 1827, 1830],
    );
});

test("validateDocument rejects invalid edges", () => {
    const unknownNode = makeDoc();
    unknownNode.edges[0].to = "missing";
    assert.match(model.validateDocument(unknownNode), /指向不存在的人物/);

    const selfLoop = makeDoc();
    selfLoop.edges[0].to = "a";
    assert.match(model.validateDocument(selfLoop), /不能連接同一人/);

    const badType = makeDoc();
    /** @type {any} */ (badType.edges[0]).type = "nope";
    assert.match(model.validateDocument(badType), /類型無效/);

    const emptyLabel = makeDoc();
    emptyLabel.edges[0].label = " ";
    assert.match(model.validateDocument(emptyLabel), /缺少描述/);

    const badCurve = makeDoc();
    badCurve.edges[0].curve = 99999;
    assert.match(model.validateDocument(badCurve), /曲線弧度無效/);

    const badAnchor = makeDoc();
    badAnchor.edges[0].anchorFrom = { x: -1, y: 0 };
    assert.match(model.validateDocument(badAnchor), /端點無效/);

    const legacy = makeDoc();
    /** @type {any} */ (legacy.edges[0]).years = {};
    assert.match(model.validateDocument(legacy), /舊版年份設定/);

    const dup = makeDoc();
    dup.edges[1].id = "e1";
    assert.match(model.validateDocument(dup), /連線識別碼重複/);
});

test("validateDocument rejects invalid edge periods and timelines", () => {
    const doc = makeYearDoc();
    doc.edges[0].fromYear = "y2";
    doc.edges[0].toYear = "y3";
    doc.edges[0].timeline = [{ from: "y2", label: "新朋友" }];
    assert.equal(model.validateDocument(doc), null);

    const unknownFrom = makeYearDoc();
    unknownFrom.edges[0].fromYear = "nope";
    assert.match(model.validateDocument(unknownFrom), /起始年份不存在/);

    const inverted = makeYearDoc();
    inverted.edges[0].fromYear = "y3";
    inverted.edges[0].toYear = "y1";
    assert.match(model.validateDocument(inverted), /結束年份不可早於起始年份/);

    const badShape = makeYearDoc();
    /** @type {any} */ (badShape.edges[0]).timeline = {};
    assert.match(model.validateDocument(badShape), /年份變化設定必須是陣列/);

    const unknownTimelineYear = makeYearDoc();
    unknownTimelineYear.edges[0].timeline = [{ from: "y9", label: "新" }];
    assert.match(model.validateDocument(unknownTimelineYear), /指向不存在的年份/);

    const dupTimeline = makeYearDoc();
    dupTimeline.edges[0].timeline = [
        { from: "y1", label: "一" },
        { from: "y1", label: "二" },
    ];
    assert.match(model.validateDocument(dupTimeline), /年份變化重複/);

    const unordered = makeYearDoc();
    unordered.edges[0].timeline = [
        { from: "y2", label: "二" },
        { from: "y1", label: "一" },
    ];
    assert.match(model.validateDocument(unordered), /依時間先後排列/);

    const emptyLabel = makeYearDoc();
    emptyLabel.edges[0].timeline = [{ from: "y1", label: "  " }];
    assert.match(model.validateDocument(emptyLabel), /描述必須是非空文字/);

    const badType = makeYearDoc();
    /** @type {any} */ (badType.edges[0].timeline = [
        { from: "y1", type: "nope" },
    ]);
    assert.match(model.validateDocument(badType), /年份變化類型無效/);
});

test("validateDocument rejects invalid faction boxes and relationColors", () => {
    const badSize = makeDoc();
    badSize.factions[1].box = {
        x: 0,
        y: 0,
        width: 10,
        height: 100,
        colors: { ...COLORS },
    };
    assert.match(model.validateDocument(badSize), /圖表方框尺寸無效/);

    const badColors = makeDoc();
    badColors.factions[1].box = {
        x: 0,
        y: 0,
        width: 100,
        height: 100,
        colors: { ...COLORS, fill: "red" },
    };
    assert.match(model.validateDocument(badColors), /圖表方框顏色格式錯誤/);

    const badHidden = makeDoc();
    badHidden.factions[1].box = {
        x: 0,
        y: 0,
        width: 100,
        height: 100,
        hidden: "yes",
        colors: { ...COLORS },
    };
    assert.match(model.validateDocument(badHidden), /圖表方框隱藏設定無效/);

    const legacyPanels = makeDoc();
    legacyPanels.panels = [];
    assert.match(model.validateDocument(legacyPanels), /舊版 panels/);

    const badRelationColors = makeDoc();
    badRelationColors.relationColors.bond = "green";
    assert.match(
        model.validateDocument(badRelationColors),
        /relationColors\.bond/,
    );
});

/* -------------------------------- Nodes ---------------------------------- */

test("addNode adds a node, normalizes year entries, and does not mutate", () => {
    const { result } = withFixture((doc) =>
        model.addNode(doc, {
            id: "d",
            name: "丁",
            race: "r1",
            x: 10,
            y: 20,
            changes: [
                baseChange({ id: "c2", year: 1830, globalYearId: undefined, role: "成年" }),
                baseChange({ id: "c1" }),
            ],
            images: [
                { id: "im2", year: 1830, image: "b.png" },
                { id: "im1", year: 1827, globalYearId: "base", image: "a.png" },
            ],
        }),
    );
    assert.equal(result.nodes.length, 4);
    const added = result.nodes[3];
    assert.deepEqual(
        added.changes.map((entry) => entry.year),
        [1827, 1830],
    );
    assert.deepEqual(
        added.images.map((entry) => entry.year),
        [1827, 1830],
    );
});

test("addNode drops empty images and rejects invalid nodes", () => {
    const doc = makeDoc();
    const added = model.addNode(doc, {
        id: "d",
        name: "丁",
        race: "r1",
        x: 10,
        y: 20,
        changes: [baseChange()],
        images: [],
    });
    assert.equal("images" in added.nodes[3], false);

    assert.throws(
        () =>
            model.addNode(makeDoc(), {
                id: "a",
                name: "重複",
                race: "r1",
                x: 0,
                y: 0,
                changes: [baseChange()],
            }),
        /人物識別碼已存在/,
    );
    assert.throws(
        () =>
            model.addNode(makeDoc(), {
                id: "d",
                name: "丁",
                race: "missing",
                x: 0,
                y: 0,
                changes: [baseChange()],
            }),
        /種族不存在/,
    );
    assert.throws(
        () =>
            model.addNode(makeDoc(), {
                id: "d",
                name: "丁",
                race: "r1",
                x: 0,
                y: 0,
                changes: [baseChange({ faction: "missing" })],
            }),
        /不存在的陣營/,
    );
    assert.throws(
        () =>
            model.addNode(makeDoc(), {
                id: "d",
                name: "丁",
                race: "r1",
                x: 0,
                y: 0,
                changes: [],
            }),
        /至少需要一筆年份變動/,
    );
});

test("addNode stores valid map positions and rejects invalid ones", () => {
    const doc = makeDoc();
    const base = {
        id: "d",
        name: "丁",
        race: "r1",
        x: 10,
        y: 20,
        changes: [baseChange()],
    };
    const added = model.addNode(doc, { ...base, mapX: 12.5, mapY: 400 });
    assert.equal(added.nodes.at(-1).mapX, 12.5);
    assert.throws(
        () => model.addNode(makeDoc(), { ...base, mapX: 1 }),
        /地圖座標無效/,
    );
    assert.throws(
        () => model.addNode(makeDoc(), { ...base, mapX: -1, mapY: 1 }),
        /地圖座標無效/,
    );
});

test("replaceNode edits fields and renames ids across edges", () => {
    const { result } = withFixture((doc) =>
        model.replaceNode(doc, "a", {
            ...doc.nodes[0],
            id: "z",
            name: "甲改",
            x: 111,
            changes: [baseChange({ role: "改名後", note: "新介紹" })],
        }),
    );
    const node = result.nodes[0];
    assert.equal(node.id, "z");
    assert.equal(node.name, "甲改");
    assert.equal(node.x, 111);
    assert.equal(node.changes[0].role, "改名後");
    assert.equal(result.edges[0].from, "z");
    assert.equal(result.edges[1].from, "b");
});

test("replaceNode rejects missing nodes and duplicate or invalid ids", () => {
    assert.throws(
        () =>
            model.replaceNode(makeDoc(), "missing", makeDoc().nodes[0]),
        /找不到要編輯的人物/,
    );
    const doc = makeDoc();
    assert.throws(
        () =>
            model.replaceNode(doc, "a", { ...doc.nodes[0], id: "b" }),
        /人物識別碼已存在/,
    );
    assert.throws(
        () =>
            model.replaceNode(doc, "a", {
                ...doc.nodes[0],
                changes: [baseChange({ faction: "missing" })],
            }),
        /不存在的陣營/,
    );
});

test("deleteNode removes the node and its related edges only", () => {
    const { result } = withFixture((doc) => model.deleteNode(doc, "a"));
    assert.deepEqual(
        result.nodes.map((node) => node.id),
        ["b", "c"],
    );
    assert.deepEqual(
        result.edges.map((edge) => edge.id),
        ["e2"],
    );
});

/* -------------------------------- Edges ---------------------------------- */

test("addEdge adds an edge and normalizes curve and both", () => {
    const { result } = withFixture((doc) =>
        model.addEdge(doc, {
            id: "e3",
            from: "a",
            to: "c",
            label: "同事",
            type: "deal",
            curve: "7",
        }),
    );
    assert.equal(result.edges.length, 3);
    assert.deepEqual(result.edges[2], {
        id: "e3",
        from: "a",
        to: "c",
        label: "同事",
        type: "deal",
        curve: 7,
        both: false,
    });
});

test("addEdge rejects duplicate ids, bad endpoints, self-loops, and bad input", () => {
    const doc = makeDoc();
    const edge = {
        id: "e3",
        from: "a",
        to: "c",
        label: "同事",
        type: "deal",
        curve: 0,
        both: false,
    };
    assert.throws(() => model.addEdge(doc, { ...edge, id: "e1" }), /連線識別碼已存在/);
    assert.throws(() => model.addEdge(doc, { ...edge, to: "missing" }), /終點人物不存在/);
    assert.throws(() => model.addEdge(doc, { ...edge, to: "a" }), /不能是同一位人物/);
    assert.throws(() => model.addEdge(doc, { ...edge, label: "" }), /請填寫關係描述/);
    /** @type {any} */ (edge.type) = "nope";
    assert.throws(() => model.addEdge(doc, edge), /關係類型無效/);
});

test("replaceEdge and deleteEdge update only the matching edge", () => {
    const { result } = withFixture((doc) =>
        model.replaceEdge(doc, {
            ...doc.edges[0],
            label: "摯友",
            curve: 3,
            both: true,
        }),
    );
    assert.equal(result.edges[0].label, "摯友");
    assert.equal(result.edges[0].both, true);
    assert.equal(result.edges[1].label, "家人");

    const deleted = model.deleteEdge(makeDoc(), "e1");
    assert.deepEqual(
        deleted.edges.map((edge) => edge.id),
        ["e2"],
    );
    assert.throws(
        () => model.replaceEdge(makeDoc(), { ...makeDoc().edges[0], id: "missing" }),
        /找不到要編輯的連線/,
    );
});

test("addEdge and replaceEdge normalize periods and change points", () => {
    const doc = makeYearDoc();
    const added = model.addEdge(doc, {
        id: "e3",
        from: "a",
        to: "c",
        label: "同事",
        type: "deal",
        fromYear: "y1",
        toYear: "y3",
        timeline: [
            { from: "y3", label: "敵人", type: "conflict" },
            { from: "y2", label: "同事" },
        ],
    });
    assert.deepEqual(
        added.edges[2].timeline.map((change) => change.from),
        ["y2", "y3"],
    );
    assert.equal(model.edgeCoversYear(added, added.edges[2], "y1"), true);
    assert.equal(model.edgeCoversYear(added, added.edges[2], "y3"), true);
    assert.equal(
        model.resolveEdgeForYear(added, added.edges[2], "y3").label,
        "敵人",
    );
    assert.equal(
        model.resolveEdgeForYear(added, added.edges[2], "y2").type,
        "deal",
    );

    const replaced = model.replaceEdge(added, {
        ...added.edges[2],
        fromYear: "",
        toYear: "",
        timeline: [],
    });
    assert.equal("fromYear" in replaced.edges[2], false);
    assert.equal("toYear" in replaced.edges[2], false);
    assert.equal("timeline" in replaced.edges[2], false);
    assert.equal(
        model.edgeCoversYear(doc, { ...doc.edges[0], fromYear: "y2", toYear: "y3" }, "y1"),
        false,
    );
});

/* ------------------------------ Factions --------------------------------- */

test("addFaction adds a trimmed faction without mutating the document", () => {
    const { result } = withFixture((doc) =>
        model.addFaction(doc, {
            id: "f2",
            name: "  陣營二  ",
            colors: { ...COLORS },
        }),
    );
    assert.equal(result.factions.length, 3);
    assert.equal(result.factions[2].name, "陣營二");
});

test("addFaction rejects duplicate ids/names and invalid fields", () => {
    const faction = { id: "f2", name: "陣營二", colors: { ...COLORS } };
    assert.throws(
        () => model.addFaction(makeDoc(), { ...faction, id: "f1" }),
        /陣營識別碼已存在/,
    );
    assert.throws(
        () => model.addFaction(makeDoc(), { ...faction, name: "陣營一" }),
        /陣營名稱已存在/,
    );
    assert.throws(
        () => model.addFaction(makeDoc(), { ...faction, id: "bad id!" }),
        /陣營識別碼/,
    );
    assert.throws(
        () => model.addFaction(makeDoc(), { ...faction, name: "  " }),
        /陣營名稱/,
    );
    assert.throws(
        () =>
            model.addFaction(makeDoc(), {
                ...faction,
                colors: { ...COLORS, fill: "red" },
            }),
        /陣營顏色格式錯誤/,
    );
});

test("replaceFaction edits a faction while keeping its id stable", () => {
    const { result } = withFixture((doc) =>
        model.replaceFaction(doc, "f1", {
            id: "f1",
            name: "陣營一改",
            colors: { ...COLORS, fill: "#ffffff" },
        }),
    );
    assert.deepEqual(result.factions[1], {
        id: "f1",
        name: "陣營一改",
        colors: { ...COLORS, fill: "#ffffff" },
    });
    assert.throws(
        () =>
            model.replaceFaction(makeDoc(), "f1", {
                id: "f2",
                name: "改名",
                colors: { ...COLORS },
            }),
        /不可修改/,
    );
    assert.throws(
        () => model.replaceFaction(makeDoc(), "missing", makeDoc().factions[0]),
        /找不到要編輯的陣營/,
    );
    assert.throws(
        () =>
            model.replaceFaction(makeDoc(), "f1", {
                id: "f1",
                name: "中立",
                colors: { ...COLORS },
            }),
        /陣營名稱已存在/,
    );
});

test("deleteFaction remaps change entries to the fallback and protects the fallback", () => {
    const { result } = withFixture((doc) => model.deleteFaction(doc, "f1"));
    assert.deepEqual(
        result.factions.map((faction) => faction.id),
        ["neutral"],
    );
    assert.ok(
        result.nodes.every((node) =>
            node.changes.every((entry) => entry.faction === "neutral"),
        ),
    );
    assert.throws(
        () => model.deleteFaction(makeDoc(), "neutral"),
        /不能刪除/,
    );
});

/* -------------------------------- Races ---------------------------------- */

test("addRace trims names and validates", () => {
    const { result } = withFixture((doc) =>
        model.addRace(doc, {
            id: "r2",
            name: "  種族二  ",
            colors: { ...COLORS },
        }),
    );
    assert.equal(result.races[2].name, "種族二");
    assert.throws(
        () =>
            model.addRace(makeDoc(), {
                id: "r2",
                name: "種族二",
                colors: { ...COLORS, text: "blue" },
            }),
        /顏色格式錯誤/,
    );
    assert.throws(
        () =>
            model.addRace(makeDoc(), {
                id: "r1",
                name: "重複",
                colors: { ...COLORS },
            }),
        /種族識別碼已存在/,
    );
});

test("replaceRace keeps ids stable and updates colors", () => {
    const { result } = withFixture((doc) =>
        model.replaceRace(doc, "r1", {
            id: "r1",
            name: "種族一改",
            colors: { ...COLORS, fill: "#000000" },
        }),
    );
    assert.equal(result.races[1].name, "種族一改");
    assert.equal(result.races[1].colors.fill, "#000000");
    assert.throws(
        () =>
            model.replaceRace(makeDoc(), "missing", {
                id: "missing",
                name: "x",
                colors: { ...COLORS },
            }),
        /找不到要編輯的種族/,
    );
});

test("deleteRace falls members back to unknown and protects unknown", () => {
    const { result } = withFixture((doc) => model.deleteRace(doc, "r1"));
    assert.deepEqual(
        result.races.map((race) => race.id),
        ["unknown"],
    );
    assert.ok(result.nodes.every((node) => node.race === "unknown"));
    assert.throws(() => model.deleteRace(makeDoc(), "unknown"), /不能刪除/);
});

/* ----------------------------- Faction boxes ----------------------------- */

/**
 * @param {ReturnType<typeof makeDoc>} doc
 * @param {string} factionId
 * @returns {any}
 */
function withBox(doc, factionId) {
    const faction = doc.factions.find((item) => item.id === factionId);
    faction.box = {
        x: 10,
        y: 20,
        width: 300,
        height: 200,
        colors: { ...COLORS },
    };
    return doc;
}

test("createFactionBox centers a new box on the chart and copies colors", () => {
    const doc = makeDoc();
    const box = model.createFactionBox(doc, COLORS);
    // Nodes span x 100..924 and y 120..448 (NODE_W 224, NODE_H 88).
    assert.deepEqual(box, {
        x: 137,
        y: 9,
        width: 750,
        height: 550,
        colors: { ...COLORS },
    });
    assert.notEqual(box.colors, COLORS);
    const empty = { ...doc, nodes: [] };
    const emptyBox = model.createFactionBox(empty, COLORS);
    assert.equal(emptyBox.width, 750);
    assert.equal(emptyBox.height, 550);
    assert.equal(model.chartCenterOf(empty).x, 1350);
});

test("replacing a faction with a newly added box moves it topmost", () => {
    const doc = makeDoc();
    withBox(doc, "f1");
    doc.factions = [doc.factions[1], doc.factions[0]];
    const result = model.replaceFaction(doc, "neutral", {
        ...doc.factions[1],
        box: {
            x: 1,
            y: 2,
            width: 300,
            height: 200,
            colors: { ...COLORS },
        },
    });
    assert.deepEqual(
        result.factions.map((faction) => faction.id),
        ["f1", "neutral"],
    );
    assert.equal(result.factions[1].box?.width, 300);
    assert.equal(result.factions[1].box?.hidden, undefined);
    // Editing a faction that already has a box keeps its list position.
    const edited = model.replaceFaction(doc, "f1", {
        ...doc.factions[0],
        colors: { ...COLORS, fill: "#ffffff" },
    });
    assert.deepEqual(
        edited.factions.map((faction) => faction.id),
        ["f1", "neutral"],
    );
});

test("setFactionBoxHidden hides in place and re-shows at chart center topmost", () => {
    const doc = makeDoc();
    withBox(doc, "f1");
    const hidden = model.setFactionBoxHidden(doc, "f1", true);
    assert.equal(hidden.factions[1].box?.hidden, true);
    assert.equal(hidden.factions[1].box?.x, 10);
    const away = withBox(makeDoc(), "neutral");
    away.factions[0].box.hidden = true;
    away.factions[0].box.x = 999;
    away.factions[0].box.y = 999;
    const shown = model.setFactionBoxHidden(away, "neutral", false);
    assert.equal(shown.factions[1].id, "neutral");
    assert.equal(shown.factions[1].box?.hidden, undefined);
    assert.equal(shown.factions[1].box?.x, 362);
    assert.equal(shown.factions[1].box?.y, 184);
    assert.throws(
        () => model.setFactionBoxHidden(makeDoc(), "neutral", false),
        /沒有圖表方框/,
    );
});

test("addFaction and replaceFaction reject invalid boxes", () => {
    const faction = { id: "f2", name: "陣營二", colors: { ...COLORS } };
    assert.throws(
        () =>
            model.addFaction(makeDoc(), {
                ...faction,
                box: {
                    x: 0,
                    y: 0,
                    width: 10,
                    height: 100,
                    colors: { ...COLORS },
                },
            }),
        /圖表方框尺寸無效/,
    );
    assert.throws(
        () =>
            model.replaceFaction(makeDoc(), "f1", {
                ...makeDoc().factions[1],
                box: {
                    x: 0,
                    y: 0,
                    width: 100,
                    height: 100,
                    colors: { ...COLORS, fill: "x" },
                },
            }),
        /圖表方框顏色格式錯誤/,
    );
});

test("deleteFaction removes the faction together with its box", () => {
    const doc = withBox(makeDoc(), "f1");
    const result = model.deleteFaction(doc, "f1");
    assert.equal(result.factions.some((item) => item.id === "f1"), false);
    assert.equal(
        result.factions.some((item) => item.box),
        false,
    );
});

test("moveListItem reorders top-level lists, clamps edges, and never mutates input", () => {
    const doc = makeDoc();
    const before = snapshot(doc);
    const nodes = model.moveListItem(doc, "nodes", "a", 1);
    assert.deepEqual(
        nodes.nodes.map((node) => node.id),
        ["b", "a", "c"],
    );
    assert.equal(model.validateDocument(nodes), null);
    assert.deepEqual(model.moveListItem(doc, "nodes", "a", -1), doc);
    assert.deepEqual(model.moveListItem(doc, "nodes", "c", 1), doc);
    assert.deepEqual(model.moveListItem(doc, "nodes", "missing", 1), doc);
    const factions = model.moveListItem(doc, "factions", "f1", -1);
    assert.deepEqual(
        factions.factions.map((item) => item.id),
        ["f1", "neutral"],
    );
    const races = model.moveListItem(doc, "races", "unknown", 1);
    assert.deepEqual(
        races.races.map((item) => item.id),
        ["r1", "unknown"],
    );
    assert.equal(snapshot(doc), before);
});

test("reorderList matches the given id order and returns the same doc when unchanged", () => {
    const doc = makeDoc();
    const reordered = model.reorderList(doc, "nodes", ["c", "a", "b"]);
    assert.deepEqual(
        reordered.nodes.map((node) => node.id),
        ["c", "a", "b"],
    );
    assert.equal(model.validateDocument(reordered), null);
    assert.equal(model.reorderList(doc, "nodes", ["a", "b", "c"]), doc);
    const partial = model.reorderList(doc, "factions", ["f1", "missing"]);
    assert.deepEqual(
        partial.factions.map((item) => item.id),
        ["f1", "neutral"],
    );
    assert.deepEqual(
        model.reorderList(doc, "races", []).races.map((item) => item.id),
        ["unknown", "r1"],
    );
});

test("uniqueId picks the first free numeric suffix", () => {
    assert.equal(model.uniqueId("c", ["c1", "c3"]), "c2");
    assert.equal(model.uniqueId("c", []), "c1");
});

test("relatedEdges returns edges where the node is from or to", () => {
    const doc = makeDoc();
    assert.deepEqual(
        model.relatedEdges(doc, "a").map((edge) => edge.id),
        ["e1"],
    );
    assert.deepEqual(
        model.relatedEdges(doc, "b").map((edge) => edge.id),
        ["e1", "e2"],
    );
});

/* -------------------------------- Years ---------------------------------- */

test("addYear inserts centered years chronologically and rejects duplicates", () => {
    const doc = makeYearDoc();
    const result = model.addYear(doc, { id: "y0", year: 1800 });
    assert.deepEqual(
        result.years.map((year) => year.id),
        ["y0", "y1", "y2", "y3"],
    );
    assert.equal(model.yearLabelFull(result.years[0]), "聖曆1800年");
    assert.throws(
        () => model.addYear(doc, { id: "y2", year: 1820 }),
        /年份識別碼已存在/,
    );
    assert.throws(
        () => model.addYear(doc, { id: "y9", year: 1827 }),
        /年份重複/,
    );
    assert.throws(
        () => model.addYear(doc, { id: "y9", year: 1827.5 }),
        /年份必須是整數/,
    );
});

test("replaceYear syncs linked entries, re-sorts, and rejects inversions", () => {
    const doc = makeYearDoc();
    doc.nodes[0].changes.push(
        baseChange({ id: "c2", year: 1830, globalYearId: "y3" }),
    );
    // y3 is 1835; fix entry to match it.
    doc.nodes[0].changes[1].year = 1835;
    doc.nodes[0].images.push({
        id: "im2",
        year: 1835,
        globalYearId: "y3",
        image: "b.png",
    });
    const result = model.replaceYear(doc, "y3", {
        id: "y3",
        year: 1840,
    });
    const node = result.nodes[0];
    assert.equal(node.changes[1].year, 1840);
    assert.equal(node.images[1].year, 1840);
    assert.equal(model.yearLabelFull(result.years[2]), "聖曆1840年");

    // Renumbering y1 to 1830 collides with an existing entry in the node.
    const collision = makeYearDoc();
    collision.nodes[0].changes = [
        baseChange({ id: "c1", year: 1818, globalYearId: "y1", role: "少年" }),
        baseChange({ id: "c2" }),
        baseChange({
            id: "c3",
            year: 1830,
            globalYearId: undefined,
            role: "成年",
        }),
    ];
    assert.throws(
        () =>
            model.replaceYear(collision, "y1", {
                id: "y1",
                year: 1830,
            }),
        /年份變動/,
    );

    // Reordering that inverts an edge period is rejected.
    const inverted = makeYearDoc();
    inverted.edges[0].fromYear = "y2";
    inverted.edges[0].toYear = "y3";
    assert.throws(
        () =>
            model.replaceYear(inverted, "y3", {
                id: "y3",
                year: 1800,
            }),
        /結束年份不可早於起始年份/,
    );
    assert.throws(
        () => model.replaceYear(makeYearDoc(), "missing", { id: "missing", year: 1800 }),
        /找不到要編輯的年份/,
    );
});

test("deleteYear unlinks character entries and adjusts edges", () => {
    const doc = makeYearDoc();
    doc.nodes[0].changes.push(
        baseChange({
            id: "c2",
            year: 1835,
            globalYearId: "y3",
            role: "後期",
        }),
    );
    doc.nodes[0].images.push({
        id: "im2",
        year: 1835,
        globalYearId: "y3",
        image: "late.png",
    });
    doc.edges[0].fromYear = "y2";
    doc.edges[0].toYear = "y3";
    doc.edges[0].timeline = [{ from: "y3", label: "後期" }];
    doc.edges[1].fromYear = "y3";
    doc.edges[1].toYear = "y3";

    const result = model.deleteYear(doc, "y3");
    assert.deepEqual(
        result.years.map((year) => year.id),
        ["y1", "y2"],
    );
    // Entries linked to the deleted year become custom years and are kept.
    const later = result.nodes[0].changes[1];
    assert.equal(later.year, 1835);
    assert.equal(later.role, "後期");
    assert.equal("globalYearId" in later, false);
    const laterImage = result.nodes[0].images[1];
    assert.equal(laterImage.year, 1835);
    assert.equal(laterImage.image, "late.png");
    assert.equal("globalYearId" in laterImage, false);
    // Edge period pointing to the deleted end shrinks to the previous year;
    // the edge that only existed in y3 is dropped, and its timeline entry too.
    assert.deepEqual(
        result.edges.map((edge) => edge.id),
        ["e1"],
    );
    assert.equal(result.edges[0].toYear, "y2");
    assert.equal(result.edges[0].timeline, undefined);

    // Deleting a middle year uses the nearest surviving bounds.
    const middle = makeYearDoc();
    middle.edges[0].fromYear = "y1";
    middle.edges[0].toYear = "y3";
    middle.edges[0].timeline = [{ from: "y2", label: "中期" }];
    const afterMiddle = model.deleteYear(middle, "y2");
    assert.equal(afterMiddle.edges[0].fromYear, "y1");
    assert.equal(afterMiddle.edges[0].toYear, "y3");
    assert.equal(afterMiddle.edges[0].timeline, undefined);

    assert.throws(() => model.deleteYear(makeDoc(), "base"), /至少需要保留一個顯示年份/);
    assert.throws(() => model.deleteYear(doc, "missing"), /找不到要刪除的年份/);
});

test("addNode and replaceNode preserve lifecycles and normalize year entries", () => {
    const doc = makeYearDoc();
    const added = model.addNode(doc, {
        id: "d",
        name: "丁",
        race: "r1",
        x: 1,
        y: 2,
        birthYear: 1800,
        deathYear: 1850,
        changes: [
            baseChange({ id: "c2", year: 1830, globalYearId: undefined, role: "成年" }),
            baseChange({ id: "c1", year: 1827, globalYearId: "y2", role: "少年" }),
        ],
    });
    const saved = added.nodes.at(-1);
    assert.equal(saved.birthYear, 1800);
    assert.equal(saved.deathYear, 1850);
    assert.deepEqual(
        saved.changes.map((entry) => entry.year),
        [1827, 1830],
    );

    assert.throws(
        () =>
            model.addNode(doc, {
                id: "d",
                name: "丁",
                race: "r1",
                x: 1,
                y: 2,
                changes: [baseChange({ globalYearId: "missing" })],
            }),
        /不存在的圖表年份/,
    );
});

/* ----------------------------- Resolution -------------------------------- */

test("resolveNodeAtYear inherits changes relative to the reference global year", () => {
    const node = {
        id: "x",
        name: "測試者",
        race: "r1",
        x: 0,
        y: 0,
        birthYear: 1800,
        changes: [
            {
                id: "c1",
                year: 1818,
                faction: "neutral",
                note: "少年時期",
            },
            {
                id: "c2",
                year: 1827,
                globalYearId: "base",
                faction: "f1",
                role: "主角",
                note: "成年介紹",
            },
            {
                id: "c3",
                year: 1830,
                faction: "neutral",
                role: "反叛者",
                age: "約 30",
                hidden: true,
            },
        ],
    };
    // Reference 1827: 1827 entry is default; 1818 overrides only what it defines.
    const at1818 = model.resolveNodeAtYear(
        node,
        { year: 1818 },
        { year: 1827 },
    );
    assert.equal(at1818.node.role, "主角");
    assert.equal(at1818.node.faction, "neutral");
    assert.equal(at1818.node.note, "少年時期");
    assert.equal(at1818.age, "18");

    const at1830 = model.resolveNodeAtYear(
        node,
        { year: 1830 },
        { year: 1827 },
    );
    assert.equal(at1830.node.role, "反叛者");
    assert.equal(at1830.node.faction, "neutral");
    assert.equal(at1830.node.note, "成年介紹");
    assert.equal(at1830.age, "約 30");
    assert.equal(at1830.status, "hidden");

    // Hidden can be restored by a later explicit false entry.
    node.changes.push({
        id: "c4",
        year: 1832,
        faction: "f1",
        role: "回歸者",
        hidden: false,
    });
    const at1833 = model.resolveNodeAtYear(
        node,
        { year: 1833 },
        { year: 1827 },
    );
    assert.equal(at1833.status, "present");
    assert.equal(at1833.node.role, "回歸者");
    assert.equal(at1833.node.faction, "f1");

    // Default data follows the active global year: with reference 1818 the
    // 1818 entry is the base, so 1827-only fields have not happened yet.
    const refEarly = model.resolveNodeAtYear(
        node,
        { year: 1818 },
        { year: 1818 },
    );
    assert.equal(refEarly.node.role, "");
    assert.equal(refEarly.node.faction, "neutral");
    assert.equal(refEarly.node.note, "少年時期");
});

test("lifecycle uses unborn and dead boundaries with the death year already dead", () => {
    const node = {
        id: "x",
        name: "測試者",
        race: "r1",
        x: 0,
        y: 0,
        birthYear: 1815,
        deathYear: 1830,
        changes: [baseChange({ year: 1827, globalYearId: "base" })],
    };
    const resolve = (year) =>
        model.resolveNodeAtYear(
            node,
            { year },
            { year: 1827 },
        );
    assert.equal(resolve(1814).status, "unborn");
    assert.equal(resolve(1815).status, "present");
    assert.equal(resolve(1830).status, "dead");
    assert.equal(resolve(1830).age, "15");
    assert.equal(resolve(1831).status, "dead");
    assert.equal(resolve(1814).age, "");

    const hidden = {
        ...node,
        birthYear: undefined,
        deathYear: undefined,
        changes: [
            baseChange({
                year: 1827,
                globalYearId: "base",
                hidden: true,
            }),
        ],
    };
    const hiddenAt1827 = model.resolveNodeAtYear(
        hidden,
        { year: 1827 },
        { year: 1827 },
    );
    assert.equal(hiddenAt1827.status, "hidden");
});

test("images pick the nearest year and prefer the newer set on a tie", () => {
    const node = {
        id: "x",
        name: "測試者",
        race: "r1",
        x: 0,
        y: 0,
        changes: [baseChange({ year: 1827, globalYearId: "base" })],
        images: [
            { id: "im1", year: 1818, image: "a1818.png" },
            {
                id: "im2",
                year: 1830,
                image: "a1830.png",
                fullBodyImage: "f1830.png",
            },
        ],
    };
    const at = (year) =>
        model.resolveNodeAtYear(
            node,
            { year },
            { year: 1827 },
        ).node;
    assert.equal(at(1810).image, "a1818.png");
    assert.equal(at(1820).image, "a1818.png");
    assert.equal(at(1824).image, "a1830.png"); // tie (6 vs 6) -> newer
    assert.equal(at(1825).image, "a1830.png");
    assert.equal(at(1830).image, "a1830.png");
    assert.equal(at(1810).fullBodyImage, "f1830.png");
    // Full-body resolves independently of avatar availability.
    node.images.push({
        id: "im3",
        year: 1825,
        fullBodyImage: "f1825.png",
    });
    assert.equal(at(1824).fullBodyImage, "f1825.png");
    assert.equal(at(1824).image, "a1830.png");
});

test("custom year helpers classify global and custom years", () => {
    const doc = makeYearDoc();
    const node = doc.nodes[0];
    node.changes.push(
        baseChange({ id: "c2", year: 1820, globalYearId: undefined, role: "少年" }),
    );
    assert.equal(model.isGlobalYear(doc, { year: 1827 }), true);
    assert.equal(model.isGlobalYear(doc, { year: 1820 }), false);
    assert.deepEqual(
        model.customYearsOf(doc, node).map((year) => year.year),
        [1820],
    );
    assert.equal(model.globalYearOf(doc, { year: 1818 })?.id, "y1");
    assert.equal(model.yearKeyOf({ year: 1820 }), "1820");
});

test("viewDocument and mapDocument resolve years and filter characters", () => {
    const doc = makeYearDoc();
    doc.nodes[0].birthYear = 1820;
    doc.nodes[1].deathYear = 1820;
    const view1818 = model.viewDocument(doc, "y1");
    assert.deepEqual(
        view1818.nodes.map((node) => node.id),
        ["b", "c"],
    );
    assert.equal(view1818.nodes[0].role, "配角");

    const view1827 = model.viewDocument(doc, "y2");
    assert.deepEqual(
        view1827.nodes.map((node) => node.id),
        ["a", "b", "c"],
    );
    assert.equal(view1827.nodes[0].role, "主角");

    const view1835 = model.viewDocument(doc, "y3");
    assert.deepEqual(
        view1835.nodes.map((node) => node.id),
        ["a", "b", "c"],
    );
    // Deceased characters stay in the graph view with their edges.
    assert.ok(view1835.edges.some((edge) => edge.from === "b"));

    const map1835 = model.mapDocument(doc, "y3");
    assert.deepEqual(
        map1835.nodes.map((node) => node.id),
        ["a", "c"],
    );
    assert.equal(map1835.edges.length, 0);

    doc.nodes[0].deathYear = 1820;
    const mapAfterDeath = model.mapDocument(doc, "y3");
    assert.deepEqual(
        mapAfterDeath.nodes.map((node) => node.id),
        ["c"],
    );
    const graphAfterDeath = model.viewDocument(doc, "y3");
    assert.deepEqual(
        graphAfterDeath.nodes.map((node) => node.id),
        ["a", "b", "c"],
    );
});

test("characterStatus and ageTextForYear wrappers honor the reference year", () => {
    const doc = makeYearDoc();
    doc.nodes[0].changes.push(
        baseChange({ id: "c2", year: 1818, globalYearId: "y1", role: "少年" }),
    );
    assert.equal(model.characterStatus(doc, doc.nodes[0], "y2", "y2"), "present");
    assert.equal(model.ageTextForYear(doc, doc.nodes[0], "y1", "y2"), "");
    doc.nodes[0].birthYear = 1800;
    assert.equal(model.ageTextForYear(doc, doc.nodes[0], "y1", "y2"), "18");
    assert.equal(
        model.resolveNodeForYear(doc, doc.nodes[0], "y1", "y2").role,
        "少年",
    );
    doc.nodes[1].deathYear = 1827;
    assert.equal(model.characterStatus(doc, doc.nodes[1], "y2"), "dead");
    assert.equal(model.characterStatus(doc, doc.nodes[1], "y1"), "present");
    assert.ok(
        !model
            .mapDocument(doc, "y2")
            .nodes.some((node) => node.id === doc.nodes[1].id),
    );
});

test("resolveProfileNode follows the global year or a custom year", () => {
    const doc = makeYearDoc();
    doc.nodes[0].changes.push(
        baseChange({
            id: "c2",
            year: 1820,
            globalYearId: undefined,
            role: "少年",
            note: "少年介紹",
        }),
    );
    doc.nodes[0].images = [
        {
            id: "im1",
            year: 1827,
            globalYearId: "y2",
            image: "adult.png",
            fullBodyImage: "adultf.png",
        },
        {
            id: "im2",
            year: 1820,
            image: "young.png",
        },
    ];
    const node = doc.nodes[0];
    const globalProfile = model.resolveProfileNode(doc, node, "y2", null);
    assert.equal(globalProfile.computedFromCustomYear, false);
    assert.equal(globalProfile.customYear, null);
    assert.equal(globalProfile.node.role, "主角");
    assert.equal(globalProfile.node.image, "adult.png");

    const customKey = model.yearKeyOf({ year: 1820 });
    const customProfile = model.resolveProfileNode(doc, node, "y2", customKey);
    assert.equal(customProfile.computedFromCustomYear, true);
    assert.deepEqual(customProfile.customYear, { year: 1820 });
    assert.equal(customProfile.node.role, "少年");
    assert.equal(customProfile.node.note, "少年介紹");
    assert.equal(customProfile.node.image, "young.png");

    // A global year is not a valid custom card year.
    const globalKey = model.yearKeyOf({ year: 1827 });
    const rejected = model.resolveProfileNode(doc, node, "y2", globalKey);
    assert.equal(rejected.computedFromCustomYear, false);
    assert.equal(rejected.node.role, "主角");

    // Custom years are resolved against the view's global year as reference.
    const customEarly = model.resolveProfileNode(doc, node, "y1", customKey);
    assert.equal(customEarly.computedFromCustomYear, true);
});

test("fallback ids come from doc.fallbacks and can point at other entries", () => {
    const doc = makeDoc();
    doc.fallbacks = { faction: "f1", race: "r1" };
    assert.equal(model.validateDocument(doc), null);
    assert.equal(model.fallbackFactionOf(doc)?.id, "f1");
    assert.equal(model.fallbackRaceOf(doc)?.id, "r1");
    const deleted = model.deleteRace(doc, "unknown");
    assert.ok(deleted.nodes.every((node) => node.race === "r1"));
});
