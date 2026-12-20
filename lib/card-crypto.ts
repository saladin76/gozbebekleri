import crypto from "crypto";

/**
 * Encryption for saved donor cards.
 *
 * Saved cards exist so a returning donor doesn't retype their number. The
 * donor still enters the CVC on every payment, and the bank still runs 3-D
 * Secure, so nothing here replaces authorisation — it only spares them the
 * PAN.
 *
 * Three rules this module enforces:
 *
 *  1. The CVC is NEVER stored, in any form. PCI DSS 3.2 forbids keeping
 *     sensitive authentication data after authorisation, and a hash is still
 *     keeping it: a 3-digit value falls to a trivial brute force. The old
 *     bcrypt-hashed column was never read by anything — it was pure
 *     liability. `hashCvc`/`verifyCvc` are gone; do not reintroduce them.
 *
 *  2. Ciphertext is authenticated. AES-256-GCM carries a tag, so a tampered
 *     row fails to decrypt instead of silently yielding altered bytes. The
 *     previous AES-256-CBC had no tag at all. Legacy CBC rows are still
 *     readable and are re-encrypted as GCM the next time they are touched.
 *
 *  3. There is no fallback key. The old code fell back to a literal written
 *     in this file, so a deploy missing the env var would encrypt every
 *     donor's card under a key published in the repository. It now throws.
 */

const GCM = "aes-256-gcm";
const LEGACY_CBC = "aes-256-cbc";
const V2 = "v2";

function getKey(): Buffer {
  const raw = process.env.CARD_ENCRYPTION_KEY || process.env.NEXTAUTH_SECRET;
  if (!raw) {
    throw new Error(
      "CARD_ENCRYPTION_KEY (or NEXTAUTH_SECRET) must be set before card data can be read or written"
    );
  }
  return crypto.createHash("sha256").update(raw).digest();
}

/** Encrypt a PAN. Output: `v2:<iv>:<authTag>:<ciphertext>`, all hex. */
export function encryptCard(plain: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv(GCM, getKey(), iv);
  const encrypted = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [V2, iv.toString("hex"), tag.toString("hex"), encrypted.toString("hex")].join(":");
}

/** Decrypt a PAN written by either the current scheme or the legacy CBC one. */
export function decryptCard(stored: string): string {
  const parts = stored.split(":");

  if (parts[0] === V2) {
    const [, ivHex, tagHex, dataHex] = parts;
    const decipher = crypto.createDecipheriv(GCM, getKey(), Buffer.from(ivHex, "hex"));
    decipher.setAuthTag(Buffer.from(tagHex, "hex"));
    return Buffer.concat([
      decipher.update(Buffer.from(dataHex, "hex")),
      decipher.final(),
    ]).toString("utf8");
  }

  // Legacy: `<iv>:<ciphertext>` under AES-256-CBC, unauthenticated.
  const [ivHex, dataHex] = parts;
  const decipher = crypto.createDecipheriv(LEGACY_CBC, getKey(), Buffer.from(ivHex, "hex"));
  return Buffer.concat([
    decipher.update(Buffer.from(dataHex, "hex")),
    decipher.final(),
  ]).toString("utf8");
}

/** True when a stored value still uses the old unauthenticated CBC format. */
export function isLegacyCiphertext(stored: string): boolean {
  return !stored.startsWith(`${V2}:`);
}

/** Detect card brand from the BIN. */
export function detectCardType(cardNumber: string): string {
  const n = cardNumber.replace(/\D/g, "");
  if (/^4/.test(n)) return "visa";
  if (/^5[1-5]/.test(n) || /^2[2-7]/.test(n)) return "mastercard";
  if (/^3[47]/.test(n)) return "amex";
  if (/^9792/.test(n) || /^65/.test(n)) return "troy";
  if (/^6/.test(n)) return "discover";
  return "unknown";
}

/** Last four digits, for display. */
export function lastFour(cardNumber: string): string {
  return cardNumber.replace(/\D/g, "").slice(-4);
}

/** Returns a masked form of a decrypted card number. */
export function maskCardNumber(cardNumber: string): string {
  return "**** **** **** " + lastFour(cardNumber);
}

/** Reject anything that isn't a plausible PAN before it is stored. */
export function isPlausiblePan(cardNumber: string): boolean {
  const n = cardNumber.replace(/\D/g, "");
  if (n.length < 13 || n.length > 19) return false;
  // Luhn
  let sum = 0;
  let dbl = false;
  for (let i = n.length - 1; i >= 0; i--) {
    let d = n.charCodeAt(i) - 48;
    if (dbl) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
    dbl = !dbl;
  }
  return sum % 10 === 0;
}
