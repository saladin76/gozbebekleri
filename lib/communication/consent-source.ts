/**
 * The `consentSource` marker a WhatsApp STOP leaves on a donor's communication profile.
 *
 * The literal string is the one already written by `webhook-service.ts` and read back by
 * `automatic-message-dispatcher.ts`; this module exists so every OTHER writer of the field keeps it.
 *
 * It is the only record of the STOP: campaigns and automatic messages read it back
 * (campaign-audience-accounting, automatic-message-dispatcher), `whatsappOptIn=false` alone does
 * not block a send. So every writer of `consentSource` has to keep it, or the donor who pressed
 * STOP is messaged again the next time they change anything else (an e-mail or SMS toggle in
 * their profile used to overwrite it).
 */
export const WHATSAPP_STOP_CONSENT_SOURCE = "meta-whatsapp-inbound-opt-out";

/**
 * The `consentSource` a consent update should store.
 *
 * A STOP survives every update except an explicit WhatsApp re-opt-in (`whatsappOptIn: true`, the
 * human-confirmed action with its evidence). A manual revocation or an e-mail/SMS change leaves it.
 */
export function nextConsentSource(
  existing: string | null | undefined,
  patch: { whatsappOptIn?: boolean; consentSource?: string | null },
): string {
  if (existing === WHATSAPP_STOP_CONSENT_SOURCE && patch.whatsappOptIn !== true) return existing;
  return patch.consentSource ?? "dashboard";
}

/**
 * What an SMS "unsubscribed" event from the provider writes on the donor's profile: SMS is
 * switched off, and the source records why unless a WhatsApp STOP already holds that field.
 */
export function smsUnsubscribePatch(
  existingConsentSource: string | null | undefined,
  provider = "sms",
): { smsOptIn: false; consentSource: string } {
  return {
    smsOptIn: false,
    consentSource:
      existingConsentSource === WHATSAPP_STOP_CONSENT_SOURCE ? existingConsentSource : `${provider}:unsubscribed`,
  };
}
