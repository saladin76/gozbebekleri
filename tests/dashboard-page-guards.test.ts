import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { dashboardPathPermissionKeys, pathToDashboardPermission, userCanOpenDashboardPath, DASHBOARD_PERMISSION_KEYS } from "../lib/dashboard/permissions";
import { resolveDashboardFallbackHref } from "../lib/dashboard/page-access";

/**
 * Every dashboard page is gated on the server.
 *
 * The root dashboard layout checks that someone is signed in and nothing more —
 * its own comment says so, and says the permission check belongs to each
 * section. But the only thing enforcing permissions was a `useEffect` in
 * `DashboardLayoutClient`: for a server component the page is rendered and sent
 * before that effect runs, so a staff account with, say, only the slides
 * permission received the markup of `/dashboard/system-overview` — the
 * association's total revenue among it — and was redirected afterwards.
 *
 * This test is the ratchet. The allow-list below may shrink; anything added to
 * it is a page that renders before anyone checks whether its reader is allowed
 * to see it.
 */

const ROOT = new URL("../app/(dashboard)/dashboard/", import.meta.url).pathname;

/** Checked in a page's own file or in any layout above it, up to the section root. */
const GUARD =
  /requireDashboardPagePermission|requireAnyDashboardPagePermission|requireDashboardPathPermission|userCanOpenDashboardPath|requireAdminOrDashboardPermission|userHasDashboardPermission|resolveDashboardPageAccess|role !== "ADMIN"/;

/**
 * The dashboard landing page, and only it.
 *
 * Everyone who may enter the dashboard at all lands here, so a server guard
 * keyed on `revenue` — what PATH_RULES gives `/dashboard` as its catch-all —
 * would bounce a staff member who holds any other permission, on the way in.
 * It is a client component and renders no data of its own.
 */
const UNGUARDED_BY_DESIGN = ["/dashboard"];

function pagesUnder(dir: string, prefix = "/dashboard"): { path: string; dir: string }[] {
  const out: { path: string; dir: string }[] = [];
  if (existsSync(join(dir, "page.tsx"))) out.push({ path: prefix, dir });
  for (const entry of readdirSync(dir)) {
    const child = join(dir, entry);
    if (!statSync(child).isDirectory() || entry.startsWith("_")) continue;
    const segment = entry.startsWith("(") && entry.endsWith(")") ? "" : `/${entry}`;
    out.push(...pagesUnder(child, prefix + segment));
  }
  return out;
}

const PAGES = pagesUnder(ROOT);

function guardedFrom(dir: string): string | null {
  let current = dir;
  for (;;) {
    for (const file of ["layout.tsx", "page.tsx"]) {
      const candidate = join(current, file);
      if (existsSync(candidate) && GUARD.test(readFileSync(candidate, "utf8"))) return candidate;
    }
    if (current.replace(/\/$/, "") === ROOT.replace(/\/$/, "")) return null;
    const parent = join(current, "..");
    if (parent === current) return null;
    current = parent;
  }
}

test("the dashboard has pages to check", () => {
  assert.ok(PAGES.length > 100, `found only ${PAGES.length}`);
});

test("every dashboard page is gated on the server", () => {
  const open = PAGES.filter(({ dir }) => !guardedFrom(dir)).map(({ path }) => path);
  assert.deepEqual(open.sort(), [...UNGUARDED_BY_DESIGN].sort());
});

test("nothing on the allow-list renders data of its own", () => {
  // The exception is tolerable only while the page is a shell. A server
  // component that reads the database would put its answer in the markup.
  for (const path of UNGUARDED_BY_DESIGN) {
    const page = PAGES.find((entry) => entry.path === path);
    assert.ok(page, path);
    const source = readFileSync(join(page.dir, "page.tsx"), "utf8");
    assert.ok(/^\s*["']use client["']/.test(source), `${path} must stay a client component`);
    assert.doesNotMatch(source, /\bprisma\.\w+\.(find|count|aggregate|groupBy)/, path);
  }
});

test("every page is covered by a PATH_RULE", () => {
  // A dashboard path no rule matches is a page the sidebar cannot gate and the
  // server guard would refuse to run for.
  for (const { path } of PAGES) {
    assert.ok(pathToDashboardPermission(path), `no PATH_RULE covers ${path}`);
  }
});

test("a section guard is never stricter than what the browser enforces", () => {
  // A guard placed on a parent whose children carry different keys would lock
  // out a staff member the client would have let through — /dashboard/marketing
  // is exactly that shape, which is why its guards sit on the sub-sections.
  for (const { dir } of PAGES) {
    const layout = join(dir, "layout.tsx");
    if (!existsSync(layout)) continue;
    const declared = readFileSync(layout, "utf8").match(/requireDashboardPathPermission\("([^"]+)"\)/);
    if (!declared) continue;
    const sectionKeys = dashboardPathPermissionKeys(declared[1]);
    for (const { path } of PAGES.filter((entry) => entry.path === declared[1] || entry.path.startsWith(declared[1] + "/"))) {
      const pageKeys = dashboardPathPermissionKeys(path);
      assert.deepEqual(pageKeys, sectionKeys, `${declared[1]} guards ${path}, which needs ${pageKeys.join("/")}`);
    }
  }
});

test("the server guard and the browser's check read the same list", () => {
  // They used to be two copies of the same rules; the shared-surface paths are
  // where copies drift.
  const staff = (keys: string[]) => ({ role: "STAFF" as const, dashboardPermissions: keys });
  for (const path of ["/dashboard/seo-pages", "/dashboard/editorial-planner", "/dashboard/brand", "/dashboard/logs"]) {
    const keys = dashboardPathPermissionKeys(path);
    assert.ok(keys.length, path);
    for (const key of keys) assert.equal(userCanOpenDashboardPath(staff([key]), path), true, `${path} via ${key}`);
    assert.equal(userCanOpenDashboardPath(staff(["__none__"]), path), false, path);
  }
});

test("seo-pages and the editorial planner still open for more than one role", () => {
  assert.deepEqual(dashboardPathPermissionKeys("/dashboard/seo-pages"), ["siteContent", "blog", "campaigns", "categories"]);
  assert.deepEqual(dashboardPathPermissionKeys("/dashboard/editorial-planner"), ["siteContent", "blog"]);
});

test("an admin is never locked out of anything", () => {
  const admin = { role: "ADMIN" as const, dashboardPermissions: [] };
  for (const { path } of PAGES) assert.equal(userCanOpenDashboardPath(admin, path), true, path);
});

test("a staff member turned away always lands somewhere they can open", () => {
  // This is the risk the guards introduce: a server redirect that sends someone
  // to another guarded page they also cannot open would bounce them in a loop,
  // and they would see a blank dashboard instead of their own section.
  for (const key of DASHBOARD_PERMISSION_KEYS) {
    const session = { user: { role: "STAFF", dashboardPermissions: [key] } } as never;
    const landing = resolveDashboardFallbackHref(session);
    if (landing === "/") continue; // this permission opens nothing in the sidebar
    assert.ok(landing.startsWith("/dashboard"), `${key} -> ${landing}`);
    assert.equal(userCanOpenDashboardPath({ role: "STAFF", dashboardPermissions: [key] }, landing), true, `${key} -> ${landing}`);
  }
});

test("a staff member with no permissions is sent out of the dashboard, not around it", () => {
  assert.equal(resolveDashboardFallbackHref({ user: { role: "STAFF", dashboardPermissions: [] } } as never), "/");
  assert.equal(resolveDashboardFallbackHref(null), "/ar/auth/signin");
});
