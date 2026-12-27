import { NextRequest, NextResponse } from "next/server";
import { isCronAuthorizationValid } from "@/lib/communication/cron-auth";
import { resumeStaleDispatches } from "@/lib/events/resume-stale-dispatches";
import { recoverStuckRenderedDeliveries } from "@/lib/communication/stuck-delivery-recovery";
import { resumeMissingConversions } from "@/lib/tracking/resume-missing-conversions";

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
 *
 * It also sends the ad-platform conversions a paid donation still owes. `dispatchDonationPaid`
 * sends them once, when the payment settles; a network failure at that moment left the donation
 * unreported for good, and re-sending existed only as a button in the dashboard. An unreported
 * donation is not a lost donation, but the campaign that produced it never learns it worked, so
 * the bidding optimises against incomplete data.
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
    // Each sweep is independent: a failure in one must not hide the others' work.
    const conversions = await resumeMissingConversions().catch((error) => {
      console.error("[cron/resume-dispatches] conversion sweep failed:", error);
      return null;
    });
    return NextResponse.json({
      ok: true,
      ...result,
      stuckRenderedScanned: stuck.scanned,
      stuckRenderedRecovered: stuck.recovered.length,
      conversions: conversions && {
        found: conversions.found,
        sent: conversions.sent,
        stillMissing: conversions.stillMissing,
        gaveUp: conversions.gaveUp,
        // Past Meta's 7-day cutoff: nothing here resolves these, so they are reported every run.
        agedOut: conversions.agedOut.length,
      },
    });
  } catch (error) {
    console.error("[cron/resume-dispatches] failed:", error);
    return NextResponse.json({ ok: false, error: "run failed" }, { status: 500 });
  }
}
