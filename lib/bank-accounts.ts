import { prisma } from "@/lib/prisma";

/**
 * The bank accounts shown on the transfer page.
 *
 * These were a `const BANKS: Bank[]` inside the component that rendered them,
 * so correcting an IBAN meant editing a React file and redeploying. They live
 * in the database now; `SEED_BANKS` below is the exact set that was in the
 * component, used to populate an empty collection and as the fallback the page
 * renders if the database cannot be reached.
 *
 * Keeping the fallback matters: a transfer page that renders nothing is worse
 * than one showing the accounts that were correct at the last deploy.
 */

export type BankAccountCurrencyView = {
  code: string;
  accountNo: string;
  extNo: string;
  iban: string;
};

export type BankAccountView = {
  slug: string;
  name: string;
  branch: string;
  swift: string;
  holder: string;
  logo: string;
  currencies: BankAccountCurrencyView[];
};

/** Exactly what the component hard-coded, as of the move to the database. */
export const SEED_BANKS: BankAccountView[] = [
  {
    slug: "kuveyt-turk",
    name: "Kuveyt Türk Katılım Bankası",
    branch: "Şirinevler",
    swift: "KTEFTRIS",
    holder: "GÖZBEBEKLERİ YARDIMLAŞMA VE DAYANIŞMA DERNEĞİ",
    logo: "/kuveyt-turk.png",
    currencies: [
      { code: "TL", accountNo: "8023858", extNo: "5", iban: "TR790020500000802385800005" },
    ],
  },
  {
    slug: "ziraat-bankasi",
    name: "T.C. Ziraat Bankası",
    branch: "Şirinevler",
    swift: "TCZBTR2AXXX",
    holder: "GÖZBEBEKLERİ YARDIMLAŞMA VE DAYANIŞMA DERNEĞİ",
    logo: "/ziraat-bankasi.png",
    currencies: [
      { code: "TL", accountNo: "826-82467702", extNo: "5004", iban: "TR700001000826824677025004" },
      { code: "USD", accountNo: "826-82467702", extNo: "5005", iban: "TR430001000826824677025005" },
    ],
  },
  {
    slug: "ziraat-katilim",
    name: "Ziraat Katılım Bankası",
    branch: "Şirinevler Şubesi",
    swift: "ZKBATRIS",
    holder: "Göz Bebekleri Yardımlaşma Ve Dayanışma Derneği",
    logo: "/ziraat-katilim.jpg",
    currencies: [
      { code: "TL", accountNo: "166-1643884", extNo: "4", iban: "TR800020900001643884000004" },
      { code: "EURO", accountNo: "166-1643884", extNo: "6", iban: "TR260020900001643884000006" },
      { code: "USD", accountNo: "166-1643884", extNo: "5", iban: "TR530020900001643884000005" },
    ],
  },
];

/**
 * Active accounts in display order, for the public page.
 *
 * Falls back to `SEED_BANKS` when the collection is empty (not yet seeded) or
 * the query fails, so the page always shows something a donor can transfer to.
 */
export async function getPublicBankAccounts(): Promise<BankAccountView[]> {
  try {
    const rows = await prisma.bankAccount.findMany({
      where: { isActive: true },
      orderBy: { order: "asc" },
      take: 50,
      select: {
        slug: true,
        name: true,
        branch: true,
        swift: true,
        holder: true,
        logo: true,
        currencies: {
          orderBy: { order: "asc" },
          select: { code: true, accountNo: true, extNo: true, iban: true },
        },
      },
    });

    if (rows.length === 0) return SEED_BANKS;

    return rows.map((row) => ({
      slug: row.slug,
      name: row.name,
      branch: row.branch ?? "",
      swift: row.swift ?? "",
      holder: row.holder,
      logo: row.logo ?? "",
      currencies: row.currencies.map((c) => ({
        code: c.code,
        accountNo: c.accountNo ?? "",
        extNo: c.extNo ?? "",
        iban: c.iban ?? "",
      })),
    }));
  } catch (error) {
    console.error("[bank-accounts] falling back to seed list:", error);
    return SEED_BANKS;
  }
}

/** Turkish IBANs are 26 characters; this accepts any country's shape. */
export function isPlausibleIban(value: string): boolean {
  return /^[A-Z]{2}\d{2}[A-Z0-9]{10,30}$/.test(value.replace(/\s/g, "").toUpperCase());
}

/** Normalise an IBAN for storage: upper case, no spaces. */
export function normalizeIban(value: string): string {
  return value.replace(/\s/g, "").toUpperCase();
}

export type BankAccountInput = {
  slug?: string;
  name?: string;
  branch?: string;
  swift?: string;
  holder?: string;
  logo?: string;
  order?: number;
  isActive?: boolean;
  currencies?: Array<{
    code?: string;
    accountNo?: string;
    extNo?: string;
    iban?: string;
  }>;
};

/**
 * Validate a submitted account.
 *
 * An IBAN typed wrong sends a donor's transfer to a stranger, and nothing
 * downstream would notice, so the shape is checked here rather than trusted.
 */
export function validateBankAccount(body: BankAccountInput): string | null {
  if (!body.name?.trim()) return "Bank name is required";
  if (!body.holder?.trim()) return "Account holder is required";
  if (!body.slug?.trim() || !/^[a-z0-9-]{2,60}$/.test(body.slug.trim())) {
    return "Slug must be 2-60 characters of lowercase letters, digits or hyphens";
  }
  if (!Array.isArray(body.currencies) || body.currencies.length === 0) {
    return "At least one currency is required";
  }
  for (const currency of body.currencies) {
    if (!currency.code?.trim()) return "Each currency needs a code";
    const iban = (currency.iban ?? "").trim();
    if (!iban) return `IBAN is required for ${currency.code}`;
    if (!isPlausibleIban(iban)) return `IBAN for ${currency.code} is not a valid IBAN`;
  }
  return null;
}

export function currencyCreateData(body: BankAccountInput) {
  return (body.currencies ?? []).map((currency, index) => ({
    code: currency.code!.trim().toUpperCase(),
    accountNo: currency.accountNo?.trim() || null,
    extNo: currency.extNo?.trim() || null,
    iban: normalizeIban(currency.iban ?? ""),
    order: index,
  }));
}
