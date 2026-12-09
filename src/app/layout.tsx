import type { Metadata } from "next";
import Script from "next/script";
import { cache } from "react";
import { Geist, Geist_Mono } from "next/font/google";
import Link from "next/link";
import { getServerSession } from "next-auth";
import "./globals.css";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import MobileBottomNav from "@/components/MobileBottomNav";
import PurchasePopup from "@/components/PurchasePopup";
import Providers from "@/components/Providers";
import ChatWidget from "@/components/ChatWidget";
import { connectDB } from "@/lib/db";
import { authOptions } from "@/lib/auth";
import { SiteSettings } from "@/models/SiteSettings";
import { DEFAULT_FOOTER, DEFAULT_HEADER_LINKS, DEFAULT_SITE_TITLE } from "@/lib/siteContent";
import { getSiteUrl } from "@/lib/siteUrl";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

// The settings document, cached per request so generateMetadata and the
// layout below share one database read instead of two.
const getSiteSettings = cache(async () => {
  try {
    await connectDB();
    return await SiteSettings.findOne({ key: "site" }).lean();
  } catch {
    return null;
  }
});

/** Brand name for tab suffixes ("Product name | aatrend"): the first part
    of the site title, before a spaced " — ", " | " or " - " separator. */
function brandNameFromTitle(title: string): string {
  const first = title.split(/\s+[—|\-]\s+/)[0]?.trim();
  return first || "aatrend";
}

/** Tab icon URL: only real http(s) URLs; Cloudinary images are served as
    a small square (the tab only needs 16–64px). Empty = built-in icon. */
function faviconUrl(raw: string): string | undefined {
  const url = raw.trim();
  if (!url.startsWith("https://") && !url.startsWith("http://")) return undefined;
  if (url.includes("/upload/")) {
    return url.replace("/upload/", "/upload/w_64,h_64,c_fill,f_auto,q_auto/");
  }
  return url;
}

// Metadata is generated per request (not a static export) so the
// metadataBase — and therefore every canonical / Open Graph URL — is the
// domain the visitor actually reached (see src/lib/siteUrl.ts). A static
// metadataBase would keep telling Google the canonical home is
// aatrend.vercel.app even when the store is served from another domain.
export async function generateMetadata(): Promise<Metadata> {
  const base = await getSiteUrl();
  // Default share image: the store's default hero photo (the slides in
  // the admin can change, but the layout metadata cannot read them
  // without an extra database query on every page).
  const defaultOgImage =
    "https://images.unsplash.com/photo-1483985988355-763728e1935b?q=80&w=1200&auto=format&fit=crop";
  // Site title + favicon come from Admin → Site Content (branding); the
  // home tab shows the full title, other pages "<page> | <brand>".
  const settings = await getSiteSettings();
  const branding = (settings?.branding ?? {}) as { siteTitle?: string; favicon?: string };
  const siteTitle = branding.siteTitle?.trim() || DEFAULT_SITE_TITLE;
  const brand = brandNameFromTitle(siteTitle);
  const description =
    "Shop the latest trending products curated for modern lifestyles. Fashion, electronics, beauty, fitness, home decor and accessories.";
  const icon = faviconUrl(branding.favicon ?? "");
  return {
    metadataBase: new URL(base),
    // Home-page canonical. Product / category / blog pages set their
    // own canonical in their generateMetadata, which overrides this.
    alternates: { canonical: base },
    title: {
      default: siteTitle,
      template: `%s | ${brand}`,
    },
    description,
    ...(icon ? { icons: { icon } } : {}),
    openGraph: {
      title: siteTitle,
      description,
      siteName: brand,
      type: "website",
      url: base,
      images: [{ url: defaultOgImage }],
    },
    twitter: {
      card: "summary_large_image",
      title: siteTitle,
      description,
      images: [defaultOgImage],
    },
  };
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  let announcement: { active: boolean; text: string; link: string } | null = null;
  let footerText = DEFAULT_FOOTER;
  let headerLinks = DEFAULT_HEADER_LINKS;
  let footerColumns = DEFAULT_FOOTER.columns;
  let socialLinks: { facebook?: string; instagram?: string; youtube?: string } | undefined;
  let footerContact: { address?: string; phone?: string; email?: string } | undefined;
  let footerLoggedIn = false;
  try {
    const session = await getServerSession(authOptions);
    footerLoggedIn = Boolean(session?.user);
  } catch {
    // Footer falls back to the logged-out links when the session can't be read.
  }
  try {
    const settings = await getSiteSettings();
    if (settings?.announcementBar) {
      announcement = settings.announcementBar as { active: boolean; text: string; link: string };
    }
    if (settings?.footer) {
      const ft = settings.footer as { aboutText?: string; copyrightText?: string; columns?: unknown; socialLinks?: { facebook?: string; instagram?: string; youtube?: string }; contact?: { address?: string; phone?: string; email?: string } };
      if (Array.isArray(ft.columns) && ft.columns.length > 0) {
        footerColumns = ft.columns as typeof DEFAULT_FOOTER.columns;
      }
      socialLinks = ft.socialLinks;
      footerContact = ft.contact;
      footerText = {
        aboutText: ft.aboutText || DEFAULT_FOOTER.aboutText,
        copyrightText: ft.copyrightText || "",
        columns: footerColumns,
      };
    }
    if (Array.isArray(settings?.headerLinks) && settings.headerLinks.length > 0) {
      headerLinks = settings.headerLinks as { label: string; href: string }[];
    }
  } catch {
    // Store renders with defaults when the DB is unreachable.
  }

  return (
    <html lang="en">
      <body className={`${geistSans.variable} ${geistMono.variable} bg-white text-zinc-900 antialiased`}>
        {/* Meta Pixel — PageView on every page. Pixel ID: 2729183174184232 */}
        <Script id="meta-pixel" strategy="afterInteractive">
          {`!function(f,b,e,v,n,t,s)
{if(f.fbq)return;n=f.fbq=function(){n.callMethod?
n.callMethod.apply(n,arguments):n.queue.push(arguments)};
if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';
n.queue=[];t=b.createElement(e);t.async=!0;
t.src=v;s=b.getElementsByTagName(e)[0];
s.parentNode.insertBefore(t,s)}(window, document,'script',
'https://connect.facebook.net/en_US/fbevents.js');
fbq('init', '2729183174184232');
fbq('track', 'PageView');`}
        </Script>
        <noscript>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img height="1" width="1" style={{ display: "none" }} src="https://www.facebook.com/tr?id=2729183174184232&ev=PageView&noscript=1" alt="" />
        </noscript>
        <Providers>
          {announcement?.active && announcement.text ? (
            <Link href={announcement.link || "/shop"} className="block bg-zinc-900 px-4 py-2 text-center text-sm font-semibold text-white hover:bg-orange-600 print:hidden">
              {announcement.text}
            </Link>
          ) : null}
          <Header links={headerLinks} />
          <main className="min-h-[60vh] pb-20 md:pb-0">{children}</main>
          <Footer aboutText={footerText.aboutText} copyrightText={footerText.copyrightText} columns={footerColumns} initialLoggedIn={footerLoggedIn} socialLinks={socialLinks} contact={footerContact} />
          <MobileBottomNav />
          <PurchasePopup />
          <ChatWidget />
        </Providers>
      </body>
    </html>
  );
}
