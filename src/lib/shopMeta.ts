/**
 * Shop meta, fetched once per page load and shared by every client piece
 * of the shop shell (sidebar filters, category tiles, sale banner).
 * The data never depends on the active filters, so one memoized fetch
 * serves all of them — and, crucially, nothing refetches when the user
 * clicks a filter, so the shell stays exactly where it is while only
 * the product grid reloads.
 */
export interface ShopMeta {
  facets: {
    categories: { name: string; count: number }[];
    brands: { name: string; count: number }[];
    colors: string[];
    priceMin: number;
    priceMax: number;
    ratingCounts: { stars: number; count: number }[];
  };
  tiles: { _id: string; count: number; image?: string }[];
  liveSales: { key: string; title: string; discountText: string }[];
}

let promise: Promise<ShopMeta | null> | null = null;

export function getShopMeta(): Promise<ShopMeta | null> {
  if (!promise) {
    promise = fetch("/api/shop/facets")
      .then((r) => (r.ok ? (r.json() as Promise<ShopMeta>) : null))
      .catch(() => null);
  }
  return promise;
}
