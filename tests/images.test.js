import assert from "node:assert/strict";
import { test } from "node:test";
import { hasImageFailed, imageSrc, markImageFailed } from "../js/core/images.js";

test("imageSrc appends a cache-busting version query", () => {
    assert.equal(imageSrc(""), "");
    assert.equal(
        imageSrc("./public/character/avatar/tim.webp"),
        "./public/character/avatar/tim.webp?v=2",
    );
    assert.equal(
        imageSrc("https://example.com/a.png?x=1"),
        "https://example.com/a.png?x=1&v=2",
    );
    assert.equal(imageSrc("./a.webp#frag"), "./a.webp?v=2#frag");
    assert.equal(
        imageSrc("data:image/png;base64,AAAA"),
        "data:image/png;base64,AAAA",
    );
    assert.equal(
        imageSrc("blob:http://localhost/abc"),
        "blob:http://localhost/abc",
    );
});

test("failed image URLs are remembered for the session", () => {
    assert.equal(hasImageFailed("./missing.webp"), false);
    markImageFailed("./missing.webp");
    assert.equal(hasImageFailed("./missing.webp"), true);
    markImageFailed("");
    assert.equal(hasImageFailed(""), false);
});
