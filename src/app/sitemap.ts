import type { MetadataRoute } from "next";
import { connectDB } from "@/lib/db";
import { Product, VISIBLE_PRODUCT_FILTER } from "@/models/Product";
import { BlogPost } from "@/models/BlogPost";
import { getSiteUrl } from "@/lib/siteUrl";

export const dynamic = "force-dynamic";

/**
 * Dynamic sitemap at /sitemap.xml — the file Google Search Console asks
 * for and the one the site was missing entirely (404 until this round).
 *
 * The base URL is the domain the request reached (see src/lib/siteUrl.ts),
 * not a hardcoded domain — the same code is deployed to more than one
 * domain, and a sitemap that lists another domain's URLs tells Google the
 * canonical home is elsewhere.
 *
 * Static pages are always listed. Products, categories and published blog
 * posts come from the database on every request, so a product added or
 * hidden in the admin appears in / disappears from the sitemap without
 * a redeploy. Hidden products (VISIBLE_PRODUCT_FILTER) and draft blog
 * posts are never listed. If the database is unreachable the sitemap
 * still returns the static pages instead of erroring.
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const BASE = await getSiteUrl();
  const now = new Date();
  const urls: MetadataRoute.Sitemap = [
    { url: `${BASE}/`, lastModified: now, changeFrequency: "daily", priority: 1 },
    { url: `${BASE}/shop`, lastModified: now, changeFrequency: "daily", priority: 0.9 },
    { url: `${BASE}/about`, lastModified: now, changeFrequency: "monthly", priority: 0.5 },
    { url: `${BASE}/contact`, lastModified: now, changeFrequency: "monthly", priority: 0.5 },
    { url: `${BASE}/blog`, lastModified: now, changeFrequency: "weekly", priority: 0.6 },
    { url: `${BASE}/terms`, lastModified: now, changeFrequency: "monthly", priority: 0.3 },
    { url: `${BASE}/wishlist`, lastModified: now, changeFrequency: "monthly", priority: 0.3 },
    { url: `${BASE}/compare`, lastModified: now, changeFrequency: "monthly", priority: 0.3 },
  ];

  try {
    await connectDB();

    const products = (await Product.find(VISIBLE_PRODUCT_FILTER, {
      slug: 1,
      updatedAt: 1,
    }).lean()) as { slug: string; updatedAt?: Date }[];
    for (const p of products) {
      if (!p.slug) continue;
      urls.push({
        url: `${BASE}/product/${p.slug}`,
        lastModified: p.updatedAt ?? now,
        changeFrequency: "weekly",
        priority: 0.8,
      });
    }

    const categories = (await Product.distinct(
      "category",
      VISIBLE_PRODUCT_FILTER,
    )) as unknown[];
    for (const c of categories) {
      if (typeof c !== "string" || !c) continue;
      urls.push({
        url: `${BASE}/category/${encodeURIComponent(c)}`,
        lastModified: now,
        changeFrequency: "weekly",
        priority: 0.6,
      });
    }

    const posts = (await BlogPost.find(
      { isPublished: true },
      { slug: 1, updatedAt: 1 },
    ).lean()) as { slug: string; updatedAt?: Date }[];
    for (const b of posts) {
      if (!b.slug) continue;
      urls.push({
        url: `${BASE}/blog/${b.slug}`,
        lastModified: b.updatedAt ?? now,
        changeFrequency: "monthly",
        priority: 0.6,
      });
    }
  } catch {
    // Database down — the static pages above are still a valid sitemap.
  }

  return urls;
}
