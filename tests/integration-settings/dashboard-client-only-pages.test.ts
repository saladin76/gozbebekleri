import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
test("security and communication-connections panels render in the browser only (no #418 from differing ICU data)", () => {
  const s = fs.readFileSync("app/(dashboard)/dashboard/security/page.tsx", "utf8");
  const c = fs.readFileSync("app/(dashboard)/dashboard/platform-connections/communication/page.tsx", "utf8");
  assert.match(s, /from "\.\/ClientOnly"/); assert.match(c, /from "\.\/_components\/ClientOnly"/);
  for (const f of ["app/(dashboard)/dashboard/security/ClientOnly.tsx", "app/(dashboard)/dashboard/platform-connections/communication/_components/ClientOnly.tsx"]) {
    const t = fs.readFileSync(f, "utf8");
    assert.match(t, /^"use client";/);
    // The point is that EVERY panel on these pages is browser-only, not that there is a fixed
    // number of them: a server-drawn copy never matches the browser's own ICU data (#418). The
    // security page now carries three — emergency, per-channel switches, access rules.
    const panels = (t.match(/ssr: false/g) ?? []).length;
    const exported = (t.match(/^export const \w+ = dynamic\(/gm) ?? []).length;
    assert.ok(panels > 0, f);
    assert.equal(panels, exported, `${f}: every exported panel must be ssr: false`);
  }
});
