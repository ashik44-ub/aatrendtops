import type { MetadataRoute } from "next";
import { getSiteUrl } from "@/lib/siteUrl";

export const dynamic = "force-dynamic";

/**
 * Dynamic robots.txt — the Sitemap line must name the domain the request
 * reached (see src/lib/siteUrl.ts), not a hardcoded domain, or Google
 * follows it to another site's sitemap. Replaces the old static
 * public/robots.txt (same rules, dynamic Sitemap line).
 */
export default async function robots(): Promise<MetadataRoute.Robots> {
  const base = await getSiteUrl();
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: [
          "/admin/",
          "/api/",
          "/account/",
          "/orders",
          "/order-success",
          "/checkout",
          "/cart",
          "/login",
          "/register",
          "/forgot-password",
          "/reset-password",
        ],
      },
    ],
    sitemap: `${base}/sitemap.xml`,
  };
}
