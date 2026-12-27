import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import * as model from "../js/data/model.js";

const COLORS = {
    fill: "#eef5fc",
    stroke: "#9fc2e3",
    text: "#365b7d",
};

function makeDoc() {
    return {
        schemaVersion: 1,
        nodes: [
            {
                id: "a",
                name: "甲",
                role: "主角",
                faction: "f1",
                race: "r1",
                x: 100,
                y: 120,
                note: "備註",
                image: "",
                fullBodyImage: "",
            },
            {
                id: "b",
                name: "乙",
                role: "配角",
                faction: "neutral",
                race: "unknown",
                x: 400,
                y: 240,
                note: "",
            },
            {
                id: "c",
                name: "丙",
                role: "",
                faction: "f1",
                race: "r1",
                x: 700,
                y: 360,
                note: "",
                image: "",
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
        panels: [
            {
                id: "p1",
                title: "方框一",
                subtitle: "SUB",
                x: 50,
                y: 60,
                width: 560,
                height: 360,
                colors: { ...COLORS },
            },
        ],
        factions: [
            { id: "neutral", name: "中立", colors: { ...COLORS } },
            { id: "f1", name: "陣營一", colors: { ...COLORS } },
        ],
        races: [
            { id: "unknown", name: "未知", colors: { ...COLORS } },
            {
                id: "r1",
                name: "種族一",
                colors: { ...COLORS },
            },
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
        years: [{ id: "base", era: "聖曆", year: 1827 }],
    };
}

function snapshot(doc) {
    return JSON.stringify(doc);
}

/**
 * Runs `mutate` against a fresh fixture and asserts the original document was
 * not mutated, returning the fixture and the result.
 * @param {(doc: ReturnType<typeof makeDoc>) => any} mutate
 */
function withFixture(mutate) {
    const doc = makeDoc();
    assert.equal(model.validateDocument(doc), null);
    const before = snapshot(doc);
    const result = mutate(doc);
    assert.equal(snapshot(doc), before, "original document must stay untouched");
    return { doc, result };
}

/* --------------------------- validateDocument ---------------------------- */

test("published data files combine into a valid document", () => {
    /** @type {Record<string, unknown>} */
    const parts = {};
    for (const { key, file } of model.DOCUMENT_DATA_FILES) {
        const raw = readFileSync(
            new URL(`../data/${file}`, import.meta.url),
            "utf8",
        );
        parts[key] = JSON.parse(raw);
    }
    const doc = model.combineDocument(parts);
    assert.equal(model.validateDocument(doc), null);
});

test("splitDocument and combineDocument round-trip a document", () => {
    const doc = makeDoc();
    assert.deepEqual(
        model.combineDocument(model.splitDocument(doc)),
        doc,
    );
});

test("validateDocument accepts the fixture document", () => {
    assert.equal(model.validateDocument(makeDoc()), null);
});

test("validateDocument rejects non-object and wrong top-level shapes", () => {
    assert.match(model.validateDocument(null), /最外層必須是完整文件物件/);
    assert.match(model.validateDocument([]), /最外層必須是完整文件物件/);
    assert.match(model.validateDocument("doc"), /最外層必須是完整文件物件/);
    assert.match(model.validateDocument(42), /最外層必須是完整文件物件/);

    const wrongVersion = makeDoc();
    wrongVersion.schemaVersion = 2;
    assert.match(model.validateDocument(wrongVersion), /不支援的文件版本：2/);

    for (const key of ["nodes", "edges", "panels"]) {
        const doc = makeDoc();
        delete doc[key];
        assert.match(
            model.validateDocument(doc),
            /文件缺少 nodes、edges 或 panels 陣列/,
            `missing ${key}`,
        );
    }
    for (const key of ["factions", "races"]) {
        const doc = makeDoc();
        delete doc[key];
        assert.match(
            model.validateDocument(doc),
            /文件缺少 factions 或 races 陣列/,
            `missing ${key}`,
        );
    }

    const noRelationColors = makeDoc();
    noRelationColors.relationColors = null;
    assert.match(model.validateDocument(noRelationColors), /缺少 relationColors 設定/);

    const noFallbacks = makeDoc();
    delete noFallbacks.fallbacks;
    assert.match(model.validateDocument(noFallbacks), /缺少 fallbacks 設定/);

    const badFallbacks = makeDoc();
    badFallbacks.fallbacks = { faction: "bad id!", race: "unknown" };
    assert.match(model.validateDocument(badFallbacks), /fallbacks 設定格式錯誤/);
});

test("validateDocument rejects invalid factions", () => {
    const noNeutral = makeDoc();
    noNeutral.factions = noNeutral.factions.filter((item) => item.id !== "neutral");
    assert.match(
        model.validateDocument(noNeutral),
        /必須保留 fallback 陣營：neutral/,
    );

    const dupId = makeDoc();
    dupId.factions.push({ id: "f1", name: "別名", colors: { ...COLORS } });
    assert.match(model.validateDocument(dupId), /陣營識別碼重複：f1/);

    const dupName = makeDoc();
    dupName.factions.push({ id: "f2", name: "陣營一", colors: { ...COLORS } });
    assert.match(model.validateDocument(dupName), /陣營名稱重複：陣營一/);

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
    assert.match(
        model.validateDocument(noUnknown),
        /必須保留 fallback 種族：unknown/,
    );

    const dupId = makeDoc();
    dupId.races.push({ id: "r1", name: "別名", colors: { ...COLORS } });
    assert.match(model.validateDocument(dupId), /種族識別碼重複：r1/);

    const dupName = makeDoc();
    dupName.races.push({ id: "r2", name: "種族一", colors: { ...COLORS } });
    assert.match(model.validateDocument(dupName), /種族名稱重複：種族一/);

    const badColors = makeDoc();
    badColors.races[1].colors.stroke = "blue";
    assert.match(model.validateDocument(badColors), /顏色格式錯誤/);

    const badId = makeDoc();
    badId.races[1].id = "bad id!";
    assert.match(model.validateDocument(badId), /種族資料格式錯誤/);

    const emptyName = makeDoc();
    emptyName.races[1].name = "";
    assert.match(model.validateDocument(emptyName), /種族資料格式錯誤/);
});

test("validateDocument rejects invalid nodes", () => {
    const dupId = makeDoc();
    dupId.nodes[1].id = "a";
    assert.match(model.validateDocument(dupId), /人物識別碼重複：a/);

    const badId = makeDoc();
    badId.nodes[0].id = "bad id!";
    assert.match(model.validateDocument(badId), /人物資料格式錯誤/);

    const emptyName = makeDoc();
    emptyName.nodes[0].name = "  ";
    assert.match(model.validateDocument(emptyName), /人物資料格式錯誤/);

    const missingFaction = makeDoc();
    missingFaction.nodes[0].faction = "missing";
    assert.match(
        model.validateDocument(missingFaction),
        /人物「甲」指向不存在的陣營 missing/,
    );

    const missingRace = makeDoc();
    missingRace.nodes[0].race = "missing";
    assert.match(
        model.validateDocument(missingRace),
        /人物「甲」指向不存在的種族 missing/,
    );

    const badCoords = makeDoc();
    badCoords.nodes[0].x = Number.NaN;
    assert.match(model.validateDocument(badCoords), /座標無效/);

    const stringCoords = makeDoc();
    stringCoords.nodes[1].y = "240";
    assert.match(model.validateDocument(stringCoords), /座標無效/);

    const badFullBody = makeDoc();
    badFullBody.nodes[1].fullBodyImage = 123;
    assert.match(model.validateDocument(badFullBody), /全身照網址必須是文字/);
});

test("validateDocument accepts optional map positions within map bounds", () => {
    const doc = makeDoc();
    doc.nodes[0].mapX = 0;
    doc.nodes[0].mapY = 802;
    doc.nodes[1].mapX = 401.5;
    doc.nodes[1].mapY = 250.25;
    assert.equal(model.validateDocument(doc), null);
    assert.equal(model.hasMapPosition(doc.nodes[0]), true);
    assert.equal(model.hasMapPosition(doc.nodes[2]), false);
});

test("validateDocument rejects invalid map positions", () => {
    const missingY = makeDoc();
    missingY.nodes[0].mapX = 100;
    assert.match(model.validateDocument(missingY), /地圖座標無效/);

    const negative = makeDoc();
    negative.nodes[0].mapX = -1;
    negative.nodes[0].mapY = 100;
    assert.match(model.validateDocument(negative), /地圖座標無效/);

    const tooFar = makeDoc();
    tooFar.nodes[0].mapX = 100;
    tooFar.nodes[0].mapY = 802.1;
    assert.match(model.validateDocument(tooFar), /地圖座標無效/);

    const asText = makeDoc();
    asText.nodes[0].mapX = "100";
    asText.nodes[0].mapY = 100;
    assert.match(model.validateDocument(asText), /地圖座標無效/);
});

test("addNode stores valid map positions and rejects invalid ones", () => {
    const base = makeDoc();
    const { result } = withFixture((doc) =>
        model.addNode(doc, {
            ...doc.nodes[0],
            id: "d",
            name: "丁",
            mapX: 120.5,
            mapY: 300,
        }),
    );
    assert.equal(result.nodes.at(-1).mapX, 120.5);
    assert.equal(result.nodes.at(-1).mapY, 300);
    assert.throws(
        () =>
            model.addNode(base, {
                ...base.nodes[0],
                id: "d",
                name: "丁",
                mapX: 900,
                mapY: 100,
            }),
        /地圖座標無效/,
    );
    assert.throws(
        () =>
            model.addNode(base, {
                ...base.nodes[0],
                id: "d",
                name: "丁",
                mapX: 100,
            }),
        /地圖座標無效/,
    );
});

test("validateDocument rejects invalid edges", () => {
    const dupId = makeDoc();
    dupId.edges[1].id = "e1";
    assert.match(model.validateDocument(dupId), /連線識別碼重複：e1/);

    const badId = makeDoc();
    badId.edges[0].id = "";
    assert.match(model.validateDocument(badId), /連線缺少有效的 id/);

    const missingFrom = makeDoc();
    missingFrom.edges[0].from = "missing";
    assert.match(model.validateDocument(missingFrom), /指向不存在的人物/);

    const missingTo = makeDoc();
    missingTo.edges[0].to = "missing";
    assert.match(model.validateDocument(missingTo), /指向不存在的人物/);

    const selfLoop = makeDoc();
    selfLoop.edges[0].to = "a";
    assert.match(model.validateDocument(selfLoop), /不能連接同一人/);

    const badType = makeDoc();
    badType.edges[0].type = "enemy";
    assert.match(model.validateDocument(badType), /類型無效/);

    const emptyLabel = makeDoc();
    emptyLabel.edges[0].label = "   ";
    assert.match(model.validateDocument(emptyLabel), /缺少描述/);

    const badCurve = makeDoc();
    badCurve.edges[0].curve = 99999;
    assert.match(model.validateDocument(badCurve), /曲線弧度無效/);

    const anchorX = makeDoc();
    anchorX.edges[0].anchorFrom = { x: 225, y: 0 };
    assert.match(model.validateDocument(anchorX), /端點無效/);

    const anchorY = makeDoc();
    anchorY.edges[0].anchorTo = { x: 0, y: -1 };
    assert.match(model.validateDocument(anchorY), /端點無效/);

    const validAnchor = makeDoc();
    validAnchor.edges[0].anchorFrom = { x: 0, y: 0 };
    validAnchor.edges[0].anchorTo = { x: 224, y: 88 };
    assert.equal(model.validateDocument(validAnchor), null);
});

test("validateDocument rejects invalid panels", () => {
    const dupId = makeDoc();
    dupId.panels.push({ ...dupId.panels[0] });
    assert.match(model.validateDocument(dupId), /方框識別碼重複：p1/);

    const badId = makeDoc();
    badId.panels[0].id = "bad id!";
    assert.match(model.validateDocument(badId), /方框資料格式錯誤/);

    const emptyTitle = makeDoc();
    emptyTitle.panels[0].title = " ";
    assert.match(model.validateDocument(emptyTitle), /方框資料格式錯誤/);

    const tooNarrow = makeDoc();
    tooNarrow.panels[0].width = 79;
    assert.match(model.validateDocument(tooNarrow), /位置或尺寸無效/);

    const tooShort = makeDoc();
    tooShort.panels[0].height = 59;
    assert.match(model.validateDocument(tooShort), /位置或尺寸無效/);

    const badPosition = makeDoc();
    badPosition.panels[0].x = Number.POSITIVE_INFINITY;
    assert.match(model.validateDocument(badPosition), /位置或尺寸無效/);

    const badColors = makeDoc();
    badColors.panels[0].colors.text = "black";
    assert.match(model.validateDocument(badColors), /顏色格式錯誤/);
});

test("validateDocument rejects invalid relationColors", () => {
    for (const type of Object.keys(makeDoc().relationColors)) {
        const doc = makeDoc();
        doc.relationColors[type] = "green";
        assert.match(
            model.validateDocument(doc),
            new RegExp(`relationColors\\.${type} 必須是 #RRGGBB 色碼`),
            `bad color for ${type}`,
        );
    }
    const missing = makeDoc();
    delete missing.relationColors.identity;
    assert.match(
        model.validateDocument(missing),
        /relationColors\.identity 必須是 #RRGGBB 色碼/,
    );
});

/* ---------------------------------- Nodes -------------------------------- */

test("addNode adds a node without mutating the document", () => {
    const { doc, result } = withFixture((current) =>
        model.addNode(current, {
            id: "d",
            name: "丁",
            role: "路人",
            faction: "neutral",
            race: "unknown",
            x: 10,
            y: 20,
            note: "",
            image: "",
            fullBodyImage: "",
        }),
    );
    assert.notEqual(result, doc);
    assert.equal(result.nodes.length, 4);
    assert.equal(result.nodes[3].name, "丁");
    assert.equal(doc.nodes.length, 3);
    assert.equal(model.validateDocument(result), null);
});

test("addNode rejects duplicate ids and missing relations", () => {
    assert.throws(
        () => model.addNode(makeDoc(), { ...makeDoc().nodes[0] }),
        /人物識別碼已存在：a/,
    );
    assert.throws(
        () =>
            model.addNode(makeDoc(), {
                ...makeDoc().nodes[0],
                id: "d",
                faction: "missing",
            }),
        /所選陣營不存在/,
    );
    assert.throws(
        () =>
            model.addNode(makeDoc(), {
                ...makeDoc().nodes[0],
                id: "d",
                race: "missing",
            }),
        /所選種族不存在/,
    );
    assert.throws(
        () =>
            model.addNode(makeDoc(), {
                ...makeDoc().nodes[0],
                id: "bad id!",
            }),
        /人物識別碼只能使用/,
    );
    assert.throws(
        () =>
            model.addNode(makeDoc(), {
                ...makeDoc().nodes[0],
                id: "d",
                name: "   ",
            }),
        /人物姓名不可空白/,
    );
});

test("replaceNode edits fields and renames ids across edges", () => {
    const { doc, result: renamed } = withFixture((current) =>
        model.replaceNode(current, "a", {
            ...current.nodes[0],
            id: "alpha",
            name: "甲改",
            role: "新主角",
        }),
    );
    assert.equal(renamed.nodes[0].id, "alpha");
    assert.equal(renamed.nodes[0].name, "甲改");
    assert.equal(renamed.edges.find((edge) => edge.id === "e1").from, "alpha");
    assert.equal(renamed.edges.find((edge) => edge.id === "e2").from, "b");
    assert.equal(doc.edges.find((edge) => edge.id === "e1").from, "a");
    assert.equal(model.validateDocument(renamed), null);

    const { result: edited } = withFixture((current) =>
        model.replaceNode(current, "a", {
            ...current.nodes[0],
            name: "甲二",
        }),
    );
    assert.equal(edited.nodes[0].id, "a");
    assert.equal(edited.nodes[0].name, "甲二");
    assert.equal(model.validateDocument(edited), null);

    const { result: renamedTo } = withFixture((current) =>
        model.replaceNode(current, "b", {
            ...current.nodes[1],
            id: "beta",
        }),
    );
    assert.equal(renamedTo.edges.find((edge) => edge.id === "e1").to, "beta");
    assert.equal(renamedTo.edges.find((edge) => edge.id === "e2").from, "beta");
    assert.equal(model.validateDocument(renamedTo), null);
});

test("replaceNode rejects missing nodes and duplicate or invalid ids", () => {
    assert.throws(
        () => model.replaceNode(makeDoc(), "missing", makeDoc().nodes[0]),
        /找不到要編輯的人物/,
    );
    assert.throws(
        () =>
            model.replaceNode(makeDoc(), "a", {
                ...makeDoc().nodes[0],
                id: "b",
            }),
        /人物識別碼已存在：b/,
    );
    assert.throws(
        () =>
            model.replaceNode(makeDoc(), "a", {
                ...makeDoc().nodes[0],
                faction: "missing",
            }),
        /所選陣營不存在/,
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
    assert.equal(model.validateDocument(result), null);

    const { result: removedMiddle } = withFixture((doc) =>
        model.deleteNode(doc, "b"),
    );
    assert.deepEqual(
        removedMiddle.nodes.map((node) => node.id),
        ["a", "c"],
    );
    assert.deepEqual(removedMiddle.edges, []);
    assert.equal(model.validateDocument(removedMiddle), null);
});

/* ---------------------------------- Edges -------------------------------- */

test("addEdge adds an edge and normalizes curve and both", () => {
    const base = {
        id: "e3",
        from: "a",
        to: "c",
        label: "合作",
        type: "deal",
    };
    const { result } = withFixture((doc) => model.addEdge(doc, { ...base }));
    assert.equal(result.edges.length, 3);
    assert.deepEqual(result.edges[2], {
        ...base,
        curve: 0,
        both: false,
    });
    assert.equal(model.validateDocument(result), null);

    const { result: coerced } = withFixture((doc) =>
        model.addEdge(doc, { ...base, curve: "25", both: 1 }),
    );
    assert.equal(coerced.edges[2].curve, 25);
    assert.equal(coerced.edges[2].both, true);

    const { result: badCurve } = withFixture((doc) =>
        model.addEdge(doc, { ...base, curve: "abc" }),
    );
    assert.equal(badCurve.edges[2].curve, 0);

    const { result: nanCurve } = withFixture((doc) =>
        model.addEdge(doc, { ...base, curve: Number.NaN }),
    );
    assert.equal(nanCurve.edges[2].curve, 0);
});

test("addEdge rejects duplicate ids, bad endpoints, self-loops, and bad input", () => {
    const base = {
        id: "e3",
        from: "a",
        to: "c",
        label: "合作",
        type: "deal",
    };
    assert.throws(
        () => model.addEdge(makeDoc(), { ...base, id: "e1" }),
        /連線識別碼已存在：e1/,
    );
    assert.throws(
        () => model.addEdge(makeDoc(), { ...base, from: "missing" }),
        /起點人物不存在/,
    );
    assert.throws(
        () => model.addEdge(makeDoc(), { ...base, to: "missing" }),
        /終點人物不存在/,
    );
    assert.throws(
        () => model.addEdge(makeDoc(), { ...base, to: "a" }),
        /起點與終點不能是同一位人物/,
    );
    assert.throws(
        () => model.addEdge(makeDoc(), { ...base, type: "enemy" }),
        /關係類型無效/,
    );
    assert.throws(
        () => model.addEdge(makeDoc(), { ...base, label: "  " }),
        /請填寫關係描述/,
    );
    assert.throws(
        () => model.addEdge(makeDoc(), { ...base, id: "bad id!" }),
        /連線識別碼只能使用/,
    );
    assert.throws(
        () =>
            model.addEdge(makeDoc(), {
                ...base,
                anchorFrom: { x: 225, y: 0 },
            }),
        /連線端點超出人物卡片範圍/,
    );
});

test("replaceEdge replaces the matching edge and normalizes fields", () => {
    const { result } = withFixture((doc) =>
        model.replaceEdge(doc, {
            id: "e1",
            from: "a",
            to: "c",
            label: "敵對",
            type: "conflict",
            curve: "40",
            both: 1,
        }),
    );
    assert.deepEqual(result.edges[0], {
        id: "e1",
        from: "a",
        to: "c",
        label: "敵對",
        type: "conflict",
        curve: 40,
        both: true,
    });
    assert.equal(result.edges.length, 2);
    assert.equal(model.validateDocument(result), null);

    assert.throws(
        () =>
            model.replaceEdge(makeDoc(), {
                id: "missing",
                from: "a",
                to: "b",
                label: "朋友",
                type: "bond",
            }),
        /找不到要編輯的連線/,
    );
    assert.throws(
        () =>
            model.replaceEdge(makeDoc(), {
                id: "e1",
                from: "a",
                to: "a",
                label: "朋友",
                type: "bond",
            }),
        /起點與終點不能是同一位人物/,
    );
});

test("deleteEdge removes only the matching edge", () => {
    const { result } = withFixture((doc) => model.deleteEdge(doc, "e1"));
    assert.deepEqual(
        result.edges.map((edge) => edge.id),
        ["e2"],
    );
    assert.equal(result.nodes.length, 3);
    assert.equal(model.validateDocument(result), null);

    const { result: missing } = withFixture((doc) =>
        model.deleteEdge(doc, "missing"),
    );
    assert.equal(missing.edges.length, 2);
    assert.equal(model.validateDocument(missing), null);
});

/* -------------------------------- Factions ------------------------------- */

test("addFaction adds a trimmed faction without mutating the document", () => {
    const { result } = withFixture((doc) =>
        model.addFaction(doc, {
            id: "f2",
            name: "  陣營二  ",
            colors: { ...COLORS },
        }),
    );
    assert.equal(result.factions.length, 3);
    assert.deepEqual(result.factions[2], {
        id: "f2",
        name: "陣營二",
        colors: { ...COLORS },
    });
    assert.equal(model.validateDocument(result), null);
});

test("addFaction rejects duplicate ids/names and invalid fields", () => {
    assert.throws(
        () =>
            model.addFaction(makeDoc(), {
                id: "f1",
                name: "新陣營",
                colors: { ...COLORS },
            }),
        /陣營識別碼已存在：f1/,
    );
    assert.throws(
        () =>
            model.addFaction(makeDoc(), {
                id: "f2",
                name: "  陣營一 ",
                colors: { ...COLORS },
            }),
        /陣營名稱已存在/,
    );
    assert.throws(
        () =>
            model.addFaction(makeDoc(), {
                id: "f2",
                name: " ",
                colors: { ...COLORS },
            }),
        /陣營名稱不可空白/,
    );
    assert.throws(
        () =>
            model.addFaction(makeDoc(), {
                id: "bad id!",
                name: "新陣營",
                colors: { ...COLORS },
            }),
        /陣營識別碼只能使用/,
    );
    assert.throws(
        () =>
            model.addFaction(makeDoc(), {
                id: "f2",
                name: "新陣營",
                colors: { ...COLORS, fill: "red" },
            }),
        /陣營顏色格式錯誤/,
    );
});

test("replaceFaction edits a faction while keeping its id stable", () => {
    const { result } = withFixture((doc) =>
        model.replaceFaction(doc, "f1", {
            id: "f1",
            name: "  陣營一改  ",
            colors: { ...COLORS, fill: "#112233" },
        }),
    );
    assert.deepEqual(result.factions[1], {
        id: "f1",
        name: "陣營一改",
        colors: { ...COLORS, fill: "#112233" },
    });
    assert.equal(model.validateDocument(result), null);

    const { result: sameName } = withFixture((doc) =>
        model.replaceFaction(doc, "f1", {
            id: "f1",
            name: "陣營一",
            colors: { ...COLORS },
        }),
    );
    assert.equal(sameName.factions[1].name, "陣營一");

    assert.throws(
        () =>
            model.replaceFaction(makeDoc(), "f1", {
                id: "f2",
                name: "陣營一",
                colors: { ...COLORS },
            }),
        /陣營識別碼建立後不可修改/,
    );
    assert.throws(
        () =>
            model.replaceFaction(makeDoc(), "missing", {
                id: "missing",
                name: "新",
                colors: { ...COLORS },
            }),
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
    assert.throws(
        () =>
            model.replaceFaction(makeDoc(), "f1", {
                id: "f1",
                name: "  ",
                colors: { ...COLORS },
            }),
        /陣營名稱不可空白/,
    );
    assert.throws(
        () =>
            model.replaceFaction(makeDoc(), "f1", {
                id: "f1",
                name: "陣營一",
                colors: { ...COLORS, text: "black" },
            }),
        /陣營顏色格式錯誤/,
    );
});

test("deleteFaction falls members back to neutral and protects neutral", () => {
    const { doc, result } = withFixture((doc) => model.deleteFaction(doc, "f1"));
    assert.deepEqual(
        result.factions.map((faction) => faction.id),
        ["neutral"],
    );
    assert.deepEqual(
        result.nodes.map((node) => node.faction),
        ["neutral", "neutral", "neutral"],
    );
    assert.equal(doc.nodes[0].faction, "f1");
    assert.equal(model.validateDocument(result), null);

    assert.throws(
        () => model.deleteFaction(makeDoc(), "neutral"),
        /「中立」是刪除時的預設歸屬，不能刪除/,
    );

    const { result: deletedUnused } = withFixture((current) => {
        const added = model.addFaction(current, {
            id: "f2",
            name: "無人陣營",
            colors: { ...COLORS },
        });
        return model.deleteFaction(added, "f2");
    });
    assert.deepEqual(
        deletedUnused.factions.map((faction) => faction.id),
        ["neutral", "f1"],
    );
    assert.deepEqual(
        deletedUnused.nodes.map((node) => node.faction),
        ["f1", "neutral", "f1"],
    );
    assert.equal(model.validateDocument(deletedUnused), null);
});

/* --------------------------------- Races --------------------------------- */

test("addRace trims names", () => {
    const { result } = withFixture((doc) =>
        model.addRace(doc, {
            id: "r2",
            name: "  種族二  ",
            colors: { ...COLORS },
        }),
    );
    assert.deepEqual(result.races[2], {
        id: "r2",
        name: "種族二",
        colors: { ...COLORS },
    });
    assert.equal(model.validateDocument(result), null);
});

test("addRace rejects duplicate ids/names and invalid fields", () => {
    assert.throws(
        () =>
            model.addRace(makeDoc(), {
                id: "r1",
                name: "新種族",
                colors: { ...COLORS },
            }),
        /種族識別碼已存在：r1/,
    );
    assert.throws(
        () =>
            model.addRace(makeDoc(), {
                id: "r2",
                name: " 種族一 ",
                colors: { ...COLORS },
            }),
        /種族名稱已存在/,
    );
    assert.throws(
        () =>
            model.addRace(makeDoc(), {
                id: "r2",
                name: "新種族",
                colors: { ...COLORS, stroke: "red" },
            }),
        /顏色格式錯誤/,
    );
    assert.throws(
        () =>
            model.addRace(makeDoc(), {
                id: "bad id!",
                name: "新種族",
                colors: { ...COLORS },
            }),
        /種族識別碼只能使用/,
    );
    assert.throws(
        () =>
            model.addRace(makeDoc(), {
                id: "r2",
                name: " ",
                colors: { ...COLORS },
            }),
        /種族名稱不可空白/,
    );
});

test("replaceRace keeps ids stable and updates colors", () => {
    const { result } = withFixture((doc) =>
        model.replaceRace(doc, "r1", {
            id: "r1",
            name: " 種族一改 ",
            colors: { ...COLORS, fill: "#223344" },
        }),
    );
    assert.deepEqual(result.races[1], {
        id: "r1",
        name: "種族一改",
        colors: { ...COLORS, fill: "#223344" },
    });
    assert.equal(model.validateDocument(result), null);

    assert.throws(
        () =>
            model.replaceRace(makeDoc(), "r1", {
                id: "r2",
                name: "種族一",
                colors: { ...COLORS },
            }),
        /種族識別碼建立後不可修改/,
    );
    assert.throws(
        () =>
            model.replaceRace(makeDoc(), "missing", {
                id: "missing",
                name: "新種族",
                colors: { ...COLORS },
            }),
        /找不到要編輯的種族/,
    );
    assert.throws(
        () =>
            model.replaceRace(makeDoc(), "r1", {
                id: "r1",
                name: "未知",
                colors: { ...COLORS },
            }),
        /種族名稱已存在/,
    );
});

test("deleteRace falls members back to unknown and protects unknown", () => {
    const { doc, result } = withFixture((doc) => model.deleteRace(doc, "r1"));
    assert.deepEqual(
        result.races.map((race) => race.id),
        ["unknown"],
    );
    assert.deepEqual(
        result.nodes.map((node) => node.race),
        ["unknown", "unknown", "unknown"],
    );
    assert.equal(doc.nodes[0].race, "r1");
    assert.equal(model.validateDocument(result), null);

    assert.throws(
        () => model.deleteRace(makeDoc(), "unknown"),
        /「未知」是刪除時的預設歸屬，不能刪除/,
    );
});

/* -------------------------------- Panels --------------------------------- */

test("addPanel adds a panel without mutating the document", () => {
    const { result } = withFixture((doc) =>
        model.addPanel(doc, {
            id: "p2",
            title: "方框二",
            subtitle: "",
            x: 10,
            y: 20,
            width: 80,
            height: 60,
            colors: { ...COLORS },
        }),
    );
    assert.equal(result.panels.length, 2);
    assert.deepEqual(result.panels[1], {
        id: "p2",
        title: "方框二",
        subtitle: "",
        x: 10,
        y: 20,
        width: 80,
        height: 60,
        colors: { ...COLORS },
    });
    assert.equal(model.validateDocument(result), null);
});

test("addPanel rejects duplicates and invalid fields", () => {
    const base = {
        id: "p2",
        title: "方框二",
        subtitle: "",
        x: 10,
        y: 20,
        width: 200,
        height: 160,
        colors: { ...COLORS },
    };
    assert.throws(
        () => model.addPanel(makeDoc(), { ...base, id: "p1" }),
        /方框識別碼已存在：p1/,
    );
    assert.throws(
        () => model.addPanel(makeDoc(), { ...base, width: 79 }),
        /方框寬度至少 80、高度至少 60/,
    );
    assert.throws(
        () => model.addPanel(makeDoc(), { ...base, height: 59 }),
        /方框寬度至少 80、高度至少 60/,
    );
    assert.throws(
        () => model.addPanel(makeDoc(), { ...base, title: "  " }),
        /方框標題不可空白/,
    );
    assert.throws(
        () => model.addPanel(makeDoc(), { ...base, id: "bad id!" }),
        /方框識別碼只能使用/,
    );
    assert.throws(
        () => model.addPanel(makeDoc(), { ...base, x: Number.NaN }),
        /方框位置必須是有效數字/,
    );
    assert.throws(
        () =>
            model.addPanel(makeDoc(), {
                ...base,
                colors: { ...COLORS, fill: "red" },
            }),
        /方框顏色格式錯誤/,
    );
});

test("replacePanel updates a panel and rejects missing or invalid ones", () => {
    const { result } = withFixture((doc) =>
        model.replacePanel(doc, {
            id: "p1",
            title: "新方框",
            subtitle: "NEW",
            x: 5,
            y: 6,
            width: 100,
            height: 90,
            colors: { ...COLORS, stroke: "#010203" },
        }),
    );
    assert.deepEqual(result.panels[0], {
        id: "p1",
        title: "新方框",
        subtitle: "NEW",
        x: 5,
        y: 6,
        width: 100,
        height: 90,
        colors: { ...COLORS, stroke: "#010203" },
    });
    assert.equal(model.validateDocument(result), null);

    assert.throws(
        () =>
            model.replacePanel(makeDoc(), {
                id: "missing",
                title: "新方框",
                subtitle: "",
                x: 0,
                y: 0,
                width: 200,
                height: 160,
                colors: { ...COLORS },
            }),
        /找不到要編輯的方框/,
    );
    assert.throws(
        () =>
            model.replacePanel(makeDoc(), {
                id: "p1",
                title: "新方框",
                subtitle: "",
                x: 0,
                y: 0,
                width: 79,
                height: 160,
                colors: { ...COLORS },
            }),
        /方框寬度至少 80、高度至少 60/,
    );
});

test("deletePanel removes only the matching panel", () => {
    const { result } = withFixture((doc) => model.deletePanel(doc, "p1"));
    assert.deepEqual(result.panels, []);
    assert.equal(result.nodes.length, 3);
    assert.equal(result.edges.length, 2);
    assert.equal(model.validateDocument(result), null);

    const { result: missing } = withFixture((doc) =>
        model.deletePanel(doc, "missing"),
    );
    assert.equal(missing.panels.length, 1);
    assert.equal(model.validateDocument(missing), null);
});

/* ----------------------------- Shared helpers ---------------------------- */

test("uniqueId picks the first free numeric suffix", () => {
    assert.equal(model.uniqueId("e-", []), "e-1");
    assert.equal(model.uniqueId("e-", ["e-1", "e-3"]), "e-2");
    assert.equal(model.uniqueId("NEW", ["NEW1", "NEW2"]), "NEW3");
    assert.equal(model.uniqueId("panel-", ["panel-1", "panel-2", "panel-4"]), "panel-3");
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
    assert.deepEqual(
        model.relatedEdges(doc, "c").map((edge) => edge.id),
        ["e2"],
    );
    assert.deepEqual(model.relatedEdges(doc, "missing"), []);
});

/* -------------------------------- Years --------------------------------- */

function makeYearDoc() {
    const doc = makeDoc();
    doc.years = [
        { id: "y1", era: "聖曆", year: 1000 },
        { id: "y2", era: "聖曆", year: 1010 },
        { id: "y3", era: "聖曆", year: 1020 },
    ];
    doc.nodes[0].birthYear = 992;
    doc.nodes[0].timeline = [
        {
            from: "y1",
            role: "見習生",
            faction: "neutral",
            note: "年幼時",
            image: "./public/character/avatar/a-child.webp",
            fullBodyImage: "./public/character/full_body/a-child.webp",
        },
        { from: "y2", role: "主角", age: "約 18" },
    ];
    doc.nodes[1].timeline = [
        { from: "y1", hidden: true },
        { from: "y2", hidden: false },
    ];
    doc.nodes[2].birthYear = 1005;
    doc.nodes[2].deathYear = 1015;
    doc.edges[0].fromYear = "y2";
    doc.edges[1].timeline = [
        { from: "y2", label: "敵人", type: "conflict" },
    ];
    return doc;
}

test("validateDocument accepts structured years, timelines, and edge periods", () => {
    const doc = makeYearDoc();
    assert.equal(model.validateDocument(doc), null);

    const legacy = makeDoc();
    delete legacy.years;
    assert.match(model.validateDocument(legacy), /至少需要指定一個顯示年份/);

    const oldShape = makeYearDoc();
    oldShape.years[0] = { id: "y1", name: "聖曆1000年" };
    assert.match(model.validateDocument(oldShape), /年份資料格式錯誤/);

    assert.equal(model.yearLabelFull(doc.years[0]), "聖曆1000年");
    assert.equal(model.yearLabelShort(doc.years[0]), "1000");
});

test("validateDocument rejects invalid year definitions", () => {
    const empty = makeYearDoc();
    empty.years = [];
    assert.match(model.validateDocument(empty), /至少需要指定一個顯示年份/);

    const badType = makeYearDoc();
    badType.years = { y1: "x" };
    assert.match(model.validateDocument(badType), /years 必須是陣列/);

    const nullYears = makeYearDoc();
    nullYears.years = null;
    assert.match(model.validateDocument(nullYears), /years 必須是陣列/);

    const dupId = makeYearDoc();
    dupId.years.push({ id: "y1", era: "聖曆", year: 1030 });
    assert.match(model.validateDocument(dupId), /年份識別碼重複：y1/);

    const dupLabel = makeYearDoc();
    dupLabel.years[1] = { id: "y2", era: "聖曆", year: 1000 };
    assert.match(model.validateDocument(dupLabel), /年份重複：聖曆1000年/);

    const dupNumber = makeYearDoc();
    dupNumber.years[1] = { id: "y2", era: "新曆", year: 1020 };
    assert.match(model.validateDocument(dupNumber), /年份數字重複：1020/);

    const unordered = makeYearDoc();
    unordered.years[1].year = 990;
    assert.match(
        model.validateDocument(unordered),
        /年份必須依時間先後排列：聖曆990年/,
    );

    const badId = makeYearDoc();
    badId.years[0].id = "bad id!";
    assert.match(model.validateDocument(badId), /年份資料格式錯誤/);

    const emptyEra = makeYearDoc();
    emptyEra.years[0].era = "   ";
    assert.match(model.validateDocument(emptyEra), /年份資料格式錯誤/);

    const fractional = makeYearDoc();
    fractional.years[0].year = 1000.5;
    assert.match(model.validateDocument(fractional), /年份資料格式錯誤/);
});

test("validateDocument rejects invalid node lifecycles and timelines", () => {
    const badBirth = makeYearDoc();
    badBirth.nodes[0].birthYear = "992";
    assert.match(model.validateDocument(badBirth), /出生年必須是整數/);

    const fractionalBirth = makeYearDoc();
    fractionalBirth.nodes[0].birthYear = 992.5;
    assert.match(model.validateDocument(fractionalBirth), /出生年必須是整數/);

    const badDeath = makeYearDoc();
    badDeath.nodes[2].deathYear = "1015";
    assert.match(model.validateDocument(badDeath), /卒年必須是整數/);

    const deathBeforeBirth = makeYearDoc();
    deathBeforeBirth.nodes[2].deathYear = 1000;
    assert.match(model.validateDocument(deathBeforeBirth), /卒年不可早於出生年/);

    const legacy = makeYearDoc();
    legacy.nodes[0].years = { y1: { age: "8" } };
    assert.match(model.validateDocument(legacy), /使用舊版年份設定/);

    const unknownYear = makeYearDoc();
    unknownYear.nodes[0].timeline[0].from = "y9";
    assert.match(
        model.validateDocument(unknownYear),
        /人物「甲」的年份變化指向不存在的年份：y9/,
    );

    const duplicate = makeYearDoc();
    duplicate.nodes[0].timeline[1].from = "y1";
    assert.match(model.validateDocument(duplicate), /年份變化重複：y1/);

    const unordered = makeYearDoc();
    unordered.nodes[0].timeline.reverse();
    assert.match(
        model.validateDocument(unordered),
        /人物「甲」的年份變化必須依時間先後排列/,
    );

    const badAge = makeYearDoc();
    badAge.nodes[0].timeline[0].age = 8;
    assert.match(model.validateDocument(badAge), /欄位 age 必須是文字/);

    const badHidden = makeYearDoc();
    badHidden.nodes[1].timeline[0].hidden = "yes";
    assert.match(model.validateDocument(badHidden), /hidden 必須是布林值/);

    const badFaction = makeYearDoc();
    badFaction.nodes[0].timeline[0].faction = "missing";
    assert.match(
        model.validateDocument(badFaction),
        /人物「甲」的年份變化指向不存在的陣營：missing/,
    );

    const badShape = makeYearDoc();
    badShape.nodes[0].timeline = {};
    assert.match(model.validateDocument(badShape), /年份變化設定必須是陣列/);
});

test("validateDocument rejects invalid edge periods and timelines", () => {
    const legacy = makeYearDoc();
    legacy.edges[0].years = ["y2"];
    assert.match(model.validateDocument(legacy), /使用舊版年份設定/);

    const unknownFrom = makeYearDoc();
    unknownFrom.edges[0].fromYear = "y9";
    assert.match(model.validateDocument(unknownFrom), /起始年份不存在：y9/);

    const unknownTo = makeYearDoc();
    unknownTo.edges[0].toYear = "y9";
    assert.match(model.validateDocument(unknownTo), /結束年份不存在：y9/);

    const inverted = makeYearDoc();
    inverted.edges[0].fromYear = "y2";
    inverted.edges[0].toYear = "y1";
    assert.match(model.validateDocument(inverted), /結束年份不可早於起始年份/);

    const badShape = makeYearDoc();
    badShape.edges[0].timeline = {};
    assert.match(model.validateDocument(badShape), /年份變化設定必須是陣列/);

    const unknownTimelineYear = makeYearDoc();
    unknownTimelineYear.edges[0].timeline = [{ from: "y9", label: "新" }];
    assert.match(
        model.validateDocument(unknownTimelineYear),
        /連線「朋友」的年份變化指向不存在的年份：y9/,
    );

    const duplicate = makeYearDoc();
    duplicate.edges[0].timeline = [
        { from: "y2", label: "新" },
        { from: "y2", type: "conflict" },
    ];
    assert.match(model.validateDocument(duplicate), /年份變化重複：y2/);

    const unordered = makeYearDoc();
    unordered.edges[0].timeline = [
        { from: "y2", label: "新" },
        { from: "y1", label: "舊" },
    ];
    assert.match(
        model.validateDocument(unordered),
        /連線「朋友」的年份變化必須依時間先後排列/,
    );

    const emptyLabel = makeYearDoc();
    emptyLabel.edges[0].timeline = [{ from: "y1", label: "   " }];
    assert.match(model.validateDocument(emptyLabel), /描述必須是非空文字/);

    const badType = makeYearDoc();
    badType.edges[0].timeline = [{ from: "y1", type: "nope" }];
    assert.match(model.validateDocument(badType), /年份變化類型無效/);
});

test("addYear inserts trimmed years chronologically and rejects duplicates", () => {
    const doc = makeYearDoc();
    const before = snapshot(doc);
    const result = model.addYear(doc, {
        id: " y-mid ",
        era: " 聖曆 ",
        year: 1005,
    });
    assert.equal(snapshot(doc), before);
    assert.deepEqual(
        result.years.map((year) => year.id),
        ["y1", "y-mid", "y2", "y3"],
    );
    assert.deepEqual(result.years[1], {
        id: "y-mid",
        era: "聖曆",
        year: 1005,
    });
    assert.equal(model.validateDocument(result), null);

    assert.throws(
        () =>
            model.addYear(makeYearDoc(), {
                id: "y1",
                era: "聖曆",
                year: 1030,
            }),
        /年份識別碼已存在：y1/,
    );
    assert.throws(
        () =>
            model.addYear(makeYearDoc(), {
                id: "y9",
                era: "聖曆",
                year: 1010,
            }),
        /年份重複：聖曆1010年/,
    );
    assert.throws(
        () =>
            model.addYear(makeYearDoc(), {
                id: "y9",
                era: "新曆",
                year: 1010,
            }),
        /年份數字重複：1010/,
    );
    assert.throws(
        () =>
            model.addYear(makeDoc(), {
                id: "bad id",
                era: "聖曆",
                year: 1828,
            }),
        /年份識別碼只能使用/,
    );
    assert.throws(
        () =>
            model.addYear(makeDoc(), { id: "y9", era: "  ", year: 1828 }),
        /年號不可空白/,
    );
    assert.throws(
        () =>
            model.addYear(makeDoc(), { id: "y9", era: "聖曆", year: 1828.5 }),
        /年份必須是整數/,
    );
    assert.throws(
        () =>
            model.addYear(makeDoc(), { id: "y9", era: "聖曆", year: null }),
        /年份必須是整數/,
    );
});

test("replaceYear re-sorts years and timelines while keeping the id stable", () => {
    const doc = makeYearDoc();
    const before = snapshot(doc);
    const result = model.replaceYear(doc, "y1", {
        id: "y1",
        era: "新曆",
        year: 1015,
    });
    assert.equal(snapshot(doc), before);
    assert.equal(model.validateDocument(result), null);
    assert.deepEqual(
        result.years.map((year) => year.id),
        ["y2", "y1", "y3"],
    );
    assert.deepEqual(result.years[1], { id: "y1", era: "新曆", year: 1015 });
    assert.deepEqual(
        result.nodes[0].timeline.map((change) => change.from),
        ["y2", "y1"],
    );

    assert.throws(
        () =>
            model.replaceYear(makeYearDoc(), "y1", {
                id: "y2",
                era: "聖曆",
                year: 1000,
            }),
        /年份識別碼建立後不可修改/,
    );
    assert.throws(
        () =>
            model.replaceYear(makeYearDoc(), "y1", {
                id: "y1",
                era: "聖曆",
                year: 1010,
            }),
        /年份重複：聖曆1010年/,
    );
    assert.throws(
        () =>
            model.replaceYear(makeYearDoc(), "y1", {
                id: "y1",
                era: "新曆",
                year: 1010,
            }),
        /年份數字重複：1010/,
    );
    assert.throws(
        () =>
            model.replaceYear(makeYearDoc(), "missing", {
                id: "missing",
                era: "聖曆",
                year: 1030,
            }),
        /找不到要編輯的年份/,
    );

    const inverted = makeYearDoc();
    inverted.edges[0].fromYear = "y1";
    inverted.edges[0].toYear = "y2";
    assert.throws(
        () =>
            model.replaceYear(inverted, "y1", {
                id: "y1",
                era: "新曆",
                year: 1015,
            }),
        /結束年份不可早於起始年份/,
    );
});

test("deleteYear cleans timelines, shrinks edge periods, and drops only-year edges", () => {
    const doc = makeYearDoc();
    doc.nodes[2].timeline = [{ from: "y1", role: "早期" }];
    doc.edges[0].fromYear = "y1";
    doc.edges[0].toYear = "y2";
    doc.edges[0].timeline = [{ from: "y1", label: "早期朋友" }];
    doc.edges[1].fromYear = "y1";
    doc.edges.push({
        id: "e3",
        from: "a",
        to: "c",
        label: "同事",
        type: "bond",
        curve: 0,
        both: false,
        fromYear: "y2",
        toYear: "y3",
    });
    doc.edges.push({
        id: "e4",
        from: "a",
        to: "c",
        label: "只此一年",
        type: "bond",
        curve: 0,
        both: false,
        fromYear: "y1",
        toYear: "y1",
    });
    doc.edges.push({
        id: "e5",
        from: "a",
        to: "c",
        label: "去年為止",
        type: "bond",
        curve: 0,
        both: false,
        toYear: "y1",
    });
    assert.equal(model.validateDocument(doc), null);
    const before = snapshot(doc);
    const result = model.deleteYear(doc, "y1");
    assert.equal(snapshot(doc), before);
    assert.equal(model.validateDocument(result), null);
    assert.deepEqual(
        result.years.map((year) => year.id),
        ["y2", "y3"],
    );
    assert.deepEqual(result.nodes[0].timeline, [
        { from: "y2", role: "主角", age: "約 18" },
    ]);
    assert.deepEqual(result.nodes[1].timeline, [
        { from: "y2", hidden: false },
    ]);
    assert.equal(result.nodes[2].timeline, undefined);

    const e1 = result.edges.find((edge) => edge.id === "e1");
    assert.equal(e1.fromYear, "y2");
    assert.equal(e1.toYear, "y2");
    assert.equal(e1.timeline, undefined);
    const e2 = result.edges.find((edge) => edge.id === "e2");
    assert.equal(e2.fromYear, "y2");
    assert.deepEqual(e2.timeline, [
        { from: "y2", label: "敵人", type: "conflict" },
    ]);
    const e3 = result.edges.find((edge) => edge.id === "e3");
    assert.equal(e3.fromYear, "y2");
    assert.equal(e3.toYear, "y3");
    assert.deepEqual(
        result.edges.map((edge) => edge.id),
        ["e1", "e2", "e3"],
    );

    const middle = makeYearDoc();
    middle.edges[0].fromYear = "y1";
    middle.edges[0].toYear = "y3";
    const afterMiddle = model.deleteYear(middle, "y2");
    const kept = afterMiddle.edges.find((edge) => edge.id === "e1");
    assert.equal(kept.fromYear, "y1");
    assert.equal(kept.toYear, "y3");
    assert.equal(kept.timeline, undefined);

    const single = makeDoc();
    assert.throws(
        () => model.deleteYear(single, "base"),
        /至少需要保留一個顯示年份/,
    );
    assert.throws(
        () => model.deleteYear(doc, "missing"),
        /找不到要刪除的年份/,
    );
});

test("addEdge and replaceEdge normalize periods and change points", () => {
    const doc = makeYearDoc();
    const edge = {
        id: "e9",
        from: "a",
        to: "c",
        label: "新關係",
        type: "bond",
        curve: 0,
        both: false,
        fromYear: "",
        toYear: "",
        timeline: [
            { from: "y2", label: "後期" },
            { from: "y1", label: "初期" },
        ],
    };
    const added = model.addEdge(doc, edge);
    const saved = added.edges.find((item) => item.id === "e9");
    assert.equal("fromYear" in saved, false);
    assert.equal("toYear" in saved, false);
    assert.deepEqual(
        saved.timeline.map((change) => change.from),
        ["y1", "y2"],
    );
    assert.equal(model.validateDocument(added), null);

    const replaced = model.replaceEdge(doc, {
        ...doc.edges[0],
        timeline: [],
    });
    assert.equal("timeline" in replaced.edges[0], false);
    assert.equal(model.validateDocument(replaced), null);

    assert.throws(
        () =>
            model.addEdge(doc, {
                ...edge,
                id: "e10",
                fromYear: "y2",
                toYear: "y1",
            }),
        /結束年份不可早於起始年份/,
    );
    assert.throws(
        () =>
            model.addEdge(doc, {
                ...edge,
                id: "e11",
                timeline: [{ from: "missing", label: "新" }],
            }),
        /年份變化指向不存在的年份：missing/,
    );
    assert.throws(
        () =>
            model.addEdge(doc, {
                ...edge,
                id: "e12",
                timeline: [
                    { from: "y1", label: "甲" },
                    { from: "y1", label: "乙" },
                ],
            }),
        /年份變化重複：y1/,
    );
});

test("addNode and replaceNode validate and preserve lifecycles and timelines", () => {
    const doc = makeYearDoc();
    const node = {
        id: "d",
        name: "丁",
        role: "路人",
        faction: "neutral",
        race: "unknown",
        x: 10,
        y: 20,
        note: "",
    };
    const before = snapshot(doc);
    const added = model.addNode(doc, {
        ...node,
        birthYear: 1000,
        deathYear: 1050,
        timeline: [
            { from: "y2", role: "成年" },
            { from: "y1", age: "1" },
        ],
    });
    assert.equal(snapshot(doc), before);
    const saved = added.nodes.find((item) => item.id === "d");
    assert.equal(saved.birthYear, 1000);
    assert.equal(saved.deathYear, 1050);
    assert.deepEqual(
        saved.timeline.map((change) => change.from),
        ["y1", "y2"],
    );
    assert.equal(model.validateDocument(added), null);

    assert.throws(
        () =>
            model.addNode(doc, {
                ...node,
                timeline: [{ from: "y9", age: "1" }],
            }),
        /年份變化指向不存在的年份：y9/,
    );
    assert.throws(
        () =>
            model.addNode(doc, {
                ...node,
                timeline: [{ from: "y1", faction: "missing" }],
            }),
        /年份變化指向不存在的陣營：missing/,
    );
    assert.throws(
        () => model.addNode(doc, { ...node, birthYear: 1000, deathYear: 990 }),
        /卒年不可早於出生年/,
    );

    const replaced = model.replaceNode(doc, "a", {
        ...doc.nodes[0],
        name: "甲改名",
    });
    assert.equal(snapshot(doc), before);
    assert.deepEqual(replaced.nodes[0].timeline, doc.nodes[0].timeline);
    assert.equal(replaced.nodes[0].birthYear, doc.nodes[0].birthYear);
    assert.equal(model.validateDocument(replaced), null);
});

test("viewDocument resolves lifecycles, change points, and edge periods", () => {
    const doc = makeYearDoc();
    const before = snapshot(doc);
    assert.equal(model.viewDocument(doc, null), doc);
    assert.equal(model.viewDocument(doc, "missing"), doc);

    const first = model.viewDocument(doc, "y1");
    assert.deepEqual(
        first.nodes.map((node) => node.id),
        ["a"],
    );
    const a1 = first.nodes.find((node) => node.id === "a");
    assert.equal(a1.role, "見習生");
    assert.equal(a1.faction, "neutral");
    assert.equal(a1.note, "年幼時");
    assert.equal(a1.image, "./public/character/avatar/a-child.webp");
    assert.equal(
        a1.fullBodyImage,
        "./public/character/full_body/a-child.webp",
    );
    assert.deepEqual(
        first.edges.map((edge) => edge.id),
        [],
    );
    assert.equal(model.characterStatus(doc, doc.nodes[0], "y1"), "present");
    assert.equal(model.characterStatus(doc, doc.nodes[1], "y1"), "hidden");
    assert.equal(model.characterStatus(doc, doc.nodes[2], "y1"), "unborn");
    assert.equal(model.ageTextForYear(doc, doc.nodes[0], "y1"), "8");
    assert.equal(model.ageTextForYear(doc, doc.nodes[2], "y1"), "");
    assert.equal(model.edgeCoversYear(doc, doc.edges[0], "y1"), false);
    assert.equal(model.edgeCoversYear(doc, doc.edges[0], "y2"), true);
    assert.equal(model.activeYearOf(doc, "y2").year, 1010);

    const second = model.viewDocument(doc, "y2");
    assert.deepEqual(
        second.nodes.map((node) => node.id),
        ["a", "b", "c"],
    );
    const a2 = second.nodes.find((node) => node.id === "a");
    assert.equal(a2.role, "主角");
    assert.equal(a2.faction, "neutral");
    assert.equal(a2.note, "年幼時");
    assert.equal(a2.image, "./public/character/avatar/a-child.webp");
    assert.equal(model.ageTextForYear(doc, doc.nodes[0], "y2"), "約 18");
    assert.equal(model.ageTextForYear(doc, doc.nodes[2], "y2"), "5");
    assert.equal(model.characterStatus(doc, doc.nodes[1], "y2"), "present");
    assert.equal(model.characterStatus(doc, doc.nodes[2], "y2"), "present");
    assert.deepEqual(
        second.edges.map((edge) => edge.id),
        ["e1", "e2"],
    );
    const e2 = second.edges.find((edge) => edge.id === "e2");
    assert.equal(e2.label, "敵人");
    assert.equal(e2.type, "conflict");
    const e1 = second.edges.find((edge) => edge.id === "e1");
    assert.equal(e1.label, "朋友");
    assert.equal(model.resolveEdgeForYear(doc, doc.edges[1], "y1").label, "家人");
    assert.equal(
        model.resolveEdgeForYear(doc, doc.edges[1], "y1").type,
        "family",
    );

    const third = model.viewDocument(doc, "y3");
    assert.deepEqual(
        third.nodes.map((node) => node.id),
        ["a", "b", "c"],
    );
    const a3 = third.nodes.find((node) => node.id === "a");
    assert.equal(a3.role, "主角");
    assert.equal(model.ageTextForYear(doc, doc.nodes[0], "y3"), "約 18");
    assert.equal(model.characterStatus(doc, doc.nodes[2], "y3"), "dead");
    assert.deepEqual(
        third.edges.map((edge) => edge.id),
        ["e1", "e2"],
    );
    const mapThird = model.mapDocument(doc, "y3");
    assert.deepEqual(
        mapThird.nodes.map((node) => node.id),
        ["a", "b"],
    );
    assert.deepEqual(
        mapThird.edges.map((edge) => edge.id),
        ["e1"],
    );
    assert.equal(model.mapDocument(doc, null), doc);
    assert.equal(snapshot(doc), before);
});

test("resolveNodeForYear falls back to base fields when no change applies", () => {
    const doc = makeDoc();
    assert.equal(
        model.resolveNodeForYear(doc, doc.nodes[0], "base"),
        doc.nodes[0],
    );
    doc.nodes[0].timeline = [{ from: "base", age: "8" }];
    const resolved = model.resolveNodeForYear(doc, doc.nodes[0], "base");
    assert.notEqual(resolved, doc.nodes[0]);
    assert.equal(resolved.role, doc.nodes[0].role);
    assert.equal(resolved.note, doc.nodes[0].note);
    assert.equal(resolved.image, doc.nodes[0].image);
    assert.equal(model.ageTextForYear(doc, doc.nodes[0], "base"), "8");
});

test("deleteFaction remaps both base and change-point faction ids", () => {
    const doc = makeYearDoc();
    doc.nodes[2].timeline = [{ from: "y2", faction: "f1" }];
    assert.equal(model.validateDocument(doc), null);
    const result = model.deleteFaction(doc, "f1");
    assert.equal(result.nodes[0].faction, "neutral");
    assert.equal(result.nodes[2].faction, "neutral");
    assert.equal(result.nodes[2].timeline[0].faction, "neutral");
    assert.equal(model.validateDocument(result), null);
});

/* ----------------------------- Personal years ---------------------------- */

function makePersonalYearDoc() {
    const doc = makeYearDoc();
    doc.nodes[0].personalYears = [
        {
            id: "py1",
            era: "聖曆",
            year: 1000,
            age: "8",
            role: "個人見習生",
            note: "個人年幼",
            image: "./public/character/avatar/a-p1.webp",
        },
        {
            id: "py2",
            era: "聖曆",
            year: 1010,
            role: "個人青年",
            fullBodyImage: "./public/character/full_body/a-p2.webp",
        },
    ];
    return doc;
}

test("validateDocument accepts and validates personal years independently from global years", () => {
    const doc = makePersonalYearDoc();
    assert.equal(model.validateDocument(doc), null);

    const outsideGlobalYears = makePersonalYearDoc();
    outsideGlobalYears.nodes[0].personalYears.push({
        id: "py9",
        era: "新曆",
        year: 9999,
        role: "未來",
    });
    assert.equal(model.validateDocument(outsideGlobalYears), null);

    const badShape = makePersonalYearDoc();
    badShape.nodes[0].personalYears = {};
    assert.match(
        model.validateDocument(badShape),
        /人物「甲」的個人年份設定必須是陣列/,
    );

    const badEntry = makePersonalYearDoc();
    badEntry.nodes[0].personalYears[0] = { id: "py1", era: " ", year: 1000 };
    assert.match(model.validateDocument(badEntry), /個人年份資料格式錯誤/);

    const badId = makePersonalYearDoc();
    badId.nodes[0].personalYears[0].id = "bad id!";
    assert.match(model.validateDocument(badId), /個人年份資料格式錯誤/);

    const fractional = makePersonalYearDoc();
    fractional.nodes[0].personalYears[0].year = 1000.5;
    assert.match(model.validateDocument(fractional), /個人年份資料格式錯誤/);

    const dupId = makePersonalYearDoc();
    dupId.nodes[0].personalYears[1].id = "py1";
    assert.match(model.validateDocument(dupId), /個人年份識別碼重複：py1/);

    const dupLabel = makePersonalYearDoc();
    dupLabel.nodes[0].personalYears[1] = {
        id: "py2",
        era: "聖曆",
        year: 1000,
        role: "重複",
    };
    assert.match(model.validateDocument(dupLabel), /個人年份重複：聖曆1000年/);

    const dupNumber = makePersonalYearDoc();
    dupNumber.nodes[0].personalYears[1] = {
        id: "py2",
        era: "新曆",
        year: 1000,
        role: "重複",
    };
    assert.match(model.validateDocument(dupNumber), /個人年份數字重複：1000/);

    const unordered = makePersonalYearDoc();
    unordered.nodes[0].personalYears.reverse();
    assert.match(
        model.validateDocument(unordered),
        /個人年份必須依時間先後排列：聖曆1000年/,
    );

    const badField = makePersonalYearDoc();
    // @ts-ignore runtime validation check
    badField.nodes[0].personalYears[0].role = 3;
    assert.match(model.validateDocument(badField), /個人年份欄位 role 必須是文字/);

    const badFaction = makePersonalYearDoc();
    badFaction.nodes[0].personalYears[0].faction = "missing";
    assert.match(
        model.validateDocument(badFaction),
        /個人年份指向不存在的陣營：missing/,
    );
});

test("personal years stay independent from global year changes and normalize on save", () => {
    const doc = makePersonalYearDoc();
    const before = snapshot(doc);
    const deleted = model.deleteYear(doc, "y1");
    assert.equal(snapshot(doc), before);
    assert.deepEqual(
        deleted.nodes[0].personalYears,
        doc.nodes[0].personalYears,
    );
    assert.equal(model.validateDocument(deleted), null);

    const replacedYear = model.replaceYear(doc, "y1", {
        id: "y1",
        era: "新曆",
        year: 1001,
    });
    assert.equal(snapshot(doc), before);
    assert.deepEqual(
        replacedYear.nodes[0].personalYears,
        doc.nodes[0].personalYears,
    );

    const node = {
        id: "d",
        name: "丁",
        role: "路人",
        faction: "neutral",
        race: "unknown",
        x: 10,
        y: 20,
        note: "",
        personalYears: [
            { id: "py2", era: "聖曆", year: 1050, role: "後期" },
            { id: "py1", era: "聖曆", year: 1030, role: "前期" },
        ],
    };
    const added = model.addNode(doc, node);
    assert.equal(snapshot(doc), before);
    assert.deepEqual(
        added.nodes.find((item) => item.id === "d").personalYears.map(
            (entry) => entry.id,
        ),
        ["py1", "py2"],
    );
    assert.equal(model.validateDocument(added), null);

    const replaced = model.replaceNode(doc, "a", {
        ...doc.nodes[0],
        personalYears: [...doc.nodes[0].personalYears].reverse(),
    });
    assert.deepEqual(
        replaced.nodes[0].personalYears.map((entry) => entry.id),
        ["py1", "py2"],
    );
    const emptied = model.replaceNode(doc, "a", {
        ...doc.nodes[0],
        personalYears: [],
    });
    assert.equal("personalYears" in emptied.nodes[0], false);

    const withFaction = makePersonalYearDoc();
    withFaction.nodes[0].personalYears[0].faction = "f1";
    const remapped = model.deleteFaction(withFaction, "f1");
    assert.equal(remapped.nodes[0].personalYears[0].faction, "neutral");
    assert.equal(model.validateDocument(remapped), null);

    assert.throws(
        () =>
            model.addNode(doc, {
                ...node,
                personalYears: [{ id: "bad id!", era: "聖曆", year: 1000 }],
            }),
        /個人年份資料格式錯誤/,
    );
});

test("personal year resolution follows personal timeline and lifecycle", () => {
    const doc = makePersonalYearDoc();
    const node = doc.nodes[0];
    assert.equal(model.personalYearOf(node, "missing"), undefined);
    assert.equal(model.personalYearOf(node, "py1").year, 1000);

    const p1 = model.resolveNodeForPersonalYear(node, "py1");
    assert.equal(p1.role, "個人見習生");
    assert.equal(p1.note, "個人年幼");
    assert.equal(p1.image, "./public/character/avatar/a-p1.webp");
    assert.equal(model.ageTextForPersonalYear(node, "py1"), "8");

    const p2 = model.resolveNodeForPersonalYear(node, "py2");
    assert.equal(p2.role, "個人青年");
    assert.equal(p2.note, "個人年幼");
    assert.equal(p2.image, "./public/character/avatar/a-p1.webp");
    assert.equal(
        p2.fullBodyImage,
        "./public/character/full_body/a-p2.webp",
    );
    assert.equal(model.ageTextForPersonalYear(node, "py2"), "8");
    const derivedAge = makePersonalYearDoc();
    delete derivedAge.nodes[0].personalYears[0].age;
    assert.equal(
        model.ageTextForPersonalYear(derivedAge.nodes[0], "py1"),
        "8",
    );
    assert.equal(
        model.ageTextForPersonalYear(derivedAge.nodes[0], "py2"),
        "18",
    );

    const lifecycle = makePersonalYearDoc();
    lifecycle.nodes[0].birthYear = 1005;
    lifecycle.nodes[0].deathYear = 1015;
    assert.equal(model.personalYearStatus(lifecycle.nodes[0], "py1"), "unborn");
    lifecycle.nodes[0].personalYears.push({
        id: "py3",
        era: "聖曆",
        year: 1020,
        role: "死後",
    });
    assert.equal(model.personalYearStatus(lifecycle.nodes[0], "py3"), "dead");
    assert.equal(
        model.personalYearStatus(lifecycle.nodes[0], "py2"),
        "present",
    );
    assert.equal(model.personalYearStatus(lifecycle.nodes[0], "missing"), "present");
});

test("resolveProfileNode prefers global rewrites only when the years match", () => {
    const doc = makePersonalYearDoc();
    const node = doc.nodes[0];

    const globalOnly = model.resolveProfileNode(doc, node, "y2", null);
    assert.equal(globalOnly.computedFromPersonalYear, false);
    assert.equal(globalOnly.personalYear, null);
    assert.equal(globalOnly.node.role, "主角");
    assert.equal(globalOnly.age, "約 18");
    assert.equal(globalOnly.status, "present");

    const sameYear = model.resolveProfileNode(doc, node, "y2", "py2");
    assert.equal(sameYear.computedFromPersonalYear, true);
    assert.deepEqual(sameYear.personalYear, { era: "聖曆", year: 1010 });
    assert.equal(sameYear.node.role, "主角");
    assert.equal(sameYear.age, "約 18");
    assert.equal(
        sameYear.node.image,
        "./public/character/avatar/a-child.webp",
    );
    assert.equal(
        sameYear.node.fullBodyImage,
        "./public/character/full_body/a-child.webp",
    );

    const differentYear = model.resolveProfileNode(doc, node, "y2", "py1");
    assert.equal(differentYear.computedFromPersonalYear, true);
    assert.equal(differentYear.node.role, "個人見習生");
    assert.equal(differentYear.node.note, "個人年幼");
    assert.equal(
        differentYear.node.image,
        "./public/character/avatar/a-p1.webp",
    );
    assert.equal(differentYear.age, "8");

    const plain = makePersonalYearDoc();
    plain.nodes[0].timeline = undefined;
    const personalWins = model.resolveProfileNode(
        plain,
        plain.nodes[0],
        "y1",
        "py1",
    );
    assert.equal(personalWins.node.role, "個人見習生");
    assert.equal(personalWins.node.note, "個人年幼");
    assert.equal(
        personalWins.node.image,
        "./public/character/avatar/a-p1.webp",
    );

    const otherEra = makePersonalYearDoc();
    otherEra.nodes[0].personalYears[0].era = "新曆";
    const differentEra = model.resolveProfileNode(
        otherEra,
        otherEra.nodes[0],
        "y1",
        "py1",
    );
    assert.equal(differentEra.node.role, "個人見習生");
    assert.equal(
        differentEra.node.image,
        "./public/character/avatar/a-p1.webp",
    );

    const hiddenNode = doc.nodes[1];
    hiddenNode.personalYears = [
        { id: "py1", era: "聖曆", year: 1000, role: "個人狀態" },
    ];
    assert.equal(
        model.resolveProfileNode(doc, hiddenNode, "y1", "py1").status,
        "hidden",
    );
    assert.equal(
        model.resolveProfileNode(doc, hiddenNode, "y3", "py1").status,
        "present",
    );
});

test("fallback ids come from doc.fallbacks and can point at other entries", () => {
    const doc = makeDoc();
    assert.equal(model.fallbackFactionOf(doc)?.id, "neutral");
    assert.equal(model.fallbackRaceOf(doc)?.id, "unknown");

    doc.fallbacks = { faction: "f1", race: "r1" };
    assert.equal(model.validateDocument(doc), null);
    assert.equal(model.fallbackFactionOf(doc)?.name, "陣營一");
    assert.equal(model.fallbackRaceOf(doc)?.name, "種族一");
    assert.throws(
        () => model.deleteFaction(doc, "f1"),
        /「陣營一」是刪除時的預設歸屬/,
    );
    assert.throws(
        () => model.deleteRace(doc, "r1"),
        /「種族一」是刪除時的預設歸屬/,
    );

    const afterFaction = model.deleteFaction(doc, "neutral");
    assert.deepEqual(
        afterFaction.nodes.map((node) => node.faction),
        ["f1", "f1", "f1"],
    );
    assert.equal(model.validateDocument(afterFaction), null);

    const afterRace = model.deleteRace(doc, "unknown");
    assert.deepEqual(
        afterRace.nodes.map((node) => node.race),
        ["r1", "r1", "r1"],
    );
    assert.equal(model.validateDocument(afterRace), null);
});
