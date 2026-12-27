import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { jsonLdString } from "../lib/seo/json-ld";

/**
 * Structured data goes into the page through `dangerouslySetInnerHTML`, and `JSON.stringify`
 * leaves `<` alone. A value holding `</script>` would therefore end the element and let whatever
 * follows run.
 *
 * The four schemas in `app/layout.tsx` are hardcoded constants today, so nothing is exploitable
 * now — this is the guard for the day one of them is fed from the content editor, which is a
 * plausible next step on a site that already has one.
 */

test("a value that would end the script element is escaped", () => {
  const output = jsonLdString({ name: "</script><script>alert(1)</script>" });
  assert.ok(!output.includes("</script>"), "the element cannot be closed from inside a value");
  assert.ok(!output.includes("<"), "no raw < survives");
});

test("the escaped output is still the same JSON to a crawler", () => {
  const data = { "@type": "FAQPage", q: "5 > 3 && 2 < 4", name: "Gözbebekleri — قرة العيون" };
  assert.deepEqual(JSON.parse(jsonLdString(data)), data);
});

test("the separators old parsers choke on are escaped too", () => {
  const output = jsonLdString({ text: "a\u2028b\u2029c" });
  assert.ok(!output.includes("\u2028"));
  assert.ok(!output.includes("\u2029"));
  assert.equal(JSON.parse(output).text, "a\u2028b\u2029c");
});

test("Arabic and emoji pass through unchanged", () => {
  const data = { name: "جمعية قرة العيون", note: "🇵🇸" };
  assert.deepEqual(JSON.parse(jsonLdString(data)), data);
});

test("every structured-data block on the site goes through the escaping serialiser", () => {
  for (const path of ["app/layout.tsx", "components/content/EditorialFaq.tsx"]) {
    const source = readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
    const blocks = source.split("application/ld+json").slice(1);
    assert.ok(blocks.length > 0, `${path} still renders structured data`);
    for (const [index, block] of blocks.entries()) {
      const head = block.slice(0, 220);
      assert.match(head, /jsonLdString\(/, `${path} block ${index + 1} must use jsonLdString`);
      assert.doesNotMatch(head, /JSON\.stringify\(/, `${path} block ${index + 1} must not stringify raw`);
    }
  }
});
