/**
 * Motion timelines for the 角色檔案 tab: full-page entrance and directional
 * character/year transitions, the radar draw-in, and the collapsible
 * 戰力數值 panel. Rendering lives in character-list.js; this module only
 * queries the rendered hooks and runs Web Animations that settle back to the
 * stylesheet's base state.
 */
import { animate, prefersReducedMotion } from "../core/motion.js";

const EASE_OUT = "cubic-bezier(0.22, 1, 0.36, 1)";
const EASE_IN = "cubic-bezier(0.55, 0, 0.9, 0.45)";
const EASE_EDITORIAL = "cubic-bezier(0.86, 0, 0.07, 1)";
const EASE_BACK = "cubic-bezier(0.34, 1.56, 0.64, 1)";

/** Animations currently driving page enter/exit; cancelled on re-entry. */
/** @type {Set<Animation>} */
const running = new Set();

/**
 * @param {ParentNode} root
 * @param {string} selector
 * @returns {Element[]}
 */
function all(root, selector) {
    return Array.from(root.querySelectorAll(selector));
}

/**
 * Start a tracked animation. Unless `release` is false, the animation is
 * cancelled once it finishes so the CSS base styles (hover, transitions)
 * resume without a lingering fill.
 * @param {Set<Animation>} bag
 * @param {Element | null} target
 * @param {Keyframe[]} keyframes
 * @param {import("../core/motion.js").MotionOptions} options
 * @param {boolean} [release]
 * @returns {Animation | null}
 */
function play(bag, target, keyframes, options, release = true) {
    const animation = animate(target, keyframes, options);
    if (!animation) return null;
    bag.add(animation);
    animation.finished
        .then(() => {
            bag.delete(animation);
            if (release) animation.cancel();
        })
        .catch(() => {
            bag.delete(animation);
        });
    return animation;
}

/**
 * @param {(Animation | null | undefined)[]} animations
 * @returns {Promise<void>}
 */
function settle(animations) {
    const list = animations.filter(
        (animation) => animation instanceof Animation,
    );
    return Promise.all(
        list.map((animation) => animation.finished.catch(() => undefined)),
    ).then(() => undefined);
}

/** Cancel everything currently animating the character page. */
export function cancelCharacterMotion() {
    for (const animation of running) animation.cancel();
    running.clear();
}

/**
 * @param {number} x
 * @param {number} y
 * @returns {Keyframe[]}
 */
function offsetFrames(x, y) {
    return [
        { opacity: 0, transform: `translate(${x}px, ${y}px)` },
        { opacity: 1, transform: "translate(0px, 0px)" },
    ];
}

/**
 * Exit animation run on the outgoing page before it is replaced.
 * @param {ParentNode} root
 * @param {{ mode: "character" | "year" | "refresh", direction?: string }} options
 * @returns {Promise<void>}
 */
export function playCharacterExit(root, { mode, direction = "none" }) {
    const page = root.querySelector(".cv-page");
    if (!page) return Promise.resolve();
    /** @type {(Animation | null)[]} */
    const animations = [];
    if (mode === "character") {
        // Moving to the next profile sends content out to the left; going
        // back sends it out to the right.
        const exit = direction === "prev" ? 1 : -1;
        page.setAttribute("data-cv-leaving", "");
        for (const el of all(page, ".cv-panel > *")) {
            animations.push(
                play(
                    running,
                    el,
                    [
                        { opacity: 1, transform: "translateX(0px)" },
                        {
                            opacity: 0,
                            transform: `translateX(${exit * 28}px)`,
                        },
                    ],
                    { duration: 190, easing: EASE_IN },
                ),
            );
        }
        animations.push(
            play(
                running,
                page.querySelector(".cv-stage__numeral"),
                [
                    { opacity: 0.7, transform: "translateX(0px)" },
                    {
                        opacity: 0,
                        transform: `translateX(${exit * 20}px)`,
                    },
                ],
                { duration: 170, easing: EASE_IN },
            ),
        );
        animations.push(
            play(
                running,
                page.querySelector(".cv-stage__backdrop"),
                [
                    { opacity: 1, transform: "rotate(0deg) scale(1)" },
                    {
                        opacity: 0,
                        transform: `rotate(${exit * 3}deg) scale(1.04)`,
                    },
                ],
                { duration: 200, easing: EASE_IN },
            ),
        );
        animations.push(
            play(
                running,
                page.querySelector(".cv-stage__frame"),
                [
                    { opacity: 1, transform: "translateX(0px) scale(1)" },
                    {
                        opacity: 0,
                        transform: `translateX(${exit * 44}px) scale(0.985)`,
                    },
                ],
                { duration: 220, easing: EASE_IN },
            ),
        );
        const horizontal = ringIsHorizontal(page);
        for (const item of all(page, ".cv-ring__list li")) {
            animations.push(
                play(
                    running,
                    item,
                    [
                        { opacity: 1, transform: "translate(0px, 0px)" },
                        {
                            opacity: 0,
                            transform: horizontal
                                ? `translate(${exit * 14}px, 0px)`
                                : `translate(0px, ${exit * 14}px)`,
                        },
                    ],
                    { duration: 170, easing: EASE_IN },
                ),
            );
        }
        for (const el of all(page, ".cv-ring__nav, .cv-ring__count")) {
            animations.push(
                play(
                    running,
                    el,
                    [{ opacity: 1 }, { opacity: 0 }],
                    { duration: 150, easing: EASE_IN },
                ),
            );
        }
        animations.push(
            play(
                running,
                page.querySelector(".cv-ability"),
                [
                    { opacity: 1, transform: "translateX(0px)" },
                    {
                        opacity: 0,
                        transform: `translateX(${exit * 18}px)`,
                    },
                ],
                { duration: 170, easing: EASE_IN },
            ),
        );
    } else if (mode === "year") {
        // Newer years scroll content up and out; older years push it down.
        const exit = direction === "older" ? 1 : -1;
        page.setAttribute("data-cv-leaving", "");
        for (const el of all(
            page,
            ".cv-titleblock, .cv-meta, .cv-about, .cv-block",
        )) {
            animations.push(
                play(
                    running,
                    el,
                    [
                        { opacity: 1, transform: "translateY(0px)" },
                        {
                            opacity: 0,
                            transform: `translateY(${exit * 16}px)`,
                        },
                    ],
                    { duration: 170, easing: EASE_IN },
                ),
            );
        }
        animations.push(
            play(
                running,
                page.querySelector(".cv-stage__frame"),
                [
                    { opacity: 1, transform: "scale(1)" },
                    { opacity: 0, transform: "scale(0.985)" },
                ],
                { duration: 180, easing: EASE_IN },
            ),
        );
        animations.push(
            play(
                running,
                page.querySelector(".cv-stage__numeral"),
                [{ opacity: 0.7 }, { opacity: 0 }],
                { duration: 160, easing: EASE_IN },
            ),
        );
    }
    return settle(animations);
}

/**
 * Entrance for the faction-grouped character index.
 * @param {ParentNode} root
 * @param {"initial" | "detail-to-index" | "refresh"} [mode]
 */
export function playIndexEnter(root, mode = "initial") {
    const index = root.querySelector(".cv-index");
    if (!index || prefersReducedMotion()) return;
    if (mode === "refresh") {
        for (const el of all(index, ".cv-index__head, .cv-faction")) {
            play(running, el, [{ opacity: 0.35 }, { opacity: 1 }], {
                duration: 220,
                easing: "ease-out",
            });
        }
        return;
    }
    const head = index.querySelector(".cv-index__head");
    if (head) {
        play(running, head, offsetFrames(0, -10), {
            duration: 420,
            easing: EASE_OUT,
        });
    }
    const baseDelay = mode === "detail-to-index" ? 40 : 80;
    all(index, ".cv-faction").forEach((section, sectionIndex) => {
        const delay = baseDelay + sectionIndex * 55;
        const bar = section.querySelector(".cv-faction__bar");
        if (bar) {
            play(running, bar, offsetFrames(-14, 0), {
                duration: 440,
                delay,
                easing: EASE_OUT,
            });
        }
        all(section, ".cv-card").forEach((card, cardIndex) => {
            play(
                running,
                card,
                [
                    { opacity: 0, transform: "translateY(16px) scale(0.97)" },
                    { opacity: 1, transform: "translateY(0px) scale(1)" },
                ],
                {
                    duration: 440,
                    delay: delay + 60 + Math.min(cardIndex, 8) * 26,
                    easing: EASE_OUT,
                },
            );
        });
    });
}

/**
 * Exit for the index before opening a character profile.
 * @param {ParentNode} root
 * @returns {Promise<void>}
 */
export function playIndexExit(root) {
    const index = root.querySelector(".cv-index");
    if (!index || prefersReducedMotion()) return Promise.resolve();
    index.setAttribute("data-cv-leaving", "");
    /** @type {(Animation | null)[]} */
    const animations = [];
    for (const el of all(
        index,
        ".cv-index__head, .cv-faction__bar, .cv-card",
    )) {
        animations.push(
            play(
                running,
                el,
                [
                    { opacity: 1, transform: "translateY(0px)" },
                    { opacity: 0, transform: "translateY(-12px)" },
                ],
                { duration: 170, easing: EASE_IN },
            ),
        );
    }
    return settle(animations);
}

/**
 * @param {Element} page
 * @returns {boolean}
 */
function ringIsHorizontal(page) {
    const list = page.querySelector(".cv-ring__list");
    return list ? getComputedStyle(list).flexDirection === "row" : false;
}

/**
 * @param {Element} page
 * @param {number} [delay]
 * @param {Set<Animation>} [bag]
 */
function playRadarDraw(page, delay = 0, bag = running) {
    if (prefersReducedMotion()) return;
    play(
        bag,
        page.querySelector(".cv-radar__grid"),
        [{ opacity: 0 }, { opacity: 1 }],
        { duration: 420, delay, easing: EASE_OUT },
    );
    play(
        bag,
        page.querySelector(".cv-radar__area"),
        [
            { opacity: 0, transform: "scale(0.2)" },
            { opacity: 1, transform: "scale(1)" },
        ],
        { duration: 640, delay: delay + 60, easing: EASE_OUT },
    );
    all(page, ".cv-radar__dot").forEach((dot, index) => {
        play(
            bag,
            dot,
            [
                { opacity: 0, transform: "scale(0)" },
                { opacity: 1, transform: "scale(1)" },
            ],
            {
                duration: 460,
                delay: delay + 160 + index * 45,
                easing: EASE_BACK,
            },
        );
    });
    all(page, ".cv-radar__label").forEach((label, index) => {
        play(
            bag,
            label,
            [{ opacity: 0 }, { opacity: 1 }],
            { duration: 300, delay: delay + 140 + index * 35, easing: EASE_OUT },
        );
    });
    all(page, ".cv-ability__scores li").forEach((cell, index) => {
        play(
            bag,
            cell,
            offsetFrames(0, 6),
            { duration: 340, delay: delay + 180 + index * 40, easing: EASE_OUT },
        );
    });
}

/**
 * Full entrance for the initial tab visit and character switches.
 * @param {Element} page
 * @param {string} direction
 */
function playFullEnter(page, direction) {
    const isSwitch = direction === "next" || direction === "prev";
    // Next brings the new profile in from the right, prev from the left.
    const enterX = isSwitch ? (direction === "prev" ? -34 : 34) : 0;
    const enterY = isSwitch ? 0 : 18;

    const top = page.querySelector(".cv-panel__top");
    if (top) {
        play(running, top, offsetFrames(enterX, enterY), {
            duration: 440,
            easing: EASE_OUT,
        });
    }
    const title = page.querySelector(".cv-titleblock");
    if (title) {
        play(running, title, offsetFrames(enterX * 0.8, isSwitch ? 0 : 14), {
            duration: 480,
            delay: 50,
            easing: EASE_OUT,
        });
    }
    const name = page.querySelector(".cv-name");
    if (name) {
        play(
            running,
            name,
            [
                { clipPath: "inset(0 100% 0 0)", opacity: 0.25 },
                { clipPath: "inset(0 0% 0 0)", opacity: 1 },
            ],
            {
                duration: 560,
                delay: 110,
                easing: EASE_EDITORIAL,
            },
        );
    }
    const role = page.querySelector(".cv-role");
    if (role) {
        play(
            running,
            role,
            offsetFrames((enterX || 26) * 0.6, isSwitch ? 0 : 8),
            { duration: 420, delay: 220, easing: EASE_OUT },
        );
    }
    all(page, ".cv-meta__row").forEach((row, index) => {
        play(
            running,
            row,
            isSwitch
                ? offsetFrames(enterX * 0.7, 0)
                : offsetFrames(-18, 8),
            { duration: 380, delay: 140 + index * 45, easing: EASE_OUT },
        );
    });
    const about = page.querySelector(".cv-about");
    if (about) {
        play(
            running,
            about,
            offsetFrames(enterX * 0.75, isSwitch ? 0 : 16),
            { duration: 460, delay: 190, easing: EASE_OUT },
        );
    }
    const avatar = page.querySelector(".cv-avatar");
    if (avatar) {
        play(
            running,
            avatar,
            [
                { opacity: 0, transform: "scale(1.06)" },
                { opacity: 1, transform: "scale(1)" },
            ],
            { duration: 480, delay: 210, easing: EASE_OUT },
        );
    }
    const block = page.querySelector(".cv-block");
    if (block) {
        play(
            running,
            block,
            offsetFrames(enterX * 0.6, isSwitch ? 0 : 14),
            { duration: 440, delay: 240, easing: EASE_OUT },
        );
    }
    all(page, ".cv-habits li").forEach((item, index) => {
        play(running, item, offsetFrames(0, 8), {
            duration: 320,
            delay: 300 + index * 35,
            easing: EASE_OUT,
        });
    });
    const footer = page.querySelector(".cv-panel__footer");
    if (footer) {
        play(running, footer, offsetFrames(0, 10), {
            duration: 400,
            delay: 280,
            easing: EASE_OUT,
        });
    }

    const backdrop = page.querySelector(".cv-stage__backdrop");
    if (backdrop) {
        const startRotate = isSwitch ? (direction === "next" ? -5 : 5) : -3;
        play(
            running,
            backdrop,
            [
                {
                    opacity: 0,
                    transform: `rotate(${startRotate}deg) scale(1.08)`,
                },
                { opacity: 1, transform: "rotate(0deg) scale(1)" },
            ],
            { duration: 820, delay: 40, easing: EASE_OUT },
        );
    }
    const numeral = page.querySelector(".cv-stage__numeral");
    if (numeral) {
        play(
            running,
            numeral,
            [
                {
                    opacity: 0,
                    clipPath: "inset(0 0 100% 0)",
                    transform: `translateY(${isSwitch ? 14 : 26}px)`,
                },
                {
                    opacity: 0.7,
                    clipPath: "inset(0 0 0% 0)",
                    transform: "translateY(0px)",
                },
            ],
            { duration: 640, delay: 150, easing: EASE_EDITORIAL },
        );
    }
    const frame = page.querySelector(".cv-stage__frame");
    if (frame) {
        play(
            running,
            frame,
            [
                {
                    opacity: 0,
                    transform: `translate(${enterX * 1.2}px, ${isSwitch ? 0 : 12}px) scale(1.02)`,
                },
                { opacity: 1, transform: "translate(0px, 0px) scale(1)" },
            ],
            { duration: 560, delay: 60, easing: EASE_OUT },
        );
    }

    const horizontal = ringIsHorizontal(page);
    const ringOffset = direction === "prev" ? -14 : 14;
    all(page, ".cv-ring__list li").forEach((item, index) => {
        play(
            running,
            item,
            horizontal
                ? offsetFrames(isSwitch ? ringOffset : 0, 0)
                : offsetFrames(0, isSwitch ? ringOffset : 10),
            { duration: 420, delay: 140 + index * 22, easing: EASE_OUT },
        );
    });
    const activeRing = page.querySelector(".cv-ring__item.is-active");
    if (activeRing) {
        play(
            running,
            activeRing,
            [{ transform: "scale(0.78)" }, { transform: "scale(1)" }],
            { duration: 480, delay: 180, easing: EASE_BACK },
        );
    }
    for (const el of all(page, ".cv-ring__nav, .cv-ring__count")) {
        play(
            running,
            el,
            [
                { opacity: 0, transform: "scale(0.85)" },
                { opacity: 1, transform: "scale(1)" },
            ],
            { duration: 360, delay: 180, easing: EASE_OUT },
        );
    }

    const ability = page.querySelector(".cv-ability");
    if (ability) {
        play(
            running,
            ability,
            offsetFrames(enterX * 0.6, isSwitch ? 0 : 14),
            { duration: 480, delay: 260, easing: EASE_OUT },
        );
        if (!ability.classList.contains("is-collapsed")) {
            playRadarDraw(ability, 340);
        }
    }
    const counter = page.querySelector(".cv-counter");
    if (counter) {
        play(
            running,
            counter,
            [
                { opacity: 0, transform: "translateY(10px)" },
                { opacity: 1, transform: "translateY(0px)" },
            ],
            { duration: 380, delay: 300, easing: EASE_OUT },
        );
    }
}

/**
 * Year switch entrance: the panel reprints from the travel side while the
 * stage art crossfades; the year tabs, roster rail and radar panel stay put.
 * @param {Element} page
 * @param {string} direction
 */
function playYearEnter(page, direction) {
    const older = direction === "older";
    const y = older ? -18 : 18;
    const rise = offsetFrames(0, y);

    const title = page.querySelector(".cv-titleblock");
    if (title) {
        play(running, title, rise, {
            duration: 380,
            delay: 30,
            easing: EASE_OUT,
        });
    }
    const role = page.querySelector(".cv-role");
    if (role) {
        play(running, role, offsetFrames(0, y * 0.6), {
            duration: 340,
            delay: 120,
            easing: EASE_OUT,
        });
    }
    all(page, ".cv-meta__row").forEach((row, index) => {
        play(running, row, offsetFrames(0, y * 0.7), {
            duration: 360,
            delay: 70 + index * 35,
            easing: EASE_OUT,
        });
    });
    const about = page.querySelector(".cv-about");
    if (about) {
        play(running, about, rise, {
            duration: 400,
            delay: 130,
            easing: EASE_OUT,
        });
    }
    const avatar = page.querySelector(".cv-avatar");
    if (avatar) {
        play(
            running,
            avatar,
            [
                { opacity: 0, transform: "scale(1.04)" },
                { opacity: 1, transform: "scale(1)" },
            ],
            { duration: 420, delay: 130, easing: EASE_OUT },
        );
    }
    const block = page.querySelector(".cv-block");
    if (block) {
        play(running, block, rise, {
            duration: 380,
            delay: 190,
            easing: EASE_OUT,
        });
    }
    all(page, ".cv-habits li").forEach((item, index) => {
        play(running, item, offsetFrames(0, 6), {
            duration: 300,
            delay: 240 + index * 30,
            easing: EASE_OUT,
        });
    });
    const frame = page.querySelector(".cv-stage__frame");
    if (frame) {
        play(
            running,
            frame,
            [
                { opacity: 0, transform: "scale(1.03)" },
                { opacity: 1, transform: "scale(1)" },
            ],
            { duration: 460, delay: 40, easing: EASE_OUT },
        );
    }
    const numeral = page.querySelector(".cv-stage__numeral");
    if (numeral) {
        play(running, numeral, [{ opacity: 0.4 }, { opacity: 0.7 }], {
            duration: 360,
            delay: 40,
            easing: EASE_OUT,
        });
    }
    const activeTab = page.querySelector(".cv-years__tab.active");
    if (activeTab) {
        play(
            running,
            activeTab,
            [
                { transform: "scale(0.86)", opacity: 0.5 },
                { transform: "scale(1)", opacity: 1 },
            ],
            { duration: 380, delay: 20, easing: EASE_BACK },
        );
    }
}

/**
 * Soft fade for same-character, same-year content refreshes (edit toggle,
 * data edits) that swapped the markup without changing the profile.
 * @param {Element} page
 */
function playRefresh(page) {
    for (const el of all(page, ".cv-panel > *, .cv-stage__figure")) {
        play(running, el, [{ opacity: 0.35 }, { opacity: 1 }], {
            duration: 220,
            easing: "ease-out",
        });
    }
}

/**
 * Entrance after the page markup has been mounted.
 * @param {ParentNode} root
 * @param {{ mode?: "initial" | "character" | "year" | "refresh", direction?: string }} [options]
 */
export function playCharacterEnter(
    root,
    { mode = "initial", direction = "none" } = {},
) {
    const page = root.querySelector(".cv-page");
    if (!page || prefersReducedMotion()) return;
    if (mode === "refresh") {
        playRefresh(page);
        return;
    }
    if (mode === "year") {
        playYearEnter(page, direction);
        return;
    }
    playFullEnter(page, direction);
}

/**
 * Rotation angle (degrees) currently applied to an element.
 * @param {Element} element
 * @returns {number}
 */
function currentAngle(element) {
    const transform = getComputedStyle(element).transform;
    if (!transform || transform === "none") return 0;
    const match = /matrix\(([^)]+)\)/.exec(transform);
    if (!match) return 0;
    const [a, b] = match[1].split(",").map(Number);
    return (Math.atan2(b, a) * 180) / Math.PI;
}

/**
 * Per-panel animation bookkeeping so rapid toggles cancel cleanly.
 * @type {WeakMap<Element, { token: number, animations: Set<Animation> }>}
 */
const abilityMotion = new WeakMap();

/**
 * Expand or collapse the stage ability panel with a height transition and a
 * rotating chevron; expanding also redraws the radar chart.
 * @param {Element} panel `.cv-ability`
 * @param {boolean} collapsed Target state.
 */
export function animateAbilityPanel(panel, collapsed) {
    const body = /** @type {HTMLElement | null} */ (
        panel.querySelector(".cv-ability__body")
    );
    const chevron = panel.querySelector(".cv-ability__chevron");
    const previous = abilityMotion.get(panel);
    const token = (previous?.token ?? 0) + 1;
    // Measure before cancelling so an interrupted toggle continues smoothly.
    const fromHeight = body ? body.getBoundingClientRect().height : 0;
    const fromAngle = chevron ? currentAngle(chevron) : 0;
    if (previous) {
        for (const animation of previous.animations) animation.cancel();
    }
    /** @type {Set<Animation>} */
    const bag = new Set();
    abilityMotion.set(panel, { token, animations: bag });
    if (prefersReducedMotion()) {
        panel.classList.toggle("is-collapsed", collapsed);
        if (body) body.style.overflow = "";
        return;
    }

    let targetHeight = 0;
    if (!collapsed) {
        panel.classList.remove("is-collapsed");
        targetHeight = body ? body.scrollHeight : 0;
    }
    if (body) body.style.overflow = "hidden";
    const bodyAnim = body
        ? play(
              bag,
              body,
              collapsed
                  ? [
                        { height: `${fromHeight}px`, opacity: 1 },
                        { height: "0px", opacity: 0 },
                    ]
                  : [
                        { height: `${fromHeight}px`, opacity: 0 },
                        { height: `${targetHeight}px`, opacity: 1 },
                    ],
              {
                  duration: collapsed ? 280 : 420,
                  easing: collapsed ? EASE_IN : EASE_OUT,
              },
              false,
          )
        : null;
    const chevronAnim = chevron
        ? play(
              bag,
              chevron,
              [
                  { transform: `rotate(${fromAngle}deg)` },
                  { transform: `rotate(${collapsed ? -90 : 0}deg)` },
              ],
              { duration: 300, easing: EASE_OUT },
              false,
          )
        : null;
    if (!collapsed) playRadarDraw(panel, 80, bag);

    settle([bodyAnim, chevronAnim]).then(() => {
        if (abilityMotion.get(panel)?.token !== token) return;
        panel.classList.toggle("is-collapsed", collapsed);
        if (body) body.style.overflow = "";
        bodyAnim?.cancel();
        chevronAnim?.cancel();
    });
}
