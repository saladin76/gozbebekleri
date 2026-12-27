import "server-only";

import { cache } from "react";
import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "@/app/api/auth/[...nextauth]/options";
import { createDashboardPageDataLoader, createDashboardPagePermissionGuard } from "./page-permission";
import { dashboardPathPermissionKeys, userHasDashboardPermission, type DashboardPermissionKey } from "./permissions";

const getCachedDashboardSession = cache(() => getServerSession(authOptions));

export const requireDashboardPagePermission = createDashboardPagePermissionGuard(
  getCachedDashboardSession,
  redirect,
);

/** Container access only; each embedded tool still checks its own permission. */
export async function requireAnyDashboardPagePermission(keys: [DashboardPermissionKey, ...DashboardPermissionKey[]]) {
  const session = await getCachedDashboardSession();
  return requireDashboardPagePermission(keys.find(key => userHasDashboardPermission(session?.user, key)) || keys[0]);
}

export const loadDashboardPageData = createDashboardPageDataLoader(
  requireDashboardPagePermission,
);

/**
 * The same decision the browser makes, made on the server first.
 *
 * `DashboardLayoutClient` calls `userCanOpenDashboardPath` in a `useEffect`:
 * the page has already been rendered and sent by then, so for a server
 * component the markup — and anything it read to build it — reaches an
 * unauthorised staff account's browser before the redirect runs. The root
 * dashboard layout checks authentication only, and says so in its own comment.
 *
 * This guard is that check moved to where it binds. It takes the section's
 * path and reads the keys out of `PATH_RULES`, rather than naming a key
 * itself, so a section's server guard and the rule the client enforces cannot
 * drift apart: change the rule and both follow.
 *
 * Pass the section's own path (`"/dashboard/brand"`), not a child's: one guard
 * in a section's `layout.tsx` covers every page beneath it.
 */
export async function requireDashboardPathPermission(pathname: string) {
  const keys = dashboardPathPermissionKeys(pathname);
  if (!keys.length) {
    // A dashboard path with no rule is a page nothing protects. Failing here is
    // the point: it is noticed in development, not in production.
    throw new Error(`No PATH_RULE covers ${pathname}; add one to lib/dashboard/permissions.ts`);
  }
  return requireAnyDashboardPagePermission(keys as [DashboardPermissionKey, ...DashboardPermissionKey[]]);
}
