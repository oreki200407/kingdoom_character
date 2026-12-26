import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import * as model from "../js/model.js";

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
                background: "",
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
                background: "背景",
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
                background: "",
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
                gradient: ["#ef7777", "#8a83d5"],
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

test("real modification.json parses and validates", () => {
    const raw = readFileSync(
        new URL("../modification.json", import.meta.url),
        "utf8",
    );
    const parsed = JSON.parse(raw);
    assert.equal(model.validateDocument(parsed), null);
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
});

test("validateDocument rejects invalid factions", () => {
    const noNeutral = makeDoc();
    noNeutral.factions = noNeutral.factions.filter((item) => item.id !== "neutral");
    assert.match(model.validateDocument(noNeutral), /必須保留 neutral/);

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
    assert.match(model.validateDocument(noUnknown), /必須保留 unknown/);

    const dupId = makeDoc();
    dupId.races.push({ id: "r1", name: "別名", colors: { ...COLORS } });
    assert.match(model.validateDocument(dupId), /種族識別碼重複：r1/);

    const dupName = makeDoc();
    dupName.races.push({ id: "r2", name: "種族一", colors: { ...COLORS } });
    assert.match(model.validateDocument(dupName), /種族名稱重複：種族一/);

    const badColors = makeDoc();
    badColors.races[1].colors.stroke = "blue";
    assert.match(model.validateDocument(badColors), /顏色格式錯誤/);

    const gradientTooShort = makeDoc();
    gradientTooShort.races[1].gradient = ["#ef7777"];
    assert.match(model.validateDocument(gradientTooShort), /漸層色碼格式錯誤/);

    const gradientTooLong = makeDoc();
    gradientTooLong.races[1].gradient = [
        "#ef7777",
        "#e8b64f",
        "#8cc66b",
        "#55b9c7",
        "#8a83d5",
        "#d17bbd",
        "#ef7777",
        "#e8b64f",
        "#8cc66b",
    ];
    assert.match(model.validateDocument(gradientTooLong), /漸層色碼格式錯誤/);

    const gradientBadColor = makeDoc();
    gradientBadColor.races[1].gradient = ["#ef7777", "red"];
    assert.match(model.validateDocument(gradientBadColor), /漸層色碼格式錯誤/);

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
            background: "",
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

test("addRace trims names and preserves or omits gradient", () => {
    const { result } = withFixture((doc) =>
        model.addRace(doc, {
            id: "r2",
            name: "  種族二  ",
            colors: { ...COLORS },
            gradient: ["#112233", "#445566"],
        }),
    );
    assert.deepEqual(result.races[2], {
        id: "r2",
        name: "種族二",
        colors: { ...COLORS },
        gradient: ["#112233", "#445566"],
    });
    assert.equal(model.validateDocument(result), null);

    const { result: plain } = withFixture((doc) =>
        model.addRace(doc, {
            id: "r2",
            name: "種族二",
            colors: { ...COLORS },
        }),
    );
    assert.equal("gradient" in plain.races[2], false);
    assert.equal(model.validateDocument(plain), null);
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
                id: "r2",
                name: "新種族",
                colors: { ...COLORS },
                gradient: ["#ef7777"],
            }),
        /種族漸層需要 2 到 8 個有效的十六進位色碼/,
    );
    assert.throws(
        () =>
            model.addRace(makeDoc(), {
                id: "r2",
                name: "新種族",
                colors: { ...COLORS },
                gradient: ["#ef7777", "red"],
            }),
        /種族漸層需要 2 到 8 個有效的十六進位色碼/,
    );
    assert.throws(
        () =>
            model.addRace(makeDoc(), {
                id: "r2",
                name: "新種族",
                colors: { ...COLORS },
                gradient: [
                    "#111111",
                    "#222222",
                    "#333333",
                    "#444444",
                    "#555555",
                    "#666666",
                    "#777777",
                    "#888888",
                    "#999999",
                ],
            }),
        /種族漸層需要 2 到 8 個有效的十六進位色碼/,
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

test("replaceRace keeps ids stable and adds, keeps, or removes gradient", () => {
    const { result: withGradient } = withFixture((doc) =>
        model.replaceRace(doc, "r1", {
            id: "r1",
            name: " 種族一改 ",
            colors: { ...COLORS, fill: "#223344" },
            gradient: ["#010203", "#040506"],
        }),
    );
    assert.deepEqual(withGradient.races[1], {
        id: "r1",
        name: "種族一改",
        colors: { ...COLORS, fill: "#223344" },
        gradient: ["#010203", "#040506"],
    });
    assert.equal(model.validateDocument(withGradient), null);

    const { result: noGradient } = withFixture((doc) =>
        model.replaceRace(doc, "r1", {
            id: "r1",
            name: "種族一",
            colors: { ...COLORS },
        }),
    );
    assert.equal("gradient" in noGradient.races[1], false);
    assert.equal(model.validateDocument(noGradient), null);

    const { result: addedGradient } = withFixture((doc) =>
        model.replaceRace(doc, "unknown", {
            id: "unknown",
            name: "未知",
            colors: { ...COLORS },
            gradient: ["#ef7777", "#e8b64f"],
        }),
    );
    assert.deepEqual(addedGradient.races[0].gradient, [
        "#ef7777",
        "#e8b64f",
    ]);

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
    assert.throws(
        () =>
            model.replaceRace(makeDoc(), "r1", {
                id: "r1",
                name: "種族一",
                colors: { ...COLORS },
                gradient: ["#ef7777"],
            }),
        /種族漸層需要 2 到 8 個/,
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
        { id: "y1", name: "王國曆 1000 年" },
        { id: "y2", name: "王國曆 1010 年" },
    ];
    doc.nodes[0].threeViewImage = "./public/character/three_view/a.webp";
    doc.nodes[0].years = {
        y1: {
            age: "8",
            role: "見習生",
            faction: "neutral",
            note: "年幼時",
            image: "./public/character/avatar/a-child.webp",
            fullBodyImage: "./public/character/full_body/a-child.webp",
            threeViewImage: "./public/character/three_view/a-child.webp",
        },
        y2: { age: "18", role: "主角" },
    };
    doc.nodes[1].years = { y2: { hidden: true } };
    doc.edges[0].years = ["y2"];
    return doc;
}

test("validateDocument accepts years, node overrides, and edge year scope", () => {
    const doc = makeYearDoc();
    assert.equal(model.validateDocument(doc), null);

    const legacy = makeDoc();
    assert.equal(legacy.years, undefined);
    assert.equal(model.validateDocument(legacy), null);
});

test("validateDocument rejects invalid year definitions", () => {
    const badType = makeYearDoc();
    badType.years = { y1: "x" };
    assert.match(model.validateDocument(badType), /years 必須是陣列/);

    const nullYears = makeYearDoc();
    nullYears.years = null;
    assert.match(model.validateDocument(nullYears), /years 必須是陣列/);

    const dupId = makeYearDoc();
    dupId.years.push({ id: "y1", name: "別名" });
    assert.match(model.validateDocument(dupId), /年份識別碼重複：y1/);

    const dupName = makeYearDoc();
    dupName.years.push({ id: "y3", name: "王國曆 1000 年" });
    assert.match(model.validateDocument(dupName), /年份名稱重複：王國曆 1000 年/);

    const badId = makeYearDoc();
    badId.years[0].id = "bad id!";
    assert.match(model.validateDocument(badId), /年份資料格式錯誤/);

    const emptyName = makeYearDoc();
    emptyName.years[0].name = "   ";
    assert.match(model.validateDocument(emptyName), /年份資料格式錯誤/);
});

test("validateDocument rejects invalid node year overrides", () => {
    const unknownYear = makeYearDoc();
    unknownYear.nodes[0].years.y9 = { age: "99" };
    assert.match(
        model.validateDocument(unknownYear),
        /人物「甲」的年份設定指向不存在的年份：y9/,
    );

    const badAge = makeYearDoc();
    badAge.nodes[0].years.y1.age = 8;
    assert.match(model.validateDocument(badAge), /欄位 age 必須是文字/);

    const badHidden = makeYearDoc();
    badHidden.nodes[0].years.y1.hidden = "yes";
    assert.match(model.validateDocument(badHidden), /hidden 必須是布林值/);

    const badFaction = makeYearDoc();
    badFaction.nodes[0].years.y1.faction = "missing";
    assert.match(
        model.validateDocument(badFaction),
        /人物「甲」的年份設定指向不存在的陣營 missing/,
    );

    const badYearsShape = makeYearDoc();
    badYearsShape.nodes[0].years = [];
    assert.match(model.validateDocument(badYearsShape), /年份設定格式錯誤/);

    const badThreeView = makeYearDoc();
    badThreeView.nodes[0].threeViewImage = 42;
    assert.match(model.validateDocument(badThreeView), /三視圖網址必須是文字/);
});

test("validateDocument rejects invalid edge year scope", () => {
    const unknownYear = makeYearDoc();
    unknownYear.edges[0].years = ["y9"];
    assert.match(model.validateDocument(unknownYear), /指向不存在的年份 y9/);

    const dupYear = makeYearDoc();
    dupYear.edges[0].years = ["y1", "y1"];
    assert.match(model.validateDocument(dupYear), /年份重複：y1/);

    const notArray = makeYearDoc();
    notArray.edges[0].years = "y1";
    assert.match(model.validateDocument(notArray), /年份設定必須是陣列/);

    const noYears = makeYearDoc();
    delete noYears.years;
    noYears.nodes.forEach((node) => delete node.years);
    assert.match(model.validateDocument(noYears), /指向不存在的年份 y2/);
});

test("addYear appends trimmed years and rejects duplicates", () => {
    const { result } = withFixture((doc) =>
        model.addYear(doc, { id: " y1 ", name: " 王國曆 1000 年 " }),
    );
    assert.deepEqual(result.years, [
        { id: "y1", name: "王國曆 1000 年" },
    ]);
    assert.equal(model.validateDocument(result), null);

    assert.throws(
        () =>
            model.addYear(makeYearDoc(), {
                id: "y1",
                name: "重複識別碼",
            }),
        /年份識別碼已存在：y1/,
    );
    assert.throws(
        () =>
            model.addYear(makeYearDoc(), {
                id: "y3",
                name: "王國曆 1000 年",
            }),
        /年份名稱已存在：王國曆 1000 年/,
    );
    assert.throws(
        () => model.addYear(makeDoc(), { id: "bad id", name: "無效" }),
        /年份識別碼只能使用/,
    );
});

test("replaceYear renames a year while keeping its id stable", () => {
    const doc = makeYearDoc();
    const before = snapshot(doc);
    const result = model.replaceYear(doc, "y1", { id: "y1", name: " 新名稱 " });
    assert.equal(snapshot(doc), before);
    assert.deepEqual(result.years[0], { id: "y1", name: "新名稱" });
    assert.equal(result.years[1].name, "王國曆 1010 年");
    assert.equal(model.validateDocument(result), null);

    assert.throws(
        () =>
            model.replaceYear(makeYearDoc(), "y1", {
                id: "y2",
                name: "改名",
            }),
        /年份識別碼建立後不可修改/,
    );
    assert.throws(
        () =>
            model.replaceYear(makeYearDoc(), "y1", {
                id: "y1",
                name: "王國曆 1010 年",
            }),
        /年份名稱已存在/,
    );
    assert.throws(
        () => model.replaceYear(makeYearDoc(), "missing", { id: "missing", name: "x" }),
        /找不到要編輯的年份/,
    );
});

test("deleteYear cleans node overrides and edge year scopes", () => {
    const doc = makeYearDoc();
    // e2 only applies to y1, e3 applies to both years.
    doc.edges[1].years = ["y1"];
    doc.edges.push({
        id: "e3",
        from: "a",
        to: "c",
        label: "同事",
        type: "bond",
        curve: 0,
        both: false,
        years: ["y1", "y2"],
    });
    doc.nodes[2].years = { y1: { age: "20" } };
    assert.equal(model.validateDocument(doc), null);
    const before = snapshot(doc);
    const result = model.deleteYear(doc, "y1");
    assert.equal(snapshot(doc), before);
    assert.deepEqual(result.years, [{ id: "y2", name: "王國曆 1010 年" }]);
    assert.deepEqual(result.nodes[0].years, { y2: { age: "18", role: "主角" } });
    assert.equal(result.nodes[2].years, undefined);
    assert.deepEqual(result.nodes[1].years, { y2: { hidden: true } });
    assert.deepEqual(
        result.edges.map((edge) => edge.id),
        ["e1", "e3"],
    );
    assert.deepEqual(result.edges[0].years, ["y2"]);
    assert.deepEqual(result.edges[1].years, ["y2"]);
    assert.equal(model.validateDocument(result), null);

    assert.throws(() => model.deleteYear(doc, "missing"), /找不到要刪除的年份/);
});

test("addEdge and replaceEdge normalize edge year scopes", () => {
    const doc = makeYearDoc();
    const edge = {
        id: "e9",
        from: "a",
        to: "c",
        label: "新關係",
        type: "bond",
        curve: 0,
        both: false,
        years: ["y2", "y1"],
    };
    const added = model.addEdge(doc, edge);
    assert.deepEqual(added.edges.find((item) => item.id === "e9").years, [
        "y1",
        "y2",
    ]);
    assert.equal(model.validateDocument(added), null);

    const noYears = model.addEdge(doc, {
        ...edge,
        id: "e10",
        years: [],
    });
    assert.equal("years" in noYears.edges.find((item) => item.id === "e10"), false);

    assert.throws(
        () => model.addEdge(doc, { ...edge, id: "e11", years: ["missing"] }),
        /連線指向不存在的年份：missing/,
    );
    assert.throws(
        () => model.addEdge(doc, { ...edge, id: "e12", years: ["y1", "y1"] }),
        /連線年份重複：y1/,
    );

    const replaced = model.replaceEdge(doc, {
        ...doc.edges[0],
        years: [],
    });
    assert.equal("years" in replaced.edges[0], false);
    assert.equal(model.validateDocument(replaced), null);
});

test("addNode and replaceNode validate and preserve year overrides", () => {
    const doc = makeYearDoc();
    const node = {
        id: "d",
        name: "丁",
        role: "路人",
        faction: "neutral",
        race: "unknown",
        x: 10,
        y: 20,
        background: "",
        note: "",
    };
    const before = snapshot(doc);
    const added = model.addNode(doc, {
        ...node,
        years: { y1: { age: "5" } },
    });
    assert.equal(snapshot(doc), before);
    assert.deepEqual(added.nodes.at(-1).years, { y1: { age: "5" } });
    assert.equal(model.validateDocument(added), null);

    assert.throws(
        () => model.addNode(doc, { ...node, years: { y9: { age: "5" } } }),
        /年份設定指向不存在的年份：y9/,
    );
    assert.throws(
        () =>
            model.addNode(doc, {
                ...node,
                years: { y1: { faction: "missing" } },
            }),
        /年份設定指向不存在的陣營：missing/,
    );

    const replaced = model.replaceNode(doc, "a", {
        ...doc.nodes[0],
        name: "甲改名",
    });
    assert.equal(snapshot(doc), before);
    assert.deepEqual(replaced.nodes[0].years, doc.nodes[0].years);
    assert.equal(model.validateDocument(replaced), null);
});

test("viewDocument resolves overrides and filters edges for a year", () => {
    const doc = makeYearDoc();
    const before = snapshot(doc);
    assert.equal(model.viewDocument(doc, null), doc);
    assert.equal(model.viewDocument(doc, "missing"), doc);

    const first = model.viewDocument(doc, "y1");
    assert.equal(first.nodes.length, 3);
    const a1 = first.nodes.find((node) => node.id === "a");
    assert.equal(a1.role, "見習生");
    assert.equal(a1.faction, "neutral");
    assert.equal(a1.note, "年幼時");
    assert.equal(a1.image, "./public/character/avatar/a-child.webp");
    assert.equal(a1.threeViewImage, "./public/character/three_view/a-child.webp");
    assert.deepEqual(
        first.edges.map((edge) => edge.id),
        ["e2"],
    );
    assert.equal(model.yearDataOf(doc.nodes[0], "y1").age, "8");
    assert.equal(model.isHiddenInYear(doc.nodes[1], "y1"), false);
    assert.equal(model.edgeAppliesToYear(doc.edges[0], "y1"), false);
    assert.equal(model.edgeAppliesToYear(doc.edges[1], "y1"), true);
    assert.equal(model.activeYearOf(doc, "y2").name, "王國曆 1010 年");

    const second = model.viewDocument(doc, "y2");
    assert.deepEqual(
        second.nodes.map((node) => node.id),
        ["a", "c"],
    );
    assert.equal(second.nodes.find((node) => node.id === "a").role, "主角");
    assert.deepEqual(
        second.edges.map((edge) => edge.id),
        [],
    );
    assert.equal(model.isHiddenInYear(doc.nodes[1], "y2"), true);
    assert.equal(snapshot(doc), before);
});

test("resolveNodeForYear falls back to base fields when no override exists", () => {
    const doc = makeDoc();
    assert.equal(model.resolveNodeForYear(doc.nodes[0], "y1"), doc.nodes[0]);
    doc.nodes[0].years = { y1: { age: "8" } };
    const resolved = model.resolveNodeForYear(doc.nodes[0], "y1");
    assert.notEqual(resolved, doc.nodes[0]);
    assert.equal(resolved.role, doc.nodes[0].role);
    assert.equal(resolved.note, doc.nodes[0].note);
    assert.equal(resolved.image, doc.nodes[0].image);
});

