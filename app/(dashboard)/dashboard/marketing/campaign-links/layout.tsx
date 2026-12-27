import { requireDashboardPathPermission } from "@/lib/dashboard/require-page-permission";

/**
 * Server-side permission gate for this section.
 *
 * The root dashboard layout authenticates and nothing more; the permission
 * check lived only in the browser, after the page had already been rendered
 * and sent. The key comes from PATH_RULES, so this stays in step with what the
 * sidebar and the client redirect enforce.
 */
export default async function SectionLayout({ children }: { children: React.ReactNode }) {
  await requireDashboardPathPermission("/dashboard/marketing/campaign-links");
  return <>{children}</>;
}
