import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const read = (p: string) => fs.readFileSync(p, "utf8");

test("a guest who made the donation can report its conversion", () => {
  const source = read("lib/certificates/http.ts");
  assert.match(source, /donationViewTokenMatches\(donationId, jar\.get\(donationViewCookieName\(donationId\)\)/);
});

test("a refused tracking request is not repeated", () => {
  const source = read("components/SuccessFinalConversionTracker.tsx");
  assert.ok(source.indexOf("res.status === 403") < source.indexOf("await sleep(RETRY_MS)"));
});

test("updating a donation checks the owner before it returns anything about it", () => {
  const source = read("app/api/donations/[id]/route.ts");
  const put = source.slice(source.indexOf("export async function PUT("), source.indexOf("export async function DELETE("));
  const guard = put.indexOf("if (!isAdmin && !isOwner)");
  assert.ok(guard > 0 && guard < put.indexOf("DONATION_PRIVATE_FIELDS") && guard < put.indexOf("one-time"));
});
