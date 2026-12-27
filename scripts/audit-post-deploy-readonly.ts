/**
 * Read-only post-deployment audit. Answers "did anything break today?" from the database alone.
 *
 *   npm run audit:post-deploy
 *
 * Ported from minberiaksa and adapted: that site runs on a VPS, so its version read pm2, crontab
 * and a cron log file off disk. This one runs against Vercel, where none of those exist — the cron
 * section reads the schedule out of `vercel.json` and judges each job by its EFFECT in the database
 * instead of by an HTTP status, which is the better signal anyway: a cron that returns 200 and
 * settles nothing is still broken.
 *
 * Reads aggregates only. No writes, no gateway calls, no captures, no cron requests, no messages
 * sent, and no donor, card, order or contact identifier ever appears in the output.
 */
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { readFileSync, existsSync } from "node:fs";
import { execFileSync } from "node:child_process";

const cwd = process.cwd();
const require = createRequire(resolve(cwd, "package.json"));
require("@next/env").loadEnvConfig(cwd, false, { info() {}, error() {} });
const { PrismaClient } = require("@prisma/client") as typeof import("@prisma/client");
const prisma = new PrismaClient({ log: [] });

type Json = Record<string, unknown>;
const HOUR = 3_600_000;
const windows = [24, 72].map((hours) => ({ hours, since: new Date(Date.now() - hours * HOUR) }));

const out: Json = {
  checkedAt: new Date().toISOString(),
  readOnly: true,
  databaseWrites: 0,
  paymentProviderRequests: 0,
  paymentCaptures: 0,
  cronRequests: 0,
  messagesSent: 0,
};

/** Keeps free-text out of the output: a label is only ever a short identifier-shaped token. */
const clean = (value: unknown) =>
  String(value == null ? "UNKNOWN" : value)
    .replace(/[^A-Z0-9_-]/gi, "")
    .slice(0, 42) || "UNKNOWN";

type GroupRow = Record<string, unknown> & { _count?: { _all?: number } };
function grouped(rows: GroupRow[], names: string[]) {
  return rows
    .map((row) => ({
      ...Object.fromEntries(names.map((name) => [name, clean(row[name])])),
      count: row._count?._all ?? 0,
    }))
    .sort((a, b) => b.count - a.count);
}

async function section(name: string, fn: () => Promise<unknown>) {
  try {
    out[name] = await fn();
  } catch {
    out[name] = { status: "READ_FAILED_OR_UNAVAILABLE" };
    out.incomplete = true;
  }
}

async function main() {
  await section("deployment", async () => {
    let gitSha: string | null = null;
    try {
      gitSha = execFileSync("git", ["rev-parse", "--short=7", "HEAD"], { encoding: "utf8", timeout: 4000 }).trim();
    } catch {
      gitSha = process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? null;
    }
    return {
      gitSha,
      vercelEnv: process.env.VERCEL_ENV ?? "local",
      note: "A deployed SHA says what is running, never whether it works.",
    };
  });

  for (const window of windows) {
    await section(`donations${window.hours}h`, async () => {
      const where = { createdAt: { gte: window.since } };
      const [byProvider, byStatus, recurring] = await Promise.all([
        prisma.donation.groupBy({ by: ["provider", "status"], where, _count: { _all: true } }),
        prisma.donation.groupBy({ by: ["status"], where, _count: { _all: true } }),
        prisma.donation.groupBy({
          by: ["billingReason", "status"],
          where: { ...where, OR: [{ billingReason: "subscription_cycle" }, { providerTxnType: "RecurringSale" }] },
          _count: { _all: true },
        }),
      ]);
      const [confirmed, awaiting, zeroAmount] = await Promise.all([
        prisma.donation.count({ where: { ...where, paidAt: { not: null } } }),
        prisma.donation.count({ where: { ...where, paidAt: null, status: { not: "FAILED" } } }),
        prisma.donation.count({ where: { ...where, totalAmount: { lte: 0 } } }),
      ]);
      return {
        byProviderStatus: grouped(byProvider as GroupRow[], ["provider", "status"]),
        byStatus: grouped(byStatus as GroupRow[], ["status"]),
        recurringAttempts: grouped(recurring as GroupRow[], ["billingReason", "status"]),
        confirmedByPaidAt: confirmed,
        // PENDING rows with no paidAt: a donor who reached the gateway and never came back.
        // This is the leak worth watching, not the bank declines.
        unconfirmedNonFailed: awaiting,
        // A row at or below zero means validation let something through that should not exist.
        zeroOrNegativeTotal: zeroAmount,
      };
    });

    await section(`delivery${window.hours}h`, async () => {
      const where = { createdAt: { gte: window.since } };
      const [states, purposes] = await Promise.all([
        prisma.communicationDelivery.groupBy({ by: ["channel", "status"], where, _count: { _all: true } }),
        prisma.communicationDelivery.groupBy({ by: ["channel", "purpose"], where, _count: { _all: true } }),
      ]);
      return {
        byChannelStatus: grouped(states as GroupRow[], ["channel", "status"]),
        byChannelPurpose: grouped(purposes as GroupRow[], ["channel", "purpose"]),
      };
    });
  }

  await section("subscriptions", async () => {
    const [byProvider, byCadence, dueOverdue] = await Promise.all([
      prisma.subscription.groupBy({ by: ["provider", "status"], _count: { _all: true } }),
      prisma.subscription.groupBy({ by: ["frequency", "status"], _count: { _all: true } }),
      prisma.subscription.count({ where: { status: "ACTIVE", nextBillingDate: { lt: new Date(Date.now() - 24 * HOUR) } } }),
    ]);
    return {
      byProviderStatus: grouped(byProvider as GroupRow[], ["provider", "status"]),
      byStoredFrequency: grouped(byCadence as GroupRow[], ["frequency", "status"]),
      // An active plan whose billing date passed more than a day ago was not charged on time.
      activePlansOverdueByMoreThan24h: dueOverdue,
    };
  });

  await section("content", async () => {
    const [campaigns, activeCampaigns, categories, posts, slides, banners, superCats, seo] = await Promise.all([
      prisma.campaign.count(),
      prisma.campaign.count({ where: { isActive: true } }),
      prisma.category.count(),
      prisma.post.count(),
      prisma.slide.count(),
      prisma.urgentBanner.count(),
      prisma.superCategory.count(),
      prisma.managedPageSeo.count(),
    ]);
    return {
      campaigns,
      activeCampaigns,
      categories,
      posts,
      slides,
      urgentBanners: banners,
      superCategories: superCats,
      managedSeoPages: seo,
      note: "Counts do not prove quality, eight-language completeness or that an editor save worked.",
    };
  });

  await section("cron", async () => {
    const file = resolve(cwd, "vercel.json");
    let scheduled: Array<{ path: string; schedule: string }> = [];
    if (existsSync(file)) {
      const parsed = JSON.parse(readFileSync(file, "utf8")) as { crons?: Array<{ path?: string; schedule?: string }> };
      scheduled = (parsed.crons ?? []).map((cron) => ({
        path: String(cron.path ?? "").slice(0, 80),
        schedule: String(cron.schedule ?? "").slice(0, 40),
      }));
    }
    // Judged by effect, not by HTTP status: a job that answers 200 and settles nothing is broken.
    const since = new Date(Date.now() - 48 * HOUR);
    const [reconciled, conversionsSent, renewalDonations] = await Promise.all([
      prisma.donation.count({ where: { reconciliationCheckedAt: { gte: since } } }),
      prisma.donation.count({ where: { conversionEventsSentAt: { gte: since } } }),
      prisma.donation.count({ where: { createdAt: { gte: since }, billingReason: "subscription_cycle" } }),
    ]);
    return {
      declaredInVercelJson: scheduled,
      last48Hours: { donationsReconciled: reconciled, conversionsSent, recurringChargesAttempted: renewalDonations },
      note: "Zero in a row whose schedule should have run it is the finding; a non-zero count is not proof of correctness.",
    };
  });

  out.notes = [
    "Read-only Prisma aggregation. No test donation, no provider probe, no message sent.",
    "Every row is aggregated: no donor, transaction, card, order or contact identifier is returned.",
    "`unconfirmedNonFailed` is the abandoned-checkout figure. Compare it with `confirmedByPaidAt`.",
    "Counts cannot distinguish a gateway outage from a quiet day; a human reads this, not a rule.",
  ];
  console.log(JSON.stringify(out, null, 2));
  if (out.incomplete) process.exitCode = 2;
}

main()
  .catch(() => {
    console.error(JSON.stringify({ status: "AUDIT_FAILED", readOnly: true, databaseWrites: 0, providerCalls: 0 }));
    process.exitCode = 1;
  })
  .finally(() => void prisma.$disconnect().catch(() => {}));
