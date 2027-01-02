import { prisma } from "@/lib/prisma";
import { writeAuditLog } from "@/lib/audit-log";

const ACTION = "DONATION_DUPLICATE_PAYMENT";

/**
 * Money arrived for a donation that was already paid by a DIFFERENT payment.
 *
 * The donation is not credited twice, but the charge is real and somebody has to refund it, so it
 * is written where the team looks. Once per payment, however often the event is redelivered.
 */
export async function flagDuplicatePayment(donationId: string, paymentId: string, amountMinor: number | null, currency: string | null) {
  const donation = await prisma.donation.findUnique({
    where: { id: donationId },
    select: { paidAt: true, providerOrderId: true, providerAuthCode: true },
  });
  if (!donation?.paidAt) return false;
  if (donation.providerOrderId === paymentId || donation.providerAuthCode === paymentId) return false;
  if (await prisma.auditLog.findFirst({ where: { action: ACTION, entityType: "Donation", entityId: donationId, messageEn: { contains: paymentId } }, select: { id: true } })) return false;

  console.error("[duplicate payment]", { donationId, paymentId });
  await writeAuditLog({
    actorRole: "SYSTEM",
    action: ACTION,
    messageAr: `وصلت دفعة ثانية من Stripe لتبرع مدفوع سابقًا، وتحتاج استردادًا (${paymentId})`,
    messageEn: `A second Stripe payment arrived for a donation that was already paid; it needs a refund (${paymentId})`,
    entityType: "Donation",
    entityId: donationId,
    metadata: { donationId, paymentId, amountMinor, currency },
    stream: "TEAM",
  });
  return true;
}
