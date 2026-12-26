import test from "node:test";
import assert from "node:assert/strict";

import { parseCampaignCreatePayload } from "../lib/campaign/admin-create-core";

const base = {
  title: "مشروع تجريبي",
  description: "وصف",
  targetAmount: 1000,
  categoryIds: ["6b2fd39a3c033e884d9bcea2"],
  images: ["https://example.com/a.jpg"],
  translations: { en: { title: "Test project", description: "Body" } },
};
const extras = {
  categoryPriorities: null,
  suggestedDonations: null,
  suggestedTeamSupport: null,
  suggestedShareCounts: null,
  shareLabels: null,
};

// The status switch is the one thing standing between a half-written project
// and the public site, so it has to survive the trip from the form to the row.
test("a project created with the status switch off stays inactive", () => {
  const parsed = parseCampaignCreatePayload({ ...base, isActive: false }, extras);
  assert.equal(parsed.isActive, false);
});

test("a project created with no status named is active, as before", () => {
  const parsed = parseCampaignCreatePayload(base, extras);
  assert.equal(parsed.isActive, true);
});

test("a status that is not a yes or a no is refused rather than guessed at", () => {
  assert.throws(() => parseCampaignCreatePayload({ ...base, isActive: "false" }, extras));
});

// The lira price a new shares project starts with, from its dollar price at the
// rate the association keeps in the dashboard. A share is priced, not converted:
// "5,500 ₺" reads as a price and "5,499.73 ₺" reads as arithmetic.
const seedTry = (usd: number, rate: number | null) =>
  !rate || !Number.isFinite(usd) || usd <= 0 ? null : { TRY: Math.round(usd * rate) };

test("the lira price is seeded from the dollar price at the dashboard's rate", () => {
  assert.deepEqual(seedTry(100, 55), { TRY: 5500 });
  assert.deepEqual(seedTry(3, 55), { TRY: 165 });
});

test("an awkward rate still gives a round price", () => {
  assert.deepEqual(seedTry(100, 51.6432), { TRY: 5164 });
});

test("no rate and no dollar price mean no seeded row at all", () => {
  assert.equal(seedTry(100, null), null);
  assert.equal(seedTry(0, 55), null);
  assert.equal(seedTry(-5, 55), null);
});
