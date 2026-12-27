import assert from "node:assert/strict";
import { test } from "node:test";
import {
    AVATAR_IMAGE_BASE,
    FULL_BODY_IMAGE_BASE,
} from "../js/core/constants.js";
import {
    imageFieldValue,
    optionalNumber,
    requiredImageUrl,
    resolveImageUrl,
} from "../js/ui/forms.js";

/**
 * @param {string} name
 * @param {string} value
 */
function formWith(name, value) {
    const fd = new FormData();
    fd.append(name, value);
    return fd;
}

test("imageFieldValue strips only the matching public directory", () => {
    assert.equal(
        imageFieldValue("./public/character/avatar/tim.png", AVATAR_IMAGE_BASE),
        "tim.png",
    );
    assert.equal(
        imageFieldValue(
            "./public/character/full_body/tim.png",
            FULL_BODY_IMAGE_BASE,
        ),
        "tim.png",
    );
    assert.equal(
        imageFieldValue(
            "./public/character/full_body/tim.png",
            AVATAR_IMAGE_BASE,
        ),
        "./public/character/full_body/tim.png",
    );
    assert.equal(
        imageFieldValue("https://example.com/tim.png", AVATAR_IMAGE_BASE),
        "https://example.com/tim.png",
    );
    assert.equal(imageFieldValue(undefined, AVATAR_IMAGE_BASE), "");
});

test("optionalNumber allows blank input and rejects non-numeric input", () => {
    assert.equal(
        optionalNumber(formWith("mapX", ""), "mapX", "地圖 X 座標"),
        undefined,
    );
    assert.equal(
        optionalNumber(formWith("mapX", "  "), "mapX", "地圖 X 座標"),
        undefined,
    );
    assert.equal(
        optionalNumber(formWith("mapX", " 120.5 "), "mapX", "地圖 X 座標"),
        120.5,
    );
    assert.equal(
        optionalNumber(formWith("mapX", "0"), "mapX", "地圖 X 座標"),
        0,
    );
    assert.throws(
        () => optionalNumber(formWith("mapX", "abc"), "mapX", "地圖 X 座標"),
        /必須是有效數字/,
    );
});

test("resolveImageUrl prefixes bare filenames and keeps full URLs", () => {
    assert.equal(resolveImageUrl("", AVATAR_IMAGE_BASE), "");
    assert.equal(resolveImageUrl("  ", AVATAR_IMAGE_BASE), "");
    assert.equal(
        resolveImageUrl("tim.png", AVATAR_IMAGE_BASE),
        "./public/character/avatar/tim.png",
    );
    assert.equal(
        resolveImageUrl(" tim.png ", AVATAR_IMAGE_BASE),
        "./public/character/avatar/tim.png",
    );
    assert.equal(
        resolveImageUrl("sub/tim.png", AVATAR_IMAGE_BASE),
        "./public/character/avatar/sub/tim.png",
    );
    for (const url of [
        "./public/character/avatar/tim.png",
        "https://example.com/avatar.png",
        "//cdn.example.com/avatar.png",
        "/images/avatar.png",
        "data:image/png;base64,AAAA",
    ]) {
        assert.equal(resolveImageUrl(url, AVATAR_IMAGE_BASE), url);
    }
});

test("requiredImageUrl validates form input and prefixes bare names", () => {
    assert.equal(
        requiredImageUrl(
            formWith("imageUrl", "tim.png"),
            "imageUrl",
            "大頭貼",
            AVATAR_IMAGE_BASE,
        ),
        "./public/character/avatar/tim.png",
    );
    assert.equal(
        requiredImageUrl(
            formWith("imageUrl", ""),
            "imageUrl",
            "大頭貼",
            AVATAR_IMAGE_BASE,
        ),
        "",
    );
    assert.equal(
        requiredImageUrl(
            formWith("fullBodyUrl", "howard.png"),
            "fullBodyUrl",
            "全身照",
            FULL_BODY_IMAGE_BASE,
        ),
        "./public/character/full_body/howard.png",
    );
    assert.equal(
        requiredImageUrl(
            formWith("imageUrl", "https://example.com/avatar.png"),
            "imageUrl",
            "大頭貼",
            AVATAR_IMAGE_BASE,
        ),
        "https://example.com/avatar.png",
    );
    assert.throws(
        () =>
            requiredImageUrl(
                formWith("imageUrl", "ftp://example.com/a.png"),
                "imageUrl",
                "大頭貼",
                AVATAR_IMAGE_BASE,
            ),
        /網址格式不支援/,
    );
    assert.throws(
        () =>
            requiredImageUrl(
                formWith("imageUrl", "javascript:alert(1)"),
                "imageUrl",
                "大頭貼",
                AVATAR_IMAGE_BASE,
            ),
        /網址格式不支援/,
    );
    assert.throws(
        () =>
            requiredImageUrl(
                formWith("imageUrl", "../secret.png"),
                "imageUrl",
                "大頭貼",
                AVATAR_IMAGE_BASE,
            ),
        /不可包含 \.\./,
    );
});
