/**
 * HTML/SVG template helpers.
 */

/** @type {Record<string, string>} */
const ESCAPES = {
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
};

/**
 * Escape a value before interpolating it into an HTML or SVG template.
 * @param {unknown} value
 * @returns {string}
 */
export function esc(value) {
    return String(value ?? "").replace(/[&<>"']/g, (ch) => ESCAPES[ch]);
}
