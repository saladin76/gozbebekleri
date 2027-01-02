"use client";

import { useEffect, useState } from "react";
import axios from "axios";
import toast from "react-hot-toast";
import { useTranslations } from "next-intl";
import type { PayForCardState } from "@/components/PayForCardForm";

/**
 * Keeping a donor's card is their decision, so the box starts empty and nothing
 * is stored unless they tick it. The answer lives in the card state itself:
 * clearing the card, or choosing another one, clears the answer with it.
 */
export function SaveCardConsent({
  cardDetails,
  setCardDetails,
}: {
  cardDetails: PayForCardState;
  setCardDetails: (details: PayForCardState) => void;
}) {
  const t = useTranslations("DonationDialog");
  return (
    <label className="flex cursor-pointer items-start gap-2.5 text-start text-sm text-gray-700">
      <input
        type="checkbox"
        name="saveCard"
        checked={cardDetails.saveCard === true}
        onChange={(e) => setCardDetails({ ...cardDetails, saveCard: e.target.checked })}
        className="mt-0.5 h-4 w-4 shrink-0 accent-[#025EB8]"
      />
      <span>{t("saveCardConsent")}</span>
    </label>
  );
}

/** Saves a new card only when the donor asked for it. Never blocks the payment. */
export function saveCardIfAgreed(details: PayForCardState, signedIn: boolean): void {
  const pan = details.cardNumber.replace(/\s/g, "");
  if (!signedIn || details.saveCard !== true || pan.length < 13) return;
  // keepalive: the page is about to leave for the bank, which would otherwise
  // cancel a request still on its way.
  fetch("/api/credit-cards", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    keepalive: true,
    body: JSON.stringify({
      // No cvc: it is never stored, so it is never sent here.
      cardNumber: pan,
      expiryDate: details.expiryDate,
      cardholderName: details.cardholderName || undefined,
      saveConsent: true,
    }),
  }).catch(() => {});
}

/** Two presses, so a card is not lost to a stray tap. */
export function RemoveSavedCard({ cardId, onRemoved }: { cardId: string; onRemoved: (id: string) => void }) {
  const t = useTranslations("DonationDialog");
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => setAsking(false), [cardId]);

  const press = async () => {
    if (!asking) return setAsking(true);
    setBusy(true);
    try {
      await axios.delete(`/api/credit-cards/${cardId}`);
      onRemoved(cardId);
    } catch {
      toast.error(t("removeSavedCardFailed"));
    } finally {
      setBusy(false);
      setAsking(false);
    }
  };

  return (
    <button
      type="button"
      onClick={press}
      disabled={busy}
      className={`text-xs font-medium underline underline-offset-2 disabled:opacity-50 ${asking ? "text-red-600" : "text-gray-500 hover:text-red-600"}`}
    >
      {asking ? t("removeSavedCardConfirm") : t("removeSavedCard")}
    </button>
  );
}
