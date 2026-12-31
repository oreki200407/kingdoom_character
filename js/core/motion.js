/**
 * Native Web Animations helpers shared by the site's motion code.
 * The project stays dependency-free, so motion is expressed with the
 * browser's own `Element.animate`; every helper respects
 * `prefers-reduced-motion` and falls back to the stylesheet's final state.
 */

/**
 * @typedef {Object} MotionOptions
 * @property {number} [duration] Milliseconds, default 400.
 * @property {number} [delay] Milliseconds, default 0.
 * @property {string} [easing] CSS easing string.
 * @property {FillMode} [fill] Fill mode, default "both".
 */

const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

/**
 * Whether the visitor asked the system to reduce motion.
 * @returns {boolean}
 */
export function prefersReducedMotion() {
    return (
        typeof window.matchMedia === "function" &&
        window.matchMedia(REDUCED_MOTION_QUERY).matches
    );
}

/**
 * Run one Web Animation. Returns null when motion is reduced or the element
 * cannot animate, so callers can treat it as "show the final state at once".
 * @param {Element | null | undefined} target
 * @param {Keyframe[]} keyframes
 * @param {MotionOptions} [options]
 * @returns {Animation | null}
 */
export function animate(target, keyframes, options = {}) {
    if (!(target instanceof Element)) return null;
    if (prefersReducedMotion()) return null;
    if (typeof target.animate !== "function") return null;
    return target.animate(keyframes, {
        duration: options.duration ?? 400,
        delay: options.delay ?? 0,
        easing: options.easing ?? "cubic-bezier(0.22, 1, 0.36, 1)",
        fill: options.fill ?? "both",
    });
}
