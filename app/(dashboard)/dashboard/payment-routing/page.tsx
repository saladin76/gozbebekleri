"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import axios from "axios";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

/**
 * Payment routing: which gateway charges a donor.
 *
 * Three levers, in the order the server applies them:
 *   1. a pinned donor — one person, whatever else is configured;
 *   2. a country rule — "donors from Germany go to Stripe", matched on their own phone number or
 *      on where they are, with the phone winning when both match;
 *   3. the main gateway — the baseline for everyone else.
 *
 * With nothing configured, every donation routes exactly as this site routed it before this page
 * existed. The report below is read from the donations themselves, not from this configuration:
 * what matters is which rail took the money, not which one the donor was sent to.
 */

type Gateway = "PAYFOR" | "STRIPE";
type Choice = Gateway | "AUTO";
type MatchBy = "ANY" | "IP" | "PHONE";

type Donor = { id: string; name: string | null; email: string | null; phone: string | null };
type OverrideRow = { userId: string; gateway: Gateway; reason: string; setBy: string; setAt: string; donor: Donor | null };
type CountryRuleRow = { country: string; gateway: Gateway; matchBy: MatchBy; reason: string; setBy: string; setAt: string };
type LogRow = {
  at: string;
  scope: "DONOR" | "COUNTRY";
  userId?: string;
  country?: string;
  from: Choice;
  to: Choice;
  matchBy?: MatchBy;
  reason: string;
  by: string;
};
type Config = {
  mainGateway: Gateway;
  mainGatewayOptions: Gateway[];
  payforEnabled: boolean;
  overrides: OverrideRow[];
  countryRules: CountryRuleRow[];
  log: LogRow[];
};
type Tally = { gateway: string; paid: number; failed: number; pending: number; total: number; paidPercent: number | null };
type Report = {
  days: number;
  gateways: Tally[];
  byCountry: Array<{ country: string; total: number; gateways: Tally[] }>;
  neverReachedAGateway: number;
};

const GATEWAY_LABEL: Record<string, string> = { PAYFOR: "PayFor", STRIPE: "Stripe", NONE: "لم تصل بوّابة" };
const MATCH_LABEL: Record<MatchBy, string> = { ANY: "الهاتف أو الموقع", PHONE: "الهاتف فقط", IP: "الموقع فقط" };

export default function PaymentRoutingPage() {
  const [config, setConfig] = useState<Config | null>(null);
  const [report, setReport] = useState<Report | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const [configRes, reportRes] = await Promise.all([
        axios.get("/api/admin/payments/routing"),
        axios.get("/api/admin/payments/routing-report?days=30"),
      ]);
      setConfig(configRes.data);
      setReport(reportRes.data);
    } catch {
      setError("تعذّر تحميل الإعدادات. حدّث الصفحة.");
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const send = useCallback(
    async (body: Record<string, unknown>) => {
      setBusy(true);
      setError(null);
      try {
        const res = await axios.post("/api/admin/payments/routing", body);
        if (!res.data?.ok) setError(messageFor(res.data?.error));
        await load();
      } catch (caught) {
        const code = axios.isAxiosError(caught) ? caught.response?.data?.error : null;
        setError(messageFor(code));
      } finally {
        setBusy(false);
      }
    },
    [load],
  );

  if (!config) {
    return <div className="p-6 text-sm text-gray-500">{error ?? "جارٍ التحميل…"}</div>;
  }

  return (
    <div className="space-y-8 p-4 sm:p-6" dir="rtl">
      <header>
        <h1 className="text-xl font-bold">توجيه المدفوعات</h1>
        <p className="mt-1 max-w-3xl text-sm text-gray-600">
          أيّ بوّابة تخصم من المتبرع. الترتيب: متبرع مثبَّت، ثم قاعدة بلد، ثم البوّابة الأساسية.
          ما لم تضبطوا شيئًا هنا، يسير كل تبرع كما كان يسير تمامًا.
        </p>
        {!config.payforEnabled && (
          <p className="mt-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900">
            مفتاح PayFor مُطفأ في الإعدادات العامة، فكل التبرعات تذهب إلى Stripe مهما كان المضبوط هنا.
          </p>
        )}
      </header>

      {error && <p className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-800">{error}</p>}

      <MainGatewayCard config={config} busy={busy} onChange={(gateway) => send({ action: "mainGateway", gateway })} />
      <CountryRulesCard config={config} busy={busy} onSave={(body) => send({ action: "country", ...body })} />
      <DonorPinsCard config={config} busy={busy} onSave={(body) => send({ action: "donor", ...body })} />
      {report && <ReportCard report={report} />}
      <LogCard log={config.log} />
    </div>
  );
}

function messageFor(code: unknown): string {
  switch (code) {
    case "REASON_REQUIRED":
      return "اكتب سببًا — السبب هو ما يجعل القرار مراجَعًا بعد ستة أشهر.";
    case "INVALID_USER":
      return "معرّف المتبرع غير صحيح.";
    case "INVALID_COUNTRY":
      return "رمز البلد حرفان، مثل TR أو DE.";
    case "INVALID_GATEWAY":
      return "اختر بوّابة صحيحة.";
    case "TOO_MANY_RULES":
      return "بلغت الحد الأقصى للقواعد.";
    default:
      return "تعذّر الحفظ.";
  }
}

function Card({ title, note, children }: { title: string; note?: string; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-gray-200 bg-white p-4 sm:p-5">
      <h2 className="font-semibold">{title}</h2>
      {note && <p className="mt-1 text-sm text-gray-600">{note}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}

function MainGatewayCard({ config, busy, onChange }: { config: Config; busy: boolean; onChange: (gateway: Gateway) => void }) {
  return (
    <Card title="البوّابة الأساسية" note="لكل متبرع لا تنطبق عليه قاعدة ولا تثبيت. التبرع المتكرر على Stripe دائمًا.">
      <div className="flex flex-wrap gap-2">
        {config.mainGatewayOptions.map((gateway) => (
          <Button
            key={gateway}
            type="button"
            disabled={busy}
            variant={config.mainGateway === gateway ? "default" : "outline"}
            onClick={() => onChange(gateway)}
          >
            {GATEWAY_LABEL[gateway]}
          </Button>
        ))}
      </div>
    </Card>
  );
}

function CountryRulesCard({
  config,
  busy,
  onSave,
}: {
  config: Config;
  busy: boolean;
  onSave: (body: { country: string; choice: Choice; matchBy: MatchBy; reason: string }) => void;
}) {
  const [country, setCountry] = useState("");
  const [gateway, setGateway] = useState<Gateway>("STRIPE");
  const [matchBy, setMatchBy] = useState<MatchBy>("ANY");
  const [reason, setReason] = useState("");

  return (
    <Card
      title="قواعد البلدان"
      note="يُطابَق برقم هاتف المتبرع أو بموقعه. عند تطابق الاثنين على بلدين، يغلب الهاتف: المسافر لا يغيّر بنكه."
    >
      <div className="grid gap-2 sm:grid-cols-[6rem_9rem_11rem_1fr_auto]">
        <Input value={country} onChange={(e) => setCountry(e.target.value.toUpperCase().slice(0, 2))} placeholder="TR" aria-label="رمز البلد" />
        <select className="h-10 rounded-md border border-gray-300 px-2 text-sm" value={gateway} onChange={(e) => setGateway(e.target.value as Gateway)} aria-label="البوّابة">
          <option value="PAYFOR">PayFor</option>
          <option value="STRIPE">Stripe</option>
        </select>
        <select className="h-10 rounded-md border border-gray-300 px-2 text-sm" value={matchBy} onChange={(e) => setMatchBy(e.target.value as MatchBy)} aria-label="المطابقة">
          {(Object.keys(MATCH_LABEL) as MatchBy[]).map((key) => (
            <option key={key} value={key}>{MATCH_LABEL[key]}</option>
          ))}
        </select>
        <Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="السبب — مطلوب" aria-label="السبب" />
        <Button type="button" disabled={busy || !country || !reason.trim()} onClick={() => onSave({ country, choice: gateway, matchBy, reason })}>
          إضافة
        </Button>
      </div>

      {config.countryRules.length === 0 ? (
        <p className="mt-4 text-sm text-gray-500">لا قواعد. كل متبرع يسير على البوّابة الأساسية.</p>
      ) : (
        <ul className="mt-4 divide-y divide-gray-100">
          {config.countryRules.map((rule) => (
            <li key={rule.country} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
              <span>
                <b>{rule.country}</b> → {GATEWAY_LABEL[rule.gateway]} · <span className="text-gray-500">{MATCH_LABEL[rule.matchBy]}</span>
              </span>
              <span className="text-gray-500">{rule.reason}</span>
              <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={() => onSave({ country: rule.country, choice: "AUTO", matchBy: rule.matchBy, reason: "إلغاء القاعدة" })}>
                إلغاء
              </Button>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function DonorPinsCard({
  config,
  busy,
  onSave,
}: {
  config: Config;
  busy: boolean;
  onSave: (body: { userId: string; choice: Choice; reason: string }) => void;
}) {
  const [userId, setUserId] = useState("");
  const [gateway, setGateway] = useState<Gateway>("STRIPE");
  const [reason, setReason] = useState("");

  return (
    <Card title="متبرعون مثبَّتون" note="يغلب كل قاعدة. يتبع المتبرع برقم هاتفه أيضًا، فيسري عليه حتى لو تبرّع كضيف.">
      <div className="grid gap-2 sm:grid-cols-[1fr_9rem_1fr_auto]">
        <Input value={userId} onChange={(e) => setUserId(e.target.value.trim())} placeholder="معرّف المتبرع" aria-label="معرّف المتبرع" />
        <select className="h-10 rounded-md border border-gray-300 px-2 text-sm" value={gateway} onChange={(e) => setGateway(e.target.value as Gateway)} aria-label="البوّابة">
          <option value="PAYFOR">PayFor</option>
          <option value="STRIPE">Stripe</option>
        </select>
        <Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="السبب — مطلوب" aria-label="السبب" />
        <Button type="button" disabled={busy || !userId || !reason.trim()} onClick={() => onSave({ userId, choice: gateway, reason })}>
          تثبيت
        </Button>
      </div>

      {config.overrides.length === 0 ? (
        <p className="mt-4 text-sm text-gray-500">لا تثبيتات.</p>
      ) : (
        <ul className="mt-4 divide-y divide-gray-100">
          {config.overrides.map((row) => (
            <li key={row.userId} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
              <span>
                <b>{row.donor?.name ?? row.donor?.email ?? row.userId}</b> → {GATEWAY_LABEL[row.gateway]}
              </span>
              <span className="text-gray-500">{row.reason}</span>
              <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={() => onSave({ userId: row.userId, choice: "AUTO", reason: "إلغاء التثبيت" })}>
                إلغاء
              </Button>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function ReportCard({ report }: { report: Report }) {
  const countries = useMemo(() => report.byCountry.filter((row) => row.total >= 10).slice(0, 15), [report]);
  return (
    <Card
      title={`أداء البوّابات — آخر ${report.days} يومًا`}
      note="محسوب من البوّابة التي أجابت، لا من التي أُرسل إليها المتبرع. نسبة مبنية على أقل من ٣٠ تبرعًا لا تقول شيئًا."
    >
      <table className="w-full text-sm">
        <thead className="text-right text-xs uppercase tracking-wide text-gray-500">
          <tr>
            <th className="py-2">البوّابة</th>
            <th>نجح</th>
            <th>فشل</th>
            <th>معلّق</th>
            <th>الإجمالي</th>
            <th>نسبة النجاح</th>
          </tr>
        </thead>
        <tbody>
          {report.gateways.map((row) => (
            <tr key={row.gateway} className="border-t border-gray-100">
              <td className="py-2 font-medium">{GATEWAY_LABEL[row.gateway] ?? row.gateway}</td>
              <td>{row.paid}</td>
              <td>{row.failed}</td>
              <td>{row.pending}</td>
              <td>{row.total}</td>
              <td>{row.total >= 30 && row.paidPercent != null ? `${row.paidPercent}%` : "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-3 text-sm text-gray-600">
        {report.neverReachedAGateway} محاولة لم تصل بوّابة أصلًا — ليست من نصيب أيٍّ منهما.
      </p>

      {countries.length > 0 && (
        <div className="mt-5">
          <h3 className="text-sm font-semibold">حسب البلد</h3>
          <ul className="mt-2 space-y-1 text-sm">
            {countries.map((row) => (
              <li key={row.country} className="flex flex-wrap gap-x-3 border-t border-gray-100 py-1">
                <b className="w-12">{row.country}</b>
                {row.gateways.map((tally) => (
                  <span key={tally.gateway} className="text-gray-600">
                    {GATEWAY_LABEL[tally.gateway] ?? tally.gateway}: {tally.paid}/{tally.total}
                    {tally.total >= 30 && tally.paidPercent != null ? ` (${tally.paidPercent}%)` : ""}
                  </span>
                ))}
              </li>
            ))}
          </ul>
        </div>
      )}
    </Card>
  );
}

function LogCard({ log }: { log: LogRow[] }) {
  if (log.length === 0) return null;
  return (
    <Card title="سجل التغييرات">
      <ul className="space-y-1 text-sm">
        {log.slice(0, 30).map((row, index) => (
          <li key={`${row.at}-${index}`} className="flex flex-wrap gap-x-3 border-t border-gray-100 py-1">
            <span className="text-gray-500">{new Date(row.at).toLocaleString("ar")}</span>
            <span>
              {row.scope === "DONOR" ? "متبرع" : "بلد"} {row.country ?? row.userId}: {GATEWAY_LABEL[row.from] ?? row.from} →{" "}
              {GATEWAY_LABEL[row.to] ?? row.to}
            </span>
            <span className="text-gray-600">{row.reason}</span>
            <span className="text-gray-400">{row.by}</span>
          </li>
        ))}
      </ul>
    </Card>
  );
}
