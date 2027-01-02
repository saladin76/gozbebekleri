import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { facebookUrl } from "../lib/security/facebook-share-url";
import { donationStatusWhere } from "../lib/dashboard/donation-usd-revenue";

test("only Facebook addresses over https can be resolved", () => {
  for (const ok of ["https://www.facebook.com/share/v/abc/", "https://facebook.com/share/r/x", "https://m.facebook.com/x", "https://fb.watch/x"])
    assert.ok(facebookUrl(ok), ok);
  for (const bad of ["http://www.facebook.com/share/x", "https://169.254.169.254/latest", "http://localhost:3000", "https://facebook.com.evil.test/",
    "https://evilfacebook.com/", "https://facebook.com@evil.test/", "https://facebook.com:8443/", "file:///etc/passwd", "", null])
    assert.equal(facebookUrl(bad), null, String(bad));
});

test("a redirect is judged like the first address", () => {
  assert.equal(facebookUrl("/watch?v=1", "https://www.facebook.com/share/v/a/")?.href, "https://www.facebook.com/watch?v=1");
  assert.equal(facebookUrl("https://10.0.0.1/", "https://www.facebook.com/"), null);
  const route = readFileSync("app/api/resolve-url/route.ts", "utf8");
  assert.ok(route.includes('redirect: "manual"') && !route.includes('redirect: "follow"'));
});

test("the PayFor log never carries the form, a credential or a cardholder detail", () => {
  const route = readFileSync("app/api/payfor/3dpay/initiate/route.ts", "utf8");
  const logs = [...route.matchAll(/console\.log\(([\s\S]*?)\);/g)].map((m) => m[1]);
  assert.ok(logs.length > 0);
  for (const log of logs) assert.ok(!/formFields|userCode|UserCode|merchantId|Pan|Expiry|CardHolder|\bhash\b/.test(log), log);
});

test("awaiting confirmation counts both the new state and the old one", () => {
  assert.deepEqual((donationStatusWhere("PENDING") as { status: unknown }).status, { in: ["PENDING", "PAID"] });
});
