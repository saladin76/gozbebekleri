/**
 * Populate the BankAccount collection from the list that used to live inside
 * `BankAccountsBlock.tsx`.
 *
 * Idempotent: an account already present is left exactly as it is, so running
 * this after someone has corrected a detail in the dashboard will not undo
 * their edit. Only missing accounts are written.
 *
 *   npm run seed:bank-accounts
 */
import { prisma } from "../lib/prisma";
import { SEED_BANKS } from "../lib/bank-accounts";

async function main() {
  let created = 0;
  let skipped = 0;

  for (const [index, bank] of SEED_BANKS.entries()) {
    const existing = await prisma.bankAccount.findUnique({
      where: { slug: bank.slug },
      select: { id: true },
    });
    if (existing) {
      skipped++;
      continue;
    }

    await prisma.bankAccount.create({
      data: {
        slug: bank.slug,
        name: bank.name,
        branch: bank.branch || null,
        swift: bank.swift || null,
        holder: bank.holder,
        logo: bank.logo || null,
        order: index,
        isActive: true,
        currencies: {
          create: bank.currencies.map((c, i) => ({
            code: c.code,
            accountNo: c.accountNo || null,
            extNo: c.extNo || null,
            iban: c.iban || null,
            order: i,
          })),
        },
      },
    });
    created++;
  }

  console.log(`seed-bank-accounts: created=${created} alreadyPresent=${skipped}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
