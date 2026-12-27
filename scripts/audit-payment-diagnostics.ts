/**
 * Why donations fail here, grouped. Read-only.
 *
 *   npm run audit:payments -- --days 7
 *
 * minberiaksa has a script of this name, but all of its analysis is built on Albaraka's stored
 * payload (`albarakaSale`, `albarakaMdStatus`, `albarakaRequest`) and PayPal order lookups — two
 * gateways this site does not have. So this is the same idea rebuilt on PayFor and Stripe, reusing
 * the classifier that already feeds the Telegram admin channel rather than inventing a second one.
 *
 * It exists for one number. Of 1,462 failed attempts all-time, 869 (59.4%) are rows that reached
 * the gateway and never came back — not bank declines. A decline is the bank's answer; an
 * abandonment is ours to fix. This script separates the two and says where each one stops.
 *
 * No writes, no gateway calls, no captures, no retries. No donor, card, order or contact identifier
 * appears in the output: amounts are bucketed, codes are the bank's own, and free text is dropped.
 */
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { classifyFailure, type FailureReason } from "../lib/telegram/failure-reason-ar";

const cwd = process.cwd();
const require = createRequire(resolve(cwd, "package.json"));
require("@next/env").loadEnvConfig(cwd, false, { info() {}, error() {} });
const { PrismaClient } = require("@prisma/client") as typeof import("@prisma/client");
const prisma = new PrismaClient({ log: [] });

const DAY = 86_400_000;
const PAGE = 500;
const MAX_ROWS = 40_000;

function days(): number {
  const index = process.argv.indexOf("--days");
  if (index === -1) return 7;
  const value = Number(process.argv[index + 1]);
  if (!Number.isInteger(value) || value < 1 || value > 365) throw new Error("INVALID_DAYS");
  return value;
}

const counts = () => new Map<string, number>();
const bump = (map: Map<string, number>, key: string) => map.set(key, (map.get(key) ?? 0) + 1);
const top = (map: Map<string, number>, cap = 20) =>
  [...map.entries()].sort((a, b) => b[1] - a[1]).slice(0, cap).map(([key, count]) => ({ key, count }));

/** A short identifier-shaped token: keeps donor-supplied text out of the output. */
const token = (value: unknown) =>
  String(value ?? "UNKNOWN").toUpperCase().replace(/[^A-Z0-9_-]/g, "").slice(0, 24) || "UNKNOWN";

/** Amounts are bucketed, never printed: a distinctive figure identifies a donor. */
function bucket(usd: number | null): string {
  if (usd == null || !Number.isFinite(usd)) return "UNKNOWN";
  for (const edge of [10, 25, 50, 100, 250, 500, 1000]) if (usd < edge) return "<" + edge;
  return ">=1000";
}

/** Where a row stopped, from what it stored. This is the question the script exists to answer. */
type Stage =
  | "ABANDONED_NO_GATEWAY" // never reached a gateway at all: our own form or validation
  | "ABANDONED_AT_GATEWAY" // gateway chosen, nothing ever came back
  | "DECLINED_BY_BANK" // the bank answered, and said no
  | "FAILED_NO_EVIDENCE" // marked failed with nothing recorded to explain it
  | "PAID"
  | "PENDING_RECENT"; // still in flight; too young to call abandoned

type Row = {
  id: string;
  status: string;
  provider: string | null;
  paidAt: Date | null;
  createdAt: Date;
  currency: string;
  amountUSD: number | null;
  locale: string | null;
  donorCountryCode: string | null;
  billingReason: string | null;
  paymentMethod: string | null;
  providerOrderId: string | null;
  providerProcReturnCode: string | null;
  providerErrorMessage: string | null;
  providerTxnResult: string | null;
  providerRaw: unknown;
};

const IN_FLIGHT_MINUTES = 30;

function stageOf(row: Row, now: number): Stage {
  if (row.status === "PAID" || row.paidAt) return "PAID";
  const bankAnswered = Boolean(row.providerProcReturnCode || row.providerErrorMessage || row.providerTxnResult);
  if (row.status === "PENDING") {
    if (now - row.createdAt.getTime() < IN_FLIGHT_MINUTES * 60_000) return "PENDING_RECENT";
    if (bankAnswered) return "DECLINED_BY_BANK";
    return row.provider ? "ABANDONED_AT_GATEWAY" : "ABANDONED_NO_GATEWAY";
  }
  if (bankAnswered) return "DECLINED_BY_BANK";
  return row.provider ? "ABANDONED_AT_GATEWAY" : "FAILED_NO_EVIDENCE";
}

async function main() {
  const windowDays = days();
  const since = new Date(Date.now() - windowDays * DAY);
  const now = Date.now();

  const byStage = counts();
  const byStageProvider = counts();
  const byReason = counts();
  const byReasonSignal = counts();
  const byBankCode = counts();
  const unmappedCodes = counts();
  const byHourOfDay = counts();
  const byCurrency = counts();
  const byCountry = counts();
  const byAmountBucket = counts();
  const byLocale = counts();
  const byMethod = counts();
  const abandonedByProviderOrder = counts();

  let scanned = 0;
  let truncated = false;
  let cursor: string | undefined;

  while (scanned < MAX_ROWS) {
    const batch = await prisma.donation.findMany({
      where: { createdAt: { gte: since } },
      orderBy: { id: "asc" },
      take: Math.min(PAGE, MAX_ROWS - scanned),
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      select: {
        id: true,
        status: true,
        provider: true,
        paidAt: true,
        createdAt: true,
        currency: true,
        amountUSD: true,
        locale: true,
        donorCountryCode: true,
        billingReason: true,
        paymentMethod: true,
        providerOrderId: true,
        providerProcReturnCode: true,
        providerErrorMessage: true,
        providerTxnResult: true,
        providerRaw: true,
      },
    }) as unknown as Row[];

    if (!batch.length) break;
    for (const row of batch) {
      const stage = stageOf(row, now);
      const provider = token(row.provider ?? "NO_GATEWAY");
      bump(byStage, stage);
      bump(byStageProvider, stage + "/" + provider);

      if (stage === "PAID" || stage === "PENDING_RECENT") continue;

      bump(byCurrency, stage + "/" + token(row.currency));
      bump(byCountry, stage + "/" + token(row.donorCountryCode));
      bump(byAmountBucket, stage + "/" + bucket(row.amountUSD));
      bump(byLocale, stage + "/" + token(row.locale));
      bump(byMethod, stage + "/" + token(row.paymentMethod));
      bump(byHourOfDay, stage + "/" + String(new Date(row.createdAt).getUTCHours()).padStart(2, "0") + "Z");

      if (stage === "ABANDONED_AT_GATEWAY" || stage === "ABANDONED_NO_GATEWAY") {
        // Did the gateway ever hand back an order id? That separates "we never got that far"
        // from "the donor reached the bank page and closed it".
        bump(abandonedByProviderOrder, provider + "/order=" + Number(Boolean(row.providerOrderId)));
        continue;
      }

      const classified = classifyFailure(row);
      const reason: FailureReason | "UNCLASSIFIED" = classified.reason ?? "UNCLASSIFIED";
      bump(byReason, provider + "/" + reason);
      bump(byReasonSignal, provider + "/" + reason + "/" + classified.signal);
      if (classified.bankCode) bump(byBankCode, provider + "/" + token(classified.bankCode));
      // An unmapped code is the one thing worth a human look: it is a real answer we cannot read.
      if (!classified.reason && classified.bankCode) bump(unmappedCodes, token(classified.bankCode));
    }
    scanned += batch.length;
    cursor = batch.at(-1)?.id;
    if (batch.length < PAGE) break;
    if (scanned >= MAX_ROWS) truncated = true;
  }

  const stages = Object.fromEntries(byStage);
  const attempted = scanned - (stages.PENDING_RECENT ?? 0);
  const paid = stages.PAID ?? 0;
  const abandoned = (stages.ABANDONED_AT_GATEWAY ?? 0) + (stages.ABANDONED_NO_GATEWAY ?? 0);
  const declined = stages.DECLINED_BY_BANK ?? 0;

  const pct = (n: number) => (attempted > 0 ? Math.round((n / attempted) * 1000) / 10 : 0);

  console.log(
    JSON.stringify(
      {
        checkedAt: new Date(now).toISOString(),
        readOnly: true,
        databaseWrites: 0,
        gatewayRequests: 0,
        windowDays,
        rowsScanned: scanned,
        truncated,
        headline: {
          attempted,
          paid,
          paidPercent: pct(paid),
          abandoned,
          abandonedPercent: pct(abandoned),
          declinedByBank: declined,
          declinedPercent: pct(declined),
          note: "Abandoned is ours to fix; declined is the bank's answer. They need different work.",
        },
        byStage: top(byStage, 10),
        byStageAndGateway: top(byStageProvider, 16),
        abandonedReachedGateway: top(abandonedByProviderOrder, 10),
        declineReasons: top(byReason, 24),
        declineReasonsBySignal: top(byReasonSignal, 24),
        bankCodes: top(byBankCode, 24),
        unmappedBankCodes: top(unmappedCodes, 16),
        byCurrency: top(byCurrency, 16),
        byDonorCountry: top(byCountry, 20),
        byAmountBucketUSD: top(byAmountBucket, 16),
        byLocale: top(byLocale, 16),
        byPaymentMethod: top(byMethod, 10),
        byHourUTC: top(byHourOfDay, 30),
        notes: [
          "`UNCLASSIFIED` means the gateway answered with something this codebase will not guess at.",
          "`unmappedBankCodes` is the list worth taking to PayFor: real answers we cannot read.",
          "Amounts are bucketed and free text is dropped; no identifier of any kind is returned.",
          "A row younger than 30 minutes is counted in flight, not abandoned.",
          "Counts cannot prove cause. A spike in one hour or one country is a lead, not a finding.",
        ],
      },
      null,
      2,
    ),
  );
}

main()
  .catch(() => {
    console.error(JSON.stringify({ status: "PAYMENT_DIAGNOSTICS_FAILED", readOnly: true, databaseWrites: 0 }));
    process.exitCode = 1;
  })
  .finally(() => void prisma.$disconnect().catch(() => {}));
