import test from "node:test";
import assert from "node:assert/strict";

import { whereByIdOrAnyLocaleSlug, isObjectId, slugify } from "../lib/slug";

// A campaign's slug comes from its title, so renaming a campaign changes its URL.
// Every link already shared for it — a WhatsApp broadcast, an ad, a donor's own
// bookmark — must keep reaching the campaign, or the donor lands on the generic
// projects list with no error shown and nothing logged.

test("a retired slug is matched, so an old shared link still finds the campaign", () => {
  const where = whereByIdOrAnyLocaleSlug("مشروع-الخبز-في-غزة", "translations", true) as {
    OR: Record<string, unknown>[];
  };
  const clauses = JSON.stringify(where.OR);
  assert.ok(clauses.includes("previousSlugs"), "retired slugs must be searched");
  assert.ok(clauses.includes('"slug":"مشروع-الخبز-في-غزة"'), "the live slug must still match");
  assert.ok(clauses.includes("translations"), "a per-locale slug must still match");
});

test("without the flag, retired slugs are not searched — the gap this guards", () => {
  const where = whereByIdOrAnyLocaleSlug("مشروع-الخبز-في-غزة") as { OR: Record<string, unknown>[] };
  assert.ok(!JSON.stringify(where.OR).includes("previousSlugs"));
});

test("an ObjectId link is matched by id and never treated as a slug", () => {
  const id = "6a7aa1a7e485435a93e46610";
  assert.ok(isObjectId(id));
  assert.deepEqual(whereByIdOrAnyLocaleSlug(id, "translations", true), { id });
});

test("Arabic titles keep their letters, so the slug a donor was sent is reproducible", () => {
  assert.equal(slugify("مشروع تشغيل المخابز وتوزيع الخبز في غزة"), "مشروع-تشغيل-المخابز-وتوزيع-الخبز-في-غزة");
  // Harakat are stripped, so the same title typed with or without them is one slug —
  // which is why a title edit that only adds them must not retire the old URL.
  assert.equal(slugify("مَشروع الخُبز"), slugify("مشروع الخبز"));
});

test("renaming to a different title really does produce a different URL", () => {
  const before = slugify("مشروع توزيع الخبز في غزة");
  const after = slugify("مشروع المخابز في غزة");
  assert.notEqual(before, after);
});
