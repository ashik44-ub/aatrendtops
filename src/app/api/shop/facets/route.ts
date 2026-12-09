import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { isSaleLive, salesFromSettings } from "@/lib/sales";
import { CATEGORIES, FASHION_SUBCATEGORIES, Product, VISIBLE_PRODUCT_FILTER } from "@/models/Product";
import { Category } from "@/models/Category";
import { SiteSettings } from "@/models/SiteSettings";

export const dynamic = "force-dynamic";

/**
 * Shop meta — everything on the shop page that does NOT depend on the
 * active filters, so the client can fetch it once and keep it while the
 * user filters: sidebar facets, category tiles, and the live sales (for
 * the sale banner). The product grid itself stays server-rendered (see
 * ShopGrid) — this endpoint only feeds the page shell, which must never
 * disappear while a filter is loading.
 */
export async function GET() {
  try {
    await connectDB();

    // Category names come from the admin-managed Category collection
    // UNION the built-in lists: a category added in admin (e.g. AHIK)
    // must appear in the shop sidebar and get a tile once a product uses
    // it, while products on the old built-in names keep working.
    const dbCats = await Category.find({ active: true }).sort({ order: 1, name: 1 }).lean();
    const dbMainNames = (dbCats as { name?: string; group?: string }[])
      .filter((c) => c.group === "category" && c.name)
      .map((c) => c.name as string);
    const dbSubNames = (dbCats as { name?: string; group?: string }[])
      .filter((c) => c.group === "subcategory" && c.name)
      .map((c) => c.name as string);
    const ALL_CATEGORIES = [...new Set([...CATEGORIES, ...FASHION_SUBCATEGORIES, ...dbMainNames, ...dbSubNames])];
    const ALL_SUBCATEGORIES = [...new Set([...FASHION_SUBCATEGORIES, ...dbSubNames])];

    const [catAgg, subAgg, brandAgg, colorAgg, priceAgg, ratingAgg] = await Promise.all([
      Product.aggregate([{ $match: VISIBLE_PRODUCT_FILTER }, { $group: { _id: "$category", count: { $sum: 1 } } }]),
      Product.aggregate([
        { $match: { ...VISIBLE_PRODUCT_FILTER, subcategory: { $ne: null } } },
        { $group: { _id: "$subcategory", count: { $sum: 1 } } },
      ]),
      Product.aggregate([
        { $match: { ...VISIBLE_PRODUCT_FILTER, brand: { $ne: null } } },
        { $group: { _id: "$brand", count: { $sum: 1 } } },
        { $sort: { count: -1 } },
      ]),
      Product.aggregate([
        { $match: VISIBLE_PRODUCT_FILTER },
        { $unwind: "$colors" },
        // Colours are grouped case-insensitively ("White" and "white"
        // are one colour) — the display name is the first casing seen.
        {
          $group: {
            _id: { $toLower: "$colors.name" },
            display: { $first: "$colors.name" },
          },
        },
        { $sort: { display: 1 } },
      ]),
      Product.aggregate([
        { $match: VISIBLE_PRODUCT_FILTER },
        { $group: { _id: null, minPrice: { $min: "$price" }, maxPrice: { $max: "$price" } } },
      ]),
      Promise.all(
        [5, 4, 3, 2, 1].map(async (s) => ({
          stars: s,
          count: await Product.countDocuments({ rating: { $gte: s }, ...VISIBLE_PRODUCT_FILTER }),
        }))
      ),
    ]);
    const catCounts = new Map<string, number>();
    // A name like "Accessories" can be both a main category and a fashion
    // sub-category — SUM the counts instead of overwriting.
    const addCounts = (rows: { _id: string; count: number }[]) => {
      for (const r of rows) catCounts.set(r._id, (catCounts.get(r._id) ?? 0) + r.count);
    };
    addCounts(catAgg as { _id: string; count: number }[]);
    addCounts(subAgg as { _id: string; count: number }[]);
    const facets = {
      // ALL_CATEGORIES lists "Accessories" twice — dedupe by name.
      categories: [...new Set(ALL_CATEGORIES)]
        .filter((c) => catCounts.has(c))
        .map((c) => ({ name: c, count: catCounts.get(c) ?? 0 })),
      brands: (brandAgg as { _id: string; count: number }[]).map((r) => ({ name: r._id, count: r.count })),
      // Display names are Title Case ("white" -> "White") so the filter
      // list reads cleanly and the colour swatch (COLOR_HEX, keyed by
      // Title Case) resolves instead of falling back to grey.
      colors: (colorAgg as { display: string }[])
        .map((r) => r.display.replace(/\b\w/g, (c) => c.toUpperCase()))
        .filter(Boolean),
      priceMin: Math.floor((priceAgg[0] as { minPrice?: number } | undefined)?.minPrice ?? 0),
      priceMax: Math.ceil((priceAgg[0] as { maxPrice?: number } | undefined)?.maxPrice ?? 100),
      ratingCounts: ratingAgg,
    };

    const tileAgg = await Product.aggregate([
      { $match: { ...VISIBLE_PRODUCT_FILTER, subcategory: { $in: ALL_SUBCATEGORIES } } },
      { $sort: { createdAt: -1 } },
      {
        $group: {
          _id: "$subcategory",
          count: { $sum: 1 },
          image: { $first: { $arrayElemAt: ["$images", 0] } },
        },
      },
      { $sort: { _id: 1 } },
    ]);
    // Reuses the active sub-categories fetched at the top of GET.
    const dbSubcats = (dbCats as { name?: string; group?: string; image?: string }[]).filter(
      (c) => c.group === "subcategory"
    );
    const tileMap = new Map(
      (tileAgg as { _id: string; count: number; image?: string }[]).map((t) => [t._id, t])
    );
    const tiles = (
      dbSubcats.length > 0
        ? dbSubcats.map((c) => ({
            _id: c.name as string,
            count: tileMap.get(c.name as string)?.count ?? 0,
            image: (c.image as string) || tileMap.get(c.name as string)?.image,
          }))
        : (tileAgg as { _id: string; count: number; image?: string }[])
    ).filter((t) => t._id);

    // Live sales only — the client banner shows one when ?sale=<key> matches.
    const fsDoc = await SiteSettings.findOne({ key: "site" }).lean();
    const liveSales = salesFromSettings(fsDoc ?? {})
      .filter((s) => isSaleLive(s))
      .map((s) => ({ key: s.key, title: s.title, discountText: s.discountText }));

    return NextResponse.json({ facets, tiles, liveSales });
  } catch (e) {
    console.error("shop facets error", e);
    return NextResponse.json({ error: "Failed to load shop filters." }, { status: 500 });
  }
}
