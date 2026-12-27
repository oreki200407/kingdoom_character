/**
 * Local edit-session persistence in localStorage.
 *
 * The working document and the last exported/loaded baseline live in
 * localStorage while an edit session is open. Ending edit mode keeps both, so
 * the preview still shows the edits and re-entering edit mode continues them.
 * Only leaving/closing the page clears the session (after the unexported-change
 * warning when needed).
 */
import * as model from "./model.js";
import { showToast } from "../ui/render.js";
import { snapshotOf, state } from "../core/state.js";

/** @typedef {import("../core/types.js").KingdomDocument} KingdomDocument */

const EDIT_SESSION_KEY = "kingdom-edit-session-v1";
const EDIT_SESSION_VERSION = 1;

/** @type {number | null} */
let draftSaveTimer = null;
let draftStorageWarningShown = false;

/**
 * @returns {{ doc: KingdomDocument, baselineSnapshot: string | null } | null}
 */
export function readEditSession() {
    let raw;
    try {
        raw = localStorage.getItem(EDIT_SESSION_KEY);
    } catch {
        return null;
    }
    if (!raw) return null;
    let parsed;
    try {
        parsed = JSON.parse(raw);
    } catch {
        return null;
    }
    if (!parsed || parsed.version !== EDIT_SESSION_VERSION) return null;
    try {
        if (model.validateDocument(parsed.doc) !== null) return null;
    } catch {
        return null;
    }
    /** @type {string | null} */
    let baselineSnapshot = null;
    if (typeof parsed.baselineSnapshot === "string") {
        try {
            const baselineDoc = JSON.parse(parsed.baselineSnapshot);
            if (model.validateDocument(baselineDoc) === null) {
                baselineSnapshot = snapshotOf(baselineDoc);
            }
        } catch {
            // Fall back to the published data/*.json baseline.
        }
    }
    return { doc: parsed.doc, baselineSnapshot };
}

export function persistEditSession() {
    if (!state.editSessionActive || !state.doc) return;
    try {
        localStorage.setItem(
            EDIT_SESSION_KEY,
            JSON.stringify({
                version: EDIT_SESSION_VERSION,
                doc: state.doc,
                baselineSnapshot: state.baselineSnapshot,
                savedAt: Date.now(),
            }),
        );
    } catch {
        if (!draftStorageWarningShown) {
            draftStorageWarningShown = true;
            showToast("此瀏覽器無法暫存編輯進度，離開頁面可能會遺失變更");
        }
    }
}

/** Batch rapid drag updates; tab switches and export flush the latest state. */
export function scheduleEditSessionSave() {
    if (!state.editMode) return;
    if (draftSaveTimer !== null) window.clearTimeout(draftSaveTimer);
    draftSaveTimer = window.setTimeout(() => {
        draftSaveTimer = null;
        persistEditSession();
    }, 150);
}

export function flushEditSessionSave() {
    if (draftSaveTimer !== null) {
        window.clearTimeout(draftSaveTimer);
        draftSaveTimer = null;
    }
    persistEditSession();
}

export function clearEditSession() {
    if (draftSaveTimer !== null) {
        window.clearTimeout(draftSaveTimer);
        draftSaveTimer = null;
    }
    draftStorageWarningShown = false;
    state.editSessionActive = false;
    try {
        localStorage.removeItem(EDIT_SESSION_KEY);
    } catch {
        // Storage can be unavailable in private modes; nothing else to clear.
    }
}
