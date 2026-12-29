/**
 * Repair the failure reasons the old reconciler overwrote. See lib/donations/repair-failure-labels.ts.
 *
 * Reads only, unless given --apply:
 *   npx tsx scripts/repair-abandoned-labels.ts
 *   npx tsx scripts/repair-abandoned-labels.ts --apply
 *
 * The same repair is available to admins at POST /api/admin/donations/repair-failure-labels, for
 * when the database can only be reached from the deployment.
 */

import { prisma } from "@/lib/prisma";
import { repairFailureLabels } from "@/lib/donations/repair-failure-labels";

const APPLY = process.argv.includes("--apply");

repairFailureLabels({ apply: APPLY })
  .then((summary) => {
    console.log(JSON.stringify(summary, null, 2));
    if (!APPLY) console.log("\nDry run — nothing written. Re-run with --apply.");
  })
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
