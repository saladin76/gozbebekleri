/**
 * Recurring plans whose local status disagrees with Stripe. Read-only.
 *
 *   npm run audit:subscription-drift
 *   npm run audit:subscription-drift -- --cancel-live   (NOT read-only — see below)
 *
 * ## Why this exists
 *
 * Until `subscription-provider-control.ts` shipped, `PATCH /api/admin/subscriptions/[id]` wrote
 * `Subscription.status` and never told Stripe. Every plan an administrator cancelled or paused
 * before that fix is still live at Stripe and **still charging the donor** — the fix stops new
 * drift, it cannot undo the old.
 *
 * So this reads every plan the site does not consider active, asks Stripe what it thinks, and
 * lists the ones that disagree. Default is read-only: it changes nothing and charges nothing.
 *
 * `--cancel-live` cancels, at Stripe, the subscriptions behind plans this site has marked
 * CANCELLED. That is the one direction that is safe to automate: the association has already
 * decided those should stop, and every month it waits is another charge the donor did not want.
 * PAUSED plans are listed and never touched — pausing is reversible and the right pause behaviour
 * is a judgement, not a sweep.
 *
 * No donor name, e-mail, phone or card detail appears in the output.
 */
import { createRequire } from "node:module";
import { resolve } from "node:path";
import Stripe from "stripe";

const cwd = process.cwd();
const require = createRequire(resolve(cwd, "package.json"));
require("@next/env").loadEnvConfig(cwd, false, { info() {}, error() {} });
const { PrismaClient } = require("@prisma/client") as typeof import("@prisma/client");
const prisma = new PrismaClient({ log: [] });

const CANCEL_LIVE = process.argv.includes("--cancel-live");
const LIVE_AT_STRIPE = new Set(["active", "trialing", "past_due", "unpaid", "incomplete"]);

type Row = {
  id: string;
  status: string;
  stripeSubscriptionId: string | null;
  payforToken: string | null;
  createdAt: Date;
};

async function main() {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) {
    console.error(JSON.stringify({ status: "STRIPE_NOT_CONFIGURED" }));
    process.exitCode = 1;
    return;
  }
  const stripe = new Stripe(key, { apiVersion: "2026-03-25.dahlia" });

  const plans = (await prisma.subscription.findMany({
    where: { status: { in: ["CANCELLED", "PAUSED"] } },
    select: { id: true, status: true, stripeSubscriptionId: true, payforToken: true, createdAt: true },
    orderBy: { createdAt: "desc" },
    take: 5000,
  })) as Row[];

  const drifted: Array<{ planId: string; localStatus: string; stripeStatus: string; paused: boolean; ageDays: number }> = [];
  const cancelled: string[] = [];
  const unreadable: Array<{ planId: string; reason: string }> = [];
  let noProvider = 0;
  let checked = 0;

  for (const plan of plans) {
    const stripeId = plan.stripeSubscriptionId ?? plan.payforToken;
    if (!stripeId) {
      noProvider += 1;
      continue;
    }
    checked += 1;
    let subscription: Stripe.Subscription;
    try {
      subscription = await stripe.subscriptions.retrieve(stripeId);
    } catch (error) {
      // A subscription Stripe has never heard of is not drift; a network failure is not either.
      unreadable.push({ planId: plan.id, reason: (error as Error).message.slice(0, 120) });
      continue;
    }
    const paused = Boolean(subscription.pause_collection);
    const live = LIVE_AT_STRIPE.has(subscription.status) && !paused;
    if (!live) continue;

    drifted.push({
      planId: plan.id,
      localStatus: plan.status,
      stripeStatus: subscription.status,
      paused,
      ageDays: Math.round((Date.now() - plan.createdAt.getTime()) / 86_400_000),
    });

    if (CANCEL_LIVE && plan.status === "CANCELLED") {
      try {
        await stripe.subscriptions.cancel(stripeId);
        cancelled.push(plan.id);
      } catch (error) {
        unreadable.push({ planId: plan.id, reason: `cancel failed: ${(error as Error).message.slice(0, 100)}` });
      }
    }
  }

  console.log(
    JSON.stringify(
      {
        checkedAt: new Date().toISOString(),
        readOnly: !CANCEL_LIVE,
        plansExamined: plans.length,
        checkedAtStripe: checked,
        noStripeSubscription: noProvider,
        stillLiveAtStripe: drifted.length,
        drifted,
        cancelledNow: cancelled.length,
        cancelledPlanIds: cancelled,
        unreadable,
        notes: [
          "A plan listed here is one this site calls CANCELLED or PAUSED while Stripe is still billing it.",
          "Every month one of these sits here is another charge the donor did not ask for.",
          "--cancel-live cancels the CANCELLED ones at Stripe. PAUSED plans are only ever listed.",
          "No donor name, e-mail, phone or card detail is output.",
        ],
      },
      null,
      2,
    ),
  );
}

main()
  .catch((error) => {
    console.error(JSON.stringify({ status: "SUBSCRIPTION_DRIFT_AUDIT_FAILED", reason: (error as Error).message }));
    process.exitCode = 1;
  })
  .finally(() => void prisma.$disconnect().catch(() => {}));
