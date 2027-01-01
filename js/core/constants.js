/** Shared constants: schema version, relation types, layout, and default palettes. */

/** @typedef {import('./types.js').Colors} Colors */
/** @typedef {import('./types.js').RelationType} RelationType */

/* ---------------------------- Schema & relations -------------------------- */

export const SCHEMA_VERSION = 1;

/** Fixed era name for every story year; labels read e.g. `聖曆1827年`. */
export const ERA_NAME = '聖曆';

/** @type {RelationType[]} */
export const RELATION_TYPES = ['family', 'hierarchy', 'bond', 'deal', 'conflict', 'identity'];

/** @type {Record<RelationType, string>} */
export const RELATION_TYPE_LABELS = {
  family: '家庭',
  hierarchy: '組織／上下級',
  bond: '朋友／保護',
  deal: '合作／交易',
  conflict: '敵對／衝突',
  identity: '同族／身分',
};

/**
 * Type guard for relation type strings coming from form input or UI buttons.
 * @param {string} value
 * @returns {value is RelationType}
 */
export function isRelationType(value) {
  return RELATION_TYPES.includes(/** @type {RelationType} */ (value));
}

/* ---------------------------- Canvas & node size -------------------------- */

export const NODE_W = 224;
export const NODE_H = 88;
export const CANVAS_W = 2700;
export const CANVAS_H = 1800;

/* ----------------------------- World map ---------------------------------- */

/** Native pixel size of public/world_map.webp; map coordinates use this space. */
export const MAP_W = 802;
export const MAP_H = 802;
export const MAP_IMAGE_URL = './public/world_map.webp';

/* --------------------------- Character image paths ------------------------ */

export const AVATAR_IMAGE_BASE = './public/character/avatar/';
export const FULL_BODY_IMAGE_BASE = './public/character/full_body/';

/* --------------------------- Character ability stats ---------------------- */

/** Fixed five-dimension ability radar, each scored 0–STAT_MAX. */
export const STAT_MAX = 10;

/** @type {readonly (keyof import('./types.js').CharacterStats)[]} */
export const STAT_KEYS = ['intelligence', 'agility', 'stamina', 'strength', 'defense'];

/** @type {Record<keyof import('./types.js').CharacterStats, string>} */
export const STAT_LABELS = {
  intelligence: '智力',
  agility: '敏捷',
  stamina: '體力',
  strength: '力量',
  defense: '防禦',
};

/* ------------------------------ Default colors ---------------------------- */

/** Default size of a newly drawn faction box on the graph. */
export const FACTION_BOX_W = 750;
export const FACTION_BOX_H = 550;

/** @type {Colors} */
export const DEFAULT_FACTION_COLORS = { fill: '#eef2f7', stroke: '#6f8aa3', text: '#2e4052' };
/** @type {Colors} */
export const DEFAULT_RACE_COLORS = { fill: '#e7f3ec', stroke: '#4f9b76', text: '#214b37' };
