"use client";

import { useCallback, useEffect, useState } from "react";
import axios from "axios";
import { toast } from "react-hot-toast";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Landmark, Loader2, Plus, Save, Trash2 } from "lucide-react";
import { PageHeader } from "@/components/dashboard/PageHeader";
import { isPlausibleIban } from "@/lib/bank-accounts";

type Currency = { code: string; accountNo: string; extNo: string; iban: string };
type Bank = {
  id?: string;
  slug: string;
  name: string;
  branch: string;
  swift: string;
  holder: string;
  logo: string;
  order: number;
  isActive: boolean;
  currencies: Currency[];
};

const EMPTY_CURRENCY: Currency = { code: "", accountNo: "", extNo: "", iban: "" };

const EMPTY_BANK: Bank = {
  slug: "",
  name: "",
  branch: "",
  swift: "",
  holder: "",
  logo: "",
  order: 0,
  isActive: true,
  currencies: [{ ...EMPTY_CURRENCY }],
};

function Field({
  label,
  value,
  onChange,
  placeholder,
  hint,
  invalid,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  hint?: string;
  invalid?: boolean;
}) {
  return (
    <label className="block">
      <span className="block text-xs font-semibold text-slate-500 mb-1">{label}</span>
      <Input
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        className={invalid ? "border-red-400 focus-visible:ring-red-400" : undefined}
      />
      {hint && <span className="block text-[11px] text-slate-400 mt-1">{hint}</span>}
    </label>
  );
}

export default function BankAccountsPage() {
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [banks, setBanks] = useState<Bank[]>([]);

  const load = useCallback(() => {
    setLoading(true);
    axios
      .get<{ banks: Bank[] }>("/api/admin/bank-accounts")
      .then((res) => {
        setBanks(
          (res.data.banks ?? []).map((b) => ({
            ...b,
            branch: b.branch ?? "",
            swift: b.swift ?? "",
            logo: b.logo ?? "",
            currencies: (b.currencies ?? []).map((c) => ({
              code: c.code ?? "",
              accountNo: c.accountNo ?? "",
              extNo: c.extNo ?? "",
              iban: c.iban ?? "",
            })),
          }))
        );
      })
      .catch(() => toast.error("تعذّر تحميل الحسابات البنكية"))
      .finally(() => setLoading(false));
  }, []);

  useEffect(load, [load]);

  const update = (index: number, patch: Partial<Bank>) =>
    setBanks((prev) => prev.map((b, i) => (i === index ? { ...b, ...patch } : b)));

  const updateCurrency = (bankIndex: number, currencyIndex: number, patch: Partial<Currency>) =>
    setBanks((prev) =>
      prev.map((b, i) =>
        i === bankIndex
          ? {
              ...b,
              currencies: b.currencies.map((c, j) =>
                j === currencyIndex ? { ...c, ...patch } : c
              ),
            }
          : b
      )
    );

  const save = async (bank: Bank, index: number) => {
    const key = bank.id ?? `new-${index}`;
    setSavingId(key);
    try {
      if (bank.id) {
        await axios.put(`/api/admin/bank-accounts/${bank.id}`, bank);
      } else {
        await axios.post("/api/admin/bank-accounts", bank);
      }
      toast.success("تم الحفظ");
      load();
    } catch (error) {
      const message =
        axios.isAxiosError(error) && error.response?.data?.error
          ? String(error.response.data.error)
          : "تعذّر الحفظ";
      toast.error(message);
    } finally {
      setSavingId(null);
    }
  };

  const remove = async (bank: Bank, index: number) => {
    if (!bank.id) {
      setBanks((prev) => prev.filter((_, i) => i !== index));
      return;
    }
    // A deleted account disappears from the public transfer page immediately,
    // so this asks first rather than relying on an undo that does not exist.
    if (!window.confirm(`حذف ${bank.name}? سيختفي من صفحة التحويل البنكي فوراً.`)) return;
    try {
      await axios.delete(`/api/admin/bank-accounts/${bank.id}`);
      toast.success("تم الحذف");
      load();
    } catch {
      toast.error("تعذّر الحذف");
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24">
        <Loader2 className="w-6 h-6 animate-spin text-slate-400" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="الحسابات البنكية"
        description="الحسابات المعروضة في صفحة التحويل البنكي. أي تعديل هنا يظهر للمتبرعين خلال دقيقة، دون نشر إصدار جديد."
      />

      {banks.length === 0 && (
        <Card className="p-6 text-sm text-slate-500">
          لا توجد حسابات بعد. شغّل <code className="font-mono">npm run seed:bank-accounts</code> لنقل
          الحسابات الحالية، أو أضف حساباً يدوياً.
        </Card>
      )}

      {banks.map((bank, index) => {
        const key = bank.id ?? `new-${index}`;
        return (
          <Card key={key} className="p-5 space-y-5">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-2 min-w-0">
                <Landmark className="w-4 h-4 text-slate-400 shrink-0" />
                <span className="font-bold text-slate-800 truncate">
                  {bank.name || "حساب جديد"}
                </span>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                <label className="flex items-center gap-2 text-xs text-slate-500">
                  <Switch
                    checked={bank.isActive}
                    onCheckedChange={(v) => update(index, { isActive: v })}
                  />
                  ظاهر
                </label>
                <Button variant="ghost" size="sm" onClick={() => remove(bank, index)}>
                  <Trash2 className="w-4 h-4 text-red-500" />
                </Button>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="اسم البنك" value={bank.name} onChange={(v) => update(index, { name: v })} />
              <Field
                label="اسم صاحب الحساب"
                value={bank.holder}
                onChange={(v) => update(index, { holder: v })}
                hint="كما هو مسجَّل لدى البنك بالضبط — اختلافه قد يُرجع الحوالة."
              />
              <Field label="الفرع" value={bank.branch} onChange={(v) => update(index, { branch: v })} />
              <Field label="SWIFT / BIC" value={bank.swift} onChange={(v) => update(index, { swift: v })} />
              <Field
                label="المعرّف (slug)"
                value={bank.slug}
                onChange={(v) => update(index, { slug: v })}
                placeholder="ziraat-bankasi"
                hint="حروف إنجليزية صغيرة وأرقام وشرطات."
              />
              <Field
                label="الشعار"
                value={bank.logo}
                onChange={(v) => update(index, { logo: v })}
                placeholder="/ziraat-bankasi.png"
              />
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-500">العملات والحسابات</span>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    update(index, { currencies: [...bank.currencies, { ...EMPTY_CURRENCY }] })
                  }
                >
                  <Plus className="w-3.5 h-3.5 me-1" />
                  عملة
                </Button>
              </div>

              {bank.currencies.map((currency, currencyIndex) => {
                const ibanBad = currency.iban.trim() !== "" && !isPlausibleIban(currency.iban);
                return (
                  <div
                    key={currencyIndex}
                    className="grid gap-3 sm:grid-cols-[90px_1fr_90px_2fr_auto] items-start rounded-lg border border-slate-100 p-3"
                  >
                    <Field
                      label="العملة"
                      value={currency.code}
                      onChange={(v) => updateCurrency(index, currencyIndex, { code: v })}
                      placeholder="TL"
                    />
                    <Field
                      label="رقم الحساب"
                      value={currency.accountNo}
                      onChange={(v) => updateCurrency(index, currencyIndex, { accountNo: v })}
                    />
                    <Field
                      label="الفرعي"
                      value={currency.extNo}
                      onChange={(v) => updateCurrency(index, currencyIndex, { extNo: v })}
                    />
                    <Field
                      label="IBAN"
                      value={currency.iban}
                      onChange={(v) => updateCurrency(index, currencyIndex, { iban: v })}
                      invalid={ibanBad}
                      hint={ibanBad ? "هذا ليس IBAN صالحاً." : undefined}
                    />
                    <div className="pt-6">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() =>
                          update(index, {
                            currencies: bank.currencies.filter((_, j) => j !== currencyIndex),
                          })
                        }
                      >
                        <Trash2 className="w-4 h-4 text-slate-400" />
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="flex justify-end">
              <Button onClick={() => save(bank, index)} disabled={savingId === key}>
                {savingId === key ? (
                  <Loader2 className="w-4 h-4 animate-spin me-1" />
                ) : (
                  <Save className="w-4 h-4 me-1" />
                )}
                حفظ
              </Button>
            </div>
          </Card>
        );
      })}

      <Button
        variant="outline"
        onClick={() => setBanks((prev) => [...prev, { ...EMPTY_BANK, order: prev.length }])}
      >
        <Plus className="w-4 h-4 me-1" />
        إضافة بنك
      </Button>
    </div>
  );
}
