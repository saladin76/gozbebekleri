"use client";

import { useEffect, useState } from "react";
import axios from "axios";
import { toast } from "react-hot-toast";
import { Card } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { CreditCard, Loader2, Lock, Settings, ShieldCheck } from "lucide-react";
import { PageHeader } from "@/components/dashboard/PageHeader";

type SettingsResponse = {
  payforEnabled?: boolean;
  currencyRateOverrides?: Record<string, number>;
};

export default function PaymentGatewaysPage() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [payforEnabled, setPayforEnabled] = useState(true);
  // The fixed lira rate, as typed. Empty means the site follows the market.
  const [tryRate, setTryRate] = useState("");
  const [savedTryRate, setSavedTryRate] = useState("");
  const [liveTryRate, setLiveTryRate] = useState<number | null>(null);
  const [savingRate, setSavingRate] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    axios
      .get<SettingsResponse>("/api/global-settings")
      .then((res) => {
        if (cancelled) return;
        setPayforEnabled(res.data?.payforEnabled !== false);
        const fixed = res.data?.currencyRateOverrides?.TRY;
        const asText = typeof fixed === "number" && fixed > 0 ? String(fixed) : "";
        setTryRate(asText);
        setSavedTryRate(asText);
      })
      .catch(() => {
        if (cancelled) return;
        setPayforEnabled(true);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // The market rate, shown only so the fixed one can be judged against it. Read
  // straight from the provider rather than the site's own endpoint, which already
  // has the fixed rate laid over it and would just echo the number back.
  useEffect(() => {
    let cancelled = false;
    fetch("https://open.er-api.com/v6/latest/USD")
      .then((r) => r.json())
      .then((d) => {
        if (!cancelled && typeof d?.rates?.TRY === "number") setLiveTryRate(d.rates.TRY);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const handleSaveRate = async () => {
    const text = tryRate.trim();
    const value = Number(text);
    if (text && (!Number.isFinite(value) || value <= 0)) {
      toast.error("اكتب رقمًا أكبر من صفر، أو اترك الحقل فارغًا لاتباع السوق");
      return;
    }
    setSavingRate(true);
    try {
      await axios.put("/api/global-settings", {
        currencyRateOverrides: text ? { TRY: value } : null,
      });
      setSavedTryRate(text);
      toast.success(
        text
          ? `تم اعتماد ${value} ليرة للدولار في كل أنحاء الموقع`
          : "عاد الموقع إلى سعر السوق"
      );
    } catch (e) {
      const msg =
        axios.isAxiosError(e) && e.response?.data?.error
          ? String(e.response.data.error)
          : "تعذّر حفظ السعر";
      toast.error(msg);
    } finally {
      setSavingRate(false);
    }
  };

  const handleTogglePayfor = async (next: boolean) => {
    const prev = payforEnabled;
    setPayforEnabled(next);
    setSaving(true);
    try {
      await axios.put("/api/global-settings", { payforEnabled: next });
      toast.success(
        next
          ? "تم تفعيل بوابة PayFor"
          : "تم إيقاف PayFor — جميع التبرعات ستمر عبر Stripe"
      );
    } catch (e) {
      setPayforEnabled(prev);
      const msg =
        axios.isAxiosError(e) && e.response?.data?.error
          ? String(e.response.data.error)
          : "تعذّر حفظ الإعداد";
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6" dir="rtl">
      <PageHeader
        title="بوابات الدفع"
        description="تحكّم في بوابات الدفع المتاحة للمتبرعين. Stripe مفعّل دائمًا ولا يمكن إيقافه. عند إيقاف PayFor، تمر جميع التبرعات في كل العملات والسيناريوهات عبر Stripe فقط."
        icon={Settings}
      />

      {loading ? (
        <Card className="p-8 flex items-center justify-center gap-2 text-muted-foreground">
          <Loader2 className="w-4 h-4 animate-spin" />
          <span className="text-sm">جاري التحميل...</span>
        </Card>
      ) : (
        <div className="space-y-4">
          <Card className="p-5 sm:p-6">
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-start gap-3">
                <div className="rounded-full bg-indigo-50 p-2 text-indigo-700">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-base font-semibold text-gray-900">
                      Stripe
                    </h2>
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 px-2 py-0.5 text-xs font-medium">
                      مفعّل دائمًا
                    </span>
                  </div>
                  <p className="text-sm text-muted-foreground mt-1">
                    البوابة الافتراضية والاحتياطية لكل العملات. لا يمكن
                    إيقافها لأنها تضمن استمرار قبول التبرعات.
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <Lock className="w-4 h-4 text-gray-400" />
                <Switch checked disabled />
              </div>
            </div>
          </Card>

          <Card className="p-5 sm:p-6">
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-start gap-3">
                <div className="rounded-full bg-amber-50 p-2 text-amber-700">
                  <CreditCard className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-base font-semibold text-gray-900">
                    PayFor (3D Secure للّيرة التركية)
                  </h2>
                  <p className="text-sm text-muted-foreground mt-1">
                    يُستخدم تلقائيًا للتبرعات بالليرة التركية (TRY) عبر تدفّق
                    3D Secure. عند الإيقاف، تتحوّل كل التبرعات إلى Stripe
                    حتى للّيرة التركية.
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {saving && (
                  <Loader2 className="w-4 h-4 animate-spin text-gray-400" />
                )}
                <Switch
                  checked={payforEnabled}
                  disabled={saving}
                  onCheckedChange={handleTogglePayfor}
                />
              </div>
            </div>
          </Card>

          <Card className="p-5">
            <div className="flex items-start gap-3">
              <Settings className="w-5 h-5 text-gray-500 mt-1 shrink-0" />
              <div className="flex-1 space-y-3">
                <div>
                  <h3 className="font-semibold text-gray-900">سعر الدولار مقابل الليرة</h3>
                  <p className="text-sm text-gray-600 mt-1">
                    سعر ثابت يُعتمد في كل أنحاء الموقع بدل سعر السوق: في العرض وفي
                    الشحن وفي تسجيل ما يعادل التبرع بالدولار. اتركه فارغًا ليتبع
                    الموقع سعر السوق.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <div className="flex items-center gap-2">
                    <span className="text-sm text-gray-600">1 دولار =</span>
                    <input
                      type="number"
                      inputMode="decimal"
                      step="0.01"
                      min="0"
                      value={tryRate}
                      onChange={(e) => setTryRate(e.target.value)}
                      placeholder="سعر السوق"
                      className="w-32 rounded-lg border border-gray-300 px-3 py-2 text-sm"
                      dir="ltr"
                    />
                    <span className="text-sm text-gray-600">ليرة</span>
                  </div>
                  <button
                    type="button"
                    onClick={handleSaveRate}
                    disabled={savingRate || tryRate.trim() === savedTryRate.trim()}
                    className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
                  >
                    {savingRate ? "يحفظ…" : "حفظ"}
                  </button>
                  {liveTryRate !== null && (
                    <span className="text-sm text-gray-500">
                      سعر السوق الآن: {liveTryRate.toFixed(2)}
                    </span>
                  )}
                </div>

                {liveTryRate !== null && savedTryRate.trim() !== "" && (
                  Number(savedTryRate) < liveTryRate ? (
                    <p className="rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-sm text-red-800">
                      السعر المعتمد <b>أقل</b> من سعر السوق ({liveTryRate.toFixed(2)}).
                      أي أن ما يصل إلى الجمعية أقل مما يظن المتبرع أنه تبرع به بنحو{" "}
                      <b>{(((liveTryRate - Number(savedTryRate)) / liveTryRate) * 100).toFixed(1)}%</b>.
                      راجع السعر.
                    </p>
                  ) : (
                    <p className="text-sm text-gray-500">
                      السعر المعتمد أعلى من السوق بنحو{" "}
                      {(((Number(savedTryRate) - liveTryRate) / liveTryRate) * 100).toFixed(1)}% —
                      هامش يغطي فرق صرف البوابة ورسوم البطاقة.
                    </p>
                  )
                )}
              </div>
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}
