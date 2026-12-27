import { parsePhoneNumberFromString, type MetadataJson } from "libphonenumber-js/core";
import * as phoneMetadata from "libphonenumber-js/metadata.min.json";
import { resolveGateway, type DonationCadence, type MainGateway, type ResolvedGateway } from "@/lib/payment-gateway";

// TSX CLI JSON loaders and Next bundles expose different module shapes — the same note as
// `campaign-contact-validation.ts`. The plain `libphonenumber-js` entry throws under tsx, and
// its caller swallows the throw, so every number would silently read as "no country".
const metadata = ((phoneMetadata as unknown as { default?: unknown }).default ?? phoneMetadata) as MetadataJson;

/**
 * Payment routing: which gateway takes a new-card, one-time donation.
 *
 * Ported from minberiaksa and cut down to this site's two rails. Theirs also carries a Saudi
 * Arabia trial and an Albaraka rail, neither of which exists here; both are left out rather than
 * carried across as dead branches.
 *
 * The order of precedence, highest first:
 *
 *   1. a donor an administrator has pinned to a gateway;
 *   2. a country rule ("donors from Germany go to Stripe"), matched by the donor's own phone
 *      number or by where they are;
 *   3. the baseline — what `resolveGateway` already decided, which is what this site does today.
 *
 * With no pinned donor and no country rules the answer is always the baseline, so configuring
 * nothing leaves every donation routed exactly as before. `changedGateway` says whether the
 * decision moved off that baseline, which is what the routing report counts.
 *
 * Pure: no Prisma, no Next, no network. The server resolver reads the settings and hands them in.
 */

/** A gateway an administrator may pin. Both of this site's rails can take a one-time card. */
export type DonorGatewayOverride = ResolvedGateway;

/** "Donors from this country use this gateway", matched by phone, by IP, or by either. */
export type CountryGatewayRule = {
  country: string;
  gateway: DonorGatewayOverride;
  matchBy: "ANY" | "IP" | "PHONE";
};

export type RoutingReason = "DONOR_OVERRIDE" | "COUNTRY_RULE" | "DEFAULT";

/**
 * What the decision was, and what it was made from. Frozen onto the donation at creation so the
 * checkout preview and the order writer can be shown to have agreed, and so a later question
 * ("why did this one go to Stripe?") is answered from the row rather than from a re-run.
 */
export type RoutingSnapshot = {
  version: 1;
  gateway: ResolvedGateway;
  reason: RoutingReason;
  ruleCountry?: string;
  ipCountry: string | null;
  phoneCountry: string | null;
  /** True when the decision moved off the baseline this site would otherwise have used. */
  changedGateway: boolean;
  currency: string;
  at: string;
};

/**
 * The country a phone number belongs to, or null.
 *
 * Arabic-Indic and Persian digits are folded first: a donor typing their number on an Arabic
 * keyboard would otherwise never match any rule.
 */
export function routingPhoneCountry(value: unknown): string | null {
  if (typeof value !== "string" || value.length > 80) return null;
  const digits = value
    .replace(/[٠-٩۰-۹]/g, (c) => String(c.charCodeAt(0) - (c >= "۰" ? 1776 : 1632)))
    .replace(/[\s().-]/g, "")
    .replace(/^00/, "+");
  if (!/^\+\d{7,15}$/.test(digits)) return null;
  try {
    const parsed = parsePhoneNumberFromString(digits, metadata);
    return parsed?.isValid() ? parsed.country ?? null : null;
  } catch {
    return null;
  }
}

export type RouteDecisionInput = {
  mainGateway: MainGateway;
  payforEnabled: boolean;
  currency: string;
  phone?: unknown;
  ipCountry?: string | null;
  donationType?: DonationCadence;
  donorOverride?: DonorGatewayOverride | null;
  countryRules?: readonly CountryGatewayRule[] | null;
  /** Set when PayFor has already failed for this attempt; Stripe then wins over everything. */
  forceStripe?: boolean;
  now?: Date;
};

export function decideNewCardRoute(input: RouteDecisionInput): RoutingSnapshot {
  const currency = String(input.currency || "").toUpperCase();
  const type = input.donationType ?? "ONE_TIME";
  const baseline = resolveGateway({
    mainGateway: input.mainGateway,
    payforEnabled: input.payforEnabled,
    donationType: type,
    forceStripe: input.forceStripe,
  });
  const ipCountry = /^[A-Z]{2}$/.test(input.ipCountry ?? "") ? input.ipCountry! : null;
  const phoneCountry = routingPhoneCountry(input.phone);

  const at = (input.now ?? new Date()).toISOString();
  const base = { version: 1 as const, ipCountry, phoneCountry, currency, at };

  // Administrator routing applies to one-time card donations only, and never to an attempt that
  // has already fallen back to Stripe: moving a donor back to PayFor mid-attempt would charge
  // them on a rail they have already left.
  if (type !== "ONE_TIME" || input.forceStripe) {
    return { ...base, gateway: baseline, reason: "DEFAULT", changedGateway: false };
  }

  /** Never route to a rail that cannot take the payment. */
  const usable = (gateway: DonorGatewayOverride): DonorGatewayOverride | null =>
    gateway === "PAYFOR" ? (input.payforEnabled ? "PAYFOR" : null) : "STRIPE";

  const override = input.donorOverride ? usable(input.donorOverride) : null;
  if (override) {
    return { ...base, gateway: override, reason: "DONOR_OVERRIDE", changedGateway: override !== baseline };
  }

  let rule: (CountryGatewayRule & { byPhone: boolean }) | null = null;
  for (const candidate of input.countryRules ?? []) {
    const byPhone = candidate.matchBy !== "IP" && phoneCountry === candidate.country;
    const byIp = candidate.matchBy !== "PHONE" && ipCountry === candidate.country;
    const gateway = usable(candidate.gateway);
    if (!gateway || !(byPhone || byIp)) continue;
    // The donor's own phone number wins over where they happen to be: a Turkish donor travelling
    // is still a Turkish donor, and a VPN is not a country.
    if (!rule || (byPhone && !rule.byPhone)) rule = { ...candidate, gateway, byPhone };
  }
  if (rule) {
    return {
      ...base,
      gateway: rule.gateway,
      reason: "COUNTRY_RULE",
      ruleCountry: rule.country,
      changedGateway: rule.gateway !== baseline,
    };
  }

  return { ...base, gateway: baseline, reason: "DEFAULT", changedGateway: false };
}

/** The decision frozen on a donation's `providerRaw`, or null when the row predates routing. */
export function frozenPaymentRoute(raw: unknown): RoutingSnapshot | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const route = (raw as { paymentRouting?: Partial<RoutingSnapshot> }).paymentRouting;
  if (!route || route.version !== 1) return null;
  return route.gateway === "PAYFOR" || route.gateway === "STRIPE" ? (route as RoutingSnapshot) : null;
}
