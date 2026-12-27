import type { FeatureKey } from "./feature-switches-policy";

/**
 * What a donor is told when a channel is closed. No imports beyond the key type, like the pause
 * texts beside this, so the server check and anything in the browser read the same words.
 *
 * Each one says what to do next rather than only that something is off: a donor who is told
 * "closed" leaves, a donor who is told "sign in and the card works" gives.
 */
export type SwitchTexts = Record<FeatureKey, string>;

const TEXTS: Record<"ar" | "tr" | "en" | "fr", SwitchTexts> = {
  ar: {
    recurringDonations:
      "التبرع المتكرر متوقف مؤقتًا لإجراء تحسينات. يمكنكم التبرع لمرة واحدة الآن، والاشتراكات القائمة تعمل كالمعتاد.",
    guestCardDonations:
      "التبرع بالبطاقة يحتاج تسجيل الدخول مؤقتًا. سجّلوا الدخول أو أنشئوا حسابًا في دقيقة، أو تبرّعوا عبر الحوالة البنكية.",
    bankTransfer: "التبرع بالحوالة البنكية متوقف مؤقتًا. يمكنكم التبرع بالبطاقة الآن.",
  },
  tr: {
    recurringDonations:
      "Düzenli bağış geçici olarak kapalı. Şimdi tek seferlik bağış yapabilirsiniz; mevcut abonelikler normal şekilde devam ediyor.",
    guestCardDonations:
      "Kartla bağış için şu an giriş yapmanız gerekiyor. Giriş yapın ya da bir dakikada hesap oluşturun, veya banka havalesiyle bağışlayın.",
    bankTransfer: "Banka havalesiyle bağış geçici olarak kapalı. Şimdi kartla bağış yapabilirsiniz.",
  },
  en: {
    recurringDonations:
      "Recurring giving is paused for improvements. You can give once now, and existing plans continue as usual.",
    guestCardDonations:
      "Card donations need a sign-in for the moment. Sign in or create an account in a minute, or give by bank transfer.",
    bankTransfer: "Bank transfer is paused for the moment. You can give by card now.",
  },
  fr: {
    recurringDonations:
      "Les dons réguliers sont suspendus pour des améliorations. Vous pouvez donner une fois maintenant ; les plans existants continuent normalement.",
    guestCardDonations:
      "Les dons par carte nécessitent une connexion pour le moment. Connectez-vous ou créez un compte en une minute, ou donnez par virement bancaire.",
    bankTransfer: "Le virement bancaire est suspendu pour le moment. Vous pouvez donner par carte maintenant.",
  },
};

/** Arabic, Turkish, English, French; every other locale reads the English text. */
export function switchTexts(locale: string | null | undefined): SwitchTexts {
  const value = String(locale ?? "").slice(0, 2).toLowerCase();
  return value === "ar" || value === "tr" || value === "fr" ? TEXTS[value] : TEXTS.en;
}
