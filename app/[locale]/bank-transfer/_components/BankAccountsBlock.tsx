"use client";

import { useState } from "react";
import Image from "next/image";
import { Copy, Check } from "lucide-react";
import { useTranslations } from "next-intl";
import type { BankAccountView } from "@/lib/bank-accounts";

type Bank = BankAccountView;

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
          <p className="text-sm font-bold text-gray-900">{bank.holder}</p>
        </div>
        <CopyButton text={bank.holder} label={t("copy")} t={t} />
      </div>

      {/* Account rows */}
      <div className="divide-y divide-gray-100">
        {bank.currencies.map((acc) => (
          <div key={acc.iban} className="px-6 py-4">
            <div className="flex items-start justify-between gap-4">
              <div className="flex-1 min-w-0 space-y-2">
                <div className="flex items-center gap-2 flex-wrap">
                  <span
                    className={`text-[11px] font-black px-2.5 py-0.5 rounded-md ${
                      CURRENCY_STYLE[acc.code] ?? "bg-gray-100 text-gray-600 border border-gray-200"
                    }`}
                  >
                    {acc.code}
                  </span>
                  <span className="text-xs text-gray-400">
                    {t("accountNo")} <span className="text-gray-700 font-semibold">{acc.accountNo}</span>
                  </span>
                  <span className="text-xs text-gray-400">
                    {t("extNo")} <span className="text-gray-700 font-semibold">{acc.extNo}</span>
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
 * Reused by /bank-transfer (manual flow) and /donation-failed (post-failure
 * recovery). Both fetch the accounts on the server and pass them in.
 */
export default function BankAccountsBlock({ banks }: { banks: Bank[] }) {
  const t = useTranslations("BankTransfer");
  return (
    <div className="max-w-4xl mx-auto px-4 py-8 space-y-4">
      {banks.map((bank) => (
        <BankCard key={bank.slug} bank={bank} t={t} />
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
