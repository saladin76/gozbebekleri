"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { Copy, Check } from "lucide-react";
import { useTranslations, useLocale } from "next-intl";

interface Account {
  type: string;
  number: string;
  ext: string;
  iban: string;
}

interface Bank {
  name: string;
  branch: string;
  swift: string;
  accountName: string;
  logo: string;
  accounts: Account[];
}

const BANKS: Bank[] = [
  {
    name: "Kuveyt Türk Katılım Bankası",
    branch: "Şirinevler",
    swift: "KTEFTRIS",
    accountName: "GÖZBEBEKLERİ YARDIMLAŞMA VE DAYANIŞMA DERNEĞİ",
    logo: "/kuveyt-turk.png",
    accounts: [
      { type: "TL", number: "8023858", ext: "5", iban: "TR790020500000802385800005" },
    ],
  },
  {
    name: "T.C. Ziraat Bankası",
    branch: "Şirinevler",
    swift: "TCZBTR2AXXX",
    accountName: "GÖZBEBEKLERİ YARDIMLAŞMA VE DAYANIŞMA DERNEĞİ",
    logo: "/ziraat-bankasi.png",
    accounts: [
      { type: "TL", number: "826-82467702", ext: "5004", iban: "TR700001000826824677025004" },
      { type: "USD", number: "826-82467702", ext: "5005", iban: "TR430001000826824677025005" },
    ],
  },
  {
    name: "Ziraat Katılım Bankası",
    branch: "Şirinevler Şubesi",
    swift: "ZKBATRIS",
    accountName: "Göz Bebekleri Yardımlaşma Ve Dayanışma Derneği",
    logo: "/ziraat-katilim.jpg",
    accounts: [
      { type: "TL", number: "166-1643884", ext: "4", iban: "TR800020900001643884000004" },
      { type: "EURO", number: "166-1643884", ext: "6", iban: "TR260020900001643884000006" },
      { type: "USD", number: "166-1643884", ext: "5", iban: "TR530020900001643884000005" },
    ],
  },
];

const CURRENCY_STYLE: Record<string, string> = {
  TL: "bg-red-50 text-red-600 border border-red-200",
  USD: "bg-emerald-50 text-emerald-700 border border-emerald-200",
  EURO: "bg-blue-50 text-blue-700 border border-blue-200",
};

function formatIBAN(iban: string) {
  return iban.replace(/(.{4})/g, "$1 ").trim();
}

function CopyButton({
  text,
  label,
  t,
}: {
  text: string;
  label?: string;
  t: ReturnType<typeof useTranslations>;
}) {
  const [copied, setCopied] = useState(false);
  const handleCopy = async () => {
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };
  return (
    <button
      onClick={handleCopy}
      aria-label={label ? undefined : copied ? t("copied") : `${t("copy")} ${text}`}
      className={`inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1.5 rounded-lg border transition-all ${
        copied
          ? "border-green-200 bg-green-50 text-green-600"
          : "border-gray-200 bg-gray-50 text-gray-500 hover:bg-[#025EB8] hover:border-[#025EB8] hover:text-white"
      }`}
    >
      {copied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
      {label && <span>{copied ? t("copied") : label}</span>}
    </button>
  );
}

function BankCard({ bank, t }: { bank: Bank; t: ReturnType<typeof useTranslations> }) {
  return (
    <div className="bg-white border border-gray-200 rounded-2xl overflow-hidden shadow-sm">
      {/* Header */}
      <div className="flex items-center gap-4 px-6 py-5 border-b border-gray-100">
        <div className="relative w-36 h-10 flex-shrink-0">
          <Image src={bank.logo} alt={bank.name} fill className="object-contain object-left" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-base font-bold text-gray-900 leading-tight">{bank.name}</p>
          <p className="text-xs text-gray-400 mt-0.5">{t("branch")} {bank.branch}</p>
        </div>
        <div className="hidden sm:block text-right flex-shrink-0">
          <p className="text-[10px] uppercase tracking-widest text-gray-400 font-semibold">Swift / BIC</p>
          <div className="flex items-center gap-1.5 justify-end mt-0.5">
            <p className="text-sm font-black text-gray-800 tracking-widest">{bank.swift}</p>
            <CopyButton text={bank.swift} t={t} />
          </div>
        </div>
      </div>

      {/* Swift — mobile only */}
      <div className="sm:hidden flex items-center justify-between px-6 py-3 bg-gray-50 border-b border-gray-100">
        <div>
          <p className="text-[10px] uppercase tracking-widest text-gray-400 font-semibold">Swift / BIC</p>
          <p className="text-sm font-black text-gray-800 tracking-widest mt-0.5">{bank.swift}</p>
        </div>
        <CopyButton text={bank.swift} t={t} />
      </div>

      {/* Account holder */}
      <div className="flex items-center justify-between gap-4 px-6 py-4 bg-[#025EB8]/[0.03] border-b border-gray-100">
        <div className="min-w-0">
          <p className="text-[10px] uppercase tracking-widest text-gray-400 font-semibold mb-0.5">{t("accountHolder")}</p>
          <p className="text-sm font-bold text-gray-900">{bank.accountName}</p>
        </div>
        <CopyButton text={bank.accountName} label={t("copy")} t={t} />
      </div>

      {/* Account rows */}
      <div className="divide-y divide-gray-100">
        {bank.accounts.map((acc) => (
          <div key={acc.iban} className="px-6 py-4">
            <div className="flex items-start justify-between gap-4">
              <div className="flex-1 min-w-0 space-y-2">
                <div className="flex items-center gap-2 flex-wrap">
                  <span
                    className={`text-[11px] font-black px-2.5 py-0.5 rounded-md ${
                      CURRENCY_STYLE[acc.type] ?? "bg-gray-100 text-gray-600 border border-gray-200"
                    }`}
                  >
                    {acc.type}
                  </span>
                  <span className="text-xs text-gray-400">
                    {t("accountNo")} <span className="text-gray-700 font-semibold">{acc.number}</span>
                  </span>
                  <span className="text-xs text-gray-400">
                    {t("extNo")} <span className="text-gray-700 font-semibold">{acc.ext}</span>
                  </span>
                </div>
                <p className="text-base font-black text-gray-900 tracking-widest font-mono">
                  {formatIBAN(acc.iban)}
                </p>
              </div>
              <CopyButton text={acc.iban} label={t("copyIban")} t={t} />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * Renders the full list of banks + the contact-us footer.
 * Reused by /bank-transfer (manual flow) and /donation-failed (post-failure recovery).
 */
/** ISO 4217 is what the dashboard stores; these are the labels this page has always shown. */
const CURRENCY_LABEL: Record<string, string> = { TRY: "TL", EUR: "EURO", USD: "USD" };

type ApiBank = {
  name: string; branch: string; holder: string; swift: string; logo: string;
  currencies: { code: string; accountNo: string; extNo: string; iban: string }[];
};

export default function BankAccountsBlock() {
  const t = useTranslations("BankTransfer");
  const locale = useLocale();
  // These are live payment destinations. Until the association has entered them in the
  // dashboard and checked each IBAN against its official document, the constants above —
  // which this page has always shown — stay on screen. The database takes over only once
  // it actually has accounts to show, and an empty or failed response never blanks the
  // page: a donor who is shown no account, or a wrong one, sends their transfer nowhere.
  const [banks, setBanks] = useState<Bank[]>(BANKS);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`/api/bank-accounts?locale=${encodeURIComponent(locale)}`, { cache: "no-store" });
        if (!res.ok) return;
        const data = (await res.json()) as { items?: ApiBank[] };
        const items = (data.items ?? [])
          .map((b) => ({
            name: b.name,
            branch: b.branch,
            swift: b.swift,
            accountName: b.holder,
            logo: b.logo,
            accounts: b.currencies.map((c) => ({
              type: CURRENCY_LABEL[c.code] ?? c.code,
              number: c.accountNo,
              ext: c.extNo,
              iban: c.iban,
            })),
          }))
          .filter((b) => b.accounts.length > 0);
        if (!cancelled && items.length) setBanks(items);
      } catch {
        // keep the constants
      }
    })();
    return () => { cancelled = true; };
  }, [locale]);

  return (
    <div className="max-w-4xl mx-auto px-4 py-8 space-y-4">
      {banks.map((bank, i) => (
        <BankCard key={bank.swift || `${bank.name}-${i}`} bank={bank} t={t} />
      ))}
      <p className="text-center text-sm text-gray-400 pt-2">
        {t("footer")}{" "}
        <a href="mailto:iletisim@gozbebekleri.org" className="text-[#025EB8] font-semibold hover:underline">
          iletisim@gozbebekleri.org
        </a>
      </p>
    </div>
  );
}
