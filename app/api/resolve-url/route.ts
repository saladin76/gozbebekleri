import { NextResponse } from "next/server";
import { facebookUrl } from "@/lib/security/facebook-share-url";

const MAX_HOPS = 5;

/** GET /api/resolve-url?url= — follow a Facebook share link. Every hop is checked, not only the first. */
export async function GET(request: Request) {
  let current = facebookUrl(new URL(request.url).searchParams.get("url"));
  if (!current) return NextResponse.json({ error: "Only Facebook links can be resolved" }, { status: 400 });

  try {
    for (let hop = 0; hop < MAX_HOPS; hop += 1) {
      const res = await fetch(current, {
        method: "HEAD",
        redirect: "manual",
        headers: { "User-Agent": "Mozilla/5.0 (compatible; Googlebot/2.1)" },
        signal: AbortSignal.timeout(5000),
      });
      const next = facebookUrl(res.headers.get("location"), current.href);
      if (!next) break;
      current = next;
    }
  } catch {
    // The page falls back to embedding the link as it is.
  }
  return NextResponse.json({ resolved: current.href });
}
