import { createHash } from "node:crypto";
import { Prisma } from "@prisma/client";

/** Anything that carries proof of payment, or may. */
type Settleable = { paidAt: Date | null };

/**
 * A donation that already has `paidAt` must never be sent to a gateway again: a second payment
 * succeeds there and leaves no trace here, because every confirmation path stops at `paidAt`.
 */
export function alreadySettled(donation: Settleable): boolean {
  return donation.paidAt != null;
}

/** The answer every payment-start route gives for a settled donation. */
export const ALREADY_PAID_BODY = { error: "This donation has already been paid.", alreadyPaid: true } as const;

/**
 * One donation id per Stripe invoice, so MongoDB itself refuses the second row.
 *
 * Checking "is this invoice recorded?" and then inserting cannot stop two deliveries that arrive
 * together: both look, both see nothing, both insert. A unique index would, but it cannot be built
 * while old duplicates exist. A derived `_id` is unique from the first write.
 */
export function donationIdForInvoice(invoiceId: string): string {
  return createHash("sha256").update(`stripe-invoice:v1:${invoiceId}`).digest("hex").slice(0, 24);
}

/** P2034: write conflict. P2002: the other delivery inserted this row first. */
function lostRace(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && (error.code === "P2034" || error.code === "P2002");
}

/**
 * Run a settlement transaction again when it lost a race. The second attempt reads what the winner
 * committed and finds nothing left to do. Any other error propagates, so Stripe redelivers.
 */
export async function settleWithRetry<T>(run: () => Promise<T>, attempts = 5): Promise<T> {
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await run();
    } catch (error) {
      if (!lostRace(error) || attempt >= attempts) throw error;
      await new Promise((resolve) => setTimeout(resolve, 25 * 2 ** attempt + Math.random() * 50));
    }
  }
}
