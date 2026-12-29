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
  /** Answered rows left for the next call, when one pass could not finish in time. */
  remaining: number;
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
  // Restoring a bank answer needs that row's own words, so those are written one by one. The
  // gateway relabels are not: they collapse to one message per provider, and a row-by-row loop
  // over them ran past the request's time limit long before it finished.
  const restoreLimit = Math.max(1, Math.min(options.limit ?? 120, 400));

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
  });

  const summary: RepairSummary = {
    apply,
    scanned: rows.length,
    restoredBankAnswer: 0,
    relabelledGateway: 0,
    alreadyCorrect: 0,
    codes: {},
    remaining: 0,
  };

  const answered = rows.filter((row) => (row.providerProcReturnCode ?? "").trim() !== "");
  const unanswered = rows.filter((row) => (row.providerProcReturnCode ?? "").trim() === "");

  for (const row of answered) {
    const code = (row.providerProcReturnCode ?? "").trim();
    summary.codes[code] = (summary.codes[code] ?? 0) + 1;
  }

  // ── Rows a gateway answered about: put its own answer back, one at a time ──
  const toRestore = apply ? answered.slice(0, restoreLimit) : answered;
  if (apply) {
    for (const row of toRestore) {
      await prisma.donation.update({
        where: { id: row.id },
        data: {
          providerErrorMessage: repairedMessage(
            (row.providerProcReturnCode ?? "").trim(),
            row.providerRaw,
          ),
          providerTxnResult: "Failed",
        },
      });
    }
  }
  summary.restoredBankAnswer = toRestore.length;
  summary.remaining = answered.length - toRestore.length;

  // ── Rows nobody answered about: genuinely abandoned, just blamed on the wrong gateway ──
  // One message per provider, so one updateMany per provider instead of 589 updates.
  const wrong = unanswered.filter((row) => abandonedMessage(row.provider) !== row.providerErrorMessage);
  summary.alreadyCorrect = unanswered.length - wrong.length;
  summary.relabelledGateway = wrong.length;

  if (apply && wrong.length > 0) {
    const byProvider = new Map<string | null, string[]>();
    for (const row of wrong) {
      const key = row.provider ?? null;
      const ids = byProvider.get(key);
      if (ids) ids.push(row.id);
      else byProvider.set(key, [row.id]);
    }
    for (const [provider, ids] of byProvider) {
      await prisma.donation.updateMany({
        where: { id: { in: ids } },
        data: { providerErrorMessage: abandonedMessage(provider) },
      });
    }
  }

  summary.codes = Object.fromEntries(
    Object.entries(summary.codes).sort((a, b) => b[1] - a[1]),
  );
  return summary;
}
