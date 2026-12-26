/**
 * Document model: schema validation and immutable add/replace/delete helpers.
 * Every mutator clones the document and returns the next version; callers
 * never mutate the current document in place.
 */
import {
  FALLBACK_FACTION,
  FALLBACK_RACE,
  MAP_H,
  MAP_W,
  NODE_H,
  NODE_W,
  RELATION_TYPES,
  SCHEMA_VERSION,
} from './constants.js';

/** @typedef {import('./types.js').CharacterNode} CharacterNode */
/** @typedef {import('./types.js').CharacterYearData} CharacterYearData */
/** @typedef {import('./types.js').Faction} Faction */
/** @typedef {import('./types.js').KingdomDocument} KingdomDocument */
/** @typedef {import('./types.js').Panel} Panel */
/** @typedef {import('./types.js').Race} Race */
/** @typedef {import('./types.js').RelationEdge} RelationEdge */
/** @typedef {import('./types.js').StoryYear} StoryYear */

/* --------------------------- Validation helpers --------------------------- */

const ID_PATTERN = /^[A-Za-z0-9_-]+$/;
const HEX_PATTERN = /^#[0-9a-fA-F]{6}$/;

/**
 * @template T
 * @param {T} value
 * @returns {T}
 */
function clone(value) {
  return structuredClone(value);
}

/**
 * @param {unknown} value
 * @returns {value is Record<string, any>}
 */
function isRecord(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

/**
 * @param {unknown} value
 * @returns {string}
 */
function text(value) {
  return typeof value === 'string' ? value.trim() : '';
}

/**
 * @param {unknown} value
 * @param {number} [min]
 * @param {number} [max]
 * @returns {boolean}
 */
function finite(value, min = -100000, max = 100000) {
  return typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max;
}

/**
 * Map position is optional; when present both axes must be valid map pixels.
 * @param {{ mapX?: unknown, mapY?: unknown }} node
 * @returns {boolean}
 */
function mapPositionValid(node) {
  if (node.mapX === undefined && node.mapY === undefined) return true;
  return finite(node.mapX, 0, MAP_W) && finite(node.mapY, 0, MAP_H);
}

/**
 * @param {CharacterNode} node
 * @returns {boolean}
 */
export function hasMapPosition(node) {
  return (
    typeof node.mapX === 'number' &&
    Number.isFinite(node.mapX) &&
    typeof node.mapY === 'number' &&
    Number.isFinite(node.mapY)
  );
}

/**
 * @param {unknown} colors
 * @returns {boolean}
 */
function colorsValid(colors) {
  return (
    isRecord(colors) &&
    HEX_PATTERN.test(colors.fill ?? '') &&
    HEX_PATTERN.test(colors.stroke ?? '') &&
    HEX_PATTERN.test(colors.text ?? '')
  );
}

/**
 * @param {unknown} value
 * @param {string} label
 */
function assertId(value, label) {
  if (typeof value !== 'string' || !ID_PATTERN.test(value) || value.length > 64) {
    throw new Error(`${label}只能使用英文字母、數字、底線與連字號`);
  }
}

/**
 * @param {unknown} value
 * @param {string} label
 */
function assertName(value, label) {
  if (!text(value)) throw new Error(`${label}不可空白`);
  if (String(value).trim().length > 80) throw new Error(`${label}不可超過 80 字`);
}

const YEAR_DATA_STRING_FIELDS = [
  'age',
  'role',
  'note',
  'faction',
  'image',
  'fullBodyImage',
  'threeViewImage',
];

/**
 * @param {StoryYear} year
 */
function assertYear(year) {
  assertId(year.id, '年份識別碼');
  assertName(year.name, '年份名稱');
}

/**
 * @param {unknown} data
 * @param {string} owner
 * @returns {string | null}
 */
function nodeYearDataProblem(data, owner) {
  if (!isRecord(data)) return `人物「${owner}」的年份設定格式錯誤`;
  for (const field of YEAR_DATA_STRING_FIELDS) {
    if (data[field] !== undefined && typeof data[field] !== 'string') {
      return `人物「${owner}」的年份設定欄位 ${field} 必須是文字`;
    }
  }
  if (data.hidden !== undefined && typeof data.hidden !== 'boolean') {
    return `人物「${owner}」的年份設定 hidden 必須是布林值`;
  }
  return null;
}

/**
 * @param {KingdomDocument} doc
 * @param {CharacterNode} node
 */
function assertNodeYears(doc, node) {
  const years = node.years;
  if (years === undefined) return;
  if (!isRecord(years)) throw new Error('人物年份設定格式錯誤');
  const yearIds = new Set((doc.years ?? []).map((year) => year.id));
  for (const [yearId, data] of Object.entries(years)) {
    if (!yearIds.has(yearId)) {
      throw new Error(`人物年份設定指向不存在的年份：${yearId}`);
    }
    const problem = nodeYearDataProblem(data, node.name);
    if (problem) throw new Error(problem);
    const info = /** @type {CharacterYearData} */ (data);
    if (
      info.faction !== undefined &&
      info.faction !== '' &&
      !doc.factions.some((item) => item.id === info.faction)
    ) {
      throw new Error(`人物年份設定指向不存在的陣營：${info.faction}`);
    }
  }
}

/**
 * @param {KingdomDocument} doc
 * @param {CharacterNode} node
 */
function assertNode(doc, node) {
  assertId(node.id, '人物識別碼');
  assertName(node.name, '人物姓名');
  if (!finite(node.x) || !finite(node.y)) throw new Error('人物座標必須是有效數字');
  if (!doc.factions.some((item) => item.id === node.faction)) {
    throw new Error('所選陣營不存在，請重新選擇');
  }
  if (!doc.races.some((item) => item.id === node.race)) {
    throw new Error('所選種族不存在，請重新選擇');
  }
  if (node.fullBodyImage !== undefined && typeof node.fullBodyImage !== 'string') {
    throw new Error('全身照網址必須是文字');
  }
  if (node.threeViewImage !== undefined && typeof node.threeViewImage !== 'string') {
    throw new Error('三視圖網址必須是文字');
  }
  if (!mapPositionValid(node)) {
    throw new Error(`地圖座標無效：X 需介於 0–${MAP_W}、Y 需介於 0–${MAP_H}，且需同時填寫`);
  }
  assertNodeYears(doc, node);
}

/**
 * @param {KingdomDocument} doc
 * @param {RelationEdge} edge
 */
function assertEdge(doc, edge) {
  assertId(edge.id, '連線識別碼');
  if (!text(edge.label)) throw new Error('請填寫關係描述');
  if (!RELATION_TYPES.includes(edge.type)) throw new Error('關係類型無效');
  if (!finite(edge.curve, -5000, 5000)) throw new Error('曲線弧度必須是有效數字');
  if (!doc.nodes.some((node) => node.id === edge.from)) throw new Error('起點人物不存在');
  if (!doc.nodes.some((node) => node.id === edge.to)) throw new Error('終點人物不存在');
  if (edge.from === edge.to) throw new Error('起點與終點不能是同一位人物');
  for (const anchor of [edge.anchorFrom, edge.anchorTo]) {
    if (anchor === undefined) continue;
    if (
      !isRecord(anchor) ||
      !finite(anchor.x, 0, NODE_W) ||
      !finite(anchor.y, 0, NODE_H)
    ) {
      throw new Error('連線端點超出人物卡片範圍');
    }
  }
  if (edge.years !== undefined) {
    if (!Array.isArray(edge.years)) throw new Error('連線年份設定必須是陣列');
    const yearIds = new Set((doc.years ?? []).map((year) => year.id));
    const seen = new Set();
    for (const yearId of edge.years) {
      if (typeof yearId !== 'string' || !yearIds.has(yearId)) {
        throw new Error(`連線指向不存在的年份：${String(yearId)}`);
      }
      if (seen.has(yearId)) throw new Error(`連線年份重複：${yearId}`);
      seen.add(yearId);
    }
  }
}

/**
 * @param {Panel} panel
 */
function assertPanel(panel) {
  assertId(panel.id, '方框識別碼');
  if (!text(panel.title)) throw new Error('方框標題不可空白');
  if (!finite(panel.x) || !finite(panel.y)) throw new Error('方框位置必須是有效數字');
  if (!finite(panel.width, 80, 20000) || !finite(panel.height, 60, 20000)) {
    throw new Error('方框寬度至少 80、高度至少 60');
  }
  if (!colorsValid(panel.colors)) throw new Error('方框顏色格式錯誤');
}

/**
 * @param {unknown} colors
 */
function assertFactionColors(colors) {
  if (!colorsValid(colors)) throw new Error('陣營顏色格式錯誤');
}

/**
 * @param {Race} race
 */
function assertRace(race) {
  assertId(race.id, '種族識別碼');
  assertName(race.name, '種族名稱');
  assertFactionColors(race.colors);
  if (race.gradient !== undefined) {
    if (
      !Array.isArray(race.gradient) ||
      race.gradient.length < 2 ||
      race.gradient.length > 8 ||
      race.gradient.some((color) => !HEX_PATTERN.test(color))
    ) {
      throw new Error('種族漸層需要 2 到 8 個有效的十六進位色碼');
    }
  }
}

/* --------------------------- Document validation -------------------------- */

/**
 * Used for the file loaded from the repository and for manual edits.
 * @param {unknown} doc
 * @returns {string | null}
 */
export function validateDocument(doc) {
  if (!isRecord(doc)) return 'JSON 最外層必須是完整文件物件';
  if (doc.schemaVersion !== SCHEMA_VERSION) {
    return `不支援的文件版本：${String(doc.schemaVersion)}（目前需要 ${SCHEMA_VERSION}）`;
  }
  if (!Array.isArray(doc.nodes) || !Array.isArray(doc.edges) || !Array.isArray(doc.panels)) {
    return '文件缺少 nodes、edges 或 panels 陣列';
  }
  if (!Array.isArray(doc.factions) || !Array.isArray(doc.races)) {
    return '文件缺少 factions 或 races 陣列';
  }
  if (!isRecord(doc.relationColors)) return '文件缺少 relationColors 設定';

  const years = doc.years === undefined ? [] : doc.years;
  if (!Array.isArray(years)) return '文件的 years 必須是陣列';
  const yearIds = new Set();
  const yearNames = new Set();
  for (const year of years) {
    if (!isRecord(year) || !ID_PATTERN.test(year.id ?? '') || !text(year.name)) {
      return '年份資料格式錯誤：需要有效的 id 與 name';
    }
    if (yearIds.has(year.id)) return `年份識別碼重複：${year.id}`;
    const yearName = text(year.name);
    if (yearNames.has(yearName)) return `年份名稱重複：${yearName}`;
    yearIds.add(year.id);
    yearNames.add(yearName);
  }

  const factionIds = new Set();
  const factionNames = new Set();
  for (const faction of doc.factions) {
    if (!isRecord(faction) || !ID_PATTERN.test(faction.id ?? '') || !text(faction.name)) {
      return '陣營資料格式錯誤：需要有效的 id 與 name';
    }
    if (factionIds.has(faction.id)) return `陣營識別碼重複：${faction.id}`;
    if (factionNames.has(faction.name)) return `陣營名稱重複：${faction.name}`;
    if (!colorsValid(faction.colors)) return `陣營「${faction.name}」的顏色格式錯誤`;
    factionIds.add(faction.id);
    factionNames.add(faction.name);
  }
  if (!factionIds.has(FALLBACK_FACTION)) return '文件必須保留 neutral（中立）陣營';

  const raceIds = new Set();
  const raceNames = new Set();
  for (const race of doc.races) {
    if (!isRecord(race) || !ID_PATTERN.test(race.id ?? '') || !text(race.name)) {
      return '種族資料格式錯誤：需要有效的 id 與 name';
    }
    if (raceIds.has(race.id)) return `種族識別碼重複：${race.id}`;
    if (raceNames.has(race.name)) return `種族名稱重複：${race.name}`;
    if (!colorsValid(race.colors)) return `種族「${race.name}」的顏色格式錯誤`;
    if (race.gradient !== undefined) {
      if (
        !Array.isArray(race.gradient) ||
        race.gradient.length < 2 ||
        race.gradient.length > 8 ||
        race.gradient.some((color) => !HEX_PATTERN.test(color))
      ) {
        return `種族「${race.name}」的漸層色碼格式錯誤`;
      }
    }
    raceIds.add(race.id);
    raceNames.add(race.name);
  }
  if (!raceIds.has(FALLBACK_RACE)) return '文件必須保留 unknown（未知）種族';

  const nodeIds = new Set();
  for (const node of doc.nodes) {
    if (!isRecord(node) || !ID_PATTERN.test(node.id ?? '') || !text(node.name)) {
      return '人物資料格式錯誤：需要有效的 id 與 name';
    }
    if (nodeIds.has(node.id)) return `人物識別碼重複：${node.id}`;
    if (!factionIds.has(node.faction)) return `人物「${node.name}」指向不存在的陣營 ${node.faction}`;
    if (!raceIds.has(node.race)) return `人物「${node.name}」指向不存在的種族 ${node.race}`;
    if (!finite(node.x) || !finite(node.y)) return `人物「${node.name}」的座標無效`;
    if (node.fullBodyImage !== undefined && typeof node.fullBodyImage !== 'string') {
      return `人物「${node.name}」的全身照網址必須是文字`;
    }
    if (node.threeViewImage !== undefined && typeof node.threeViewImage !== 'string') {
      return `人物「${node.name}」的三視圖網址必須是文字`;
    }
    if (node.years !== undefined) {
      if (!isRecord(node.years)) return `人物「${node.name}」的年份設定格式錯誤`;
      for (const [yearId, data] of Object.entries(node.years)) {
        if (!yearIds.has(yearId)) {
          return `人物「${node.name}」的年份設定指向不存在的年份：${yearId}`;
        }
        const problem = nodeYearDataProblem(data, node.name);
        if (problem) return problem;
        const info = /** @type {CharacterYearData} */ (data);
        if (
          info.faction !== undefined &&
          info.faction !== '' &&
          !factionIds.has(info.faction)
        ) {
          return `人物「${node.name}」的年份設定指向不存在的陣營 ${info.faction}`;
        }
      }
    }
    if (!mapPositionValid(node)) {
      return `人物「${node.name}」的地圖座標無效（X 與 Y 需同時填寫，範圍 0–${MAP_W}／0–${MAP_H}）`;
    }
    nodeIds.add(node.id);
  }

  const edgeIds = new Set();
  for (const edge of doc.edges) {
    if (!isRecord(edge) || !ID_PATTERN.test(edge.id ?? '')) return '連線缺少有效的 id';
    if (edgeIds.has(edge.id)) return `連線識別碼重複：${edge.id}`;
    if (!nodeIds.has(edge.from) || !nodeIds.has(edge.to)) return `連線「${edge.label ?? edge.id}」指向不存在的人物`;
    if (edge.from === edge.to) return `連線「${edge.label ?? edge.id}」不能連接同一人`;
    if (!RELATION_TYPES.includes(edge.type)) return `連線「${edge.label ?? edge.id}」的類型無效`;
    if (!text(edge.label)) return `連線 ${edge.id} 缺少描述`;
    if (!finite(edge.curve ?? 0, -5000, 5000)) return `連線「${edge.label}」的曲線弧度無效`;
    for (const anchor of [edge.anchorFrom, edge.anchorTo]) {
      if (anchor === undefined) continue;
      if (!isRecord(anchor) || !finite(anchor.x, 0, NODE_W) || !finite(anchor.y, 0, NODE_H)) {
        return `連線「${edge.label}」的端點無效`;
      }
    }
    if (edge.years !== undefined) {
      if (!Array.isArray(edge.years)) {
        return `連線「${edge.label ?? edge.id}」的年份設定必須是陣列`;
      }
      const seenYears = new Set();
      for (const yearId of edge.years) {
        if (typeof yearId !== 'string' || !yearIds.has(yearId)) {
          return `連線「${edge.label ?? edge.id}」指向不存在的年份 ${String(yearId)}`;
        }
        if (seenYears.has(yearId)) {
          return `連線「${edge.label ?? edge.id}」的年份重複：${yearId}`;
        }
        seenYears.add(yearId);
      }
    }
    edgeIds.add(edge.id);
  }

  const panelIds = new Set();
  for (const panel of doc.panels) {
    if (!isRecord(panel) || !ID_PATTERN.test(panel.id ?? '') || !text(panel.title)) {
      return '方框資料格式錯誤：需要有效的 id 與 title';
    }
    if (panelIds.has(panel.id)) return `方框識別碼重複：${panel.id}`;
    if (!finite(panel.x) || !finite(panel.y) || !finite(panel.width, 80, 20000) || !finite(panel.height, 60, 20000)) {
      return `方框「${panel.title}」的位置或尺寸無效`;
    }
    if (!colorsValid(panel.colors)) return `方框「${panel.title}」的顏色格式錯誤`;
    panelIds.add(panel.id);
  }

  for (const type of RELATION_TYPES) {
    if (!HEX_PATTERN.test(doc.relationColors[type] ?? '')) {
      return `relationColors.${type} 必須是 #RRGGBB 色碼`;
    }
  }
  return null;
}

/* ----------------------------- Shared helpers ----------------------------- */

/**
 * @param {KingdomDocument} doc
 * @param {string} nodeId
 * @returns {RelationEdge[]}
 */
export function relatedEdges(doc, nodeId) {
  return doc.edges.filter((edge) => edge.from === nodeId || edge.to === nodeId);
}

/* ------------------------- Year resolution helpers ------------------------ */

/**
 * @param {KingdomDocument} doc
 * @param {string | null | undefined} yearId
 * @returns {StoryYear | undefined}
 */
export function activeYearOf(doc, yearId) {
  if (!yearId) return undefined;
  return (doc.years ?? []).find((year) => year.id === yearId);
}

/**
 * @param {CharacterNode} node
 * @param {string | null | undefined} yearId
 * @returns {CharacterYearData | undefined}
 */
export function yearDataOf(node, yearId) {
  if (!yearId || !node.years) return undefined;
  return node.years[yearId];
}

/**
 * @param {CharacterNode} node
 * @param {string | null | undefined} yearId
 * @returns {boolean}
 */
export function isHiddenInYear(node, yearId) {
  return yearDataOf(node, yearId)?.hidden === true;
}

/**
 * Returns the node as it appears in `yearId`; year overrides replace base
 * fields, omitted overrides fall back to the base node.
 * @param {CharacterNode} node
 * @param {string | null | undefined} yearId
 * @returns {CharacterNode}
 */
export function resolveNodeForYear(node, yearId) {
  const data = yearDataOf(node, yearId);
  if (!data) return node;
  /** @type {CharacterNode} */
  const resolved = { ...node };
  if (data.role !== undefined) resolved.role = data.role;
  if (data.faction !== undefined && data.faction !== '') resolved.faction = data.faction;
  if (data.note !== undefined) resolved.note = data.note;
  if (data.image !== undefined) resolved.image = data.image;
  if (data.fullBodyImage !== undefined) resolved.fullBodyImage = data.fullBodyImage;
  if (data.threeViewImage !== undefined) resolved.threeViewImage = data.threeViewImage;
  return resolved;
}

/**
 * An edge without year ids applies to every year.
 * @param {RelationEdge} edge
 * @param {string | null | undefined} yearId
 * @returns {boolean}
 */
export function edgeAppliesToYear(edge, yearId) {
  if (!yearId) return true;
  if (!edge.years || edge.years.length === 0) return true;
  return edge.years.includes(yearId);
}

/**
 * Derived read-only document for the active year view. When no year is active
 * the raw document is returned (all years overview).
 * @param {KingdomDocument} doc
 * @param {string | null | undefined} yearId
 * @returns {KingdomDocument}
 */
export function viewDocument(doc, yearId) {
  if (!activeYearOf(doc, yearId)) return doc;
  const activeId = /** @type {string} */ (yearId);
  /** @type {CharacterNode[]} */
  const nodes = [];
  const visibleIds = new Set();
  for (const node of doc.nodes) {
    if (isHiddenInYear(node, activeId)) continue;
    nodes.push(resolveNodeForYear(node, activeId));
    visibleIds.add(node.id);
  }
  const edges = doc.edges.filter(
    (edge) =>
      edgeAppliesToYear(edge, activeId) &&
      visibleIds.has(edge.from) &&
      visibleIds.has(edge.to),
  );
  return { ...doc, nodes, edges };
}

/**
 * @param {string} prefix
 * @param {Iterable<string>} existingIds
 * @returns {string}
 */
export function uniqueId(prefix, existingIds) {
  const existing = new Set(existingIds);
  let counter = 1;
  while (existing.has(`${prefix}${counter}`)) counter += 1;
  return `${prefix}${counter}`;
}

/* ------------------------------- Nodes ---------------------------------- */

/**
 * @param {KingdomDocument} doc
 * @param {CharacterNode} node
 * @returns {KingdomDocument}
 */
export function addNode(doc, node) {
  if (doc.nodes.some((item) => item.id === node.id)) {
    throw new Error(`人物識別碼已存在：${node.id}`);
  }
  const next = clone(doc);
  const copy = clone(node);
  assertNode(next, copy);
  next.nodes.push(copy);
  return next;
}

/**
 * @param {KingdomDocument} doc
 * @param {string} originalId
 * @param {CharacterNode} nextNode
 * @returns {KingdomDocument}
 */
export function replaceNode(doc, originalId, nextNode) {
  const index = doc.nodes.findIndex((node) => node.id === originalId);
  if (index < 0) throw new Error('找不到要編輯的人物');
  if (nextNode.id !== originalId && doc.nodes.some((node) => node.id === nextNode.id)) {
    throw new Error(`人物識別碼已存在：${nextNode.id}`);
  }
  const next = clone(doc);
  assertNode(next, nextNode);
  next.nodes[index] = clone(nextNode);
  if (nextNode.id !== originalId) {
    next.edges = next.edges.map((edge) => ({
      ...edge,
      from: edge.from === originalId ? nextNode.id : edge.from,
      to: edge.to === originalId ? nextNode.id : edge.to,
    }));
  }
  return next;
}

/**
 * @param {KingdomDocument} doc
 * @param {string} nodeId
 * @returns {KingdomDocument}
 */
export function deleteNode(doc, nodeId) {
  const next = clone(doc);
  next.nodes = next.nodes.filter((node) => node.id !== nodeId);
  next.edges = next.edges.filter((edge) => edge.from !== nodeId && edge.to !== nodeId);
  return next;
}

/* ------------------------------- Edges ---------------------------------- */

/**
 * Drops an empty year list (meaning all years) and orders the remaining ids
 * chronologically.
 * @param {KingdomDocument} doc
 * @param {RelationEdge} edge
 */
function normalizeEdgeYears(doc, edge) {
  if (!Array.isArray(edge.years)) {
    delete edge.years;
    return;
  }
  const selected = new Set(edge.years);
  const ordered = (doc.years ?? [])
    .map((year) => year.id)
    .filter((yearId) => selected.has(yearId));
  if (ordered.length > 0) edge.years = ordered;
  else delete edge.years;
}

/**
 * @param {KingdomDocument} doc
 * @param {RelationEdge} edge
 * @returns {KingdomDocument}
 */
export function addEdge(doc, edge) {
  if (doc.edges.some((item) => item.id === edge.id)) {
    throw new Error(`連線識別碼已存在：${edge.id}`);
  }
  const next = clone(doc);
  const copy = clone(edge);
  copy.curve = Number.isFinite(Number(copy.curve)) ? Number(copy.curve) : 0;
  copy.both = Boolean(copy.both);
  assertEdge(next, copy);
  normalizeEdgeYears(next, copy);
  next.edges.push(copy);
  return next;
}

/**
 * @param {KingdomDocument} doc
 * @param {RelationEdge} nextEdge
 * @returns {KingdomDocument}
 */
export function replaceEdge(doc, nextEdge) {
  const index = doc.edges.findIndex((edge) => edge.id === nextEdge.id);
  if (index < 0) throw new Error('找不到要編輯的連線');
  const next = clone(doc);
  const copy = clone(nextEdge);
  copy.curve = Number.isFinite(Number(copy.curve)) ? Number(copy.curve) : 0;
  copy.both = Boolean(copy.both);
  assertEdge(next, copy);
  normalizeEdgeYears(next, copy);
  next.edges[index] = copy;
  return next;
}

/**
 * @param {KingdomDocument} doc
 * @param {string} edgeId
 * @returns {KingdomDocument}
 */
export function deleteEdge(doc, edgeId) {
  const next = clone(doc);
  next.edges = next.edges.filter((edge) => edge.id !== edgeId);
  return next;
}

/* ------------------------------ Factions -------------------------------- */

/**
 * @param {KingdomDocument} doc
 * @param {Faction} faction
 * @returns {KingdomDocument}
 */
export function addFaction(doc, faction) {
  assertFactionColors(faction.colors);
  assertId(faction.id, '陣營識別碼');
  assertName(faction.name, '陣營名稱');
  if (doc.factions.some((item) => item.id === faction.id)) throw new Error(`陣營識別碼已存在：${faction.id}`);
  if (doc.factions.some((item) => item.name === faction.name.trim())) throw new Error(`陣營名稱已存在：${faction.name}`);
  const next = clone(doc);
  next.factions.push({ ...clone(faction), name: faction.name.trim() });
  return next;
}

/**
 * @param {KingdomDocument} doc
 * @param {string} factionId
 * @param {Faction} nextFaction
 * @returns {KingdomDocument}
 */
export function replaceFaction(doc, factionId, nextFaction) {
  const index = doc.factions.findIndex((item) => item.id === factionId);
  if (index < 0) throw new Error('找不到要編輯的陣營');
  if (nextFaction.id !== factionId) throw new Error('陣營識別碼建立後不可修改');
  assertFactionColors(nextFaction.colors);
  assertName(nextFaction.name, '陣營名稱');
  if (doc.factions.some((item) => item.id !== factionId && item.name === nextFaction.name.trim())) {
    throw new Error(`陣營名稱已存在：${nextFaction.name}`);
  }
  const next = clone(doc);
  next.factions[index] = { ...clone(nextFaction), name: nextFaction.name.trim() };
  return next;
}

/**
 * @param {KingdomDocument} doc
 * @param {string} factionId
 * @returns {KingdomDocument}
 */
export function deleteFaction(doc, factionId) {
  if (factionId === FALLBACK_FACTION) throw new Error('「中立」是刪除時的預設歸屬，不能刪除');
  const next = clone(doc);
  next.nodes = next.nodes.map((node) =>
    node.faction === factionId ? { ...node, faction: FALLBACK_FACTION } : node,
  );
  next.factions = next.factions.filter((item) => item.id !== factionId);
  return next;
}

/* ------------------------------- Races ---------------------------------- */

/**
 * @param {KingdomDocument} doc
 * @param {Race} race
 * @returns {KingdomDocument}
 */
export function addRace(doc, race) {
  assertRace(race);
  if (doc.races.some((item) => item.id === race.id)) throw new Error(`種族識別碼已存在：${race.id}`);
  if (doc.races.some((item) => item.name === race.name.trim())) throw new Error(`種族名稱已存在：${race.name}`);
  const next = clone(doc);
  const copy = { ...clone(race), name: race.name.trim() };
  if (copy.gradient === undefined) delete copy.gradient;
  next.races.push(copy);
  return next;
}

/**
 * @param {KingdomDocument} doc
 * @param {string} raceId
 * @param {Race} nextRace
 * @returns {KingdomDocument}
 */
export function replaceRace(doc, raceId, nextRace) {
  const index = doc.races.findIndex((item) => item.id === raceId);
  if (index < 0) throw new Error('找不到要編輯的種族');
  if (nextRace.id !== raceId) throw new Error('種族識別碼建立後不可修改');
  assertRace(nextRace);
  if (doc.races.some((item) => item.id !== raceId && item.name === nextRace.name.trim())) {
    throw new Error(`種族名稱已存在：${nextRace.name}`);
  }
  const next = clone(doc);
  const copy = { ...clone(nextRace), name: nextRace.name.trim() };
  if (copy.gradient === undefined) delete copy.gradient;
  next.races[index] = copy;
  return next;
}

/**
 * @param {KingdomDocument} doc
 * @param {string} raceId
 * @returns {KingdomDocument}
 */
export function deleteRace(doc, raceId) {
  if (raceId === FALLBACK_RACE) throw new Error('「未知」是刪除時的預設歸屬，不能刪除');
  const next = clone(doc);
  next.nodes = next.nodes.map((node) =>
    node.race === raceId ? { ...node, race: FALLBACK_RACE } : node,
  );
  next.races = next.races.filter((item) => item.id !== raceId);
  return next;
}

/* -------------------------------- Years --------------------------------- */

/**
 * @param {KingdomDocument} doc
 * @param {StoryYear} year
 * @returns {KingdomDocument}
 */
export function addYear(doc, year) {
  const next = clone(doc);
  const copy = { id: year.id.trim(), name: year.name.trim() };
  assertYear(copy);
  const list = next.years ?? [];
  if (list.some((item) => item.id === copy.id)) {
    throw new Error(`年份識別碼已存在：${copy.id}`);
  }
  if (list.some((item) => item.name === copy.name)) {
    throw new Error(`年份名稱已存在：${copy.name}`);
  }
  next.years = [...list, copy];
  return next;
}

/**
 * @param {KingdomDocument} doc
 * @param {string} yearId
 * @param {StoryYear} nextYear
 * @returns {KingdomDocument}
 */
export function replaceYear(doc, yearId, nextYear) {
  const list = doc.years ?? [];
  const index = list.findIndex((item) => item.id === yearId);
  if (index < 0) throw new Error('找不到要編輯的年份');
  if (nextYear.id !== yearId) throw new Error('年份識別碼建立後不可修改');
  const copy = { id: yearId, name: nextYear.name.trim() };
  assertYear(copy);
  if (list.some((item) => item.id !== yearId && item.name === copy.name)) {
    throw new Error(`年份名稱已存在：${copy.name}`);
  }
  const next = clone(doc);
  next.years = list.map((item) => (item.id === yearId ? copy : { ...item }));
  return next;
}

/**
 * Removing a year drops character overrides for it, trims it from edges that
 * also apply to other years, and deletes edges that only belonged to it.
 * @param {KingdomDocument} doc
 * @param {string} yearId
 * @returns {KingdomDocument}
 */
export function deleteYear(doc, yearId) {
  const list = doc.years ?? [];
  if (!list.some((item) => item.id === yearId)) {
    throw new Error('找不到要刪除的年份');
  }
  const next = clone(doc);
  next.years = list.filter((item) => item.id !== yearId);
  next.nodes = next.nodes.map((node) => {
    if (!node.years || !(yearId in node.years)) return node;
    const rest = { ...node.years };
    delete rest[yearId];
    const copy = { ...node };
    if (Object.keys(rest).length > 0) copy.years = rest;
    else delete copy.years;
    return copy;
  });
  /** @type {RelationEdge[]} */
  const edges = [];
  for (const edge of next.edges) {
    if (!edge.years || !edge.years.includes(yearId)) {
      edges.push(edge);
      continue;
    }
    const remaining = edge.years.filter((id) => id !== yearId);
    if (remaining.length === 0) continue;
    edges.push({ ...edge, years: remaining });
  }
  next.edges = edges;
  return next;
}

/* ------------------------------- Panels --------------------------------- */

/**
 * @param {KingdomDocument} doc
 * @param {Panel} panel
 * @returns {KingdomDocument}
 */
export function addPanel(doc, panel) {
  assertPanel(panel);
  if (doc.panels.some((item) => item.id === panel.id)) throw new Error(`方框識別碼已存在：${panel.id}`);
  const next = clone(doc);
  next.panels.push(clone(panel));
  return next;
}

/**
 * @param {KingdomDocument} doc
 * @param {Panel} nextPanel
 * @returns {KingdomDocument}
 */
export function replacePanel(doc, nextPanel) {
  const index = doc.panels.findIndex((panel) => panel.id === nextPanel.id);
  if (index < 0) throw new Error('找不到要編輯的方框');
  assertPanel(nextPanel);
  const next = clone(doc);
  next.panels[index] = clone(nextPanel);
  return next;
}

/**
 * @param {KingdomDocument} doc
 * @param {string} panelId
 * @returns {KingdomDocument}
 */
export function deletePanel(doc, panelId) {
  const next = clone(doc);
  next.panels = next.panels.filter((panel) => panel.id !== panelId);
  return next;
}
