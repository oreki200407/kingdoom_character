/** Shared constants: schema version, relation types, layout, and default palettes. */

/* ---------------------------- Schema & relations -------------------------- */

export const SCHEMA_VERSION = 1;

export const RELATION_TYPES = ['family', 'hierarchy', 'bond', 'deal', 'conflict', 'identity'];

export const RELATION_TYPE_LABELS = {
  family: '家庭',
  hierarchy: '組織／上下級',
  bond: '朋友／保護',
  deal: '合作／交易',
  conflict: '敵對／衝突',
  identity: '同族／身分',
};

/* ---------------------------- Canvas & node size -------------------------- */

export const NODE_W = 224;
export const NODE_H = 88;
export const CANVAS_W = 2700;
export const CANVAS_H = 1800;

/* ----------------------------- Fallback values ---------------------------- */

export const FALLBACK_FACTION = 'neutral';
export const FALLBACK_RACE = 'unknown';

/* ------------------------------ Default colors ---------------------------- */

export const DEFAULT_PANEL_COLORS = { fill: '#eef5fc', stroke: '#9fc2e3', text: '#365b7d' };
export const DEFAULT_FACTION_COLORS = { fill: '#eef2f7', stroke: '#6f8aa3', text: '#2e4052' };
export const DEFAULT_RACE_COLORS = { fill: '#e7f3ec', stroke: '#4f9b76', text: '#214b37' };
export const RAINBOW_STOPS = ['#ef7777', '#e8b64f', '#8cc66b', '#55b9c7', '#8a83d5', '#d17bbd'];
