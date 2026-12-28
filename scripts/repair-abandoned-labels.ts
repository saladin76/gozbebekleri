/**
 * One-off repair: donations the reconciler wrote off as "abandoned at Stripe" when a gateway had
 * in fact already answered about them.
 *
 * Until lib/donations/reconcile-unconfirmed.ts was fixed, every aged-out row got the same message,
 * naming Stripe whatever gateway it used. On the live site that buried the bank's own decline
 * codes under 414 identical lines, 203 of them on PayFor donations that never went near Stripe.
 *
 * The codes themselves survived: only `providerErrorMessage` was overwritten, never
 * `providerProcReturnCode` or `providerRaw`. So the real answer can be put back.
 *
 * Reads only, unless given --apply:
 *   npx tsx scripts/repair-abandoned-labels.ts
 *   npx tsx scripts/repair-abandoned-labels.ts --apply
 */

import { prisma } from "@/lib/prisma";
import { ABANDONED_MARKER, abandonedMessage } from "@/lib/donations/failure-label";

const APPLY = process.argv.includes("--apply");

/** The gateway's own words, from the response we stored verbatim at callback time. */
function messageFromRaw(raw: unknown): string | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  for (const key of ["ErrorMessage", "errorMessage", "ErrMsg", "ResponseMessage"]) {
    const v = r[key];
    if (typeof v === "string" && v.trim()) return v.trim().slice(0, 500);
  }
  return null;
}

async function main() {
  const rows = await prisma.donation.findMany({
    where: {
      status: "FAILED",
      providerErrorMessage: { startsWith: ABANDONED_MARKER },
    },
    select: {
      id: true,
      provider: true,
      providerProcReturnCode: true,
      providerErrorMessage: true,
      providerTxnResult: true,
      providerRaw: true,
    },
  });

  let restored = 0;
  let relabelled = 0;
  let untouched = 0;
  const codes = new Map<string, number>();

  for (const row of rows) {
    const code = (row.providerProcReturnCode ?? "").trim();
    if (code) {
      // A gateway answered: put its answer back in place of the abandonment text.
      const fromRaw = messageFromRaw(row.providerRaw);
      const message = fromRaw ? `${fromRaw} (${code})` : `رفض من البنك — رمز ${code}`;
      codes.set(code, (codes.get(code) ?? 0) + 1);
      if (APPLY) {
        await prisma.donation.update({
          where: { id: row.id },
          data: { providerErrorMessage: message, providerTxnResult: "Failed" },
        });
      }
      restored++;
      continue;
    }

    // No answer from anyone: genuinely abandoned, but possibly blamed on the wrong gateway.
    const correct = abandonedMessage(row.provider);
    if (correct === row.providerErrorMessage) {
      untouched++;
      continue;
    }
    if (APPLY) {
      await prisma.donation.update({
        where: { id: row.id },
        data: { providerErrorMessage: correct },
      });
    }
    relabelled++;
  }

  console.log(JSON.stringify({
    apply: APPLY,
    scanned: rows.length,
    restoredBankAnswer: restored,
    relabelledGateway: relabelled,
    alreadyCorrect: untouched,
    codes: Object.fromEntries([...codes].sort((a, b) => b[1] - a[1])),
  }, null, 2));

  if (!APPLY) console.log("\nDry run — nothing written. Re-run with --apply.");
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
