import "server-only";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { drainCursor } from "@/lib/mongo-cursor";
import type { CountryGatewayRule, DonorGatewayOverride } from "./payment-routing";

/**
 * Administrator payment routing: donors pinned to a gateway, and country rules.
 *
 * Ported from minberiaksa. Kept in plain MongoDB collections rather than Prisma models on purpose:
 * routing is operational configuration an administrator edits, not donation data, and adding three
 * models to the schema for it would put a migration on the payment path for no gain. Every change
 * is written to a log collection, so "who sent this donor to Stripe, and when" is answerable.
 *
 * The table is cached for a minute. A miss means "no routing configured", which the decision engine
 * reads as "use the baseline" — so a database hiccup can never move a donation off the rail it
 * would have used anyway.
 */
export const OVERRIDES = "DonorGatewayOverride";
export const OVERRIDE_LOG = "DonorGatewayOverrideLog";
export const COUNTRY_RULES = "GatewayCountryRule";

export type OverrideChoice = DonorGatewayOverride | "AUTO";
export type MatchBy = CountryGatewayRule["matchBy"];

export type OverrideRow = {
  userId: string;
  gateway: DonorGatewayOverride;
  reason: string;
  setBy: string;
  setAt: string;
  phoneKey: string | null;
};
export type CountryRuleRow = CountryGatewayRule & { reason: string; setBy: string; setAt: string };
export type OverrideLogRow = {
  at: string;
  scope: "DONOR" | "COUNTRY";
  userId?: string;
  country?: string;
  from: OverrideChoice;
  to: OverrideChoice;
  matchBy?: MatchBy;
  reason: string;
  by: string;
};

const raw = (cmd: Record<string, unknown>) => prisma.$runCommandRaw(cmd as Prisma.InputJsonObject);
const allRows = async (cmd: Record<string, unknown>, collection: string) => drainCursor(raw, await raw(cmd), collection);

const isObjectId = (v: unknown): v is string => typeof v === "string" && /^[a-f\d]{24}$/i.test(v);
const isGateway = (v: unknown): v is DonorGatewayOverride => v === "PAYFOR" || v === "STRIPE";
const isMatchBy = (v: unknown): v is MatchBy => v === "ANY" || v === "IP" || v === "PHONE";
export const isCountryCode = (v: unknown): v is string => typeof v === "string" && /^[A-Z]{2}$/.test(v);

/**
 * Digits with the country code ("+90 555…", "0090555…", Arabic digits → "90555…").
 *
 * A pin follows the donor's phone number as well as their account id: the same person giving again
 * as a guest, or from a second account, is still the donor the administrator pinned.
 */
export function phoneKey(value: unknown): string | null {
  if (typeof value !== "string" || value.length > 80) return null;
  const digits = value
    .replace(/[٠-٩]/g, (c) => String(c.charCodeAt(0) - 1632))
    .replace(/[۰-۹]/g, (c) => String(c.charCodeAt(0) - 1776))
    .replace(/\D/g, "")
    .replace(/^00/, "");
  return digits.length >= 8 && digits.length <= 15 ? digits : null;
}

const TABLE_TTL_MS = 60_000;
const MAX_RULES = 200;

type Table = {
  expires: number;
  byUser: Map<string, DonorGatewayOverride>;
  byPhone: Map<string, DonorGatewayOverride>;
  countryRules: CountryGatewayRule[];
};
let table: Table | null = null;

export function clearDonorOverrideCache(): void {
  table = null;
}

async function loadTable(): Promise<Table> {
  if (table && table.expires > Date.now()) return table;
  const byUser = new Map<string, DonorGatewayOverride>();
  const byPhone = new Map<string, DonorGatewayOverride>();
  const countryRules: CountryGatewayRule[] = [];
  const [overrides, rules] = await Promise.all([
    allRows({ find: OVERRIDES, filter: {}, limit: 5000, maxTimeMS: 1500 }, OVERRIDES),
    allRows({ find: COUNTRY_RULES, filter: {}, limit: MAX_RULES, maxTimeMS: 1500 }, COUNTRY_RULES),
  ]);
  for (const row of overrides) {
    if (!isGateway(row.gateway)) continue;
    if (isObjectId(row.userId)) byUser.set(row.userId, row.gateway);
    if (typeof row.phoneKey === "string" && row.phoneKey) byPhone.set(row.phoneKey, row.gateway);
  }
  for (const row of rules) {
    if (!isCountryCode(row.country) || !isGateway(row.gateway) || !isMatchBy(row.matchBy)) continue;
    countryRules.push({ country: row.country, gateway: row.gateway, matchBy: row.matchBy });
  }
  table = { expires: Date.now() + TABLE_TTL_MS, byUser, byPhone, countryRules };
  return table;
}

export type RoutingPreferences = {
  donorOverride: DonorGatewayOverride | null;
  countryRules: CountryGatewayRule[];
  /** True when at least one rule can match on where the donor is, so the IP lookup is worth doing. */
  needsIp: boolean;
};

/**
 * What routing is configured for this donor. Never throws: a failure reads as "nothing
 * configured", and the caller then routes exactly as the site would without this module.
 */
export async function routingPreferences(input: {
  userId?: string | null;
  phone?: unknown;
}): Promise<RoutingPreferences> {
  const empty: RoutingPreferences = { donorOverride: null, countryRules: [], needsIp: false };
  try {
    const loaded = await loadTable();
    if (!loaded.byUser.size && !loaded.byPhone.size && !loaded.countryRules.length) return empty;
    const key = phoneKey(input.phone);
    const donorOverride =
      (isObjectId(input.userId) ? loaded.byUser.get(input.userId) : undefined) ??
      (key ? loaded.byPhone.get(key) : undefined) ??
      null;
    return {
      donorOverride,
      countryRules: loaded.countryRules,
      needsIp: loaded.countryRules.some((rule) => rule.matchBy !== "PHONE"),
    };
  } catch (error) {
    console.error("routingPreferences failed; routing falls back to the baseline", error);
    return empty;
  }
}

/* ── Administration ──────────────────────────────────────────────────────── */

export async function listOverrides(): Promise<OverrideRow[]> {
  const rows = await allRows({ find: OVERRIDES, filter: {}, limit: 5000, maxTimeMS: 3000 }, OVERRIDES);
  return rows.flatMap((row) =>
    isObjectId(row.userId) && isGateway(row.gateway)
      ? [{
          userId: row.userId,
          gateway: row.gateway,
          reason: String(row.reason ?? "").slice(0, 300),
          setBy: String(row.setBy ?? "").slice(0, 120),
          setAt: String(row.setAt ?? ""),
          phoneKey: typeof row.phoneKey === "string" ? row.phoneKey : null,
        }]
      : [],
  );
}

export async function listCountryRules(): Promise<CountryRuleRow[]> {
  const rows = await allRows({ find: COUNTRY_RULES, filter: {}, limit: MAX_RULES, maxTimeMS: 3000 }, COUNTRY_RULES);
  return rows.flatMap((row) =>
    isCountryCode(row.country) && isGateway(row.gateway) && isMatchBy(row.matchBy)
      ? [{
          country: row.country,
          gateway: row.gateway,
          matchBy: row.matchBy,
          reason: String(row.reason ?? "").slice(0, 300),
          setBy: String(row.setBy ?? "").slice(0, 120),
          setAt: String(row.setAt ?? ""),
        }]
      : [],
  );
}

async function log(entry: OverrideLogRow): Promise<void> {
  await raw({ insert: OVERRIDE_LOG, documents: [entry] }).catch((error) =>
    console.error("routing log write failed", error),
  );
}

/** Pins a donor to a gateway, or clears the pin with `AUTO`. */
export async function setDonorOverride(input: {
  userId: string;
  choice: OverrideChoice;
  reason: string;
  by: string;
}): Promise<{ ok: boolean; error?: string }> {
  if (!isObjectId(input.userId)) return { ok: false, error: "INVALID_USER" };
  if (input.choice !== "AUTO" && !isGateway(input.choice)) return { ok: false, error: "INVALID_GATEWAY" };
  const reason = String(input.reason ?? "").trim().slice(0, 300);
  if (!reason) return { ok: false, error: "REASON_REQUIRED" };

  const existing = (await allRows({ find: OVERRIDES, filter: { userId: input.userId }, limit: 1 }, OVERRIDES))[0];
  const from: OverrideChoice = isGateway(existing?.gateway) ? existing.gateway : "AUTO";
  const user = await prisma.user.findUnique({ where: { id: input.userId }, select: { phone: true } }).catch(() => null);

  if (input.choice === "AUTO") {
    await raw({ delete: OVERRIDES, deletes: [{ q: { userId: input.userId }, limit: 1 }] });
  } else {
    await raw({
      update: OVERRIDES,
      updates: [{
        q: { userId: input.userId },
        u: {
          $set: {
            userId: input.userId,
            gateway: input.choice,
            reason,
            setBy: input.by,
            setAt: new Date().toISOString(),
            phoneKey: phoneKey(user?.phone),
          },
        },
        upsert: true,
      }],
    });
  }
  clearDonorOverrideCache();
  await log({ at: new Date().toISOString(), scope: "DONOR", userId: input.userId, from, to: input.choice, reason, by: input.by });
  return { ok: true };
}

/** Adds or replaces a country rule, or removes it with `AUTO`. */
export async function setCountryRule(input: {
  country: string;
  choice: OverrideChoice;
  matchBy: MatchBy;
  reason: string;
  by: string;
}): Promise<{ ok: boolean; error?: string }> {
  const country = String(input.country ?? "").trim().toUpperCase();
  if (!isCountryCode(country)) return { ok: false, error: "INVALID_COUNTRY" };
  if (input.choice !== "AUTO" && !isGateway(input.choice)) return { ok: false, error: "INVALID_GATEWAY" };
  if (!isMatchBy(input.matchBy)) return { ok: false, error: "INVALID_MATCH" };
  const reason = String(input.reason ?? "").trim().slice(0, 300);
  if (!reason) return { ok: false, error: "REASON_REQUIRED" };

  const existing = (await allRows({ find: COUNTRY_RULES, filter: { country }, limit: 1 }, COUNTRY_RULES))[0];
  const from: OverrideChoice = isGateway(existing?.gateway) ? existing.gateway : "AUTO";

  if (input.choice === "AUTO") {
    await raw({ delete: COUNTRY_RULES, deletes: [{ q: { country }, limit: 1 }] });
  } else {
    const count = (await allRows({ find: COUNTRY_RULES, filter: {}, limit: MAX_RULES + 1 }, COUNTRY_RULES)).length;
    if (!existing && count >= MAX_RULES) return { ok: false, error: "TOO_MANY_RULES" };
    await raw({
      update: COUNTRY_RULES,
      updates: [{
        q: { country },
        u: {
          $set: {
            country,
            gateway: input.choice,
            matchBy: input.matchBy,
            reason,
            setBy: input.by,
            setAt: new Date().toISOString(),
          },
        },
        upsert: true,
      }],
    });
  }
  clearDonorOverrideCache();
  await log({
    at: new Date().toISOString(),
    scope: "COUNTRY",
    country,
    from,
    to: input.choice,
    matchBy: input.matchBy,
    reason,
    by: input.by,
  });
  return { ok: true };
}

export async function listRoutingLog(limit = 100): Promise<OverrideLogRow[]> {
  const rows = await allRows(
    { find: OVERRIDE_LOG, filter: {}, sort: { at: -1 }, limit: Math.min(Math.max(limit, 1), 500), maxTimeMS: 3000 },
    OVERRIDE_LOG,
  );
  return rows as unknown as OverrideLogRow[];
}
