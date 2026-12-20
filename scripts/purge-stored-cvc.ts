/**
 * One-off: remove stored CVCs, backfill `last4`, and re-encrypt legacy cards.
 *
 * `CreditCard.cvc` used to hold a bcrypt hash of the donor's CVC. PCI DSS 3.2
 * forbids keeping sensitive authentication data after authorisation — hashing
 * included, since a 3-digit value falls to a trivial brute force — and nothing
 * in the codebase ever read the column. This clears it on existing rows.
 *
 * While each row is open it also:
 *   - fills `last4` so listing a card no longer decrypts a PAN, and
 *   - rewrites AES-256-CBC ciphertext as authenticated AES-256-GCM.
 *
 * Safe to run more than once. Run with CARD_ENCRYPTION_KEY set to the same
 * value production uses, or rows will fail to decrypt and be left untouched.
 *
 *   npx tsx scripts/purge-stored-cvc.ts
 */
import { prisma } from "../lib/prisma";
import { decryptCard, encryptCard, isLegacyCiphertext, lastFour } from "../lib/card-crypto";

async function main() {
  const cards = await prisma.creditCard.findMany({
    select: { id: true, cardNumber: true, last4: true, cvc: true },
  });

  let cvcCleared = 0;
  let last4Filled = 0;
  let reEncrypted = 0;
  let undecryptable = 0;

  for (const card of cards) {
    const data: Record<string, unknown> = {};

    if (card.cvc !== null) {
      data.cvc = null;
      cvcCleared++;
    }

    if (!card.last4 || isLegacyCiphertext(card.cardNumber)) {
      try {
        const plain = decryptCard(card.cardNumber);
        if (!card.last4) {
          data.last4 = lastFour(plain);
          last4Filled++;
        }
        if (isLegacyCiphertext(card.cardNumber)) {
          data.cardNumber = encryptCard(plain);
          reEncrypted++;
        }
      } catch {
        // Wrong key or corrupt row: leave the PAN alone, but still drop the CVC.
        undecryptable++;
      }
    }

    if (Object.keys(data).length > 0) {
      await prisma.creditCard.update({ where: { id: card.id }, data });
    }
  }

  console.log(
    `cards=${cards.length} cvcCleared=${cvcCleared} last4Filled=${last4Filled} ` +
      `reEncrypted=${reEncrypted} undecryptable=${undecryptable}`
  );
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
