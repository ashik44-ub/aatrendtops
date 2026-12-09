import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connectDB } from "@/lib/db";
import { CATEGORIES, Product, VISIBLE_PRODUCT_FILTER } from "@/models/Product";
import { Category } from "@/models/Category";
import ProductCard from "@/components/ProductCard";

export const dynamic = "force-dynamic";

/**
 * A category page is valid for a built-in name OR an admin-added main
 * category (Admin → Categories): a product saved under a new category
 * (e.g. AHIK) must not 404 here. DB failures fall back to the built-in
 * list so the page never breaks when the database is down.
 */
async function validCategoryNames(): Promise<Set<string>> {
  const names = new Set<string>(CATEGORIES as readonly string[]);
  try {
    await connectDB();
    const dbCats = await Category.find({ group: "category", active: true }).lean();
    for (const c of dbCats as { name?: string }[]) if (c.name) names.add(c.name);
  } catch {
    // fall back to the built-in list
  }
  return names;
}

/** Per-category SEO — title, description, Open Graph, canonical. */
export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const category = decodeURIComponent(slug);
  if (!(await validCategoryNames()).has(category)) {
    return { title: "Category not found" };
  }
  const title = category;
  const description = `Shop ${category} products on aatrend — curated picks, honest prices, delivery across Bangladesh.`;
  return {
    title,
    description,
    openGraph: {
      title,
      description,
      url: `/category/${encodeURIComponent(category)}`,
      siteName: "aatrend",
      type: "website",
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
    },
    alternates: { canonical: `/category/${encodeURIComponent(category)}` },
  };
}

export default async function CategoryPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const category = decodeURIComponent(slug);
  if (!(await validCategoryNames()).has(category)) notFound();
  await connectDB();
  const products = await Product.find({ category, ...VISIBLE_PRODUCT_FILTER }).sort({ createdAt: -1 }).limit(24).lean();
  return (
    <div className="mx-auto max-w-7xl px-4 py-8">
      <p className="text-sm text-zinc-500">
        <Link href="/" className="hover:underline">Home</Link> / <span className="text-zinc-800">{category}</span>
      </p>
      <h1 className="mt-2 text-3xl font-black">{category}</h1>
      <p className="mt-1 text-sm text-zinc-500">{products.length} products</p>
      {products.length === 0 ? (
        <p className="py-20 text-center text-zinc-500">No products in this category yet.</p>
      ) : (
        <div className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {products.map((p) => (
            <ProductCard
              key={String(p._id)}
              p={{
                slug: p.slug,
                name: p.name,
                price: p.price,
                comparePrice: p.comparePrice,
                images: p.images,
                rating: p.rating,
                reviewCount: p.reviewCount,
                stock: p.stock,
                category: p.category,
                isNewArrival: p.isNewArrival,
                bestSeller: p.bestSeller,
              }}
            />
          ))}
        </div>
      )}
      <Link href="/shop" className="mt-8 inline-block rounded-full bg-zinc-900 px-6 py-3 text-sm font-bold text-white hover:bg-orange-600">
        View All Products →
      </Link>
    </div>
  );
}
