"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { getShopMeta, type ShopMeta } from "@/lib/shopMeta";
import { useShopTransition } from "@/components/ShopTransition";

/**
 * Category tiles above the shop grid (fashion sub-categories with image +
 * count). The tiles never depend on the active filters, so they are
 * fetched once from /api/shop/facets and kept — a filter click never
 * refetches them, and the row stays exactly where it is while only the
 * product grid loads. The active ring comes from the URL, so it updates
 * the instant a tile (or a category checkbox) is clicked.
 */
export default function ShopTiles() {
  const { navigate } = useShopTransition();
  const sp = useSearchParams();
  const cats = sp.getAll("cat");
  const [tiles, setTiles] = useState<ShopMeta["tiles"] | null>(null);

  useEffect(() => {
    getShopMeta().then((m) => {
      if (m) setTiles(m.tiles);
    });
  }, []);

  if (!tiles) {
    return (
      <div className="mt-6 grid grid-cols-3 gap-4 sm:grid-cols-6" aria-hidden>
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="animate-pulse overflow-hidden rounded-2xl border border-zinc-100 bg-white shadow-sm">
            <div className="aspect-square bg-zinc-100" />
            <div className="space-y-2 p-3">
              <div className="mx-auto h-3 w-2/3 rounded bg-zinc-100" />
              <div className="mx-auto h-3 w-1/2 rounded bg-zinc-100" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  // Empty categories (0 products) are hidden — a tile that leads to
  // "No products match your filters" is worse than no tile at all.
  const visible = tiles.filter((t) => t.count > 0);
  if (visible.length === 0) return null;

  return (
    <div className="mt-6 grid grid-cols-3 gap-4 sm:grid-cols-6">
      {visible.map((t) => (
        <Link
          key={t._id}
          href={`/shop?cat=${encodeURIComponent(t._id)}`}
          scroll={false}
          onClick={(e) => {
            // Same shared transition as the filter checkboxes: spinner
            // overlay at once, scroll position kept.
            e.preventDefault();
            navigate(`/shop?cat=${encodeURIComponent(t._id)}`);
          }}
          className={`group overflow-hidden rounded-2xl border bg-white shadow-sm transition hover:shadow-lg ${cats.includes(t._id) ? "border-orange-500 ring-2 ring-orange-200" : "border-zinc-100"}`}
        >
          <div className="aspect-square overflow-hidden bg-zinc-100">
            {t.image ? (
              <img src={t.image} alt={t._id} loading="lazy" className="h-full w-full object-cover transition duration-300 group-hover:scale-105" />
            ) : (
              <div className="flex h-full w-full items-center justify-center text-2xl font-black text-zinc-300">{t._id.charAt(0)}</div>
            )}
          </div>
          <div className="p-3 text-center">
            <p className="text-sm font-bold text-zinc-900">{t._id}</p>
            <p className="text-xs text-zinc-500">
              {t.count} {t.count === 1 ? "Product" : "Products"}
            </p>
          </div>
        </Link>
      ))}
    </div>
  );
}
