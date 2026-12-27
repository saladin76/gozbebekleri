import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "../auth/[...nextauth]/options";
import { resolveNewCardPaymentRoute } from "@/lib/donations/payment-routing-server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Which gateway this donor's one-time card donation should go to.
 *
 * The checkout screen asks before it decides which card form to render, because the answer can
 * depend on the donor's own phone number and on where they are — neither of which the browser can
 * judge for itself.
 *
 * **The caller must treat a failure as "use the local default".** `DonationDialog` keeps its own
 * `payforEnabled && ONE_TIME && !fallback` rule and only replaces it when this route answers; if
 * the route is slow, down, or returns anything unexpected, checkout carries on exactly as it does
 * today. That is the whole safety design: this endpoint can only ever confirm or redirect, never
 * block.
 *
 * Returns no reason, no rule and no country — the donor has no business seeing the association's
 * routing configuration. The full snapshot is frozen on the donation server-side and shown in the
 * dashboard's routing report.
 */
export async function POST(request: NextRequest) {
  try {
    const body = (await request.json().catch(() => ({}))) as {
      currency?: unknown;
      donationType?: unknown;
      phone?: unknown;
      hasFallback?: unknown;
    };

    const currency = typeof body.currency === "string" ? body.currency.slice(0, 8) : "";
    const donationType = body.donationType === "ONE_TIME" ? "ONE_TIME" : null;
    if (!donationType) return NextResponse.json({ gateway: "STRIPE" });

    // The signed-in donor's own id only. A caller cannot ask "what would donor X get?".
    const session = await getServerSession(authOptions).catch(() => null);
    const userId = (session?.user as { id?: string } | undefined)?.id ?? null;

    const route = await resolveNewCardPaymentRoute(request.headers, {
      method: "CARD",
      type: "ONE_TIME",
      currency,
      phone: typeof body.phone === "string" ? body.phone : undefined,
      userId,
      forceStripe: body.hasFallback === true,
    });

    return NextResponse.json({ gateway: route?.gateway ?? "STRIPE" });
  } catch (error) {
    console.error("[payment-route] failed:", error);
    // 500 and no gateway: the caller keeps its own default rather than being told "Stripe".
    return NextResponse.json({ error: "routing unavailable" }, { status: 500 });
  }
}
