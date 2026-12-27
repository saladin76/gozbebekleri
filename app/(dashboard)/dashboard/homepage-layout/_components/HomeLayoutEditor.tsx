"use client";

import { useCallback, useEffect, useState } from "react";
import { dt } from "@/lib/dashboard/i18n";
import {
  HOME_SECTION_IDS,
  defaultHomeLayout,
  type HomeLayout,
  type HomeSectionId,
} from "@/lib/home-layout";

/**
 * Which homepage sections show, and in what order.
 *
 * Not content: every project, category and article is still written on its own page. This only
 * picks and orders. Moving a row here moves the section on the public page and nothing else.
 */
const LABEL: Record<HomeSectionId, { title: string; note: string }> = {
  campaigns: { title: "المشاريع المميّزة", note: "شريط المشاريع المتحرّك أسفل الغلاف مباشرة." },
  impact: { title: "اصنع أثرًا لطفل", note: "أداة بناء التبرع المختصرة. لا تظهر ما لم يُحدَّد مشروع أثر." },
  quickDonate: { title: "التبرع السريع", note: "اختيار سريع من التصنيفات." },
  stats: { title: "شريط الأرقام", note: "أرقام الجمعية الأربعة." },
  categories: { title: "تصنيفات التبرع", note: "لا تظهر ما لم تكن هناك تصنيفات منشورة." },
  posts: { title: "الأخبار", note: "لا تظهر ما لم تكن هناك مقالات منشورة." },
};

const UP = "▲";
const DOWN = "▼";

export default function HomeLayoutEditor() {
  const [layout, setLayout] = useState<HomeLayout | null>(null);
  const [saved, setSaved] = useState<HomeLayout | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    setError("");
    try {
      const response = await fetch("/api/admin/home-layout", { cache: "no-store" });
      if (!response.ok) throw new Error();
      const data = await response.json();
      setLayout(data.layout);
      setSaved(data.layout);
    } catch {
      setError(dt("تعذّر تحميل الترتيب."));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const dirty = Boolean(layout && saved && JSON.stringify(layout) !== JSON.stringify(saved));
  const visibleCount = layout?.sections.filter((section) => section.enabled).length ?? 0;

  function move(index: number, by: -1 | 1) {
    setLayout((current) => {
      if (!current) return current;
      const next = [...current.sections];
      const target = index + by;
      if (target < 0 || target >= next.length) return current;
      [next[index], next[target]] = [next[target], next[index]];
      return { ...current, sections: next };
    });
    setNotice("");
  }

  function toggle(id: HomeSectionId) {
    setLayout((current) =>
      current
        ? {
            ...current,
            sections: current.sections.map((section) =>
              section.id === id ? { ...section, enabled: !section.enabled } : section,
            ),
          }
        : current,
    );
    setNotice("");
  }

  async function save() {
    if (!layout) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/admin/home-layout", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(layout),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data?.ok) {
        setError(data?.message ?? dt("تعذّر الحفظ."));
        return;
      }
      setSaved(data.layout);
      setLayout(data.layout);
      setNotice(dt("حُفظ. الصفحة الرئيسية تعرض الترتيب الجديد الآن."));
    } catch {
      setError(dt("تعذّر الحفظ."));
    } finally {
      setBusy(false);
    }
  }

  if (!layout) {
    return <div className="p-6 text-sm text-muted-foreground">{error || dt("جارٍ التحميل…")}</div>;
  }

  return (
    <main className="space-y-5 p-4 md:p-6">
      <header>
        <h1 className="text-xl font-bold">{dt("ترتيب الصفحة الرئيسية")}</h1>
        <p className="mt-1 max-w-3xl text-sm text-muted-foreground">
          {dt(
            "أي الأقسام تظهر، وبأي ترتيب. هذه الصفحة ترتّب ولا تكتب محتوى: كل مشروع وتصنيف ومقال يُحرَّر في صفحته.",
          )}
        </p>
      </header>

      {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">{error}</p>}
      {notice && <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{notice}</p>}

      <section className="rounded-xl border bg-card p-3">
        <div className="flex items-center gap-2 rounded-lg bg-muted/50 px-3 py-2 text-sm">
          <span className="rounded border px-1.5 py-0.5 text-[11px] text-muted-foreground">{dt("مثبّت")}</span>
          <strong>{dt("الغلاف")}</strong>
          <span className="text-xs text-muted-foreground">
            {dt("أول ما يراه الزائر، وصورته مُحمَّلة مسبقًا لسرعة الصفحة — فلا يُنقل.")}
          </span>
        </div>

        <ol className="mt-2 space-y-2">
          {layout.sections.map((section, index) => (
            <li
              key={section.id}
              className={`flex flex-wrap items-center gap-2 rounded-lg border p-3 ${section.enabled ? "" : "opacity-60"}`}
            >
              <span className="w-6 text-center text-sm text-muted-foreground">{index + 1}</span>
              <div className="min-w-48 flex-1">
                <strong>{dt(LABEL[section.id].title)}</strong>
                <p className="mt-0.5 text-xs text-muted-foreground">{dt(LABEL[section.id].note)}</p>
              </div>

              <label className="flex items-center gap-1.5 text-sm">
                <input
                  type="checkbox"
                  checked={section.enabled}
                  onChange={() => toggle(section.id)}
                  aria-label={`${dt("إظهار")} ${dt(LABEL[section.id].title)}`}
                />
                {dt(section.enabled ? "ظاهر" : "مخفي")}
              </label>

              <div className="flex gap-1">
                <button
                  type="button"
                  className="rounded-md border px-2 py-1 text-sm disabled:opacity-40"
                  disabled={index === 0}
                  onClick={() => move(index, -1)}
                  aria-label={`${dt("تحريك لأعلى")}: ${dt(LABEL[section.id].title)}`}
                >
                  {UP}
                </button>
                <button
                  type="button"
                  className="rounded-md border px-2 py-1 text-sm disabled:opacity-40"
                  disabled={index === layout.sections.length - 1}
                  onClick={() => move(index, 1)}
                  aria-label={`${dt("تحريك لأسفل")}: ${dt(LABEL[section.id].title)}`}
                >
                  {DOWN}
                </button>
              </div>
            </li>
          ))}
        </ol>

        <div className="mt-3 flex flex-wrap items-center gap-2 rounded-lg border p-3">
          <div className="min-w-48 flex-1">
            <strong>{dt("شريط التبرعات الحيّة")}</strong>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {dt("يطفو فوق الصفحة ولا يقع في ترتيبها، فيُظهَر أو يُخفى فقط.")}
            </p>
          </div>
          <label className="flex items-center gap-1.5 text-sm">
            <input
              type="checkbox"
              checked={layout.toggles.ticker}
              onChange={() =>
                setLayout((current) =>
                  current ? { ...current, toggles: { ...current.toggles, ticker: !current.toggles.ticker } } : current,
                )
              }
              aria-label={dt("إظهار شريط التبرعات الحيّة")}
            />
            {dt(layout.toggles.ticker ? "ظاهر" : "مخفي")}
          </label>
        </div>
      </section>

      {visibleCount === 0 && (
        <p className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          {dt("لا يمكن إخفاء كل الأقسام — الصفحة الرئيسية واجهة الجمعية.")}
        </p>
      )}

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className="rounded-md bg-[#025EB8] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
          disabled={busy || !dirty || visibleCount === 0}
          onClick={() => void save()}
        >
          {dt(busy ? "جارٍ الحفظ…" : "حفظ")}
        </button>
        <button
          type="button"
          className="rounded-md border px-4 py-2 text-sm disabled:opacity-50"
          disabled={busy || !dirty}
          onClick={() => setLayout(saved)}
        >
          {dt("تراجع")}
        </button>
        <button
          type="button"
          className="rounded-md border px-4 py-2 text-sm disabled:opacity-50"
          disabled={busy}
          onClick={() => {
            setLayout(defaultHomeLayout());
            setNotice("");
          }}
        >
          {dt("إعادة الترتيب الأصلي")}
        </button>
      </div>

      <p className="text-xs text-muted-foreground">
        {dt(
          `الأقسام ${HOME_SECTION_IDS.length}، والغلاف مثبّت فوقها. قسم تخفيه هنا يختفي عن كل الزوار بكل اللغات.`,
        )}
      </p>
    </main>
  );
}
