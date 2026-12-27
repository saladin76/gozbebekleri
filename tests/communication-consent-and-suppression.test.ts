import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { mergeSuppression } from "../lib/communication/email-suppression-merge";
import {
  WHATSAPP_STOP_CONSENT_SOURCE,
  nextConsentSource,
  smsUnsubscribePatch,
} from "../lib/communication/consent-source";
import { STUCK_RENDERED_ERROR_MESSAGE, STUCK_RENDERED_THRESHOLD_MS } from "../lib/communication/stuck-delivery-recovery";

/**
 * Two defects this fixes, both found by reading minberiaksa's modules against this codebase:
 *
 *  1. `recordEmailSuppression` rewrote an existing row with whatever arrived last, so an
 *     unsubscribe landing after a spam complaint reopened transactional mail to an address that
 *     had rejected us.
 *  2. `setProfileConsent` wrote "dashboard" over `consentSource`, and that field is the ONLY
 *     record of a WhatsApp STOP — so an admin toggling an unrelated preference re-subscribed a
 *     donor who had opted out.
 */

test("a spam complaint is not loosened by an unsubscribe that arrives afterwards", () => {
  const merged = mergeSuppression(
    { reason: "COMPLAINT", scope: "ALL" },
    { reason: "UNSUBSCRIBE", scope: "MARKETING" },
  );
  assert.deepEqual(merged, { reason: "COMPLAINT", scope: "ALL" });
});

test("a hard bounce is not loosened by an unsubscribe either", () => {
  const merged = mergeSuppression(
    { reason: "HARD_BOUNCE", scope: "ALL" },
    { reason: "UNSUBSCRIBE", scope: "MARKETING" },
  );
  assert.deepEqual(merged, { reason: "HARD_BOUNCE", scope: "ALL" });
});

test("a stronger event does replace a weaker one", () => {
  assert.deepEqual(
    mergeSuppression({ reason: "UNSUBSCRIBE", scope: "MARKETING" }, { reason: "COMPLAINT", scope: "ALL" }),
    { reason: "COMPLAINT", scope: "ALL" },
  );
});

test("the wider scope wins even when the reason does not change", () => {
  assert.equal(
    mergeSuppression({ reason: "UNSUBSCRIBE", scope: "ALL" }, { reason: "UNSUBSCRIBE", scope: "MARKETING" }).scope,
    "ALL",
  );
});

test("an unrecognised stored reason is treated as the weakest rather than trusted", () => {
  assert.deepEqual(
    mergeSuppression({ reason: "WHATEVER", scope: "MARKETING" }, { reason: "HARD_BOUNCE", scope: "ALL" }),
    { reason: "HARD_BOUNCE", scope: "ALL" },
  );
});

test("the first event for an address is stored as it arrived", () => {
  assert.deepEqual(mergeSuppression(null, { reason: "UNSUBSCRIBE", scope: "MARKETING" }), {
    reason: "UNSUBSCRIBE",
    scope: "MARKETING",
  });
});

test("a WhatsApp STOP survives an unrelated dashboard edit", () => {
  // An admin turning e-mail off for this donor sends no whatsappOptIn at all.
  assert.equal(nextConsentSource(WHATSAPP_STOP_CONSENT_SOURCE, {}), WHATSAPP_STOP_CONSENT_SOURCE);
  assert.equal(
    nextConsentSource(WHATSAPP_STOP_CONSENT_SOURCE, { consentSource: "dashboard" }),
    WHATSAPP_STOP_CONSENT_SOURCE,
  );
});

test("a WhatsApp STOP survives a manual revocation, which does not re-open anything", () => {
  assert.equal(
    nextConsentSource(WHATSAPP_STOP_CONSENT_SOURCE, {
      whatsappOptIn: false,
      consentSource: "dashboard-manual-whatsapp-revocation",
    }),
    WHATSAPP_STOP_CONSENT_SOURCE,
  );
});

test("only an explicit re-opt-in clears a WhatsApp STOP", () => {
  assert.equal(
    nextConsentSource(WHATSAPP_STOP_CONSENT_SOURCE, {
      whatsappOptIn: true,
      consentSource: "dashboard-whatsapp-opt-in:form:signed",
    }),
    "dashboard-whatsapp-opt-in:form:signed",
  );
});

test("an ordinary profile keeps the source the caller supplied", () => {
  assert.equal(nextConsentSource("dashboard", { consentSource: "manual-dashboard" }), "manual-dashboard");
  assert.equal(nextConsentSource(null, {}), "dashboard");
});

test("an SMS unsubscribe does not overwrite a WhatsApp STOP", () => {
  assert.equal(smsUnsubscribePatch(WHATSAPP_STOP_CONSENT_SOURCE).consentSource, WHATSAPP_STOP_CONSENT_SOURCE);
  assert.deepEqual(smsUnsubscribePatch("dashboard", "twilio"), {
    smsOptIn: false,
    consentSource: "twilio:unsubscribed",
  });
});

test("a recovered stuck delivery is marked uncertain, so nothing retries it automatically", () => {
  // `retry-recipient-guard` matches this prefix and refuses to send: after a crash nobody can tell
  // whether the provider had already accepted the message.
  const guard = readFileSync(new URL("../lib/communication/retry-recipient-guard.ts", import.meta.url), "utf8");
  const pattern = /\/\^\((DELIVERY_OUTCOME_UNCERTAIN[^/]*?)\)/.exec(guard);
  assert.ok(pattern, "the guard still matches on an error-message prefix");
  assert.ok(STUCK_RENDERED_ERROR_MESSAGE.startsWith("DELIVERY_OUTCOME_UNCERTAIN:"));
  assert.ok(new RegExp(`^(DELIVERY_OUTCOME_UNCERTAIN)(?:\\b|:)`).test(STUCK_RENDERED_ERROR_MESSAGE));
});

test("the stuck threshold stays well past any realistic send", () => {
  assert.ok(STUCK_RENDERED_THRESHOLD_MS >= 15 * 60 * 1000, "shorter than this would clobber live sends");
});

test("the stuck sweep runs on the five-minute dispatch cron", () => {
  const route = readFileSync(new URL("../app/api/cron/resume-dispatches/route.ts", import.meta.url), "utf8");
  assert.match(route, /recoverStuckRenderedDeliveries/);
  const vercel = JSON.parse(readFileSync(new URL("../vercel.json", import.meta.url), "utf8")) as {
    crons: Array<{ path: string; schedule: string }>;
  };
  assert.ok(
    vercel.crons.some((cron) => cron.path === "/api/cron/resume-dispatches"),
    "the route the sweep rides on is still scheduled",
  );
});
