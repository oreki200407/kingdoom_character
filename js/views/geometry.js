/**
 * Geometry helpers for edge curves, node boundaries, hit thresholds, and
 * viewport fitting. Kept free of DOM/state so calculations stay pure.
 */
import { CANVAS_H, CANVAS_W, NODE_H, NODE_W } from '../core/constants.js';

/** @typedef {import('../core/types.js').KingdomDocument} KingdomDocument */
/** @typedef {import('../core/types.js').Point} Point */
/** @typedef {import('../core/types.js').RelationEdge} RelationEdge */

/**
 * @typedef {Object} EdgeGeometry
 * @property {string} d
 * @property {Point} start
 * @property {Point} end
 * @property {Point} control
 * @property {number} mx
 * @property {number} my
 */

/**
 * @typedef {Object} Rect
 * @property {number} x
 * @property {number} y
 * @property {number} width
 * @property {number} height
 */

export const CONTENT_PADDING = 48;

/* ---------------------------- Node coordinates ---------------------------- */

/**
 * @param {KingdomDocument} doc
 * @returns {Record<string, Point>}
 */
export function nodePositionMap(doc) {
  return Object.fromEntries(doc.nodes.map((node) => [node.id, { x: node.x, y: node.y }]));
}

/* ------------------------ Edge geometry & anchors ------------------------- */

/**
 * @param {number} cx
 * @param {number} cy
 * @param {number} tx
 * @param {number} ty
 * @returns {Point}
 */
export function rectBoundaryToward(cx, cy, tx, ty) {
  const dx = tx - cx;
  const dy = ty - cy;
  const scaleX = Math.abs(dx) < 1e-6 ? Infinity : NODE_W / 2 / Math.abs(dx);
  const scaleY = Math.abs(dy) < 1e-6 ? Infinity : NODE_H / 2 / Math.abs(dy);
  const t = Math.min(scaleX, scaleY);
  if (!Number.isFinite(t)) return { x: cx, y: cy };
  return { x: cx + dx * t, y: cy + dy * t };
}

/**
 * @param {RelationEdge} edge
 * @param {'from' | 'to'} side
 * @param {Record<string, Point>} positions
 * @param {Point} toward
 * @returns {Point}
 */
function edgeAnchor(edge, side, positions, toward) {
  const id = side === 'from' ? edge.from : edge.to;
  const saved = side === 'from' ? edge.anchorFrom : edge.anchorTo;
  const pos = positions[id];
  if (!pos) return toward;
  if (saved) return { x: pos.x + saved.x, y: pos.y + saved.y };
  return rectBoundaryToward(pos.x + NODE_W / 2, pos.y + NODE_H / 2, toward.x, toward.y);
}

/**
 * Quadratic bezier path of an edge; mirrors the original prototype.
 * @param {RelationEdge} edge
 * @param {Record<string, Point>} positions
 * @returns {EdgeGeometry | null}
 */
export function edgePath(edge, positions) {
  const p1 = positions[edge.from];
  const p2 = positions[edge.to];
  if (!p1 || !p2) return null;

  const x1 = p1.x + NODE_W / 2;
  const y1 = p1.y + NODE_H / 2;
  const x2 = p2.x + NODE_W / 2;
  const y2 = p2.y + NODE_H / 2;
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.max(1, Math.hypot(dx, dy));
  const nx = -dy / len;
  const ny = dx / len;
  const curve = edge.curve || 0;
  const cx = (x1 + x2) / 2 + nx * curve;
  const cy = (y1 + y2) / 2 + ny * curve;
  const control = { x: cx, y: cy };
  const start = edgeAnchor(edge, 'from', positions, control);
  const end = edgeAnchor(edge, 'to', positions, control);
  const mx = 0.25 * start.x + 0.5 * cx + 0.25 * end.x;
  const my = 0.25 * start.y + 0.5 * cy + 0.25 * end.y;
  return {
    d: `M ${start.x} ${start.y} Q ${cx} ${cy} ${end.x} ${end.y}`,
    start,
    end,
    control,
    mx,
    my,
  };
}

/**
 * Closest point on a node rectangle; returned in node-local coordinates.
 * @param {Point} pt
 * @param {Point} nodeTopLeft
 * @returns {Point}
 */
export function projectToNodeBoundary(pt, nodeTopLeft) {
  const localX = pt.x - nodeTopLeft.x;
  const localY = pt.y - nodeTopLeft.y;
  const x = Math.max(0, Math.min(NODE_W, localX));
  const y = Math.max(0, Math.min(NODE_H, localY));
  const candidates = [
    { x, y: 0, d: Math.abs(localY) },
    { x, y: NODE_H, d: Math.abs(localY - NODE_H) },
    { x: 0, y, d: Math.abs(localX) },
    { x: NODE_W, y, d: Math.abs(localX - NODE_W) },
  ];
  candidates.sort((a, b) => a.d - b.d);
  return { x: candidates[0].x, y: candidates[0].y };
}

/* ------------------------- Content bounds & fit --------------------------- */

/**
 * @param {number} p0
 * @param {number} p1
 * @param {number} p2
 * @returns {number | null}
 */
function quadraticExtremeT(p0, p1, p2) {
  const denom = p0 - 2 * p1 + p2;
  if (Math.abs(denom) < 1e-9) return null;
  const t = (p0 - p1) / denom;
  return t > 0 && t < 1 ? t : null;
}

/**
 * @param {number} p0
 * @param {number} p1
 * @param {number} p2
 * @param {number} t
 * @returns {number}
 */
function quadraticAt(p0, p1, p2, t) {
  const u = 1 - t;
  return u * u * p0 + 2 * u * t * p1 + t * t * p2;
}

/**
 * @param {KingdomDocument} doc
 * @returns {Rect}
 */
export function contentBounds(doc) {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let hasContent = false;

  /**
   * @param {number} x
   * @param {number} y
   */
  const include = (x, y) => {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    hasContent = true;
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  };

  for (const faction of doc.factions) {
    const box = faction.box;
    if (!box || box.hidden) continue;
    include(box.x, box.y);
    include(box.x + box.width, box.y + box.height);
  }
  for (const node of doc.nodes) {
    include(node.x, node.y);
    include(node.x + NODE_W, node.y + NODE_H);
  }

  const positions = nodePositionMap(doc);
  for (const edge of doc.edges) {
    if (!positions[edge.from] || !positions[edge.to]) continue;
    const geometry = edgePath(edge, positions);
    if (!geometry) continue;
    const { start, end, control, mx, my } = geometry;
    include(start.x, start.y);
    include(end.x, end.y);
    include(mx, my - 7);
    const tx = quadraticExtremeT(start.x, control.x, end.x);
    if (tx !== null) {
      include(
        quadraticAt(start.x, control.x, end.x, tx),
        quadraticAt(start.y, control.y, end.y, tx),
      );
    }
    const ty = quadraticExtremeT(start.y, control.y, end.y);
    if (ty !== null) {
      include(
        quadraticAt(start.x, control.x, end.x, ty),
        quadraticAt(start.y, control.y, end.y, ty),
      );
    }
  }

  if (!hasContent) return { x: 0, y: 0, width: CANVAS_W, height: CANVAS_H };
  const x = Math.floor(minX - CONTENT_PADDING);
  const y = Math.floor(minY - CONTENT_PADDING);
  const right = Math.ceil(maxX + CONTENT_PADDING);
  const bottom = Math.ceil(maxY + CONTENT_PADDING);
  return { x, y, width: right - x, height: bottom - y };
}

/**
 * @typedef {Object} FitResult
 * @property {number} fitScale
 * @property {number} x
 * @property {number} y
 * @property {number} k
 */

/**
 * @param {KingdomDocument} doc
 * @param {number} [viewW]
 * @param {number} [viewH]
 * @returns {FitResult}
 */
export function computeFit(doc, viewW = CANVAS_W, viewH = CANVAS_H) {
  const bounds = contentBounds(doc);
  const safeW = Math.max(1, bounds.width);
  const safeH = Math.max(1, bounds.height);
  const fitScale = Math.min(viewW / safeW, viewH / safeH);
  const x = (viewW - bounds.width * fitScale) / 2 - bounds.x * fitScale;
  const y = (viewH - bounds.height * fitScale) / 2 - bounds.y * fitScale;
  return { fitScale, x, y, k: 1 };
}

/* ----------------------------- Drag helpers ------------------------------- */

/**
 * @param {Point} start
 * @param {Point} current
 * @param {number} [thresholdPx]
 * @returns {boolean}
 */
export function exceedsDragThreshold(start, current, thresholdPx = 4) {
  return Math.hypot(current.x - start.x, current.y - start.y) > thresholdPx;
}

/* ----------------------------- Shared helpers ----------------------------- */

/**
 * @param {number} value
 * @returns {number}
 */
export function round1(value) {
  return Math.round(value * 10) / 10;
}

/**
 * @param {string} name
 * @returns {string}
 */
export function avatarInitial(name) {
  const cleaned = Array.from(String(name ?? '').replace(/[^\p{L}\p{N}]/gu, ''));
  const first = cleaned[0] ?? Array.from(String(name ?? '').trim())[0] ?? '?';
  return first.toUpperCase();
}

/**
 * @param {{ clientX: number, clientY: number }} event
 * @returns {Point}
 */
export function clientPoint(event) {
  return { x: event.clientX, y: event.clientY };
}
