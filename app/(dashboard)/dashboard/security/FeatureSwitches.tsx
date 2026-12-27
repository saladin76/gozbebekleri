"use client";

import { useCallback, useEffect, useState } from "react";
import { dashIntl, dt } from "@/lib/dashboard/i18n";
import { FEATURE_KEYS, type FeatureKey, type FeatureSwitches as Switches } from "@/lib/site-security/feature-switches-policy";

type LogRow = { at: string; key: FeatureKey; enabled: boolean; reason: string | null; by: string };

/**
 * Per-channel switches, next to the emergency switch above them.
 *
 * The emergency switch stops EVERY payment. These close one channel and leave the rest open —
 * which is what an incident usually calls for: the subscription rail is misbehaving, or a bot is
 * trying cards, and there is no reason the evening's other donations should stop too.
 */
const LABEL: Record<FeatureKey, { title: string; note: string }> = {
  recurringDonations: {
    title: "التبرع المتكرر الجديد",
    note: "يمنع إنشاء خطط جديدة فقط. الخطط القائمة تُخصم كالمعتاد ولا يتوقف تبرع أحد.",
  },
  guestCardDonations: {
    title: "تبرع الزائر بالبطاقة",
    note: "يطلب تسجيل الدخول للتبرع بالبطاقة. المسجّلون لا يتأثرون، والحوالة البنكية تبقى مفتوحة.",
  },
  bankTransfer: {
    title: "التبرع بالحوالة البنكية",
    note: "يُغلق رفع إيصال الحوالة. البطاقة تبقى مفتوحة.",
  },
};

export default function FeatureSwitchesPanel() {
  const [switches, setSwitches] = useState<Switches | null>(null);
  const [log, setLog] = useState<LogRow[]>([]);
  const [attack, setAttack] = useState<boolean | null>(null);
  const [asking, setAsking] = useState<FeatureKey | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      const response = await fetch("/api/admin/site-security/feature-switches", {
        cache: "no-store",
        signal: AbortSignal.timeout(15000),
      });
      if (!response.ok) throw new Error();
      const data = await response.json();
      setSwitches(data.switches);
      setLog(Array.isArray(data.log) ? data.log : []);
      setAttack(typeof data.attack === "boolean" ? data.attack : null);
    } catch {
      setError(dt("تعذّر تحميل مفاتيح القنوات"));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function flip(key: FeatureKey, enabled: boolean, why: string) {
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/admin/site-security/feature-switches", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ key, enabled, reason: why }),
      });
      if (!response.ok) throw new Error();
      setAsking(null);
      setReason("");
      await load();
    } catch {
      setError(dt("تعذّر حفظ التغيير"));
    } finally {
      setBusy(false);
    }
  }

  const date = (value: string) => new Date(value).toLocaleString(dashIntl("ar-EG"));

  return (
    <section className="rounded-2xl border bg-card p-4 sm:p-5">
      <h2 className="font-semibold">{dt("مفاتيح القنوات")}</h2>
      <p className="mt-1 max-w-3xl text-sm text-muted-foreground">
        {dt(
          "المفتاح الطارئ فوق يوقف كل الدفع. هذه أدق: تُغلق قناة واحدة وتترك الباقي مفتوحًا. وأي عطل في القراءة يترك كل القنوات مفتوحة — الإغلاق قرار، لا نتيجة خلل.",
        )}
      </p>

      {attack === true && (
        <p className="mt-3 rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-900">
          {dt(
            "رُصدت موجة تجربة بطاقات الآن: بطاقات متبرعين مختلفين رُفضت في الدقائق نفسها. لم يُغلَق شيء تلقائيًّا — كل بطاقة عندنا تمر بـ3D Secure فالبوت لا يكمل التحقق. إغلاق تبرع الزائر بالبطاقة ساعةً خيارٌ لكم.",
          )}
        </p>
      )}

      {error && <p className="mt-3 text-sm text-red-700">{error}</p>}

      <div className="mt-4 space-y-3">
        {FEATURE_KEYS.map((key) => {
          const state = switches?.[key];
          const open = state?.enabled !== false;
          return (
            <div key={key} className="rounded-xl border p-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <strong>{dt(LABEL[key].title)}</strong>
                  <p className="mt-0.5 text-xs text-muted-foreground">{dt(LABEL[key].note)}</p>
                </div>
                <span
                  className={`rounded-full border px-2 py-0.5 text-xs ${
                    open ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-red-200 bg-red-50 text-red-800"
                  }`}
                >
                  {dt(open ? "مفتوحة" : "مغلقة")}
                </span>
              </div>

              {!open && state?.reason && (
                <p className="mt-2 text-sm">
                  {dt("السبب")}: {state.reason}
                  {state.changedBy ? ` · ${state.changedBy}` : ""}
                  {state.changedAt ? ` · ${date(state.changedAt)}` : ""}
                </p>
              )}

              {asking === key ? (
                <div className="mt-3 space-y-2">
                  <input
                    className="w-full rounded-md border bg-background p-2 text-sm"
                    value={reason}
                    onChange={(event) => setReason(event.target.value)}
                    placeholder={dt("لماذا تُغلق؟ — مطلوب")}
                    aria-label={dt("سبب الإغلاق")}
                  />
                  <div className="flex gap-2">
                    <button
                      type="button"
                      className="rounded-md bg-red-700 px-3 py-1.5 text-sm text-white disabled:opacity-50"
                      disabled={busy || !reason.trim()}
                      onClick={() => void flip(key, false, reason)}
                    >
                      {dt("إغلاق القناة")}
                    </button>
                    <button type="button" className="rounded-md border px-3 py-1.5 text-sm" onClick={() => setAsking(null)}>
                      {dt("إلغاء")}
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  className="mt-3 rounded-md border px-3 py-1.5 text-sm disabled:opacity-50"
                  disabled={busy || !switches}
                  onClick={() => (open ? setAsking(key) : void flip(key, true, ""))}
                >
                  {dt(open ? "إغلاق" : "إعادة الفتح")}
                </button>
              )}
            </div>
          );
        })}
      </div>

      {log.length > 0 && (
        <div className="mt-5">
          <h3 className="text-sm font-semibold">{dt("سجل التغييرات")}</h3>
          <ul className="mt-2 space-y-1 text-sm">
            {log.slice(0, 20).map((row, index) => (
              <li key={`${row.at}-${index}`} className="flex flex-wrap gap-x-3 border-t py-1">
                <span className="text-muted-foreground">{date(row.at)}</span>
                <span>
                  {dt(LABEL[row.key]?.title ?? row.key)}: {dt(row.enabled ? "فُتحت" : "أُغلقت")}
                </span>
                {row.reason && <span className="text-muted-foreground">{row.reason}</span>}
                <span className="text-muted-foreground">{row.by}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
