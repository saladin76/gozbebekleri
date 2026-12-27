import "server-only";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { ATTACK_HOLD_MS, ATTACK_WINDOW_MS, attackDonorThreshold, cardAttackUntil, type CardFailure } from "./card-attack-policy";

/**
 * Whether a card-testing run is under way.
 *
 * **This raises a signal; it blocks nothing.** At minberiaksa the alarm forces 3D Secure on a
 * payment the browser asked to take in 2D. Here every one-time card donation already goes through
 * 3D Secure unconditionally (`SecureType: "3DPay"` is hardcoded), so a card-testing bot is already
 * stopped at the bank's own authentication — it cannot complete 3DS without the real cardholder.
 * Auto-closing a channel on top of that would cost real donors for no gain against the attacker.
 *
 * What the association does lack is KNOWING. A run of 38 cards in ten minutes, each from its own
 * address with its own e-mail, leaves every per-key limit quiet. So the state is read and shown in
 * the dashboard, and the team decides whether to close the guest card channel for an hour — which
 * is what `feature-switches` is for.
 *
 * Fail-open: a slow or failing read means "no attack". A fault here must never be what refuses a
 * donation. See card-attack-policy.ts for the rule.
 */
export const CARD_ATTACK_ALERTS = "CardAttackAlert";
const CACHE_MS = 5000;
const READ_TIMEOUT_MS = 1000;
let cached: { expires: number; until: number | null } | null = null;

/**
 * Cards the bank refused. Some are not FAILED: a 2D refusal that asks for
 * authentication is moved to 3D and stays open, and a bot walks away from that
 * page. Those count too, until they are paid.
 */
async function refusedCards(since: Date): Promise<CardFailure[]> {
  // minberiaksa also counts Albaraka rows left open after a 2D refusal asked for authentication.
  // There is no such rail here — every card goes through 3D from the start — so FAILED is the
  // whole set, and counting PENDING rows instead would fold in the ordinary abandoned checkout,
  // which is 59% of this site's failed attempts and has nothing to do with an attack.
  return prisma.donation.findMany({
    where: { status: "FAILED", paymentMethod: "CARD", createdAt: { gte: since } },
    select: { donorId: true, createdAt: true, billingReason: true, providerTxnType: true },
    orderBy: { createdAt: "desc" },
    take: 1000,
  });
}

export async function cardAttackActive(): Promise<boolean> {
  return (await cardAttackState()) === true;
}

/** The same answer, with `null` for "could not find out", for callers that must not read that as calm. */
export async function cardAttackState(): Promise<boolean | null> {
  const now = Date.now();
  if (cached && cached.expires > now) return cached.until !== null && cached.until > now;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const failures = await Promise.race([
      refusedCards(new Date(now - ATTACK_HOLD_MS - ATTACK_WINDOW_MS)),
      new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error("CARD_ATTACK_READ_TIMEOUT")), READ_TIMEOUT_MS); }),
    ]);
    const until = cardAttackUntil(failures, now, attackDonorThreshold(process.env.CARD_ATTACK_DISTINCT_DONORS));
    cached = { expires: now + CACHE_MS, until };
    if (until !== null) void alertOnce(now, until);
    return until !== null;
  } catch (error) {
    console.error("[card-attack] state unknown:", error instanceof Error ? error.message : "unknown");
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * One Telegram message per run, not one per attempt. The upsert is the lock:
 * when another worker, or this one, has already announced an alarm that still
 * holds, the filter does not match and the insert collides on `_id`.
 */
async function alertOnce(now: number, until: number): Promise<void> {
  try {
    const result = await prisma.$runCommandRaw({
      update: CARD_ATTACK_ALERTS,
      updates: [{ q: { _id: "site", until: { $lte: now } }, u: { $set: { until, announcedAt: now } }, upsert: true }],
    } as Prisma.InputJsonObject) as { writeErrors?: unknown[] };
    if (result.writeErrors?.length) {
      // Already announced: keep its end in step, so a long run stays one message.
      await prisma.$runCommandRaw({
        update: CARD_ATTACK_ALERTS,
        updates: [{ q: { _id: "site" }, u: { $max: { until } } }],
      } as Prisma.InputJsonObject);
      return;
    }
    console.error("[card-attack] alarm raised");
    const { tgNotify } = await import("@/lib/telegram/client");
    // Says what happened and what the team may do — not what the site has done, because the site
    // has done nothing. Closing a channel stays a person's decision.
    await tgNotify([
      "🚨 <b>موجة تجربة بطاقات على الموقع</b>",
      "بطاقات متبرعين مختلفين رُفضت في الدقائق نفسها.",
      "<b>لم يُغلَق شيء تلقائيًّا.</b> كل تبرع بالبطاقة عندنا يمر بـ3D Secure أصلًا، فالبوت لا يكمل التحقق.",
      "لو أردتم إغلاق تبرع الزائر بالبطاقة مؤقتًا: لوحة التحكم ← الأمان ← مفاتيح القنوات.",
      "الإنذار يرتفع من تلقاء نفسه حين تهدأ الموجة.",
    ].join("\n"));
  } catch (error) {
    console.error("[card-attack] alert not sent:", error instanceof Error ? error.message : "unknown");
  }
}
