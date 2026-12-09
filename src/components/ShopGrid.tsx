import Link from "next/link";
import { connectDB } from "@/lib/db";
import { toPlain } from "@/lib/utils";
import { effectivePrice, isSaleLive, salesFromSettings, type SaleKey } from "@/lib/sales";
import { Product } from "@/models/Product";
import { SiteSettings } from "@/models/SiteSettings";
import ProductCard, { type CardProduct } from "@/components/ProductCard";
import ProductRow from "@/components/ProductRow";
import type { ShopView } from "@/components/ShopToolbar";

export interface ShopGridParams {
  q: string;
  cats: string[];
  brands: string[];
  colors: string[];
  sizes: string[];
  sort: string;
  view: ShopView;
  min: number;
  max: number;
  rating: number;
  inStock: boolean;
  onSale: boolean;
  sale: string;
  page: number;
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

/**
 * The product grid — the ONLY part of the shop page that fetches per
 * filter. It runs inside its own <Suspense> boundary in the page, so a
 * filter click suspends just this area (big spinner + skeleton cards)
 * while the heading, sale banner, tiles, sidebar, and toolbar stay
 * exactly where they are. The page shell itself never awaits the
 * database, so the root loading.tsx never fires for a filter click.
 */
export default async function ShopGrid({ params }: { params: ShopGridParams }) {
  const { q, cats, brands, colors, sizes, sort, view, min, max, rating, inStock, onSale, sale, page } = params;
  const limit = 12;

  await connectDB();

  // ---- Free-shipping campaign (badges on the grid / list) ----
  // Live = switched on and not expired. "All products" covers every slug;
  // otherwise only the picked slugs. A null set means "all".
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
  const freeShipSet: Set<string> | null = !freeShipLive
    ? new Set<string>()
    : fsCampaign.allProducts
      ? null
      : new Set((fsCampaign.productIds ?? []).filter(Boolean));
  const isFreeShip = (slug: string) =>
    freeShipLive && (freeShipSet === null || freeShipSet.has(slug));

  // ---- Filters ----
  // Hidden products never reach customers, whatever else is filtered.
  const filter: Record<string, unknown> = { isHidden: { $ne: true } };
  if (cats.length > 0) {
    filter.$or = [{ category: { $in: cats } }, { subcategory: { $in: cats } }];
  }
  if (q) filter.$text = { $search: q };
  if (brands.length > 0) filter.brand = { $in: brands };
  if (colors.length > 0) {
    // Case-insensitive match: a product stored as "white" must match the
    // "White" facet (the facets API dedupes colours by lowercase).
    const ci = (v: string) =>
      new RegExp(`^${v.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i");
    const colorRes = colors.map(ci);
    filter.$and = [
      ...(Array.isArray(filter.$and) ? (filter.$and as unknown[]) : []),
      {
        $or: [
          { "colors.name": { $in: colorRes } },
          { variants: { $elemMatch: { type: "color", value: { $in: colorRes } } } },
        ],
      },
    ];
  }
  if (sizes.length > 0) {
    filter.$and = [
      ...(Array.isArray(filter.$and) ? (filter.$and as unknown[]) : []),
      {
        $or: [
          { sizes: { $in: sizes } },
          { variants: { $elemMatch: { type: "size", value: { $in: sizes } } } },
        ],
      },
    ];
  }
  if (min > 0 || max > 0) {
    filter.price = {};
    if (min > 0) (filter.price as Record<string, number>).$gte = min;
    if (max > 0) (filter.price as Record<string, number>).$lte = max;
  }
  if (rating > 0) filter.rating = { $gte: rating };
  if (inStock) {
    filter.stock = { $gt: 0 };
    filter.status = { $ne: "sold_out" };
  }
  if (onSale) filter.onSale = true;

  // ---- Sale listing (?sale=summer|flash|black-friday) ----
  // Only applies while the sale is live (switched on, started, not ended).
  // Hand-picked products win; otherwise the ticked categories are used. If
  // the sale is off/expired (or has no selection), the param is ignored.
  const sales = salesFromSettings(fsDoc ?? {});
  if (sale === "summer" || sale === "flash" || sale === "black-friday") {
    const s = sales.find((x) => x.key === sale);
    if (s && isSaleLive(s)) {
      const ids = (s.productIds ?? []).filter(Boolean);
      const cats = (s.categories ?? []).filter(Boolean);
      if (ids.length > 0) {
        filter.slug = { $in: ids };
      } else if (cats.length > 0) {
        const saleOr = [{ category: { $in: cats } }, { subcategory: { $in: cats } }];
        if (filter.$or) {
          // A sidebar category filter is also active — combine, don't overwrite.
          filter.$and = [
            ...(Array.isArray(filter.$and) ? (filter.$and as unknown[]) : []),
            { $or: filter.$or },
            { $or: saleOr },
          ];
          delete filter.$or;
        } else {
          filter.$or = saleOr;
        }
      }
    }
  }

  const sortMap: Record<string, Record<string, 1 | -1>> = {
    latest: { createdAt: -1 },
    "price-asc": { price: 1 },
    "price-desc": { price: -1 },
    rating: { rating: -1 },
    popular: { sold: -1 },
  };

  // ---- Products ----
  const total = await Product.countDocuments(filter);
  const pages = Math.max(1, Math.ceil(total / limit));
  const products = toPlain(
    await Product.find(filter)
      .sort(sortMap[sort] ?? sortMap.latest)
      .skip((page - 1) * limit)
      .limit(limit)
      .lean()
  );
  const cards = products.map((p) => {
    const raw = p as unknown as Record<string, unknown>;
    const eff = effectivePrice(
      {
        slug: raw.slug as string,
        category: raw.category as string,
        subcategory: (raw.subcategory as string) ?? null,
        price: raw.price as number,
      },
      sales
    );
    return toCard(
      raw,
      isFreeShip(p.slug as string),
      eff.price < (raw.price as number) ? eff.price : undefined
    );
  });

  const qs = (over: Record<string, string | string[]>) => {
    const p = new URLSearchParams();
    const base: Record<string, string | string[]> = {
      q, cat: cats, brand: brands, color: colors, size: sizes,
      sort, view, min: min ? String(min) : "", max: max ? String(max) : "",
      rating: rating ? String(rating) : "", inStock: inStock ? "1" : "", onSale: onSale ? "1" : "",
      sale,
      page: String(page),
    };
    for (const [k, v] of Object.entries({ ...base, ...over })) {
      if (Array.isArray(v)) v.forEach((x) => x && p.append(k, x));
      else if (v) p.set(k, v);
    }
    const s = p.toString();
    return s ? `/shop?${s}` : "/shop";
  };

  const gridCols =
    view === "grid-2"
      ? "grid-cols-1 sm:grid-cols-2"
      : view === "grid-4"
        ? "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"
        : "grid-cols-1 sm:grid-cols-2 xl:grid-cols-3";
  const from = total === 0 ? 0 : (page - 1) * limit + 1;
  const to = Math.min(total, page * limit);

  return (
    <div>
      <p className="mt-4 text-sm text-zinc-500">
        Showing {total === 0 ? 0 : from}–{to} of {total} results
      </p>
      {cards.length === 0 ? (
        <p className="py-20 text-center text-zinc-500">No products match your filters.</p>
      ) : view === "list" ? (
        <div className="mt-4 space-y-4">
          {cards.map((p) => (
            <ProductRow key={p.slug} p={p} />
          ))}
        </div>
      ) : (
        <div className={`mt-4 grid gap-5 ${gridCols}`}>
          {cards.map((p) => (
            <ProductCard key={p.slug} p={p} />
          ))}
        </div>
      )}
      {pages > 1 && (
        <div className="mt-8 flex justify-center gap-2">
          {page > 1 && (
            <Link href={qs({ page: String(page - 1) })} className="rounded-md border border-zinc-200 bg-white px-4 py-2 text-sm font-semibold">‹</Link>
          )}
          {Array.from({ length: pages }, (_, i) => i + 1).map((n) => (
            <Link
              key={n}
              href={qs({ page: String(n) })}
              className={`rounded-md px-4 py-2 text-sm font-semibold ${n === page ? "bg-zinc-800 text-white" : "border border-zinc-200 bg-white"}`}
            >
              {n}
            </Link>
          ))}
          {page < pages && (
            <Link href={qs({ page: String(page + 1) })} className="rounded-md border border-zinc-200 bg-white px-4 py-2 text-sm font-semibold">›</Link>
          )}
        </div>
      )}
    </div>
  );
}
