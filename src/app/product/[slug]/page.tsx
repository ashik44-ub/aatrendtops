import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connectDB } from "@/lib/db";
import { toPlain } from "@/lib/utils";
import { descriptionToHtml, stripHtml } from "@/lib/html";
import { effectivePrice, salesFromSettings } from "@/lib/sales";
import { Product, VISIBLE_PRODUCT_FILTER } from "@/models/Product";
import { Order } from "@/models/Order";
import { SiteSettings } from "@/models/SiteSettings";
import ProductCard, { type CardProduct } from "@/components/ProductCard";
import ProductDetailClient, { type DetailProduct } from "@/components/ProductDetailClient";

export const dynamic = "force-dynamic";

/**
 * Per-product SEO — every product page gets its own title, description,
 * Open Graph tags and canonical URL (before this round every product page
 * shared the layout default title, so Google saw 15+ identical titles).
 * The layout title template appends " | aatrend". Hidden products 404
 * and get a plain "Product not found" title.
 */
export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  try {
    await connectDB();
    const product = await Product.findOne({
      slug,
      ...VISIBLE_PRODUCT_FILTER,
    }).lean();
    if (!product) return { title: "Product not found" };
    const p = product as unknown as Record<string, unknown>;
    const name = String(p.name ?? "Product");
    // The description is editor HTML now — strip the tags so the meta
    // description is plain text.
    const desc = stripHtml(String(p.description ?? "")).slice(0, 155);
    const images = Array.isArray(p.images) ? (p.images as string[]) : [];
    const cat = String(
      (p.subcategory as string) || (p.category as string) || "",
    );
    const description =
      desc || `${name}${cat ? ` — ${cat}` : ""}. Shop now on aatrend.`;
    return {
      title: name,
      description,
      openGraph: {
        title: name,
        description,
        url: `/product/${slug}`,
        siteName: "aatrend",
        type: "website",
        images: images[0] ? [{ url: images[0], alt: name }] : undefined,
      },
      twitter: {
        card: "summary_large_image",
        title: name,
        description,
        images: images[0] ? [images[0]] : undefined,
      },
      alternates: { canonical: `/product/${slug}` },
    };
  } catch {
    return {};
  }
}

function toCard(p: Record<string, unknown>, freeShipping = false, salePrice?: number): CardProduct {
  return {
    slug: p.slug as string,
    name: p.name as string,
    price: p.price as number,
    comparePrice: p.comparePrice as number | undefined,
    salePrice,
    images: (p.images as string[]) ?? [],
    rating: (p.rating as number) ?? 0,
    reviewCount: (p.reviewCount as number) ?? 0,
    stock: (p.stock as number) ?? 0,
    category: (p.subcategory as string) || (p.category as string),
    isNewArrival: p.isNewArrival as boolean,
    bestSeller: p.bestSeller as boolean,
    status: (p.status as CardProduct["status"]) ?? "in_stock",
    badge: (p.badge as CardProduct["badge"]) ?? null,
    freeShipping,
    // Colors are subdocuments with an auto ObjectId `_id` — strip it so only
    // plain { name, hex } crosses the server → client boundary.
    colors: ((p.colors as { name: string; hex: string }[]) ?? []).map((c) => ({ name: c.name, hex: c.hex })),
    colorPrices: ((p.colorPrices as { name: string; price: number }[]) ?? []).map((c) => ({ name: c.name, price: c.price })),
    dealEndsAt: p.dealEndsAt ? new Date(p.dealEndsAt as string).toISOString() : null,
  };
}

export default async function ProductPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  await connectDB();
  const product = toPlain(await Product.findOne({ slug, ...VISIBLE_PRODUCT_FILTER }).lean());
  if (!product) notFound();
  const p = product as unknown as Record<string, unknown>;

  // Free-shipping badge: live campaign + (all products or this slug picked).
  const fsDoc = await SiteSettings.findOne({ key: "site" }).lean();
  const fsCampaign = (fsDoc?.freeShipping ?? {}) as {
    active?: boolean;
    endsAt?: Date;
    allProducts?: boolean;
    productIds?: string[];
  };
  const freeShipLive =
    !!fsCampaign.active &&
    (!fsCampaign.endsAt || new Date(fsCampaign.endsAt).getTime() > Date.now());
  const isFreeShip = (s: string) =>
    freeShipLive &&
    (fsCampaign.allProducts === true || (fsCampaign.productIds ?? []).includes(s));

  // Live sale price for this product (and its related cards).
  const sales = salesFromSettings(fsDoc ?? {});
  const salePriceFor = (raw: Record<string, unknown>) => {
    const eff = effectivePrice(
      {
        slug: raw.slug as string,
        category: raw.category as string,
        subcategory: (raw.subcategory as string) ?? null,
        price: raw.price as number,
      },
      sales
    );
    return eff.price < (raw.price as number) ? eff.price : undefined;
  };
  const effMain = effectivePrice(
    {
      slug: p.slug as string,
      category: p.category as string,
      subcategory: (p.subcategory as string) ?? null,
      price: p.price as number,
    },
    sales
  );
  const effMainTo =
    p.priceTo != null
      ? effectivePrice(
          {
            slug: p.slug as string,
            category: p.category as string,
            subcategory: (p.subcategory as string) ?? null,
            price: p.priceTo as number,
          },
          sales
        )
      : null;

  // Real sold counts from actual orders (cancelled orders don't count).
  // The old page showed a made-up number derived from the product slug.
  const fiveHoursAgo = new Date(Date.now() - 5 * 3600 * 1000);
  const soldAgg = await Order.aggregate([
    { $match: { status: { $ne: "Cancelled" } } },
    { $unwind: "$items" },
    { $match: { "items.slug": slug } },
    { $group: { _id: null, total: { $sum: "$items.quantity" } } },
  ]);
  const soldTotal = Number(soldAgg[0]?.total ?? 0);
  const sold5hAgg = await Order.aggregate([
    { $match: { status: { $ne: "Cancelled" }, createdAt: { $gte: fiveHoursAgo } } },
    { $unwind: "$items" },
    { $match: { "items.slug": slug } },
    { $group: { _id: null, total: { $sum: "$items.quantity" } } },
  ]);
  const soldLast5h = Number(sold5hAgg[0]?.total ?? 0);

  // Social links (Admin → Footer) + shipping & returns text (Admin → Site Content).
  const socialLinks = (((fsDoc?.footer ?? {}) as Record<string, unknown>).socialLinks ?? {}) as {
    facebook?: string;
    instagram?: string;
    youtube?: string;
  };
  const sr = ((fsDoc?.shippingReturns ?? {}) as Record<string, unknown>) ?? {};

  const detail: DetailProduct = {
    slug: p.slug as string,
    name: p.name as string,
    price: p.price as number,
    comparePrice: p.comparePrice as number | undefined,
    priceTo: p.priceTo as number | undefined,
    salePrice: effMain.price < (p.price as number) ? effMain.price : undefined,
    salePriceTo:
      effMainTo && effMainTo.price < (p.priceTo as number) ? effMainTo.price : undefined,
    images: (p.images as string[]) ?? [],
    stock: (p.stock as number) ?? 0,
    status: (p.status as DetailProduct["status"]) ?? "in_stock",
    badge: (p.badge as DetailProduct["badge"]) ?? null,
    dealEndsAt: p.dealEndsAt ? new Date(p.dealEndsAt as string).toISOString() : null,
    sizes: (p.sizes as string[]) ?? (p.variants as { type: string; value: string }[] ?? []).filter((v) => v.type === "size").map((v) => v.value),
    // Colors / specifications are subdocuments with an auto ObjectId `_id` —
    // strip it so only plain values cross the server → client boundary.
    colors: ((p.colors as { name: string; hex: string }[]) ?? []).map((c) => ({ name: c.name, hex: c.hex })),
    colorPrices: ((p.colorPrices as { name: string; price: number }[]) ?? []).map((c) => ({ name: c.name, price: c.price })),
    rating: (p.rating as number) ?? 0,
    reviewCount: (p.reviewCount as number) ?? 0,
    sold: soldTotal,
    soldLast5h,
    points: (p.points as number) ?? 0,
    sku: (p.sku as string) || undefined,
    socialLinks,
    shippingReturns: {
      shipping: String(sr.shipping ?? ""),
      returns: String(sr.returns ?? ""),
    },
    category: p.category as string,
    subcategory: p.subcategory as string | undefined,
    brand: p.brand as string | undefined,
    freeShipping: isFreeShip(slug),
    shortDescription: p.shortDescription as string | undefined,
    // Sanitized editor HTML for the DESCRIPTION tab (plain-text old
    // descriptions are escaped + line-broken inside descriptionToHtml).
    // The raw description is deliberately NOT passed to the client — only
    // the sanitized HTML crosses the server → client boundary.
    descriptionHtml: descriptionToHtml((p.description as string) ?? ""),
    specifications: ((p.specifications as { label: string; value: string }[]) ?? []).map((s) => ({ label: s.label, value: s.value })),
    reviews: ((p.reviews as { userName: string; rating: number; title?: string; comment: string; createdAt: string | Date }[]) ?? []).map((r) => ({
      userName: r.userName,
      rating: r.rating,
      title: r.title,
      comment: r.comment,
      createdAt: new Date(r.createdAt).toISOString(),
    })),
  };
  // Legacy products store colours only in variants — surface them as swatches.
  if (detail.colors.length === 0) {
    const variantColors = (p.variants as { type: string; value: string }[] ?? [])
      .filter((v) => v.type === "color")
      .map((v) => v.value);
    detail.colors = variantColors.map((name) => ({ name, hex: "" }));
  }

  // "You may also like" — same sub-category first, then same category.
  const subcat = (p.subcategory as string | undefined) ?? "";
  const brand = (p.brand as string | undefined) ?? "";
  const category = p.category as string;
  const liked = toPlain(
    (await Product.find({
      slug: { $ne: slug },
      $or: [{ subcategory: subcat }, { category }],
      ...VISIBLE_PRODUCT_FILTER,
    })
      .sort({ sold: -1 })
      .limit(8)
      .lean()) as unknown as Record<string, unknown>[]
  );
  // "Related products" — same brand or category, excluding the liked ones.
  const likedSlugs = new Set(liked.map((x) => x.slug as string));
  const related = toPlain(
    (await Product.find({
      slug: { $ne: slug, $nin: [...likedSlugs] },
      $or: [{ brand }, { category }],
      ...VISIBLE_PRODUCT_FILTER,
    })
      .sort({ rating: -1 })
      .limit(8)
      .lean()) as unknown as Record<string, unknown>[]
  );

  return (
    <div className="mx-auto max-w-7xl px-4 py-8">
      <p className="text-sm text-zinc-500">
        <Link href="/" className="hover:underline">Home</Link> /{" "}
        <Link href="/shop" className="hover:underline">Shop</Link> /{" "}
        <span className="text-zinc-800">{product.name}</span>
      </p>
      <div className="mt-6">
        <ProductDetailClient p={detail} />
      </div>

      {liked.length > 0 && (
        <section className="pt-12">
          <h2 className="text-2xl font-black">You may also like...</h2>
          <div className="mt-6 flex gap-5 overflow-x-auto pb-2">
            {liked.map((x) => (
              <div key={String(x._id)} className="w-64 shrink-0 sm:w-72">
                <ProductCard p={toCard(x, isFreeShip(x.slug as string), salePriceFor(x))} />
              </div>
            ))}
          </div>
        </section>
      )}

      {related.length > 0 && (
        <section className="pt-12">
          <h2 className="text-2xl font-black">Related products</h2>
          <div className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {related.map((x) => (
              <ProductCard key={String(x._id)} p={toCard(x, isFreeShip(x.slug as string), salePriceFor(x))} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
