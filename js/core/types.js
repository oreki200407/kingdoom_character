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
 * A global timeline year; array order in the document is chronological. Every
 * story year belongs to the fixed era 聖曆: displayed as `聖曆<year>年` (e.g.
 * 聖曆1827年) or just the number in compact controls.
 * @typedef {Object} StoryYear
 * @property {string} id
 * @property {number} year Calendar year number, e.g. 1827
 */

/**
 * A character change entry keyed by a story year. Its year may be linked to a
 * global year (`globalYearId`, with year mirroring that year) or be a custom
 * character-only year. Omitted role/note/age fields inherit from the previous
 * entry; faction is explicit. The entry closest to the active global year acts
 * as the character's default data.
 * @typedef {Object} CharacterYearChange
 * @property {string} id Unique within the character
 * @property {number} year Calendar year number, e.g. 1827
 * @property {string} [globalYearId] Linked global year id when picked from doc.years
 * @property {string} [age] Manual age text override (e.g. "約 30")
 * @property {string} [role]
 * @property {string} [note]
 * @property {string} faction Owning faction id (required)
 * @property {boolean} [hidden] true hides from this year; explicit false restores
 */

/**
 * A character image set keyed by a story year, managed independently from
 * change entries. When a year has no image, the nearest set's image is used;
 * equal distance picks the newer set.
 * @typedef {Object} CharacterImageSet
 * @property {string} id Unique within the character
 * @property {number} year Calendar year number, e.g. 1827
 * @property {string} [globalYearId] Linked global year id when picked from doc.years
 * @property {string} [image] Avatar/portrait
 * @property {string} [fullBodyImage] Full-body sheet (also used as the three-view)
 */

/**
 * Derived visibility status of a character in a given year.
 * @typedef {"unborn" | "dead" | "hidden" | "present"} CharacterStatus
 */

/**
 * Profile card resolution for a character: the view's global year plus an
 * optional selected custom year. `computedFromCustomYear` is true when a
 * character-only custom year drove the card.
 * @typedef {Object} ProfileResolution
 * @property {CharacterNode} node
 * @property {CharacterStatus} status
 * @property {string} age
 * @property {boolean} computedFromCustomYear
 * @property {{ year: number } | null} customYear
 */

/**
 * Fixed five-dimension ability scores (0–STAT_MAX each) shown on the character tab.
 * @typedef {Object} CharacterStats
 * @property {number} intelligence
 * @property {number} agility
 * @property {number} stamina
 * @property {number} strength
 * @property {number} defense
 */

/**
 * @typedef {Object} CharacterNode
 * @property {string} id
 * @property {string} name
 * @property {string} race
 * @property {number} x
 * @property {number} y
 * @property {number} [mapX] World map X in native map pixels (0–MAP_W)
 * @property {number} [mapY] World map Y in native map pixels (0–MAP_H)
 * @property {number} [birthYear] Story calendar year of birth
 * @property {number} [deathYear] Story calendar year of death (grayed out on the graph from it, hidden on the map)
 * @property {CharacterStats} [stats] Permanent ability scores (not year-keyed)
 * @property {string[]} [habits] Short habit list shown on the character tab
 * @property {CharacterYearChange[]} changes Year-keyed change entries sorted by year (at least one required)
 * @property {CharacterImageSet[]} [images] Year-keyed image sets sorted by year
 * @property {string} [role] Resolved role at the active year (derived, not stored)
 * @property {string} [faction] Resolved faction id at the active year (derived, not stored)
 * @property {string} [note] Resolved intro at the active year (derived, not stored)
 * @property {string} [image] Resolved avatar URL at the active year (derived, not stored)
 * @property {string} [fullBodyImage] Resolved full-body URL at the active year (derived, not stored)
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
 * Optional chart box attached to a faction. The box title follows the faction
 * name; `hidden` absent means visible. Box colors are independent of the
 * faction colors.
 * @typedef {Object} FactionBox
 * @property {number} x
 * @property {number} y
 * @property {number} width
 * @property {number} height
 * @property {boolean} [hidden]
 * @property {Colors} colors
 */

/**
 * @typedef {Object} Faction
 * @property {string} id
 * @property {string} name
 * @property {Colors} colors
 * @property {FactionBox} [box] Chart box drawn behind the graph nodes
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
 * @property {Faction[]} factions
 * @property {Race[]} races
 * @property {RelationColors} relationColors
 * @property {Fallbacks} fallbacks Fallback faction/race ids (from data/fallbacks.json)
 * @property {StoryYear[]} [years] Global timeline years in chronological order (at least one required)
 */

/**
 * Keys of the per-topic JSON files under `data/` combined at startup.
 * @typedef {"document" | "fallbacks" | "years" | "factions" | "races" | "nodes" | "edges"} DocumentPartKey
 */

/**
 * Parsed contents of the `data/` files keyed by part. `document` holds the
 * file-level fields (schemaVersion, relationColors); the others hold arrays.
 * @typedef {Partial<Record<DocumentPartKey, any>>} DocumentParts
 */

/**
 * @typedef {"members" | "factions" | "races" | "years"} ManagerKind
 */

/**
 * @typedef {"graph" | "map" | "characters"} ViewKind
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
