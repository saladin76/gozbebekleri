import { requireDashboardPathPermission } from "@/lib/dashboard/require-page-permission";
import type { ReactNode } from "react";

export default async function LinkGeneratorLayout({ children }: { children: ReactNode }) {
  /* Server-side permission gate. The root dashboard layout authenticates and
     nothing more, and the permission check lived only in the browser — after
     this page had already been rendered and sent. The key comes from
     PATH_RULES, so this stays in step with the sidebar and the client
     redirect. */
  await requireDashboardPathPermission("/dashboard/link-generator");

  return <>{children}</>;
}
