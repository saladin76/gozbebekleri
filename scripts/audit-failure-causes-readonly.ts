/**
 * Why messages fail to reach donors, grouped. Read-only.
 *
 *   npm run audit:failure-causes -- --hours 72
 *
 * Ported from minberiaksa's `audit-post-deploy-root-causes-readonly.mjs`, minus its PayPal fields
 * (no such gateway here) and its Elastic Email reason codes (this site sends through Twilio and
 * nodemailer). The sanitising is kept exactly as it was: no address, recipient, message body,
 * donation id or raw error text leaves this script. A repeated failure is identified by a
 * non-reversible hash so a pattern can be counted without printing what it says.
 *
 * No writes, no provider calls, no sends, no retries.
 */
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { createHash } from "node:crypto";

const cwd = process.cwd();
const require = createRequire(resolve(cwd, "package.json"));
require("@next/env").loadEnvConfig(cwd, false, { info() {}, error() {} });
const { PrismaClient } = require("@prisma/client") as typeof import("@prisma/client");
const db = new PrismaClient({ log: [] });

const HOUR = 3_600_000;
const MAX_ROWS = 12_000;
const PAGE = 400;
const now = Date.now();

function windows(): number[] {
  const index = process.argv.indexOf("--hours");
  if (index === -1) return [24, 72];
  const value = Number(process.argv[index + 1]);
  if (!Number.isInteger(value) || value < 1 || value > 8760) throw new Error("INVALID_HOURS");
  return [value];
}

const result: Record<string, unknown> = {
  checkedAt: new Date(now).toISOString(),
  readOnly: true,
  databaseWrites: 0,
  providerRequests: 0,
  messagesSent: 0,
};

const safe = (value: unknown) =>
  String(value ?? "UNKNOWN").toUpperCase().replace(/[^A-Z0-9_-]/g, "").slice(0, 30) || "UNKNOWN";
const bump = (record: Record<string, number>, key: string) => {
  record[key] = (record[key] || 0) + 1;
};
const top = (data: Record<string, number>, cap = 20) =>
  Object.entries(data).sort((a, b) => b[1] - a[1]).slice(0, cap).map(([key, count]) => ({ key, count }));
const age = (time: Date) => {
  const hrs = Math.max(0, Math.floor((now - new Date(time).getTime()) / HOUR));
  return hrs < 6 ? "0-6h" : hrs < 24 ? "6-24h" : hrs < 48 ? "24-48h" : "48h+";
};

/**
 * Failure families for the providers this site actually uses. Deliberately conservative: anything
 * that does not match a known shape stays `UNKNOWN_ERROR_FAMILY` rather than being guessed into a
 * bucket that reads as an explanation.
 */
const REASON_CODES = [
  "TWILIO_UNAUTHORIZED",
  "TWILIO_RATE_LIMITED",
  "TWILIO_INVALID_NUMBER",
  "TWILIO_TEMPLATE_REJECTED",
  "SMTP_AUTH_FAILED",
  "SMTP_RECIPIENT_REJECTED",
  "EMAIL_SUPPRESSED",
  "EMAIL_MARKETING_OPT_IN_REQUIRED",
  "CONSENT_CHECK_UNAVAILABLE",
  "INVALID_CONTACT",
  "PROVIDER_DISABLED",
  "PROVIDER_NOT_CONFIGURED",
  "SENDER_NOT_CONFIGURED",
  "TEMPLATE_NOT_APPROVED",
  "DELIVERY_OUTCOME_UNCERTAIN",
];

function family(text: unknown): string {
  const value = String(text ?? "").toUpperCase();
  for (const code of REASON_CODES) if (value.includes(code)) return code;
  if (/ACCESS DENIED|INVALID.API.KEY|UNAUTHORIZ|AUTHENTICATE/.test(value)) return "ACCESS_OR_CREDENTIAL";
  if (/\b63016\b|\b63024\b|OUTSIDE.*WINDOW|24.?HOUR/.test(value)) return "WHATSAPP_SESSION_WINDOW";
  if (/\b63018\b|\b131049\b|HEALTHY ECOSYSTEM/.test(value)) return "WHATSAPP_ECOSYSTEM_LIMIT";
  if (/\b21211\b|\b21614\b|NOT A VALID|UNREACHABLE|UNDELIVERABLE/.test(value)) return "INVALID_OR_UNREACHABLE";
  if (/SPAM|BLACKLIST|SUPPRESS|BOUNCE|MAILBOX|550|554/.test(value)) return "BOUNCE_OR_SUPPRESSION";
  if (/TIMEOUT|ECONN|ENOTFOUND|NETWORK|FETCH FAILED|DNS|SOCKET/.test(value)) return "NETWORK_OR_TIMEOUT";
  if (/RATE.LIMIT|THROTT|QUOTA|TOO MANY/.test(value)) return "RATE_OR_QUOTA";
  if (/NOT CONFIGURED|MISSING CONFIG|NO SENDER/.test(value)) return "MISSING_CONFIG_OR_SENDER";
  const status = value.match(/(?:^|[^0-9])(400|401|403|404|408|409|422|429|500|502|503|504)(?:[^0-9]|$)/);
  if (status) return "HTTP_" + status[1];
  return value.trim() ? "UNKNOWN_ERROR_FAMILY" : "NO_ERROR_RECORDED";
}

/** Groups repeats of the same failure without printing any of it. Not reversible. */
function fingerprint(text: unknown): string {
  const scrubbed = String(text ?? "")
    .toLowerCase()
    .replace(/\b[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}\b/gi, "[email]")
    .replace(/https?:\/\/\S+/gi, "[url]")
    .replace(/\+?\d[\d\s()-]{6,}\d/g, "[phone]")
    .replace(/\b[a-z0-9]{24,}\b/gi, "[opaque]")
    .replace(/\b\d{5,}\b/g, "[number]")
    .slice(0, 250);
  return createHash("sha256").update(scrubbed).digest("hex").slice(0, 12);
}

type DeliveryRow = {
  id: string;
  createdAt: Date;
  channel: string;
  status: string;
  purpose: string;
  origin: string;
  provider: string | null;
  errorMessage: string | null;
};

async function step(name: string, fn: () => Promise<unknown>) {
  try {
    result[name] = await fn();
  } catch {
    result[name] = { status: "UNAVAILABLE_OR_QUERY_FAILED" };
    result.incomplete = true;
  }
}

async function main() {
  for (const hours of windows()) {
    const since = new Date(now - hours * HOUR);
    await step(`deliveryFailures${hours}h`, async () => {
      const byGroup: Record<string, number> = {};
      const byReason: Record<string, number> = {};
      const byTime: Record<string, number> = {};
      const byProvider: Record<string, number> = {};
      const fingerprints: Record<string, number> = {};
      let unclassified = 0;
      let scanned = 0;
      let cursor: string | undefined;
      let truncated = false;

      while (scanned < MAX_ROWS) {
        const batch = (await db.communicationDelivery.findMany({
          where: { createdAt: { gte: since }, status: { in: ["FAILED", "BOUNCED"] } },
          orderBy: { id: "asc" },
          take: Math.min(PAGE, MAX_ROWS - scanned),
          ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
          select: {
            id: true,
            createdAt: true,
            channel: true,
            status: true,
            purpose: true,
            origin: true,
            provider: true,
            errorMessage: true,
          },
        })) as DeliveryRow[];
        if (!batch.length) break;
        for (const row of batch) {
          const channel = safe(row.channel);
          const type = family(row.errorMessage);
          if (type === "UNKNOWN_ERROR_FAMILY") unclassified += 1;
          bump(byGroup, [channel, safe(row.purpose), safe(row.origin)].join("/"));
          bump(byReason, channel + "/" + type);
          bump(byProvider, channel + "/" + safe(row.provider));
          bump(byTime, channel + "/" + age(row.createdAt));
          bump(fingerprints, channel + "/" + fingerprint(row.errorMessage));
        }
        scanned += batch.length;
        cursor = batch.at(-1)?.id;
        if (batch.length < PAGE) break;
        if (scanned >= MAX_ROWS) truncated = true;
      }

      return {
        scanned,
        truncated,
        unclassifiedFailures: unclassified,
        byChannelPurposeOrigin: top(byGroup, 25),
        byReasonFamily: top(byReason, 22),
        byProvider: top(byProvider, 12),
        byAgeBucket: top(byTime, 10),
        repeatedSignatures: top(fingerprints, 12).filter((entry) => entry.count >= 3),
        note: "A signature is a grouping aid, NOT an error message. A repeated hash points to a shared failure, never to its cause.",
      };
    });

    await step(`paidWithoutPaidAt${hours}h`, async () => {
      // A row the site calls PAID but never stamped. Either a webhook landed half-way or something
      // set the status without the money being confirmed. Both are worth seeing separately.
      const byGateway: Record<string, number> = {};
      const byEvidence: Record<string, number> = {};
      const byBilling: Record<string, number> = {};
      let total = 0;
      const rows = await db.donation.findMany({
        where: { createdAt: { gte: since }, status: "PAID", paidAt: null },
        take: MAX_ROWS,
        select: {
          provider: true,
          paymentMethod: true,
          billingReason: true,
          providerOrderId: true,
          providerAuthCode: true,
          providerProcReturnCode: true,
          providerTxnResult: true,
        },
      });
      for (const row of rows) {
        if (row.paymentMethod === "BANK_TRANSFER") continue;
        total += 1;
        const provider = safe(row.provider);
        bump(byGateway, provider + "/" + safe(row.paymentMethod));
        bump(
          byEvidence,
          provider +
            "/order=" + Number(Boolean(row.providerOrderId)) +
            "/auth=" + Number(Boolean(row.providerAuthCode)) +
            "/returnCode=" + Number(Boolean(row.providerProcReturnCode)) +
            "/txnSuccess=" + Number(/SUCCESS|APPROVED|SUCCEEDED|CAPTURED/i.test(String(row.providerTxnResult ?? ""))),
        );
        bump(
          byBilling,
          provider + "/" + (row.billingReason === "subscription_cycle" ? "RECURRING" : "ONE_TIME_OR_LEGACY"),
        );
      }
      return {
        statusPaidWithoutPaidAt: total,
        byGateway: top(byGateway, 12),
        byEvidenceMarkers: top(byEvidence, 20),
        byBillingReason: top(byBilling, 10),
        note: "A recorded reference is not bank settlement. No provider request was made to check.",
      };
    });
  }

  result.notes = [
    "No address, phone, name, message body, donation id or raw error text is output.",
    "Failure families are conservative: an unrecognised message stays UNKNOWN rather than being guessed.",
    "Read-only, capped at 12,000 rows per query and window.",
  ];
  console.log(JSON.stringify(result, null, 2));
  if (result.incomplete) process.exitCode = 2;
}

main()
  .catch(() => {
    console.error(JSON.stringify({ status: "FAILURE_CAUSE_AUDIT_FAILED", readOnly: true, databaseWrites: 0 }));
    process.exitCode = 1;
  })
  .finally(() => void db.$disconnect().catch(() => {}));
