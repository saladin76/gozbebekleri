import type { MetadataRoute } from "next";
import { SITE_URL, isProductionDeployment } from "@/lib/seo";

export default function robots(): MetadataRoute.Robots {
  // Preview and development deployments carry the production canonical, so
  // nothing else stops a crawler indexing the preview URL. Shut the whole
  // host out there; `next.config.ts` sends a matching X-Robots-Tag header.
  if (!isProductionDeployment()) {
    return { rules: [{ userAgent: "*", disallow: "/" }] };
  }

  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: [
          "/dashboard/",
          "/api/",
          "/auth/",
          "/_next/",
        ],
      },
      {
        // Give Googlebot full crawl budget on public pages
        userAgent: "Googlebot",
        allow: "/",
        disallow: ["/dashboard/", "/api/", "/auth/"],
      },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}
