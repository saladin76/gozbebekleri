import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const read = (p: string) => fs.readFileSync(p, "utf8");

test("the donor reminder stops itself before the platform kills it", () => {
  const source = read("lib/events/donation-lapsed.ts");
  const budget = Number(source.match(/RUN_TIME_BUDGET_MS = ([\d_]+)/)?.[1].replaceAll("_", ""));
  const limit = Number(read("app/api/cron/donation-reminders/route.ts").match(/maxDuration = (\d+)/)?.[1]) * 1000;
  assert.ok(budget > 0 && budget <= limit - 30_000, `${budget} leaves room under ${limit}`);
  const loop = source.slice(source.indexOf("for (const donorId of batchIds)"));
  assert.ok(loop.indexOf("Date.now() >= stopAt") < loop.indexOf("sendTriggerMessage"), "the clock is read before each send");
});

test("events already stored are dropped in bulk, before any per-event read", () => {
  const source = read("lib/communication/email-webhook-service.ts");
  const body = source.slice(source.indexOf("export async function processElasticEmailEvents"));
  assert.ok(body.indexOf("knownIdempotencyKeys(") > 0);
  assert.ok(body.indexOf("known.has(") < body.indexOf("communicationDelivery"));
});
