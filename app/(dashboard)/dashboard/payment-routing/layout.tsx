import { requireDashboardPagePermission } from "@/lib/dashboard/require-page-permission";

export const dynamic = "force-dynamic";

/* Server-side gate. Routing decides which rail charges a donor, so it sits behind the same
   permission as the PayFor kill switch rather than behind a reporting one. */
export default async function SectionLayout({ children }: { children: React.ReactNode }) {
  await requireDashboardPagePermission("generalSettings");
  return <>{children}</>;
}
