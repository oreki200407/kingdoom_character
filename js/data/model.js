/**
 * Document model: schema validation and immutable add/replace/delete helpers.
 * Every mutator clones the document and returns the next version; callers
 * never mutate the current document in place.
 */
import {
  CANVAS_H,
  CANVAS_W,
  ERA_NAME,
  FACTION_BOX_H,
  FACTION_BOX_W,
  MAP_H,
  MAP_W,
  NODE_H,
  NODE_W,
  RELATION_TYPES,
  SCHEMA_VERSION,
  STAT_KEYS,
  STAT_LABELS,
  STAT_MAX,
} from '../core/constants.js';

/** @typedef {import('../core/types.js').CharacterImageSet} CharacterImageSet */
/** @typedef {import('../core/types.js').CharacterNode} CharacterNode */
/** @typedef {import('../core/types.js').CharacterStatus} CharacterStatus */
/** @typedef {import('../core/types.js').Colors} Colors */
/** @typedef {import('../core/types.js').CharacterYearChange} CharacterYearChange */
/** @typedef {import('../core/types.js').DocumentPartKey} DocumentPartKey */
/** @typedef {import('../core/types.js').DocumentParts} DocumentParts */
/** @typedef {import('../core/types.js').EdgeChange} EdgeChange */
/** @typedef {import('../core/types.js').Faction} Faction */
/** @typedef {import('../core/types.js').FactionBox} FactionBox */
/** @typedef {import('../core/types.js').KingdomDocument} KingdomDocument */
/** @typedef {import('../core/types.js').ProfileResolution} ProfileResolution */
/** @typedef {import('../core/types.js').Race} Race */
/** @typedef {import('../core/types.js').RelationEdge} RelationEdge */
/** @typedef {import('../core/types.js').StoryYear} StoryYear */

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
 * @param {unknown} value
 * @param {number} [min]
 * @param {number} [max]
 * @returns {boolean}
 */
function integer(value, min = -100000, max = 100000) {
  return typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max;
}

/**
 * Full display label, e.g. "聖曆1827年".
 * @param {{ year: number }} year
 * @returns {string}
 */
export function yearLabelFull(year) {
  return `${ERA_NAME}${year.year}年`;
}

/**
 * Compact display label for selectors and checklists, e.g. "1827".
 * @param {{ year: number }} year
 * @returns {string}
 */
export function yearLabelShort(year) {
  return String(year.year);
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

const NODE_CHANGE_STRING_FIELDS = ['age', 'role', 'note'];
const NODE_IMAGE_STRING_FIELDS = ['image', 'fullBodyImage'];

/**
 * @param {StoryYear} year
 */
function assertYear(year) {
  assertId(year.id, '年份識別碼');
  if (!integer(year.year)) throw new Error('年份必須是整數');
}

/**
 * @param {unknown} globalYearId
 * @param {{ year: number }} entry
 * @param {KingdomDocument} doc
 * @returns {string | null}
 */
function linkedYearProblem(globalYearId, entry, doc) {
  if (globalYearId === undefined) return null;
  if (typeof globalYearId !== 'string') return '連結的圖表年份格式錯誤';
  const global = (doc.years ?? []).find((year) => year.id === globalYearId);
  if (!global) return `指向不存在的圖表年份：${globalYearId}`;
  if (global.year !== entry.year) {
    return `連結的圖表年份 ${globalYearId} 與年份不一致`;
  }
  return null;
}

/**
 * @param {CharacterNode} node
 * @param {string} owner
 * @returns {string | null}
 */
function nodeLifecycleProblem(node, owner) {
  if (node.birthYear !== undefined && !integer(node.birthYear)) {
    return `人物「${owner}」的出生年必須是整數`;
  }
  if (node.deathYear !== undefined && !integer(node.deathYear)) {
    return `人物「${owner}」的卒年必須是整數`;
  }
  if (
    node.birthYear !== undefined &&
    node.deathYear !== undefined &&
    node.deathYear < node.birthYear
  ) {
    return `人物「${owner}」的卒年不可早於出生年`;
  }
  return null;
}

/**
 * @param {unknown} changes
 * @param {KingdomDocument} doc
 * @param {string} owner
 * @param {Set<string>} factionIds
 * @returns {string | null}
 */
function characterChangesProblem(changes, doc, owner, factionIds) {
  if (!Array.isArray(changes)) {
    return `人物「${owner}」的年份變動設定必須是陣列`;
  }
  if (changes.length === 0) {
    return `人物「${owner}」至少需要一筆年份變動`;
  }
  const ids = new Set();
  /** @type {number | null} */
  let previousYear = null;
  for (const entry of changes) {
    if (isRecord(entry) && entry.era !== undefined) {
      return `人物「${owner}」的年份變動使用舊版年號欄位，請移除 era`;
    }
    if (
      !isRecord(entry) ||
      typeof entry.id !== 'string' ||
      !ID_PATTERN.test(entry.id) ||
      entry.id.length > 64 ||
      !integer(entry.year)
    ) {
      return `人物「${owner}」的年份變動格式錯誤：需要有效的 id 與年份數字`;
    }
    const label = yearLabelFull({ year: entry.year });
    if (ids.has(entry.id)) {
      return `人物「${owner}」的年份變動識別碼重複：${entry.id}`;
    }
    if (previousYear !== null) {
      if (entry.year === previousYear) {
        return `人物「${owner}」的年份變動重複或數字重複：${label}`;
      }
      if (entry.year < previousYear) {
        return `人物「${owner}」的年份變動必須依時間先後排列：${label}`;
      }
    }
    for (const field of NODE_CHANGE_STRING_FIELDS) {
      if (entry[field] !== undefined && typeof entry[field] !== 'string') {
        return `人物「${owner}」的年份變動欄位 ${field} 必須是文字`;
      }
    }
    if (entry.hidden !== undefined && typeof entry.hidden !== 'boolean') {
      return `人物「${owner}」的年份變動 hidden 必須是布林值`;
    }
    if (typeof entry.faction !== 'string' || entry.faction === '') {
      return `人物「${owner}」的年份變動必須選擇陣營`;
    }
    if (!factionIds.has(entry.faction)) {
      return `人物「${owner}」的年份變動指向不存在的陣營：${entry.faction}`;
    }
    const linked = linkedYearProblem(
      entry.globalYearId,
      { year: entry.year },
      doc,
    );
    if (linked) return `人物「${owner}」的年份變動${linked}`;
    ids.add(entry.id);
    previousYear = entry.year;
  }
  return null;
}

/**
 * @param {unknown} stats
 * @param {string} owner
 * @returns {string | null}
 */
function characterStatsProblem(stats, owner) {
  if (!isRecord(stats)) {
    return `人物「${owner}」的能力數值格式錯誤：需要五項分數`;
  }
  for (const key of STAT_KEYS) {
    if (!finite(stats[key], 0, STAT_MAX)) {
      return `人物「${owner}」的能力「${STAT_LABELS[key]}」需為 0–${STAT_MAX} 的數字`;
    }
  }
  return null;
}

/**
 * @param {unknown} habits
 * @param {string} owner
 * @returns {string | null}
 */
function characterHabitsProblem(habits, owner) {
  if (!Array.isArray(habits)) {
    return `人物「${owner}」的習慣設定必須是陣列`;
  }
  for (const item of habits) {
    if (typeof item !== 'string' || !text(item)) {
      return `人物「${owner}」的習慣項目必須是非空文字`;
    }
  }
  return null;
}

/**
 * @param {unknown} images
 * @param {KingdomDocument} doc
 * @param {string} owner
 * @returns {string | null}
 */
function characterImagesProblem(images, doc, owner) {
  if (!Array.isArray(images)) {
    return `人物「${owner}」的圖片設定必須是陣列`;
  }
  const ids = new Set();
  /** @type {number | null} */
  let previousYear = null;
  for (const entry of images) {
    if (isRecord(entry) && entry.era !== undefined) {
      return `人物「${owner}」的圖片資料使用舊版年號欄位，請移除 era`;
    }
    if (
      !isRecord(entry) ||
      typeof entry.id !== 'string' ||
      !ID_PATTERN.test(entry.id) ||
      entry.id.length > 64 ||
      !integer(entry.year)
    ) {
      return `人物「${owner}」的圖片資料格式錯誤：需要有效的 id 與年份數字`;
    }
    const label = yearLabelFull({ year: entry.year });
    if (ids.has(entry.id)) {
      return `人物「${owner}」的圖片識別碼重複：${entry.id}`;
    }
    if (previousYear !== null) {
      if (entry.year === previousYear) {
        return `人物「${owner}」的圖片年份重複或數字重複：${label}`;
      }
      if (entry.year < previousYear) {
        return `人物「${owner}」的圖片必須依時間先後排列：${label}`;
      }
    }
    for (const field of NODE_IMAGE_STRING_FIELDS) {
      if (entry[field] !== undefined && typeof entry[field] !== 'string') {
        return `人物「${owner}」的圖片欄位 ${field} 必須是文字`;
      }
    }
    const linked = linkedYearProblem(
      entry.globalYearId,
      { year: entry.year },
      doc,
    );
    if (linked) return `人物「${owner}」的圖片${linked}`;
    ids.add(entry.id);
    previousYear = entry.year;
  }
  return null;
}

/**
 * @param {KingdomDocument} doc
 * @param {RelationEdge} edge
 * @param {string} owner
 * @returns {string | null}
 */
function edgeYearProblem(edge, doc, owner) {
  const years = doc.years ?? [];
  const yearIndex = new Map(years.map((year, index) => [year.id, index]));
  if (edge.fromYear !== undefined) {
    if (typeof edge.fromYear !== 'string' || !yearIndex.has(edge.fromYear)) {
      return `連線「${owner}」的起始年份不存在：${String(edge.fromYear)}`;
    }
  }
  if (edge.toYear !== undefined) {
    if (typeof edge.toYear !== 'string' || !yearIndex.has(edge.toYear)) {
      return `連線「${owner}」的結束年份不存在：${String(edge.toYear)}`;
    }
  }
  if (edge.fromYear !== undefined && edge.toYear !== undefined) {
    const fromIndex = yearIndex.get(edge.fromYear);
    const toIndex = yearIndex.get(edge.toYear);
    if (
      fromIndex !== undefined &&
      toIndex !== undefined &&
      fromIndex > toIndex
    ) {
      return `連線「${owner}」的結束年份不可早於起始年份`;
    }
  }
  if (edge.timeline === undefined) return null;
  if (!Array.isArray(edge.timeline)) {
    return `連線「${owner}」的年份變化設定必須是陣列`;
  }
  const seen = new Set();
  /** @type {number | null} */
  let previousIndex = null;
  for (const change of edge.timeline) {
    if (!isRecord(change) || typeof change.from !== 'string') {
      return `連線「${owner}」的年份變化設定格式錯誤`;
    }
    const yearId = change.from;
    const index = yearIndex.get(yearId);
    if (index === undefined) {
      return `連線「${owner}」的年份變化指向不存在的年份：${yearId}`;
    }
    if (seen.has(yearId)) {
      return `連線「${owner}」的年份變化重複：${yearId}`;
    }
    if (previousIndex !== null && index <= previousIndex) {
      return `連線「${owner}」的年份變化必須依時間先後排列`;
    }
    if (
      change.label !== undefined &&
      (typeof change.label !== 'string' || !text(change.label))
    ) {
      return `連線「${owner}」的年份變化描述必須是非空文字`;
    }
    if (change.type !== undefined && !RELATION_TYPES.includes(change.type)) {
      return `連線「${owner}」的年份變化類型無效`;
    }
    seen.add(yearId);
    previousIndex = index;
  }
  return null;
}

/**
 * @param {KingdomDocument} doc
 * @param {CharacterNode} node
 */
function assertNode(doc, node) {
  assertId(node.id, '人物識別碼');
  assertName(node.name, '人物姓名');
  if (!finite(node.x) || !finite(node.y)) throw new Error('人物座標必須是有效數字');
  if (!doc.races.some((item) => item.id === node.race)) {
    throw new Error('所選種族不存在，請重新選擇');
  }
  if (!mapPositionValid(node)) {
    throw new Error(`地圖座標無效：X 需介於 0–${MAP_W}、Y 需介於 0–${MAP_H}，且需同時填寫`);
  }
  const lifecycle = nodeLifecycleProblem(node, node.name);
  if (lifecycle) throw new Error(lifecycle);
  const factionIds = new Set(doc.factions.map((item) => item.id));
  const changes = characterChangesProblem(
    node.changes,
    doc,
    node.name,
    factionIds,
  );
  if (changes) throw new Error(changes);
  if (node.images !== undefined) {
    const images = characterImagesProblem(node.images, doc, node.name);
    if (images) throw new Error(images);
  }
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
  const years = edgeYearProblem(edge, doc, edge.label);
  if (years) throw new Error(years);
}

/**
 * @param {unknown} box
 * @param {string} owner Faction name used in error messages
 * @returns {string | null}
 */
function factionBoxProblem(box, owner) {
  if (!isRecord(box)) return `陣營「${owner}」的圖表方框格式錯誤`;
  if (!finite(box.x) || !finite(box.y)) {
    return `陣營「${owner}」的圖表方框位置無效`;
  }
  if (!finite(box.width, 80, 20000) || !finite(box.height, 60, 20000)) {
    return `陣營「${owner}」的圖表方框尺寸無效（寬至少 80、高至少 60）`;
  }
  if (box.hidden !== undefined && typeof box.hidden !== 'boolean') {
    return `陣營「${owner}」的圖表方框隱藏設定無效`;
  }
  if (!colorsValid(box.colors)) {
    return `陣營「${owner}」的圖表方框顏色格式錯誤`;
  }
  return null;
}

/**
 * @param {unknown} colors
 */
function assertFactionColors(colors) {
  if (!colorsValid(colors)) throw new Error('陣營顏色格式錯誤');
}

/**
 * @param {Faction} faction
 */
function assertFactionBox(faction) {
  if (faction.box === undefined) return;
  const problem = factionBoxProblem(faction.box, faction.name);
  if (problem) throw new Error(problem);
}

/**
 * @param {Race} race
 */
function assertRace(race) {
  assertId(race.id, '種族識別碼');
  assertName(race.name, '種族名稱');
  assertFactionColors(race.colors);
}

/* --------------------------- Published data files ------------------------- */

/**
 * Files under `data/` that are combined into the document at startup.
 * `array: false` marks the file-level metadata part (`document.json`).
 * @type {readonly { key: DocumentPartKey, file: string, array: boolean }[]}
 */
export const DOCUMENT_DATA_FILES = [
  { key: 'document', file: 'document.json', array: false },
  { key: 'fallbacks', file: 'fallbacks.json', array: false },
  { key: 'years', file: 'years.json', array: true },
  { key: 'factions', file: 'factions.json', array: true },
  { key: 'races', file: 'races.json', array: true },
  { key: 'nodes', file: 'nodes.json', array: true },
  { key: 'edges', file: 'edges.json', array: true },
];

/**
 * Combines the parsed contents of the `data/` files into one document.
 * @param {DocumentParts} parts
 * @returns {KingdomDocument}
 */
export function combineDocument(parts) {
  const meta = isRecord(parts.document) ? parts.document : {};
  return /** @type {KingdomDocument} */ ({
    schemaVersion: meta.schemaVersion,
    nodes: parts.nodes,
    edges: parts.edges,
    factions: parts.factions,
    races: parts.races,
    relationColors: meta.relationColors,
    fallbacks: parts.fallbacks,
    years: parts.years,
  });
}

/**
 * Splits a document into the contents of each `data/` file, keyed by part.
 * @param {KingdomDocument} doc
 * @returns {Record<DocumentPartKey, unknown>}
 */
export function splitDocument(doc) {
  return {
    document: {
      schemaVersion: doc.schemaVersion,
      relationColors: doc.relationColors,
    },
    fallbacks: doc.fallbacks,
    years: doc.years ?? [],
    factions: doc.factions,
    races: doc.races,
    nodes: doc.nodes,
    edges: doc.edges,
  };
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
  if (!Array.isArray(doc.nodes) || !Array.isArray(doc.edges)) {
    return '文件缺少 nodes 或 edges 陣列';
  }
  if (doc.panels !== undefined) {
    return '文件使用舊版 panels 設定，請改用陣營的 box';
  }
  if (!Array.isArray(doc.factions) || !Array.isArray(doc.races)) {
    return '文件缺少 factions 或 races 陣列';
  }
  if (!isRecord(doc.relationColors)) return '文件缺少 relationColors 設定';
  if (!isRecord(doc.fallbacks)) return '文件缺少 fallbacks 設定';
  if (
    !ID_PATTERN.test(doc.fallbacks.faction ?? '') ||
    !ID_PATTERN.test(doc.fallbacks.race ?? '')
  ) {
    return 'fallbacks 設定格式錯誤：需要有效的陣營與種族識別碼';
  }

  const years = doc.years === undefined ? [] : doc.years;
  if (!Array.isArray(years)) return '文件的 years 必須是陣列';
  if (years.length === 0) return '文件至少需要指定一個顯示年份';
  const yearIds = new Set();
  const yearLabels = new Set();
  /** @type {number | null} */
  let previousYearNumber = null;
  for (const year of years) {
    if (isRecord(year) && year.era !== undefined) {
      return '年份資料使用舊版年號欄位，請移除 era';
    }
    if (
      !isRecord(year) ||
      !ID_PATTERN.test(year.id ?? '') ||
      !integer(year.year)
    ) {
      return '年份資料格式錯誤：需要有效的 id 與年份數字';
    }
    if (yearIds.has(year.id)) return `年份識別碼重複：${year.id}`;
    const label = yearLabelFull(/** @type {StoryYear} */ (year));
    if (yearLabels.has(label)) return `年份重複：${label}`;
    if (previousYearNumber !== null && year.year < previousYearNumber) {
      return `年份必須依時間先後排列：${label}`;
    }
    yearIds.add(year.id);
    yearLabels.add(label);
    previousYearNumber = year.year;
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
    if (faction.box !== undefined) {
      const boxProblem = factionBoxProblem(faction.box, faction.name);
      if (boxProblem) return boxProblem;
    }
    factionIds.add(faction.id);
    factionNames.add(faction.name);
  }
  if (!factionIds.has(doc.fallbacks.faction)) {
    return `文件必須保留 fallback 陣營：${doc.fallbacks.faction}`;
  }

  const raceIds = new Set();
  const raceNames = new Set();
  for (const race of doc.races) {
    if (!isRecord(race) || !ID_PATTERN.test(race.id ?? '') || !text(race.name)) {
      return '種族資料格式錯誤：需要有效的 id 與 name';
    }
    if (raceIds.has(race.id)) return `種族識別碼重複：${race.id}`;
    if (raceNames.has(race.name)) return `種族名稱重複：${race.name}`;
    if (!colorsValid(race.colors)) return `種族「${race.name}」的顏色格式錯誤`;
    raceIds.add(race.id);
    raceNames.add(race.name);
  }
  if (!raceIds.has(doc.fallbacks.race)) {
    return `文件必須保留 fallback 種族：${doc.fallbacks.race}`;
  }

  const nodeIds = new Set();
  for (const node of doc.nodes) {
    if (!isRecord(node) || !ID_PATTERN.test(node.id ?? '') || !text(node.name)) {
      return '人物資料格式錯誤：需要有效的 id 與 name';
    }
    if (nodeIds.has(node.id)) return `人物識別碼重複：${node.id}`;
    if (!raceIds.has(node.race)) return `人物「${node.name}」指向不存在的種族 ${node.race}`;
    if (!finite(node.x) || !finite(node.y)) return `人物「${node.name}」的座標無效`;
    if (
      node.role !== undefined ||
      node.faction !== undefined ||
      node.note !== undefined ||
      node.image !== undefined ||
      node.fullBodyImage !== undefined ||
      node.timeline !== undefined ||
      node.personalYears !== undefined ||
      node.years !== undefined
    ) {
      return `人物「${node.name}」使用舊版資料欄位，請改用 changes 與 images`;
    }
    const lifecycle = nodeLifecycleProblem(
      /** @type {CharacterNode} */ (node),
      node.name,
    );
    if (lifecycle) return lifecycle;
    const changes = characterChangesProblem(
      node.changes,
      /** @type {KingdomDocument} */ (doc),
      node.name,
      factionIds,
    );
    if (changes) return changes;
    if (node.images !== undefined) {
      const images = characterImagesProblem(
        node.images,
        /** @type {KingdomDocument} */ (doc),
        node.name,
      );
      if (images) return images;
    }
    if (node.stats !== undefined) {
      const stats = characterStatsProblem(node.stats, node.name);
      if (stats) return stats;
    }
    if (node.habits !== undefined) {
      const habits = characterHabitsProblem(node.habits, node.name);
      if (habits) return habits;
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
      return `連線「${edge.label ?? edge.id}」使用舊版年份設定，請改用 fromYear／toYear 與 timeline`;
    }
    const yearsProblem = edgeYearProblem(
      /** @type {RelationEdge} */ (edge),
      /** @type {KingdomDocument} */ (doc),
      edge.label ?? edge.id,
    );
    if (yearsProblem) return yearsProblem;
    edgeIds.add(edge.id);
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

/**
 * The faction entry configured as the delete/missing fallback.
 * @param {KingdomDocument} doc
 * @returns {Faction | undefined}
 */
export function fallbackFactionOf(doc) {
  const id = doc.fallbacks?.faction;
  return doc.factions.find((faction) => faction.id === id);
}

/**
 * The race entry configured as the delete/missing fallback.
 * @param {KingdomDocument} doc
 * @returns {Race | undefined}
 */
export function fallbackRaceOf(doc) {
  const id = doc.fallbacks?.race;
  return doc.races.find((race) => race.id === id);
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
 * @param {KingdomDocument} doc
 * @param {string | null | undefined} yearId
 * @returns {number}
 */
function yearIndexOf(doc, yearId) {
  if (!yearId) return -1;
  return (doc.years ?? []).findIndex((year) => year.id === yearId);
}

/**
 * Edge change points in effect for the given year, in chronological order.
 * @template {{ from: string }} T
 * @param {KingdomDocument} doc
 * @param {T[] | undefined} timeline
 * @param {string | null | undefined} yearId
 * @returns {T[]}
 */
function applicableChanges(doc, timeline, yearId) {
  const activeIndex = yearIndexOf(doc, yearId);
  if (activeIndex < 0 || !timeline) return [];
  return timeline.filter((change) => {
    const index = yearIndexOf(doc, change.from);
    return index >= 0 && index <= activeIndex;
  });
}

/* ----------------------- Character year data helpers --------------------- */

/**
 * Stable key for a story year (used by card-only year selection).
 * @param {{ year: number }} year
 * @returns {string}
 */
export function yearKeyOf(year) {
  return String(year.year);
}

/**
 * @param {string | null | undefined} key
 * @returns {{ year: number } | null}
 */
function parseYearKey(key) {
  if (!key || !/^-?\d+$/.test(key)) return null;
  const year = Number(key);
  return Number.isInteger(year) ? { year } : null;
}

/**
 * Whether a story year matches one of the document's global years.
 * @param {KingdomDocument} doc
 * @param {{ year: number }} year
 * @returns {boolean}
 */
export function isGlobalYear(doc, year) {
  return (doc.years ?? []).some((item) => item.year === year.year);
}

/**
 * Global year matching the given story year, if any.
 * @param {KingdomDocument} doc
 * @param {{ year: number }} year
 * @returns {StoryYear | undefined}
 */
export function globalYearOf(doc, year) {
  return (doc.years ?? []).find((item) => item.year === year.year);
}

/**
 * Custom (non-global) change years of a character, sorted chronologically and
 * deduplicated. These are the years selectable on the graph profile card.
 * @param {KingdomDocument} doc
 * @param {CharacterNode} node
 * @returns {{ year: number }[]}
 */
export function customYearsOf(doc, node) {
  /** @type {Map<string, { year: number }>} */
  const years = new Map();
  for (const entry of node.changes ?? []) {
    const year = { year: entry.year };
    if (isGlobalYear(doc, year)) continue;
    const key = yearKeyOf(year);
    if (!years.has(key)) years.set(key, year);
  }
  return [...years.values()].sort((a, b) => a.year - b.year);
}

/**
 * Every story year this character has data for: the union of change and image
 * entry years, sorted chronologically. Used by the character tab's personal
 * year switcher instead of the document's global year list.
 * @param {CharacterNode} node
 * @returns {{ year: number }[]}
 */
export function personalYearsOf(node) {
  /** @type {Map<string, { year: number }>} */
  const years = new Map();
  const entries = [...(node.changes ?? []), ...(node.images ?? [])];
  for (const entry of entries) {
    if (!integer(entry.year)) continue;
    const year = { year: entry.year };
    const key = yearKeyOf(year);
    if (!years.has(key)) years.set(key, year);
  }
  return [...years.values()].sort((a, b) => a.year - b.year);
}

/**
 * Change entry nearest to the reference year (tie keeps the earlier entry).
 * This entry supplies the character's default data.
 * @param {CharacterYearChange[]} changes Sorted by year.
 * @param {number} referenceYear
 * @returns {CharacterYearChange | undefined}
 */
function defaultChangeEntry(changes, referenceYear) {
  /** @type {CharacterYearChange | undefined} */
  let best;
  let bestDistance = Infinity;
  for (const entry of changes) {
    const distance = Math.abs(entry.year - referenceYear);
    if (
      distance < bestDistance ||
      (distance === bestDistance && best && entry.year < best.year)
    ) {
      best = entry;
      bestDistance = distance;
    }
  }
  return best;
}

/**
 * Image value for a field: the image set nearest to the target year, with
 * equal distance choosing the newer set. Empty values are skipped per field.
 * @param {CharacterNode} node
 * @param {'image' | 'fullBodyImage'} field
 * @param {number} targetYear
 * @returns {string}
 */
function resolveImageAtYear(node, field, targetYear) {
  /** @type {CharacterImageSet | undefined} */
  let best;
  let bestDistance = Infinity;
  for (const set of node.images ?? []) {
    const value = set[field];
    if (!value) continue;
    const distance = Math.abs(set.year - targetYear);
    if (
      distance < bestDistance ||
      (distance === bestDistance && best && set.year > best.year)
    ) {
      best = set;
      bestDistance = distance;
    }
  }
  return best?.[field] ?? '';
}

/**
 * Resolves a character at `target` relative to the active `reference` global
 * year. The change entry nearest the reference year supplies the default
 * data; every entry at or before the target year overrides the fields it
 * defines. Images pick the nearest image set to the target year (tie picks
 * the newer set). Race, name, coordinates, and map position never change.
 * @param {CharacterNode} node
 * @param {{ year: number }} target
 * @param {{ year: number }} reference
 * @returns {{ node: CharacterNode, status: CharacterStatus, age: string }}
 */
export function resolveNodeAtYear(node, target, reference) {
  const changes = [...(node.changes ?? [])].sort((a, b) => a.year - b.year);
  const fallback = defaultChangeEntry(changes, reference.year);
  let role = fallback?.role ?? '';
  let note = fallback?.note ?? '';
  let faction = fallback?.faction ?? '';
  let ageOverride = fallback?.age?.trim() ?? '';
  /** @type {boolean | undefined} */
  let hidden = fallback?.hidden;
  for (const entry of changes) {
    if (entry.year > target.year) break;
    if (entry.role !== undefined) role = entry.role;
    if (entry.note !== undefined) note = entry.note;
    if (entry.faction !== undefined && entry.faction !== '') {
      faction = entry.faction;
    }
    if (entry.age !== undefined && entry.age.trim() !== '') {
      ageOverride = entry.age.trim();
    }
    if (entry.hidden !== undefined) hidden = entry.hidden;
  }
  const resolved = /** @type {CharacterNode} */ ({
    ...node,
    role,
    faction,
    note,
    image: resolveImageAtYear(node, 'image', target.year),
    fullBodyImage: resolveImageAtYear(node, 'fullBodyImage', target.year),
  });
  /** @type {CharacterStatus} */
  let status = 'present';
  if (node.birthYear !== undefined && target.year < node.birthYear) {
    status = 'unborn';
  } else if (node.deathYear !== undefined && target.year >= node.deathYear) {
    status = 'dead';
  } else if (hidden === true) {
    status = 'hidden';
  }
  let age = '';
  if (ageOverride) {
    age = ageOverride;
  } else if (node.birthYear !== undefined && target.year >= node.birthYear) {
    age = String(target.year - node.birthYear);
  }
  return { node: resolved, status, age };
}

/**
 * Derived visibility at a global year.
 * @param {KingdomDocument} doc
 * @param {CharacterNode} node
 * @param {string | null | undefined} yearId
 * @param {string | null | undefined} [referenceYearId]
 * @returns {CharacterStatus}
 */
export function characterStatus(doc, node, yearId, referenceYearId = yearId) {
  const year = activeYearOf(doc, yearId);
  if (!year) return 'present';
  const reference = activeYearOf(doc, referenceYearId) ?? year;
  return resolveNodeAtYear(node, year, reference).status;
}

/**
 * Age text for the given global year.
 * @param {KingdomDocument} doc
 * @param {CharacterNode} node
 * @param {string | null | undefined} yearId
 * @param {string | null | undefined} [referenceYearId]
 * @returns {string}
 */
export function ageTextForYear(doc, node, yearId, referenceYearId = yearId) {
  const year = activeYearOf(doc, yearId);
  if (!year) return '';
  const reference = activeYearOf(doc, referenceYearId) ?? year;
  return resolveNodeAtYear(node, year, reference).age;
}

/**
 * Returns the node as it appears in `yearId`, resolved relative to
 * `referenceYearId` (defaults to the same year).
 * @param {KingdomDocument} doc
 * @param {CharacterNode} node
 * @param {string | null | undefined} yearId
 * @param {string | null | undefined} [referenceYearId]
 * @returns {CharacterNode}
 */
export function resolveNodeForYear(
  doc,
  node,
  yearId,
  referenceYearId = yearId,
) {
  const year = activeYearOf(doc, yearId);
  if (!year) return node;
  const reference = activeYearOf(doc, referenceYearId) ?? year;
  return resolveNodeAtYear(node, year, reference).node;
}

/**
 * Resolves the profile card for a character. Without a custom year the active
 * global year drives everything; with one, the card shows that year while the
 * character's default data is still anchored to the view's global year.
 * @param {KingdomDocument} doc
 * @param {CharacterNode} node
 * @param {string | null | undefined} globalYearId
 * @param {string | null | undefined} customYearKey
 * @returns {ProfileResolution}
 */
export function resolveProfileNode(doc, node, globalYearId, customYearKey) {
  const globalYear = activeYearOf(doc, globalYearId);
  const reference = globalYear ?? { year: 0 };
  const requested = parseYearKey(customYearKey);
  const custom =
    requested &&
    customYearsOf(doc, node).some(
      (year) => yearKeyOf(year) === yearKeyOf(requested),
    )
      ? requested
      : null;
  const target = custom ?? globalYear;
  if (!target) {
    return {
      node,
      status: 'present',
      age: '',
      computedFromCustomYear: false,
      customYear: null,
    };
  }
  const resolved = resolveNodeAtYear(node, target, reference);
  return {
    node: resolved.node,
    status: resolved.status,
    age: resolved.age,
    computedFromCustomYear: Boolean(custom),
    customYear: custom,
  };
}

/**
 * Whether the edge exists in `yearId`; omitted bounds are unbounded.
 * @param {KingdomDocument} doc
 * @param {RelationEdge} edge
 * @param {string | null | undefined} yearId
 * @returns {boolean}
 */
export function edgeCoversYear(doc, edge, yearId) {
  const years = doc.years ?? [];
  const activeIndex = yearIndexOf(doc, yearId);
  if (activeIndex < 0) return true;
  const fromIndex =
    edge.fromYear === undefined ? 0 : yearIndexOf(doc, edge.fromYear);
  const toIndex =
    edge.toYear === undefined
      ? years.length - 1
      : yearIndexOf(doc, edge.toYear);
  if (fromIndex < 0 || toIndex < 0) return true;
  return activeIndex >= fromIndex && activeIndex <= toIndex;
}

/**
 * Returns the edge as it appears in `yearId` with its change points applied.
 * @param {KingdomDocument} doc
 * @param {RelationEdge} edge
 * @param {string | null | undefined} yearId
 * @returns {RelationEdge}
 */
export function resolveEdgeForYear(doc, edge, yearId) {
  const changes = applicableChanges(doc, edge.timeline, yearId);
  if (changes.length === 0) return edge;
  const resolved = { ...edge };
  for (const change of changes) {
    if (change.label !== undefined && change.label.trim() !== '') {
      resolved.label = change.label;
    }
    if (change.type !== undefined) resolved.type = change.type;
  }
  return resolved;
}

/**
 * Derived read-only document for the active year view used by the
 * relationship graph and profile card. Unborn and hidden characters are
 * omitted, but deceased characters stay visible so their relationships remain
 * on the graph. When `yearId` does not match a configured year the raw
 * document is returned.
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
    const status = characterStatus(doc, node, activeId);
    if (status !== 'present' && status !== 'dead') continue;
    nodes.push(resolveNodeForYear(doc, node, activeId));
    visibleIds.add(node.id);
  }
  const edges = doc.edges
    .filter(
      (edge) =>
        edgeCoversYear(doc, edge, activeId) &&
        visibleIds.has(edge.from) &&
        visibleIds.has(edge.to),
    )
    .map((edge) => resolveEdgeForYear(doc, edge, activeId));
  return { ...doc, nodes, edges };
}

/**
 * Derived document for the world map: like viewDocument(), but deceased
 * characters are omitted because they are no longer in the world.
 * @param {KingdomDocument} doc
 * @param {string | null | undefined} yearId
 * @returns {KingdomDocument}
 */
export function mapDocument(doc, yearId) {
  const view = viewDocument(doc, yearId);
  if (!activeYearOf(doc, yearId)) return view;
  const activeId = /** @type {string} */ (yearId);
  const nodes = view.nodes.filter(
    (node) => characterStatus(doc, node, activeId) !== 'dead',
  );
  const visibleIds = new Set(nodes.map((node) => node.id));
  const edges = view.edges.filter(
    (edge) => visibleIds.has(edge.from) && visibleIds.has(edge.to),
  );
  return { ...view, nodes, edges };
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

/**
 * Sorts change points by the document's year order; unknown year ids stay at
 * the end so validation can report them.
 * @template {{ from: string }} T
 * @param {KingdomDocument} doc
 * @param {T[]} timeline
 * @returns {T[]}
 */
function sortChangesByYearOrder(doc, timeline) {
  const order = new Map(
    (doc.years ?? []).map((year, index) => [year.id, index]),
  );
  return [...timeline].sort(
    (a, b) =>
      (order.get(a.from) ?? Number.MAX_SAFE_INTEGER) -
      (order.get(b.from) ?? Number.MAX_SAFE_INTEGER),
  );
}

/**
 * @param {CharacterNode} node
 */
function normalizeNodeYearData(node) {
  if (Array.isArray(node.changes)) {
    node.changes = [...node.changes].sort((a, b) => a.year - b.year);
  }
  if (Array.isArray(node.habits)) {
    const habits = node.habits
      .map((item) => (typeof item === 'string' ? item.trim() : item))
      .filter((item) => item !== '');
    if (habits.length) node.habits = habits;
    else delete node.habits;
  }
  if (!Array.isArray(node.images) || node.images.length === 0) {
    delete node.images;
    return;
  }
  node.images = [...node.images].sort((a, b) => a.year - b.year);
}

/**
 * @param {KingdomDocument} doc
 * @param {RelationEdge} edge
 */
function normalizeEdgeTimeline(doc, edge) {
  if (edge.fromYear === '') delete edge.fromYear;
  if (edge.toYear === '') delete edge.toYear;
  if (!Array.isArray(edge.timeline) || edge.timeline.length === 0) {
    delete edge.timeline;
    return;
  }
  edge.timeline = sortChangesByYearOrder(doc, edge.timeline);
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
  normalizeNodeYearData(copy);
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
  const copy = clone(nextNode);
  normalizeNodeYearData(copy);
  assertNode(next, copy);
  next.nodes[index] = copy;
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
  normalizeEdgeTimeline(next, copy);
  assertEdge(next, copy);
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
  normalizeEdgeTimeline(next, copy);
  assertEdge(next, copy);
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
  assertFactionBox(faction);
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
  assertFactionBox(nextFaction);
  if (doc.factions.some((item) => item.id !== factionId && item.name === nextFaction.name.trim())) {
    throw new Error(`陣營名稱已存在：${nextFaction.name}`);
  }
  const hadBox = Boolean(doc.factions[index].box);
  const next = clone(doc);
  const copy = { ...clone(nextFaction), name: nextFaction.name.trim() };
  if (copy.box && !hadBox) {
    // A newly drawn box renders topmost, which follows the faction list order.
    next.factions.splice(index, 1);
    next.factions.push(copy);
  } else {
    next.factions[index] = copy;
  }
  return next;
}

/**
 * Center of every character card's bounding box on the graph, or the canvas
 * center when the chart has no characters.
 * @param {KingdomDocument} doc
 * @returns {{ x: number, y: number }}
 */
export function chartCenterOf(doc) {
  if (doc.nodes.length === 0) {
    return { x: CANVAS_W / 2, y: CANVAS_H / 2 };
  }
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const node of doc.nodes) {
    minX = Math.min(minX, node.x);
    minY = Math.min(minY, node.y);
    maxX = Math.max(maxX, node.x + NODE_W);
    maxY = Math.max(maxY, node.y + NODE_H);
  }
  return { x: (minX + maxX) / 2, y: (minY + maxY) / 2 };
}

/**
 * @param {number} value
 * @returns {number}
 */
function round1(value) {
  return Math.round(value * 10) / 10;
}

/**
 * Builds a new faction box centered on the chart with the default size.
 * @param {KingdomDocument} doc
 * @param {Colors} colors Box colors, seeded from the faction colors
 * @param {number} [width]
 * @param {number} [height]
 * @returns {FactionBox}
 */
export function createFactionBox(doc, colors, width = FACTION_BOX_W, height = FACTION_BOX_H) {
  const center = chartCenterOf(doc);
  return {
    x: round1(center.x - width / 2),
    y: round1(center.y - height / 2),
    width,
    height,
    colors: { ...colors },
  };
}

/**
 * Hides or re-shows a faction's chart box. Re-showing always moves the box to
 * the chart center and draws it topmost (moves the faction to the end).
 * @param {KingdomDocument} doc
 * @param {string} factionId
 * @param {boolean} hidden
 * @returns {KingdomDocument}
 */
export function setFactionBoxHidden(doc, factionId, hidden) {
  const index = doc.factions.findIndex((item) => item.id === factionId);
  if (index < 0) throw new Error('找不到要編輯的陣營');
  if (!doc.factions[index].box) throw new Error('這個陣營沒有圖表方框');
  const next = clone(doc);
  const box = /** @type {FactionBox} */ (next.factions[index].box);
  if (hidden) {
    box.hidden = true;
    return next;
  }
  delete box.hidden;
  const center = chartCenterOf(next);
  box.x = round1(center.x - box.width / 2);
  box.y = round1(center.y - box.height / 2);
  const [moved] = next.factions.splice(index, 1);
  next.factions.push(moved);
  return next;
}

/**
 * @param {KingdomDocument} doc
 * @param {string} factionId
 * @returns {KingdomDocument}
 */
export function deleteFaction(doc, factionId) {
  const fallbackId = doc.fallbacks.faction;
  if (factionId === fallbackId) {
    const fallbackName =
      doc.factions.find((item) => item.id === fallbackId)?.name ?? fallbackId;
    throw new Error(`「${fallbackName}」是刪除時的預設歸屬，不能刪除`);
  }
  const next = clone(doc);
  next.nodes = next.nodes.map((node) => ({
    ...node,
    changes: node.changes.map((entry) =>
      entry.faction === factionId
        ? { ...entry, faction: fallbackId }
        : entry,
    ),
  }));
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
  next.races[index] = copy;
  return next;
}

/**
 * @param {KingdomDocument} doc
 * @param {string} raceId
 * @returns {KingdomDocument}
 */
export function deleteRace(doc, raceId) {
  const fallbackId = doc.fallbacks.race;
  if (raceId === fallbackId) {
    const fallbackName =
      doc.races.find((item) => item.id === fallbackId)?.name ?? fallbackId;
    throw new Error(`「${fallbackName}」是刪除時的預設歸屬，不能刪除`);
  }
  const next = clone(doc);
  next.nodes = next.nodes.map((node) =>
    node.race === raceId ? { ...node, race: fallbackId } : node,
  );
  next.races = next.races.filter((item) => item.id !== raceId);
  return next;
}

/* -------------------------------- Years --------------------------------- */

/**
 * @param {StoryYear} year
 * @returns {StoryYear}
 */
function normalizeYearInput(year) {
  return {
    id: String(year.id ?? '').trim(),
    year: typeof year.year === 'number' ? year.year : Number.NaN,
  };
}

/**
 * @param {KingdomDocument} doc
 * @param {StoryYear} year
 * @returns {KingdomDocument}
 */
export function addYear(doc, year) {
  const next = clone(doc);
  const copy = normalizeYearInput(year);
  assertYear(copy);
  const list = next.years ?? [];
  if (list.some((item) => item.id === copy.id)) {
    throw new Error(`年份識別碼已存在：${copy.id}`);
  }
  if (list.some((item) => item.year === copy.year)) {
    throw new Error(`年份重複：${yearLabelFull(copy)}`);
  }
  next.years = [...list, copy].sort((a, b) => a.year - b.year);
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
  if (!list.some((item) => item.id === yearId)) {
    throw new Error('找不到要編輯的年份');
  }
  if (nextYear.id !== yearId) throw new Error('年份識別碼建立後不可修改');
  const copy = normalizeYearInput(nextYear);
  assertYear(copy);
  const label = yearLabelFull(copy);
  if (list.some((item) => item.id !== yearId && item.year === copy.year)) {
    throw new Error(`年份重複：${label}`);
  }
  const next = clone(doc);
  next.years = list
    .map((item) => (item.id === yearId ? copy : { ...item }))
    .sort((a, b) => a.year - b.year);
  next.nodes = next.nodes.map((node) => {
    /** @param {CharacterYearChange} entry */
    const syncChange = (entry) =>
      entry.globalYearId === yearId ? { ...entry, year: copy.year } : entry;
    /** @param {CharacterImageSet} entry */
    const syncImage = (entry) =>
      entry.globalYearId === yearId ? { ...entry, year: copy.year } : entry;
    /** @type {CharacterNode} */
    const updated = {
      ...node,
      changes: node.changes
        .map(syncChange)
        .sort((a, b) => a.year - b.year),
    };
    if (node.images) {
      updated.images = node.images
        .map(syncImage)
        .sort((a, b) => a.year - b.year);
    }
    return updated;
  });
  next.edges = next.edges.map((edge) =>
    edge.timeline
      ? { ...edge, timeline: sortChangesByYearOrder(next, edge.timeline) }
      : edge,
  );
  const problem = validateDocument(next);
  if (problem) throw new Error(problem);
  return next;
}

/**
 * Removing a year turns character change/image entries linked to it into
 * custom-year entries (data is kept), clears edge period bounds that pointed
 * to it (shrinking them to the nearest surviving year), and deletes edges that
 * belonged only to that year.
 * @param {KingdomDocument} doc
 * @param {string} yearId
 * @returns {KingdomDocument}
 */
export function deleteYear(doc, yearId) {
  const list = doc.years ?? [];
  const index = list.findIndex((item) => item.id === yearId);
  if (index < 0) {
    throw new Error('找不到要刪除的年份');
  }
  if (list.length <= 1) {
    throw new Error('至少需要保留一個顯示年份');
  }
  const previousYear = index > 0 ? list[index - 1] : undefined;
  const nextYear = index < list.length - 1 ? list[index + 1] : undefined;
  const next = clone(doc);
  next.years = list.filter((item) => item.id !== yearId);
  next.nodes = next.nodes.map((node) => {
    /** @param {CharacterYearChange} entry */
    const unlinkChange = (entry) => {
      if (entry.globalYearId !== yearId) return entry;
      const copyEntry = { ...entry };
      delete copyEntry.globalYearId;
      return copyEntry;
    };
    /** @param {CharacterImageSet} entry */
    const unlinkImage = (entry) => {
      if (entry.globalYearId !== yearId) return entry;
      const copyEntry = { ...entry };
      delete copyEntry.globalYearId;
      return copyEntry;
    };
    /** @type {CharacterNode} */
    const copy = {
      ...node,
      changes: node.changes.map(unlinkChange),
    };
    if (node.images) copy.images = node.images.map(unlinkImage);
    return copy;
  });
  /** @type {RelationEdge[]} */
  const edges = [];
  for (const edge of next.edges) {
    const copy = { ...edge };
    if (copy.timeline) {
      const timeline = copy.timeline.filter(
        (change) => change.from !== yearId,
      );
      if (timeline.length > 0) copy.timeline = timeline;
      else delete copy.timeline;
    }
    let onlyThisYear = false;
    if (copy.fromYear === yearId) {
      if (nextYear) copy.fromYear = nextYear.id;
      else onlyThisYear = true;
    }
    if (copy.toYear === yearId) {
      if (previousYear) copy.toYear = previousYear.id;
      else onlyThisYear = true;
    }
    if (onlyThisYear) continue;
    if (copy.fromYear !== undefined && copy.toYear !== undefined) {
      const fromIndex = next.years.findIndex(
        (year) => year.id === copy.fromYear,
      );
      const toIndex = next.years.findIndex(
        (year) => year.id === copy.toYear,
      );
      if (fromIndex > toIndex) continue;
    }
    edges.push(copy);
  }
  next.edges = edges;
  return next;
}

/* ------------------------------ Ordering -------------------------------- */

/**
 * @typedef {"nodes" | "factions" | "races"} OrderableListKey
 */

/**
 * Reorders a user-orderable list to match `orderedIds`. Unknown ids are
 * ignored, and entries missing from `orderedIds` keep their relative order at
 * the end. Returns the same document when the order does not change.
 * @param {KingdomDocument} doc
 * @param {OrderableListKey} listKey
 * @param {string[]} orderedIds
 * @returns {KingdomDocument}
 */
export function reorderList(doc, listKey, orderedIds) {
  const list = doc[listKey];
  const byId = new Map(list.map((item) => [item.id, item]));
  /** @type {(CharacterNode | Faction | Race)[]} */
  const ordered = [];
  const seen = new Set();
  for (const id of orderedIds) {
    const item = byId.get(id);
    if (!item || seen.has(id)) continue;
    ordered.push(item);
    seen.add(id);
  }
  for (const item of list) {
    if (!seen.has(item.id)) ordered.push(item);
  }
  const unchanged =
    ordered.length === list.length &&
    ordered.every((item, index) => item.id === list[index].id);
  if (unchanged) return doc;
  const next = clone(doc);
  if (listKey === "nodes") next.nodes = /** @type {CharacterNode[]} */ (ordered);
  else if (listKey === "factions") next.factions = /** @type {Faction[]} */ (ordered);
  else next.races = /** @type {Race[]} */ (ordered);
  const problem = validateDocument(next);
  if (problem) throw new Error(problem);
  return next;
}

/**
 * Moves one entry up (`-1`) or down (`1`) inside a user-orderable list.
 * Years are chronological and cannot be moved. Returns the same document
 * when the entry is missing or already at the edge.
 * @param {KingdomDocument} doc
 * @param {OrderableListKey} listKey
 * @param {string} id
 * @param {-1 | 1} delta
 * @returns {KingdomDocument}
 */
export function moveListItem(doc, listKey, id, delta) {
  const list = doc[listKey];
  const index = list.findIndex((item) => item.id === id);
  const target = index + delta;
  if (index < 0 || target < 0 || target >= list.length) return doc;
  const ids = list.map((item) => item.id);
  ids.splice(index, 1);
  ids.splice(target, 0, id);
  return reorderList(doc, listKey, ids);
}
