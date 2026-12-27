/**
 * Image loading helpers shared by the graph, map, profile card, and dialogs.
 *
 * - `imageSrc()` appends a cache-busting version query so replacing an image
 *   file at the same path is picked up on a normal reload (static hosting
 *   sends no Cache-Control, and browsers may keep serving the old bytes).
 * - Failed URLs are remembered for the session so prefilled paths that point
 *   at files not added yet are not requested over and over on every re-render.
 */

/** Bump when replacing image files whose paths stay the same. */
const IMAGE_VERSION = "2";

/** @type {Set<string>} */
const failedImageUrls = new Set();

/**
 * @param {string} url
 * @returns {string}
 */
export function imageSrc(url) {
    if (!url) return "";
    if (/^(?:data|blob):/i.test(url)) return url;
    const hashIndex = url.indexOf("#");
    const base = hashIndex >= 0 ? url.slice(0, hashIndex) : url;
    const hash = hashIndex >= 0 ? url.slice(hashIndex) : "";
    const separator = base.includes("?") ? "&" : "?";
    return `${base}${separator}v=${IMAGE_VERSION}${hash}`;
}

/**
 * @param {string} url
 * @returns {boolean}
 */
export function hasImageFailed(url) {
    return failedImageUrls.has(url);
}

/**
 * @param {string} url
 */
export function markImageFailed(url) {
    if (url) failedImageUrls.add(url);
}
