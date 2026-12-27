"use client";

import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { dashIntl, dt } from "@/lib/dashboard/i18n";
import { DONOR_NOTE_MAX, cleanDonorNote } from "@/lib/dashboard/donor-file-notes";

type Note = { id: string; body: string; authorName: string | null; createdAt: string };

/**
 * Team notes on a donor's file.
 *
 * What a message log cannot hold: "rang them, the bank blocks foreign cards", "asked us to write
 * to the other address". Without somewhere to put it, that lives in one person's head and is lost
 * when they are away.
 *
 * Staff-written only, never shown to the donor, and capped so one paste cannot swamp the file.
 */
export function DonorNotes({ userId }: { userId: string }) {
  const [notes, setNotes] = useState<Note[]>([]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      const response = await fetch(`/api/users/${userId}/notes`, { cache: "no-store" });
      if (!response.ok) throw new Error();
      const data = await response.json();
      setNotes(Array.isArray(data.notes) ? data.notes : []);
    } catch {
      setError(dt("تعذّر تحميل الملاحظات."));
    }
  }, [userId]);

  useEffect(() => {
    void load();
  }, [load]);

  async function add() {
    const body = cleanDonorNote(draft);
    if (!body) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`/api/users/${userId}/notes`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ body }),
      });
      if (!response.ok) throw new Error();
      setDraft("");
      await load();
    } catch {
      setError(dt("تعذّر حفظ الملاحظة."));
    } finally {
      setBusy(false);
    }
  }

  async function remove(noteId: string) {
    setBusy(true);
    try {
      await fetch(`/api/users/${userId}/notes?noteId=${noteId}`, { method: "DELETE" });
      await load();
    } catch {
      setError(dt("تعذّر حذف الملاحظة."));
    } finally {
      setBusy(false);
    }
  }

  const date = (value: string) => new Date(value).toLocaleString(dashIntl("ar-EG"));

  return (
    <section className="rounded-xl border bg-card p-4">
      <h2 className="font-semibold">{dt("ملاحظات الفريق")}</h2>
      <p className="mt-1 text-xs text-muted-foreground">
        {dt("يكتبها الفريق ولا يراها المتبرع. لا تكتبوا هنا أرقام بطاقات أو بيانات دفع.")}
      </p>
      <div className="mt-3 space-y-2">
        <textarea
          className="min-h-20 w-full rounded-md border bg-background p-2 text-sm"
          value={draft}
          maxLength={DONOR_NOTE_MAX}
          onChange={(event) => setDraft(event.target.value)}
          placeholder={dt("ما الذي يحتاج الفريق أن يعرفه عن هذا المتبرع؟")}
          aria-label={dt("ملاحظة جديدة")}
        />
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs text-muted-foreground">
            {draft.length}/{DONOR_NOTE_MAX}
          </span>
          <Button type="button" disabled={busy || !cleanDonorNote(draft)} onClick={() => void add()}>
            {dt("حفظ")}
          </Button>
        </div>
      </div>
      {error && <p className="mt-2 text-sm text-red-700">{error}</p>}
      {notes.length === 0 ? (
        <p className="mt-3 text-sm text-muted-foreground">{dt("لا ملاحظات بعد.")}</p>
      ) : (
        <ul className="mt-3 space-y-2">
          {notes.map((note) => (
            <li key={note.id} className="rounded-lg border bg-background p-3">
              <p className="whitespace-pre-wrap text-sm" dir="auto">
                {note.body}
              </p>
              <div className="mt-1 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                <span>
                  {note.authorName ?? dt("غير معروف")} · {date(note.createdAt)}
                </span>
                <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={() => void remove(note.id)}>
                  {dt("حذف")}
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
