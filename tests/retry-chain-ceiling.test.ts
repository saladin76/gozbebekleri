import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const ROUTE = readFileSync(new URL("../app/api/donations/[id]/retry/route.ts", import.meta.url), "utf8");
const SCHEMA = readFileSync(new URL("../prisma/schema.prisma", import.meta.url), "utf8");

/**
 * `POST /api/donations/[id]/retry` clones a failed donation into a fresh PENDING row, and the
 * route says so itself: *"the donation id is the only secret"*. Guests are deliberately allowed,
 * which is right — a donor whose card failed should not have to sign in to try again.
 *
 * But without a ceiling, one id bought unlimited PENDING rows: a loop any script can run, against
 * a route that needs no account. Two costs, and the second is the quiet one:
 *
 *   1. unbounded rows in the Donation collection;
 *   2. the abandonment figure — 869 of 1,462 failed attempts — is measured on exactly those rows,
 *      so a flood makes the number the association is steering by meaningless.
 */

test("the retry route caps the chain before it clones", () => {
  const ceiling = ROUTE.indexOf("MAX_RETRIES_PER_CHAIN");
  const clone = ROUTE.indexOf("prisma.donation.create");
  assert.ok(ceiling > 0, "the route declares a ceiling");
  assert.ok(clone > 0, "the route still clones");
  assert.ok(ceiling < clone, "the ceiling must be checked before the row is created");
});

test("the ceiling is counted on the whole chain, not on depth", () => {
  // Counting depth alone is not enough: the same source row can be asked for clone after clone,
  // each one depth 1, which is unlimited attempts with a tidy-looking depth field.
  assert.match(ROUTE, /retryRootId: root/, "every clone records the root it descends from");
  assert.match(
    ROUTE,
    /prisma\.donation\.count\(\{\s*where:\s*\{\s*retryRootId:\s*root\s*\}\s*\}\)/,
    "the count is over the chain's root",
  );
});

test("the refusal is a 429 with a code the checkout can act on", () => {
  const refusal = ROUTE.slice(ROUTE.indexOf("alreadyInChain >="), ROUTE.indexOf("prisma.donation.create"));
  assert.match(refusal, /RETRY_LIMIT_REACHED/);
  assert.match(refusal, /status: 429/);
});

test("a retry still refuses an already-settled donation", () => {
  // The ceiling must not have displaced the check that stops a donor being charged twice.
  assert.match(ROUTE, /source\.paidAt/);
  assert.match(ROUTE, /alreadyPaid: true/);
});

test("the schema carries the chain fields and the index the count needs", () => {
  for (const field of ["retryOfDonationId", "retryRootId", "retryDepth"]) {
    assert.match(SCHEMA, new RegExp(`\\n\\s*${field}\\s`), field);
  }
  assert.match(SCHEMA, /@@index\(\[retryRootId\]\)/);
});

test("the index is also created at runtime, because the deploy never pushes the schema", () => {
  // `prisma db push` is not part of the production deploy — it runs `prisma generate` + `next
  // build`. Without the runtime creation, every retry would scan the whole Donation collection,
  // which is both slow and a lever an attacker could lean on.
  const indexModule = readFileSync(new URL("../lib/donations/retry-chain-index.ts", import.meta.url), "utf8");
  assert.match(indexModule, /createIndexes: "Donation"/);
  assert.match(indexModule, /retryRootId/);
  // A donation must never fail because an index could not be created.
  assert.match(indexModule, /never throws|catch \(error\)/);
  assert.match(ROUTE, /ensureDonationRetryChainIndex\(\)/);
});
