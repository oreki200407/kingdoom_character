/**
 * Form field template builders and value validators shared by edit dialogs.
 */
import { esc } from "../core/html.js";

/**
 * @typedef {Object} InputFieldOptions
 * @property {string} [type]
 * @property {boolean} [full]
 * @property {number | string} [step]
 * @property {number} [min]
 * @property {number} [max]
 * @property {boolean} [disabled]
 * @property {string} [placeholder]
 * @property {string} [attrs]
 */

/**
 * @typedef {Object} TextareaFieldOptions
 * @property {boolean} [full]
 * @property {number} [rows]
 */

/**
 * @param {string} name
 * @returns {string}
 */
function fieldId(name) {
    return `f_${name}`;
}

/**
 * @param {string} label
 * @param {string} name
 * @param {unknown} value
 * @param {InputFieldOptions} [options]
 * @returns {string}
 */
export function inputField(label, name, value, options = {}) {
    const {
        type = "text",
        full = false,
        step,
        min,
        max,
        disabled = false,
        placeholder = "",
        attrs = "",
    } = options;
    const cls = `form-field${full ? " form-field--full" : ""}`;
    return `<div class="${cls}">
    <label for="${fieldId(name)}">${esc(label)}</label>
    <input id="${fieldId(name)}" name="${esc(name)}" type="${esc(type)}" value="${esc(value ?? "")}"${type === "number" ? ` step="${step ?? "any"}"` : ""}${min !== undefined ? ` min="${min}"` : ""}${max !== undefined ? ` max="${max}"` : ""}${disabled ? " disabled" : ""}${placeholder ? ` placeholder="${esc(placeholder)}"` : ""} ${attrs}>
  </div>`;
}

/**
 * @param {string} label
 * @param {string} name
 * @param {unknown} value
 * @param {TextareaFieldOptions} [options]
 * @returns {string}
 */
export function textareaField(label, name, value, options = {}) {
    const { full = false, rows = 5 } = options;
    const cls = `form-field${full ? " form-field--full" : ""}`;
    return `<div class="${cls}">
    <label for="${fieldId(name)}">${esc(label)}</label>
    <textarea id="${fieldId(name)}" name="${esc(name)}" rows="${rows}">${esc(value ?? "")}</textarea>
  </div>`;
}

/**
 * @param {string} label
 * @param {string} name
 * @param {string} value
 * @param {[string, string][]} options
 * @param {boolean} [full]
 * @returns {string}
 */
export function selectField(label, name, value, options, full = false) {
    const cls = `form-field${full ? " form-field--full" : ""}`;
    const opts = options
        .map(
            ([optionValue, optionLabel]) =>
                `<option value="${esc(optionValue)}"${optionValue === value ? " selected" : ""}>${esc(optionLabel)}</option>`,
        )
        .join("");
    return `<div class="${cls}">
    <label for="${fieldId(name)}">${esc(label)}</label>
    <select id="${fieldId(name)}" name="${esc(name)}">${opts}</select>
  </div>`;
}

/**
 * @param {FormData} fd
 * @param {string} name
 * @param {string} label
 * @returns {string}
 */
export function requiredText(fd, name, label) {
    const value = String(fd.get(name) ?? "").trim();
    if (!value) throw new Error(`${label}不可空白`);
    return value;
}

/**
 * @param {FormData} fd
 * @param {string} name
 * @param {string} label
 * @returns {number}
 */
export function requiredNumber(fd, name, label) {
    const raw = String(fd.get(name) ?? "").trim();
    const value = Number(raw);
    if (raw === "" || !Number.isFinite(value))
        throw new Error(`${label}必須是有效數字`);
    return value;
}

/**
 * Blank input becomes `undefined`; any non-numeric input is rejected.
 * @param {FormData} fd
 * @param {string} name
 * @param {string} label
 * @returns {number | undefined}
 */
export function optionalNumber(fd, name, label) {
    const raw = String(fd.get(name) ?? "").trim();
    if (raw === "") return undefined;
    const value = Number(raw);
    if (!Number.isFinite(value)) throw new Error(`${label}必須是有效數字`);
    return value;
}

/**
 * @param {unknown} value
 * @param {string} fallback
 * @returns {string}
 */
export function normalizeHex(value, fallback) {
    const text = String(value ?? "").trim();
    return /^#[0-9a-fA-F]{6}$/.test(text) ? text : fallback;
}

const IMAGE_URL_PATTERN = /^(?:https?:\/\/|\/\/|\/|\.\/|data:image\/)/i;
const URL_SCHEME_PATTERN = /^[a-z][a-z0-9+.-]*:/i;

/**
 * @param {unknown} value
 * @returns {string}
 */
export function normalizeImageUrl(value) {
    return String(value ?? "").trim();
}

/**
 * Short value shown in the edit form: images stored under `base` are shown as
 * just their filename; external URLs and other paths are shown as-is.
 * @param {unknown} value
 * @param {string} base
 * @returns {string}
 */
export function imageFieldValue(value, base) {
    const text = normalizeImageUrl(value);
    return text.startsWith(base) ? text.slice(base.length) : text;
}

/**
 * Stored URL for an edit-form value. Bare filenames get `base` prefixed;
 * `http(s)://`, `//`, `/`, `./`, and `data:image/` values are kept as-is.
 * @param {unknown} value
 * @param {string} base
 * @returns {string}
 */
export function resolveImageUrl(value, base) {
    const text = normalizeImageUrl(value);
    if (!text) return "";
    if (IMAGE_URL_PATTERN.test(text)) return text;
    return `${base}${text.replace(/^\/+/, "")}`;
}

/**
 * @param {FormData} fd
 * @param {string} name
 * @param {string} label
 * @param {string} base directory prefix for bare filenames
 * @returns {string}
 */
export function requiredImageUrl(fd, name, label, base) {
    const value = normalizeImageUrl(fd.get(name));
    if (!value) return "";
    if (IMAGE_URL_PATTERN.test(value)) return value;
    if (URL_SCHEME_PATTERN.test(value)) {
        throw new Error(
            `${label}網址格式不支援，請填檔名（例如 tim.png）或完整的 http(s) 網址`,
        );
    }
    if (value.split("/").includes("..")) {
        throw new Error(`${label}檔名不可包含 ..`);
    }
    return resolveImageUrl(value, base);
}
