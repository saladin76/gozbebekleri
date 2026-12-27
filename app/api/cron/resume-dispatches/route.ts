import { NextRequest, NextResponse } from "next/server";
import { isCronAuthorizationValid } from "@/lib/communication/cron-auth";
import { resumeStaleDispatches } from "@/lib/events/resume-stale-dispatches";
import { recoverStuckRenderedDeliveries } from "@/lib/communication/stuck-delivery-recovery";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

/**
 * Re-sends receipts and donor messages whose dispatch was cut off — see `resumeStaleDispatches` —
 * and frees deliveries stranded at RENDERED.
 *
 * A RENDERED row is a delivery mid-flight. If the process is killed between creating the row and
 * marking its outcome, it stays RENDERED forever: excluded from the resend check (right, that
 * avoids a duplicate send) and therefore absent from RETRYABLE_STATUSES too, so no retry list or
 * dashboard button can ever see it. The sweep flips a row that is still RENDERED long past any
 * realistic send into FAILED, which the dashboard does list. It carries the
 * DELIVERY_OUTCOME_UNCERTAIN prefix, so `retry-recipient-guard` refuses to send it automatically:
 * nobody can tell whether the provider had already accepted it before the crash.
 */
export async function GET(request: NextRequest) {
  if (!isCronAuthorizationValid(request.headers.get("authorization"))) {
    return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }
  try {
    const result = await resumeStaleDispatches();
    // Independent of the dispatch sweep: a failure in one must not hide the other's work.
    const stuck = await recoverStuckRenderedDeliveries().catch((error) => {
      console.error("[cron/resume-dispatches] stuck-delivery sweep failed:", error);
      return { scanned: 0, recovered: [] as string[] };
    });
    return NextResponse.json({
      ok: true,
      ...result,
      stuckRenderedScanned: stuck.scanned,
      stuckRenderedRecovered: stuck.recovered.length,
    });
  } catch (error) {
    console.error("[cron/resume-dispatches] failed:", error);
    return NextResponse.json({ ok: false, error: "run failed" }, { status: 500 });
  }
}
