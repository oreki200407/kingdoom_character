/**
 * MapView: renders the world map (public/world_map.webp) at its native pixel
 * size, places characters at their map coordinates, and owns pan/zoom, pinch
 * zoom, marker selection, and edit-mode marker dragging. Document mutations
 * are reported through callbacks, never applied here.
 */
import { MAP_H, MAP_IMAGE_URL, MAP_W } from "../core/constants.js";
import {
    avatarInitial,
    clientPoint,
    exceedsDragThreshold,
    round1,
} from "./geometry.js";
import { esc } from "../core/html.js";
import { hasImageFailed, imageSrc, markImageFailed } from "../core/images.js";
import { fallbackRaceOf, hasMapPosition } from "../data/model.js";

/** @typedef {import("../core/types.js").MapState} MapState */
/** @typedef {import("../core/types.js").Point} Point */
/** @typedef {import("../core/types.js").Race} Race */

/**
 * @typedef {Object} MapViewport
 * @property {number} x
 * @property {number} y
 * @property {number} k
 */

/**
 * @typedef {Object} MapCallbacks
 * @property {(id: string | null) => void} onSelect
 * @property {(id: string, x: number, y: number) => void} onNodeMove
 * @property {(id: string) => void} onNodeRemove
 * @property {(percent: number) => void} [onZoomChange]
 */

/**
 * @typedef {Object} PanInteraction
 * @property {"pan"} kind
 * @property {number} pointerId
 * @property {Point} startClient
 * @property {Point} startLocal
 * @property {MapViewport} startView
 * @property {string | null} pendingNodeId
 * @property {boolean} moved
 */

/**
 * @typedef {Object} MarkerInteraction
 * @property {"marker"} kind
 * @property {number} pointerId
 * @property {string} id
 * @property {Point} startClient
 * @property {number} startX
 * @property {number} startY
 * @property {boolean} moved
 */

/**
 * @typedef {PanInteraction | MarkerInteraction} Interaction
 */

/**
 * @typedef {Object} PinchState
 * @property {[number, number]} pointerIds
 * @property {number} startDistance
 * @property {MapViewport} startView
 * @property {Point} startMidLocal
 */

/**
 * @typedef {Object} Size
 * @property {number} width
 * @property {number} height
 */

/* ------------------------------ Constants ------------------------------- */

const MIN_ZOOM = 1;
const MAX_ZOOM = 5;
/** Zoom multiplier (relative to fit) where dots turn into circular avatars. */
const AVATAR_ZOOM = 1.6;
const FIT_PADDING = 20;

/* ------------------------------- Helpers -------------------------------- */

/**
 * @param {number} value
 * @param {number} min
 * @param {number} max
 * @returns {number}
 */
function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
}

/**
 * Renders the world map inside an existing container. The map image keeps its
 * native pixel dimensions as the world coordinate system; pan/zoom is applied
 * with a CSS transform, and markers stay a constant screen size.
 */
export class MapView {
    /**
     * @param {HTMLElement} container
     * @param {MapCallbacks} callbacks
     */
    constructor(container, callbacks) {
        /** @type {HTMLElement} */
        this.container = container;
        /** @type {MapCallbacks} */
        this.callbacks = callbacks;
        /** @type {MapState} */
        this.state = {
            doc: null,
            selectedId: null,
            editMode: false,
            dark: true,
        };
        /** @type {MapViewport} */
        this.view = { x: 0, y: 0, k: 1 };
        this.fitScale = 1;
        this.fitted = false;
        /** @type {Size} */
        this.size = { width: 0, height: 0 };
        /** @type {Interaction | null} */
        this.interaction = null;
        /** @type {Map<number, Point>} */
        this.pointers = new Map();
        /** @type {PinchState | null} */
        this.pinch = null;
        /** @type {string | null} */
        this.placingId = null;
        /** @type {"place" | "delete"} */
        this.trayMode = "place";

        this.container.innerHTML = `
      <div class="map-world" data-map-world style="width:${MAP_W}px;height:${MAP_H}px">
        <img class="map-world__image" src="${MAP_IMAGE_URL}" width="${MAP_W}" height="${MAP_H}" alt="世界地圖" draggable="false">
        <div class="map-markers" data-map-markers></div>
      </div>
      <div class="map-tray" data-map-tray role="group" aria-label="未定位人物" hidden></div>
      <div class="map-empty" data-map-empty hidden></div>`;
        this.world = /** @type {HTMLElement} */ (
            this.container.querySelector("[data-map-world]")
        );
        this.markers = /** @type {HTMLElement} */ (
            this.container.querySelector("[data-map-markers]")
        );
        this.tray = /** @type {HTMLElement} */ (
            this.container.querySelector("[data-map-tray]")
        );
        this.empty = /** @type {HTMLElement} */ (
            this.container.querySelector("[data-map-empty]")
        );

        this.container.addEventListener("click", (event) =>
            this.onClick(event),
        );
        this.container.addEventListener("pointerdown", (event) =>
            this.onPointerDown(event),
        );
        this.container.addEventListener("pointermove", (event) =>
            this.onPointerMove(event),
        );
        this.container.addEventListener("pointerup", (event) =>
            this.onPointerUp(event),
        );
        this.container.addEventListener("pointercancel", (event) =>
            this.onPointerCancel(event),
        );
        this.container.addEventListener(
            "wheel",
            (event) => this.onWheel(event),
            { passive: false },
        );
        this.container.addEventListener("keydown", (event) =>
            this.onKeyDown(event),
        );
        this.resizeObserver = new ResizeObserver(() => this.onResizeObserved());
        this.resizeObserver.observe(this.container);
    }

    /* ----------------------------- View controls --------------------------- */

    /**
     * @param {Partial<MapState>} nextState
     * @param {{ fit?: boolean }} [options]
     */
    update(nextState, options = {}) {
        this.state = { ...this.state, ...nextState };
        this.render();
        if (options.fit || !this.fitted) {
            const size = this.readSize();
            if (size.width > 1 && size.height > 1) {
                this.size = size;
                this.fitInternal();
            }
        }
        this.applyView();
    }

    /** Called when the map tab becomes visible so it can fit its real size. */
    show() {
        const size = this.readSize();
        if (size.width <= 1 || size.height <= 1) return;
        if (!this.fitted) {
            this.size = size;
            this.fitInternal();
        } else {
            this.syncSize(size);
        }
        this.applyView();
    }

    /** @returns {Size} */
    readSize() {
        const rect = this.container.getBoundingClientRect();
        return { width: rect.width, height: rect.height };
    }

    /**
     * Recompute the fit scale for the current viewport size.
     */
    computeFitScale() {
        const usableW = Math.max(1, this.size.width - FIT_PADDING * 2);
        const usableH = Math.max(1, this.size.height - FIT_PADDING * 2);
        // Never upscale the map past its native pixel size at 100%.
        this.fitScale = Math.min(
            1,
            Math.max(0.05, Math.min(usableW / MAP_W, usableH / MAP_H)),
        );
    }

    fitInternal() {
        this.computeFitScale();
        this.view = {
            k: 1,
            x: (this.size.width - MAP_W * this.fitScale) / 2,
            y: (this.size.height - MAP_H * this.fitScale) / 2,
        };
        this.fitted = true;
    }

    /**
     * Keep the map point at the viewport center when the viewport changes size.
     * @param {Size} size
     */
    syncSize(size) {
        const prev = this.size;
        if (
            Math.abs(prev.width - size.width) < 0.5 &&
            Math.abs(prev.height - size.height) < 0.5
        ) {
            return;
        }
        if (!this.fitted || prev.width <= 1 || prev.height <= 1) {
            this.size = size;
            this.fitInternal();
            return;
        }
        const oldScale = this.fitScale * this.view.k;
        const centerX = (prev.width / 2 - this.view.x) / oldScale;
        const centerY = (prev.height / 2 - this.view.y) / oldScale;
        this.size = size;
        this.computeFitScale();
        const scale = this.fitScale * this.view.k;
        this.view = {
            k: this.view.k,
            x: size.width / 2 - centerX * scale,
            y: size.height / 2 - centerY * scale,
        };
    }

    onResizeObserved() {
        const size = this.readSize();
        if (size.width <= 1 || size.height <= 1) return;
        if (!this.fitted) {
            this.size = size;
            this.fitInternal();
            this.applyView();
            return;
        }
        const prev = this.size;
        if (
            Math.abs(prev.width - size.width) < 0.5 &&
            Math.abs(prev.height - size.height) < 0.5
        ) {
            return;
        }
        this.syncSize(size);
        this.applyView();
    }

    resetView() {
        if (!this.fitted) return;
        this.fitInternal();
        this.applyView();
    }

    /**
     * @param {number} factor
     */
    zoomAtCenter(factor) {
        const current = this.view;
        const nextK = clamp(current.k * factor, MIN_ZOOM, MAX_ZOOM);
        if (nextK === current.k) return;
        const center = { x: this.size.width / 2, y: this.size.height / 2 };
        const oldScale = this.fitScale * current.k;
        const nextScale = this.fitScale * nextK;
        const mapX = (center.x - current.x) / oldScale;
        const mapY = (center.y - current.y) / oldScale;
        this.view = {
            k: nextK,
            x: center.x - mapX * nextScale,
            y: center.y - mapY * nextScale,
        };
        this.applyView();
    }

    zoomIn() {
        this.zoomAtCenter(1.15);
    }

    zoomOut() {
        this.zoomAtCenter(0.87);
    }

    /** @returns {number} */
    getZoomPercent() {
        return Math.round(this.view.k * 100);
    }

    /** Cancels "pick an unplaced character, then click the map" placement. */
    cancelPlacing() {
        if (!this.placingId) return false;
        this.placingId = null;
        this.render();
        return true;
    }

    emitZoom() {
        this.callbacks.onZoomChange?.(this.getZoomPercent());
    }

    applyView() {
        const scale = this.fitScale * this.view.k;
        this.world.style.transform = `translate(${this.view.x}px, ${this.view.y}px) scale(${scale})`;
        this.world.style.setProperty("--map-inv-scale", String(1 / scale));
        this.container.classList.toggle(
            "map-view--zoomed",
            this.view.k >= AVATAR_ZOOM,
        );
        this.container.classList.toggle(
            "is-editing",
            Boolean(this.state.editMode),
        );
        this.emitZoom();
    }

    /* ----------------------------- Rendering ------------------------------ */

    render() {
        const { doc, selectedId, editMode } = this.state;
        this.container.classList.toggle("is-editing", Boolean(editMode));
        this.container.classList.toggle(
            "map-view--delete-mode",
            Boolean(editMode) && this.trayMode === "delete",
        );
        if (!doc) {
            this.markers.innerHTML = "";
            this.tray.hidden = true;
            this.tray.innerHTML = "";
            this.empty.hidden = true;
            return;
        }
        const placed = doc.nodes.filter(hasMapPosition);
        this.empty.hidden = placed.length > 0;
        this.empty.textContent = editMode
            ? "尚未在地圖上標記人物位置。請從左上角清單點選人物，再點擊地圖放置；也可以開啟人物編輯視窗填寫地圖座標。"
            : "尚未在地圖上標記人物位置。開啟編輯模式後，可於人物編輯視窗填寫地圖 X／Y 座標。";
        this.renderTray(doc, editMode);
        /** @type {Record<string, Race | undefined>} */
        const raceById = Object.fromEntries(
            doc.races.map((race) => [race.id, race]),
        );
        const fallbackRace = fallbackRaceOf(doc);
        this.markers.innerHTML = placed
            .map((node) => {
                const race = raceById[node.race] || fallbackRace;
                const colors = race?.colors ?? {
                    fill: "#e5e9ed",
                    stroke: "#788592",
                    text: "#3c4853",
                };
                const fill = colors.fill;
                const selected = selectedId === node.id;
                const label = node.role
                    ? `${node.name}，${node.role}`
                    : node.name;
                const image =
                    node.image && !hasImageFailed(node.image)
                        ? `<img class="map-marker__img" data-image-url="${esc(node.image)}" src="${esc(imageSrc(node.image))}" alt="">`
                        : "";
                const x = node.mapX ?? 0;
                const y = node.mapY ?? 0;
                return `<div class="map-marker${selected ? " is-selected" : ""}" data-map-node="${esc(node.id)}" role="button" tabindex="0" aria-label="${esc(label)}" aria-pressed="${selected}" title="${esc(node.name)}${node.role ? ` — ${esc(node.role)}` : ""}" style="left:${x}px;top:${y}px;--marker-bg:${esc(fill)};--marker-stroke:${esc(colors.stroke)};--marker-text:${esc(colors.text)}">
          <span class="map-marker__dot" aria-hidden="true"></span>
          <span class="map-marker__avatar" aria-hidden="true">
            <span class="map-marker__initial"${image ? " hidden" : ""}>${esc(avatarInitial(node.name))}</span>
            ${image}
          </span>
        </div>`;
            })
            .join("");
        this.markers.querySelectorAll(".map-marker__img").forEach((element) => {
            const img = /** @type {HTMLImageElement} */ (element);
            img.addEventListener(
                "error",
                () => {
                    markImageFailed(img.getAttribute("data-image-url") ?? "");
                    img.hidden = true;
                    const initial = img.parentElement?.querySelector(
                        ".map-marker__initial",
                    );
                    if (initial instanceof HTMLElement) initial.hidden = false;
                },
                { once: true },
            );
        });
    }

    /**
     * Edit-mode tray listing characters without a map position. In place mode
     * pick one then click the map; in delete mode the list is locked and
     * clicking a placed marker removes it from the map.
     * @param {import("../core/types.js").KingdomDocument} doc
     * @param {boolean} editMode
     */
    renderTray(doc, editMode) {
        if (!editMode) {
            this.placingId = null;
            this.trayMode = "place";
            this.tray.hidden = true;
            this.tray.innerHTML = "";
            return;
        }
        if (!doc.nodes.length) {
            this.tray.hidden = true;
            this.tray.innerHTML = "";
            return;
        }
        const deleteMode = this.trayMode === "delete";
        const unplaced = doc.nodes.filter((node) => !hasMapPosition(node));
        const placing = !deleteMode && this.placingId
            ? unplaced.find((node) => node.id === this.placingId)
            : undefined;
        if (!placing) this.placingId = null;
        this.tray.hidden = false;
        const tip = deleteMode
            ? "刪除模式：點擊地圖上的標記即可從地圖移除（角色與連線會保留）"
            : placing
              ? `點擊地圖放置「${esc(placing.name)}」`
              : unplaced.length
                ? "放置模式：點選人物後再點擊地圖放置"
                : "所有人物都已放置在地圖上";
        const list = unplaced.length
            ? `<div class="map-tray__list"${deleteMode ? ' aria-disabled="true"' : ""}>${unplaced
                  .map((node) =>
                      deleteMode
                          ? `<button class="map-tray__item" type="button" disabled>${esc(node.name)}</button>`
                          : `<button class="map-tray__item${node.id === this.placingId ? " active" : ""}" type="button" data-map-place="${esc(node.id)}" aria-pressed="${node.id === this.placingId}">${esc(node.name)}</button>`,
                  )
                  .join("")}</div>`
            : "";
        this.tray.innerHTML = `<div class="map-tray__head">
            <div class="map-tray__modes" role="group" aria-label="地圖編輯模式">
              <button class="map-tray__mode${deleteMode ? "" : " active"}" type="button" data-map-mode="place" aria-pressed="${!deleteMode}">放置</button>
              <button class="map-tray__mode map-tray__mode--danger${deleteMode ? " active" : ""}" type="button" data-map-mode="delete" aria-pressed="${deleteMode}">刪除</button>
            </div>
          </div>
          <span class="map-tray__tip">${tip}</span>${list}`;
    }

    /* ------------------------ Coordinates & captures ------------------------ */

    /**
     * @param {Point} client
     * @returns {Point}
     */
    clientToLocal(client) {
        const rect = this.container.getBoundingClientRect();
        return {
            x: client.x - rect.left,
            y: client.y - rect.top,
        };
    }

    /**
     * @param {Point} local
     * @returns {Point}
     */
    localToMap(local) {
        const scale = this.fitScale * this.view.k;
        return {
            x: round1(clamp((local.x - this.view.x) / scale, 0, MAP_W)),
            y: round1(clamp((local.y - this.view.y) / scale, 0, MAP_H)),
        };
    }

    /**
     * Places the character chosen in the edit-mode tray at `local`.
     * @param {Point} local
     * @returns {boolean}
     */
    placeAtLocal(local) {
        const id = this.placingId;
        if (!id) return false;
        this.placingId = null;
        const point = this.localToMap(local);
        this.callbacks.onNodeMove(id, point.x, point.y);
        return true;
    }

    /**
     * @param {number} pointerId
     */
    capture(pointerId) {
        try {
            this.container.setPointerCapture(pointerId);
        } catch {
            // The pointer may already be gone.
        }
    }

    /**
     * @param {number} pointerId
     */
    release(pointerId) {
        try {
            if (this.container.hasPointerCapture(pointerId)) {
                this.container.releasePointerCapture(pointerId);
            }
        } catch {
            // Ignore browsers that already dropped capture.
        }
    }

    /* ------------------------------- Events ------------------------------- */

    /* ---- Two-finger pinch zoom ---- */

    startPinch() {
        const entries = [...this.pointers.entries()];
        if (entries.length < 2) return;
        const [idA, a] = entries[0];
        const [idB, b] = entries[1];
        const midClient = {
            x: (a.x + b.x) / 2,
            y: (a.y + b.y) / 2,
        };
        // A second finger turns the gesture into pinch-zoom; abandon any drag
        // or pan that the first finger had started.
        this.interaction = null;
        this.container.classList.remove("is-panning");
        this.pinch = {
            pointerIds: [idA, idB],
            startDistance: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)),
            startView: { ...this.view },
            startMidLocal: this.clientToLocal(midClient),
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
        const midLocal = this.clientToLocal({
            x: (a.x + b.x) / 2,
            y: (a.y + b.y) / 2,
        });
        const nextK = clamp(
            pinch.startView.k * (distance / pinch.startDistance),
            MIN_ZOOM,
            MAX_ZOOM,
        );
        const oldScale = this.fitScale * pinch.startView.k;
        const nextScale = this.fitScale * nextK;
        const mapX = (pinch.startMidLocal.x - pinch.startView.x) / oldScale;
        const mapY = (pinch.startMidLocal.y - pinch.startView.y) / oldScale;
        this.view = {
            k: nextK,
            x: midLocal.x - mapX * nextScale,
            y: midLocal.y - mapY * nextScale,
        };
        this.applyView();
    }

    /* ---- Pointer interactions (pan, marker click / drag) ---- */

    /**
     * @param {MouseEvent} event
     */
    onClick(event) {
        if (!(event.target instanceof Element)) return;
        if (!this.state.editMode) return;
        const modeButton = event.target.closest("[data-map-mode]");
        if (modeButton instanceof HTMLElement) {
            const mode =
                modeButton.dataset.mapMode === "delete" ? "delete" : "place";
            if (this.trayMode !== mode) {
                this.trayMode = mode;
                this.placingId = null;
                this.render();
            }
            return;
        }
        const item = event.target.closest("[data-map-place]");
        if (!(item instanceof HTMLElement) || this.trayMode === "delete") return;
        const id = item.dataset.mapPlace ?? null;
        if (!id) return;
        this.placingId = this.placingId === id ? null : id;
        this.render();
        if (this.placingId) {
            const buttons = this.tray.querySelectorAll("[data-map-place]");
            buttons.forEach((button) => {
                if (
                    button instanceof HTMLElement &&
                    button.dataset.mapPlace === id
                ) {
                    button.focus();
                }
            });
        }
    }

    /**
     * @param {PointerEvent} event
     */
    onPointerDown(event) {
        if (event.button !== 0) return;
        if (
            event.target instanceof Element &&
            event.target.closest("[data-map-tray]")
        ) {
            return;
        }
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
        const markerEl =
            event.target instanceof Element
                ? /** @type {HTMLElement | null} */ (
                      event.target.closest("[data-map-node]")
                  )
                : null;
        const markerId = markerEl?.dataset.mapNode ?? null;
        const node = markerId
            ? doc.nodes.find((item) => item.id === markerId)
            : undefined;
        const startClient = clientPoint(event);

        if (
            this.state.editMode &&
            this.trayMode !== "delete" &&
            node &&
            hasMapPosition(node)
        ) {
            event.preventDefault();
            this.interaction = {
                kind: "marker",
                pointerId: event.pointerId,
                id: node.id,
                startClient,
                startX: node.mapX ?? 0,
                startY: node.mapY ?? 0,
                moved: false,
            };
            this.capture(event.pointerId);
            return;
        }

        event.preventDefault();
        this.interaction = {
            kind: "pan",
            pointerId: event.pointerId,
            startClient,
            startLocal: this.clientToLocal(startClient),
            startView: { ...this.view },
            pendingNodeId: markerId,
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
            if (this.pinch.pointerIds.includes(event.pointerId))
                this.onPinchMove();
            return;
        }
        const interaction = this.interaction;
        if (!interaction || interaction.pointerId !== event.pointerId) return;
        const client = clientPoint(event);

        if (interaction.kind === "pan") {
            if (
                !interaction.moved &&
                !exceedsDragThreshold(interaction.startClient, client)
            ) {
                return;
            }
            interaction.moved = true;
            this.container.classList.add("is-panning");
            const local = this.clientToLocal(client);
            this.view = {
                ...interaction.startView,
                x: interaction.startView.x + (local.x - interaction.startLocal.x),
                y: interaction.startView.y + (local.y - interaction.startLocal.y),
            };
            this.applyView();
            return;
        }

        if (interaction.kind === "marker") {
            if (
                !interaction.moved &&
                !exceedsDragThreshold(interaction.startClient, client)
            ) {
                return;
            }
            interaction.moved = true;
            const scale = this.fitScale * this.view.k;
            const dx = (client.x - interaction.startClient.x) / scale;
            const dy = (client.y - interaction.startClient.y) / scale;
            this.callbacks.onNodeMove(
                interaction.id,
                round1(clamp(interaction.startX + dx, 0, MAP_W)),
                round1(clamp(interaction.startY + dy, 0, MAP_H)),
            );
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
                // The finger still on screen continues as a pan without
                // selecting; `moved: true` also suppresses tap-to-deselect.
                if (this.pointers.size === 1) {
                    const entry = this.pointers.entries().next().value;
                    if (entry) {
                        const [id, point] = entry;
                        this.interaction = {
                            kind: "pan",
                            pointerId: id,
                            startClient: point,
                            startLocal: this.clientToLocal(point),
                            startView: { ...this.view },
                            pendingNodeId: null,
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
        this.container.classList.remove("is-panning");
        this.release(event.pointerId);
        const client = clientPoint(event);
        const moved =
            interaction.moved ||
            exceedsDragThreshold(interaction.startClient, client);

        if (interaction.kind === "marker" && !moved) {
            if (
                this.state.editMode &&
                this.placeAtLocal(this.clientToLocal(client))
            ) {
                return;
            }
            this.callbacks.onSelect(interaction.id);
            return;
        }
        if (interaction.kind === "pan" && !moved) {
            if (
                this.state.editMode &&
                this.placeAtLocal(this.clientToLocal(client))
            ) {
                return;
            }
            if (
                this.state.editMode &&
                this.trayMode === "delete" &&
                interaction.pendingNodeId
            ) {
                const target = this.state.doc?.nodes.find(
                    (node) => node.id === interaction.pendingNodeId,
                );
                if (target && hasMapPosition(target)) {
                    this.callbacks.onNodeRemove(target.id);
                    return;
                }
            }
            this.callbacks.onSelect(interaction.pendingNodeId);
        }
    }

    /**
     * @param {PointerEvent} event
     */
    onPointerCancel(event) {
        this.pointers.delete(event.pointerId);
        this.container.classList.remove("is-panning");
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
        if (!this.fitted) return;
        if (
            event.target instanceof Element &&
            event.target.closest("[data-map-tray]")
        ) {
            return;
        }
        event.preventDefault();
        const current = this.view;
        const factor = event.deltaY < 0 ? 1.12 : 0.89;
        const nextK = clamp(current.k * factor, MIN_ZOOM, MAX_ZOOM);
        if (nextK === current.k) return;
        const local = this.clientToLocal(clientPoint(event));
        const oldScale = this.fitScale * current.k;
        const nextScale = this.fitScale * nextK;
        const mapX = (local.x - current.x) / oldScale;
        const mapY = (local.y - current.y) / oldScale;
        this.view = {
            k: nextK,
            x: local.x - mapX * nextScale,
            y: local.y - mapY * nextScale,
        };
        this.applyView();
    }

    /**
     * @param {KeyboardEvent} event
     */
    onKeyDown(event) {
        if (event.key !== "Enter" && event.key !== " ") return;
        if (!(event.target instanceof Element)) return;
        const marker = event.target.closest("[data-map-node]");
        if (!(marker instanceof HTMLElement)) return;
        event.preventDefault();
        const id = marker.dataset.mapNode ?? null;
        if (this.state.editMode && this.trayMode === "delete" && id) {
            const node = this.state.doc?.nodes.find((item) => item.id === id);
            if (node && hasMapPosition(node)) {
                this.callbacks.onNodeRemove(id);
                return;
            }
        }
        this.callbacks.onSelect(id);
    }
}
