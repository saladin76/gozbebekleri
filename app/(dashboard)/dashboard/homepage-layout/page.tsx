import { requireDashboardPagePermission } from "@/lib/dashboard/require-page-permission";
import HomeLayoutEditor from "./_components/HomeLayoutEditor";

export const dynamic = "force-dynamic";

/* Server-side gate for this section. The dashboard shell only redirects in the browser, so
   without this a signed-in donor account could still have the page rendered. The key is the one
   lib/dashboard/permissions.ts PATH_RULES already assigns to this path. */
export default async function Page() {
  await requireDashboardPagePermission("siteContent");
  return <HomeLayoutEditor />;
}
