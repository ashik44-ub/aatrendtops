import { Suspense } from "react";
import ShopFilters from "@/components/ShopFilters";
import ShopTiles from "@/components/ShopTiles";
import ShopSaleBanner from "@/components/ShopSaleBanner";
import ShopToolbar, { type ShopView } from "@/components/ShopToolbar";
import ShopGrid, { type ShopGridParams } from "@/components/ShopGrid";
import { ShopTransitionProvider, ShopGridArea } from "@/components/ShopTransition";

export const dynamic = "force-dynamic";

/**
 * Shop page shell — renders instantly, with NO database access. That is
 * the whole point: the root loading.tsx wraps this page in a Suspense
 * boundary, so the old page awaited the database before returning any
 * JSX and every filter click replaced the entire page (sidebar, tiles,
 * grid) with one big spinner — it looked like a full page reload.
 *
 * Now the shell (heading, sale banner, tiles, sidebar, toolbar) renders
 * immediately from the URL alone, and only the product grid fetches data,
 * inside its own <Suspense> boundary below. A filter click therefore
 * leaves the page exactly where it is — but note the boundary's fallback
 * alone does NOT show on a filter click: App Router navigations run inside
 * a React transition, so the old products stay visible until the new ones
 * arrive. The spinner the user sees comes from ShopTransition instead:
 * every shop navigation goes through startTransition there, and its
 * isPending drives a spinner overlay over the grid area (ShopGridArea),
 * which also keeps a min-height and restores the scroll position so a
 * short result set cannot yank the page to the top.
 */
function ShopGridSkeleton() {
  return (
    <div>
      <div className="flex items-center justify-center gap-3 py-10" role="status" aria-live="polite">
        <span className="h-10 w-10 animate-spin rounded-full border-4 border-zinc-200 border-t-orange-600" aria-hidden="true" />
        <span className="text-base font-bold text-zinc-700">Loading products…</span>
      </div>
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="animate-pulse rounded-2xl border border-zinc-100 bg-white p-3 shadow-sm">
            <div className="aspect-square rounded-xl bg-zinc-100" />
            <div className="mt-3 h-4 w-3/4 rounded bg-zinc-100" />
            <div className="mt-2 h-4 w-1/2 rounded bg-zinc-100" />
          </div>
        ))}
      </div>
    </div>
  );
}

export default async function ShopPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const get = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : "");
  const getAll = (k: string) => {
    const v = sp[k];
    if (Array.isArray(v)) return v.filter((x): x is string => typeof x === "string");
    if (typeof v === "string") return [v];
    return [];
  };
  const params: ShopGridParams = {
    q: get("q"),
    cats: getAll("cat"),
    brands: getAll("brand"),
    colors: getAll("color"),
    sizes: getAll("size"),
    sort: get("sort") || "latest",
    view: (["grid-2", "grid-3", "grid-4", "list"].includes(get("view")) ? get("view") : "grid-3") as ShopView,
    min: Number(get("min") || 0),
    max: Number(get("max") || 0),
    rating: Number(get("rating") || 0),
    inStock: get("inStock") === "1",
    onSale: get("onSale") === "1",
    sale: get("sale"),
    page: Math.max(1, Number(get("page") || 1)),
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8">
      <ShopTransitionProvider>
        <h1 className="text-3xl font-black">Shop {params.q ? `— “${params.q}”` : ""}</h1>
        <ShopSaleBanner />
        <ShopTiles />

        <div className="mt-8 grid gap-8 lg:grid-cols-[280px_1fr]">
          <aside>
            <ShopFilters />
          </aside>
          <div>
            <ShopToolbar view={params.view} sort={params.sort} />
            <ShopGridArea>
              <Suspense fallback={<ShopGridSkeleton />}>
                <ShopGrid params={params} />
              </Suspense>
            </ShopGridArea>
          </div>
        </div>
      </ShopTransitionProvider>
    </div>
  );
}
