import test from "node:test";
import assert from "node:assert/strict";
import {
  MESSAGE_REASON_AR,
  MESSAGE_STATE_AR,
  channelHealth,
  groupMessagesByDonation,
  messageReason,
  messageState,
} from "../lib/dashboard/donor-file-messages";
import { DONOR_NOTE_MAX, cleanDonorNote } from "../lib/dashboard/donor-file-notes";

/**
 * The donor's communication page showed the raw status and the provider's own error text, so
 * reading it needed someone who knows that Twilio's 63016 means "outside the 24-hour window" and
 * that SKIPPED is our own decision rather than a delivery failure. These tests pin the reading.
 */

test("a delivery receipt counts as arrived; being handed to the provider does not", () => {
  for (const status of ["DELIVERED", "READ", "OPENED", "CLICKED", "REPLIED"]) {
    assert.equal(messageState(status), "arrived", status);
  }
  for (const status of ["SENT", "SENT_TO_PROVIDER"]) {
    assert.equal(messageState(status), "sent", status);
  }
});

test("our own decision is not counted as a failure", () => {
  // SKIPPED/CANCELLED/UNSUBSCRIBED are the site refusing to send. Folding them into "failed"
  // would make a donor we deliberately left alone look like a broken number.
  for (const status of ["SKIPPED", "CANCELLED", "UNSUBSCRIBED"]) {
    assert.equal(messageState(status), "skipped", status);
  }
  for (const status of ["FAILED", "BOUNCED"]) {
    assert.equal(messageState(status), "failed", status);
  }
  assert.equal(messageState("RENDERED"), "pending");
  assert.equal(messageState(null), "pending");
});

test("Twilio's codes are read, not just Meta's", () => {
  // minberiaksa sends through Meta directly; this site sends through Twilio, whose numbers differ.
  // Carrying only Meta's codes across would have left every real failure here unclassified.
  assert.equal(messageReason("Twilio error 63016: outside the session window"), "outsideWindow");
  assert.equal(messageReason("21211 is not a valid phone number"), "noWhatsapp");
  assert.equal(messageReason("63018 rate limit exceeded"), "marketingLimit");
  // Meta's own, kept: a template sync can still surface them.
  assert.equal(messageReason("131047 re-engagement message"), "outsideWindow");
  assert.equal(messageReason("131026 undeliverable"), "noWhatsapp");
});

test("our own markers are read as ours, not as the provider's refusal", () => {
  assert.equal(messageReason("COOLDOWN: too soon after the last send"), "cooldown");
  assert.equal(messageReason("EMAIL_MARKETING_OPT_IN_REQUIRED"), "optInRequired");
  assert.equal(messageReason("DO_NOT_CONTACT"), "doNotContact");
  assert.equal(messageReason("recipient has sent STOP"), "optedOut");
});

test("an email bounce is read as a bounce", () => {
  assert.equal(messageReason("550 mailbox unavailable"), "bounced");
  assert.equal(messageReason("hard bounce"), "bounced");
});

test("an unrecognised error is marked unclassified rather than guessed at", () => {
  assert.equal(messageReason("something nobody has seen before"), "other");
  assert.equal(messageReason(""), null);
  assert.equal(messageReason(null), null);
});

test("every cause and state has Arabic the team can act on", () => {
  for (const key of Object.keys(MESSAGE_REASON_AR) as Array<keyof typeof MESSAGE_REASON_AR>) {
    assert.ok(MESSAGE_REASON_AR[key].length > 5, key);
  }
  for (const key of Object.keys(MESSAGE_STATE_AR) as Array<keyof typeof MESSAGE_STATE_AR>) {
    assert.ok(MESSAGE_STATE_AR[key].length > 2, key);
  }
});

test("a channel that sometimes works reads as partial, not as broken", () => {
  const health = channelHealth([
    { status: "DELIVERED" },
    { status: "FAILED", errorMessage: "63016 outside window" },
  ]);
  assert.equal(health.state, "partial");
  assert.equal(health.arrived, 1);
  assert.equal(health.failed, 1);
  assert.equal(health.reason, "outsideWindow");
});

test("a channel with nothing but our own skips is not called broken", () => {
  const health = channelHealth([{ status: "SKIPPED", errorMessage: "COOLDOWN" }, { status: "SKIPPED" }]);
  assert.equal(health.state, "unknown", "we never tried, so we do not know");
  assert.equal(health.failed, 0);
  assert.equal(health.skipped, 2);
});

test("a channel where everything failed reads as blocked, with the first cause", () => {
  const health = channelHealth([
    { status: "FAILED", errorMessage: "21211 is not a valid phone number" },
    { status: "FAILED", errorMessage: "21211 is not a valid phone number" },
  ]);
  assert.equal(health.state, "blocked");
  assert.equal(health.reason, "noWhatsapp");
});

test("the same send recorded in both logs is shown once, from the richer row", () => {
  // The delivery log carries the receipts, so it wins over the older message log.
  const grouped = groupMessagesByDonation(
    [{ id: "d1", channel: "EMAIL", status: "DELIVERED", providerMessageId: "p1", donationId: "don1", createdAt: "2026-12-01T10:00:00Z" }],
    [{ id: "l1", channel: "EMAIL", status: "SENT", providerMessageId: "p1", donationId: "don1", createdAt: "2026-12-01T10:00:00Z" }],
  );
  const rows = grouped.get("don1") ?? [];
  assert.equal(rows.length, 1);
  assert.equal(rows[0].id, "d1");
  assert.equal(rows[0].state, "arrived");
});

test("an older row with no provider id is kept rather than dropped", () => {
  const grouped = groupMessagesByDonation(
    [{ id: "d1", channel: "EMAIL", status: "SENT", providerMessageId: "p1", donationId: "don1" }],
    [{ id: "l1", channel: "SMS", status: "SENT", donationId: "don1" }],
  );
  assert.equal((grouped.get("don1") ?? []).length, 2);
});

test("a row with no donation is not attached to one by guesswork", () => {
  const grouped = groupMessagesByDonation([{ id: "d1", channel: "EMAIL", status: "SENT" }], []);
  assert.equal(grouped.size, 0);
});

test("a note is trimmed, collapsed and capped, and an empty one is refused", () => {
  assert.equal(cleanDonorNote("  اتصلت به  "), "اتصلت به");
  assert.equal(cleanDonorNote("سطر\n\n\n\nسطر"), "سطر\n\nسطر");
  assert.equal(cleanDonorNote("سطر\r\nآخر"), "سطر\nآخر");
  assert.equal(cleanDonorNote("   \n  "), null);
  assert.equal(cleanDonorNote(42), null);
  assert.equal(cleanDonorNote("ا".repeat(DONOR_NOTE_MAX + 500))?.length, DONOR_NOTE_MAX);
});
