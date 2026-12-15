import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin("./i18n/request.ts");

// Every destination here must be a page that still exists. The marketing overview, أداء الحملات
// and التوصيات pages, and the platform-connections overview, الحسابات الإعلانية, Webhooks and
// سجلات المنصات pages, were deleted — so the routes that used to land on them now land on the
// surviving page that covers the same ground (attribution/tracking for marketing, tracking/health
// for platform connections). The deleted routes themselves are redirected too, at the bottom.
const marketingRedirects = [
  ["/dashboard/marketing/ai-assistant", "/dashboard/marketing/attribution"],
  ["/dashboard/marketing/campaign-links", "/dashboard/marketing/attribution"],
  ["/dashboard/marketing/campaign-links/:id", "/dashboard/marketing/attribution?linkId=:id"],
  ["/dashboard/marketing/campaign-operating-center", "/dashboard/marketing/attribution"],
  ["/dashboard/marketing/command-center", "/dashboard/marketing/attribution"],
  ["/dashboard/marketing/connections", "/dashboard/platform-connections/tracking"],
  ["/dashboard/marketing/connections/catalog", "/dashboard/platform-connections/tracking"],
  ["/dashboard/marketing/connections/health", "/dashboard/platform-connections/health"],
  ["/dashboard/marketing/data-sync", "/dashboard/platform-connections/tracking"],
  ["/dashboard/marketing/google-ads", "/dashboard/marketing/attribution"],
  ["/dashboard/marketing/insights", "/dashboard/marketing/attribution"],
  ["/dashboard/marketing/quality", "/dashboard/marketing/tracking"],
  ["/dashboard/marketing/results", "/dashboard/marketing/attribution"],
  ["/dashboard/marketing/sync-log", "/dashboard/platform-connections/health"],
  ["/dashboard/marketing/tracking-hub", "/dashboard/marketing/tracking"],
  ["/dashboard/marketing-intelligence", "/dashboard/marketing/attribution"],
  ["/dashboard/marketing-intelligence/action-items", "/dashboard/marketing/attribution"],
  ["/dashboard/marketing-intelligence/ads-recommendations", "/dashboard/marketing/attribution"],
  ["/dashboard/marketing-intelligence/attribution-verification", "/dashboard/marketing/attribution"],
  ["/dashboard/marketing-intelligence/audit", "/dashboard/marketing/tracking"],
  ["/dashboard/marketing-intelligence/budget-decisions", "/dashboard/marketing/attribution"],
  ["/dashboard/marketing-intelligence/budget-recommendations", "/dashboard/marketing/attribution"],
  ["/dashboard/marketing-intelligence/campaign-links", "/dashboard/marketing/attribution"],
  ["/dashboard/marketing-intelligence/campaign-links/health", "/dashboard/marketing/attribution"],
  ["/dashboard/marketing-intelligence/conversion-value-audit", "/dashboard/marketing/tracking"],
  ["/dashboard/marketing-intelligence/data", "/dashboard/marketing/attribution"],
  ["/dashboard/marketing-intelligence/decisions", "/dashboard/marketing/attribution"],
  ["/dashboard/marketing-intelligence/executive-overview", "/dashboard/marketing/attribution"],
  ["/dashboard/marketing-intelligence/final-readiness", "/dashboard/marketing/attribution"],
  ["/dashboard/marketing-intelligence/launch-readiness", "/dashboard/marketing/attribution"],
  ["/dashboard/marketing-intelligence/meta-sync", "/dashboard/platform-connections/tracking"],
  ["/dashboard/marketing-intelligence/platform-metrics", "/dashboard/marketing/attribution"],
  ["/dashboard/marketing-intelligence/platform-metrics/import", "/dashboard/platform-connections/tracking"],
  ["/dashboard/marketing-intelligence/platform-status", "/dashboard/platform-connections/health"],
  ["/dashboard/marketing-intelligence/platform-sync", "/dashboard/platform-connections/tracking"],
  ["/dashboard/marketing-intelligence/repair-center", "/dashboard/marketing/tracking"],
  ["/dashboard/marketing-intelligence/site-vs-platform", "/dashboard/marketing/attribution"],
  ["/dashboard/marketing-intelligence/system-map", "/dashboard/marketing/attribution"],
  ["/dashboard/marketing-intelligence/test-checklist", "/dashboard/marketing/tracking"],
  ["/dashboard/link-generator", "/dashboard/marketing/attribution#builder"],
  ["/dashboard/conversion-events", "/dashboard/marketing/tracking"],
  ["/dashboard/conversion-events/timeline", "/dashboard/marketing/tracking"],
  ["/dashboard/conversion-events/retry-truth", "/dashboard/marketing/tracking"],
  // Removed pages. Bookmarks and old deep links land on the nearest surviving page instead of 404.
  // The campaign detail screen is gone: a campaign now opens its channel report
  // directly. The channel is not in the URL, so this lands on the list, where the
  // row links through with the right channel.
  // The `(?!new$)` guard matters: redirects are evaluated before filesystem
  // routing, so a bare `:id` would also swallow `/campaigns/new` and make it
  // impossible to create a campaign.
  ["/dashboard/communication/campaigns/:id((?!new$)[^/]+)", "/dashboard/communication/campaigns"],
  ["/dashboard/messages", "/dashboard/inbox"],
  ["/dashboard/marketing", "/dashboard/marketing/attribution"],
  ["/dashboard/marketing/performance", "/dashboard/marketing/attribution"],
  ["/dashboard/marketing/recommendations", "/dashboard/marketing/attribution"],
  ["/dashboard/platform-connections", "/dashboard/platform-connections/tracking"],
  ["/dashboard/platform-connections/ad-accounts", "/dashboard/platform-connections/tracking"],
  ["/dashboard/platform-connections/webhooks", "/dashboard/platform-connections/communication"],
  ["/dashboard/platform-connections/logs", "/dashboard/platform-connections/health"],
] as const;

/* Mirrors `isProductionDeployment()` in lib/seo.ts. This file cannot import
   from the app, so the rule is written out twice on purpose; change both. */
function isIndexableDeployment(): boolean {
  if (process.env.SITE_INDEXING === "off") return false;
  if (process.env.VERCEL) return process.env.VERCEL_ENV === "production";
  return process.env.NODE_ENV === "production";
}

/* About 120 days: long enough for Lighthouse to call it efficient, short
   enough that an image replaced in place still turns over. `/public` is
   otherwise served with max-age=0, so every visit re-downloaded the logo,
   the background tile and every font. */
const ASSET_CACHE = { key: "Cache-Control", value: "public, max-age=10368000, stale-while-revalidate=86400" };
const IMMUTABLE_CACHE = { key: "Cache-Control", value: "public, max-age=31536000, immutable" };

/* Baseline hardening. Deliberately no `script-src`: GTM, Clarity,
   Contentsquare, Meta, TikTok and Stripe would each need allow-listing
   first, and a half-written script-src breaks payments. What is here needs
   no inventory of third parties:
     - frame-ancestors / X-Frame-Options stop the donation form being framed
       by a lookalike site for clickjacking.
     - COOP keeps the Google sign-in popup working while isolating the page.
     - base-uri and object-src close two injection paths outright.
   Adding a script-src is the next step, after auditing what checkout loads. */
const SECURITY_HEADERS = [
  { key: "Strict-Transport-Security", value: "max-age=31536000" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "Content-Security-Policy", value: "frame-ancestors 'self'; base-uri 'self'; object-src 'none'" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin-allow-popups" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
];

const nextConfig: NextConfig = {
  // Isolate local QA compilation from an already-running developer server.
  distDir: process.env.QA_NEXT_DIST_DIR || ".next",
  // next-intl 3 configures the legacy experimental.turbo key; Next 16 reads this key.
  turbopack: {
    resolveAlias: { "next-intl/config": "./i18n/request.ts" },
  },
  experimental: {
    optimizePackageImports: ["lucide-react", "framer-motion", "motion", "@radix-ui/react-icons", "date-fns", "react-use"],
    optimizeCss: true,
  },
  images: {
    formats: ["image/avif", "image/webp"],
    minimumCacheTTL: 2592000,
    deviceSizes: [640, 750, 828, 1080, 1200, 1920],
    imageSizes: [16, 32, 64, 96, 128, 256, 384],
    remotePatterns: [
      { protocol: "https", hostname: "res.cloudinary.com" },
      { protocol: "https", hostname: "i.ibb.co" },
      { protocol: "https", hostname: "picsum.photos" },
      { protocol: "https", hostname: "images.unsplash.com" },
      { protocol: "https", hostname: "via.placeholder.com" },
      { protocol: "https", hostname: "gozbebekleri.org" },
      { protocol: "https", hostname: "muslimglobalrelief.org" },
      { protocol: "https", hostname: "example.com" },
      { protocol: "https", hostname: "img.youtube.com" },
      { protocol: "https", hostname: "division.iium.edu.my" },
    ],
  },
  // Next 16 removed the `eslint` config key; linting is gated in CI by
  // scripts/lint-baseline.mjs instead, so there is nothing to disable here.
  typescript: { ignoreBuildErrors: true },
  devIndicators: { position: "bottom-right" },
  reactStrictMode: true,
  serverExternalPackages: ["@usewaypoint/email-builder"],
  compiler: { removeConsole: process.env.NODE_ENV === "production" ? { exclude: ["error", "warn"] } : false },
  /* Voice notes need browser microphone permission on the protected WhatsApp inbox pages (Minber #120, #261).
     Gozbebekleri sets no site-wide Permissions-Policy, so only these two page-specific policies are added. */
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          // Preview and development deployments must never be indexed; they
          // carry production canonicals, so nothing else stops a crawler
          // taking the preview URL. `app/robots.ts` says the same.
          ...(isIndexableDeployment() ? [] : [{ key: "X-Robots-Tag", value: "noindex, nofollow" }]),
          ...SECURITY_HEADERS,
        ],
      },
      // The two inbox pages need the microphone for voice notes. Listed after
      // the site-wide rule so their Permissions-Policy is the one that applies.
      {
        source: "/dashboard/communication/inbox/:path*",
        headers: [{ key: "Permissions-Policy", value: "camera=(), microphone=(self), geolocation=(), browsing-topics=()" }],
      },
      {
        source: "/dashboard/communication/conversations/:path*",
        headers: [{ key: "Permissions-Policy", value: "camera=(), microphone=(self), geolocation=(), browsing-topics=()" }],
      },
      { source: "/fonts/:path*", headers: [IMMUTABLE_CACHE] },
      { source: "/assets/:path*", headers: [ASSET_CACHE] },
      { source: "/:file(.+\\.(?:png|jpe?g|webp|avif|svg|ico|woff2?))", headers: [ASSET_CACHE] },
    ];
  },
  async rewrites() {
    return [
      { source: "/api/admin/subscriptions/chart", destination: "/api/admin/subscriptions/overview/chart" },
      { source: "/api/admin/subscriptions/stats", destination: "/api/admin/subscriptions/overview/stats" },
    ];
  },
  async redirects() {
    return [
      ...marketingRedirects.map(([source, destination]) => ({ source, destination, permanent: false })),
      { source: "/page/biz-kimiz", destination: "/tr/about-us", permanent: true },
      { source: "/page/saglik", destination: "/tr", permanent: true },
      { source: "/page/yardim", destination: "/tr/contact-us", permanent: true },
      { source: "/ar/donates", destination: "/ar/campaigns", permanent: true },
      { source: "/donates", destination: "/en/campaigns", permanent: true },
    ];
  },
};

module.exports = withNextIntl(nextConfig);
