/**
 * Shared JSDoc type definitions for the document model and UI state.
 * Checked by `npm run typecheck` (tsc --noEmit) and erased at runtime.
 */

/**
 * @typedef {Object} Colors
 * @property {string} fill
 * @property {string} stroke
 * @property {string} text
 */

/**
 * @typedef {Object} Anchor
 * @property {number} x
 * @property {number} y
 */

/**
 * @typedef {"family" | "hierarchy" | "bond" | "deal" | "conflict" | "identity"} RelationType
 */

/**
 * A global timeline year; array order in the document is chronological.
 * @typedef {Object} StoryYear
 * @property {string} id
 * @property {string} name
 */

/**
 * Per-year overrides for one character. Omitted fields fall back to the node's
 * base values.
 * @typedef {Object} CharacterYearData
 * @property {string} [age]
 * @property {string} [role]
 * @property {string} [note]
 * @property {string} [faction]
 * @property {string} [image]
 * @property {string} [fullBodyImage] Full-body sheet (also used as the three-view)
 * @property {boolean} [hidden] Character is absent in this year
 */

/**
 * @typedef {Object} CharacterNode
 * @property {string} id
 * @property {string} name
 * @property {string} role
 * @property {string} faction
 * @property {string} race
 * @property {number} x
 * @property {number} y
 * @property {string} background
 * @property {string} note
 * @property {string} [image]
 * @property {string} [fullBodyImage] Full-body sheet (also used as the three-view)
 * @property {number} [mapX] World map X in native map pixels (0–MAP_W)
 * @property {number} [mapY] World map Y in native map pixels (0–MAP_H)
 * @property {Record<string, CharacterYearData>} [years] Keyed by year id
 */

/**
 * @typedef {Object} RelationEdge
 * @property {string} id
 * @property {string} from
 * @property {string} to
 * @property {string} label
 * @property {RelationType} type
 * @property {number} [curve]
 * @property {boolean} [both]
 * @property {Anchor} [anchorFrom]
 * @property {Anchor} [anchorTo]
 * @property {string[]} [years] Year ids where the edge appears; empty/omitted = all years
 */

/**
 * @typedef {Object} Panel
 * @property {string} id
 * @property {string} title
 * @property {string} subtitle
 * @property {number} x
 * @property {number} y
 * @property {number} width
 * @property {number} height
 * @property {Colors} colors
 */

/**
 * @typedef {Object} Faction
 * @property {string} id
 * @property {string} name
 * @property {Colors} colors
 */

/**
 * @typedef {Object} Race
 * @property {string} id
 * @property {string} name
 * @property {Colors} colors
 * @property {string[]} [gradient]
 */

/**
 * @typedef {Record<RelationType, string>} RelationColors
 */

/**
 * @typedef {Object} KingdomDocument
 * @property {number} schemaVersion
 * @property {CharacterNode[]} nodes
 * @property {RelationEdge[]} edges
 * @property {Panel[]} panels
 * @property {Faction[]} factions
 * @property {Race[]} races
 * @property {RelationColors} relationColors
 * @property {StoryYear[]} [years] Global timeline years in chronological order (at least one required)
 */

/**
 * @typedef {"members" | "factions" | "races" | "panels" | "years"} ManagerKind
 */

/**
 * @typedef {"graph" | "map"} ViewKind
 */

/**
 * @typedef {Object} GraphState
 * @property {KingdomDocument | null} doc
 * @property {string | null} selectedId
 * @property {string} activeFilter
 * @property {string} search
 * @property {boolean} editMode
 * @property {boolean} dark
 */

/**
 * @typedef {Object} MapState
 * @property {KingdomDocument | null} doc
 * @property {string | null} selectedId
 * @property {boolean} editMode
 * @property {boolean} dark
 */

/**
 * @typedef {Object} Point
 * @property {number} x
 * @property {number} y
 */

export {};
