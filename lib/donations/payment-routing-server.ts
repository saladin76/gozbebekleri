import "server-only";
import { prisma } from "@/lib/prisma";
import { parseMainGateway } from "@/lib/payment-gateway";
import { decideNewCardRoute, type RoutingSnapshot } from "./payment-routing";
import { routingPreferences } from "./donor-gateway-override";
import { getClientIp } from "@/lib/geo/country-from-request";
import { lookupIpGeo } from "@/lib/geo/ip-lookup";

/**
 * The routing decision for a new-card, one-time donation, made on the server so the checkout
 * preview and the order writer agree on it.
 *
 * Fail-safe throughout. Every lookup it does — settings, pins, country rules, the IP geo — is
 * allowed to fail, and each failure means "no routing configured", which the decision engine reads
 * as the baseline this site already uses. There is no path through this function that can send a
 * donation to a gateway it would not otherwise have used because something was unavailable.
 *
 * The IP lookup is skipped entirely unless a country rule can actually match on it, and capped at
 * 1.2 seconds when it does run: this sits in front of a donor waiting on a checkout screen.
 */
const IP_LOOKUP_BUDGET_MS = 1200;

export async function resolveNewCardPaymentRoute(
  headers: Pick<Headers, "get">,
  input: {
    method?: unknown;
    type?: unknown;
    currency: string;
    phone?: unknown;
    userId?: string | null;
    forceStripe?: boolean;
  },
): Promise<RoutingSnapshot | null> {
  if (input.method !== undefined && input.method !== "CARD") return null;
  const type = input.type ?? "ONE_TIME";
  if (type !== "ONE_TIME") return null;

  const settings = await prisma.globalSettings
    .findFirst({ orderBy: { createdAt: "asc" }, select: { mainGateway: true, payforEnabled: true } })
    .catch(() => null);

  const prefs = await routingPreferences({ userId: input.userId ?? null, phone: input.phone });

  let phone = input.phone;
  let ipCountry: string | null = null;
  if (prefs.countryRules.length > 0) {
    if ((typeof phone !== "string" || !phone.trim()) && input.userId) {
      phone = (await prisma.user
        .findUnique({ where: { id: input.userId }, select: { phone: true } })
        .catch(() => null))?.phone;
    }
    if (prefs.needsIp) ipCountry = await countryFromHeaders(headers);
  }

  return decideNewCardRoute({
    mainGateway: parseMainGateway(settings?.mainGateway),
    payforEnabled: settings?.payforEnabled !== false,
    currency: input.currency,
    phone,
    ipCountry,
    donationType: "ONE_TIME",
    donorOverride: prefs.donorOverride,
    countryRules: prefs.countryRules,
    forceStripe: input.forceStripe,
  });
}

/** The visitor's country, from the edge header when there is one and otherwise a capped lookup. */
async function countryFromHeaders(headers: Pick<Headers, "get">): Promise<string | null> {
  const edge = headers.get("x-vercel-ip-country");
  if (edge && /^[A-Z]{2}$/.test(edge) && edge !== "XX") return edge;

  const ip = getClientIp({ headers });
  if (!ip) return null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      lookupIpGeo(ip).then((geo) => geo?.countryCode ?? null).catch(() => null),
      new Promise<null>((resolve) => {
        timer = setTimeout(() => resolve(null), IP_LOOKUP_BUDGET_MS);
      }),
    ]);
  } catch {
    return null;
  } finally {
    if (timer) clearTimeout(timer);
  }
}
