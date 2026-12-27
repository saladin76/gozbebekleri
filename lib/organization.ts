/**
 * The association's registration details — one copy, read by everything that
 * states who we are.
 *
 * These lived in three places and none of them had them. The donation receipt
 * read `SYSTEM_ORG`, whose every field defaulted to an empty string unless an
 * environment variable was set, so it printed "الرقم الضريبي:" with nothing
 * after it. The organisation schema in the site's `<head>` carried an address
 * of one line — the country — and the footer and contact page each spelled the
 * e-mail out again.
 *
 * They are facts about the association, not configuration: they change when the
 * association moves or re-registers, which is a code change like any other and
 * one that should be reviewed. An environment variable or a dashboard override
 * still wins where one is set, so a staging site can differ.
 *
 * Latin script, as the Turkish register has them, in every language.
 */
export const ORGANIZATION = {
  /** As registered. Printed on the receipt and in the organisation schema. */
  legalName: "Gözbebekleri Yardımlaşma ve Dayanışma Derneği",

  /** Vergi dairesi — the tax office the association is registered with. */
  taxOffice: "Kocasinan",
  /** Vergi numarası. */
  taxNumber: "4100700457",

  address: {
    street: "Şirinevler Mh. Kazım Karabekir 3. Sokak No:14, Giriş Kat, Daire 2",
    locality: "Bahçelievler",
    region: "İstanbul",
    country: "TR",
  },

  email: "info@gozbebekleri.org.tr",
  phone: "+90 212 288 59 30",
} as const;

/** One line, for a letterhead or a receipt. */
export function organizationAddressLine(): string {
  const { street, locality, region } = ORGANIZATION.address;
  return `${street}, ${locality} / ${region}`;
}

/** What the receipt prints beside the donor's own contact details. */
export function organizationContactLine(): string {
  return `${ORGANIZATION.email} · ${ORGANIZATION.phone}`;
}
