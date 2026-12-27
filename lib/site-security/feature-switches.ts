import "server-only";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  defaultSwitches,
  isRecurringCadence,
  normalizeSwitches,
  refusedBy,
  REFUSAL_CODE,
  type FeatureKey,
  type FeatureSwitches,
  type OrderShape,
} from "./feature-switches-policy";
import { switchTexts } from "./feature-switches-texts";

/**
 * Storage and the server-side gate for the per-channel switches.
 *
 * One document, read on every order with a short cache and a one-second timeout. **Every failure
 * path returns every channel OPEN**: a database hiccup must not refuse a donation, and a slow
 * read must not keep a donor waiting. Closing a channel is an administrator's decision, never
 * something this code arrives at on its own.
 */
export const SWITCHES_COLLECTION = "SiteFeatureSwitch";
export const SWITCHES_LOG = "SiteFeatureSwitchLog";

const DOC_ID = "default";
const CACHE_MS = 10_000;
const READ_TIMEOUT_MS = 1000;

const raw = (cmd: Record<string, unknown>) => prisma.$runCommandRaw(cmd as Prisma.InputJsonObject);
const firstRow = (reply: unknown) =>
  (reply as { cursor?: { firstBatch?: Record<string, unknown>[] } } | null)?.cursor?.firstBatch?.[0] ?? null;

let cache: { at: number; value: FeatureSwitches } | null = null;

export function clearFeatureSwitchCache(): void {
  cache = null;
}

export async function readFeatureSwitches(): Promise<FeatureSwitches> {
  if (cache && Date.now() - cache.at < CACHE_MS) return cache.value;
  try {
    const reply = await raw({
      find: SWITCHES_COLLECTION,
      filter: { _id: DOC_ID },
      limit: 1,
      maxTimeMS: READ_TIMEOUT_MS,
    });
    const value = normalizeSwitches(firstRow(reply));
    cache = { at: Date.now(), value };
    return value;
  } catch (error) {
    // Deliberately not cached: a transient failure must not hold "all open" past its cause, and
    // "all open" is the right answer either way.
    console.error("readFeatureSwitches failed; every channel stays open", error);
    return defaultSwitches();
  }
}

export type ChannelRefusal = { key: FeatureKey; code: string; message: string } | null;

/**
 * Whether a closed channel refuses this order, and what to tell the donor.
 *
 * Called from the creation paths after the body is parsed, because the shape of the order — is it
 * a new plan, is the donor signed in, which method — is what the switches act on, and none of
 * that is visible at the edge.
 */
export async function donationChannelRefusal(
  order: { paymentMethod: unknown; donationType?: unknown; recurring?: boolean; signedIn: boolean },
  locale: string | null | undefined,
): Promise<ChannelRefusal> {
  const shape: OrderShape = {
    paymentMethod: String(order.paymentMethod ?? ""),
    recurring: order.recurring ?? isRecurringCadence(order.donationType),
    signedIn: order.signedIn,
  };
  const switches = await readFeatureSwitches();
  const key = refusedBy(switches, shape);
  if (!key) return null;
  return { key, code: REFUSAL_CODE[key], message: switchTexts(locale)[key] };
}

export type SwitchLogRow = {
  at: string;
  key: FeatureKey;
  enabled: boolean;
  reason: string | null;
  by: string;
};

/** Flips one switch. A close must carry a reason; re-opening clears it. */
export async function writeFeatureSwitch(input: {
  key: FeatureKey;
  enabled: boolean;
  reason: string;
  by: string;
}): Promise<{ ok: boolean; error?: string }> {
  const reason = input.enabled ? null : String(input.reason ?? "").trim().slice(0, 300);
  if (!input.enabled && !reason) return { ok: false, error: "REASON_REQUIRED" };
  const at = new Date().toISOString();
  await raw({
    update: SWITCHES_COLLECTION,
    updates: [{
      q: { _id: DOC_ID },
      u: { $set: { [input.key]: { enabled: input.enabled, changedAt: at, changedBy: input.by, reason } } },
      upsert: true,
    }],
  });
  clearFeatureSwitchCache();
  await raw({
    insert: SWITCHES_LOG,
    documents: [{ at, key: input.key, enabled: input.enabled, reason, by: input.by } satisfies SwitchLogRow],
  }).catch((error) => console.error("feature switch log write failed", error));
  return { ok: true };
}

export async function readSwitchLog(limit = 50): Promise<SwitchLogRow[]> {
  try {
    const reply = await raw({
      find: SWITCHES_LOG,
      filter: {},
      sort: { at: -1 },
      limit: Math.min(Math.max(limit, 1), 200),
      maxTimeMS: 3000,
    });
    const rows = (reply as { cursor?: { firstBatch?: unknown[] } } | null)?.cursor?.firstBatch ?? [];
    return rows as SwitchLogRow[];
  } catch {
    return [];
  }
}
