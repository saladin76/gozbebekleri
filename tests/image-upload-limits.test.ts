import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { MAX_IMAGE_BYTES, formatBytes, validateImageFile } from "../lib/uploads/image-file-rules";
import { MAX_IMAGE_EDGE } from "../lib/uploads/compress-image";

/**
 * Why gallery uploads were failing.
 *
 * The browser allowed 8 MB and the platform carries about 4.5 MB in a request
 * body — no route setting raises that; `maxDuration` is a time limit. A phone
 * photograph is routinely in the band between the two, so it was refused
 * before the route ran, and the platform's refusal is not the route's JSON, so
 * the form had nothing to show but its generic "تعذّر رفع الصورة".
 */

/** What a serverless function on the platform will accept in a request body. */
const PLATFORM_BODY_LIMIT = 4.5 * 1024 * 1024;

test("the browser never accepts a file the platform would refuse", () => {
  assert.ok(MAX_IMAGE_BYTES < PLATFORM_BODY_LIMIT, `${formatBytes(MAX_IMAGE_BYTES)} must be under the body limit`);
  // And with room for the multipart envelope around the file.
  assert.ok(PLATFORM_BODY_LIMIT - MAX_IMAGE_BYTES > 256 * 1024);
});

test("a photograph in the band that used to fail is now refused with a reason, not sent", () => {
  const size = 6 * 1024 * 1024;
  const rejection = validateImageFile({ type: "image/jpeg", size });
  assert.ok(rejection, "6 MB must be rejected in the browser");
  assert.match(rejection, /6\.0 MB/);
  assert.match(rejection, /4\.0 MB/);
});

test("an ordinary photograph still passes untouched", () => {
  assert.equal(validateImageFile({ type: "image/jpeg", size: 400 * 1024 }), null);
  assert.equal(validateImageFile({ type: "image/webp", size: 2 * 1024 * 1024 }), null);
});

test("an empty or non-image file is still refused first", () => {
  assert.match(validateImageFile({ type: "application/pdf", size: 1000 }) ?? "", /ليس صورة/);
  assert.match(validateImageFile({ type: "image/jpeg", size: 0 }) ?? "", /فارغ/);
});

/* ── The compressor ───────────────────────────────────────────────────────── */

const COMPRESS = readFileSync(new URL("../lib/uploads/compress-image.ts", import.meta.url), "utf8");

test("it keeps the photograph's orientation", () => {
  // Without this a portrait photo from a phone is re-encoded on its side, and
  // the EXIF rotation that would have fixed it is lost in the re-encoding.
  assert.match(COMPRESS, /imageOrientation: "from-image"/);
});

test("it never redraws a vector or an animation", () => {
  // A vector has no pixels to resample; drawing an animation to a canvas keeps
  // one frame and discards the rest without saying so.
  assert.match(COMPRESS, /PASS_THROUGH = new Set\(\["image\/svg\+xml", "image\/gif"\]\)/);
});

test("it fails open", () => {
  // A compressor that throws must not become a second way for an upload to
  // fail: the original goes through and the size check decides.
  assert.match(COMPRESS, /catch \{\s*return \{ file \};/);
  assert.match(COMPRESS, /if \(!blob \|\| blob\.size >= file\.size\) return \{ file \};/);
});

test("the long edge is larger than anything the site renders", () => {
  assert.ok(MAX_IMAGE_EDGE >= 1600 && MAX_IMAGE_EDGE <= 3000, String(MAX_IMAGE_EDGE));
});

/* ── Many at once ─────────────────────────────────────────────────────────── */

const FIELD = readFileSync(new URL("../app/(dashboard)/dashboard/_components/ImageUploadField.tsx", import.meta.url), "utf8");
const GALLERY = readFileSync(new URL("../app/(dashboard)/dashboard/gallery/GalleryManager.tsx", import.meta.url), "utf8");

test("the gallery takes a whole selection", () => {
  assert.match(FIELD, /multiple=\{multiple\}/);
  assert.match(GALLERY, /<ImageUploadField[\s\S]*?multiple/);
});

test("one bad file does not cancel the rest of the selection", () => {
  const loop = FIELD.slice(FIELD.indexOf("for (const [index, item] of chosen.entries())"));
  assert.match(loop, /catch \(err\)/);
  assert.doesNotMatch(loop.slice(0, loop.indexOf("finally")), /\breturn\b/);
});

test("the gallery queues its saves instead of dropping them", () => {
  // One POST is sent per image as it lands. The old guard returned false while
  // another call was in flight, so every image after the first was discarded
  // with no error — invisible until uploads could arrive in a batch.
  assert.doesNotMatch(GALLERY, /if \(busy\) return false/);
  assert.match(GALLERY, /queue = useRef<Promise<unknown>>/);
  // And a failure must not stall everything queued behind it.
  assert.match(GALLERY, /queue\.current = run\.catch\(/);
});
