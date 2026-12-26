/**
 * GraphView: renders the relationship graph as SVG and owns viewport
 * panning/zooming, two-finger pinch zoom, and pointer-based editing on the
 * canvas. Document mutations are reported to callbacks, never applied here.
 */
import { CANVAS_H, CANVAS_W, NODE_H, NODE_W, RELATION_TYPES } from './constants.js';
import {
  computeFit,
  edgePath,
  exceedsDragThreshold,
  nodePositionMap,
  projectToNodeBoundary,
} from './geometry.js';
import { esc } from './html.js';
import { hasImageFailed, imageSrc, markImageFailed } from './images.js';

/** @typedef {import('./types.js').CharacterNode} CharacterNode */
/** @typedef {import('./types.js').GraphState} GraphState */
/** @typedef {import('./types.js').Panel} Panel */
/** @typedef {import('./types.js').Point} Point */
/** @typedef {import('./types.js').Race} Race */
/** @typedef {import('./types.js').RelationEdge} RelationEdge */

/**
 * @typedef {Object} Viewport
 * @property {number} x
 * @property {number} y
 * @property {number} k
 */

/**
 * @typedef {Object} GraphCallbacks
 * @property {(id: string | null) => void} onSelect
 * @property {(id: string, x: number, y: number) => void} onNodeMove
 * @property {(id: string, patch: Partial<RelationEdge>) => void} onEdgeChange
 * @property {(id: string, patch: Partial<Panel>) => void} onPanelChange
 * @property {(panel: Panel) => void} onPanelEdit
 * @property {(percent: number) => void} [onZoomChange]
 */

/**
 * @typedef {Object} PanInteraction
 * @property {'pan'} kind
 * @property {number} pointerId
 * @property {Point} startClient
 * @property {Point} startSvg
 * @property {Viewport} startView
 * @property {boolean} moved
 */

/**
 * @typedef {Object} NodeInteraction
 * @property {'node'} kind
 * @property {number} pointerId
 * @property {string} id
 * @property {Point} startClient
 * @property {Point} startWorld
 * @property {Point} startPos
 * @property {boolean} moved
 */

/**
 * @typedef {Object} CurveInteraction
 * @property {'curve'} kind
 * @property {number} pointerId
 * @property {string} edgeId
 * @property {boolean} moved
 */

/**
 * @typedef {Object} AnchorInteraction
 * @property {'anchor'} kind
 * @property {number} pointerId
 * @property {string} edgeId
 * @property {'from' | 'to'} side
 * @property {boolean} moved
 */

/**
 * @typedef {Object} PanelMoveInteraction
 * @property {'panel-move'} kind
 * @property {number} pointerId
 * @property {string} panelId
 * @property {Point} startClient
 * @property {Point} startWorld
 * @property {Panel} startPanel
 * @property {boolean} moved
 */

/**
 * @typedef {Object} PanelResizeInteraction
 * @property {'panel-resize'} kind
 * @property {number} pointerId
 * @property {string} panelId
 * @property {string} corner
 * @property {Point} startClient
 * @property {Point} startWorld
 * @property {Panel} startPanel
 * @property {boolean} moved
 */

/**
 * @typedef {PanInteraction | NodeInteraction | CurveInteraction | AnchorInteraction | PanelMoveInteraction | PanelResizeInteraction} Interaction
 */

/**
 * @typedef {Object} PinchState
 * @property {[number, number]} pointerIds
 * @property {number} startDistance
 * @property {Viewport} startView
 * @property {Point} startMidSvg
 */

/* ------------------------------ Constants ------------------------------- */

const MIN_ZOOM = 1;
const MAX_ZOOM = 5;
const PANEL_MIN_W = 160;
const PANEL_MIN_H = 120;
const PANEL_CORNERS = ['nw', 'ne', 'sw', 'se'];

/** Square avatar geometry inside a 224 x 88 node card. */
const AVATAR_X = 8;
const AVATAR_Y = 8;
const AVATAR_SIZE = 72;
const AVATAR_RX = 12;
const NODE_TEXT_X = 92;
const ROLE_MAX_CHARS = 9;

/* ------------------------------- Helpers -------------------------------- */

/**
 * @param {string} value
 * @returns {string}
 */
function safeDomId(value) {
  return String(value).replace(/[^a-zA-Z0-9_-]/g, '-');
}

/**
 * @param {number} value
 * @returns {number}
 */
function round1(value) {
  return Math.round(value * 10) / 10;
}

/**
 * @param {string} name
 * @returns {string}
 */
function avatarInitial(name) {
  const cleaned = Array.from(String(name ?? '').replace(/[^\p{L}\p{N}]/gu, ''));
  const first = cleaned[0] ?? Array.from(String(name ?? '').trim())[0] ?? '?';
  return first.toUpperCase();
}

/**
 * The full role stays in the card's tooltip/aria-label and the profile card.
 * @param {string} role
 * @returns {string}
 */
function truncateRole(role) {
  const chars = Array.from(String(role ?? ''));
  return chars.length > ROLE_MAX_CHARS ? `${chars.slice(0, ROLE_MAX_CHARS).join('')}…` : chars.join('');
}

/**
 * @param {{ clientX: number, clientY: number }} event
 * @returns {Point}
 */
function clientPoint(event) {
  return { x: event.clientX, y: event.clientY };
}

/**
 * `closest` on SVG targets; SVG elements expose `dataset` like HTMLElement.
 * @param {EventTarget | null} target
 * @param {string} selector
 * @returns {SVGElement | null}
 */
function closestSvg(target, selector) {
  if (!(target instanceof Element)) return null;
  return /** @type {SVGElement | null} */ (target.closest(selector));
}

/**
 * Renders the graph into an existing <svg> and owns view panning/zooming plus
 * all pointer editing (nodes, curves, anchors, panels). Document mutations are
 * reported through callbacks; this class never mutates the document itself.
 */
export class GraphView {
  /**
   * @param {SVGSVGElement} svg
   * @param {GraphCallbacks} callbacks
   */
  constructor(svg, callbacks) {
    /** @type {SVGSVGElement} */
    this.svg = svg;
    /** @type {GraphCallbacks} */
    this.callbacks = callbacks;
    /** @type {GraphState} */
    this.state = {
      doc: null,
      selectedId: null,
      activeFilters: new Set(),
      search: '',
      editMode: false,
      dark: true,
    };
    /** @type {Viewport} */
    this.view = { x: 0, y: 0, k: 1 };
    this.fitScale = 1;
    /** @type {Interaction | null} */
    this.interaction = null;
    /** @type {Map<number, Point>} */
    this.pointers = new Map();
    /** @type {PinchState | null} */
    this.pinch = null;
    /** @type {{ id: string, at: number } | null} */
    this.lastPanelClick = null;

    this.svg.addEventListener('pointerdown', (event) => this.onPointerDown(event));
    this.svg.addEventListener('pointermove', (event) => this.onPointerMove(event));
    this.svg.addEventListener('pointerup', (event) => this.onPointerUp(event));
    this.svg.addEventListener('pointercancel', (event) => this.onPointerCancel(event));
    this.svg.addEventListener('wheel', (event) => this.onWheel(event), { passive: false });
    this.svg.addEventListener('keydown', (event) => this.onKeyDown(event));
  }

  /* ----------------------------- View controls --------------------------- */

  /**
   * @param {Partial<GraphState>} nextState
   * @param {{ fit?: boolean }} [options]
   */
  update(nextState, options = {}) {
    const first = !this.state.doc;
    this.state = { ...this.state, ...nextState };
    if (options.fit || first) this.fitInternal();
    this.render();
    this.emitZoom();
  }

  fitInternal() {
    if (!this.state.doc) return;
    const fit = computeFit(this.state.doc, CANVAS_W, CANVAS_H);
    this.fitScale = fit.fitScale;
    this.view = { x: fit.x, y: fit.y, k: 1 };
  }

  resetView() {
    if (!this.state.doc) return;
    this.fitInternal();
    this.applyView();
  }

  /**
   * @param {number} factor
   */
  zoomAtCenter(factor) {
    const current = this.view;
    const nextK = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, current.k * factor));
    if (nextK === current.k) return;
    const center = { x: CANVAS_W / 2, y: CANVAS_H / 2 };
    const oldScale = this.fitScale * current.k;
    const nextScale = this.fitScale * nextK;
    const wx = (center.x - current.x) / oldScale;
    const wy = (center.y - current.y) / oldScale;
    this.view = {
      k: nextK,
      x: center.x - wx * nextScale,
      y: center.y - wy * nextScale,
    };
    this.applyView();
  }

  zoomIn() {
    this.zoomAtCenter(1.15);
  }

  zoomOut() {
    this.zoomAtCenter(0.87);
  }

  /** @returns {Point} */
  getViewportCenter() {
    const scale = this.fitScale * this.view.k;
    return {
      x: round1((CANVAS_W / 2 - this.view.x) / scale),
      y: round1((CANVAS_H / 2 - this.view.y) / scale),
    };
  }

  applyView() {
    const world = this.svg.querySelector('#world');
    if (world) {
      world.setAttribute(
        'transform',
        `translate(${this.view.x} ${this.view.y}) scale(${this.fitScale * this.view.k})`,
      );
    }
    this.emitZoom();
  }

  /** @returns {number} */
  getZoomPercent() {
    return Math.round(this.view.k * 100);
  }

  emitZoom() {
    this.callbacks.onZoomChange?.(this.getZoomPercent());
  }

  /* ----------------------------- Rendering ------------------------------ */

  render() {
    const { doc, selectedId, activeFilters, search, editMode, dark } = this.state;
    if (!doc) return;
    const query = search.trim().toLowerCase();
    const positions = nodePositionMap(doc);
    const nodeById = Object.fromEntries(doc.nodes.map((node) => [node.id, node]));
    /** @type {Record<string, Race | undefined>} */
    const raceById = Object.fromEntries(doc.races.map((race) => [race.id, race]));
    const focus = selectedId;
    const linkedNodes = new Set();
    const focusEdges = new Set();
    if (focus) {
      linkedNodes.add(focus);
      for (const edge of doc.edges) {
        if (edge.from === focus || edge.to === focus) {
          focusEdges.add(edge.id);
          linkedNodes.add(edge.from);
          linkedNodes.add(edge.to);
        }
      }
    }

    const hasTypeFilter = activeFilters.size > 0;
    /** @type {Set<string> | null} */
    let filterNodes = null;
    if (hasTypeFilter) {
      filterNodes = new Set();
      for (const edge of doc.edges) {
        if (activeFilters.has(edge.type)) {
          filterNodes.add(edge.from);
          filterNodes.add(edge.to);
        }
      }
    }

    const edgeInfos = doc.edges.map((edge) => ({
      edge,
      geometry: edgePath(edge, positions),
    }));
    /**
     * @param {RelationEdge} edge
     */
    const edgeIsDim = (edge) => {
      const passesFilter = !hasTypeFilter || activeFilters.has(edge.type);
      /** @type {CharacterNode | undefined} */
      const from = nodeById[edge.from];
      /** @type {CharacterNode | undefined} */
      const to = nodeById[edge.to];
      const passesSearch =
        !query ||
        [from, to].some((node) => node && `${node.name} ${node.role}`.toLowerCase().includes(query));
      const dimByFocus = Boolean(focus) && !focusEdges.has(edge.id);
      return !passesFilter || !passesSearch || dimByFocus;
    };
    /**
     * @param {CharacterNode} node
     */
    const nodeIsDim = (node) => {
      const matchesSearch =
        !query ||
        `${node.name} ${node.role} ${node.note} ${node.background}`.toLowerCase().includes(query);
      const passesFilter = !filterNodes || filterNodes.has(node.id);
      const dimByFocus = Boolean(focus) && !linkedNodes.has(node.id);
      return !matchesSearch || !passesFilter || dimByFocus;
    };

    const bg = dark ? '#1b222b' : '#f8f9fa';
    const dot = dark ? '#35414e' : '#dce2e8';

    const defs = [];
    for (const race of doc.races) {
      const gradient = race.gradient;
      if (gradient && gradient.length >= 2) {
        const stops = gradient
          .map((color, index) => {
            const offset = (index / (gradient.length - 1)) * 100;
            return `<stop offset="${offset}%" stop-color="${esc(color)}"/>`;
          })
          .join('');
        defs.push(
          `<linearGradient id="race-grad-${safeDomId(race.id)}" x1="0%" y1="0%" x2="100%" y2="0%">${stops}</linearGradient>`,
        );
      }
    }
    defs.push(
      `<pattern id="canvas-dots" width="28" height="28" patternUnits="userSpaceOnUse"><circle cx="1.5" cy="1.5" r="1" fill="${dot}"/></pattern>`,
    );
    for (const type of RELATION_TYPES) {
      const color = doc.relationColors[type] || '#718096';
      defs.push(
        `<marker id="arr-${type}" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" refX="9" refY="4.5" orient="auto"><path d="M0,0 L9,4.5 L0,9 z" fill="${esc(color)}"/></marker>`,
        `<marker id="start-${type}" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" refX="0" refY="4.5" orient="auto"><path d="M9,0 L0,4.5 L9,9 z" fill="${esc(color)}"/></marker>`,
      );
    }
    for (const node of doc.nodes) {
      if (node.image) {
        defs.push(
          `<clipPath id="node-clip-${safeDomId(node.id)}"><rect x="${AVATAR_X}" y="${AVATAR_Y}" width="${AVATAR_SIZE}" height="${AVATAR_SIZE}" rx="${AVATAR_RX}"/></clipPath>`,
        );
      }
    }

    const panelsHtml = doc.panels
      .map((panel) => {
        const colors = panel.colors;
        const hit = editMode
          ? `<rect class="panel-hit" data-panel-id="${esc(panel.id)}" x="${panel.x}" y="${panel.y}" width="${panel.width}" height="${panel.height}" rx="28" fill="none" stroke="transparent" stroke-width="16" pointer-events="stroke"/>`
          : '';
        const handles = editMode
          ? PANEL_CORNERS.map((corner) => {
              const cx = corner === 'nw' || corner === 'sw' ? panel.x : panel.x + panel.width;
              const cy = corner === 'nw' || corner === 'ne' ? panel.y : panel.y + panel.height;
              const cursor = corner === 'nw' || corner === 'se' ? 'nwse-resize' : 'nesw-resize';
              return `<rect class="panel-resize" data-panel-id="${esc(panel.id)}" data-corner="${corner}" x="${cx - 6}" y="${cy - 6}" width="12" height="12" rx="3" style="cursor:${cursor}"/>`;
            }).join('')
          : '';
        const labelClass = editMode ? 'panel-title panel-title--edit' : 'panel-title';
        const subClass = editMode ? 'panel-subtitle panel-subtitle--edit' : 'panel-subtitle';
        return `<g data-panel-group="${esc(panel.id)}">
          <rect class="panel-bg" x="${panel.x}" y="${panel.y}" width="${panel.width}" height="${panel.height}" rx="28" fill="${esc(colors.fill)}" stroke="${esc(colors.stroke)}" stroke-dasharray="5 7" style="fill:${esc(colors.fill)};stroke:${esc(colors.stroke)}" pointer-events="none"/>
          ${hit}
          <text class="${labelClass}" data-panel-id="${esc(panel.id)}" x="${panel.x + 38}" y="${panel.y + 48}" style="fill:${esc(colors.text)}">${esc(panel.title)}</text>
          <text class="${subClass}" data-panel-id="${esc(panel.id)}" x="${panel.x + 38}" y="${panel.y + 71}" style="fill:${esc(colors.text)}">${esc(panel.subtitle)}</text>
          ${handles}
        </g>`;
      })
      .join('');

    const edgesHtml = edgeInfos
      .map(({ edge, geometry }) => {
        if (!geometry) return '';
        const dim = edgeIsDim(edge);
        const active = Boolean(focus) && focusEdges.has(edge.id);
        const color = doc.relationColors[edge.type] || '#718096';
        const className = `edge${dim ? ' edge--dim' : ''}${active ? ' edge--active' : ''}`;
        return `<g data-edge-group="${esc(edge.id)}">
          <path class="${className}" d="${geometry.d}" stroke="${esc(color)}" marker-end="url(#arr-${esc(edge.type)})"${edge.both ? ` marker-start="url(#start-${esc(edge.type)})"` : ''}/>
          <text class="edge-label" x="${geometry.mx}" y="${geometry.my - 7}" text-anchor="middle" style="opacity:${dim ? 0.06 : 0.98}">${esc(edge.label)}</text>
          <title>${esc(edge.label)}</title>
        </g>`;
      })
      .join('');

    const nodesHtml = doc.nodes
      .map((node) => {
        const race = raceById[node.race] || raceById.unknown;
        const colors = race?.colors || { fill: '#e5e9ed', stroke: '#788592', text: '#3c4853' };
        const gradient = race?.gradient;
        const fill = race && gradient && gradient.length >= 2
          ? `url(#race-grad-${safeDomId(race.id)})`
          : colors.fill;
        const dim = nodeIsDim(node);
        const active = Boolean(focus) && linkedNodes.has(node.id);
        const className = `node${dim ? ' node--dim' : ''}${active ? ' node--active' : ''}`;
        const image = node.image && !hasImageFailed(node.image)
          ? `<image class="node-image" data-image-url="${esc(node.image)}" x="${AVATAR_X}" y="${AVATAR_Y}" width="${AVATAR_SIZE}" height="${AVATAR_SIZE}" href="${esc(imageSrc(node.image))}" preserveAspectRatio="xMidYMid slice" clip-path="url(#node-clip-${safeDomId(node.id)})"/>`
          : '';
        return `<g class="${className}" data-node-id="${esc(node.id)}" transform="translate(${node.x},${node.y})" tabindex="0" role="button" aria-label="${esc(node.name)}，${esc(node.role)}" aria-pressed="${selectedId === node.id}" style="--node-text:${esc(colors.text)};--node-stroke:${esc(colors.stroke)}">
          <title>${esc(node.name)}${node.role ? ` — ${esc(node.role)}` : ''}</title>
          <rect class="node-card" x="0" y="0" width="${NODE_W}" height="${NODE_H}" rx="15" fill="${esc(fill)}" stroke="${esc(colors.stroke)}"/>
          <rect class="node-avatar-bg" x="${AVATAR_X}" y="${AVATAR_Y}" width="${AVATAR_SIZE}" height="${AVATAR_SIZE}" rx="${AVATAR_RX}" fill="${esc(colors.stroke)}" opacity="0.16"/>
          <text class="node-avatar-initial" x="${AVATAR_X + AVATAR_SIZE / 2}" y="${AVATAR_Y + 46}" text-anchor="middle" fill="${esc(colors.stroke)}">${esc(avatarInitial(node.name))}</text>
          ${image}
          <text class="node-name" x="${NODE_TEXT_X}" y="40" fill="${esc(colors.text)}">${esc(node.name)}</text>
          <text class="node-role" x="${NODE_TEXT_X}" y="64" fill="${esc(colors.text)}">${esc(truncateRole(node.role))}</text>
        </g>`;
      })
      .join('');

    let handlesHtml = '';
    if (editMode) {
      handlesHtml = edgeInfos
        .map(({ edge, geometry }) => {
          if (!geometry) return '';
          const mid = {
            x: (geometry.start.x + geometry.end.x) / 2,
            y: (geometry.start.y + geometry.end.y) / 2,
          };
          return `<g>
            <line class="curve-guide" x1="${mid.x}" y1="${mid.y}" x2="${geometry.control.x}" y2="${geometry.control.y}"/>
            <circle class="curve-handle" data-edge-id="${esc(edge.id)}" cx="${geometry.control.x}" cy="${geometry.control.y}" r="8"><title>拖曳調整曲線弧度</title></circle>
            <circle class="anchor-handle" data-edge-id="${esc(edge.id)}" data-side="from" cx="${geometry.start.x}" cy="${geometry.start.y}" r="7"><title>拖曳調整連線起點</title></circle>
            <circle class="anchor-handle" data-edge-id="${esc(edge.id)}" data-side="to" cx="${geometry.end.x}" cy="${geometry.end.y}" r="7"><title>拖曳調整連線終點</title></circle>
          </g>`;
        })
        .join('');
    }

    const transform = `translate(${this.view.x} ${this.view.y}) scale(${this.fitScale * this.view.k})`;
    this.svg.innerHTML = `
      <defs>${defs.join('')}</defs>
      <rect width="${CANVAS_W}" height="${CANVAS_H}" fill="${bg}" pointer-events="none"/>
      <rect width="${CANVAS_W}" height="${CANVAS_H}" fill="url(#canvas-dots)" opacity="0.55" pointer-events="none"/>
      <g id="world" transform="${transform}">
        <g id="panels">${panelsHtml}</g>
        <g id="edges">${edgesHtml}</g>
        <g id="nodes">${nodesHtml}</g>
        ${editMode ? `<g id="edgeHandles">${handlesHtml}</g>` : ''}
      </g>`;
    this.svg.querySelectorAll('.node-image').forEach((image) => {
      image.addEventListener('error', () => {
        markImageFailed(image.getAttribute('data-image-url') ?? '');
        image.remove();
      });
    });
  }

  /* ------------------------ Coordinates & captures ------------------------ */

  /**
   * @param {Point} client
   * @returns {Point}
   */
  clientToSvg(client) {
    const matrix = this.svg.getScreenCTM();
    if (!matrix) return { x: 0, y: 0 };
    const point = this.svg.createSVGPoint();
    point.x = client.x;
    point.y = client.y;
    const mapped = point.matrixTransform(matrix.inverse());
    return { x: mapped.x, y: mapped.y };
  }

  /**
   * @param {Point} client
   * @returns {Point}
   */
  worldFromClient(client) {
    const svgPoint = this.clientToSvg(client);
    const scale = this.fitScale * this.view.k;
    return {
      x: (svgPoint.x - this.view.x) / scale,
      y: (svgPoint.y - this.view.y) / scale,
    };
  }

  /**
   * @param {number} pointerId
   */
  capture(pointerId) {
    try {
      this.svg.setPointerCapture(pointerId);
    } catch {
      // The pointer may already be gone.
    }
  }

  /**
   * @param {number} pointerId
   */
  release(pointerId) {
    try {
      if (this.svg.hasPointerCapture(pointerId)) this.svg.releasePointerCapture(pointerId);
    } catch {
      // Ignore browsers that already dropped capture.
    }
  }

  /* ------------------------------- Events ------------------------------- */

  /* ---- Two-finger pinch zoom ---- */

  startPinch() {
    const entries = [...this.pointers.entries()];
    const [idA, a] = entries[0];
    const [idB, b] = entries[1];
    const midClient = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    // A second finger turns the gesture into pinch-zoom; abandon any drag/pan
    // that the first finger had started.
    this.interaction = null;
    this.pinch = {
      pointerIds: [idA, idB],
      startDistance: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)),
      startView: { ...this.view },
      startMidSvg: this.clientToSvg(midClient),
    };
    this.capture(idA);
    this.capture(idB);
  }

  onPinchMove() {
    const pinch = this.pinch;
    if (!pinch) return;
    const [a, b] = pinch.pointerIds.map((id) => this.pointers.get(id));
    if (!a || !b) return;
    const distance = Math.hypot(a.x - b.x, a.y - b.y);
    const midSvg = this.clientToSvg({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
    const nextK = Math.max(
      MIN_ZOOM,
      Math.min(MAX_ZOOM, pinch.startView.k * (distance / pinch.startDistance)),
    );
    const oldScale = this.fitScale * pinch.startView.k;
    const nextScale = this.fitScale * nextK;
    const wx = (pinch.startMidSvg.x - pinch.startView.x) / oldScale;
    const wy = (pinch.startMidSvg.y - pinch.startView.y) / oldScale;
    this.view = {
      k: nextK,
      x: midSvg.x - wx * nextScale,
      y: midSvg.y - wy * nextScale,
    };
    this.applyView();
  }

  /* ---- Pointer interactions (pan, node, edge, panel) ---- */

  /**
   * @param {PointerEvent} event
   */
  onPointerDown(event) {
    if (event.button !== 0) return;
    const doc = this.state.doc;
    if (!doc) return;
    if (!this.pointers.has(event.pointerId)) {
      this.pointers.set(event.pointerId, clientPoint(event));
    }
    if (this.pointers.size === 2) {
      event.preventDefault();
      this.startPinch();
      return;
    }
    if (this.pinch || this.pointers.size > 2 || this.interaction) return;
    /**
     * @param {string} selector
     * @returns {SVGElement | null}
     */
    const closest = (selector) => closestSvg(event.target, selector);
    const startClient = clientPoint(event);
    const { editMode } = this.state;

    if (editMode) {
      const resize = closest('.panel-resize');
      if (resize) {
        const panel = doc.panels.find((item) => item.id === resize.dataset.panelId);
        if (panel) {
          event.preventDefault();
          this.interaction = {
            kind: 'panel-resize',
            pointerId: event.pointerId,
            panelId: panel.id,
            corner: resize.dataset.corner ?? '',
            startClient,
            startWorld: this.worldFromClient(startClient),
            startPanel: { ...panel },
            moved: false,
          };
          this.capture(event.pointerId);
          return;
        }
      }
      const curve = closest('.curve-handle');
      if (curve) {
        event.preventDefault();
        this.interaction = {
          kind: 'curve',
          pointerId: event.pointerId,
          edgeId: curve.dataset.edgeId ?? '',
          moved: false,
        };
        this.capture(event.pointerId);
        return;
      }
      const anchor = closest('.anchor-handle');
      if (anchor) {
        event.preventDefault();
        this.interaction = {
          kind: 'anchor',
          pointerId: event.pointerId,
          edgeId: anchor.dataset.edgeId ?? '',
          side: /** @type {'from' | 'to'} */ (anchor.dataset.side),
          moved: false,
        };
        this.capture(event.pointerId);
        return;
      }
    }

    const nodeEl = closest('.node');
    if (nodeEl) {
      const node = doc.nodes.find((item) => item.id === nodeEl.dataset.nodeId);
      if (node) {
        event.preventDefault();
        this.interaction = {
          kind: 'node',
          pointerId: event.pointerId,
          id: node.id,
          startClient,
          startWorld: this.worldFromClient(startClient),
          startPos: { x: node.x, y: node.y },
          moved: false,
        };
        this.capture(event.pointerId);
        return;
      }
    }

    if (editMode) {
      const panelEl = closest('[data-panel-id]');
      if (panelEl) {
        const panel = doc.panels.find((item) => item.id === panelEl.dataset.panelId);
        if (panel) {
          event.preventDefault();
          this.interaction = {
            kind: 'panel-move',
            pointerId: event.pointerId,
            panelId: panel.id,
            startClient,
            startWorld: this.worldFromClient(startClient),
            startPanel: { ...panel },
            moved: false,
          };
          this.capture(event.pointerId);
          return;
        }
      }
    }

    event.preventDefault();
    this.interaction = {
      kind: 'pan',
      pointerId: event.pointerId,
      startClient,
      startSvg: this.clientToSvg(startClient),
      startView: { ...this.view },
      moved: false,
    };
    this.capture(event.pointerId);
  }

  /**
   * @param {PointerEvent} event
   */
  onPointerMove(event) {
    if (this.pointers.has(event.pointerId)) {
      this.pointers.set(event.pointerId, clientPoint(event));
    }
    if (this.pinch) {
      if (this.pinch.pointerIds.includes(event.pointerId)) this.onPinchMove();
      return;
    }
    const interaction = this.interaction;
    if (!interaction || interaction.pointerId !== event.pointerId) return;
    const { doc, editMode } = this.state;
    if (!doc) return;
    const client = clientPoint(event);
    const positions = nodePositionMap(doc);

    if (interaction.kind === 'pan') {
      if (!interaction.moved && !exceedsDragThreshold(interaction.startClient, client)) return;
      interaction.moved = true;
      const now = this.clientToSvg(client);
      this.view = {
        ...interaction.startView,
        x: interaction.startView.x + (now.x - interaction.startSvg.x),
        y: interaction.startView.y + (now.y - interaction.startSvg.y),
      };
      this.applyView();
      return;
    }

    if (interaction.kind === 'node') {
      if (!interaction.moved && !exceedsDragThreshold(interaction.startClient, client)) return;
      interaction.moved = true;
      if (!editMode) return;
      const world = this.worldFromClient(client);
      this.callbacks.onNodeMove(
        interaction.id,
        round1(interaction.startPos.x + world.x - interaction.startWorld.x),
        round1(interaction.startPos.y + world.y - interaction.startWorld.y),
      );
      return;
    }

    if (interaction.kind === 'curve') {
      const edge = doc.edges.find((item) => item.id === interaction.edgeId);
      if (!edge) return;
      const from = positions[edge.from];
      const to = positions[edge.to];
      if (!from || !to) return;
      const world = this.worldFromClient(client);
      const ax = from.x + NODE_W / 2;
      const ay = from.y + NODE_H / 2;
      const bx = to.x + NODE_W / 2;
      const by = to.y + NODE_H / 2;
      const dx = bx - ax;
      const dy = by - ay;
      const length = Math.max(1, Math.hypot(dx, dy));
      const nx = -dy / length;
      const ny = dx / length;
      const mx = (ax + bx) / 2;
      const my = (ay + by) / 2;
      const curve = (world.x - mx) * nx + (world.y - my) * ny;
      interaction.moved = true;
      this.callbacks.onEdgeChange(interaction.edgeId, { curve: round1(curve) });
      return;
    }

    if (interaction.kind === 'anchor') {
      const edge = doc.edges.find((item) => item.id === interaction.edgeId);
      if (!edge) return;
      const nodeId = interaction.side === 'from' ? edge.from : edge.to;
      const origin = positions[nodeId];
      if (!origin) return;
      const world = this.worldFromClient(client);
      const local = projectToNodeBoundary(world, origin);
      interaction.moved = true;
      const patch = interaction.side === 'from'
        ? { anchorFrom: { x: round1(local.x), y: round1(local.y) } }
        : { anchorTo: { x: round1(local.x), y: round1(local.y) } };
      this.callbacks.onEdgeChange(interaction.edgeId, patch);
      return;
    }

    if (interaction.kind === 'panel-move') {
      if (!interaction.moved && !exceedsDragThreshold(interaction.startClient, client)) return;
      interaction.moved = true;
      const world = this.worldFromClient(client);
      this.callbacks.onPanelChange(interaction.panelId, {
        x: round1(interaction.startPanel.x + world.x - interaction.startWorld.x),
        y: round1(interaction.startPanel.y + world.y - interaction.startWorld.y),
      });
      return;
    }

    if (interaction.kind === 'panel-resize') {
      if (!interaction.moved && !exceedsDragThreshold(interaction.startClient, client)) return;
      interaction.moved = true;
      const world = this.worldFromClient(client);
      const dx = world.x - interaction.startWorld.x;
      const dy = world.y - interaction.startWorld.y;
      const start = interaction.startPanel;
      let x = start.x;
      let y = start.y;
      let width;
      let height;
      if (interaction.corner === 'ne' || interaction.corner === 'se') {
        width = Math.max(PANEL_MIN_W, start.width + dx);
      } else {
        width = Math.max(PANEL_MIN_W, start.width - dx);
        x = start.x + start.width - width;
      }
      if (interaction.corner === 'sw' || interaction.corner === 'se') {
        height = Math.max(PANEL_MIN_H, start.height + dy);
      } else {
        height = Math.max(PANEL_MIN_H, start.height - dy);
        y = start.y + start.height - height;
      }
      this.callbacks.onPanelChange(interaction.panelId, {
        x: round1(x),
        y: round1(y),
        width: round1(width),
        height: round1(height),
      });
    }
  }

  /**
   * @param {PointerEvent} event
   */
  onPointerUp(event) {
    this.pointers.delete(event.pointerId);
    if (this.pinch) {
      this.release(event.pointerId);
      if (this.pinch.pointerIds.includes(event.pointerId)) {
        this.pinch = null;
        this.interaction = null;
        // The finger still on screen continues as a pan without selecting or
        // jumping; `moved: true` also suppresses the tap-to-deselect click.
        if (this.pointers.size === 1) {
          const entry = this.pointers.entries().next().value;
          if (entry) {
            const [id, point] = entry;
            this.interaction = {
              kind: 'pan',
              pointerId: id,
              startClient: point,
              startSvg: this.clientToSvg(point),
              startView: { ...this.view },
              moved: true,
            };
          }
        }
      }
      return;
    }
    const interaction = this.interaction;
    if (!interaction || interaction.pointerId !== event.pointerId) return;
    this.interaction = null;
    this.release(event.pointerId);
    const client = clientPoint(event);
    const moved =
      'startClient' in interaction
        ? interaction.moved || exceedsDragThreshold(interaction.startClient, client)
        : interaction.moved;

    if (interaction.kind === 'node' && !moved) {
      this.lastPanelClick = null;
      this.callbacks.onSelect(interaction.id);
      return;
    }
    if (interaction.kind === 'pan' && !moved) {
      this.lastPanelClick = null;
      this.callbacks.onSelect(null);
      return;
    }
    if (interaction.kind === 'panel-move' && !moved) {
      // Pointer capture retargets native dblclick to the SVG; detect the second
      // quick press ourselves so double-click-to-edit still works.
      const now = performance.now();
      const previous = this.lastPanelClick;
      if (previous && previous.id === interaction.panelId && now - previous.at < 450) {
        this.lastPanelClick = null;
        const panel = this.state.doc?.panels.find((item) => item.id === interaction.panelId);
        if (panel) this.callbacks.onPanelEdit(panel);
      } else {
        this.lastPanelClick = { id: interaction.panelId, at: now };
      }
    }
  }

  /**
   * @param {PointerEvent} event
   */
  onPointerCancel(event) {
    this.pointers.delete(event.pointerId);
    if (this.pinch) {
      if (this.pinch.pointerIds.includes(event.pointerId)) {
        this.pinch = null;
        this.interaction = null;
      }
      this.release(event.pointerId);
      return;
    }
    if (this.interaction && this.interaction.pointerId === event.pointerId) {
      this.interaction = null;
      this.release(event.pointerId);
    }
  }

  /* ---- Wheel & keyboard ---- */

  /**
   * @param {WheelEvent} event
   */
  onWheel(event) {
    event.preventDefault();
    const current = this.view;
    const factor = event.deltaY < 0 ? 1.12 : 0.89;
    const nextK = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, current.k * factor));
    if (nextK === current.k) return;
    const point = this.clientToSvg({ x: event.clientX, y: event.clientY });
    const oldScale = this.fitScale * current.k;
    const nextScale = this.fitScale * nextK;
    const wx = (point.x - current.x) / oldScale;
    const wy = (point.y - current.y) / oldScale;
    this.view = {
      k: nextK,
      x: point.x - wx * nextScale,
      y: point.y - wy * nextScale,
    };
    this.applyView();
  }

  /**
   * @param {KeyboardEvent} event
   */
  onKeyDown(event) {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    const nodeEl = closestSvg(event.target, '.node');
    if (!nodeEl) return;
    event.preventDefault();
    this.callbacks.onSelect(nodeEl.dataset.nodeId ?? null);
  }
}
