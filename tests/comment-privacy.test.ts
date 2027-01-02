import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { commentText } from "../lib/comments/text";

test("public comments never carry the writer's email", () => {
  for (const p of ["app/api/campaigns/[id]/comments/route.ts", "app/api/campaigns/[id]/comments/[commentId]/route.ts"])
    assert.doesNotMatch(fs.readFileSync(p, "utf8"), /email/);
  assert.doesNotMatch(fs.readFileSync("app/[locale]/campaign/_components/MainPageDummy.tsx", "utf8"), /comment\.user\.email/);
});

test("a comment needs real text of a sane length", () => {
  for (const bad of [null, {}, { text: "" }, { text: "   " }, { text: 5 }, { text: { $ne: null } }, { text: "x".repeat(2001) }]) assert.equal(commentText(bad), null);
  assert.equal(commentText({ text: "  شكرًا  " }), "شكرًا");
});
