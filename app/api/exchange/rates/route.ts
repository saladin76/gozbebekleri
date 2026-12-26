import { NextResponse } from "next/server";
import {
  loadRatesFromDatabase,
  refreshExchangeRatesFromApi,
} from "@/lib/exchange/rates-service";

/**
 * Public read-only exchange rates (USD base). Populated from DB; bootstraps from API if empty.
 * Clients should use this instead of calling ExchangeRate-API directly.
 */
export async function GET() {
  try {
    let row = await loadRatesFromDatabase();
    if (!row) {
      await refreshExchangeRatesFromApi();
      row = await loadRatesFromDatabase();
    }
    if (!row) {
      return NextResponse.json(
        { error: "Exchange rates unavailable", result: "error" },
        { status: 503 }
      );
    }

    const updatedIso = row.fetchedAt.toISOString();
    return NextResponse.json(
      {
        result: "success",
        base_code: "USD",
        conversion_rates: row.rates,
        rates: row.rates,
        time_last_update_utc: updatedIso,
        updatedAt: updatedIso,
      },
      {
        headers: {
          // Short on purpose. These rates are no longer only the market's: the
          // association fixes some of them by hand from the dashboard, and that
          // number has to reach donors' browsers quickly. The previous hour-long
          // stale-while-revalidate meant a rate saved in the dashboard could keep
          // being served at the old value for up to an hour — long enough for the
          // price a donor is shown to disagree with what the server charges, since
          // server-side conversion reads the database directly and picks the new
          // rate up within a minute.
          "Cache-Control": "public, s-maxage=60, stale-while-revalidate=60",
        },
      }
    );
  } catch (e) {
    console.error("[GET /api/exchange/rates]", e);
    return NextResponse.json(
      { error: "Failed to load exchange rates", result: "error" },
      { status: 503 }
    );
  }
}
