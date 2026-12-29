/**
 * One-off repair: donations the reconciler wrote off as "abandoned at Stripe" when a gateway had
 * in fact already answered about them.
 *
 * Until lib/donations/reconcile-unconfirmed.ts was fixed, every aged-out row got the same message,
 * naming Stripe whatever gateway it used. On the live site that buried the banks' own decline
 * codes under 414 identical lines, 203 of them on PayFor donations that never went near Stripe.
 *
 * The codes themselves survived: only `providerErrorMessage` was overwritten, never
 * `providerProcReturnCode` or `providerRaw`. So the real answer can be put back.
 *
 * Shared by scripts/repair-abandoned-labels.ts and the admin route, so a run from the dashboard
 * and a run from a terminal can never drift apart.
 */

import { prisma } from "@/lib/prisma";
import { ABANDONED_MARKER, abandonedMessage } from "@/lib/donations/failure-label";

export type RepairSummary = {
  apply: boolean;
  scanned: number;
  /** Rows whose bank answer was put back in place of the abandonment text. */
  restoredBankAnswer: number;
  /** Rows genuinely abandoned, but previously blamed on the wrong gateway. */
  relabelledGateway: number;
  alreadyCorrect: number;
  codes: Record<string, number>;
};

/** The gateway's own words, from the response stored verbatim at callback time. */
export function messageFromRaw(raw: unknown): string | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const record = raw as Record<string, unknown>;
  for (const key of ["ErrorMessage", "errorMessage", "ErrMsg", "ResponseMessage"]) {
    const value = record[key];
    if (typeof value === "string" && value.trim()) return value.trim().slice(0, 500);
  }
  return null;
}

/**
 * What a repaired row should say.
 *
 * A return code is the strongest evidence there is, so it wins over the stored text. When the raw
 * response also carried the bank's own sentence, both are shown: the sentence is what a human
 * reads, the code is what PayFor can be asked about.
 */
export function repairedMessage(code: string, raw: unknown): string {
  const fromRaw = messageFromRaw(raw);
  return fromRaw ? `${fromRaw} (${code})` : `رفض من البنك — رمز ${code}`;
}

export async function repairFailureLabels(
  options: { apply?: boolean; limit?: number } = {},
): Promise<RepairSummary> {
  const apply = options.apply === true;
  const rows = await prisma.donation.findMany({
    where: { status: "FAILED", providerErrorMessage: { startsWith: ABANDONED_MARKER } },
    select: {
      id: true,
      provider: true,
      providerProcReturnCode: true,
      providerErrorMessage: true,
      providerTxnResult: true,
      providerRaw: true,
    },
    ...(options.limit ? { take: options.limit } : {}),
  });

  const summary: RepairSummary = {
    apply,
    scanned: rows.length,
    restoredBankAnswer: 0,
    relabelledGateway: 0,
    alreadyCorrect: 0,
    codes: {},
  };

  for (const row of rows) {
    const code = (row.providerProcReturnCode ?? "").trim();

    if (code) {
      // A gateway answered. Put its answer back: the donation stays FAILED either way, so this
      // only ever changes the words on a closed row — never a status, never an amount.
      summary.codes[code] = (summary.codes[code] ?? 0) + 1;
      if (apply) {
        await prisma.donation.update({
          where: { id: row.id },
          data: {
            providerErrorMessage: repairedMessage(code, row.providerRaw),
            providerTxnResult: "Failed",
          },
        });
      }
      summary.restoredBankAnswer += 1;
      continue;
    }

    // No answer from anyone: genuinely abandoned, but possibly blamed on the wrong gateway.
    const correct = abandonedMessage(row.provider);
    if (correct === row.providerErrorMessage) {
      summary.alreadyCorrect += 1;
      continue;
    }
    if (apply) {
      await prisma.donation.update({
        where: { id: row.id },
        data: { providerErrorMessage: correct },
      });
    }
    summary.relabelledGateway += 1;
  }

  summary.codes = Object.fromEntries(
    Object.entries(summary.codes).sort((a, b) => b[1] - a[1]),
  );
  return summary;
}
