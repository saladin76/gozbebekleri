import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/**
 * RETIRED. Nothing on the site calls it, and it forwarded any visitor's event to Meta under the
 * association's own pixel and token, so anyone could pollute the data the ads are optimised on.
 * Real conversions are sent by the server once a payment is confirmed (lib/tracking/).
 */
export async function POST() {
  return NextResponse.json({ ok: false, error: "FACEBOOK_CAPI_RELAY_RETIRED" }, { status: 410 });
}
