import { headers } from "next/headers";

/**
 * The store's own base URL — derived from the deployment, not hardcoded.
 *
 * The same code is deployed to more than one domain (aatrend.vercel.app,
 * aashop-azure.vercel.app, ...), so the sitemap, robots.txt and the
 * metadataBase must describe the domain the deployment actually serves —
 * otherwise Google is told the canonical home is a different site.
 *
 * Priority:
 * 1. NEXT_PUBLIC_SITE_URL — explicit override (e.g. a custom domain).
 * 2. VERCEL_URL — set by Vercel at runtime for every deployment, so the
 *    sitemap is right on each project without any manual step. This is
 *    checked BEFORE the request headers on purpose: metadata routes
 *    (sitemap/robots) are resolved by Next.js through an internal
 *    request whose Host is the dev server's default (localhost:3000 in
 *    this sandbox), so headers() cannot be trusted there.
 * 3. The request's own Host header — correct in normal page requests
 *    and on non-Vercel hosts.
 * 4. The original aatrend domain (last resort, e.g. build-time prerender).
 */
export async function getSiteUrl(): Promise<string> {
  // An explicit override — but a localhost value is a leftover dev URL
  // (this project's .env.local sets NEXT_PUBLIC_SITE_URL to
  // http://localhost:3000), never a production domain, so it is skipped.
  const env = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (env && !/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?\/?$/i.test(env)) {
    return env.replace(/\/+$/, "");
  }
  const vercelUrl = process.env.VERCEL_URL?.trim();
  if (vercelUrl) return `https://${vercelUrl.replace(/^https?:\/\//, "").replace(/\/+$/, "")}`;
  try {
    const h = await headers();
    // Prefer the Host header the client actually sent. Some environments
    // inject a stale x-forwarded-host, so it is only a fallback. On
    // Vercel the Host header is the deployment domain the visitor
    // reached, which is exactly what we want.
    const host = h.get("host") ?? h.get("x-forwarded-host");
    if (host) {
      const proto =
        host.startsWith("localhost") || host.startsWith("127.0.0.1")
          ? "http"
          : (h.get("x-forwarded-proto") ?? "https");
      return `${proto}://${host}`;
    }
  } catch {
    // No request context (static prerender) — fall through to the default.
  }
  return "https://aatrend.vercel.app";
}
