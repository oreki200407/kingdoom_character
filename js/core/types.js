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
 * Displayed as `era + year + 年` (e.g. 聖曆1827年) or just the number in
 * compact controls.
 * @typedef {Object} StoryYear
 * @property {string} id
 * @property {string} era Era name, e.g. "聖曆"
 * @property {number} year Calendar year number, e.g. 1827
 */

/**
 * Character state from this year onward, until the next change point.
 * Omitted fields inherit the previous change point or the base node fields.
 * @typedef {Object} CharacterChange
 * @property {string} from Year id where this change takes effect
 * @property {string} [age] Manual age text override (e.g. "約 30")
 * @property {string} [role]
 * @property {string} [note]
 * @property {string} [faction]
 * @property {string} [image]
 * @property {string} [fullBodyImage] Full-body sheet (also used as the three-view)
 * @property {boolean} [hidden] true hides from this year; explicit false restores
 */

/**
 * A character-owned timeline entry for the profile card. Its year is
 * independent from the document's global years; fields apply from that
 * personal year onward until the next entry. When the personal year matches
 * the active global year, fields rewritten by the global timeline win.
 * @typedef {Object} PersonalYearChange
 * @property {string} id Unique within the character
 * @property {string} era Era name, e.g. "聖曆"
 * @property {number} year Calendar year number, e.g. 1820
 * @property {string} [age] Manual age text override (e.g. "約 30")
 * @property {string} [role]
 * @property {string} [note]
 * @property {string} [faction]
 * @property {string} [image]
 * @property {string} [fullBodyImage] Full-body sheet (also used as the three-view)
 */

/**
 * Derived visibility status of a character in a given year.
 * @typedef {"unborn" | "dead" | "hidden" | "present"} CharacterStatus
 */

/**
 * Profile card resolution for a character: the active global year plus an
 * optional selected personal year. `computedFromPersonalYear` is true when a
 * personal year drove the resolution; same-year global rewrites may still win
 * individual fields.
 * @typedef {Object} ProfileResolution
 * @property {CharacterNode} node
 * @property {CharacterStatus} status
 * @property {string} age
 * @property {boolean} computedFromPersonalYear
 * @property {{ era: string, year: number } | null} personalYear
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
 * @property {string} note
 * @property {string} [image]
 * @property {string} [fullBodyImage] Full-body sheet (also used as the three-view)
 * @property {number} [mapX] World map X in native map pixels (0–MAP_W)
 * @property {number} [mapY] World map Y in native map pixels (0–MAP_H)
 * @property {number} [birthYear] Story calendar year of birth
 * @property {number} [deathYear] Story calendar year of death (grayed out on the graph after it, hidden on the map)
 * @property {CharacterChange[]} [timeline] Global-year change points in chronological order
 * @property {PersonalYearChange[]} [personalYears] Card-only personal timeline entries sorted by year
 */

/**
 * Relationship state from this year onward, until the next change point.
 * Omitted fields inherit the previous change point or the base edge fields.
 * @typedef {Object} EdgeChange
 * @property {string} from Year id where this change takes effect
 * @property {string} [label]
 * @property {RelationType} [type]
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
 * @property {string} [fromYear] First year id the edge exists in (inclusive)
 * @property {string} [toYear] Last year id the edge exists in (inclusive)
 * @property {EdgeChange[]} [timeline] Change points in chronological order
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
 */

/**
 * @typedef {Record<RelationType, string>} RelationColors
 */

/**
 * Fallback ownership ids configured in data/fallbacks.json. Deleting a
 * faction or race reassigns affected characters to these ids, and both ids
 * must exist in the document.
 * @typedef {Object} Fallbacks
 * @property {string} faction
 * @property {string} race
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
 * @property {Fallbacks} fallbacks Fallback faction/race ids (from data/fallbacks.json)
 * @property {StoryYear[]} [years] Global timeline years in chronological order (at least one required)
 */

/**
 * Keys of the per-topic JSON files under `data/` combined at startup.
 * @typedef {"document" | "fallbacks" | "years" | "factions" | "races" | "panels" | "nodes" | "edges"} DocumentPartKey
 */

/**
 * Parsed contents of the `data/` files keyed by part. `document` holds the
 * file-level fields (schemaVersion, relationColors); the others hold arrays.
 * @typedef {Partial<Record<DocumentPartKey, any>>} DocumentParts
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
 * @property {Set<string>} activeFilters
 * @property {string} search
 * @property {boolean} editMode
 * @property {boolean} dark
 * @property {Set<string>} deadIds Ids of characters deceased in the active year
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
