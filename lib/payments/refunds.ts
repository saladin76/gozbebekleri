import type Stripe from "stripe";
import { prisma } from "@/lib/prisma";
import { writeAuditLog } from "@/lib/audit-log";
import { settleWithRetry } from "@/lib/payments/settlement";
import { refundStep } from "@/lib/payments/refund-math";

/**
 * Money that went back to the donor leaves the reports and the project total too.
 *
 * Full refund: the donation becomes REFUNDED, so every report that counts PAID money drops it.
 * Partial refund: it stays PAID, and `amountUSD` on the donation and its lines shrinks to what was
 * kept. That is the figure all reports and project totals are built from. `amount` and
 * `totalAmount` keep the original sum, and `refundedAmount` says how much went back.
 *
 * `fraction` is cumulative (Stripe reports the total refunded so far), so a repeated or late event
 * changes nothing. Returns true only when something moved.
 */
export async function applyRefund(donationId: string, fraction: number, reference: string): Promise<boolean> {
  const result = await settleWithRetry(() =>
    prisma.$transaction(
      async (tx) => {
        const donation = await tx.donation.findUnique({
          where: { id: donationId },
          include: { items: true, categoryItems: true },
        });
        if (!donation?.paidAt || donation.status !== "PAID") return null;
        const step = refundStep(donation.totalAmount, donation.refundedAmount, fraction);
        if (!step) return null;

        await tx.donation.update({
          where: { id: donationId },
          data: {
            refundedAmount: step.refundedAmount,
            refundedAt: new Date(),
            ...(step.full
              ? { status: "REFUNDED" as const }
              : donation.amountUSD != null
                ? { amountUSD: donation.amountUSD * step.keep }
                : {}),
          },
        });
        for (const item of donation.items) {
          const counted = item.amountUSD ?? item.amount;
          await tx.campaign.update({ where: { id: item.campaignId }, data: { currentAmount: { decrement: counted * (1 - step.keep) } } });
          if (!step.full) await tx.donationItem.update({ where: { id: item.id }, data: { amountUSD: counted * step.keep } });
        }
        for (const item of donation.categoryItems) {
          const counted = item.amountUSD ?? item.amount;
          await tx.category.update({ where: { id: item.categoryId }, data: { currentAmount: { decrement: counted * (1 - step.keep) } } });
          if (!step.full) await tx.donationCategoryItem.update({ where: { id: item.id }, data: { amountUSD: counted * step.keep } });
        }
        return { ...step, currency: donation.currency };
      },
      { timeout: 30_000, maxWait: 10_000 },
    ),
  );
  if (!result) return false;

  const sum = `${result.refundedAmount.toFixed(2)} ${result.currency}`;
  await writeAuditLog({
    actorRole: "SYSTEM",
    action: "DONATION_REFUNDED",
    messageAr: `${result.full ? "استرداد كامل" : "استرداد جزئي"} لتبرع (${sum})، وخُصم من إجمالي المشروع`,
    messageEn: `${result.full ? "Full" : "Partial"} refund (${sum}), deducted from the project total`,
    entityType: "Donation",
    entityId: donationId,
    metadata: { reference, refundedAmount: result.refundedAmount, full: result.full },
    stream: "TEAM",
  });
  return true;
}

const idOf = (ref: string | { id: string } | null | undefined) => (typeof ref === "string" ? ref : ref?.id ?? null);

/**
 * The donation this charge paid for, found only by the payment reference stored when it was
 * credited. Metadata is not enough: a second, accidental payment carries the same donation id, and
 * refunding THAT one must leave the donation paid.
 */
export async function donationForPayment(stripe: Stripe, paymentIntentId: string): Promise<string | null> {
  const byReference = async (references: string[]) =>
    (await prisma.donation.findFirst({
      where: { paidAt: { not: null }, OR: [{ providerOrderId: { in: references } }, { providerAuthCode: { in: references } }] },
      select: { id: true },
    }))?.id ?? null;

  const direct = await byReference([paymentIntentId]);
  if (direct) return direct;

  // Subscription charges are stored under their invoice, and a recovered checkout under its session.
  const invoices = await stripe.invoicePayments.list({ payment: { type: "payment_intent", payment_intent: paymentIntentId }, limit: 5 });
  const sessions = await stripe.checkout.sessions.list({ payment_intent: paymentIntentId, limit: 5 });
  const references = [...invoices.data.map((p) => idOf(p.invoice)), ...sessions.data.map((s) => s.id)].filter((r): r is string => !!r);
  return references.length ? byReference(references) : null;
}

export async function handleChargeRefunded(stripe: Stripe, charge: Stripe.Charge): Promise<void> {
  const paymentIntentId = idOf(charge.payment_intent);
  if (!paymentIntentId || !charge.amount) return;
  const donationId = await donationForPayment(stripe, paymentIntentId);
  if (!donationId) {
    console.warn("[refund] no donation recorded for this payment", { paymentIntentId });
    return;
  }
  await applyRefund(donationId, charge.amount_refunded / charge.amount, charge.id);
}

/** A dispute opened by the donor's bank. Only a LOST one takes the money; an open one is announced. */
export async function handleDispute(stripe: Stripe, dispute: Stripe.Dispute, closed: boolean): Promise<void> {
  const chargeId = idOf(dispute.charge);
  if (!chargeId) return;
  const charge = await stripe.charges.retrieve(chargeId);
  const paymentIntentId = idOf(charge.payment_intent);
  const donationId = paymentIntentId ? await donationForPayment(stripe, paymentIntentId) : null;
  if (!donationId) return;

  if (closed) {
    if (dispute.status === "lost" && charge.amount) {
      await applyRefund(donationId, (charge.amount_refunded + dispute.amount) / charge.amount, dispute.id);
    }
    return;
  }
  const known = await prisma.auditLog.findFirst({
    where: { action: "DONATION_DISPUTED", entityType: "Donation", entityId: donationId, messageEn: { contains: dispute.id } },
    select: { id: true },
  });
  if (known) return;
  await writeAuditLog({
    actorRole: "SYSTEM",
    action: "DONATION_DISPUTED",
    messageAr: `اعتراض بنكي على تبرع، ويلزم الرد عليه في لوحة Stripe قبل انتهاء المهلة (${dispute.id})`,
    messageEn: `The donor's bank disputed this donation; answer it in Stripe before the deadline (${dispute.id})`,
    entityType: "Donation",
    entityId: donationId,
    metadata: { disputeId: dispute.id, reason: dispute.reason, amountMinor: dispute.amount, currency: dispute.currency },
    stream: "TEAM",
  });
}
