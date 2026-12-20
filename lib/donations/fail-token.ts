import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Lets the browser that just created a donation report its own payment failure,
 * without requiring a session — most donors are guests and never have one.
 *
 * `PATCH /api/donations/[id]/fail` used to be a public write: anyone who learned
 * or enumerated a donation id could flip an in-flight payment to FAILED and fire
 * the matching DONATION_FAILED tracking events. Requiring the owning session
 * closes that for signed-in donors, but silently locks out guests too, since
 * `resolveGuestDonor` never establishes one — defeating the fix for most real
 * callers rather than just the attacker.
 *
 * This token is minted once, server-side, in the same response that returns the
 * new donation's id, and is never written to the database: nothing to migrate,
 * nothing a database read can leak. Holding it proves only "I was the browser
 * this donation was just created for", which is exactly the authority `/fail`
 * needs. A signed-in owner is still let in by their session and never needs it.
 */
export function mintDonationFailToken(donationId: string): string | null {
  const secret = process.env.NEXTAUTH_SECRET;
  if (!secret) return null;
  return createHmac("sha256", secret).update(`donation-fail:v1:${donationId}`).digest("hex");
}

export function donationFailTokenMatches(donationId: string, presented: unknown): boolean {
  if (typeof presented !== "string" || !/^[a-f0-9]{64}$/.test(presented)) return false;
  const expected = mintDonationFailToken(donationId);
  if (!expected) return false;
  const a = Buffer.from(expected), b = Buffer.from(presented);
  return a.length === b.length && timingSafeEqual(a, b);
}
